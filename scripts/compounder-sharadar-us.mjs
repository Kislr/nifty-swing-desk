#!/usr/bin/env node
/* Compounder — the survivor-complete US price store, built from Sharadar's bulk files (10 Dec 2026; a home run, like the NSE ones).
 *
 *   node scripts/compounder-sharadar-us.mjs --check     # reads tickers and actions where they lie; prints their vocabulary; writes nothing
 *   node scripts/compounder-sharadar-us.mjs             # the load: price store, filer map, closing events — all into the git-ignored folder
 *   options: --dir <folder holding the three downloads>   --tickers f --actions f --stocks f   --out <folder>   --from 2013-01-01   --reports reports
 *
 * What it reads: the three bulk downloads of Sharadar's Prices plan, as downloaded (.zip) or unzipped (.csv), from
 * compounder/data/us/sharadar/ unless --dir says otherwise: `tickers` (4.7 MB, free), `actions` (12 MB) and `stocks` (920 MB zipped —
 * read as a stream, never into memory). No key and no network anywhere in this script.
 *
 * What it writes, all under compounder/data/us/sharadar/store/ (git-ignored — sharadar.com/terms: the data may not be published):
 *   prices/YYYY.json   the shape of compounder/data/us/prices/YYYY.json — {year, dates, symbols:{T:{o,h,l,c,v,t,u}}, index, splits} — so
 *                      engine.buildBars() and momentum.js read it unchanged. c is closeadj (splits, dividends, spinoffs); o/h/l are scaled by
 *                      closeadj ÷ close, as the Yahoo store scales by adjclose ÷ close; v is Sharadar's split-adjusted volume; t is the day's
 *                      dollar turnover in $ millions (close × volume, both split-adjusted, so the product is what traded); u is closeunadj,
 *                      the price a holder saw that day — market cap on a date is u × the cover-page shares filed by then. The index is the
 *                      Russell 2000 copied by date from the Yahoo store (it stays on Yahoo). The symbol is Sharadar's ticker.
 *   filers.json        SEC filer → its price series: {cik: [{ticker, how: 'cik' | 'tie' | 'name' | 'name-loose', first, last, category, until?}]}. `how: tie`
 *                      is a filer priced through the series Sharadar files under another SEC number — the same listed company
 *                      before it re-registered — as <data>/listing-ties.json lists it (26 Dec 2026). `how: name`
 *                      is a filer Sharadar does not know by CIK whose EDGAR name is in exactly one series' name history while it was
 *                      filing — the companies that reorganised under a new registrant number. Those are for reading before use:
 *                      name-matches.json lists them.
 *   departures.json    per series, the dated events that close a holding under the delisting convention
 *                      (reports/compounder-hypothesis-3-2026-11-23.md, addendum 3): {fileEnd, toleranceDays, haircut, series: {ticker:
 *                      {ended, last, listed, events: [{date, kind, codes, listed, haircut, terms?}]}}}. kind is acquired | failed | forcause | voluntary | otc | unknown; haircut is 0
 *                      for acquired, else 0.30 for a share last listed on NYSE or NYSE American and 0.55 for every other venue. The
 *                      pessimistic row needs no figure from here: every kind but acquired is a total loss.
 *   meta.json          what was read, when, and the counts.
 * And one file that IS for the repository: reports/compounder-sharadar-load-<date>.md — counts only, no row of any Sharadar file.
 *
 * What it keeps: price series (table `stocks`) of domestic common stock — the plain and the primary class, not a secondary class — with
 * a price on or after --from, whose SEC filer the repository knows: a screenable store company (universe.json: domestic, not financial)
 * or a departed filer of the survivor count (survivors.json, SIC outside 6000–6799).
 *
 * What it does not do: rank, test or decide anything — compounder-backtest-us.mjs does that, on this store, by the three conditions of the
 * hypothesis file. And it does not use the cash and stock paid in an acquisition: they are recorded beside the event (`terms`) and the
 * last traded price stands, as the convention was written and as the owner confirmed on 10 Dec 2026, before any price was loaded. */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { csvObjects, parseCsv, cikOf } from './compounder-sharadar-coverage.mjs';
import { cohortDates, activeOn } from './compounder-survivors-us.mjs';
import { readYear, INDEX } from './compounder-prices-us.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_DIR = path.join(ROOT, 'compounder', 'data', 'us', 'sharadar');

/* ---------- the convention, as code (addendum 3 of the hypothesis file) ---------- */
/** Every `action` code of Sharadar's documentation, read 10 Dec 2026. A code outside this list is reported, never guessed at. */
export const CODES = ['acquisitionby', 'acquisitioncash', 'acquisitionelectcash', 'acquisitionelectstock', 'acquisitionof', 'acquisitionstock', 'adrratiosplit', 'bankruptcyliquidation', 'delisted', 'dividend', 'exchangefrom', 'exchangeto', 'initiated', 'listed', 'mergerfrom', 'mergerto', 'namechangefrom', 'namechangeto', 'regulatorydelisting', 'relation', 'sicchangefrom', 'sicchangeto', 'spacmerger', 'spacunitseparation', 'spinoff', 'spinoffdividend', 'split', 'spunofffrom', 'tickerchangefrom', 'tickerchangeto', 'voluntarydelisting'];
/** The codes that close a holding, and the row of the convention each one is. `mergerto` is the row of the company that ceases to exist;
 *  `mergerfrom` and `acquisitionof` are on the survivor's and the acquirer's ticker and close nothing. */
export const CLOSING = { bankruptcyliquidation: 'failed', acquisitionby: 'acquired', mergerto: 'acquired', regulatorydelisting: 'forcause', voluntarydelisting: 'voluntary', delisted: 'unknown' };
/** Two codes on one share on one day: the one further left decides. A company sold out of bankruptcy is a failure. */
export const PRIORITY = ['failed', 'acquired', 'forcause', 'voluntary', 'unknown'];
export const HAIRCUT = { nyse: 0.30, nasdaq: 0.55, other: 0.55 };
export const TOLERANCE_DAYS = 7;   // calendar days within which a code and the last price day, or two codes, are one event

/** NYSE and NYSE American (Sharadar's NYSEMKT; the AMEX of the 1997 paper) → 'nyse'; Nasdaq → 'nasdaq'; over the counter → 'otc';
 *  nothing → 'none'; any other venue (NYSE Arca, BATS, TXSE …) → 'other', which takes the larger haircut. */
export function venueClass(name) {
  const v = String(name || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!v) return 'none';
  if (v.startsWith('OTC') || v === 'PINK' || v === 'PINKSHEETS' || v === 'GREY' || v === 'EXPERT') return 'otc';
  if (v === 'NYSE' || v === 'NYSEMKT' || v === 'NYSEAMERICAN' || v === 'NYSEAMEX' || v === 'AMEX') return 'nyse';
  if (v.startsWith('NASDAQ')) return 'nasdaq';
  return 'other';
}
export const haircutOf = cls => (cls === 'nyse' ? HAIRCUT.nyse : cls === 'nasdaq' ? HAIRCUT.nasdaq : HAIRCUT.other);

const addDays = (date, n) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysApart = (a, b) => Math.abs(Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000;
const isPriceTable = t => /^(stocks|sep)$/i.test((t || '').trim());
const num = s => { if (s == null || s === '') return null; const x = Number(s); return Number.isFinite(x) ? x : null; };
const r4 = x => (x == null ? null : +x.toFixed(4));

/* ---------- reading a bulk download: a .csv, or the first .csv inside a .zip, as a stream ---------- */
/** Where the first .csv of a zip starts, by walking the local file headers (no central directory, so Zip64 archives and entries written
 *  with a data descriptor are read too). → { name, method, start, size } with size null when the header does not give it. */
export async function zipCsvEntry(file) {
  const fh = await fsp.open(file, 'r');
  try {
    let off = 0;
    for (;;) {
      const lh = Buffer.alloc(30); const { bytesRead } = await fh.read(lh, 0, 30, off);
      if (bytesRead < 30 || lh.readUInt32LE(0) !== 0x04034b50) throw new Error(off === 0 ? 'not a zip file' : 'no .csv inside the zip');
      const flags = lh.readUInt16LE(6), method = lh.readUInt16LE(8), nameLen = lh.readUInt16LE(26), extraLen = lh.readUInt16LE(28);
      let csize = lh.readUInt32LE(18), usize = lh.readUInt32LE(22);
      const nb = Buffer.alloc(nameLen + extraLen); await fh.read(nb, 0, nameLen + extraLen, off + 30);
      const name = nb.toString('utf8', 0, nameLen);
      // Zip64: the real sizes are in extra field 0x0001 — uncompressed first, then compressed — when the 32-bit fields are all ones
      for (let p = nameLen; p + 4 <= nb.length;) { const id = nb.readUInt16LE(p), len = nb.readUInt16LE(p + 2); if (id === 1) { let q = p + 4; if (usize === 0xFFFFFFFF && q + 8 <= nb.length) { usize = Number(nb.readBigUInt64LE(q)); q += 8; } if (csize === 0xFFFFFFFF && q + 8 <= nb.length) csize = Number(nb.readBigUInt64LE(q)); } p += 4 + len; }
      const start = off + 30 + nameLen + extraLen; const unknown = (flags & 8) !== 0 && csize === 0;
      if (/\.csv$/i.test(name)) { if (method !== 0 && method !== 8) throw new Error(`${name} uses compression method ${method} — unzip it by hand and pass the .csv`); if (method === 0 && unknown) throw new Error(`${name} is stored without a size — unzip it by hand and pass the .csv`); return { name, method, start, size: unknown ? null : csize }; }
      if (unknown) throw new Error(`no .csv found before ${name}, whose size the zip does not give — unzip by hand and pass the .csv`);
      off = start + csize;
    }
  } finally { await fh.close(); }
}
/** The lines of a bulk download, a chunk's worth at a time (arrays of strings, header line first). Works on a .csv and on a .zip. */
export async function* csvLineChunks(file) {
  const fh = await fsp.open(file, 'r'); const sig = Buffer.alloc(4); await fh.read(sig, 0, 4, 0); await fh.close();
  let stream;
  if (sig.readUInt32LE(0) === 0x04034b50) { const e = await zipCsvEntry(file); const raw = fs.createReadStream(file, e.size != null ? { start: e.start, end: e.start + e.size - 1 } : { start: e.start }); stream = e.method === 8 ? raw.pipe(zlib.createInflateRaw()) : raw; raw.on('error', err => stream.destroy(err)); }
  else stream = fs.createReadStream(file);
  const dec = new TextDecoder('utf-8'); let rest = '', first = true;
  for await (const chunk of stream) {
    let text = rest + dec.decode(chunk, { stream: true }); if (first) { if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1); first = false; }
    const cut = text.lastIndexOf('\n'); if (cut < 0) { rest = text; continue; }
    rest = text.slice(cut + 1); const lines = text.slice(0, cut).split('\n'); for (let i = 0; i < lines.length; i++) if (lines[i].endsWith('\r')) lines[i] = lines[i].slice(0, -1);
    yield lines;
  }
  rest += dec.decode(); if (rest.endsWith('\r')) rest = rest.slice(0, -1); if (rest) yield [rest];
}
/** A small table (tickers, actions) whole: rows as objects keyed by the lower-cased header. */
export async function readTable(file) { const parts = []; for await (const lines of csvLineChunks(file)) parts.push(lines.join('\n')); return csvObjects(parts.join('\n')); }
/** A large table one row at a time: fn(fields, header) for every data row. A quoted field may hold commas, doubled quotes or a line
 *  break. → the header (lower-cased), or null for an empty file. */
export async function eachRow(file, fn) {
  let head = null, pending = null;
  for await (const lines of csvLineChunks(file)) for (let line of lines) {
    if (pending != null) { line = pending + '\n' + line; pending = null; }
    const quoted = line.indexOf('"') >= 0;
    if (quoted) { let q = 0; for (let i = 0; i < line.length; i++) if (line.charCodeAt(i) === 34) q++; if (q % 2) { pending = line; continue; } }
    if (!line) continue; const f = quoted ? parseCsv(line)[0] : line.split(','); if (!f) continue;
    if (!head) { head = f.map(h => h.trim().toLowerCase()); continue; }
    fn(f, head);
  }
  return head;
}

/* ---------- which series are kept, and whose they are ---------- */
/** The filers the repository knows and could screen: store companies (domestic, not financial) and the survivor count's departed
 *  (SIC outside 6000–6799). → Map cik → { name, where: 'store' | 'departed' } */
export function knownFilers({ universe, departed }) {
  const out = new Map();
  for (const [k, d] of Object.entries(departed || {})) { if (d.sic != null && d.sic >= 6000 && d.sic <= 6799) continue; out.set(Number(k), { name: d.name || '', where: 'departed' }); }
  for (const c of (universe && universe.companies) || []) { if (!(c.domestic && !c.financial)) continue; out.set(c.cik, { name: c.name || '', where: 'store' }); }
  return out;
}
/** The categories kept (26 Dec 2026, owner): common stock, the one share class a company is known by — domestic, and the two categories
 *  Sharadar files foreign-domiciled companies under, whose shares trade on a US exchange like any other. A depositary receipt that stands
 *  for a number of shares other than one is left out by SEC number (listing-ties.json): its price times the shares outstanding is not
 *  its market value. */
export const isCommon = cat => /^(domestic|canadian|adr) common stock/i.test(cat || '') && !/secondary/i.test(cat || '');
export const isForeign = cat => /^(canadian|adr) /i.test(cat || '');
/** listing-ties.json → what the load reads from it: the ties, the SEC numbers a tie reaches, the depositary receipts (→ the date its ratio stopped being one, or null: left out). */
export function listingOf(file) {
  const ties = ((file && file.ties) || []).filter(t => t && t.cik != null && t.to != null).map(t => ({ cik: Number(t.cik), to: [].concat(t.to).map(Number), until: t.until || null, seriesFrom: t.seriesFrom || null }));   // seriesFrom: only the series whose first price day is on or after it — where the other SEC number has more than one
  return { ties, also: new Set(ties.flatMap(t => t.to)), depositary: new Map(((file && file.depositary) || []).filter(d => d && d.cik != null).map(d => [Number(d.cik), d.ratioFrom || null])) };
}
/** Tickers rows → the price series kept, and a count of everything left out, by reason. `also`: SEC numbers a tie reaches — their series
 *  are kept though the repository does not know the filer. `depositary`: SEC number → the date its ratio stopped being one, or null. */
export function selectSeries(rows, { filers, from = '2013-01-01', also = null, depositary = null }) {
  const series = new Map(); const stat = { rows: rows.length, priceRows: 0, kept: 0, keptDelisted: 0, foreign: 0, forTies: 0, out: { notCommon: 0, secondaryClass: 0, noCik: 0, filerNotKnown: 0, endedBefore: 0, noPriceDates: 0, depositary: 0 }, categories: {}, exchanges: {} };
  const candidates = [], leftOut = [];   // candidates: every domestic common series, kept or not — the pool a filer can be matched to by name; leftOut: the series the depositary list leaves out
  for (const r of rows) {
    if (!isPriceTable(r.table)) continue; stat.priceRows++;
    const cat = (r.category || '').trim(); stat.categories[cat] = (stat.categories[cat] || 0) + 1;
    if (!/^(domestic|canadian|adr) common stock/i.test(cat)) { stat.out.notCommon++; continue; }
    if (/secondary/i.test(cat)) { stat.out.secondaryClass++; continue; }
    const first = (r.firstpricedate || '').slice(0, 10), last = (r.lastpricedate || '').slice(0, 10);
    if (!first || !last) { stat.out.noPriceDates++; continue; }
    if (last < from) { stat.out.endedBefore++; continue; }
    const s = { ticker: (r.ticker || '').trim(), cik: cikOf(r.secfilings), name: r.name || '', category: cat, exchange: (r.exchange || '').trim(), delisted: /^y/i.test(r.isdelisted || ''), first, last, related: (r.relatedtickers || '').trim() };
    if (!isForeign(cat)) candidates.push(s);   // the pool for a match by name stays domestic: a tie reaches a foreign series by SEC number, never by name
    if (s.cik == null) { stat.out.noCik++; continue; }
    if (depositary && depositary.has(s.cik) && !depositary.get(s.cik)) { stat.out.depositary++; leftOut.push(s.ticker); continue; }
    const known = filers.has(s.cik); if (!known && !(also && also.has(s.cik))) { stat.out.filerNotKnown++; continue; }
    series.set(s.ticker, s); stat.kept++; if (!known) stat.forTies++; if (isForeign(cat)) stat.foreign++; if (s.delisted) stat.keptDelisted++; stat.exchanges[s.exchange || '(none)'] = (stat.exchanges[s.exchange || '(none)'] || 0) + 1;
  }
  return { series, candidates, stat, leftOut };
}
/** A company name reduced to what identifies it: upper case, no punctuation, no state suffix (/DE/), no legal form. `loose` also drops
 *  HOLDING(S) and GROUP — the words a reorganisation under a new holding company adds or removes. */
export function normName(name, loose) {
  let t = String(name || '').toUpperCase().replace(/\s*\/[A-Z]{2,3}\/?\s*$/, '').replace(/&/g, ' AND ').replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(/\bN V\b/g, 'NV').replace(/\bS A\b/g, 'SA').replace(/\bL P\b/g, 'LP').replace(/\bP L C\b/g, 'PLC');
  const drop = new Set(['INC', 'INCORPORATED', 'CORP', 'CORPORATION', 'CO', 'COMPANY', 'LTD', 'LIMITED', 'LLC', 'PLC', 'LP', 'NV', 'SA', 'THE']); if (loose) for (const w of ['HOLDINGS', 'HOLDING', 'GROUP']) drop.add(w);
  const words = t.split(' ').filter(w => w && !drop.has(w)); return words.join(' ');
}
/** The codes the loader reads; every other row (dividends, splits, SIC changes …) is counted and let go. */
const USED = new Set([...Object.keys(CLOSING), 'exchangefrom', 'exchangeto', 'namechangefrom', 'namechangeto', 'acquisitioncash', 'acquisitionstock', 'acquisitionelectcash', 'acquisitionelectstock']);
/** The actions file, streamed: for the tickers in `want`, the rows the loader uses by ticker in date order, and every name the ticker
 *  has carried (the `name` of any of its rows, and the names of its name changes). All rows are counted by code. */
export async function readActions(file, want) {
  const by = new Map(), names = new Map(), ratio = new Map(), codes = {}; let rows = 0, col = null;
  const need = ['date', 'action', 'ticker', 'value', 'contraticker', 'contraname'];
  const head = await eachRow(file, (f, h) => {
    if (!col) { const missing = need.filter(k => !h.includes(k)); if (missing.length) throw new Error(`this does not look like Sharadar's actions table: no column ${missing.join(', ')} (columns found: ${h.join(', ')})`); col = Object.fromEntries([...need, 'name'].map(k => [k, h.indexOf(k)])); }
    rows++; const action = (f[col.action] || '').trim().toLowerCase(); codes[action] = (codes[action] || 0) + 1; const t = (f[col.ticker] || '').trim(); if (want && !want.has(t)) return;
    const name = col.name >= 0 ? f[col.name] || '' : ''; const contraname = (f[col.contraname] || '').trim();
    if (!names.has(t)) names.set(t, new Set()); if (name) names.get(t).add(name); if ((action === 'namechangefrom' || action === 'namechangeto') && contraname) names.get(t).add(contraname);
    if (action === 'adrratiosplit') { if (!ratio.has(t)) ratio.set(t, []); ratio.get(t).push((f[col.date] || '').slice(0, 10)); }   // not a closing event: kept apart, for the depositary list's check
    if (!USED.has(action)) return;
    if (!by.has(t)) by.set(t, []); by.get(t).push({ date: (f[col.date] || '').slice(0, 10), action, value: num(f[col.value]), contraticker: (f[col.contraticker] || '').trim(), contraname });
  });
  if (!head) throw new Error('the actions file is empty'); if (!col) { const missing = need.filter(k => !head.includes(k)); if (missing.length) throw new Error(`this does not look like Sharadar's actions table: no column ${missing.join(', ')} (columns found: ${head.join(', ')})`); }
  for (const list of by.values()) list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { by, names, ratio, codes, rows, unknownCodes: Object.keys(codes).filter(c => !CODES.includes(c)) };
}
/** The filer → series map. By CIK first; then, for a departed filer Sharadar does not know by CIK, by its EDGAR name in exactly one
 *  series' name history (tickers.name, the names on its action rows, namechangefrom / namechangeto) while it was filing. */
export function mapFilers({ series, candidates, names, filers, filings, dates, ties = null, depositary = null }) {
  const out = new Map(); const stat = { byCik: 0, byTie: 0, tieNoSeries: 0, tieUnknownFiler: 0, byName: 0, byNameLoose: 0, nameAmbiguous: 0, tried: 0 }; const nameMatches = [], tieList = [];
  const ofCik = new Map(); for (const s of series.values()) { if (!ofCik.has(s.cik)) ofCik.set(s.cik, []); ofCik.get(s.cik).push(s); }
  for (const s of series.values()) { if (!filers.has(s.cik)) continue;   // kept for a tie only: the repository does not know this filer
    const until = depositary && depositary.get(s.cik); if (!out.has(s.cik)) out.set(s.cik, []); out.get(s.cik).push(Object.assign({ ticker: s.ticker, how: 'cik', first: s.first, last: s.last, category: s.category }, until ? { until } : {})); }
  stat.byCik = out.size;
  // ties (26 Dec 2026): a filer priced through the series Sharadar files under another SEC number — before the name search, so a tied filer is never also matched by name
  for (const t of ties || []) { if (!filers.has(t.cik)) { stat.tieUnknownFiler++; continue; } const list = t.to.flatMap(c => ofCik.get(c) || []).filter(s => !t.seriesFrom || s.first >= t.seriesFrom); if (!list.length) { stat.tieNoSeries++; tieList.push({ cik: t.cik, edgarName: filers.get(t.cik).name, to: t.to, series: [] }); continue; }
    tieList.push({ cik: t.cik, edgarName: filers.get(t.cik).name, to: t.to, until: t.until, series: list.map(s => ({ ticker: s.ticker, sharadarName: s.name, category: s.category, first: s.first, last: s.last })) });
    if (!out.has(t.cik)) out.set(t.cik, []); for (const s of list) out.get(t.cik).push(Object.assign({ ticker: s.ticker, how: 'tie', first: s.first, last: s.last, category: s.category }, t.until ? { until: t.until } : {})); stat.byTie++; }
  const index = [new Map(), new Map()];   // exact, loose: normalised name → Set of candidate tickers
  const cand = new Map(candidates.map(s => [s.ticker, s]));
  const put = (name, ticker) => { for (const k of [0, 1]) { const n = normName(name, k === 1); if (!n) continue; if (!index[k].has(n)) index[k].set(n, new Set()); index[k].get(n).add(ticker); } };
  for (const s of candidates) { put(s.name, s.ticker); for (const n of ((names && names.get(s.ticker)) || [])) put(n, s.ticker); }
  for (const [cik, f] of filers) {
    if (f.where !== 'departed' || out.has(cik)) continue; const fl = filings && (filings[cik] || filings[String(cik)]); if (!fl) continue;
    const active = dates.filter(d => activeOn(fl, d)); if (!active.length) continue; stat.tried++;
    for (const k of [0, 1]) {
      const n = normName(f.name, k === 1); const set = n && index[k].get(n); if (!set) continue;
      const covering = [...set].map(t => cand.get(t)).filter(s => active.some(d => s.first <= d && s.last >= d));
      if (covering.length > 1) { stat.nameAmbiguous++; break; }
      if (covering.length === 1) { const s = covering[0]; const how = k === 0 ? 'name' : 'name-loose'; out.set(cik, [{ ticker: s.ticker, how, first: s.first, last: s.last, category: s.category }]); if (!series.has(s.ticker)) series.set(s.ticker, s);
        if (k === 0) stat.byName++; else stat.byNameLoose++; nameMatches.push({ cik, edgarName: f.name, ticker: s.ticker, sharadarName: s.name, how, first: s.first, last: s.last, activeFrom: active[0], activeTo: active[active.length - 1] }); break; }
    }
  }
  return { map: out, stat, nameMatches, tieList };
}

/* ---------- the events that close a holding ---------- */
/** One series and its action rows → { ended, last, listed, events }. `fileEnd` is the last price day of the whole download. */
export function closingEvents(s, acts, { fileEnd, tolerance = TOLERANCE_DAYS } = {}) {
  acts = acts || [];
  // the venue on a day: the latest exchangeto on or before it; before the first move, that move's exchangefrom; with no move at all, the tickers row
  const moves = acts.filter(a => a.action === 'exchangeto' && a.contraname); const firstFrom = acts.find(a => a.action === 'exchangefrom' && a.contraname);
  const venueOn = date => { let v = firstFrom ? firstFrom.contraname : s.exchange; for (const m of moves) if (m.date <= date) v = m.contraname; return v; };
  // the last venue that was an exchange, as of a day — what the haircut goes by. The tickers row keeps the last listed exchange.
  const listedOn = date => { let v = firstFrom && venueClass(firstFrom.contraname) !== 'otc' ? firstFrom.contraname : null; for (const m of moves) if (m.date <= date && venueClass(m.contraname) !== 'otc') v = m.contraname;
    return v ? venueClass(v) : firstFrom ? 'otc' : venueClass(s.exchange); };
  const raw = [];
  for (const a of acts) if (CLOSING[a.action]) raw.push({ date: a.date, kind: CLOSING[a.action], code: a.action });
  // a move from an exchange to over the counter with no delisting code beside it: "moved over the counter"
  for (const m of moves) { if (venueClass(m.contraname) !== 'otc') continue; const before = venueClass(venueOn(addDays(m.date, -1))); if (before === 'otc' || before === 'none') continue;
    if (raw.some(e => daysApart(e.date, m.date) <= tolerance)) continue; raw.push({ date: m.date, kind: 'otc', code: 'exchangeto' }); }
  raw.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind)));
  // codes within the tolerance of each other are one event; the kind is the first in PRIORITY, the date the earliest
  const events = [];
  for (const e of raw) { const g = events[events.length - 1];
    if (g && daysApart(g.date, e.date) <= tolerance) { g.codes.push(e.code); if (e.kind !== 'otc' && (g.kind === 'otc' || PRIORITY.indexOf(e.kind) < PRIORITY.indexOf(g.kind))) g.kind = e.kind; }
    else events.push({ date: e.date, kind: e.kind, codes: [e.code] }); }
  // the series stops and no code says why: reason not given
  const ended = s.delisted || (fileEnd != null && s.last < addDays(fileEnd, -tolerance));
  if (ended && !events.some(e => daysApart(e.date, s.last) <= tolerance)) events.push({ date: s.last, kind: 'unknown', codes: [] });
  for (const e of events) {
    e.listed = listedOn(e.date); e.haircut = e.kind === 'acquired' ? 0 : haircutOf(e.listed);
    if (e.kind === 'acquired') { const terms = {};
      for (const a of acts) { if (daysApart(a.date, e.date) > tolerance) continue;
        if (a.action === 'acquisitioncash' && a.value != null) terms.cash = (terms.cash || 0) + a.value;
        else if (a.action === 'acquisitionstock' && a.value != null) (terms.stock = terms.stock || []).push({ ratio: a.value, ticker: a.contraticker });
        else if (a.action === 'acquisitionelectcash' && a.value != null) terms.electCash = a.value;
        else if (a.action === 'acquisitionelectstock' && a.value != null) terms.electStock = { ratio: a.value, ticker: a.contraticker };
        else if ((a.action === 'acquisitionby' || a.action === 'mergerto') && a.contraticker) terms.by = a.contraticker; }
      if (Object.keys(terms).length) e.terms = terms; }
  }
  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { ended, last: s.last, listed: listedOn(s.last), events };
}

/* ---------- the price pass ---------- */
/** Streams the stocks file once, keeps the rows of `want` (a Set of tickers) dated `from` or later, and appends them to one temporary
 *  file per year under tmpDir. → { rows, kept, years, fileEnd, seen: Map ticker → {first, last, n} } */
export async function splitPricesByYear(file, want, { from = '2013-01-01', to = null, tmpDir }) {   // `to` (README, D2b): the last day kept, for a store of an earlier window; without it every day from `from` on, as before
  await fsp.mkdir(tmpDir, { recursive: true }); const outs = new Map(); const seen = new Map(); let head = null, col = null, rows = 0, kept = 0, fileEnd = '';
  const need = ['ticker', 'date', 'open', 'high', 'low', 'close', 'volume', 'closeadj', 'closeunadj'];
  for await (const lines of csvLineChunks(file)) {
    const buf = new Map(); let i0 = 0;
    if (!head) { head = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, '').toLowerCase()); const missing = need.filter(k => !head.includes(k)); if (missing.length) throw new Error(`this does not look like Sharadar's stocks table: no column ${missing.join(', ')} (columns found: ${head.join(', ')})`); col = need.map(k => head.indexOf(k)); i0 = 1; }
    for (let i = i0; i < lines.length; i++) { const line = lines[i]; if (!line) continue; rows++;
      const f = line.indexOf('"') >= 0 ? parseCsv(line)[0] : line.split(','); const date = f[col[1]]; if (date > fileEnd) fileEnd = date;
      const t = f[col[0]]; if (date < from || (to && date > to) || !want.has(t)) continue; kept++;
      const y = date.slice(0, 4); const row = [t, date, f[col[2]], f[col[3]], f[col[4]], f[col[5]], f[col[6]], f[col[7]], f[col[8]]].join(',');
      if (!buf.has(y)) buf.set(y, []); buf.get(y).push(row);
      const e = seen.get(t); if (!e) seen.set(t, { first: date, last: date, n: 1 }); else { if (date < e.first) e.first = date; if (date > e.last) e.last = date; e.n++; } }
    for (const [y, list] of buf) { let ws = outs.get(y); if (!ws) { ws = fs.createWriteStream(path.join(tmpDir, y + '.csv')); outs.set(y, ws); } if (!ws.write(list.join('\n') + '\n')) await once(ws, 'drain'); }
  }
  if (!head) throw new Error('the stocks file is empty');
  for (const ws of outs.values()) { ws.end(); await once(ws, 'finish'); }
  return { rows, kept, years: [...outs.keys()].sort(), fileEnd, seen };
}
/** One year's temporary file → the year object of the price store. `indexYear` is the Yahoo store's file of that year, or null. */
export function buildYear(year, text, indexYear) {
  // two passes over the text and no list of rows in between: a real year is a couple of million lines
  const eachLine = fn => { let p = 0; while (p < text.length) { let q = text.indexOf('\n', p); if (q < 0) q = text.length; if (q > p) fn(text.slice(p, q)); p = q + 1; } };
  const dateSet = new Set(); eachLine(line => { const a = line.indexOf(','); dateSet.add(line.slice(a + 1, line.indexOf(',', a + 1))); });
  const dates = [...dateSet].sort(); const pos = new Map(dates.map((d, i) => [d, i])); const N = dates.length; const symbols = {};
  const blank = () => ({ o: new Array(N).fill(null), h: new Array(N).fill(null), l: new Array(N).fill(null), c: new Array(N).fill(null), v: new Array(N).fill(null), t: new Array(N).fill(null), u: new Array(N).fill(null) });
  eachLine(line => { const f = line.split(','); const S = symbols[f[0]] || (symbols[f[0]] = blank()); const k = pos.get(f[1]);
    const o = num(f[2]), h = num(f[3]), l = num(f[4]), close = num(f[5]), v = num(f[6]), adj = num(f[7]), un = num(f[8]); const c = adj != null ? adj : close; if (c == null) return;
    const k2 = adj != null && close ? adj / close : 1;
    S.o[k] = o != null ? r4(o * k2) : null; S.h[k] = h != null ? r4(h * k2) : null; S.l[k] = l != null ? r4(l * k2) : null; S.c[k] = r4(c); S.v[k] = v; S.t[k] = close != null && v != null ? +(close * v / 1e6).toFixed(3) : null; S.u[k] = un != null ? r4(un) : r4(close); });
  const index = { name: INDEX, o: new Array(N).fill(null), h: new Array(N).fill(null), l: new Array(N).fill(null), c: new Array(N).fill(null) };
  if (indexYear && indexYear.index && indexYear.dates) indexYear.dates.forEach((d, i) => { const k = pos.get(d); if (k == null) return; for (const a of ['o', 'h', 'l', 'c']) index[a][k] = indexYear.index[a] ? indexYear.index[a][i] ?? null : null; });
  return { year: Number(year), source: 'sharadar', dates, symbols, index, splits: {} };
}

/* ---------- the whole load ---------- */
const nf = x => Number(x).toLocaleString('en-US'); const pc = (a, b) => (b ? (a / b * 100).toFixed(1) + '%' : '—');
/** Reads the two small tables and works out everything that needs no price: the series kept, the filer map, the closing events. */
export async function plan({ tickersFile, actionsFile, universe, survivors, listing = null, from = '2013-01-01', dates = cohortDates() }) {
  const tickerRows = await readTable(tickersFile); const needT = ['table', 'ticker', 'isdelisted', 'category', 'exchange', 'firstpricedate', 'lastpricedate', 'secfilings']; const haveT = tickerRows.length ? Object.keys(tickerRows[0]) : [];
  const missT = needT.filter(k => !haveT.includes(k)); if (missT.length) throw new Error(`this does not look like Sharadar's tickers table: no column ${missT.join(', ')} (columns found: ${haveT.slice(0, 14).join(', ')})`);
  const filers = knownFilers({ universe, departed: survivors.departed }); const LT = listingOf(listing); const sel = selectSeries(tickerRows, { filers, from, also: LT.also, depositary: LT.depositary });
  const A = await readActions(actionsFile, new Set([...sel.candidates.map(s => s.ticker), ...sel.series.keys(), ...sel.leftOut]));
  const F = mapFilers({ series: sel.series, candidates: sel.candidates, names: A.names, filers, filings: survivors.filings, dates, ties: LT.ties, depositary: LT.depositary });
  // a foreign series kept whose depositary ratio changed inside the window: to be read against the list, never left out by this alone
  const ratioChanged = [...sel.series.values()].filter(s => isForeign(s.category) && (A.ratio.get(s.ticker) || []).some(d => d >= from)).map(s => s.ticker);
  // and the other way: of the series the list leaves out, the ones whose ratio Sharadar's actions show changing at any time — what the files can say for an entry
  const leftOutChanged = sel.leftOut.filter(t => (A.ratio.get(t) || []).length);
  const fileEnd = tickerRows.reduce((m, r) => (isPriceTable(r.table) && (r.lastpricedate || '') > m ? r.lastpricedate.slice(0, 10) : m), '');
  const departures = {}; const count = { ended: 0, byKind: {}, byListed: {}, noCode: 0, movedOtcThenPriced: 0, withTerms: 0, acquired: 0 };
  for (const s of sel.series.values()) { const d = closingEvents(s, A.by.get(s.ticker), { fileEnd }); departures[s.ticker] = d; if (!d.ended) continue; count.ended++;
    const final = d.events[d.events.length - 1]; if (final) { count.byKind[final.kind] = (count.byKind[final.kind] || 0) + 1; if (final.kind !== 'acquired') count.byListed[final.listed] = (count.byListed[final.listed] || 0) + 1; if (!final.codes.length) count.noCode++; if (final.kind === 'acquired') { count.acquired++; if (final.terms && (final.terms.cash != null || final.terms.stock || final.terms.electCash != null)) count.withTerms++; } }
    if (d.events.some(e => e.kind !== 'acquired' && daysApart(e.date, s.last) > 30 && e.date < s.last)) count.movedOtcThenPriced++; }
  return { tickerRows: tickerRows.length, actionRows: A.rows, filers, sel, actions: A, F, fileEnd, departures, count, from, listing: { ties: LT.ties.length, depositary: LT.depositary.size, ratioChanged, leftOut: sel.leftOut.length, leftOutChanged } };
}
export function reportLines(P, X, meta) {
  const S = P.sel.stat, F = P.F.stat, K = P.count; const L = []; const departedKnown = [...P.F.map.keys()].filter(c => (P.filers.get(c) || {}).where === 'departed').length, storeKnown = P.F.map.size - departedKnown;
  const kinds = { acquired: 'acquired or merged (`acquisitionby`, `mergerto`)', failed: 'bankrupt or liquidated (`bankruptcyliquidation`)', forcause: 'delisted by the exchange (`regulatorydelisting`)', voluntary: 'voluntary delisting (`voluntarydelisting`)', otc: 'moved over the counter, no delisting code (`exchangeto`)', unknown: 'reason not given (`delisted`, or no code at all)' };
  L.push(`# The Sharadar load — ${meta.stamp}`, '',
    `Counts from Sharadar's three bulk files (tickers ${nf(P.tickerRows)} rows, actions ${nf(P.actionRows)} rows${X ? `, stocks ${nf(X.rows)} rows to ${X.fileEnd}` : ''}), read where they lie on the owner's computer. No row of any of them is in this report or in the repository, and may not be (sharadar.com/terms); the price store, the filer map and the closing events are in the git-ignored folder. The convention is addendum 3 of \`reports/compounder-hypothesis-3-2026-11-23.md\`.`, '',
    '## The series kept', '',
    '| | series |', '|---|---|',
    `| price series in the Tickers table | ${nf(S.priceRows)} |`,
    `| not common stock (preferred, units, warrants, funds and the rest) | ${nf(S.out.notCommon)} |`, `| a secondary share class | ${nf(S.out.secondaryClass)} |`, `| a depositary receipt whose ratio is not one, by SEC number (\`listing-ties.json\`) | ${nf(S.out.depositary)} |`, `| last price before ${P.from} | ${nf(S.out.endedBefore)} |`, `| no price dates | ${nf(S.out.noPriceDates)} |`, `| no CIK in the row | ${nf(S.out.noCik)} |`, `| a filer the repository does not know (a financial, or never an annual filer in the window) | ${nf(S.out.filerNotKnown)} |`,
    `| **kept** | **${nf(P.sel.series.size)}** (${nf([...P.sel.series.values()].filter(s => s.delisted).length)} delisted) |`, '',
    '## Filers tied to a series', '',
    `${nf(storeKnown)} store companies and ${nf(departedKnown)} departed filers have a price series: ${nf(F.byCik)} by CIK, ${nf(F.byName)} by an exact name in one series' name history and ${nf(F.byNameLoose)} by a name that differs only by HOLDING(S) or GROUP; ${nf(F.byTie || 0)} more are priced through the series Sharadar files under another SEC number — the same listed company before it re-registered — by the ${nf((P.listing || {}).ties || 0)} ties of \`compounder/data/us/listing-ties.json\` (${nf(F.tieNoSeries || 0)} ties found no series, ${nf(F.tieUnknownFiler || 0)} name a filer the repository does not know). Of the series kept, ${nf(S.foreign || 0)} are in the two categories Sharadar files foreign-domiciled companies under (Canadian, ADR), kept since 26 Dec 2026; ${nf(((P.listing || {}).ratioChanged || []).length)} of those carry a change of depositary ratio inside the window and are to be read against the list; of the ${nf((P.listing || {}).leftOut || 0)} series the list leaves out, ${nf(((P.listing || {}).leftOutChanged || []).length)} show a change of ratio in the actions table at some time. (${nf(F.tried)} departed filers without a CIK match were tried; ${nf(F.nameAmbiguous)} had more than one candidate and were left out). The name matches are listed in \`name-matches.json\` beside the store, to be read before they are used.`, '',
    '## How the series that ended, ended', '',
    `${nf(K.ended)} of the kept series have stopped. By the last event of each:`, '',
    '| what happened | series | share |', '|---|---|---|',
    ...Object.keys(kinds).filter(k => K.byKind[k]).map(k => `| ${kinds[k]} | ${nf(K.byKind[k])} | ${pc(K.byKind[k], K.ended)} |`), '',
    `Of the ${nf(K.acquired)} acquisitions, ${nf(K.withTerms)} carry the cash or stock paid (${pc(K.withTerms, K.acquired)}). Of the ${nf(K.ended - K.acquired)} that were not acquisitions, by the last exchange the share was listed on: ${['nyse', 'nasdaq', 'other', 'otc', 'none'].filter(v => K.byListed[v]).map(v => `${v === 'nyse' ? 'NYSE or NYSE American (30%)' : v === 'nasdaq' ? 'Nasdaq (55%)' : v === 'other' ? 'another exchange (55%)' : v === 'otc' ? 'never on an exchange in the record (55%)' : 'no venue given (55%)'} ${nf(K.byListed[v])}`).join(', ') || 'none'}. ${nf(K.noCode)} stopped with no code within ${TOLERANCE_DAYS} days of the last price day. ${nf(K.movedOtcThenPriced)} series have a closing event more than thirty days before their last price day — a share that went on being priced after it left its exchange.`, '',
    `Action codes in the file that the documentation of 10 Dec 2026 does not list: ${P.actions.unknownCodes.length ? P.actions.unknownCodes.map(c => `\`${c}\` (${nf(P.actions.codes[c])})`).join(', ') + ' — read these before the store is used.' : 'none.'}`, '');
  if (X) L.push('## The prices', '',
    `${nf(X.kept)} rows kept of ${nf(X.rows)}, ${X.years[0]}–${X.years[X.years.length - 1]}, for ${nf(X.seen.size)} of the ${nf(P.sel.series.size)} series (${nf(P.sel.series.size - X.seen.size)} have no row from ${P.from} on in this download — on a five- or ten-year plan that is the plan's depth, not a gap). Last price day in the file: ${X.fileEnd}. Series whose last row is not the Tickers table's last price day: ${nf(X.lastDiffers)}.`, '');
  L.push('## What this says and does not say', '',
    '- It says what the store holds and how each departed share is closed. It ranks nothing and tests nothing.',
    '- A haircut is applied by the backtest, not here; the pessimistic row needs none (everything but an acquisition is a total loss).',
    '- The cash and stock paid in an acquisition are recorded and not used: the last traded price stands, as the convention was written (owner, 10 Dec 2026).', '');
  return L;
}

/* ---------- main ---------- */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const argv = process.argv.slice(2); const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; }; const flag = k => argv.includes('--' + k);
  const dir = arg('dir', DEFAULT_DIR); const names = (await fsp.readdir(dir).catch(() => [])).filter(f => /\.(csv|zip)$/i.test(f)).sort();
  const find = re => { const hit = names.filter(f => re.test(f)); return hit.length ? path.join(dir, hit[hit.length - 1]) : null; };
  const tickersFile = arg('tickers', find(/ticker/i)), actionsFile = arg('actions', find(/action/i)), stocksFile = arg('stocks', find(/stock|(^|[^a-z])sep([^a-z]|$)/i));
  const stop = m => { console.error(m); process.exit(2); };
  if (!tickersFile || !actionsFile) stop(`Put Sharadar's bulk downloads (tickers, actions, stocks — the .zip as downloaded) in ${path.relative(ROOT, dir) || dir}, or pass --dir / --tickers / --actions / --stocks. Missing: ${[!tickersFile && 'tickers', !actionsFile && 'actions'].filter(Boolean).join(', ')}.`);
  const universe = JSON.parse(await fsp.readFile(path.join(ROOT, 'compounder', 'data', 'us', 'universe.json'), 'utf8')); const survivors = JSON.parse(await fsp.readFile(path.join(ROOT, 'compounder', 'data', 'us', 'survivors.json'), 'utf8'));
  const from = arg('from', '2013-01-01'); const listing = JSON.parse(await fsp.readFile(path.join(ROOT, 'compounder', 'data', 'us', 'listing-ties.json'), 'utf8').catch(() => 'null'));
  let P; try { P = await plan({ tickersFile, actionsFile, universe, survivors, listing, from }); } catch (e) { stop(e.message); }
  const top = (o, n = 40) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k || '(blank)'} ${nf(v)}`).join(', ');
  console.log(`tickers: ${nf(P.tickerRows)} rows, ${nf(P.sel.stat.priceRows)} price series; kept ${nf(P.sel.series.size)} (${nf([...P.sel.series.values()].filter(s => s.delisted).length)} delisted); last price day ${P.fileEnd}`);
  console.log(`categories of the price series: ${top(P.sel.stat.categories)}`);
  console.log(`exchanges of the series kept: ${top(P.sel.stat.exchanges)}`);
  console.log(`actions: ${nf(P.actionRows)} rows; codes: ${top(P.actions.codes)}`);
  console.log(P.actions.unknownCodes.length ? `CODES NOT IN THE DOCUMENTATION OF 10 DEC 2026: ${P.actions.unknownCodes.join(', ')} — read them against addendum 3 before the load is used` : 'every action code is one the documentation lists');
  console.log(`foreign-domiciled series kept (Canadian, ADR): ${nf(P.sel.stat.foreign)}; depositary receipts left out by the list: ${nf(P.sel.stat.out.depositary)}; ties: ${nf(P.F.stat.byTie)} of ${nf(P.listing.ties)} found their series (${nf(P.F.stat.tieNoSeries)} found none, ${nf(P.F.stat.tieUnknownFiler)} name an unknown filer)`);
  console.log(`foreign series kept with a change of depositary ratio since ${from}: ${P.listing.ratioChanged.length}${P.listing.ratioChanged.length ? ' — read each against listing-ties.json: ' + P.listing.ratioChanged.join(', ') : ''}`);
  console.log(`series the depositary list leaves out: ${P.listing.leftOut}; with a change of ratio in the actions table, at any time: ${P.listing.leftOutChanged.length}${P.listing.leftOutChanged.length ? ' (' + P.listing.leftOutChanged.join(', ') + ')' : ''}`);
  console.log(`filers with a series: ${nf(P.F.map.size)} (${nf(P.F.stat.byCik)} by CIK, ${nf(P.F.stat.byName)} by name, ${nf(P.F.stat.byNameLoose)} by a looser name; ${nf(P.F.stat.nameAmbiguous)} ambiguous, left out)`);
  console.log(`series that ended: ${nf(P.count.ended)} — ${Object.entries(P.count.byKind).map(([k, v]) => `${k} ${nf(v)}`).join(', ')}; no code at the end: ${nf(P.count.noCode)}`);
  if (flag('check')) { if (stocksFile) { let headLine = null; for await (const lines of csvLineChunks(stocksFile)) { headLine = lines[0]; break; } console.log(`stocks: first line — ${headLine}`); } else console.log('stocks: no file found (not needed for --check)'); console.log('\n--check: nothing written.'); process.exit(0); }
  if (!stocksFile) stop('No stocks file found — the load needs it. (--check reads only tickers and actions.)');
  const out = arg('out', path.join(dir, 'store')); const tmpDir = path.join(out, 'tmp'); await fsp.rm(tmpDir, { recursive: true, force: true });
  console.log(`\nreading ${path.basename(stocksFile)} as a stream …`); const t0 = Date.now();
  const X = await splitPricesByYear(stocksFile, new Set(P.sel.series.keys()), { from, tmpDir });
  console.log(`  ${nf(X.rows)} rows read, ${nf(X.kept)} kept, ${X.years.length} years, ${Math.round((Date.now() - t0) / 1000)}s`);
  await fsp.mkdir(path.join(out, 'prices'), { recursive: true });
  for (const y of X.years) { const text = await fsp.readFile(path.join(tmpDir, y + '.csv'), 'utf8'); const yahoo = await readYear(y).catch(() => null); const idx = yahoo ? { dates: yahoo.dates, index: yahoo.index } : null; const f = buildYear(y, text, idx); await fsp.writeFile(path.join(out, 'prices', y + '.json'), JSON.stringify(f)); console.log(`  ${y}: ${f.dates.length} days, ${nf(Object.keys(f.symbols).length)} symbols${idx ? '' : ' (no index: that year is not in the Yahoo store)'}`); }
  await fsp.rm(tmpDir, { recursive: true, force: true });
  X.lastDiffers = [...P.sel.series.values()].filter(s => X.seen.has(s.ticker) && X.seen.get(s.ticker).last !== s.last).length;
  const stamp = new Date().toISOString().slice(0, 10);
  await fsp.writeFile(path.join(out, 'filers.json'), JSON.stringify(Object.fromEntries(P.F.map)));
  await fsp.writeFile(path.join(out, 'name-matches.json'), JSON.stringify(P.F.nameMatches, null, 1));
  await fsp.writeFile(path.join(out, 'ties.json'), JSON.stringify(P.F.tieList, null, 1));   // each tie and the series it reached, for reading — beside the store, not for the repository
  await fsp.writeFile(path.join(out, 'departures.json'), JSON.stringify({ asOf: stamp, fileEnd: X.fileEnd, toleranceDays: TOLERANCE_DAYS, haircut: HAIRCUT, series: P.departures }));
  await fsp.writeFile(path.join(out, 'meta.json'), JSON.stringify({ asOf: stamp, source: 'Sharadar bulk files (tickers, actions, stocks), personal licence — not for publication', from, fileEnd: X.fileEnd, years: X.years, series: P.sel.series.size, priced: X.seen.size, rows: X.kept, filers: P.F.map.size, filersBy: P.F.stat, ended: P.count }, null, 2));
  const OUT = arg('reports', path.join(ROOT, 'reports')); await fsp.mkdir(OUT, { recursive: true }); const rp = path.join(OUT, `compounder-sharadar-load-${stamp}.md`); await fsp.writeFile(rp, reportLines(P, X, { stamp }).join('\n'));
  console.log(`\nwrote ${path.relative(ROOT, out) || out}/ (prices, filers.json, departures.json, name-matches.json, ties.json, meta.json) — not for the repository`);
  console.log(`wrote ${path.relative(ROOT, rp)} — counts only; commit that file and nothing else`);
}
