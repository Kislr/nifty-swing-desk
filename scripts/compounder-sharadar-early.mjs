#!/usr/bin/env node
/* Compounder — the price store for the earlier-years run, built from Sharadar's bulk files (README, D2b; a home run).
 *
 *   node scripts/compounder-sharadar-early.mjs --check     # reads tickers and actions; prints the counts; writes nothing
 *   node scripts/compounder-sharadar-early.mjs             # the load: prices, the series list, the closing events — into a store of its own
 *   options: --dir <folder holding the downloads>   --tickers f --actions f --stocks f   --out <store folder>   --from 2002-07-01 --to 2014-12-31
 *            --index <a file of Russell 2000 closes, README D5>   --reports reports   --stamp YYYY-MM-DD   --made-up
 *
 * Why a second store. compounder-sharadar-us.mjs keeps prices from 2013 on, and only of a series whose SEC filer the repository knows
 * — the store the test of 26 Dec 2026 read, which is not touched here. The earlier-years run (reports/compounder-hypothesis-3-earlier-
 * years-2026-12-27.md) has cohorts from 2 Jan 2003 to 1 Oct 2013 and no EDGAR store to know a filer by: statements and prices are both
 * Sharadar's, tied by Sharadar's own ticker. So this store is open — it does not ask whose a series is:
 *   - every price series of common stock, the plain or the primary class, domestic or foreign-domiciled, SIC outside 6000–6799 — the
 *     rule the fundamentals store keeps its companies by (compounder-sharadar-sf1.mjs), on the same tickers table;
 *   - with a price day inside the window: --from (half a year before the first cohort, for the turnover floor) to --to (the last
 *     holding ends 1 Oct 2014).
 * A depositary receipt that stands for other than one share is not left out here: the fundamentals file says which they are (its share
 * factor), and the adapter leaves them out (README, D3).
 *
 * What it reads: the tickers, actions and stocks downloads, as for the other loader. No key and no network anywhere in this script.
 * What it writes, under compounder/data/us/sharadar/store-early/ (git-ignored — sharadar.com/terms: the data may not be published):
 *   prices/YYYY.json   the same shape as the other store's, so engine.buildBars() reads it unchanged; the index is filled from --index
 *                      where given (README, D5) and is empty otherwise;
 *   series.json        { ticker: { permaticker, category, exchange, sic, first, last, delisted, foreign } }
 *   departures.json    the closing events of every series kept, by the same convention and the same code (closingEvents);
 *   meta.json          what was read, when, and the counts.
 * And one file that IS for the repository: reports/compounder-sharadar-early-load-<date>.md and .json — counts only.
 *
 * What it counts: the series kept and left out, by reason; the price rows and years; the series that ended inside the window, by
 * kind; and — where the tickers table lists the fundamentals table's companies — how many of the companies the fundamentals store
 * will keep have a price series here, and how many have none. */
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTable, readActions, closingEvents, splitPricesByYear, buildYear, isCommon, isForeign, csvLineChunks, TOLERANCE_DAYS, HAIRCUT } from './compounder-sharadar-us.mjs';
import { selectCompanies } from './compounder-sharadar-sf1.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_DIR = path.join(ROOT, 'compounder', 'data', 'us', 'sharadar');
export const FROM = '2002-07-01', TO = '2014-12-31';
const isPriceTable = t => /^(stocks|sep)$/i.test((t || '').trim());
const numOrNull = x => { if (x == null || x === '') return null; const v = Number(x); return Number.isFinite(v) ? v : null; };

/** Tickers rows → the price series kept for the window, and a count of everything left out, by reason. */
export function selectOpen(rows, { from = FROM, to = TO } = {}) {
  const series = new Map(); const stat = { rows: rows.length, priceRows: 0, kept: 0, keptDelisted: 0, keptForeign: 0, noSic: 0, out: { notCommon: 0, secondaryClass: 0, financial: 0, noPriceDates: 0, endedBefore: 0, beganAfter: 0 } };
  for (const r of rows) {
    if (!isPriceTable(r.table)) continue; stat.priceRows++;
    const cat = (r.category || '').trim(); const t = (r.ticker || '').trim(); if (!t) continue;
    if (!/^(domestic|canadian|adr) common stock/i.test(cat)) { stat.out.notCommon++; continue; }
    if (!isCommon(cat)) { stat.out.secondaryClass++; continue; }
    const sic = numOrNull(r.siccode); if (sic != null && sic >= 6000 && sic <= 6799) { stat.out.financial++; continue; }
    const first = (r.firstpricedate || '').slice(0, 10), last = (r.lastpricedate || '').slice(0, 10);
    if (!first || !last) { stat.out.noPriceDates++; continue; }
    if (last < from) { stat.out.endedBefore++; continue; }
    if (first > to) { stat.out.beganAfter++; continue; }
    const s = { ticker: t, permaticker: numOrNull(r.permaticker), name: r.name || '', category: cat, exchange: (r.exchange || '').trim(), sic, first, last, delisted: /^y/i.test(r.isdelisted || ''), foreign: isForeign(cat) };
    series.set(t, s); stat.kept++; if (sic == null) stat.noSic++; if (s.delisted) stat.keptDelisted++; if (s.foreign) stat.keptForeign++;
  }
  return { series, stat };
}

/** The companies the fundamentals store will keep (its own rule, on the same table) against the series kept here, by ticker.
 *  → null when the tickers table lists no company for the fundamentals table. */
export function against(rows, series, { from = FROM, to = TO } = {}) {
  const { keep, stat } = selectCompanies(rows); if (!stat.sf1Rows) return null;
  const priceRow = new Map(); for (const r of rows) if (isPriceTable(r.table)) priceRow.set((r.ticker || '').trim(), r);
  const out = { companies: keep.size, withSeries: 0, without: 0, why: { noPriceSeries: 0, outsideWindow: 0, otherRule: 0 }, differentNumber: 0, seriesWithoutCompany: 0 };
  for (const [t, c] of keep) { const s = series.get(t);
    if (s) { out.withSeries++; if (c.permaticker != null && s.permaticker != null && c.permaticker !== s.permaticker) out.differentNumber++; continue; }
    out.without++; const r = priceRow.get(t); if (!r) { out.why.noPriceSeries++; continue; }
    const first = (r.firstpricedate || '').slice(0, 10), last = (r.lastpricedate || '').slice(0, 10); if (!first || !last || last < from || first > to) out.why.outsideWindow++; else out.why.otherRule++; }
  for (const t of series.keys()) if (!keep.has(t)) out.seriesWithoutCompany++;
  return out;
}

/** The index file of README D5 → { dates, index } for one year, in the shape buildYear copies from; null where the file has nothing for it. */
export function indexYearOf(doc, year) {
  if (!doc || !Array.isArray(doc.dates)) return null; const idx = []; doc.dates.forEach((d, i) => { if (String(d).slice(0, 4) === String(year)) idx.push(i); }); if (!idx.length) return null;
  const col = k => idx.map(i => (doc[k] && doc[k][i] != null ? doc[k][i] : null)); const c = col('c');
  return { dates: idx.map(i => doc.dates[i]), index: { o: doc.o ? col('o') : c, h: doc.h ? col('h') : c, l: doc.l ? col('l') : c, c } };
}

const nf = x => Number(x).toLocaleString('en-US');
export function reportLines(R) {
  const L = []; const s = R.series, a = R.against, x = R.prices;
  L.push(`# The price store for the earlier-years run — the load, counted${R.madeUp ? ' (MADE-UP FILES)' : ''}`, '', `*Written ${R.stamp} by \`scripts/compounder-sharadar-early.mjs\`. README, D2b. Counts only: no ticker, no name and no price of any company is here, and no return was computed. The store is beside Sharadar's files on the owner's computer and never in the repository; the store the test of 26 Dec 2026 read is not touched.*`, '');
  L.push(`**In one line:** ${nf(s.kept)} price series are kept for ${R.from} → ${R.to}${x ? `, ${nf(x.kept)} price rows in ${x.years.length} years` : ''}; ${a ? `${nf(a.withSeries)} of the ${nf(a.companies)} companies the fundamentals store keeps have a series here and ${nf(a.without)} have none` : 'the tickers table lists no company for the fundamentals table, so the two could not be set against each other'}.`, '');
  L.push('## The series', '', '| | |', '|---|---:|', `| price series in the tickers table | ${nf(s.priceRows)} |`, `| not common stock | ${nf(s.out.notCommon)} |`, `| a secondary class | ${nf(s.out.secondaryClass)} |`, `| financial by SIC code (6000–6799) | ${nf(s.out.financial)} |`, `| no price dates | ${nf(s.out.noPriceDates)} |`, `| last price before ${R.from} | ${nf(s.out.endedBefore)} |`, `| first price after ${R.to} | ${nf(s.out.beganAfter)} |`, `| **kept** | **${nf(s.kept)}** |`, '', `Of the kept: ${nf(s.keptForeign)} foreign-domiciled, ${nf(s.keptDelisted)} no longer listed today, ${nf(s.noSic)} with no SIC code. The universe is open: a series is kept for what it is, not for whose it is — the earlier-years run ties statements to prices by Sharadar's own ticker.`, '');
  L.push('## Against the fundamentals table\'s companies', '');
  if (!a) L.push('The tickers table read here lists no company for the fundamentals table. When the fundamentals file is bought its tickers download does; run this again then, or read the count in the dress rehearsal.', '');
  else L.push('| | |', '|---|---:|', `| companies the fundamentals store keeps (its own rule, the same table) | ${nf(a.companies)} |`, `| **with a price series here** | **${nf(a.withSeries)}** |`, `| **with none** | **${nf(a.without)}** |`, `| — no price series in the table at all | ${nf(a.why.noPriceSeries)} |`, `| — a series, but with no price inside the window | ${nf(a.why.outsideWindow)} |`, `| — a series left out by a rule the two tables disagree on (category or SIC) | ${nf(a.why.otherRule)} |`, `| series kept here that are no company of the fundamentals table | ${nf(a.seriesWithoutCompany)} |`, `| tied by ticker but under a different permanent number in the two tables | ${nf(a.differentNumber)} |`, '', 'A company with no price series cannot be in a cohort: it has no market value. A series that is no company of the fundamentals table is never screened. Neither moves a date or a bar; both are said here before any return.', '');
  if (x) L.push('## The prices', '', `${nf(x.rows)} rows read from the stocks table, ${nf(x.kept)} kept (${R.from} → ${R.to}); ${nf(x.priced)} of the ${nf(s.kept)} series have a price row inside the window; years ${x.years[0] || '—'} → ${x.years[x.years.length - 1] || '—'}. The index: ${x.indexYears ? `Russell 2000 closes copied in for ${x.indexYears} of ${x.years.length} years` : 'not filled — no index file was given (README, D5)'}.`, '');
  L.push('## Series that ended inside the window', '', `${nf(R.ended.n)} of the kept series had their last price day by ${R.to}: ${Object.entries(R.ended.byKind).map(([k, v]) => `${k} ${nf(v)}`).join(', ') || 'none'}; ${nf(R.ended.noCode)} with no code at the end. The same convention as the test of 26 Dec 2026, by the same code: an acquired share closes at its last traded price, every other ending takes the haircut of its venue, and the pessimistic row takes every ending but an acquisition as a total loss.`, '');
  L.push('## What this does not say', '', '- Nothing about returns or the benchmark: no return was computed and no statement was read.', '- The companies behind each number are in the store, on the owner\'s computer only.');
  return L;
}

async function findFile(dir, re) { const names = await fsp.readdir(dir).catch(() => []); const hit = names.filter(n => re.test(n) && /\.(zip|csv)$/i.test(n)).sort(); return hit.length ? path.join(dir, hit[hit.length - 1]) : null; }

export async function main(argv = []) {
  const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; }; const flag = k => argv.includes('--' + k);
  const dir = arg('dir', DEFAULT_DIR); const rel = p => path.relative(ROOT, p) || p; const from = arg('from', FROM), to = arg('to', TO);
  const tickersFile = arg('tickers', await findFile(dir, /ticker/i)), actionsFile = arg('actions', await findFile(dir, /action/i)), stocksFile = arg('stocks', await findFile(dir, /stock|(^|[^a-z])sep([^a-z]|$)/i));
  const miss = [!tickersFile && 'tickers', !actionsFile && 'actions'].filter(Boolean);
  if (miss.length) throw new Error(`Put Sharadar's bulk downloads (tickers, actions, stocks — the .zip as downloaded) in ${rel(dir)}, or pass --dir / --tickers / --actions / --stocks. Missing: ${miss.join(', ')}. This runs from home, where the files are.`);
  if (!(from < to)) throw new Error(`--from ${from} is not before --to ${to}`);
  const rows = await readTable(tickersFile); const sel = selectOpen(rows, { from, to }); const ag = against(rows, sel.series, { from, to });
  console.log(`tickers: ${nf(sel.stat.priceRows)} price series; kept ${nf(sel.stat.kept)} for ${from} → ${to} (${nf(sel.stat.keptForeign)} foreign-domiciled, ${nf(sel.stat.keptDelisted)} no longer listed); left out ${Object.entries(sel.stat.out).map(([k, v]) => `${k} ${nf(v)}`).join(', ')}`);
  console.log(ag ? `fundamentals table: ${nf(ag.companies)} companies kept by its rule; ${nf(ag.withSeries)} with a price series here, ${nf(ag.without)} with none (${nf(ag.why.noPriceSeries)} no series at all, ${nf(ag.why.outsideWindow)} outside the window, ${nf(ag.why.otherRule)} by another rule)` : 'fundamentals table: the tickers table lists no company for it — not set against the series');
  const A = await readActions(actionsFile, new Set(sel.series.keys()));
  const fileEnd = rows.reduce((m, r) => (isPriceTable(r.table) && (r.lastpricedate || '') > m ? r.lastpricedate.slice(0, 10) : m), '');
  const departures = {}; const ended = { n: 0, byKind: {}, noCode: 0 };
  for (const s of sel.series.values()) { const d = closingEvents(s, A.by.get(s.ticker), { fileEnd }); departures[s.ticker] = d; if (!d.ended || s.last > to) continue; ended.n++;
    const final = d.events[d.events.length - 1]; if (final) { ended.byKind[final.kind] = (ended.byKind[final.kind] || 0) + 1; if (!final.codes.length) ended.noCode++; } }
  console.log(`actions: ${nf(A.rows)} rows; series that ended by ${to}: ${nf(ended.n)} — ${Object.entries(ended.byKind).map(([k, v]) => `${k} ${nf(v)}`).join(', ') || 'none'}`);
  if (flag('check')) { if (stocksFile) { let headLine = null; for await (const lines of csvLineChunks(stocksFile)) { headLine = lines[0]; break; } console.log(`stocks: first line — ${headLine}`); } else console.log('stocks: no file found (not needed for --check)'); console.log('--check: nothing written.'); return { check: true, series: sel.stat, against: ag, ended }; }
  if (!stocksFile) throw new Error('No stocks file found — the load needs it. (--check reads only tickers and actions.)');
  const out = arg('out', path.join(dir, 'store-early')); const tmpDir = path.join(out, 'tmp'); await fsp.rm(tmpDir, { recursive: true, force: true });
  const indexFile = arg('index', null); const indexDoc = indexFile ? JSON.parse(await fsp.readFile(indexFile, 'utf8')) : null;
  console.log(`reading ${path.basename(stocksFile)} as a stream …`); const t0 = Date.now();
  const X = await splitPricesByYear(stocksFile, new Set(sel.series.keys()), { from, to, tmpDir });
  console.log(`  ${nf(X.rows)} rows read, ${nf(X.kept)} kept, ${X.years.length} years, ${Math.round((Date.now() - t0) / 1000)}s`);
  await fsp.mkdir(path.join(out, 'prices'), { recursive: true }); let indexYears = 0;
  for (const y of X.years) { const text = await fsp.readFile(path.join(tmpDir, y + '.csv'), 'utf8'); const idx = indexYearOf(indexDoc, y); if (idx) indexYears++; const f = buildYear(y, text, idx); await fsp.writeFile(path.join(out, 'prices', y + '.json'), JSON.stringify(f)); console.log(`  ${y}: ${f.dates.length} days, ${nf(Object.keys(f.symbols).length)} symbols${idx ? '' : ' (no index)'}`); }
  await fsp.rm(tmpDir, { recursive: true, force: true });
  const stamp = arg('stamp', new Date().toISOString().slice(0, 10)); const madeUp = flag('made-up');
  const seriesOut = {}; for (const s of sel.series.values()) seriesOut[s.ticker] = { permaticker: s.permaticker, category: s.category, exchange: s.exchange, sic: s.sic, first: s.first, last: s.last, delisted: s.delisted, foreign: s.foreign };
  await fsp.writeFile(path.join(out, 'series.json'), JSON.stringify(seriesOut));
  await fsp.writeFile(path.join(out, 'departures.json'), JSON.stringify({ asOf: stamp, fileEnd: X.fileEnd, toleranceDays: TOLERANCE_DAYS, haircut: HAIRCUT, series: departures }));
  const R = { stamp, madeUp, from, to, series: sel.stat, against: ag, prices: { rows: X.rows, kept: X.kept, years: X.years, priced: X.seen.size, indexYears }, ended };
  await fsp.writeFile(path.join(out, 'meta.json'), JSON.stringify({ asOf: stamp, source: madeUp ? 'made-up files' : 'Sharadar bulk files (tickers, actions, stocks), personal licence — not for publication', from, to, fileEnd: X.fileEnd, years: X.years, series: sel.stat.kept, priced: X.seen.size, rows: X.kept, index: indexFile ? path.basename(indexFile) : null, counts: R }, null, 2));
  const REP = arg('reports', path.join(ROOT, 'reports')); await fsp.mkdir(REP, { recursive: true }); const name = `compounder-sharadar-early-load-${stamp}${madeUp ? '-made-up' : ''}`;
  await fsp.writeFile(path.join(REP, name + '.md'), reportLines(R).join('\n') + '\n'); await fsp.writeFile(path.join(REP, name + '.json'), JSON.stringify(R, null, 1));
  console.log(`wrote ${rel(out)}/ (prices, series.json, departures.json, meta.json) — the store; it stays out of the repository\nwrote reports/${name}.md and .json — counts only${madeUp ? '; MADE-UP: not for the repository' : '; commit those two'}`);
  return R;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message || e); process.exit(1); });
