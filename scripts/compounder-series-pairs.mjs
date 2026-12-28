#!/usr/bin/env node
/* Compounder — the series that carry on past a purchase, counted (README, D0d; the earlier-years file, addendum 4 — 29 Dec 2026).
 *
 *   node scripts/compounder-series-pairs.mjs            # a home run: a second or two, no network, nothing bought
 *   options: --dir <folder holding the tickers download>   --tickers f   --out reports   --from 2003-01-02   --to 2014-10-01   --stamp YYYY-MM-DD
 *
 * Why: where a bought company's price series carries on as its buyer's, the series is not adjusted for the purchase (the merger case,
 * README C3), and a holding followed through it books a return nobody received. A series' end date closes such a holding (D0c) — but
 * the earlier-years run has no end dates until they are looked for. The merger case left a signature that needs no price and no
 * statement: two series filed under one SEC number, one stopping on a day the other carries on.
 *
 * What it reads: Sharadar's Tickers table alone — each price series' SEC number, category and first and last price day — from
 * compounder/data/us/sharadar/ unless --dir says otherwise. It computes no return and ranks nothing.
 *
 * What it counts: among common stock of the one class a company is known by (the load's own rule; a secondary class, preferred, units
 * and funds are not looked at), every pair under one SEC number in which one series' last price day falls in the window — the first
 * purchase and the last exit of the earlier-years run — and the other has prices before that day and for more than a week after it.
 * Apart, for reading and not for the list: the pairs in which the other series only begins after the first stops (a new series for the
 * same registrant: nothing is held across), and those in which it began less than thirty days before (a hand-over).
 *
 * What it writes: reports/compounder-series-pairs-<date>.md and .json — counts only, to commit; and beside the store
 * (compounder/data/us/sharadar/store/, git-ignored) series-pairs.json and series-pairs.txt — the pairs themselves, with Sharadar's
 * tickers and names, for reading against EDGAR. Those two stay out of the repository. What goes into the repository afterwards is
 * the end dates, by SEC number, each with its public source.
 *
 * What it does not catch: a bought company whose continued series is filed under an SEC number other than its buyer's own leaves no
 * such pair. No cheap signature for that case is known; the report says so. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTable } from './compounder-sharadar-us.mjs';
import { cikOf } from './compounder-sharadar-coverage.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const WIN_FROM = '2003-01-02', WIN_TO = '2014-10-01';   // the first purchase and the last exit of the earlier-years run (its file, "The window")
export const CARRY_DAYS = 7, HANDOVER_DAYS = 30, TALK_ABOVE = 100;   // carries on: prices for more than a week after; a hand-over: began under thirty days before; above a hundred pairs, owner and session talk before reading
const addDays = (date, n) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysFrom = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
const isPriceTable = t => /^(stocks|sep)$/i.test((t || '').trim());

/** Tickers rows → the series looked at: common stock of the one class a company is known by, with price days and an SEC number. */
export function commonSeries(rows) {
  const out = []; const stat = { rows: rows.length, priceRows: 0, notCommon: 0, secondaryClass: 0, noPriceDates: 0, noCik: 0 };
  for (const r of rows) { if (!isPriceTable(r.table)) continue; stat.priceRows++; const cat = (r.category || '').trim();
    if (!/^(domestic|canadian|adr) common stock/i.test(cat)) { stat.notCommon++; continue; } if (/secondary/i.test(cat)) { stat.secondaryClass++; continue; }
    const first = (r.firstpricedate || '').slice(0, 10), last = (r.lastpricedate || '').slice(0, 10); if (!first || !last) { stat.noPriceDates++; continue; }
    const cik = cikOf(r.secfilings); if (cik == null) { stat.noCik++; continue; }
    out.push({ ticker: (r.ticker || '').trim(), name: r.name || '', cik, category: cat, first, last }); }
  return { series: out, stat };
}

/** The pairs. For two series A and B under one SEC number, with D = A's last price day:
 *  carried — B has a price on or before D and for more than `carry` days after it (handover: B began less than `handover` days before D);
 *  sequential — B begins after D. `from`/`to` bound D; pass null for no bound. */
export function pairsOf(series, { from = WIN_FROM, to = WIN_TO, carry = CARRY_DAYS, handover = HANDOVER_DAYS } = {}) {
  const byCik = new Map(); for (const s of series) { if (!byCik.has(s.cik)) byCik.set(s.cik, []); byCik.get(s.cik).push(s); }
  const pairs = []; let sequential = 0, shared = 0;
  for (const [cik, list] of byCik) { if (list.length < 2) continue; shared++;
    for (const A of list) { const D = A.last; if ((from && D < from) || (to && D > to)) continue;
      for (const B of list) { if (B === A || B.last <= addDays(D, carry)) continue;
        if (B.first > D) { sequential++; continue; }
        pairs.push({ cik, stop: D, stopped: A, carried: B, handover: daysFrom(B.first, D) < handover }); } } }
  pairs.sort((x, y) => (x.stop < y.stop ? -1 : x.stop > y.stop ? 1 : x.cik - y.cik));
  return { pairs, sequential, shared, ciks: byCik.size };
}

const nf = n => Number(n).toLocaleString('en-US');
export function reportLines(R) {
  const L = []; const C = R.count;
  L.push(`# Compounder — series that carry on past the day another series of the same registrant stops (${R.stamp})`, '',
    `**In one line:** between ${R.window.from} and ${R.window.to}, ${nf(C.pairs)} pair${C.pairs === 1 ? '' : 's'} of series under ${nf(C.ciks)} SEC number${C.ciks === 1 ? '' : 's'} — one series stops while another of the same registrant has prices before that day and after it. ${C.pairs > TALK_ABOVE ? `That is more than ${TALK_ABOVE}: owner and session talk before the list is read.` : C.pairs ? 'Each is to be read against EDGAR before any return is computed.' : 'There is nothing to read.'}`, '',
    `Counted by \`node scripts/compounder-series-pairs.mjs\` (README, D0d; \`reports/compounder-hypothesis-3-earlier-years-2026-12-27.md\`, addendum 4). It reads Sharadar's Tickers table alone — a series' SEC number, category and first and last price day — and computes no return. Counts only are published; the pairs themselves are beside the store and stay out of the repository.`, '',
    '## What was looked at', '', '| | series |', '|---|---:|',
    `| price series in the Tickers table | ${nf(R.read.priceRows)} |`, `| not common stock | ${nf(R.read.notCommon)} |`, `| a secondary share class | ${nf(R.read.secondaryClass)} |`, `| no price days, or no SEC number | ${nf(R.read.noPriceDates + R.read.noCik)} |`,
    `| **looked at** | **${nf(R.read.series)}** under ${nf(R.read.ciks)} SEC numbers, ${nf(R.read.shared)} of which have more than one |`, '',
    '## The count', '', '| in the window | pairs | SEC numbers |', '|---|---:|---:|',
    `| one stops, the other has prices before and after: **to be read** | **${nf(C.pairs)}** | ${nf(C.ciks)} |`,
    `| — of those, the other began less than ${HANDOVER_DAYS} days before (a hand-over; a holding could span it only if bought in those days) | ${nf(C.handover)} | |`,
    `| the other begins only after the first stops (a new series for the same registrant: nothing is held across; not on the list) | ${nf(C.sequential)} | |`, '');
  const years = Object.keys(C.byYear).sort(); if (years.length) L.push('By the year the series stopped: ' + years.map(y => `${y} ${C.byYear[y]}`).join(', ') + '.', '');
  L.push('## Is the signature sound?', '',
    R.known == null ? 'No merger case is on file to try it on.' : `The one case worked by hand (\`compounder/merger-cases.json\`: a purchase completed on ${R.known.completed}) ${R.known.found ? '**is found** by the same rule with no window: the buyer\'s own series stops that day and the bought company\'s carries on under the buyer\'s SEC number.' : '**is not found** by the same rule with no window — the signature does not hold for the one case it was drawn from, and the list above is not to be relied on until that is understood.'}`, '',
    '## What this does not say', '',
    '- Which of the two series was the bought company\'s. That is the reading: each pair against EDGAR, and where the surviving series was the bought company\'s, an end date by SEC number with its public source.',
    '- Anything about a bought company whose continued series is filed under an SEC number other than its buyer\'s own: it leaves no such pair, and no cheap signature for it is known.',
    '- Anything about returns. None is computed here, and none is computed for the earlier years until the list is read.', '');
  return L;
}

export async function main(argv = []) {
  const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const dir = opt('dir', path.join(ROOT, 'compounder', 'data', 'us', 'sharadar')); const out = opt('out', path.join(ROOT, 'reports')); const stamp = opt('stamp', new Date().toISOString().slice(0, 10));
  const names = (await fs.readdir(dir).catch(() => [])).filter(f => /\.(csv|zip)$/i.test(f)).sort(); const hit = names.filter(f => /ticker/i.test(f)); const file = opt('tickers', hit.length ? path.join(dir, hit[hit.length - 1]) : null);
  if (!file) throw new Error(`no tickers download in ${path.relative(ROOT, dir) || dir} — this runs from the computer that holds Sharadar's bulk files (the Tickers table, .zip as downloaded or .csv), or pass --tickers <file>.`);
  const rows = await readTable(file); const need = ['table', 'ticker', 'category', 'firstpricedate', 'lastpricedate', 'secfilings']; const have = rows.length ? Object.keys(rows[0]) : []; const missing = need.filter(k => !have.includes(k));
  if (missing.length) throw new Error(`this does not look like Sharadar's Tickers table: no column ${missing.join(', ')}`);
  const { series, stat } = commonSeries(rows); const from = opt('from', WIN_FROM), to = opt('to', WIN_TO);
  const W = pairsOf(series, { from, to }); const all = pairsOf(series, { from: null, to: null });
  let known = null; try { const c = (JSON.parse(await fs.readFile(opt('cases', path.join(ROOT, 'compounder', 'merger-cases.json')), 'utf8')).cases || [])[0];
    if (c && c.buyerCik != null && c.completed) known = { completed: c.completed, found: all.pairs.some(p => p.cik === Number(c.buyerCik) && Math.abs(daysFrom(p.stop, c.completed)) <= CARRY_DAYS) }; } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const byYear = {}; for (const p of W.pairs) byYear[p.stop.slice(0, 4)] = (byYear[p.stop.slice(0, 4)] || 0) + 1;
  const R = { stamp, window: { from, to }, rules: { CARRY_DAYS, HANDOVER_DAYS, TALK_ABOVE }, read: { rows: stat.rows, priceRows: stat.priceRows, notCommon: stat.notCommon, secondaryClass: stat.secondaryClass, noPriceDates: stat.noPriceDates, noCik: stat.noCik, series: series.length, ciks: W.ciks, shared: W.shared },
    count: { pairs: W.pairs.length, ciks: new Set(W.pairs.map(p => p.cik)).size, handover: W.pairs.filter(p => p.handover).length, sequential: W.sequential, byYear, anyDate: all.pairs.length }, known };
  await fs.mkdir(out, { recursive: true }); const name = `compounder-series-pairs-${stamp}`; await fs.writeFile(path.join(out, name + '.md'), reportLines(R).join('\n') + '\n'); await fs.writeFile(path.join(out, name + '.json'), JSON.stringify(R, null, 1) + '\n');
  const store = opt('store', path.join(dir, 'store')); await fs.mkdir(store, { recursive: true }); const one = s => `${s.ticker} "${s.name}" ${s.first} → ${s.last}`;
  const text = W.pairs.map(p => `SEC ${p.cik} | stops ${p.stop}: ${one(p.stopped)} | carries on: ${one(p.carried)}${p.handover ? ' | hand-over' : ''}`);
  await fs.writeFile(path.join(store, 'series-pairs.json'), JSON.stringify({ stamp, note: "Sharadar's tickers and names: this file stays beside the store and out of the repository.", window: R.window, pairs: W.pairs }, null, 1) + '\n');
  await fs.writeFile(path.join(store, 'series-pairs.txt'), text.join('\n') + (text.length ? '\n' : ''));
  console.log(`tickers: ${nf(stat.rows)} rows, ${nf(stat.priceRows)} price series; looked at ${nf(series.length)} common series under ${nf(W.ciks)} SEC numbers (${nf(W.shared)} with more than one)`);
  console.log(`${from} → ${to}: ${nf(R.count.pairs)} pairs under ${nf(R.count.ciks)} SEC numbers to be read (${nf(R.count.handover)} of them hand-overs); ${nf(R.count.sequential)} where the other series only begins afterwards, not listed`);
  if (known) console.log(`the merger case on file (completed ${known.completed}) ${known.found ? 'is found by the same rule with no window' : 'IS NOT FOUND by the same rule — read the report before relying on the list'}`);
  if (R.count.pairs > TALK_ABOVE) console.log(`more than ${TALK_ABOVE} pairs: talk before reading`);
  if (text.length && text.length <= 40) { console.log(''); for (const t of text) console.log('  ' + t); console.log('  (these lines name Sharadar\'s tickers: they are for reading, not for the repository)'); }
  console.log(`\nwrote reports/${name}.md (and .json) — counts only; commit those\nwrote series-pairs.txt and series-pairs.json beside the store — the pairs, for reading; they stay out of the repository`);
  return R;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { try { await main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); } }
