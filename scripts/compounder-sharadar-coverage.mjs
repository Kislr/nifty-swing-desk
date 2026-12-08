#!/usr/bin/env node
/* Does Sharadar price the companies the US store is missing? A free check, before any subscription (8 Dec 2026).
 *
 *   node scripts/compounder-sharadar-coverage.mjs "C:\Users\you\Downloads\<the tickers file>.zip"
 *   node scripts/compounder-sharadar-coverage.mjs path\to\tickers.csv --out reports
 *   node scripts/compounder-sharadar-coverage.mjs            # looks in compounder/data/us/sharadar/ (git-ignored)
 *
 * The question. reports/compounder-survivors-us-2026-11-23.md counted the companies that were filing 10-Ks on a cohort date, were in
 * the screen's $300M–$10B band by their reported float, and are not in the store today: 1,675 of them, 24,186 company-cohorts. The third
 * hypothesis (reports/compounder-hypothesis-3-2026-11-23.md) needs a price for each on its cohort dates. Sharadar's Tickers table is
 * free to download and says, for every ticker it has ever carried, the SEC filer it belongs to (the CIK, inside `secfilings`), whether
 * it is delisted, and the first and last day it has a price. So the coverage can be counted before a cent is spent:
 *   - how many of the departed companies Sharadar knows by CIK;
 *   - how many of those have a price series (a row in its `stocks` table);
 *   - of the company-cohorts, how many fall between that series' first and last price date.
 * The control: the same match for the companies that ARE in the store. If that comes out low, the CIK is not being read from the file
 * properly and the figures for the departed mean nothing.
 *
 * What it cannot say: that the prices themselves are right, or how deep a plan's history goes (the Tickers file is the same on every
 * plan; the price history bought decides which of these dates can actually be read).
 *
 * Licence (sharadar.com/terms, read 8 Dec 2026): the data is for personal use and may not be published. This script reads the file
 * where it lies and writes only counts, and the EDGAR names of companies Sharadar does NOT have, into the report. Keep the file itself
 * out of the repository: leave it in Downloads, or put it in compounder/data/us/sharadar/, which .gitignore excludes.
 *
 * No key and no network: the file is downloaded by hand from sharadar.com → Bulk downloads → tickers. */
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { cohortDates, activeOn, valueAt, bucketOf, BAND } from './compounder-survivors-us.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_DIR = path.join(ROOT, 'compounder', 'data', 'us', 'sharadar');

/* ---------- the pieces, exported for the tests ---------- */
/** Minimal CSV: quoted or bare fields, doubled quotes inside quotes, commas and line breaks inside quotes, CRLF tolerated. → array of arrays. */
export function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false; if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  for (let i = 0; i < text.length; i++) { const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
    if (ch === '"') q = true; else if (ch === ',') { row.push(cur); cur = ''; } else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (ch !== '\r') cur += ch; }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.length > 1 || (r.length === 1 && r[0] !== ''));
}
/** Rows as objects keyed by the lower-cased header. */
export function csvObjects(text) { const rows = parseCsv(text); if (!rows.length) return []; const head = rows[0].map(h => h.trim().toLowerCase()); return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))); }
/** The CIK inside an SEC filings link, as a number; null when there is none. Handles ...CIK=0000320193, /cik/320193 and /edgar/data/320193/. */
export function cikOf(url) { if (!url) return null; const m = String(url).match(/cik(?:=|\/|%3D)0*(\d{1,10})/i) || String(url).match(/edgar\/data\/0*(\d{1,10})/i); return m ? Number(m[1]) : null; }
/** The files of a .zip, by name → Buffer. Stored and deflated entries only (what a bulk download is); no Zip64. */
export function unzip(buf) {
  let e = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('not a zip file (no end-of-central-directory record)');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const out = {};
  for (let k = 0; k < n; k++) { if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('zip: bad central directory');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen); p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue; if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error('zip: bad local header for ' + name);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28); const data = buf.subarray(start, start + csize);
    if (method === 0) out[name] = Buffer.from(data); else if (method === 8) out[name] = zlib.inflateRawSync(data); else throw new Error(`zip: ${name} uses compression method ${method}, not supported — unzip it by hand and pass the .csv`); }
  return out;
}
const isPrices = t => /^(stocks|sep)$/i.test(t || ''), isFundamentals = t => /^(fundamentals|sf1)$/i.test(t || '');
/** Tickers rows → { cik → { any: [...], prices: [{ticker, category, delisted, first, last}], fundamentals: n } }, and what could not be read. */
export function indexTickers(rows) {
  const by = new Map(); const stat = { rows: rows.length, withCik: 0, noCik: 0, tables: {}, priceRows: 0, delistedPriceRows: 0 };
  for (const r of rows) { const table = (r.table || '').trim(); stat.tables[table] = (stat.tables[table] || 0) + 1; const cik = cikOf(r.secfilings); if (cik == null) { stat.noCik++; continue; } stat.withCik++;
    const e = by.get(cik) || { any: 0, prices: [], fundamentals: 0 }; e.any++; if (isFundamentals(table)) e.fundamentals++;
    if (isPrices(table)) { const delisted = /^y/i.test(r.isdelisted || ''); stat.priceRows++; if (delisted) stat.delistedPriceRows++;
      e.prices.push({ ticker: r.ticker, category: r.category || '', delisted, first: (r.firstpricedate || '').slice(0, 10) || null, last: (r.lastpricedate || '').slice(0, 10) || null }); }
    by.set(cik, e); }
  return { by, stat };
}
/** The departed companies that were in the screen's band on a cohort date, exactly as the survivor count defines them:
 *  an annual report in the previous 456 days, not in the store, not a financial, a reported float inside $300M–$10B. → Map cik → { name, dates, form25, maxFloat }. */
export function departedInBand({ filings, universe, departed, dates }) {
  const inStore = new Set(universe.companies.map(c => c.cik)); const out = new Map();
  for (const date of dates) for (const [k, c] of Object.entries(filings)) { const cik = Number(k); if (inStore.has(cik) || !activeOn(c, date)) continue; const d = departed[cik] || departed[k]; if (!d) continue;
    if (d.sic != null && d.sic >= 6000 && d.sic <= 6799) continue; const fl = valueAt(d.float, date); if (!(fl > 0) || !BAND.includes(bucketOf(fl))) continue;
    const e = out.get(cik) || { name: d.name || c.name, dates: [], form25: (c.delist || []).length > 0, maxFloat: 0 }; e.dates.push(date); e.maxFloat = Math.max(e.maxFloat, fl); out.set(cik, e); }
  return out;
}
const pricedOn = (entry, date) => !!entry && entry.prices.some(p => p.first && p.last && p.first <= date && p.last >= date);
const common = p => /common stock/i.test(p.category);
/** The count. → { companies, cohorts, byYear, control, unmatched } */
export function coverage({ band, tickers, universe, filings, dates }) {
  const C = { n: band.size, known: 0, withPrices: 0, withCommon: 0, pricedSome: 0, pricedAll: 0, form25: 0, form25Priced: 0 }; const K = { n: 0, priced: 0 }; const byYear = {}; const unmatched = [], noPrices = [];
  for (const [cik, e] of band) { const t = tickers.get(cik); if (e.form25) C.form25++;
    if (!t) { unmatched.push({ cik, name: e.name, maxFloat: e.maxFloat, cohorts: e.dates.length, form25: e.form25 }); }
    else { C.known++; if (t.prices.length) { C.withPrices++; if (t.prices.some(common)) C.withCommon++; } else noPrices.push({ cik, name: e.name, maxFloat: e.maxFloat, cohorts: e.dates.length, form25: e.form25 }); }
    let hit = 0; for (const d of e.dates) { const y = d.slice(0, 4); const Y = byYear[y] || (byYear[y] = { n: 0, priced: 0 }); Y.n++; K.n++; if (pricedOn(t, d)) { Y.priced++; K.priced++; hit++; } }
    if (hit) { C.pricedSome++; if (e.form25) C.form25Priced++; } if (hit === e.dates.length) C.pricedAll++; }
  // the control: store companies that could be screened and were filing on a cohort date
  const S = { n: 0, known: 0, withPrices: 0, cohorts: 0, cohortsPriced: 0 };
  for (const c of universe.companies) { if (!(c.domestic && !c.financial)) continue; const f = filings[c.cik]; if (!f) continue; const ds = dates.filter(d => activeOn(f, d)); if (!ds.length) continue;
    S.n++; const t = tickers.get(c.cik); if (t) { S.known++; if (t.prices.length) S.withPrices++; } for (const d of ds) { S.cohorts++; if (pricedOn(t, d)) S.cohortsPriced++; } }
  const big = (a, b) => b.maxFloat - a.maxFloat;
  return { companies: C, cohorts: K, byYear, control: S, unmatched: unmatched.sort(big), noPrices: noPrices.sort(big) };
}
const pc = (a, b) => b ? (a / b * 100).toFixed(1) + '%' : '—'; const nf = x => Number(x).toLocaleString('en-US');
export function reportLines(R, meta) {
  const C = R.companies, K = R.cohorts, S = R.control; const L = [];
  L.push(`# Sharadar's coverage of the companies the US store is missing — ${meta.stamp}`, '',
    `A count made from Sharadar's free Tickers table (${meta.file}; ${nf(meta.stat.rows)} rows, ${nf(meta.stat.priceRows)} of them price series, ${nf(meta.stat.delistedPriceRows)} of those delisted) against \`compounder/data/us/survivors.json\` (as of ${meta.survivorsAsOf}). No price has been seen and nothing was bought. Counts only: the Tickers file itself is not in the repository and may not be (sharadar.com/terms).`, '',
    '## The departed companies in the screen\'s band', '',
    `| | companies | share |`, '|---|---|---|',
    `| in the $300M–$10B band on at least one cohort date, not in the store | ${nf(C.n)} | |`,
    `| known to Sharadar by CIK | ${nf(C.known)} | ${pc(C.known, C.n)} |`,
    `| with a price series | ${nf(C.withPrices)} | ${pc(C.withPrices, C.n)} |`,
    `| with a common-stock price series | ${nf(C.withCommon)} | ${pc(C.withCommon, C.n)} |`,
    `| priced on at least one of its cohort dates | **${nf(C.pricedSome)}** | **${pc(C.pricedSome, C.n)}** |`,
    `| priced on every one of its cohort dates | ${nf(C.pricedAll)} | ${pc(C.pricedAll, C.n)} |`, '',
    `Of the ${nf(C.form25)} that left a Form 25 (they were on an exchange), ${nf(C.form25Priced)} are priced on a cohort date: ${pc(C.form25Priced, C.form25)}.`, '',
    '"Priced on a date" means the date lies between a series\' first and last price day in the Tickers table — the series exists then; the price itself has not been read.', '',
    '## Company-cohorts', '',
    `**${nf(K.priced)} of ${nf(K.n)} departed company-cohorts in the band are priced on the date: ${pc(K.priced, K.n)}.**`, '',
    '| cohort year | departed company-cohorts in the band | priced on the date | share |', '|---|---|---|---|',
    ...Object.keys(R.byYear).sort().map(y => `| ${y} | ${nf(R.byYear[y].n)} | ${nf(R.byYear[y].priced)} | ${pc(R.byYear[y].priced, R.byYear[y].n)} |`), '',
    '## The control: companies that are in the store', '',
    `Of ${nf(S.n)} screenable store companies that were filing on a cohort date, ${nf(S.known)} are known to Sharadar by CIK (${pc(S.known, S.n)}), ${nf(S.withPrices)} with a price series (${pc(S.withPrices, S.n)}); ${nf(S.cohortsPriced)} of their ${nf(S.cohorts)} company-cohorts are priced on the date (${pc(S.cohortsPriced, S.cohorts)}). These companies are listed today, so this should be close to all of them: if it is not, the CIK is not being read from the file as expected (${nf(meta.stat.noCik)} of ${nf(meta.stat.rows)} rows gave no CIK) and the table above undercounts.`, '',
    '## The largest departed companies Sharadar does not know', '',
    R.unmatched.length ? '| company (EDGAR name) | CIK | largest reported float | cohorts in the band | Form 25 |\n|---|---|---|---|---|\n' + R.unmatched.slice(0, 25).map(u => `| ${u.name} | ${u.cik} | $${nf(Math.round(u.maxFloat / 1e6))}M | ${u.cohorts} | ${u.form25 ? 'yes' : ''} |`).join('\n') : 'None.', '',
    `${nf(R.unmatched.length)} in all; ${nf(R.unmatched.filter(u => u.form25).length)} of them left a Form 25. Known to Sharadar but without a price series: ${nf(R.noPrices.length)}. Names and floats are EDGAR's. A company that reorganised under a new registrant number can be missing here and present under the new one.`, '',
    '## What this says and does not say', '',
    '- It says whether the purchase can close the hole the survivor count measured: the share of departed company-cohorts for which a price series exists on the date.',
    '- It does not say the prices are right, and it does not depend on the plan: the Tickers table is the same on every plan. A plan with five or ten years of history reaches only the cohorts inside those years, whatever this table says.',
    '- Float is not market cap, and the band here is by float, as in the survivor count; the rebuild will place companies by price × shares.', '');
  return L;
}

/* ---------- main ---------- */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const argv = process.argv.slice(2); const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; }; const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
  let file = positional[0] || arg('tickers');
  if (!file) { const names = (await fs.readdir(DEFAULT_DIR).catch(() => [])).filter(f => /ticker/i.test(f) && /\.(csv|zip)$/i.test(f)).sort(); if (names.length) file = path.join(DEFAULT_DIR, names[names.length - 1]); }
  if (!file) { console.error('No tickers file. Download "tickers" from sharadar.com → Bulk downloads, then:\n  node scripts/compounder-sharadar-coverage.mjs "<path to the downloaded .zip or .csv>"'); process.exit(2); }
  let buf; try { buf = await fs.readFile(file); } catch (e) { console.error(`cannot read ${file}: ${e.message}`); process.exit(2); }
  let text; if (/\.zip$/i.test(file) || buf.readUInt32LE(0) === 0x04034b50) { const files = unzip(buf); const name = Object.keys(files).find(n => /\.csv$/i.test(n)) || Object.keys(files)[0]; if (!name) { console.error('the zip is empty'); process.exit(2); } console.log(`reading ${name} from ${path.basename(file)}`); text = files[name].toString('utf8'); } else text = buf.toString('utf8');
  const rows = csvObjects(text); const need = ['table', 'ticker', 'isdelisted', 'firstpricedate', 'lastpricedate', 'secfilings']; const have = rows.length ? Object.keys(rows[0]) : [];
  const missing = need.filter(k => !have.includes(k)); if (missing.length) { console.error(`this does not look like Sharadar's Tickers table: no column ${missing.join(', ')} (columns found: ${have.slice(0, 12).join(', ')}${have.length > 12 ? ', …' : ''})`); process.exit(2); }
  const SV = JSON.parse(await fs.readFile(path.join(ROOT, 'compounder', 'data', 'us', 'survivors.json'), 'utf8')); const universe = JSON.parse(await fs.readFile(path.join(ROOT, 'compounder', 'data', 'us', 'universe.json'), 'utf8'));
  const dates = cohortDates(); const { by, stat } = indexTickers(rows);
  console.log(`tickers: ${nf(stat.rows)} rows (${Object.entries(stat.tables).map(([t, n]) => `${t || '?'} ${nf(n)}`).join(', ')}); ${nf(stat.withCik)} with a CIK, ${nf(by.size)} distinct filers; ${nf(stat.priceRows)} price series, ${nf(stat.delistedPriceRows)} delisted`);
  const band = departedInBand({ filings: SV.filings, universe, departed: SV.departed, dates }); const R = coverage({ band, tickers: by, universe, filings: SV.filings, dates });
  const stamp = new Date().toISOString().slice(0, 10); const L = reportLines(R, { stamp, file: path.basename(file), stat, survivorsAsOf: SV.asOf });
  const OUT = arg('out', path.join(ROOT, 'reports')); await fs.mkdir(OUT, { recursive: true }); const rp = path.join(OUT, `compounder-sharadar-coverage-${stamp}.md`); await fs.writeFile(rp, L.join('\n'));
  const C = R.companies, K = R.cohorts, S = R.control;
  console.log(`\ndeparted companies in the band: ${nf(C.n)}; known to Sharadar ${nf(C.known)} (${pc(C.known, C.n)}); with a price series ${nf(C.withPrices)} (${pc(C.withPrices, C.n)}); priced on a cohort date ${nf(C.pricedSome)} (${pc(C.pricedSome, C.n)})`);
  console.log(`departed company-cohorts in the band: ${nf(K.n)}; priced on the date ${nf(K.priced)} (${pc(K.priced, K.n)})`);
  console.log(`control — store companies: ${nf(S.n)}; known ${pc(S.known, S.n)}; company-cohorts priced on the date ${pc(S.cohortsPriced, S.cohorts)}`);
  console.log(`\nwrote ${path.relative(ROOT, rp)} — counts only; commit that file, not the tickers file`);
}
