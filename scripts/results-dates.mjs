#!/usr/bin/env node
/* Quarterly results dates → data/results/events.json (PEAD, reports/pead-hypotheses-2026-11-13.md).
 *
 * The post-earnings-announcement-drift test needs, for every name that was ever in the NIFTY 500, the date and time NSE
 * published each quarterly result. NSE has it in two lists, both behind the same bot filter that refuses cloud IPs, so this is a
 * home run like the backfill and the corporate-actions pull:
 *   1. Financial results  (nseindia.com → Companies → Corporate filings → Financial Results): one row per filing with the
 *      exchange dissemination time — the primary source, because the time decides which day's close first reflects the news.
 *   2. Board meetings     (… → Board Meetings, purpose "Financial Results"): the meeting date only; the fallback for filings the
 *      first list lacks (older years, re-filings), tagged `bm` so the backtest can treat them as after-the-close announcements.
 *
 *   3. Integrated filing  (… → Integrated Filing → Financials; added 19 Nov 2026): since the quarter filed from April 2025 the results
 *      go here and list 1 is all but empty (interim audit A2: 25% of 2025's events and none of 2026's carried a time). Same content —
 *      symbol, broadcast time, quarter end — in pages of 1,000; read as list 1 (`fr`), raw pages saved as if-<from>-<to>-p<n>.json.
 *
 *   node scripts/results-dates.mjs                       # all three lists, from the first history date to today, in 90-day windows
 *   node scripts/results-dates.mjs --from 2017-01-01 --to 2026-12-31
 *   node scripts/results-dates.mjs --csv CF-FR-equities-*.csv [--csv CF-BM-equities-*.csv]   # the pages' CSV downloads instead of the API
 *   node scripts/results-dates.mjs --reparse             # rebuild events.json from data/results/raw/ without touching NSE
 *   node scripts/results-dates.mjs --tail                # the daily job's top-up (2 Dec 2026): only what has been filed since the last saved window
 *   options: --no-bm (results list only)   --dry (print, write nothing)   --out file   --raw dir, --hist dir, --pause ms (the tests)
 *
 * The daily top-up (--tail; owner, 1 Dec 2026: the "buy if you can" tag is only as new as the trade list). The daily job runs it after the
 * snapshot is committed. Each list is asked once, from the last day any saved window reaches — that day again, because the run before
 * ended in the evening and results go on arriving until midnight — to today, and the answers are saved under data/results/raw/tail/ as the
 * home run saves its own; then events.json is rebuilt from every saved answer, exactly as --reparse does, so the file is the same whichever
 * way it was written. If NSE does not answer, nothing is rewritten and the script says so and ends without an error: the snapshot and the
 * digest are done by then, and the fallback is the home top-up (BACKFILL.md, "Results dates — the top-up"). A home run of the full pull
 * removes the tail files its own windows now cover. Whether NSE's filings lists answer a GitHub runner was not known when this was
 * written — the market-watch call does; this mode makes the first visit the way that call does (scripts/nse.mjs).
 *
 * Every API response is saved verbatim under data/results/raw/<list>-<from>-<to>.json before it is parsed, so that if NSE's field
 * names differ from the ones this script knows, the fix is a --reparse in the next session, not another evening at home. Field
 * detection is by name pattern (symbol; a dissemination / broadcast / filing timestamp; a meeting date; the period) and the first
 * record's keys are printed, as corporate-actions.mjs does. Symbols are canonicalised to today's ticker through
 * data/membership/src/symbolchange.csv (the same chain the membership list uses), so an event filed under an old ticker lands on
 * the symbol the history files carry. Output: { built, from, to, sources, symbols: { SYM: [{date, time|null, period|null, src}] } }
 * de-duplicated per symbol and date, plus reports/results-dates-<date>.md with the coverage by year — read that before the backtest:
 * if the results list starts in, say, 2019, the PEAD window starts there and the hypothesis file says what that means. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { parseSymbolChanges, canonical } from './membership.mjs';
import { nseSession as nseVisit } from './nse.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const E = require(path.join(ROOT, 'engine.js'));
const args = process.argv.slice(2); const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; }; const flag = n => args.includes('--' + n);
const csvs = []; args.forEach((a, i) => { if (a === '--csv' && args[i + 1]) csvs.push(args[i + 1]); });
const DATA = path.join(ROOT, 'data'); const HIST = opt('hist', path.join(DATA, 'history')); const RAW = opt('raw', path.join(DATA, 'results', 'raw')); const TAIL = path.join(RAW, 'tail'); const OUT = opt('out', path.join(DATA, 'results', 'events.json'));
const FILINGS_PAGE = '/companies-listing/corporate-filings-financial-results'; const TAIL_MODE = flag('tail'); const CALL_MS = 15000, TRIES = TAIL_MODE ? 2 : 4, PAUSE = +opt('pause', 900), RETRY = opt('pause') != null ? +opt('pause') : 2500;   // the daily job asks twice and never waits longer than this for one answer: a refusal costs it about a minute
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const HDR = { 'User-Agent': UA, Accept: 'application/json, text/plain, */*', 'Accept-Language': 'en-US,en;q=0.9' };
// NSE's host. From some connections www.nseindia.com now redirects to www.nseindia.in (seen 19 Nov 2026 from a home connection in India), and
// fetch drops the Cookie header when a redirect crosses hosts, so session() notes where the first visit ended up and the API calls go there.
let ORIGIN = opt('host', 'https://www.nseindia.com');
const hdr = cookie => Object.assign({}, HDR, { Referer: ORIGIN + FILINGS_PAGE, Cookie: cookie });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/* ---------- parsing ---------- */
/** "13-Nov-2026 18:32:11" / "13-11-2026" / "2026-11-13T18:32:11" / "13 Nov 2026" → { date: ISO, time: 'HH:MM' | null } or null. */
export function parseStamp(s) {
  if (s == null) return null; s = String(s).trim(); if (!s || /^(-|null|na|n\/a)$/i.test(s)) return null;
  let date = null, m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) date = `${m[1]}-${m[2]}-${m[3]}`;
  else if ((m = s.match(/^(\d{1,2})[-\s\/]([A-Za-z]{3})[a-z]*[-\s\/](\d{4})/))) { const k = MON.indexOf(m[2].slice(0, 3).toUpperCase()); if (k >= 0) date = `${m[3]}-${String(k + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  else if ((m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/))) date = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if (!date) return null;
  const t = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM|am|pm)?/); let time = null;
  if (t) { let h = +t[1]; const mm = t[2]; if (t[3]) { const pm = /pm/i.test(t[3]); if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; } time = `${String(h).padStart(2, '0')}:${mm}`; }
  return { date, time };
}
const findKey = (obj, patterns) => { const keys = Object.keys(obj); for (const p of patterns) { const k = keys.find(k => p.test(k)); if (k) return k; } return null; };
/** One record of either list → { symbol, date, time, period, src } or null. `src` 'fr' (financial results) or 'bm' (board meeting). */
export function normaliseRecord(r, src) {
  if (!r || typeof r !== 'object') return null;
  const symK = findKey(r, [/^symbol$/i, /^sm_symbol$/i, /symbol/i]); if (!symK || !r[symK]) return null;
  const symbol = String(r[symK]).trim().toUpperCase(); if (!/^[A-Z0-9&.\-]{1,20}$/.test(symbol)) return null;
  let stampK, stamp = null;
  if (src === 'fr') { stampK = findKey(r, [/exchdisstime/i, /dissem/i, /broadcast/i, /^an_dt$/i, /filing\s*date/i, /filingdate/i, /^date$/i, /date/i]); stamp = stampK ? parseStamp(r[stampK]) : null; }
  else { stampK = findKey(r, [/^bm_date$/i, /meeting\s*date/i, /meetingdate/i, /^bm_timestamp$/i, /^date$/i, /date/i]); stamp = stampK ? parseStamp(r[stampK]) : null; if (stamp) stamp.time = null;   // a meeting date says nothing about the hour the result went out
    const purposeK = findKey(r, [/purpose/i, /^bm_desc$/i, /desc/i, /subject/i]); if (purposeK && !/result|financial|quarter|audited|unaudited/i.test(String(r[purposeK]))) return null; }
  if (!stamp) return null;
  const perK = findKey(r, [/^relatingto$/i, /^period$/i, /relating/i, /^qe$/i, /^qe_date$/i, /quarter/i, /^todate$/i, /^to_date$/i]); const period = perK && r[perK] ? String(r[perK]).trim() : null;
  if (src === 'fr') { const kind = findKey(r, [/^period$/i, /periodicity/i]); if (kind && r[kind] && /annual|half|nine/i.test(String(r[kind])) && !/quarter/i.test(String(r[kind]))) return { symbol, date: stamp.date, time: stamp.time, period, src, skip: String(r[kind]) }; }
  return { symbol, date: stamp.date, time: stamp.time, period, src };
}
export function parseCSV(text) { const rows = []; let row = [], cell = '', q = false; for (let i = 0; i < text.length; i++) { const ch = text[i];
  if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
  else if (ch === '"') q = true; else if (ch === ',') { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch; }
  if (cell || row.length) { row.push(cell); rows.push(row); } return rows.filter(r => r.some(c => c.trim())); }
const listOf = j => Array.isArray(j) ? j : j && typeof j === 'object' ? (j.data || j.rows || j.results || Object.values(j).find(v => Array.isArray(v)) || []) : [];

/** rows (already normalised) → events keyed by canonical symbol, de-duplicated per symbol+date; a `bm` event is dropped when an `fr`
 *  event for the same symbol sits within 3 days of it (the filing the meeting produced).
 *  Two filings of one symbol on one day (2 Dec 2026, owner's instruction): the earliest gives the event its time — the hour the result first
 *  went out. Until then the sort did not order them (it answered "first" both ways round), so the choice was the sort's: the earliest on
 *  34,152 of 34,340 such days on record, the latest on 183, another on 5. With the order stated, the events no longer depend on the order
 *  the rows arrive in — a home pull, a --reparse and the daily top-up make the same file. On the record it moved the time of 188 events of
 *  96,071, seven of them across 15:30, and no trade of the PEAD run (reports/results-topup-2026-12-02.md). */
const sameDay = (a, b) => (a.src !== b.src ? (a.src === 'fr' ? -1 : 1) : 0) || ((a.time || '99') < (b.time || '99') ? -1 : (a.time || '99') > (b.time || '99') ? 1 : 0) || ((a.period || '') < (b.period || '') ? -1 : (a.period || '') > (b.period || '') ? 1 : 0);
export function buildEvents(rows, changes) {
  const bySym = {}; let renamed = 0, skipped = 0;
  for (const r of rows) { if (!r) continue; if (r.skip) { skipped++; continue; } const c = changes ? canonical(r.symbol, r.date, changes) : { sym: r.symbol, via: [] }; if (c.via.length) renamed++;
    (bySym[c.sym] || (bySym[c.sym] = [])).push({ date: r.date, time: r.time, period: r.period, src: r.src }); }
  let dupes = 0, bmDropped = 0;
  for (const s of Object.keys(bySym)) { const list = bySym[s].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : sameDay(a, b));
    const out = []; for (const e of list) { const prev = out[out.length - 1]; if (prev && prev.date === e.date) { dupes++; if (!prev.time && e.time) { prev.time = e.time; prev.src = e.src; } continue; } out.push(e); }
    const fr = out.filter(e => e.src === 'fr'); const kept = out.filter(e => e.src === 'fr' || !fr.some(f => Math.abs(new Date(f.date) - new Date(e.date)) <= 3 * 86400000)); bmDropped += out.length - kept.length;
    bySym[s] = kept; }
  return { symbols: bySym, renamed, skipped, dupes, bmDropped };
}

/* ---------- sources ---------- */
/** Saved windows by their names: "fr-2026-09-16-2026-11-18.json", "if-2026-09-23-2026-11-18-p3.json" → { src, from, to, page }, or null. */
const RAW_NAME = /^(fr|bm|if)-(\d{4}-\d{2}-\d{2})-(\d{4}-\d{2}-\d{2})(?:-p(\d+))?\.json$/;
export function rawWindow(name) { const m = String(name).match(RAW_NAME); return m ? { src: m[1], from: m[2], to: m[3], page: m[4] ? +m[4] : null } : null; }
/** The last day each list's saved windows reach: { fr, if, bm } (a list with no saved window is absent). */
export function windowEnds(names) { const out = {}; for (const n of names || []) { const w = rawWindow(n); if (w && (!out[w.src] || w.to > out[w.src])) out[w.src] = w.to; } return out; }
/** The window the daily top-up asks one list for: from the last day its saved windows reach, that day included, to `today`; null when
 *  the list has no saved window (the first pull is the home run) or `today` is before that day. */
export function tailWindow(names, src, today) { const end = windowEnds(names)[src]; return end && today && end <= today ? { from: end, to: today } : null; }
/** Tail files a full pull has made redundant: those of a list whose own windows (`fullNames`) now reach at least as far. */
export function coveredTail(tailNames, fullNames) { const ends = windowEnds(fullNames); return (tailNames || []).filter(n => { const w = rawWindow(n); return w && ends[w.src] && w.to <= ends[w.src]; }); }
const istToday = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
/** The order the top-up's files are read in: within a list the oldest window first, its pages in order — the order the home run's own
 *  windows are read in (lists in name order, as --reparse reads the saved windows: bm, fr, if). Since buildEvents says which of two
 *  filings of a day counts, the order no longer decides any event; it is kept so that the file's symbols come out in nearly the order a
 *  home pull gives them. A week of evening top-ups replayed over 11–18 Nov 2026 made the file the home pull of 19 Nov made
 *  (reports/results-topup-2026-12-02.md). */
export function tailOrder(names) {
  return (names || []).filter(n => rawWindow(n)).sort((x, y) => { const a = rawWindow(x), b = rawWindow(y); return (a.src < b.src ? -1 : a.src > b.src ? 1 : 0) || (a.to < b.to ? -1 : a.to > b.to ? 1 : 0) || (a.from < b.from ? -1 : a.from > b.from ? 1 : 0) || (a.page || 0) - (b.page || 0); }); }
const tailNames = async () => tailOrder(await fs.readdir(TAIL).catch(() => []));
const call = (url, cookie) => fetch(url, Object.assign({ headers: hdr(cookie) }, TAIL_MODE ? { signal: AbortSignal.timeout(CALL_MS) } : {}));
async function session() {
  if (TAIL_MODE) { const s = await nseVisit(FILINGS_PAGE, { origin: ORIGIN, headers: { 'User-Agent': UA }, fetch: (u, o) => fetch(u, Object.assign({}, o, { signal: AbortSignal.timeout(CALL_MS) })) });   // a browser-like visit of the filings page, as the daily job's market-watch call makes of its own page
    if (s.origin !== ORIGIN) { console.log(`  NSE answered on ${s.origin}; the API calls go there`); ORIGIN = s.origin; } return s.cookie; }
  const res = await fetch(ORIGIN + '/', { headers: HDR });
  try { const o = new URL(res.url).origin; if (o !== ORIGIN) { console.log(`  NSE answered on ${o}; the API calls go there`); ORIGIN = o; } } catch {}
  return (res.headers.getSetCookie ? res.headers.getSetCookie() : []).map(c => c.split(';')[0]).join('; '); }
const dmy = d => { const [y, m, dd] = d.split('-'); return `${dd}-${m}-${y}`; };
const ENDPOINTS = {
  fr: (a, b) => `${ORIGIN}/api/corporates-financial-results?index=equities&from_date=${dmy(a)}&to_date=${dmy(b)}&period=Quarterly`,
  bm: (a, b) => `${ORIGIN}/api/corporate-board-meetings?index=equities&from_date=${dmy(a)}&to_date=${dmy(b)}`,
  if: (a, b, page) => `${ORIGIN}/api/integrated-filing-results?index=equities&from_date=${dmy(a)}&to_date=${dmy(b)}&type=${encodeURIComponent('Integrated Filing- Financials')}&page=${page}&size=${IF_PAGE}`,
};
const IF_PAGE = 1000, IF_FROM = '2025-01-01';   // the list answers pages of up to 1,000 rows and holds nothing before 2025
async function pull(src, fromISO, toISO, days, o = {}) { const DIR = o.dir || RAW;
  let cookie = await session(); const rows = []; let a = new Date(fromISO + 'T00:00:00Z'); const end = new Date(toISO + 'T00:00:00Z'); let n = 0, empty = 0, shown = false;
  while (a <= end) { const b = new Date(Math.min(end.getTime(), a.getTime() + (days - 1) * 86400000)); const A = a.toISOString().slice(0, 10), B = b.toISOString().slice(0, 10);
    const file = path.join(DIR, `${src}-${A}-${B}.json`); let j = null;
    try { j = JSON.parse(await fs.readFile(file, 'utf8')); } catch {}
    if (!j) { for (let t = 0; t < TRIES && !j; t++) { try { const res = await call(ENDPOINTS[src](A, B), cookie); const text = await res.text();
          if (res.ok && /^\s*[\[{]/.test(text)) j = JSON.parse(text); else { o.last = `HTTP ${res.status}${/^\s*</.test(text) ? ', an HTML page: the bot filter' : ''} from ${new URL(ORIGIN).hostname}`; console.warn(`  ${src} ${A}→${B}: HTTP ${res.status}${/^\s*</.test(text) ? ' (HTML: bot filter)' : ''}; retrying`); cookie = await session(); await sleep(RETRY * (t + 1)); } }
        catch (e) { o.last = e.message; console.warn(`  ${src} ${A}→${B}: ${e.message}; retrying`); await sleep(RETRY * (t + 1)); } }
      if (!j) { if (o.soft) throw new Error(`NSE did not answer for ${src} ${A}→${B} (${o.last || 'no answer'})`); console.error(`\nNSE did not answer four times for ${src} ${A}→${B}. Wait fifteen minutes and run the same command again (windows already saved under data/results/raw/ are not re-fetched), or use --csv with the page's download.`); process.exit(2); }
      await fs.mkdir(DIR, { recursive: true }); await fs.writeFile(file, JSON.stringify(j)); await sleep(PAUSE); }
    const list = listOf(j); if (!shown && list.length) { console.log(`  ${src} sample record keys: ${Object.keys(list[0]).join(', ')}`); shown = true; }
    if (!list.length) empty++; for (const r of list) rows.push(normaliseRecord(r, src)); n++;
    process.stdout.write(`\r  ${src} ${A} → ${B}: ${rows.filter(Boolean).length} rows in ${n} windows (${empty} empty)   `);
    a = new Date(b.getTime() + 86400000); }
  process.stdout.write('\n'); return rows;
}
/** The integrated-filing list (results filed from April 2025 on), window by window and page by page: {data:[…], page, size, totalCount}.
 *  Every page is saved as if-<from>-<to>-p<n>.json; a saved page is not fetched again. Rows are read as financial results (`fr`). */
async function pullIF(fromISO, toISO, days, o = {}) { const DIR = o.dir || RAW;
  let cookie = await session(); const rows = []; let a = new Date((fromISO > IF_FROM ? fromISO : IF_FROM) + 'T00:00:00Z'); const end = new Date(toISO + 'T00:00:00Z'); let n = 0, shown = false;
  while (a <= end) { const b = new Date(Math.min(end.getTime(), a.getTime() + (days - 1) * 86400000)); const A = a.toISOString().slice(0, 10), B = b.toISOString().slice(0, 10); let got = 0, total = null;
    for (let page = 1; page <= 60; page++) { const file = path.join(DIR, `if-${A}-${B}-p${page}.json`); let j = null;
      try { j = JSON.parse(await fs.readFile(file, 'utf8')); } catch {}
      if (!j) { for (let t = 0; t < TRIES && !j; t++) { try { const res = await call(ENDPOINTS.if(A, B, page), cookie); const text = await res.text();
            if (res.ok && /^\s*[\[{]/.test(text)) j = JSON.parse(text); else { o.last = `HTTP ${res.status}${/^\s*</.test(text) ? ', an HTML page: the bot filter' : ''} from ${new URL(ORIGIN).hostname}`; console.warn(`  if ${A}→${B} page ${page}: HTTP ${res.status}${/^\s*</.test(text) ? ' (HTML: bot filter)' : ''}; retrying`); cookie = await session(); await sleep(RETRY * (t + 1)); } }
          catch (e) { o.last = e.message; console.warn(`  if ${A}→${B} page ${page}: ${e.message}; retrying`); await sleep(RETRY * (t + 1)); } }
        if (!j) { if (o.soft) throw new Error(`NSE did not answer for if ${A}→${B} page ${page} (${o.last || 'no answer'})`); console.error(`\nNSE did not answer four times for if ${A}→${B} page ${page}. Wait fifteen minutes and run the same command again (pages already saved under data/results/raw/ are not re-fetched).`); process.exit(2); }
        await fs.mkdir(DIR, { recursive: true }); await fs.writeFile(file, JSON.stringify(j)); await sleep(PAUSE); }
      const list = listOf(j); if (!shown && list.length) { console.log(`  if sample record keys: ${Object.keys(list[0]).join(', ')}`); shown = true; }
      if (total == null && j && typeof j.totalCount === 'number') total = j.totalCount; for (const r of list) rows.push(normaliseRecord(r, 'fr')); got += list.length;
      if (!list.length || list.length < IF_PAGE || (total != null && got >= total)) break; }
    n++; process.stdout.write(`\r  if ${A} → ${B}: ${rows.filter(Boolean).length} rows in ${n} windows   `);
    a = new Date(b.getTime() + 86400000); }
  process.stdout.write('\n'); return rows;
}
/** Every saved answer read again, list by list: the home run's windows, then the daily top-up's for the same list (raw/tail/, in tailOrder). */
async function readSaved(dir, names) { const rows = []; for (const f of names) { const src = f.startsWith('bm') ? 'bm' : 'fr'; const j = JSON.parse(await fs.readFile(path.join(dir, f), 'utf8')); for (const r of listOf(j)) rows.push(normaliseRecord(r, src)); } return rows; }
async function reparse() { const files = (await fs.readdir(RAW).catch(() => [])).filter(f => rawWindow(f)).sort(); const tail = await tailNames();
  let rows = []; for (const src of ['bm', 'fr', 'if']) rows = rows.concat(await readSaved(RAW, files.filter(f => rawWindow(f).src === src)), await readSaved(TAIL, tail.filter(f => rawWindow(f).src === src)));
  console.log(`reparsed ${files.length} saved windows${tail.length ? ` and ${tail.length} from the daily top-up` : ''} → ${rows.filter(Boolean).length} rows`); return { rows, ends: windowEnds(files.concat(tail)) }; }
async function fromCSV(file) { const rows = parseCSV(await fs.readFile(file, 'utf8')); if (rows.length < 2) return []; const hdr = rows[0].map(h => h.trim()); const src = hdr.some(h => /meeting|purpose|bm_/i.test(h)) ? 'bm' : 'fr';
  const out = rows.slice(1).map(r => normaliseRecord(Object.fromEntries(hdr.map((h, k) => [h, r[k]])), src)); console.log(`  ${path.basename(file)}: ${out.filter(Boolean).length} rows read as ${src === 'fr' ? 'financial results' : 'board meetings'} (columns: ${hdr.join(', ')})`); return out; }

/* ---------- report ---------- */
export function coverage(ev, bars) {
  const years = {}, timed = {}, months = {}; let total = 0, withTime = 0, bm = 0; const inHist = new Set(bars ? Object.keys(bars.sym) : []); let notInHist = 0; const symsPerYear = {};
  for (const [s, list] of Object.entries(ev.symbols)) { if (bars && !inHist.has(s)) notInHist++; for (const e of list) { const y = e.date.slice(0, 4); years[y] = (years[y] || 0) + 1; if (e.time) timed[y] = (timed[y] || 0) + 1; months[e.date.slice(0, 7)] = (months[e.date.slice(0, 7)] || 0) + 1; (symsPerYear[y] || (symsPerYear[y] = new Set())).add(s); total++; if (e.time) withTime++; if (e.src === 'bm') bm++; } }
  const afterClose = Object.values(ev.symbols).flat().filter(e => e.time && e.time >= '15:30').length;
  return { total, withTime, afterClose, bm, symbols: Object.keys(ev.symbols).length, notInHist, years: Object.fromEntries(Object.keys(years).sort().map(y => [y, { events: years[y], symbols: symsPerYear[y].size, timed: timed[y] || 0 }])), lastMonths: Object.fromEntries(Object.keys(months).sort().slice(-8).map(m => [m, months[m]])) };
}

/* ---------- main ---------- */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const files = []; for (const f of (await fs.readdir(HIST).catch(() => [])).sort()) if (/^\d{4}\.json$/.test(f)) files.push(JSON.parse(await fs.readFile(path.join(HIST, f), 'utf8')));
  const bars = files.length ? E.buildBars(files, []) : null; const first = bars ? bars.dates[0] : '2016-01-01', last = bars ? bars.dates[bars.dates.length - 1] : new Date().toISOString().slice(0, 10);
  const from = opt('from', first); let to = opt('to', last); let covered = null;   // covered: the last day the saved answers reach, when the file is built from them
  let changes = null; try { changes = parseSymbolChanges(await fs.readFile(path.join(DATA, 'membership', 'src', 'symbolchange.csv'), 'utf8')); } catch { console.warn('no data/membership/src/symbolchange.csv — symbols are not canonicalised (events filed under old tickers will miss their bars)'); }
  let rows = [];   // lists are joined with concat, never push(...list): a list of 94,177 rows as call arguments overflowed the stack on Node 26 (19 Nov 2026, after a complete pull)
  if (csvs.length) for (const f of csvs) rows = rows.concat(await fromCSV(f));
  else if (flag('reparse')) { const r = await reparse(); rows = r.rows; covered = r.ends.if || r.ends.fr || null; }
  else if (TAIL_MODE) {
    // The daily top-up: one window a list, from the last day its saved windows reach to today. Never an error for the job that runs it.
    const today = opt('to', istToday()); const names = (await fs.readdir(RAW).catch(() => [])).concat(await tailNames()); const lists = ['fr', 'if'].concat(flag('no-bm') ? [] : ['bm']); let asked = 0;
    try { for (const src of lists) { const w = tailWindow(names, src, today);
        if (!w) { console.log(`  ${src}: no saved window to continue from${windowEnds(names)[src] ? ` (the last one ends ${windowEnds(names)[src]}, after ${today})` : ' — the first pull is the home run (BACKFILL.md, "Results dates")'}`); continue; }
        console.log(`top-up, ${src}: ${w.from} → ${w.to}`); asked++; if (src === 'if') await pullIF(w.from, w.to, 90, { dir: TAIL, soft: true }); else await pull(src, w.from, w.to, 90, { dir: TAIL, soft: true }); } }
    catch (e) { const ends = windowEnds(names); const msg = `Results-dates top-up: ${e.message}. Nothing was rewritten: data/results/events.json still reaches ${ends.if || ends.fr || '?'}, and the Results drift list is as new as that. From home: node scripts/results-dates.mjs (BACKFILL.md, "Results dates — the top-up").`;
      console.log(`\n${process.env.GITHUB_ACTIONS ? '::warning::' : ''}${msg}`); process.exit(flag('strict') ? 2 : 0); }
    if (!asked) { console.log('top-up: nothing to ask for; events.json left as it is'); process.exit(0); }
    const r = await reparse(); rows = r.rows; covered = lists.map(s => r.ends[s]).filter(Boolean).sort()[0] || null; }
  else { console.log(`pulling NSE's financial-results list ${from} → ${to} in 90-day windows (raw responses saved under data/results/raw/)`); rows = rows.concat(await pull('fr', from, to, 90));
    console.log('pulling the integrated-filing list (where the results are filed since April 2025; pages of 1,000)'); rows = rows.concat(await pullIF(from, to, 90));
    if (!flag('no-bm')) { console.log('pulling the board-meetings list (fallback for filings the first list lacks)'); rows = rows.concat(await pull('bm', from, to, 90)); }
    // The daily top-up's files (2 Dec 2026): the ones these windows now cover are removed; any that reach further are read with them.
    const full = (await fs.readdir(RAW).catch(() => [])).filter(f => rawWindow(f)); const tail = await tailNames(); const gone = flag('dry') ? [] : coveredTail(tail, full); for (const f of gone) await fs.rm(path.join(TAIL, f), { force: true });
    const kept = tail.filter(f => !coveredTail(tail, full).includes(f)); if (kept.length) { rows = rows.concat(await readSaved(TAIL, kept)); const ends = windowEnds(kept); covered = ['fr', 'if'].concat(flag('no-bm') ? [] : ['bm']).map(src => (ends[src] > to ? ends[src] : to)).sort()[0]; }
    if (tail.length) console.log(`daily top-up files: ${gone.length} removed (covered by the windows just pulled)${kept.length ? `, ${kept.length} that reach further read with them` : ''}`); }
  const ev = buildEvents(rows, changes); const cov = coverage(ev, bars);
  const built = new Date().toISOString().slice(0, 10);
  const yrs = Object.entries(cov.years); const firstFull = yrs.find(([, v]) => v.events >= 1200);   // ~400 names × 4 quarters: the first year the list looks complete
  const L = [`# Results dates — built ${built}`, '', `Sources: ${csvs.length ? csvs.map(f => path.basename(f)).join(', ') : flag('reparse') ? 'data/results/raw/ (reparsed)' : `NSE financial-results list + integrated-filing list${flag('no-bm') ? '' : ' + board-meetings list'}, ${from} → ${to}`}. ${rows.filter(Boolean).length} rows read, ${ev.skipped} non-quarterly filings skipped, ${ev.dupes} duplicates folded, ${ev.bmDropped} board-meeting dates dropped as the twin of a filing within 3 days, ${ev.renamed} rows re-keyed through symbolchange.csv.`, '',
    `**${cov.total} events on ${cov.symbols} symbols**; ${cov.withTime} (${cov.total ? Math.round(cov.withTime / cov.total * 100) : 0}%) carry a dissemination time, of which ${cov.afterClose} are at or after 15:30; ${cov.bm} come from the board-meetings list (no time → treated as after the close). ${cov.notInHist} symbols have no bars in data/history/ (names outside the ever-member universe, or tickers symbolchange.csv does not cover — the backtest ignores them and lists them).`, '',
    '## Coverage by year', '', '| year | events | symbols | with a time | reading |', '|---|---|---|---|---|', ...yrs.map(([y, v]) => `| ${y} | ${v.events} | ${v.symbols} | ${v.events ? Math.round(v.timed / v.events * 100) : 0}% | ${v.events >= 1200 ? 'looks complete (≥ 4 per name for 300+ names)' : v.events >= 300 ? 'partial' : 'thin — the list does not reach back this far, or the pull missed windows'} |`), '',
    `Last months, events: ${Object.entries(cov.lastMonths).map(([m, n]) => `${m} ${n}`).join(' · ')}. A results month (Jan–Feb, Apr–May, Jul–Aug, Oct–Nov) with a few dozen events means the pull missed a window; a year under about 80% "with a time" means one of the timed lists is missing for it (interim audit A1, A2).`, '',
    firstFull ? `The first year that looks complete is **${firstFull[0]}**: the PEAD backtest's window starts there (reports/pead-hypotheses-2026-11-13.md says what a short window means for the verdict).` : '**No year looks complete.** Check the sample keys printed above against normaliseRecord() in scripts/results-dates.mjs, fix the field pattern, and run again with --reparse — the raw responses are saved.', '',
    '## How it is used', '', 'The PEAD backtest (`node scripts/backtest-pead.mjs`) maps each event to its reaction day — the timestamp\'s own day if it is a trading day and the time is before 15:30, else the next trading day — and reads the close-to-close return and the volume multiple on that day. Events are keyed by today\'s ticker; the backtest applies point-in-time NIFTY 500 membership on the reaction day.'];
  if (covered) to = covered;   // a file built from the saved answers reaches as far as they do, not as far as the price history
  console.log('\n' + (TAIL_MODE ? `top-up: ${cov.total} events on ${cov.symbols} symbols, reaching ${to}. Last months, events: ${Object.entries(cov.lastMonths).map(([m, n]) => `${m} ${n}`).join(' · ')}` : L.join('\n').split('\n## How it is used')[0]));
  if (flag('dry')) process.exit(0);
  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(OUT, JSON.stringify({ built, from, to, sources: csvs.length ? csvs.map(f => path.basename(f)) : flag('reparse') ? ['raw'] : TAIL_MODE ? ['raw', 'tail'] : ['fr', 'if'].concat(flag('no-bm') ? [] : ['bm']), coverage: cov, symbols: ev.symbols }, null, 0));
  if (TAIL_MODE) { console.log(`wrote ${path.relative(ROOT, OUT)} (no report: the daily top-up writes the events file only)`); process.exit(0); }
  await fs.mkdir(path.join(ROOT, 'reports'), { recursive: true }); await fs.writeFile(path.join(ROOT, 'reports', `results-dates-${built}.md`), L.join('\n'));
  console.log(`\nwrote ${path.relative(ROOT, OUT)} and reports/results-dates-${built}.md`);
}
