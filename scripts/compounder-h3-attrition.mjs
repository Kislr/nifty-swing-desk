#!/usr/bin/env node
/* Compounder — what the third hypothesis's run teaches about the companies that left, kept as statistics (26 Dec 2026, owner).
 *
 *   node scripts/compounder-h3-attrition.mjs            # after node scripts/compounder-backtest-us.mjs --h3, from home
 *   options: --detail <backtest-detail.json>  --result <the run's .json in reports/>  --out reports  --min-cell 5
 *
 * Why. The run is made on licensed prices (Sharadar), which may not be published and may one day have to be deleted; results, counts
 * and summary statistics may be kept (sharadar.com/terms). This script reads the run's own detail file — each cohort's members and how
 * every holding that left was closed — and the run's published .json, and writes what a later test on free, survivors-only prices
 * would otherwise have to assume: how many holdings leave inside their year, how, what they were worth when they left, and how far
 * a survivors-only universe is from the full one. It decides nothing and touches nothing of the test.
 *
 * What it writes: reports/compounder-h3-attrition-<stamp>.md and .json — counts and averages only: no ticker, no name, no SEC number,
 * no date of any one company's departure, no price. A return is an average over the holdings of a cell and is printed only for a cell
 * of at least --min-cell holdings (5), so that no figure is one company's; a smaller cell shows its count and no return.
 * It refuses a detail file and a result that are not of the same run (their stamps differ). No key and no network. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const KINDS = ['acquired', 'failed', 'forcause', 'voluntary', 'otc', 'unknown'];
export const KIND_NAME = { acquired: 'acquired or merged', failed: 'bankruptcy or liquidation', forcause: 'delisted by the exchange', voluntary: 'delisted by the company', otc: 'moved over the counter', unknown: 'reason not given' };
const mean = a => (a.length ? a.reduce((p, x) => p + x, 0) / a.length : null);
const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

/** The statistics. detail = backtest-detail.json, result = the run's .json. → { stamp, madeUp, minCell, years: [...], kinds: {bench, top}, gap: [...] } */
export function attrition(detail, result, { minCell = 5 } = {}) {
  if (!detail || !result || !detail.stamp || detail.stamp !== result.stamp) throw new Error(`the detail file (${detail && detail.stamp}) and the result (${result && result.stamp}) are not of the same run — run the backtest again and then this`);
  const cell = () => ({ holdings: 0, left: 0, byKind: Object.fromEntries(KINDS.map(k => [k, 0])), byWhy: {} });
  const years = new Map(); const obs = { bench: Object.fromEntries(KINDS.map(k => [k, []])), top: Object.fromEntries(KINDS.map(k => [k, []])) };
  for (const c of detail.cohorts || []) { const y = c.date.slice(0, 4); if (!years.has(y)) years.set(y, { year: y, cohorts: 0, bench: cell(), top: cell() }); const Y = years.get(y); Y.cohorts++;
    const top = new Set(c.top || []); Y.bench.holdings += (c.benchmark || []).length; Y.top.holdings += top.size;
    for (const x of c.closed || []) { const kind = KINDS.includes(x.kind) ? x.kind : 'unknown'; const o = { gross: x.at - 1, net: (kind === 'acquired' ? x.at : x.at * (1 - (x.haircut || 0))) - 1, days: days(c.date, x.on) };
      for (const k of ['bench', ...(top.has(x.series) ? ['top'] : [])]) { Y[k].left++; Y[k].byKind[kind]++; Y[k].byWhy[x.why || 'event'] = (Y[k].byWhy[x.why || 'event'] || 0) + 1; obs[k][kind].push(o); } } }
  const kinds = {}; for (const k of ['bench', 'top']) { const holdings = [...years.values()].reduce((p, Y) => p + Y[k].holdings, 0); kinds[k] = { holdings, rows: KINDS.map(kind => { const a = obs[k][kind]; const show = a.length >= minCell;
    return { kind, n: a.length, share: holdings ? a.length / holdings : null, meanGross: show ? mean(a.map(o => o.gross)) : null, medianGross: show ? median(a.map(o => o.gross)) : null, meanNet: show ? mean(a.map(o => o.net)) : null, medianDays: show ? median(a.map(o => o.days)) : null }; }) };
    const all = KINDS.flatMap(kind => obs[k][kind]); kinds[k].all = { n: all.length, share: holdings ? all.length / holdings : null, meanGross: all.length >= minCell ? mean(all.map(o => o.gross)) : null, meanNet: all.length >= minCell ? mean(all.map(o => o.net)) : null, medianDays: all.length >= minCell ? median(all.map(o => o.days)) : null }; }
  // the survivors-only gap, from the published result: the same cohorts, the full universe against the companies still listed today
  const full = (result.row1 && result.row1.cohorts) || [], surv = (result.survivors && result.survivors.main && result.survivors.main.cohorts) || []; const sBy = new Map(surv.map(c => [c.date, c])); const gy = new Map();
  for (const c of full) { const s = sBy.get(c.date); if (!s) continue; const y = c.date.slice(0, 4); if (!gy.has(y)) gy.set(y, { year: y, bench: [], benchS: [], top: [], topS: [], nFull: 0, nSurv: 0 }); const G = gy.get(y);
    if (c.ret.bench != null && s.ret.bench != null) { G.bench.push(c.ret.bench); G.benchS.push(s.ret.bench); } if (c.ret.top != null && s.ret.top != null) { G.top.push(c.ret.top); G.topS.push(s.ret.top); } G.nFull += c.n.bench; G.nSurv += s.n.bench; }
  const gap = [...gy.values()].sort((a, b) => a.year.localeCompare(b.year)).map(G => ({ year: G.year, cohorts: G.bench.length, holdingsFull: G.nFull, holdingsSurvivors: G.nSurv, bench: mean(G.bench), benchSurvivors: mean(G.benchS), benchGap: G.bench.length ? mean(G.benchS) - mean(G.bench) : null, top: mean(G.top), topSurvivors: mean(G.topS), topGap: G.top.length ? mean(G.topS) - mean(G.top) : null }));
  return { stamp: detail.stamp, madeUp: !!result.madeUp, minCell, years: [...years.values()].sort((a, b) => a.year.localeCompare(b.year)), kinds, gap };
}

const nf = n => Number(n).toLocaleString('en-US'); const pc = (x, d = 1) => (x == null ? '—' : (x * 100).toFixed(d) + '%'); const sg = (x, d = 1) => (x == null ? '—' : (x >= 0 ? '+' : '') + (x * 100).toFixed(d) + '%');
export function reportLines(A) {
  const L = []; const tot = k => A.years.reduce((p, Y) => ({ holdings: p.holdings + Y[k].holdings, left: p.left + Y[k].left }), { holdings: 0, left: 0 });
  L.push(`# Compounder — what the third hypothesis's run says about the companies that left (${A.stamp})`, '');
  if (A.madeUp) L.push('**MADE-UP FILES, NOT A RESULT.** This was computed on a made-up store; it is a trial of the script and says nothing about any company.', '');
  L.push(`Statistics of the run of ${A.stamp}, from its detail file and its published result (\`node scripts/compounder-h3-attrition.mjs\`). Counts and averages only: no ticker, no name, no date or price of any one company. A return is printed only for a cell of at least ${A.minCell} holdings; a smaller cell shows its count and "—". A holding is one company in one quarterly cohort, held twelve months; the same company is a holding in every cohort it is ranked in.`, '');
  L.push('## Holdings that left inside their year, by cohort year', '', '| cohort year | cohorts | benchmark holdings | left | share | ' + KINDS.map(k => KIND_NAME[k]).join(' | ') + ' | top-decile holdings | left | share |', '|---|---|---|---|---|' + KINDS.map(() => '---|').join('') + '---|---|---|');
  for (const Y of A.years) L.push(`| ${Y.year} | ${Y.cohorts} | ${nf(Y.bench.holdings)} | ${nf(Y.bench.left)} | ${pc(Y.bench.holdings ? Y.bench.left / Y.bench.holdings : null)} | ${KINDS.map(k => nf(Y.bench.byKind[k])).join(' | ')} | ${nf(Y.top.holdings)} | ${nf(Y.top.left)} | ${pc(Y.top.holdings ? Y.top.left / Y.top.holdings : null)} |`);
  { const b = tot('bench'), t = tot('top'); L.push(`| all | ${A.years.reduce((p, Y) => p + Y.cohorts, 0)} | ${nf(b.holdings)} | ${nf(b.left)} | ${pc(b.holdings ? b.left / b.holdings : null)} | ${KINDS.map(k => nf(A.years.reduce((p, Y) => p + Y.bench.byKind[k], 0))).join(' | ')} | ${nf(t.holdings)} | ${nf(t.left)} | ${pc(t.holdings ? t.left / t.holdings : null)} |`, ''); }
  for (const [k, title] of [['bench', 'the benchmark (every ranked company, equal weight)'], ['top', 'the top decile']]) { const K = A.kinds[k];
    L.push(`## How they left and what they were worth — ${title}`, '', '| how | holdings | share of all holdings | mean return to the last price | median | mean after the convention\'s haircut | median days held |', '|---|---|---|---|---|---|---|');
    for (const r of K.rows) L.push(`| ${KIND_NAME[r.kind]} | ${nf(r.n)} | ${pc(r.share, 2)} | ${sg(r.meanGross)} | ${sg(r.medianGross)} | ${sg(r.meanNet)} | ${r.medianDays == null ? '—' : Math.round(r.medianDays)} |`);
    L.push(`| all that left | ${nf(K.all.n)} | ${pc(K.all.share, 2)} | ${sg(K.all.meanGross)} | | ${sg(K.all.meanNet)} | ${K.all.medianDays == null ? '—' : Math.round(K.all.medianDays)} |`, ''); }
  L.push('"Return to the last price" is from the purchase to the last traded price before the holding was closed; "after the haircut" applies the delisting convention of the hypothesis file (an acquisition at the last price; everything else less 30% for a share last on NYSE or NYSE American and 55% for any other venue). Neither includes the cost of trading or what the proceeds earned afterwards.', '');
  L.push('## Survivors only against the full universe, by cohort year', '', 'The same cohorts and the same rules, once on every company that was listed on the date and once on the companies still listed today. The difference is what a test on survivors-only prices overstates.', '', '| cohort year | cohorts | holdings, full | holdings, survivors | benchmark, full | survivors only | overstated by | top decile, full | survivors only | overstated by |', '|---|---|---|---|---|---|---|---|---|---|');
  for (const G of A.gap) L.push(`| ${G.year} | ${G.cohorts} | ${nf(G.holdingsFull)} | ${nf(G.holdingsSurvivors)} | ${sg(G.bench)} | ${sg(G.benchSurvivors)} | ${sg(G.benchGap, 2)} | ${sg(G.top)} | ${sg(G.topSurvivors)} | ${sg(G.topGap, 2)} |`);
  if (A.gap.length) { const m = k => mean(A.gap.filter(G => G[k] != null).map(G => G[k])); L.push(`| mean of the years | | | | ${sg(m('bench'))} | ${sg(m('benchSurvivors'))} | ${sg(m('benchGap'), 2)} | ${sg(m('top'))} | ${sg(m('topSurvivors'))} | ${sg(m('topGap'), 2)} |`); }
  L.push('', 'Returns are the mean twelve-month return of the year\'s cohorts on the verdict row (costs and the delisting convention included).', '',
    '## What this is for, and its limit', '',
    'A later test on free prices sees only the companies that are still listed. These tables say, for this universe (US domestic common stock in the size band, financials out), these years and this screen, how many holdings such a test would be missing each year, how those holdings ended, and by how much the survivors-only figure stands above the full one. They are measurements of this run, not a model: a different rule picks different companies, and the ones that left behave differently under it, so the figures bound such a test and do not replace the prices.', '');
  return L;
}

export async function main(argv) {
  const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
  const OUT = arg('out', path.join(ROOT, 'reports')); const dp = arg('detail', path.join(ROOT, 'compounder', 'data', 'us', 'sharadar', 'store', 'backtest-detail.json'));
  const stop = m => { console.error(m); process.exit(2); }; const read = async p => JSON.parse(await fs.readFile(p, 'utf8'));
  const detail = await read(dp).catch(() => stop(`no detail file at ${dp} — it is written by node scripts/compounder-backtest-us.mjs --h3`));
  let rp = arg('result', null); if (!rp) { const names = (await fs.readdir(OUT).catch(() => [])).filter(f => f.startsWith('compounder-backtest-us-h3-' + detail.stamp) && f.endsWith('.json')).sort(); if (!names.length) stop(`no result of the run of ${detail.stamp} in ${OUT} — pass --result`); rp = path.join(OUT, names[names.length - 1]); }
  const result = await read(rp).catch(() => stop(`cannot read ${rp}`)); let A; try { A = attrition(detail, result, { minCell: Number(arg('min-cell', 5)) }); } catch (e) { stop(e.message); }
  await fs.mkdir(OUT, { recursive: true }); const name = `compounder-h3-attrition-${A.stamp}${A.madeUp ? '-made-up' : ''}`;
  await fs.writeFile(path.join(OUT, name + '.md'), reportLines(A).join('\n') + '\n'); await fs.writeFile(path.join(OUT, name + '.json'), JSON.stringify(A, null, 1));
  const b = A.kinds.bench; console.log(`run of ${A.stamp}: ${nf(b.holdings)} benchmark holdings in ${A.years.reduce((p, Y) => p + Y.cohorts, 0)} cohorts, ${nf(b.all.n)} left inside their year (${pc(b.all.share)})`);
  console.log(`wrote ${path.relative(ROOT, path.join(OUT, name + '.md'))} (and .json) — counts and averages only${A.madeUp ? '; MADE-UP: not for the repository' : '; commit those'}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
