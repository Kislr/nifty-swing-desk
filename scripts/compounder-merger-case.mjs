#!/usr/bin/env node
/* Compounder — one merger's continued series against what a holder received (README, known limit C3; 28 Dec 2026)
 *
 *   node scripts/compounder-merger-case.mjs               # from home: the first case in compounder/merger-cases.json
 *   options: --cik 1635718   --store <the loader's store>   --cases <file>   --out reports
 *
 * The question. Where a company was bought and its price series ends, the test closes the holding at the last traded price. But one
 * filer in the test is priced through a series that does NOT end: Sharadar files the bought company's prices and the buyer's later
 * prices as one series, under the buyer's SEC number (compounder/data/us/listing-ties.json). A holding bought before the purchase and
 * held through it follows that series' adjusted close. Is the step in that adjusted close, across the day of the purchase, what a
 * holder actually received — the cash and the shares of the merger's terms?
 *
 * The working, per share held on the last day of the old company (day 0) and marked at the next close (day 1):
 *   a holder received      cash + stock × (unadjusted close of day 1)              — the terms are public, from the filing in merger-cases.json
 *   the series says        (unadjusted close of day 0) × (adjusted close of day 1 ÷ adjusted close of day 0)
 * and the gap between the two, to the cent. It also says which simpler thing the series' step equals, if it is not the terms:
 * the share ratio alone (the cash left out), or no adjustment at all (the day read as a fall in price). And, where the buyer's own
 * series is in the store, how far the last price of the bought company stood from the terms on that day — the check on "the last
 * traded price already reflects the offer", which is the convention for every other acquisition in the test.
 *
 * What it reads: merger-cases.json (public terms), and from the store beside the downloads filers.json and the price files of the
 * year of the purchase. No network, no key. It changes nothing in any test.
 * What it writes. For the repository: reports/compounder-merger-case-<date>.md and .json — the terms, the two returns and the gap
 * as percentages, and the verdict; no price and no ticker. For the owner's eyes: merger-case-detail.json inside the store folder
 * (git-ignored), with the prices and the cents. Node 20+.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readYear, yearsOnDisk } from './compounder-prices-us.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CENT = 0.01;

/** The working. u0,u1: unadjusted closes of the continued series on day 0 and day 1; c0,c1: its adjusted closes; b0: the buyer's own
 *  unadjusted close on day 0 (null if not in the store). → values per share held on day 0, and which reading the series' step fits. */
export function work({ cash, stock, u0, u1, c0, c1, b0 = null }) {
  const received = cash + stock * u1; const series = u0 * (c1 / c0); const gap = series - received;
  const readings = { 'the terms: the cash and the shares a holder received': received, 'the share ratio alone: the cash is left out': stock * u1, 'no adjustment: the day is read as a fall in price': u1 };
  let fits = null; for (const [k, v] of Object.entries(readings)) if (Math.abs(series - v) <= CENT) { fits = k; break; }
  const offer = b0 != null ? cash + stock * b0 : null;
  return { received, series, gap, agrees: Math.abs(gap) <= CENT, fits: fits || 'none of the three simple readings', retHolder: received / u0 - 1, retSeries: c1 / c0 - 1, gapShare: gap / u0, offer, spread: offer != null ? u0 / offer - 1 : null };
}

const pct = (x, d = 2) => x == null ? '—' : (x >= 0 ? '+' : '') + (x * 100).toFixed(d) + '%';
export function reportLines(R) {
  const C = R.case, W = R.work, L = [];
  L.push(`# Compounder — one merger's continued series against what a holder received (${R.stamp})`, '',
    `**In one line:** across the purchase of ${C.name} (SEC filer ${C.cik}) on ${C.completed}, the price series the test followed ${W.agrees ? 'gives a holder what the merger\'s terms gave, to the cent' : `does not give a holder what the merger's terms gave: it is ${pct(W.gapShare)} of the holding away, and its step equals ${W.fits}`}.`, '',
    `Worked by \`node scripts/compounder-merger-case.mjs\` (README, known limit C3) from the store on the owner's computer. This report carries the public terms and percentages only — no price and no ticker; the prices and the working to the cent are in \`merger-case-detail.json\` beside the store and stay out of the repository.`, '',
    '## The case', '', `- **The terms** (public): ${C.terms}. Source: ${C.source}.`,
    `- **Why this case:** it is the one filer the test prices through a series that continues past the purchase (\`compounder/data/us/listing-ties.json\`). Every other acquired holding is closed at its last traded price.`,
    `- **The two days:** the last close of the bought company, ${R.day0}, and the next close of the same series, ${R.day1}.`, '',
    '## The working, as shares of the holding', '', '| per share held on the last day | return over the two closes |', '|---|---:|',
    `| what a holder received: the cash, and the buyer's shares at the next close | ${pct(W.retHolder)} |`, `| what the series' adjusted close says | ${pct(W.retSeries)} |`, `| the gap (series less holder) | ${pct(W.gapShare)} |`, '',
    `**The series' step equals ${W.fits}.** ${W.agrees ? 'To the cent.' : 'It is not the terms to the cent.'}`, '');
  if (W.spread != null) L.push('## The last traded price against the offer', '', `On its last day the bought company closed ${pct(W.spread)} from the value of the terms at the buyer's close that day. That is the size of what the "last traded price" convention leaves on the table, or takes, for a deal like this one on its final day.`, '');
  L.push('## What it means for the test', '',
    W.agrees ? '- Nothing changes: a holding of this filer bought in the year before the purchase and held through it was valued as a holder would have been.'
      : `- A holding of this filer bought at one of the cohort dates of the year before the purchase and held through it was valued ${pct(W.gapShare)} of itself away from what a holder had. It is one holding among a cohort's — over a thousand in the benchmark, over a hundred in the top decile — so its weight in a cohort is that gap divided by the number held; whether the filer was held, and in which of the two, the test's own run says and this working does not. It is recorded, and the verdict of 26 Dec is not reopened by it (README, C0).`,
    '- It is one case. It says how this series was adjusted, not how every continued series is; the test has one such filer.',
    '- Cash paid for a fraction of a share is not in the working: it is under a cent a share.', '');
  return L;
}

export async function main(argv = []) {
  const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const data = path.join(ROOT, 'compounder', 'data', 'us'); const store = opt('store', path.join(data, 'sharadar', 'store')); const out = opt('out', path.join(ROOT, 'reports')); const stamp = opt('stamp', new Date().toISOString().slice(0, 10));
  const cases = JSON.parse(await fs.readFile(opt('cases', path.join(ROOT, 'compounder', 'merger-cases.json')), 'utf8')).cases || []; const want = opt('cik'); const C = want ? cases.find(c => String(c.cik) === String(want)) : cases[0];
  if (!C) throw new Error(want ? `no case for SEC filer ${want} in merger-cases.json` : 'merger-cases.json has no case');
  let filers; try { filers = JSON.parse(await fs.readFile(path.join(store, 'filers.json'), 'utf8')); } catch (e) { if (e.code === 'ENOENT') throw new Error(`no filers.json in ${store} — this runs from the computer that holds the loaded store.`); throw e; }
  const mine = (filers[C.cik] || []).filter(s => s.how === 'tie'); if (mine.length !== 1) throw new Error(`filer ${C.cik} is tied to ${mine.length} series in filers.json; the working needs exactly one continued series`);
  const G = mine[0].ticker; const own = (filers[C.buyerCik] || []).filter(s => s.ticker !== G && s.last && s.last >= C.completed.slice(0, 8) + '01' && s.last <= C.completed).sort((a, b) => (a.last < b.last ? 1 : -1))[0] || null;
  const pdir = path.join(store, 'prices'); const years = await yearsOnDisk(pdir); const y = C.completed.slice(0, 4); if (!years.includes(y)) throw new Error(`no price file for ${y} in ${pdir}`);
  const bars = []; for (const yy of [y, String(Number(y) + 1)]) { if (!years.includes(yy)) continue; const f = await readYear(yy, pdir); const S = f.symbols[G], B = own ? f.symbols[own.ticker] : null;
    f.dates.forEach((d, k) => { if (S && S.c[k] != null) bars.push({ d, c: S.c[k], u: S.u && S.u[k] != null ? S.u[k] : null, b: B && B.c[k] != null ? (B.u && B.u[k] != null ? B.u[k] : B.c[k]) : null }); }); }
  const i0 = bars.map(b => b.d <= C.completed).lastIndexOf(true); if (i0 < 0 || i0 + 1 >= bars.length) throw new Error(`the continued series has no close on or before ${C.completed}, or none after it`);
  const A = bars[i0], Z = bars[i0 + 1]; if (A.u == null || Z.u == null) throw new Error('the store has no unadjusted close for these days (load it with the current loader: it keeps closeunadj as `u`)');
  const W = work({ cash: C.cash, stock: C.stock, u0: A.u, u1: Z.u, c0: A.c, c1: Z.c, b0: A.b });
  const R = { stamp, case: { cik: C.cik, name: C.name, completed: C.completed, cash: C.cash, stock: C.stock, terms: C.terms, source: C.source }, day0: A.d, day1: Z.d,
    work: { agrees: W.agrees, fits: W.fits, retHolder: +W.retHolder.toFixed(6), retSeries: +W.retSeries.toFixed(6), gapShare: +W.gapShare.toFixed(6), spread: W.spread != null ? +W.spread.toFixed(6) : null } };
  await fs.mkdir(out, { recursive: true }); const name = `compounder-merger-case-${stamp}`; await fs.writeFile(path.join(out, name + '.md'), reportLines(R).join('\n') + '\n'); await fs.writeFile(path.join(out, name + '.json'), JSON.stringify(R, null, 1) + '\n');
  await fs.writeFile(path.join(store, 'merger-case-detail.json'), JSON.stringify({ stamp, note: 'Prices and tickers from the store: this file stays beside the store and out of the repository.', cik: C.cik, series: G, buyerSeries: own ? own.ticker : null, day0: A, day1: Z, perShare: { received: +W.received.toFixed(4), series: +W.series.toFixed(4), gap: +W.gap.toFixed(4), offerOnDay0: W.offer != null ? +W.offer.toFixed(4) : null } }, null, 1) + '\n');
  const c = x => (x < 0 ? '-' : '') + '$' + Math.abs(x).toFixed(2);
  console.log(`${C.name} (${C.cik}), ${A.d} → ${Z.d}, series ${G}${own ? ', buyer\'s own ' + own.ticker : ''}`);
  console.log(`  a holder received ${c(W.received)} a share (${c(C.cash)} + ${C.stock} × ${c(Z.u)});  the series says ${c(W.series)};  gap ${c(W.gap)} (${pct(W.gapShare)})`);
  console.log(`  the series' step equals ${W.fits}${W.agrees ? ' — to the cent' : ''}`); if (W.spread != null) console.log(`  on its last day the bought company closed ${pct(W.spread)} from the terms at the buyer's close (${c(A.u)} against ${c(W.offer)})`);
  console.log(`wrote reports/${name}.md (and .json) — percentages only; commit those\nwrote merger-case-detail.json beside the store — the prices and the cents; it stays out of the repository`);
  return R;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message || e); process.exit(1); });
