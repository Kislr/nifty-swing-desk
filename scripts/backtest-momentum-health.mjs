#!/usr/bin/env node
/* Momentum health — what followed each colour, on the ten-year history (MOMENTUM-HEALTH.md; owner, 28 Dec 2026).
 *
 *   node scripts/backtest-momentum-health.mjs            # the repository's history, corporate actions and point-in-time membership
 *   options: --hist <dir>  --adjust <file>  --members <file>  --no-members  --out <dir>  --stamp <date>
 *
 * The colour (momentum.js → healthOf) is a description of the closes: intact, slowing, breaking, and a tag, stretched. This asks the
 * history what came after each. Two parts, both fixed in MOMENTUM-HEALTH.md before the first run:
 *   1. Name-days. For every day and every name on the list to hold (and, separately, every name ranked `holdRank` or better): the
 *      colour, the return over the next 5 / 10 / 21 sessions, whether the close fell 10% or more within 21, whether it was still
 *      ranked `holdRank` or better 21 sessions later.
 *   2. The engine's own trades, as the paper book runs them: the colour on each held day; the colour 5 and 10 sessions before each
 *      kind of ending; and, for trades that turned red (or amber) while held, the return from that first close to the close sold at.
 * It decides nothing and changes no rule. The reading is the three conditions in MOMENTUM-HEALTH.md, printed at the end.
 */
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { membershipFilter } from './membership.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const E = require(path.join(ROOT, 'engine.js')); const M = require(path.join(ROOT, 'momentum.js'));
export const STATES = ['intact', 'slowing', 'breaking']; export const HORIZONS = [5, 10, 21]; export const FALL = 0.10; export const READ = { gap: 1.5, years: 7, lift: 1.5, before: 10 };

const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const acc = () => ({ n: 0, f: Object.fromEntries(HORIZONS.map(h => [h, { s: 0, n: 0, neg: 0 }])), fall: { n: 0, hit: 0 }, out: { n: 0, hit: 0 } });

/** Every ranking of the run, once: → { cache (for simulate), rank: [Map sym → rank] by bar, picks: [[sym]] by bar, first } */
export function rankings(bars, params, custom, filter) {
  const P = Object.assign({}, M.DEFAULTS, params || {}); const N = bars.dates.length; const first = P.lookback + P.skip + 1; const cache = new Map(); const rank = new Array(N).fill(null), picks = new Array(N).fill(null);
  for (let i = first; i < N; i++) { const R = M.selectAt(bars, i, P, custom, filter); R.universe = null; cache.set(i, R); rank[i] = new Map(R.ranked.map(r => [r.sym, r.rank])); picks[i] = R.picks.map(r => r.sym); }
  return { cache, rank, picks, first, P };
}
const colourAt = (bars, K, i, sym, P) => { const r = K.rank[i] ? K.rank[i].get(sym) : undefined; const b = i - M.HEALTH.rankBack >= 0 && K.rank[i - M.HEALTH.rankBack] ? K.rank[i - M.HEALTH.rankBack].get(sym) : undefined; return M.healthOf(bars, i, sym, { rank: r == null ? null : r, rankBefore: b == null ? null : b }, P); };

/** Part 1 — what followed each colour. → { list: { intact, slowing, breaking, all, stretched, notStretched }, zone: {…}, years: { y: { intact: {s,n}, breaking: {s,n} } } } */
export function nameDays(bars, K) {
  const P = K.P; const N = bars.dates.length; const out = { list: {}, zone: {}, years: {} }; for (const pop of ['list', 'zone']) for (const k of [...STATES, 'all', 'stretched', 'notStretched']) out[pop][k] = acc();
  const add = (A, c, i, sym) => { A.n++; for (const h of HORIZONS) { const x = i + h < N ? c[i + h] : null; if (x == null) continue; const r = x / c[i] - 1; A.f[h].s += r; A.f[h].n++; if (r < 0) A.f[h].neg++; }
    if (i + 21 < N) { let low = Infinity, got = 0; for (let k = i + 1; k <= i + 21; k++) if (c[k] != null) { got++; if (c[k] < low) low = c[k]; } if (got) { A.fall.n++; if (low <= c[i] * (1 - FALL)) A.fall.hit++; }
      if (K.rank[i + 21]) { const r = K.rank[i + 21].get(sym); A.out.n++; if (r == null || r > P.holdRank) A.out.hit++; } } };
  for (let i = K.first + M.HEALTH.rankBack; i < N; i++) { if (!K.rank[i]) continue; const onList = new Set(K.picks[i]);
    for (const [sym, r] of K.rank[i]) { if (r > P.holdRank && !onList.has(sym)) continue; const c = bars.sym[sym].c; const h = colourAt(bars, K, i, sym, P); if (!h) continue;
      for (const pop of ['list', 'zone']) { if (pop === 'list' ? !onList.has(sym) : r > P.holdRank) continue; const O = out[pop]; add(O[h.state], c, i, sym); add(O.all, c, i, sym); add(O[h.stretched ? 'stretched' : 'notStretched'], c, i, sym);
        if (pop === 'list' && i + 21 < N && c[i + 21] != null && (h.state === 'intact' || h.state === 'breaking')) { const y = bars.dates[i].slice(0, 4); const Y = out.years[y] || (out.years[y] = { intact: { s: 0, n: 0 }, breaking: { s: 0, n: 0 } }); Y[h.state].s += c[i + 21] / c[i] - 1; Y[h.state].n++; } } } }
  return out;
}

/** Part 2 — the engine's own trades. → { held: { intact, slowing, breaking }, ends: { reason: { n, long, before5: {…}, before10: {…} } }, firstRed, firstAmber } */
export function tradeColours(bars, K, trades) {
  const P = K.P; const at = Object.fromEntries(bars.dates.map((d, i) => [d, i])); const held = { intact: 0, slowing: 0, breaking: 0 }; const ends = {};
  const first = () => ({ n: 0, rets: [], sessions: [], stop: { n: 0, rets: [] } }); const firstRed = first(), firstAmber = first(); let counted = 0, never = { red: 0, amber: 0 };
  const kind = r => /^rank/.test(r) ? 'below rank ' + P.holdRank : r;
  for (const t of trades) { if (t.reason === 'end of data') continue; const ei = at[t.entryDate], xi = at[t.exitDate]; const c = bars.sym[t.sym].c; if (ei == null || xi == null) continue; counted++;
    const col = {}; let fr = null, fa = null; for (let k = ei; k <= xi; k++) { const h = c[k] != null ? colourAt(bars, K, k, t.sym, P) : null; if (!h) continue; col[k] = h.state; if (k < xi) { held[h.state]++; if (fr == null && h.state === 'breaking') fr = k; if (fa == null && h.state !== 'intact') fa = k; } }
    const Kd = kind(t.reason); const X = ends[Kd] || (ends[Kd] = { n: 0, long: 0, before5: { intact: 0, slowing: 0, breaking: 0, n: 0 }, before10: { intact: 0, slowing: 0, breaking: 0, n: 0 } }); X.n++;
    for (const [key, back] of [['before5', 5], ['before10', 10]]) { const k = xi - back; if (k >= ei && col[k]) { X[key][col[k]]++; X[key].n++; } }
    const px = c[xi] != null ? c[xi] : null;
    for (const [F, k, name] of [[firstRed, fr, 'red'], [firstAmber, fa, 'amber']]) { if (k == null || px == null) { never[name]++; continue; } const r = px / c[k] - 1; F.n++; F.rets.push(r); F.sessions.push(xi - k); if (t.reason === 'trailing stop') { F.stop.n++; F.stop.rets.push(r); } } }
  const sum = F => ({ n: F.n, mean: mean(F.rets), median: F.rets.length ? [...F.rets].sort((a, b) => a - b)[Math.floor(F.rets.length / 2)] : null, lower: F.rets.filter(r => r < 0).length, sessions: mean(F.sessions), stop: { n: F.stop.n, mean: mean(F.stop.rets) } });
  return { trades: counted, held, ends, firstRed: sum(firstRed), firstAmber: sum(firstAmber), never };
}

/** The three conditions of MOMENTUM-HEALTH.md, from the two parts. */
export function reading(ND, TC) {
  const m = k => { const a = ND.list[k].f[21]; return a.n ? a.s / a.n * 100 : null; }; const g = m('intact'), a = m('slowing'), r = m('breaking');
  const order = g != null && a != null && r != null && g > a && a > r; const gap = g != null && r != null ? g - r : null;
  const full = Object.entries(ND.years).filter(([, Y]) => Y.intact.n && Y.breaking.n); const ahead = full.filter(([, Y]) => Y.intact.s / Y.intact.n > Y.breaking.s / Y.breaking.n).length;
  const H = TC.held, base = (H.slowing + H.breaking) / Math.max(1, H.intact + H.slowing + H.breaking); const S = TC.ends['trailing stop']; const b = S ? S['before' + READ.before] : null; const warned = b && b.n ? (b.slowing + b.breaking) / b.n : null;
  const c1 = order && gap >= READ.gap, c2 = ahead >= READ.years, c3 = warned != null && base > 0 && warned / base >= READ.lift;
  return { means: { intact: g, slowing: a, breaking: r }, order, gap, years: { compared: full.length, ahead }, base, warned, lift: warned != null && base ? warned / base : null, c1, c2, c3, warning: c1 && c2 && c3 };
}

const pct = (x, d = 1) => x == null ? '—' : (x >= 0 ? '+' : '') + x.toFixed(d) + '%'; const share = (a, b) => b ? (100 * a / b).toFixed(0) + '%' : '—'; const nf = n => Number(n).toLocaleString('en-US');
export function reportLines(R) {
  const L = []; const ND = R.nameDays, TC = R.trades, X = R.reading; const row = (label, A) => `| ${label} | ${nf(A.n)} | ${HORIZONS.map(h => pct(A.f[h].n ? A.f[h].s / A.f[h].n * 100 : null, 2)).join(' | ')} | ${share(A.f[21].neg, A.f[21].n)} | ${share(A.fall.hit, A.fall.n)} | ${share(A.out.hit, A.out.n)} |`;
  const table = (title, O) => { const tot = O.all.n; L.push(`### ${title}`, '', '| colour that day | name-days | next 5 sessions | next 10 | next 21 | down after 21 | fell 10%+ within 21 | out of the top ' + R.params.holdRank + ' after 21 |', '|---|---:|---:|---:|---:|---:|---:|---:|');
    for (const s of STATES) L.push(row(`**${s}** (${share(O[s].n, tot)} of days)`, O[s])); L.push(row('any colour', O.all), row('tagged *stretched*', O.stretched), row('not stretched', O.notStretched), ''); };
  L.push(`# Momentum health — what followed each colour (${R.stamp})`, '',
    `**In one line:** ${X.warning ? 'all three conditions written before the run hold — the colour earns the word "warning"' : 'the conditions written before the run do not all hold — the colour is a description of the price, not a warning'}: over the next 21 sessions a name on the list to hold returned ${pct(X.means.intact, 2)} on average from an *intact* day, ${pct(X.means.slowing, 2)} from a *slowing* day and ${pct(X.means.breaking, 2)} from a *breaking* day.`, '',
    `Run by \`node scripts/backtest-momentum-health.mjs\` on ${R.window.from} → ${R.window.to} (${nf(R.window.days)} sessions), ${R.adjusted ? 'corporate actions applied, ' : ''}${R.members ? 'point-in-time NIFTY 500 membership' : 'every symbol with bars (no membership list)'}. The measures and the three conditions are in \`MOMENTUM-HEALTH.md\` and were committed before this run. Nothing here changes a rule.`, '',
    '## 1. What followed each colour', '', 'Averages over name-days: one name on one day. A name that keeps a colour for twenty days is twenty lines of nearly the same thing, so the counts overstate the evidence; the by-year table is the guard.', '');
  table(`The list to hold (the top ${R.params.topN} after the sector cap)`, ND.list); table(`Every name ranked ${R.params.holdRank} or better`, ND.zone);
  L.push('### Year by year — the list to hold, average return over the next 21 sessions', '', '| year | from an intact day | from a breaking day | intact ahead? |', '|---|---:|---:|---|');
  for (const y of Object.keys(ND.years).sort()) { const Y = ND.years[y]; const g = Y.intact.n ? Y.intact.s / Y.intact.n * 100 : null, r = Y.breaking.n ? Y.breaking.s / Y.breaking.n * 100 : null; L.push(`| ${y} | ${pct(g, 2)} (${nf(Y.intact.n)}) | ${pct(r, 2)} (${nf(Y.breaking.n)}) | ${g == null || r == null ? '—' : g > r ? 'yes' : 'no'} |`); }
  const H = TC.held, hd = H.intact + H.slowing + H.breaking;
  L.push('', '## 2. The engine\'s own trades', '', `${nf(TC.trades)} closed trades of the engine as the paper book runs it. Over all the days a share was held: intact ${share(H.intact, hd)}, slowing ${share(H.slowing, hd)}, breaking ${share(H.breaking, hd)}.`, '',
    '| how the trade ended | trades | colour 5 sessions before: intact / slowing / breaking | colour 10 sessions before: intact / slowing / breaking |', '|---|---:|---|---|');
  for (const [k, e] of Object.entries(TC.ends).sort((a, b) => b[1].n - a[1].n)) { const f = b => b.n ? `${share(b.intact, b.n)} / ${share(b.slowing, b.n)} / ${share(b.breaking, b.n)} (of ${b.n})` : '—'; L.push(`| ${k} | ${nf(e.n)} | ${f(e.before5)} | ${f(e.before10)} |`); }
  const fl = (name, F) => `| the first *${name}* close | ${nf(F.n)} | ${F.sessions != null ? F.sessions.toFixed(0) : '—'} | ${pct(F.mean != null ? F.mean * 100 : null, 2)} | ${pct(F.median != null ? F.median * 100 : null, 2)} | ${share(F.lower, F.n)} | ${pct(F.stop.mean != null ? F.stop.mean * 100 : null, 2)} (${nf(F.stop.n)}) |`;
  L.push('', '### From the first warning to the sale the engine made', '', 'For each trade that showed the colour on a day it was held: the return from that day\'s close to the close the engine sold at. Below zero, the share went on to be sold lower — leaving at the warning would have kept that much; above zero, leaving would have given it up. What the freed money would have done next is not counted.', '',
    '| from | trades that showed it | sessions to the sale, average | average return to the sale | median | sold lower than the warning close | of which ended on the trailing stop: average |', '|---|---:|---:|---:|---:|---:|---:|', fl('breaking', TC.firstRed), fl('slowing or breaking', TC.firstAmber), '',
    '## 3. The reading (conditions written before the run)', '',
    `1. **Green > amber > red over 21 sessions, green ahead of red by ${READ.gap} points or more** — ${pct(X.means.intact, 2)} / ${pct(X.means.slowing, 2)} / ${pct(X.means.breaking, 2)}; the order ${X.order ? 'holds' : 'does not hold'}, the gap is ${X.gap != null ? X.gap.toFixed(2) : '—'} points → **${X.c1 ? 'met' : 'not met'}**.`,
    `2. **Green ahead of red in at least ${READ.years} of the years** — ahead in ${X.years.ahead} of ${X.years.compared} → **${X.c2 ? 'met' : 'not met'}**.`,
    `3. **Trades that ended on the trailing stop: amber or red ${READ.before} sessions before at ${READ.lift} times the usual rate** — ${X.warned != null ? (X.warned * 100).toFixed(0) + '%' : '—'} of them, against ${(X.base * 100).toFixed(0)}% of all held days: ${X.lift != null ? X.lift.toFixed(2) : '—'} times → **${X.c3 ? 'met' : 'not met'}**.`, '',
    X.warning ? '**All three hold: the colour may be called a warning.** It stays information; no exit reads it.' : '**Not all three hold: the colour is shown as a description of the price, with this result in its explanation, and is not called a warning.**', '',
    '## What this does not say', '', '- It is not a test of a sell rule. Section 2\'s last table is the first evidence about one; a rule would need its own hypothesis, bar and portfolio run.', '- A fall inside one session gives no warning: the colour reads closes.', '- The measures were not tuned. Other numbers would give other tables; trying them until one looks good would make the result worthless.', '');
  return L;
}

export async function main(argv = []) {
  const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; }; const flag = k => argv.includes('--' + k);
  const HIST = arg('hist', path.join(ROOT, 'data', 'history')); const files = []; for (const f of (await fs.readdir(HIST).catch(() => []))) if (/^\d{4}\.json$/.test(f)) files.push(JSON.parse(await fs.readFile(path.join(HIST, f), 'utf8')));
  if (!files.length) throw new Error(`no history files in ${HIST}`);
  const custom = (JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'sectors.json'), 'utf8').catch(() => '{"map":{}}'))).map || {};
  const adjustments = JSON.parse(await fs.readFile(arg('adjust', path.join(ROOT, 'data', 'adjustments.json')), 'utf8').catch(() => 'null'));
  const bars = E.buildBars(files, [], { adjustments }); const N = bars.dates.length;
  const memFile = arg('members', path.join(ROOT, 'data', 'membership', 'members.json')); const MEM = !flag('no-members') && existsSync(memFile) ? JSON.parse(await fs.readFile(memFile, 'utf8')) : null; const filter = MEM ? membershipFilter(MEM) : null;
  const config = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8').catch(() => '{}')); const capital = (config.risk && config.risk.capital) || 500000;
  console.log(`history ${bars.dates[0]} → ${bars.dates[N - 1]} (${N} sessions, ${Object.keys(bars.sym).length} symbols)${MEM ? ', point-in-time membership' : ''}`);
  const K = rankings(bars, {}, custom, filter); const ND = nameDays(bars, K);
  const sim = M.simulate(bars, {}, custom, { capital, filter, stale: MEM ? 20 : 0, cache: K.cache }); const TC = tradeColours(bars, K, sim.trades); const X = reading(ND, TC);
  const stamp = arg('stamp', new Date().toISOString().slice(0, 10)); const suffix = (bars.adjusted && bars.adjusted.events ? '-adjusted' : '') + (MEM ? '-members' : '');
  const R = { stamp, window: { from: bars.dates[K.first], to: bars.dates[N - 1], days: N - K.first }, adjusted: !!(bars.adjusted && bars.adjusted.events), members: !!MEM, params: { topN: K.P.topN, holdRank: K.P.holdRank, trail: K.P.trail }, health: M.HEALTH, read: READ, nameDays: ND, trades: TC, reading: X };
  const out = arg('out', path.join(ROOT, 'reports')); await fs.mkdir(out, { recursive: true }); const name = `momentum-health-${stamp}${suffix}`;
  await fs.writeFile(path.join(out, name + '.md'), reportLines(R).join('\n')); await fs.writeFile(path.join(out, name + '.json'), JSON.stringify(R, null, 1));
  const m = X.means; console.log(`list to hold, next 21 sessions: intact ${pct(m.intact, 2)}, slowing ${pct(m.slowing, 2)}, breaking ${pct(m.breaking, 2)}; green ahead of red in ${X.years.ahead} of ${X.years.compared} years`);
  console.log(`trailing-stop trades amber or red ${READ.before} sessions before: ${X.warned != null ? (X.warned * 100).toFixed(0) + '%' : '—'} against ${(X.base * 100).toFixed(0)}% of held days (${X.lift != null ? X.lift.toFixed(2) : '—'}x)`);
  console.log(`conditions: 1 ${X.c1 ? 'met' : 'not met'}, 2 ${X.c2 ? 'met' : 'not met'}, 3 ${X.c3 ? 'met' : 'not met'} → ${X.warning ? 'a warning' : 'a description, not a warning'}`);
  console.log(`wrote reports/${name}.md and .json`); return R;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message || e); process.exit(1); });
