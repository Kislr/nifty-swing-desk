/* Compounder — known limit C1 (README, "US compounder — the road from here"): the share count that is stale after a split, counted.
 * Run from home, where Sharadar's files are. It counts; it computes no return and changes no verdict (owner, 27 Dec 2026, C0: the
 * verdict of 26 Dec stands whatever is found; above 1% of the benchmark's holdings one corrected run is reported beside it).
 *
 *   node scripts/compounder-splitcount.mjs                    reads compounder/data/us/sharadar/ (the actions file and the store)
 *   node scripts/compounder-splitcount.mjs --actions FILE     the actions file by name (.zip as downloaded, or .csv)
 *   node scripts/compounder-splitcount.mjs --convention direct|inverse   only if the script says it cannot tell (see below)
 *
 * The fault. The test's market value is the unadjusted close × the share count of the latest annual report. After a split dated
 * later than that report the count is stale by the split's ratio: a forward split understates the value (a large company drops into
 * the band), a reverse split overstates it (a very small one rises into it).
 *
 * What is counted, cohort by cohort, with the test's own cohort builder (compounder-h3.mjs, run with membersOnly):
 *   1. the test's holdings whose company had a split on file after its report and on or before the cohort's date — "stale";
 *   2. how many of those are no longer in the band once the count is brought up to the date — "leave";
 *   3. how many companies the corrected count brings into the band — "enter";
 *   4. how the top decile changes.
 * And the correction is itself checked on public data: for each stale company-year, is the corrected count or the report's own the
 * closer to the count of the next annual report filed?
 *
 * Sharadar's `split` rows carry a `value`. Whether a share count is multiplied or divided by it is not assumed: for every split of a
 * series in the store the unadjusted close of the day before is divided by that of the day, and compared with `value` and with
 * 1/value. The reading the prices bear out is the one used, and the tally is in the report. If fewer than 20 splits can be judged,
 * or fewer than 90% of those agree, the script stops and says so.
 *
 * README, D0b: countCheck() below is the measure the earlier-years run makes before any return — which of the two share counts is the
 * closer to an independent one, company-cohort by company-cohort. It is called by compounder-h3.mjs (--share-count measured).
 *
 * Writes reports/compounder-h3-splitcount-DATE.md and .json — counts only: no ticker, no name, no SEC number — and, beside the store
 * and never in git, splitcount-detail.json with the companies behind each count. No dependencies; Node 20+. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { run, loadStore } from './compounder-h3.mjs';
import { eachRow } from './compounder-sharadar-us.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = require(path.join(ROOT, 'compounder.js'));

export const LINE = 0.01;          // C0: above this share of the benchmark's holdings, one corrected run is reported beside the verdict
export const SMALL = 0.18;         // |ln value| below this (a split of less than about 6 for 5) cannot be told from a day's price move
export const NEAR = 0.35;          // |ln| distance within which the day's price change bears a reading out
export const MIN_JUDGED = 20, MIN_AGREE = 0.9;

/** Sharadar's actions table → Map ticker → [{ date, value }] for the rows whose action is `split`, oldest first. */
export async function readSplits(file) {
  const by = new Map(); let rows = 0, n = 0, bad = 0, col = null;
  const head = await eachRow(file, (f, h) => {
    if (!col) { for (const k of ['date', 'action', 'ticker', 'value']) if (!h.includes(k)) throw new Error(`this does not look like Sharadar's actions table: no column ${k} (columns found: ${h.join(', ')})`); col = Object.fromEntries(['date', 'action', 'ticker', 'value'].map(k => [k, h.indexOf(k)])); }
    rows++; if ((f[col.action] || '').trim().toLowerCase() !== 'split') return; const t = (f[col.ticker] || '').trim(), date = (f[col.date] || '').slice(0, 10), value = Number(f[col.value]);
    if (!t || !/^\d{4}-\d\d-\d\d$/.test(date) || !(value > 0)) { bad++; return; } n++; if (!by.has(t)) by.set(t, []); by.get(t).push({ date, value });
  });
  if (!head) throw new Error('the actions file is empty'); for (const l of by.values()) l.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { by, rows, splits: n, unreadable: bad };
}
/** Which way `value` runs, by the prices. → { direct, inverse, neither, small, noPrice } — direct: the share count is multiplied by
 *  value (the unadjusted close of the day before ÷ that of the day ≈ value); inverse: divided by it. */
export function detectConvention(by, P) {
  const pos = new Map(P.dates.map((d, i) => [d, i])); const out = { direct: 0, inverse: 0, neither: 0, small: 0, noPrice: 0 };
  for (const [t, list] of by) { if (!P.sym.has(t)) continue;
    for (const s of list) { if (Math.abs(Math.log(s.value)) < SMALL) { out.small++; continue; } const i = pos.get(s.date); const u1 = i != null ? P.unadj(t, i) : NaN; let u0 = NaN; if (i != null) for (let j = i - 1; j >= 0 && j >= i - 5 && !(u0 > 0); j--) u0 = P.unadj(t, j);
      if (!(u1 > 0) || !(u0 > 0)) { out.noPrice++; continue; } const r = u0 / u1; const dd = Math.abs(Math.log(r / s.value)), di = Math.abs(Math.log(r * s.value));
      if (Math.min(dd, di) > NEAR) out.neither++; else if (dd <= di) out.direct++; else out.inverse++; } }
  return out;
}
/** → 'direct' | 'inverse', or throws with the tally when the prices do not settle it. */
export function chooseConvention(tally, forced = null) {
  if (forced === 'direct' || forced === 'inverse') return forced; const judged = tally.direct + tally.inverse; const lead = Math.max(tally.direct, tally.inverse);
  if (judged < MIN_JUDGED || lead / judged < MIN_AGREE) throw new Error(`the prices do not settle which way a split's value runs: ${tally.direct} say the count is multiplied by it, ${tally.inverse} say divided, ${tally.neither} neither, ${tally.noPrice} had no price on the day (${MIN_JUDGED} judged and ${MIN_AGREE * 100}% agreeing are needed). Nothing is counted. Look at a few rows of the actions file whose action is split, then pass --convention direct or --convention inverse.`);
  return tally.direct >= tally.inverse ? 'direct' : 'inverse';
}
/** (series, after, upTo) → by how much a share count reported on `after` has been multiplied by `upTo`. */
export function factorFn(by, convention) {
  return (t, after, upTo) => { const l = by.get(t); if (!l) return 1; let f = 1; for (const s of l) if (s.date > after && s.date <= upTo) f *= convention === 'direct' ? s.value : 1 / s.value; return f; };
}
const sharesOf = y => (y && y.sharesOut && y.sharesOut.v > 0 ? ['sharesOut', y.sharesOut.v] : y && y.sharesDil && y.sharesDil.v > 0 ? ['sharesDil', y.sharesDil.v] : [null, null]);
/** Is the corrected count or the report's own the closer to the next annual report's? One judgment per company and report.
 *  `stale`: [{ cik, series, latestFiled }]. → { corrected, own, tie, noNext, by } — `by` sorts the judged cases three ways, so the
 *  ones the correction gets wrong can be seen for what they are (README, C1c): by the size of the split, by how soon after the report
 *  it came (needs `splits`, the map readSplits gives), and by which share count the report gave. */
const SIZES = [['under 10%', 0.0953], ['10% to two for one', 0.6932], ['two for one or more', Infinity]], GAPS = [['within 10 days of the report', 10], ['11 to 45 days', 45], ['later', Infinity]];
export function accuracy(stale, facts, F, splits = null) {
  const out = { corrected: 0, own: 0, tie: 0, noNext: 0, by: { size: {}, gap: {}, kind: {} } }; const seen = new Set();
  const tick = (group, label, which) => { const g = out.by[group][label] || (out.by[group][label] = { corrected: 0, own: 0 }); g[which]++; };
  for (const h of stale) { const key = h.cik + '|' + h.latestFiled; if (seen.has(key)) continue; seen.add(key); const co = facts[h.cik]; const all = co ? C.visibleYears(co, '9999-12-31') : [];
    const k = all.findIndex(y => y.filed === h.latestFiled); const y = k >= 0 ? all[k] : null; const [kind, s0] = sharesOf(y); const next = y ? all.slice(k + 1).find(z => z.filed > y.filed && z[kind] && z[kind].v > 0) : null;
    if (!s0 || !next) { out.noNext++; continue; } const f = F(h.series, y.filed, next.filed); if (f === 1) { out.noNext++; continue; }   // a later split undid it between the two reports: nothing to tell apart
    const n = next[kind].v; const dc = Math.abs(Math.log(n / (s0 * f))), dn = Math.abs(Math.log(n / s0)); if (Math.abs(dc - dn) < 1e-9) { out.tie++; continue; } const which = dc < dn ? 'corrected' : 'own'; out[which]++;
    tick('size', SIZES.find(s => Math.abs(Math.log(f)) < s[1])[0], which); tick('kind', kind === 'sharesOut' ? 'the cover-page count' : 'the year\'s average diluted count', which);
    const first = splits && (splits.get(h.series) || []).find(s => s.date > y.filed); if (first) { const days = (Date.parse(first.date) - Date.parse(y.filed)) / 86400000; tick('gap', GAPS.find(g => days <= g[1])[0], which); } }
  return out;
}
/** README, D0b — which share count decides a run, measured before any return is computed (earlier-years file, addendum 2, 27 Dec 2026).
 *  `cases`: every company-cohort whose two market values differ — [{ date, cik, series, latestFiled, price, inBand }], `inBand` being
 *  'own', 'corrected', 'both' or null: which arithmetic puts the company in the benchmark that day. Each of the two share counts — the
 *  report's own, and that count brought up to the cohort's date by the splits on file — is set against an independent one:
 *    - `fileValue({ cik, series, date })` → a market value in dollars from the file itself, or null. The caller gives it only when
 *      the field table (README, D1) has settled that the file's field is dated on or near the cohort's date and owes nothing to
 *      either arithmetic; without it, or where it gives nothing,
 *    - the share count of the first annual report filed after the cohort's date that gives a count of the same kind. Later
 *      information audits a figure here; it never chooses a holding.
 *  A case with another split on file between the cohort's date and that next report is not judged: the yardstick would have to be
 *  brought back by the same split file that is on trial. It is judged beside, with the count brought back, and decides nothing.
 *  The arithmetic closer in more of the judged company-cohorts decides. Level, or nothing to judge by: the corrected count
 *  stands (addendum 2, item 1). → counts only, and `detail` — the companies behind them, for the file beside the store. */
export function countCheck(cases, facts, F, { fileValue = null } = {}) {
  const blank = () => ({ corrected: 0, own: 0, tie: 0 });
  const K = { cases: 0, judged: 0, corrected: 0, own: 0, tie: 0, notJudged: { noCount: 0, noNext: 0, furtherSplit: 0 }, further: blank(), perReport: blank(), inBand: Object.assign({ cases: 0 }, blank()), by: { size: {}, direction: {}, how: {} }, usedFileValue: !!fileValue };
  const detail = []; const seenReport = new Set(); const yearsOf = new Map();
  const tick = (group, label, which) => { const g = K.by[group][label] || (K.by[group][label] = blank()); g[which]++; };
  for (const h of cases) {
    let all = yearsOf.get(h.cik); if (!all) { const co = facts[h.cik]; all = co ? C.visibleYears(co, '9999-12-31') : []; yearsOf.set(h.cik, all); }
    const y = all.find(z => z.filed === h.latestFiled) || null; const [kind, s0] = sharesOf(y); const f = y ? F(h.series, y.filed, h.date) : 1;
    if (!(f > 0) || f === 1) continue;
    K.cases++; if (h.inBand) K.inBand.cases++;
    const row = { date: h.date, cik: h.cik, series: h.series, reportFiled: h.latestFiled, factor: +f.toPrecision(6), inBand: h.inBand || null, how: null, closer: null };
    detail.push(row);
    if (!s0) { K.notJudged.noCount++; row.closer = 'no count'; continue; }
    let dc = null, dn = null, how = null;
    const v = fileValue && h.price > 0 ? fileValue({ cik: h.cik, series: h.series, date: h.date }) : null;
    if (v > 0) { how = 'the file\'s own market value'; dc = Math.abs(Math.log(v / (h.price * s0 * f))); dn = Math.abs(Math.log(v / (h.price * s0))); }
    else {
      const next = all.find(z => z.filed > h.date && z[kind] && z[kind].v > 0);
      if (!next) { K.notJudged.noNext++; row.closer = 'no later report'; continue; }
      const g = F(h.series, h.date, next.filed); const n = next[kind].v / (g > 0 ? g : 1);
      dc = Math.abs(Math.log(n / (s0 * f))); dn = Math.abs(Math.log(n / s0)); how = 'the next annual report\'s count'; row.nextFiled = next.filed;
      if (g !== 1) { const w = Math.abs(dc - dn) < 1e-9 ? 'tie' : dc < dn ? 'corrected' : 'own'; K.notJudged.furtherSplit++; K.further[w]++; row.how = how; row.closer = 'not judged: a further split before the next report (brought back: ' + w + ')'; continue; }
    }
    const which = Math.abs(dc - dn) < 1e-9 ? 'tie' : dc < dn ? 'corrected' : 'own';
    K.judged++; K[which]++; row.how = how; row.closer = which; if (h.inBand) K.inBand[which]++;
    const key = h.cik + '|' + h.latestFiled + '|' + row.factor; if (!seenReport.has(key)) { seenReport.add(key); K.perReport[which]++; }
    if (which !== 'tie') { tick('size', SIZES.find(z => Math.abs(Math.log(f)) < z[1])[0], which); tick('direction', f > 1 ? 'forward splits' : 'reverse splits', which); tick('how', how, which); }
  }
  K.decides = K.own > K.corrected ? 'reported' : 'corrected';
  K.why = K.own !== K.corrected ? 'measured' : K.judged ? 'level' : 'nothing to judge by';
  return Object.assign(K, { detail });
}
/** The two memberships set against each other. `A` the test's own, `B` with the count brought up; both from run({ membersOnly }). */
export function compare(A, B, F) {
  const rows = []; const stale = []; const detail = [];
  A.cohorts.forEach((a, k) => { const b = B.cohorts[k]; if (!b || b.date !== a.date) throw new Error(`the two runs do not have the same cohorts (${a.date})`);
    const in0 = new Map(a.rows.map(r => [r.cik, r])), in1 = new Map(b.rows.map(r => [r.cik, r])); const top0 = new Set(a.rows.filter(r => r.decile === 1).map(r => r.cik)), top1 = new Set(b.rows.filter(r => r.decile === 1).map(r => r.cik));
    const row = { date: a.date, bench: a.rows.length, top: top0.size, stale: 0, staleTop: 0, forward: 0, reverse: 0, leave: 0, leaveTop: 0, enter: 0, benchCorrected: b.rows.length, topOut: 0, topIn: 0 };
    for (const r of a.rows) { const f = F(r.series, r.latestFiled, a.date); if (f === 1) continue; row.stale++; if (r.decile === 1) row.staleTop++; if (f > 1) row.forward++; else row.reverse++; const gone = !in1.has(r.cik); if (gone) { row.leave++; if (r.decile === 1) row.leaveTop++; }
      stale.push({ cik: r.cik, series: r.series, latestFiled: r.latestFiled }); detail.push({ date: a.date, cik: r.cik, series: r.series, decile: r.decile, factor: +f.toPrecision(6), cap: r.cap, what: gone ? 'leaves' : 'stays' }); }
    for (const r of b.rows) if (!in0.has(r.cik)) { row.enter++; detail.push({ date: a.date, cik: r.cik, series: r.series, decile: r.decile, factor: +F(r.series, r.latestFiled, a.date).toPrecision(6), cap: r.cap, what: 'enters' }); }
    for (const c of top0) if (!top1.has(c)) row.topOut++; for (const c of top1) if (!top0.has(c)) row.topIn++; rows.push(row); });
  const sum = k => rows.reduce((s, r) => s + r[k], 0); const total = Object.fromEntries(['bench', 'top', 'stale', 'staleTop', 'forward', 'reverse', 'leave', 'leaveTop', 'enter', 'benchCorrected', 'topOut', 'topIn'].map(k => [k, sum(k)]));
  total.changedShare = total.bench ? (total.leave + total.enter) / total.bench : 0; total.staleShare = total.bench ? total.stale / total.bench : 0; total.topChangedShare = total.top ? (total.topOut + total.topIn) / total.top : 0;
  return { rows, total, stale, detail, overLine: total.changedShare > LINE };
}
const nf = x => Number(x).toLocaleString('en-US'); const pc = (x, d = 2) => (x * 100).toFixed(d) + '%';
export function reportLines(R) {
  const t = R.total, c = R.convention, a = R.accuracy; const L = [];
  L.push(`# The test of 26 Dec 2026 — share counts stale after a split, counted${R.madeUp ? ' (MADE-UP STORE)' : ''}`, '', `*Written ${R.stamp} by \`scripts/compounder-splitcount.mjs\`. README, known limit C1. Counts only: no return is computed here, and the verdict of 26 Dec stands whatever this says (owner, 27 Dec 2026, C0).*`, '');
  L.push(`**In one line:** of the test's ${nf(t.bench)} benchmark holdings, ${nf(t.stale)} (${pc(t.staleShare)}) were of a company with a split since its annual report; bringing the count up to the date takes ${nf(t.leave)} out of the band and brings ${nf(t.enter)} in — ${pc(t.changedShare)} of the holdings change. **${R.overLine ? 'That is above the 1% line: one corrected run of the test is to be made and reported beside the verdict.' : 'That is below the 1% line: no corrected run is called for.'}**`, '');
  L.push('## The fault', '', 'A market value is the close × the share count of the latest annual report. After a split dated later than that report the count is stale by the split\'s ratio: a forward split understates the value, a reverse split overstates it. The test of 26 Dec has this arithmetic.', '');
  L.push('## What was counted', '', '| | benchmark | top decile |', '|---|---:|---:|', `| holdings in the test | ${nf(t.bench)} | ${nf(t.top)} |`, `| of a company with a split since its report | ${nf(t.stale)} (${pc(t.staleShare)}) | ${nf(t.staleTop)} |`, `| — forward splits / reverse splits | ${nf(t.forward)} / ${nf(t.reverse)} | |`, `| no longer in the band with the count brought up | ${nf(t.leave)} | ${nf(t.leaveTop)} |`, `| brought into the band by it | ${nf(t.enter)} | |`, `| the top decile: out / in | | ${nf(t.topOut)} / ${nf(t.topIn)} (${pc(t.topChangedShare)}) |`, '');
  L.push(`**How the 1% line is read (written before the count):** on the holdings whose membership changes — those that leave plus those that enter, over the benchmark's holdings. A stale count that leaves a company inside the band changes nothing: the portfolios are equal-weight and the order is by gates and ROCE, not by size. The wider count, every holding of a company with a stale count, is the second row above.`, '');
  L.push('## Which way a split\'s value runs — settled by the prices, not assumed', '', `For every split of a series in the store, the unadjusted close of the day before ÷ that of the day was set against the row's value and against 1/value. **${nf(c.tally.direct)} say the share count is multiplied by the value, ${nf(c.tally.inverse)} say divided**; ${nf(c.tally.neither)} fit neither, ${nf(c.tally.small)} were too small to tell from a day's move, ${nf(c.tally.noPrice)} had no price on the day. Used: **${c.used === 'direct' ? 'multiplied' : 'divided'}**${c.forced ? ' (given on the command line)' : ''}. The actions file holds ${nf(R.file.splits)} split rows in ${nf(R.file.rows)}${R.file.unreadable ? `; ${nf(R.file.unreadable)} could not be read and are left out` : ''}.`, '');
  L.push('## Is the correction right? — against the next annual report', '', `One judgment per company and report: the report's own count, and that count times the splits on file up to the next annual report, each against the count that next report gives. **The corrected count is the closer in ${nf(a.corrected)}, the report's own in ${nf(a.own)}**${a.tie ? `, level in ${nf(a.tie)}` : ''}; ${nf(a.noNext)} have no later report to judge by.`, '');
  if (a.by) { const tbl = (title, group, order) => { const rows = order.filter(k => a.by[group][k]); if (!rows.length) return; L.push(`| ${title} | corrected closer | the report's own closer |`, '|---|---:|---:|'); for (const k of rows) L.push(`| ${k} | ${nf(a.by[group][k].corrected)} | ${nf(a.by[group][k].own)} |`); L.push(''); };
    L.push('The same cases, sorted three ways — to see what the ones the correction gets wrong have in common:', ''); tbl('size of the split', 'size', SIZES.map(s => s[0])); tbl('how soon after the report', 'gap', GAPS.map(g => g[0])); tbl('the count the report gave', 'kind', ['the cover-page count', 'the year\'s average diluted count']); }
  L.push('## Cohort by cohort', '', '| cohort | benchmark | stale | leave | enter | top decile | stale | out / in |', '|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const r of R.rows) L.push(`| ${r.date} | ${nf(r.bench)} | ${r.stale} | ${r.leave} | ${r.enter} | ${r.top} | ${r.staleTop} | ${r.topOut} / ${r.topIn} |`);
  L.push('', '## What this does not say', '', '- Nothing about returns: none was computed. Whether the verdict would differ is not known from a count.', '- Nothing about a split the actions file does not hold, or one the annual report\'s count already includes — the check against the next report is the measure of those.', '- The companies behind each number are in `splitcount-detail.json` beside the store, on the owner\'s computer only.');
  return L;
}

export async function main(argv = []) {
  const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; }; const flag = k => argv.includes('--' + k);
  const data = arg('data', path.join(ROOT, 'compounder', 'data', 'us')); const dir = arg('dir', path.join(data, 'sharadar')); const store = arg('store', path.join(dir, 'store'));
  let actions = arg('actions', null);
  if (!actions) { const names = await fs.readdir(dir).catch(() => []); const hit = names.filter(n => /action/i.test(n) && /\.(zip|csv)$/i.test(n)).sort(); if (hit.length) actions = path.join(dir, hit[hit.length - 1]); }
  if (!actions) throw new Error(`no actions file in ${path.relative(ROOT, dir) || dir}. Put Sharadar's actions download there (the .zip as downloaded), or pass --actions FILE. This runs from home, where the files are.`);
  const P = await loadStore(store); if (!P) throw new Error(`no price files in ${path.join(store, 'prices')} — the store is written by node scripts/compounder-sharadar-us.mjs, from home.`);
  const S = await readSplits(actions); const tally = detectConvention(S.by, P); const forced = arg('convention', null); const used = chooseConvention(tally, forced); const F = factorFn(S.by, used);
  console.log(`actions: ${nf(S.splits)} split rows; by the prices ${tally.direct} multiply, ${tally.inverse} divide, ${tally.neither} neither, ${tally.small} too small, ${tally.noPrice} no price → ${used === 'direct' ? 'multiplied' : 'divided'}${forced ? ' (given)' : ''}`);
  const base = { data, store, screen: arg('screen', path.join(ROOT, 'compounder', 'screen-v0.3.json')), from: arg('from', '2015-01-01'), to: arg('to', '2025-10-31'), deciles: Number(arg('deciles', 10)), cost: 0.0025, robustness: false, nameMatches: !flag('no-name-matches'), madeUp: flag('made-up'), vetted: arg('vetted', null), quiet: true, membersOnly: true };
  const A = await run(base), B = await run(Object.assign({}, base, { splitFactor: F })); const X = compare(A, B, F);
  const facts = {}; for (const f of (await fs.readdir(path.join(data, 'facts'))).sort()) if (f.endsWith('.json')) Object.assign(facts, JSON.parse(await fs.readFile(path.join(data, 'facts', f), 'utf8')));
  const acc = accuracy(X.stale, facts, F, S.by); const stamp = arg('stamp', new Date().toISOString().slice(0, 10));
  const R = { stamp, madeUp: !!A.madeUp, line: LINE, overLine: X.overLine, total: X.total, rows: X.rows, accuracy: acc, convention: { tally, used, forced: !!forced }, file: { rows: S.rows, splits: S.splits, unreadable: S.unreadable }, window: { from: base.from, to: base.to, cohorts: A.cohorts.length } };
  const OUT = arg('out', path.join(ROOT, 'reports')); await fs.mkdir(OUT, { recursive: true }); const name = `compounder-h3-splitcount-${stamp}${R.madeUp ? '-made-up' : ''}`;
  await fs.writeFile(path.join(OUT, name + '.md'), reportLines(R).join('\n') + '\n'); await fs.writeFile(path.join(OUT, name + '.json'), JSON.stringify(R, null, 1));
  await fs.writeFile(arg('detail', path.join(store, 'splitcount-detail.json')), JSON.stringify({ stamp, note: 'Never in git: Sharadar series beside SEC numbers. The companies behind reports/' + name + '.md.', convention: used, detail: X.detail }));
  const t = X.total; console.log(`${A.cohorts.length} cohorts; benchmark holdings ${nf(t.bench)}, top decile ${nf(t.top)}`);
  console.log(`stale: ${nf(t.stale)} (${pc(t.staleShare)}), ${nf(t.staleTop)} in the top decile; leave ${nf(t.leave)}, enter ${nf(t.enter)} → ${pc(t.changedShare)} of the benchmark's holdings change; top decile out ${t.topOut} / in ${t.topIn}`);
  console.log(`against the next annual report: corrected closer ${acc.corrected}, the report's own closer ${acc.own}, level ${acc.tie}, no later report ${acc.noNext}`);
  for (const [g, title] of [['size', 'by size of split'], ['gap', 'by days from report to split'], ['kind', 'by the count the report gave']]) console.log(`  ${title}: ` + Object.entries(acc.by[g]).map(([k, v]) => `${k} ${v.corrected}/${v.own}`).join('; ') + '   (corrected closer / own closer)');
  console.log(`${X.overLine ? 'ABOVE' : 'below'} the 1% line (C0)${X.overLine ? ': one corrected run is to be reported beside the verdict' : ''}\nwrote reports/${name}.md and .json — commit those two; the detail file stays beside the store`);
  return R;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message || e); process.exit(1); });
