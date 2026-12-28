#!/usr/bin/env node
/* Compounder — is the public price store out of step with its source? (README, known limit C4; 28 Dec 2026)
 *
 *   node scripts/compounder-store-check.mjs               every symbol in the store against a fresh answer (about 3,150 requests, 15–25 min)
 *   options: --limit N   --symbols QLYS,IESC   --years 13   --dir <prices folder>   --data <compounder/data/us>   --out reports
 *
 * The fault. compounder-prices-us.mjs stores adjusted closes and, every weekday, asks for the last ten sessions and writes them over
 * what it holds. An adjusted close is adjusted as of the day it was asked for: after a split or a dividend the source restates the
 * whole history, the job restates ten sessions of it, and every older bar keeps the old scale. The stored series then has a step
 * that the source's has not — the size of the split, or of the dividend — about ten sessions before the event. The paper record
 * sidesteps it (it asks for each holding's whole history afresh); the weekly v0.2 report's momentum figures read the store as it is.
 *
 * What this counts. For each symbol it asks for the history again and compares, date by date, the stored close with the fresh one.
 * Where the two agree up to a constant factor the store is as good as the source. A STEP is a date at which the ratio of the two
 * moves by more than 0.2% and stays moved (a single odd bar that comes back is not a step). Steps under 5% are dividend-sized: the
 * stored series drifts from a total return towards a price return, which for a momentum rank is a difference of definition more
 * than a fault. Steps of 5% or more are split-sized: across one of those a stored return is plainly wrong. Both are counted over
 * the whole history and over the window the weekly screen reads today — the last 273 sessions: a 126-session return, the 21 it
 * skips, and a 52-week high. It also works out the two momentum figures themselves, stored and fresh, and counts how many differ.
 *
 * It changes nothing: no file of the store is written. It writes reports/compounder-store-check-<date>.md and .json. If more than
 * 2% of the requests fail it writes nothing and exits 1 — a count from a patchy answer would be a count of the patches.
 * Whether to reload the symbols it finds, or leave them and say so, is the owner's choice once the count is in (README, C4).
 * Source: Yahoo Finance's chart endpoint, the store's own source, through the store's own reader. No key. Node 20+.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chart, readYear, yearsOnDisk, readAdjustments, UNLIKE } from './compounder-prices-us.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TOL = 0.002, BIG = 0.05, MIN_PRICE = 0.01, UNIT = 0.01, SPAN = 5, WINDOW = 273, LOOKBACK = 126, SKIP = 21, HIGH = 252, MIN_COMMON = 30, MAX_FETCH_ERRORS = 0.02, SPLIT_DAYS = 21, FAR = 10, STEPS_LISTED = 40;
const day = d => Date.parse(d + 'T00:00:00Z') / 86400000;
const gone = e => e === 'not found' || e === 'no data';

/** The whole store as one series a symbol: → { series: Map symbol → { d: [dates], c: [closes] }, splits: { symbol: { date: 'n:d' } }, dates: [the calendar], years } */
export async function loadStore(dir) {
  const years = await yearsOnDisk(dir); const series = new Map(); const splits = {}; const dates = [];
  for (const y of years) { const f = await readYear(y, dir); if (!f) continue; dates.push(...f.dates);
    for (const [s, S] of Object.entries(f.symbols)) { let a = series.get(s); if (!a) series.set(s, a = { d: [], c: [] }); for (let i = 0; i < f.dates.length; i++) if (S.c[i] != null) { a.d.push(f.dates[i]); a.c.push(S.c[i]); } }
    for (const [s, m] of Object.entries(f.splits || {})) splits[s] = Object.assign(splits[s] || {}, m); }
  // what a reader of the store sees: the year files with prices/adjustments.json applied (README, C4b) — every bar before an entry's day ÷ its factor
  // and an entry { exDate, dropBefore } leaves out the bars before that day: they are another company's (README, C4e)
  const adj = await readAdjustments(dir); let corrected = 0; const cut = [];
  for (const [s, list] of Object.entries(adj.symbols)) { const a = series.get(s); if (!a) continue; const from = list.filter(e => e.apply !== false && e.dropBefore && e.exDate).map(e => e.exDate).sort().pop();
    if (from) { let k = 0; while (k < a.d.length && a.d[k] < from) k++; a.d.splice(0, k); a.c.splice(0, k); cut.push({ symbol: s, from, dropped: k }); } }
  for (const [s, list] of Object.entries(adj.symbols)) { const a = series.get(s); const live = list.filter(e => e.apply !== false && e.factor > 0); if (!a || !live.length) continue; corrected++;
    for (let i = 0; i < a.d.length; i++) { let cum = 1; for (const e of live) if (a.d[i] < e.exDate) cum *= e.factor; if (cum !== 1) a.c[i] = +(a.c[i] / cum).toFixed(4); } }
  return { series, splits, dates, years, corrected, cut };
}

/** The steps between a stored series and a fresh one. `stored`: { d, c }; `fresh`: Map date → close.
 *  → { common, dates: [the compared dates], s: [stored], f: [fresh], jumps: [{ date, size }] } — size is the move in ln(stored / fresh) at that date.
 *  Rounding (README, C4d — 29 Dec 2026): the source's closes are held to the cent, so between two days ln(stored ÷ fresh) can move by
 *  ln(1 + a cent ÷ the lowest close involved) with nothing restated — 0.2% at $5, 5% at 20 cents. A move is judged against that or
 *  `tol`, whichever is the larger; above $5 nothing changes. Where rounding is the larger, the step's size is the middle value of up to
 *  `span` settled days after less the middle value before, since a single day's move carries the rounding of both days. */
export function stepsOf(stored, fresh, { tol = TOL, minPrice = MIN_PRICE, unit = UNIT, span = SPAN } = {}) {
  const dates = [], s = [], f = [], L = [];
  for (let i = 0; i < stored.d.length; i++) { const a = stored.c[i], b = fresh.get(stored.d[i]); if (a == null || b == null || a < minPrice || b < minPrice) continue; dates.push(stored.d[i]); s.push(a); f.push(b); L.push(Math.log(a / b)); }
  const jumps = []; const tolAt = i => Math.max(tol, Math.log(1 + unit / Math.min(s[i], f[i], s[i - 1], f[i - 1])));   // between day i − 1 and day i
  const moved = i => Math.abs(L[i] - L[i - 1]) > tolAt(i); const mid = (a, b) => { const v = L.slice(a, b).sort((x, y) => x - y); return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2; };
  for (let i = 1; i < L.length; i++) { if (!moved(i)) continue;
    const settledBefore = i < 2 || !moved(i - 1), staysAfter = i + 1 >= L.length || !moved(i + 1); if (!(settledBefore && staysAfter)) continue;
    let move = L[i] - L[i - 1];
    if (tolAt(i) > tol) { let a = i - 1; while (a > 0 && i - a < span && !moved(a)) a--; let b = i; while (b + 1 < L.length && b - i + 1 < span && !moved(b + 1)) b++; move = mid(i, b + 1) - mid(a, i); }
    jumps.push({ date: dates[i], size: +move.toFixed(5) }); }
  // A change of level with unsettled days around it (README, C4d — found 29 Dec 2026 on the first run of the rule above: of the reverse
  // splits it was built for it found two and missed three). After a 1-for-30 restatement the source's closes are thirty times a close held
  // to the cent, so the days after the step wobble as much as the days before, whatever their price says — and the rule above, which asks
  // the day before and the day after to be quiet, sees no step. So, second: a one-day move of split size at which the middle value of the
  // `span` days after differs from the middle of the `span` before by split size too, in the same direction, by more than three times the
  // usual day-to-day wobble of those days, and mostly on that day. The largest first; none within `span` days of a step already found.
  const have = new Set(jumps.map(j => dates.indexOf(j.date))); const near = i => { for (let k = i - span; k <= i + span; k++) if (have.has(k)) return true; return false; };
  const cand = []; for (let i = 1; i < L.length; i++) if (Math.abs(L[i] - L[i - 1]) >= Math.log(1 + BIG)) cand.push(i); cand.sort((a, b) => Math.abs(L[b] - L[b - 1]) - Math.abs(L[a] - L[a - 1]));
  for (const i of cand) { if (near(i)) continue; const raw = L[i] - L[i - 1]; const a = Math.max(0, i - span), b = Math.min(L.length, i + span); if (i - a < 2 || b - i < 2) continue;
    const shift = mid(i, b) - mid(a, i); const w = []; for (let k = a + 1; k < b; k++) if (k !== i) w.push(Math.abs(L[k] - L[k - 1])); w.sort((x, y) => x - y); const wobble = w.length ? w[Math.floor(w.length / 2)] : 0;
    if (Math.abs(shift) < Math.log(1 + BIG) || Math.sign(shift) !== Math.sign(raw) || Math.abs(raw) < 0.5 * Math.abs(shift) || Math.abs(shift) <= 3 * wobble) continue;
    jumps.push({ date: dates[i], size: +shift.toFixed(5), level: true }); have.add(i); }
  jumps.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  return { common: L.length, dates, s, f, jumps };
}
/** For reading a symbol that is far apart with nothing to show for it: inside the last `window` common days, the largest one-day moves of
 *  ln(stored ÷ fresh), and both closes on every `every`-th day. Both series are public — the store, and the source it was copied from. */
export function trailOf(X, { window = WINDOW, top = 12, every = 5 } = {}) {
  const n = X.common, k = Math.max(1, n - window); const L = i => Math.log(X.s[i] / X.f[i]); const moves = [];
  for (let i = k; i < n; i++) moves.push({ date: X.dates[i], move: +(L(i) - L(i - 1)).toFixed(5) }); moves.sort((a, b) => Math.abs(b.move) - Math.abs(a.move));
  const sample = []; for (let i = n - 1; i >= k - 1 && i >= 0; i -= every) sample.unshift([X.dates[i], X.s[i], X.f[i]]);
  return { moves: moves.slice(0, top).filter(m => m.move !== 0), sample };
}

/** The two figures the weekly screen's momentum overlay reads, on one series' last bars: the 126-session return that skips the last 21, and how far the last close is below its 252-session high (%). */
export function figuresOf(c) {
  const n = c.length; const end = n - 1 - SKIP, start = end - LOOKBACK; const ret = start >= 0 ? c[end] / c[start] - 1 : null;
  let hi = 0; for (let i = Math.max(0, n - HIGH); i < n; i++) if (c[i] > hi) hi = c[i];
  return { ret, offHigh: n ? (hi - c[n - 1]) / hi * 100 : null };
}

/** Is there a split on record that a step of this date could be? The stale bars end about ten sessions before the split. */
export function splitNear(date, ...records) { for (const r of records) for (const [d, ratio] of Object.entries(r || {})) { const gap = day(d) - day(date); if (gap >= -3 && gap <= SPLIT_DAYS) return { date: d, ratio }; } return null; }

/** One symbol's reading. `windowFrom`: the first date of the screen's window. */
export function readSymbol(stored, answer, storeSplits, windowFrom) {
  if (!answer || answer.error) return { status: gone(answer && answer.error) ? 'no fresh answer' : 'request failed', error: answer ? answer.error : 'no answer' };
  const fresh = new Map(answer.bars.map(b => [b.d, b.c])); const X = stepsOf(stored, fresh);
  if (X.common < MIN_COMMON) return { status: 'too few common bars', common: X.common };
  const size = j => Math.abs(j.size); const inWin = X.jumps.filter(j => j.date > windowFrom); const max = a => a.reduce((m, j) => Math.max(m, size(j)), 0);
  const cls = m => m === 0 ? 'agrees' : m < BIG ? 'small' : 'large';
  const k = Math.max(0, X.common - WINDOW); const S = figuresOf(X.s.slice(k)), F = figuresOf(X.f.slice(k));
  const big = X.jumps.filter(j => size(j) >= BIG).map(j => { const sp = splitNear(j.date, storeSplits, answer.splits); return { date: j.date, size: j.size, factor: +Math.exp(Math.abs(j.size)).toFixed(3), inWindow: j.date > windowFrom, split: sp }; });
  const retDiff = S.ret != null && F.ret != null ? +((S.ret - F.ret) * 100).toFixed(2) : null, offHighDiff = S.offHigh != null && F.offHigh != null ? +(S.offHigh - F.offHigh).toFixed(2) : null;
  let agreeFrom = null; if (big.length > UNLIKE) { let i = X.common - 1; while (i > 0 && Math.abs(Math.log(X.s[i - 1] / X.f[i - 1]) - Math.log(X.s[i] / X.f[i])) <= TOL && Math.abs(Math.log(X.s[i] / X.f[i])) <= TOL) i--; agreeFrom = Math.abs(Math.log(X.s[i] / X.f[i])) <= TOL ? X.dates[i] : null; }   // the first day of the last run on which the two are the same
  const farApart = Math.abs(retDiff || 0) > FAR || Math.abs(offHighDiff || 0) > FAR;   // only these carry their days into the report
  return { status: 'compared', common: X.common, first: X.dates[0], last: X.dates[X.common - 1], steps: X.jumps.length, jumps: X.jumps, whole: cls(max(X.jumps)), window: cls(max(inWin)), big,
    trail: farApart ? trailOf(X) : null, agreeFrom, retDiff, offHighDiff,
    stored: { ret: S.ret != null ? +(S.ret * 100).toFixed(1) : null, offHigh: S.offHigh != null ? +S.offHigh.toFixed(1) : null }, fresh: { ret: F.ret != null ? +(F.ret * 100).toFixed(1) : null, offHigh: F.offHigh != null ? +F.offHigh.toFixed(1) : null } };
}

/** Every reading → the counts. `quality`: the tickers on this week's list. */
export function tally(readings, quality = []) {
  const T = { symbols: readings.length, compared: 0, noFresh: 0, failed: 0, tooFew: 0, whole: { agrees: 0, small: 0, large: 0 }, window: { agrees: 0, small: 0, large: 0 },
    ret: { over1: 0, over10: 0, judged: 0 }, offHigh: { over1: 0, over10: 0, judged: 0 }, largeInWindow: { split: 0, noSplit: 0 }, largeEarlier: { split: 0, noSplit: 0 }, quality: { listed: quality.length, compared: 0, large: 0, small: 0, over1: 0 } };
  const q = new Set(quality);
  for (const r of readings) {
    if (r.status === 'no fresh answer') { T.noFresh++; continue; } if (r.status === 'request failed') { T.failed++; continue; } if (r.status === 'too few common bars') { T.tooFew++; continue; }
    T.compared++; T.whole[r.whole]++; T.window[r.window]++;
    if (r.retDiff != null) { T.ret.judged++; if (Math.abs(r.retDiff) > 1) T.ret.over1++; if (Math.abs(r.retDiff) > FAR) T.ret.over10++; }
    if (r.offHighDiff != null) { T.offHigh.judged++; if (Math.abs(r.offHighDiff) > 1) T.offHigh.over1++; if (Math.abs(r.offHighDiff) > FAR) T.offHigh.over10++; }
    for (const b of r.big) T[b.inWindow ? 'largeInWindow' : 'largeEarlier'][b.split ? 'split' : 'noSplit']++;
    if (q.has(r.symbol)) { T.quality.compared++; if (r.window === 'large') T.quality.large++; if (r.window === 'small') T.quality.small++; if ((r.retDiff != null && Math.abs(r.retDiff) > 1) || (r.offHighDiff != null && Math.abs(r.offHighDiff) > 1)) T.quality.over1++; }
  }
  return T;
}

const nf = n => Number(n).toLocaleString('en-US');
export function reportLines(R) {
  const T = R.tally, L = []; const pc = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '—';
  L.push(`# Compounder — the public price store against a fresh answer (${R.stamp})`, '',
    `**In one line:** of the ${nf(T.symbols)} symbols in the store, ${nf(T.compared)} could be compared with a fresh answer from the store's own source; ${nf(T.window.large)} have a split-sized step inside the window the weekly screen reads (the last ${WINDOW} sessions), ${nf(T.window.small)} have only dividend-sized steps there, and ${nf(T.window.agrees)} agree throughout it.`, '',
    `Read by \`node scripts/compounder-store-check.mjs\` (README, known limit C4). The store keeps adjusted closes and restates only the last ten sessions each day, so after a split or a dividend its older bars keep the old scale. A *step* is a date at which stored ÷ fresh moves by more than ${TOL * 100}% and stays moved; under ${BIG * 100}% it is dividend-sized, at or above it split-sized. This run changed nothing in the store.`, '',
    `Store: ${R.store.years[0]}–${R.store.years[R.store.years.length - 1]}, last day ${R.store.lastDate}${R.store.corrected ? `, read as every reader reads it: with the corrections of \`prices/adjustments.json\` applied to ${nf(R.store.corrected)} symbols` : ''}; the window starts after ${R.windowFrom}. Asked for ${R.range} of history a symbol.`, '',
    '## The count', '', '| a symbol\'s stored history | over the whole history | inside the screen\'s window |', '|---|---:|---:|',
    `| agrees with the fresh answer | ${nf(T.whole.agrees)} (${pc(T.whole.agrees, T.compared)}) | ${nf(T.window.agrees)} (${pc(T.window.agrees, T.compared)}) |`,
    `| dividend-sized steps only | ${nf(T.whole.small)} (${pc(T.whole.small, T.compared)}) | ${nf(T.window.small)} (${pc(T.window.small, T.compared)}) |`,
    `| at least one split-sized step | ${nf(T.whole.large)} (${pc(T.whole.large, T.compared)}) | ${nf(T.window.large)} (${pc(T.window.large, T.compared)}) |`, '',
    `Not compared: ${nf(T.noFresh)} the source no longer answers for (a symbol that stopped trading — nothing to compare with), ${nf(T.tooFew)} with fewer than ${MIN_COMMON} days in common, ${nf(T.failed)} whose request failed.`, '',
    '## What the weekly screen reads', '', 'The two momentum figures, worked out on the stored bars and on the fresh ones for the same days:', '',
    '| figure | symbols judged | differ by more than 1 point | by more than 10 points |', '|---|---:|---:|---:|',
    `| ${LOOKBACK}-session return, skipping the last ${SKIP} | ${nf(T.ret.judged)} | ${nf(T.ret.over1)} | ${nf(T.ret.over10)} |`,
    `| % below the ${HIGH}-session high | ${nf(T.offHigh.judged)} | ${nf(T.offHigh.over1)} | ${nf(T.offHigh.over10)} |`, '',
    `This week's quality list (${T.quality.listed} names, ${T.quality.compared} compared): ${T.quality.large} with a split-sized step in the window, ${T.quality.small} with dividend-sized steps only, ${T.quality.over1} whose figures differ by more than a point.`, '',
    ...figureLines(R.figures),
    '## The split-sized steps', '', '| | a split or spin-off on record within three weeks | none on record |', '|---|---:|---:|',
    `| inside the window | ${nf(T.largeInWindow.split)} | ${nf(T.largeInWindow.noSplit)} |`, `| earlier | ${nf(T.largeEarlier.split)} | ${nf(T.largeEarlier.noSplit)} |`, '',
    'A step with no split on record is a large one-off payout, a spin-off the source adjusts as a dividend, or unexplained.', '');
  if (R.store.cut && R.store.cut.length) L.push(`**Read only from a day on** (\`adjustments.json\`, an entry with \`dropBefore\`): ${R.store.cut.map(c => `${c.symbol} from ${c.from}`).join(', ')}. The bars on file before that day are another company's — the symbol passed to a buyer — and every reader leaves them out.`, '');
  const unlike = R.large.filter(x => x.big.length > UNLIKE);
  if (unlike.length) L.push(`**Not one series restated but two different ones:** ${unlike.map(x => `${x.symbol} (${x.big.length} split-sized steps${x.agreeFrom ? `; the two agree from ${x.agreeFrom}` : ''})`).join(', ')}. With more than ${UNLIKE} such steps the stored closes and the source's do not differ by a factor: they move apart and together from day to day, as two different shares do. No correction is entered for these (\`--adjust-from\` leaves them out); the symbol's history on file is to be read against what the source now answers for it.`, '');
  const list = R.large.filter(x => x.big.some(b => b.inWindow));
  if (list.length) { L.push(`### Inside the window (${list.length} symbols${list.length > 80 ? ', the first 80' : ''})`, '', '| symbol | step on | stored ÷ fresh moves by a factor of | split on record | return, stored → fresh | below high, stored → fresh |', '|---|---|---:|---|---:|---:|');
    for (const x of list.slice(0, 80)) { const b = x.big.filter(b => b.inWindow).sort((p, q) => Math.abs(q.size) - Math.abs(p.size))[0]; const pp = v => v == null ? '—' : v + '%';
      L.push(`| ${x.symbol} | ${b.date} | ${b.factor} | ${b.split ? b.split.ratio + ' on ' + b.split.date : '—'} | ${pp(x.stored.ret)} → ${pp(x.fresh.ret)} | ${pp(x.stored.offHigh)} → ${pp(x.fresh.offHigh)} |`); } L.push(''); }
  L.push('## What this does not say', '',
    '- It compares the store with its own source on the day of the run. Where the source is itself wrong, both are.',
    `- Rounding: the source's closes are held to the cent, so under $5 a move is judged against what one cent is worth at that price — 5% at 20 cents — and a step smaller than that cannot be told from rounding. Days on which either close is under $${MIN_PRICE} are left out.`,
    '- A symbol the source no longer answers for cannot be checked; its stored history ends where it ended.',
    '- The paper record does not read the store for its returns, and the third hypothesis\'s test never did. This is about the weekly v0.2 report\'s momentum columns and anything later built on the store.', '',
    ...(R.store.corrected
      ? ['## The choice, as made (28 Dec 2026; README, C4b)', '', 'The store is **repaired where it is read**: a split-sized step is entered in `prices/adjustments.json`, every reader applies it, and the daily job records a new one before it overwrites the bars that show it. A split-sized step counted above is one the file does not hold yet — `node scripts/compounder-prices-us.mjs --adjust-from <this report\'s .json>` enters it. Dividend-sized steps are a difference of definition and are left.', '']
      : ['## The choice (owner)', '', '**Reload** the symbols with a split-sized step (their whole history written afresh — a one-off growth of the repository by about the size of those series), **or leave** them and say so on the weekly report. Dividend-sized steps are a difference of definition and can be left either way.', '']));
  return L;
}
/** The symbols whose figures are more than ten points apart, named: a count alone does not say why. */
export function figureLines(figures) {
  if (!figures || !figures.length) return []; const pp = v => v == null ? '—' : v + '%'; const what = x => x.whole === 'large' ? 'split-sized' : x.whole === 'small' ? 'dividend-sized only' : 'none';
  const L = [`### More than ${FAR} points apart (${figures.length} symbols${figures.length > 60 ? ', the first 60' : ''})`, '', '| symbol | steps found | largest | return, stored → fresh | below high, stored → fresh | days compared, from |', '|---|---:|---|---:|---:|---|'];
  for (const x of figures.slice(0, 60)) L.push(`| ${x.symbol} | ${x.steps} | ${what(x)} | ${pp(x.stored.ret)} → ${pp(x.fresh.ret)} | ${pp(x.stored.offHigh)} → ${pp(x.fresh.offHigh)} | ${nf(x.common)}, ${x.first} |`);
  const pct = z => { const v = (Math.exp(z) - 1) * 100; return (v > 0 ? '+' : '') + v.toFixed(Math.abs(v) < 10 ? 2 : 0) + '%'; };
  for (const x of figures.slice(0, 60)) if (x.jumps && x.jumps.length) L.push('', `**${x.symbol}** — stored ÷ fresh moves on: ${x.jumps.slice(-STEPS_LISTED).map(j => `${j.date} ${pct(j.size)}`).join(', ')}${x.jumps.length > STEPS_LISTED ? ` (the last ${STEPS_LISTED} of ${x.jumps.length})` : ''}.`);
  for (const x of figures.slice(0, 60)) if (x.trail && x.trail.moves.length) L.push('', `**${x.symbol}** — its largest one-day moves of stored ÷ fresh inside the window: ${x.trail.moves.slice(0, 6).map(m => `${m.date} ${pct(m.move)}`).join(', ')}.`);
  L.push('', 'A symbol here with no step, or only dividend-sized ones, differs for another reason — single bars that are off without staying off, a run of days the two do not share, or several small steps that add up. It is to be read by hand.', ''); return L;
}

export async function main(argv = []) {
  const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const data = opt('data', path.join(ROOT, 'compounder', 'data', 'us')); const dir = opt('dir', path.join(data, 'prices')); const out = opt('out', path.join(ROOT, 'reports')); const chartFn = main.chartFn || chart;
  const stamp = opt('stamp', new Date().toISOString().slice(0, 10));
  const store = await loadStore(dir); if (!store.dates.length) throw new Error(`no price files in ${dir}`);
  const windowFrom = store.dates[Math.max(0, store.dates.length - WINDOW - 1)]; const lastDate = store.dates[store.dates.length - 1];
  const years = Number(opt('years', 0)) || (new Date().getUTCFullYear() - Number(store.years[0]) + 1); const range = years + 'y';   // back to the store's first year
  let symbols = [...store.series.keys()].sort(); if (opt('symbols')) { const want = new Set(opt('symbols').split(',')); symbols = symbols.filter(s => want.has(s)); } if (Number(opt('limit', 0))) symbols = symbols.slice(0, Number(opt('limit')));
  let quality = []; try { quality = (JSON.parse(await fs.readFile(path.join(data, 'screen-latest.json'), 'utf8')).quality || []).map(r => r.ticker).filter(Boolean); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  console.log(`store: ${symbols.length} symbols, ${store.years[0]}–${store.years[store.years.length - 1]}, last day ${lastDate}; asking for ${range} each`);
  const readings = []; let n = 0; const t0 = Date.now();
  for (const s of symbols) { let a; try { a = await chartFn(s, range); } catch (e) { a = { error: 'request failed: ' + (e && e.message ? e.message : e), bars: [] }; }
    readings.push(Object.assign({ symbol: s }, readSymbol(store.series.get(s), a, store.splits[s], windowFrom)));
    if (++n % 300 === 0) console.log(`  ${n}/${symbols.length} asked, ${Math.round((Date.now() - t0) / 1000)}s`); }
  const T = tally(readings, quality);
  console.log(`asked ${T.symbols}: compared ${T.compared}, no fresh answer ${T.noFresh}, too few common days ${T.tooFew}, failed ${T.failed}`);
  if (T.failed > MAX_FETCH_ERRORS * T.symbols) { console.error(`${T.failed} of ${T.symbols} requests failed — more than ${MAX_FETCH_ERRORS * 100}%: nothing written. Run it again.`); for (const r of readings.filter(r => r.status === 'request failed').slice(0, 10)) console.error(`  ${r.symbol}: ${r.error}`); process.exitCode = 1; return null; }
  const large = readings.filter(r => r.status === 'compared' && r.whole === 'large').map(r => ({ symbol: r.symbol, agreeFrom: r.agreeFrom || null, big: r.big, stored: r.stored, fresh: r.fresh, retDiff: r.retDiff, offHighDiff: r.offHighDiff }))
    .sort((a, b) => Math.max(...b.big.map(x => Math.abs(x.size))) - Math.max(...a.big.map(x => Math.abs(x.size))));
  const far = v => v != null && Math.abs(v) > FAR; const apart = r => Math.max(Math.abs(r.retDiff || 0), Math.abs(r.offHighDiff || 0));
  const figures = readings.filter(r => r.status === 'compared' && (far(r.retDiff) || far(r.offHighDiff))).sort((a, b) => apart(b) - apart(a)).map(r => ({ symbol: r.symbol, steps: r.steps, whole: r.whole, window: r.window, common: r.common, first: r.first, last: r.last, stored: r.stored, fresh: r.fresh, retDiff: r.retDiff, offHighDiff: r.offHighDiff, jumps: r.jumps, trail: r.trail }));
  const R = { stamp, range, store: { years: store.years, lastDate, symbols: symbols.length, corrected: store.corrected || 0, cut: store.cut || [] }, windowFrom, rules: { TOL, BIG, MIN_PRICE, UNIT, WINDOW, LOOKBACK, SKIP, HIGH, MIN_COMMON }, tally: T, large, figures,
    notCompared: readings.filter(r => r.status !== 'compared').map(r => ({ symbol: r.symbol, status: r.status, error: r.error || null })) };
  await fs.mkdir(out, { recursive: true }); await fs.writeFile(path.join(out, `compounder-store-check-${stamp}.md`), reportLines(R).join('\n')); await fs.writeFile(path.join(out, `compounder-store-check-${stamp}.json`), JSON.stringify(R, null, 1));
  console.log(`whole history: agrees ${T.whole.agrees}, dividend-sized only ${T.whole.small}, split-sized ${T.whole.large}`);
  console.log(`the screen's window (after ${windowFrom}): agrees ${T.window.agrees}, dividend-sized only ${T.window.small}, split-sized ${T.window.large}`);
  console.log(`momentum figures differing by more than a point: return ${T.ret.over1} (over 10 points: ${T.ret.over10}), below-high ${T.offHigh.over1} (over 10: ${T.offHigh.over10})`);
  console.log(`this week's quality list: ${T.quality.large} of ${T.quality.listed} with a split-sized step in the window, ${T.quality.over1} whose figures differ by more than a point`);
  console.log(`wrote reports/compounder-store-check-${stamp}.md and .json`);
  return R;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message || e); process.exit(1); });
