/* Compounder — US daily prices for the screenable universe plus the Russell 2000.
 *
 *   node scripts/compounder-prices-us.mjs --backfill            six years of bars for every screenable ticker (~3,100 symbols, ~10 min)
 *   node scripts/compounder-prices-us.mjs                       daily: last 10 sessions, appended (what the workflow runs)
 *   options: --limit N   --symbols QLYS,IESC,^RUT   --years 6
 *
 * Source: Yahoo Finance's chart endpoint (no key). Closes are split- and dividend-adjusted (adjclose); open/high/low are scaled by
 * the same factor so the series is internally consistent. Volume is raw shares. `t` is dollar turnover in $ millions (close × volume),
 * the US counterpart of the desk's ₹ crore turnover, so momentum.js's minTurnover means "$M" here. EDGAR tickers with a dot
 * (BRK.B) map to Yahoo's dash form (BRK-B); the store keeps the EDGAR spelling.
 *
 * Store: compounder/data/us/prices/YYYY.json — the same shape as data/history/YYYY.json
 *   {year, dates:[...], symbols:{T:{o,h,l,c,v,t}}, index:{name:'^RUT', o,h,l,c}, splits:{T:{date:'num:den'}}}
 * so engine.buildBars() and momentum.js consume it unchanged. Plain JSON since 6 Nov 2026: the files were gzipped before, which
 * made every daily rewrite of the current year a fresh 10 MB blob in git history (gzip defeats git's delta compression — about
 * 2.4 GB of repository growth a year); as text, the day's appended bars pack to ~150 KB. Readers accept both forms; this script
 * writes .json and removes the .json.gz of any year it rewrites, so the switch happens on the next run with nothing to upload.
 *
 * Restated history (README, C4b; 28 Dec 2026). An adjusted close is adjusted as of the day it was asked for. After a split the source
 * restates a symbol's whole history; the daily run rewrites ten sessions of it, and every older bar on file keeps the old scale — a
 * step that is not in the source (counted on 28 Dec: 74 symbols with a split-sized step inside the screen's window). The repair is
 * the desk's own, for the same reason it has it: the year files stay as written and the correction is applied at load.
 *   prices/adjustments.json   {symbols: {T: [{exDate, factor, seen, source, apply}]}} — for every bar BEFORE exDate, price ÷ factor
 *                             and volume × factor (engine.applyAdjustments; turnover is dollars and does not move).
 * The daily run writes an entry itself: before it overwrites a symbol's ten sessions it compares them with what is on file, and
 * where they differ by one steady ratio of 5% or more it records that ratio against the first of the ten. Smaller ratios are
 * dividends and are left: the stored series then drifts from a total return towards a price return, which is recorded, not repaired.
 * `--adjust-from <store-check report.json>` writes the entries for steps a check found (the one-off of 28 Dec, and any the daily
 * run could not see — a run missed for more than ten sessions). A backfill replaces bars with fresh ones, so it moves a symbol's
 * entries that fall inside the refreshed span to its first refreshed day, where they still hold for the older bars.
 * A backfill of some symbols only (--symbols, --limit) now merges into the years on file; before 28 Dec it would have written
 * year files holding those symbols alone.
 * No dependencies; Node 20+.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'compounder', 'data', 'us', 'prices');
export const INDEX = '^RUT';
const UA = 'Mozilla/5.0 (compatible; nifty-swing-desk research; +https://github.com/Kislr/nifty-swing-desk)';
const args = process.argv.slice(2);
const flag = n => args.includes('--' + n);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

export const yahooSymbol = t => t.replace(/\./g, '-');
export const RESTATE = { min: 0.05, within: 0.005, overlap: 3, share: 0.8, unit: 0.01, record: 0.1 };   // a steady ratio of 5% or more, over at least 3 shared days, 80% of them within 0.5% of the middle one
// — or within what one cent is worth at that day's price, where that is more (README, C4d): closes are held to the cent, and under $2 a cent is more than 0.5%
/** The factor a split on record gives ('1:30' → 1/30: the bars before it are on a scale that much of the source's), if the measured one is
 *  within 10% of it; else the measured one. At low prices the measured ratio carries the rounding of every close it was taken from. */
export function recordedFactor(measured, ratio, R = RESTATE) { const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(ratio || '')); if (!m || !(+m[1] > 0) || !(+m[2] > 0) || !(measured > 0)) return measured;
  const rec = +m[1] / +m[2]; return Math.abs(Math.log(measured / rec)) <= R.record ? +rec.toFixed(6) : measured; }
export const ADJ_FILE = 'adjustments.json';
export async function readAdjustments(dir) { try { const a = JSON.parse(await fs.readFile(path.join(dir || DIR, ADJ_FILE), 'utf8')); a.symbols = a.symbols || {}; return a; } catch (e) { if (e.code !== 'ENOENT') throw e; return { symbols: {} }; } }
export async function writeAdjustments(adj, dir) { const d = dir || DIR; await fs.mkdir(d, { recursive: true }); const symbols = {}; for (const s of Object.keys(adj.symbols).sort()) if (adj.symbols[s].length) symbols[s] = [...adj.symbols[s]].sort((a, b) => (a.exDate < b.exDate ? -1 : a.exDate > b.exDate ? 1 : 0));
  await fs.writeFile(path.join(d, ADJ_FILE), JSON.stringify({ asOf: new Date().toISOString().slice(0, 10), rule: 'for every bar before exDate: price ÷ factor, volume × factor (engine.applyAdjustments); an entry with dropBefore: the bars before exDate are another company\'s and are left out; the year files stay as written', symbols }, null, 1) + '\n'); }
/** Has the source restated what is on file? `stored(date)`: the close on file for that day, or null; `bars`: today's answer.
 *  → null, or { exDate, factor, overlap }: the bars on file before exDate are on a scale `factor` times the source's. */
export function restated(stored, bars, R = RESTATE) {
  const ks = []; for (const b of bars) { const s = stored(b.d); if (s != null && s > 0 && b.c > 0) ks.push({ k: s / b.c, slack: Math.max(R.within, (R.unit || 0) / Math.min(s, b.c)) }); } if (ks.length < R.overlap) return null;
  const mid = [...ks].sort((a, b) => a.k - b.k)[Math.floor(ks.length / 2)].k; const widest = Math.max(...ks.map(x => x.slack));
  if (Math.abs(Math.log(mid)) < Math.max(Math.log(1 + R.min), 2 * widest)) return null;   // a ratio no larger than rounding could make it is not a restatement
  if (ks.filter(x => Math.abs(x.k / mid - 1) <= x.slack).length < R.share * ks.length) return null;
  return { exDate: bars[0].d, factor: +mid.toFixed(6), overlap: ks.length };
}
/** Record a step for a symbol unless one is already recorded for that day. → true if added. */
export function addAdjustment(adj, sym, e) { const list = adj.symbols[sym] || (adj.symbols[sym] = []); if (list.some(x => x.exDate === e.exDate)) return false; list.push(Object.assign({ apply: true }, e)); return true; }
/** A symbol's bars from `first` on have been replaced by fresh ones: its entries dated after `first` no longer apply to them, and
 *  still apply to the bars before — so they move to `first`, as one entry. → the number moved. */
export function carryAdjustments(adj, sym, first, hasOlder) {
  // an entry that leaves bars out (dropBefore) is not a factor: it stays as it is
  const all = adj.symbols[sym]; if (!all) return 0; const drops = all.filter(e => e.dropBefore), list = all.filter(e => !e.dropBefore); const later = list.filter(e => e.exDate > first); if (!later.length) return 0;
  const keep = list.filter(e => e.exDate <= first); const product = later.filter(e => e.apply !== false).reduce((p, e) => p * e.factor, 1);
  if (hasOlder && Math.abs(product - 1) > 1e-9) { const at = keep.find(e => e.exDate === first); if (at) at.factor = +(at.factor * product).toFixed(6); else keep.push({ exDate: first, factor: +product.toFixed(6), seen: new Date().toISOString().slice(0, 10), source: `carried at a backfill: ${later.length} earlier entr${later.length === 1 ? 'y' : 'ies'}`, apply: true }); }
  if (keep.length || drops.length) adj.symbols[sym] = [...keep, ...drops]; else delete adj.symbols[sym]; return later.length;
}
/** The entries a store check's report calls for: every split-sized step it found, as stored ÷ fresh before the step. */
export const UNLIKE = 6;   // more split-sized steps than this in one symbol: the store and the source hold two different series, not one restated — no factor repairs that (README, C4d: SUPN)
export function adjustmentsFromCheck(report) { const out = []; for (const x of (report && report.large) || []) { if ((x.big || []).length > UNLIKE) continue; for (const b of x.big || []) out.push({ sym: x.symbol, exDate: b.date, factor: b.split ? recordedFactor(+Math.exp(-b.size).toFixed(6), b.split.ratio) : +Math.exp(-b.size).toFixed(6), seen: report.stamp, source: `store check of ${report.stamp}` + (b.split ? `: split ${b.split.ratio} on ${b.split.date}` : ': no split on record'), apply: true }); } return out; }

/** Parse one Yahoo chart result into {bars:[{d,o,h,l,c,v,t}], splits:{date:'n:d'}}; adjusted via adjclose/close. */
export function parseChart(json) {
  const res = json && json.chart && json.chart.result && json.chart.result[0];
  if (!res || !res.timestamp) { const err = json && json.chart && json.chart.error; return { error: err ? err.description || err.code : 'no data', bars: [], splits: {} }; }
  const q = res.indicators.quote[0]; const adj = res.indicators.adjclose && res.indicators.adjclose[0] ? res.indicators.adjclose[0].adjclose : null;
  const tz = res.meta.exchangeTimezoneName || 'America/New_York';
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  const bars = [];
  for (let i = 0; i < res.timestamp.length; i++) {
    const c = q.close[i]; if (c == null) continue;
    const f = adj && adj[i] != null ? adj[i] / c : 1;
    const o = q.open[i], h = q.high[i], l = q.low[i], v = q.volume[i];
    const ac = +(c * f).toFixed(4);
    bars.push({ d: fmt.format(new Date(res.timestamp[i] * 1000)), o: o != null ? +(o * f).toFixed(4) : null, h: h != null ? +(h * f).toFixed(4) : null, l: l != null ? +(l * f).toFixed(4) : null, c: ac, v: v != null ? v : null, t: v != null ? +(ac * v / 1e6).toFixed(3) : null });
  }
  const splits = {}; const ev = res.events && res.events.splits; if (ev) for (const s of Object.values(ev)) splits[fmt.format(new Date(s.date * 1000))] = `${s.numerator}:${s.denominator}`;
  return { bars, splits, meta: { currency: res.meta.currency, exchange: res.meta.exchangeName, type: res.meta.instrumentType, granularity: res.meta.dataGranularity } };
}

/** The request for one symbol. `range` is Yahoo's own word ('10d', '6y') or two days { from, to } — the last day is not included.
 *  A long span has to be asked by its days: for range=max Yahoo answers in bars of three months whatever interval is asked (seen 29 Dec 2026). */
export function chartUrl(symbol, range) {
  const secs = d => Date.parse(d + 'T00:00:00Z') / 1000;
  const span = typeof range === 'string' ? `range=${range}` : `period1=${secs(range.from)}&period2=${secs(range.to)}`;
  return `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol(symbol))}?${span}&interval=1d&events=div%2Csplit`;
}

let lastTick = 0; const RPS = Number(process.env.YAHOO_RPS || 6);
export async function chart(symbol, range) {
  const url = chartUrl(symbol, range);
  for (let t = 0; t < 4; t++) {
    const wait = lastTick + 1000 / RPS - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait)); lastTick = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (res.status === 404) return { error: 'not found', bars: [], splits: {} };
    if (res.status === 429 || res.status >= 500) { await new Promise(r => setTimeout(r, 3000 * (t + 1))); continue; }
    if (!res.ok) return { error: `http ${res.status}`, bars: [], splits: {} };
    return parseChart(await res.json());
  }
  return { error: 'rate limited', bars: [], splits: {} };
}

/** Read one year's file: .json first, else the older .json.gz. `dir` defaults to the store (tests pass a temp dir). */
export async function readYear(y, dir) { const d = dir || DIR;
  try { return JSON.parse(await fs.readFile(path.join(d, y + '.json'), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  try { return JSON.parse(zlib.gunzipSync(await fs.readFile(path.join(d, y + '.json.gz'))).toString()); } catch (e) { if (e.code !== 'ENOENT') throw e; return null; } }
/** Write one year as plain JSON and drop the gzipped copy it replaces. */
export async function writeYear(f, dir) { const d = dir || DIR; await fs.mkdir(d, { recursive: true }); await fs.writeFile(path.join(d, f.year + '.json'), JSON.stringify(f)); await fs.rm(path.join(d, f.year + '.json.gz'), { force: true }); }
/** The years on disk, in either form, sorted and unique. */
export async function yearsOnDisk(dir) { const d = dir || DIR; return [...new Set((await fs.readdir(d).catch(() => [])).filter(f => /^\d{4}\.json(\.gz)?$/.test(f)).map(f => f.slice(0, 4)))].sort(); }

/** Merge bars for one symbol into the per-year files (in memory), creating date slots as needed. */
export function mergeBars(files, sym, bars, isIndex) {
  for (const b of bars) {
    const y = b.d.slice(0, 4); const f = files[y] || (files[y] = { year: +y, dates: [], symbols: {}, index: { name: INDEX, o: [], h: [], l: [], c: [] }, splits: {} });
    let k = f.dates.indexOf(b.d);
    if (k < 0) { f.dates.push(b.d); f.dates.sort(); k = f.dates.indexOf(b.d); for (const S of Object.values(f.symbols)) for (const a of ['o', 'h', 'l', 'c', 'v', 't']) S[a].splice(k, 0, null); for (const a of ['o', 'h', 'l', 'c']) f.index[a].splice(k, 0, null); }
    const N = f.dates.length;
    if (isIndex) { for (const a of ['o', 'h', 'l', 'c']) { while (f.index[a].length < N) f.index[a].push(null); f.index[a][k] = b[a]; } }
    else { const S = f.symbols[sym] || (f.symbols[sym] = { o: [], h: [], l: [], c: [], v: [], t: [] }); for (const a of ['o', 'h', 'l', 'c', 'v', 't']) { while (S[a].length < N) S[a].push(null); S[a][k] = b[a]; } }
  }
  // pad every series to the calendar length
  for (const f of Object.values(files)) { const N = f.dates.length; for (const S of Object.values(f.symbols)) for (const a of ['o', 'h', 'l', 'c', 'v', 't']) while (S[a].length < N) S[a].push(null); for (const a of ['o', 'h', 'l', 'c']) while (f.index[a].length < N) f.index[a].push(null); }
}

export async function run({ backfill, limit, symbols, years, adjustFrom, cut, dir, universeFile }) {
  // --cut SYM --from YYYY-MM-DD --why "…": the bars on file for SYM before that day are another company's — every reader leaves them out (README, C4e)
  if (cut) { if (!/^\d{4}-\d\d-\d\d$/.test(cut.from || '') || !cut.why) throw new Error('--cut SYM needs --from YYYY-MM-DD and --why "the public source"'); const adj = await readAdjustments(dir); const list = adj.symbols[cut.sym] || (adj.symbols[cut.sym] = []);
    if (list.some(e => e.dropBefore && e.exDate === cut.from)) { console.log(`adjustments: ${cut.sym} is already cut at ${cut.from}`); return { added: 0 }; }
    list.push({ exDate: cut.from, dropBefore: true, seen: new Date().toISOString().slice(0, 10), source: cut.why, apply: true }); await writeAdjustments(adj, dir); console.log(`adjustments: ${cut.sym} is read from ${cut.from} on; the bars on file before it are left out by every reader`); return { added: 1 }; }
  // --adjust-from <report.json> [--symbols A,B]: with --symbols only those are entered — a step not yet understood is left for reading
  if (adjustFrom) { const adj = await readAdjustments(dir); const list = adjustmentsFromCheck(JSON.parse(await fs.readFile(adjustFrom, 'utf8'))).filter(e => !symbols || symbols.includes(e.sym)); let added = 0; for (const e of list) { const { sym, ...rest } = e; if (addAdjustment(adj, sym, rest)) added++; }
    await writeAdjustments(adj, dir); console.log(`adjustments: ${added} added from ${path.basename(adjustFrom)} (${list.length - added} already on file); ${Object.keys(adj.symbols).length} symbols carry one`); return { added, symbols: Object.keys(adj.symbols).length }; }
  const universe = JSON.parse(await fs.readFile(universeFile || path.join(ROOT, 'compounder', 'data', 'us', 'universe.json'), 'utf8')); const chartFn = run.chartFn || chart; const today = new Date().toISOString().slice(0, 10);
  let list = universe.companies.filter(c => c.domestic && !c.financial).map(c => c.ticker).filter(Boolean);
  if (symbols) list = symbols.filter(s => s !== INDEX);
  if (limit) list = list.slice(0, limit);
  const range = backfill ? `${years || 6}y` : '10d';
  const files = {}; const thisYear = new Date().getUTCFullYear();
  if (!backfill) for (let y = thisYear - 1; y <= thisYear; y++) { const f = await readYear(y, dir); if (f) files[y] = f; }
  // a backfill of some symbols only merges into what is on file (before 28 Dec 2026 it wrote year files holding those symbols alone)
  else if (symbols || limit) for (let y = thisYear - (years || 6) - 1; y <= thisYear; y++) { const f = await readYear(y, dir); if (f) files[y] = f; }
  const adj = await readAdjustments(dir); let adjChanged = 0; const restatedLog = [];
  const onFile = sym => d => { const f = files[d.slice(0, 4)]; if (!f || !f.symbols[sym]) return null; const k = f.dates.indexOf(d); return k >= 0 ? f.symbols[sym].c[k] : null; };
  const log = { ok: 0, missing: [], errors: [] }; let n = 0; const t0 = Date.now();
  const idx = await chartFn(INDEX, range); if (idx.error) log.errors.push([INDEX, idx.error]); else mergeBars(files, INDEX, idx.bars, true);
  for (const sym of list) {
    n++; const r = await chartFn(sym, range);
    if (r.error) { (r.error === 'not found' || r.error === 'no data' ? log.missing : log.errors).push([sym, r.error]); }
    else { log.ok++;
      if (r.bars.length) {
        if (backfill) adjChanged += carryAdjustments(adj, sym, r.bars[0].d, true);
        else { const hit = restated(onFile(sym), r.bars); if (hit) { const near = Object.entries(r.splits || {}).sort().pop();
          if (addAdjustment(adj, sym, { exDate: hit.exDate, factor: near ? recordedFactor(hit.factor, near[1]) : hit.factor, seen: today, source: `the daily run: ${hit.overlap} days on file differed from the fresh ones by this ratio` + (near ? `; split ${near[1]} on ${near[0]}` : '') })) { adjChanged++; restatedLog.push(`${sym} ×${(1 / hit.factor).toFixed(4)} before ${hit.exDate}`); } } } }
      mergeBars(files, sym, r.bars, false); for (const [d, s] of Object.entries(r.splits)) (files[d.slice(0, 4)] && (files[d.slice(0, 4)].splits[sym] = Object.assign(files[d.slice(0, 4)].splits[sym] || {}, { [d]: s }))); }
    if (n % 200 === 0) console.log(`  ${n}/${list.length} symbols, ${log.ok} ok, ${log.missing.length} missing, ${log.errors.length} errors, ${Math.round((Date.now() - t0) / 1000)}s`);
  }
  for (const f of Object.values(files)) await writeYear(f, dir);
  if (adjChanged) await writeAdjustments(adj, dir);
  if (restatedLog.length) console.log(`restated by the source since the last run — older bars are now corrected at load (${ADJ_FILE}): ${restatedLog.join(', ')}`);
  const meta = { asOf: new Date().toISOString().slice(0, 10), source: 'Yahoo Finance chart API (adjusted closes)', index: INDEX, symbols: log.ok, missing: log.missing.length, errors: log.errors.length,
    // every year on disk, not just the ones this run touched (an incremental run only loads the last two)
    years: await yearsOnDisk(dir), adjusted: Object.keys(adj.symbols).length, restatedToday: restatedLog.length,
    lastDate: Object.values(files).map(f => f.dates[f.dates.length - 1] || '').sort().pop() || null, missingList: log.missing.map(x => x[0]).slice(0, 200), errorList: log.errors.slice(0, 50) };
  await fs.writeFile(path.join(dir || DIR, 'meta.json'), JSON.stringify(meta, null, 2));
  console.log(`prices: ${log.ok} symbols ok, ${log.missing.length} missing, ${log.errors.length} errors; years ${meta.years.join(' ')}; last ${meta.lastDate}`);
  return meta;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) run({ backfill: flag('backfill'), limit: Number(opt('limit', 0)) || null, symbols: opt('symbols') ? opt('symbols').split(',') : null, years: Number(opt('years', 6)), adjustFrom: opt('adjust-from', null), cut: opt('cut', null) ? { sym: opt('cut'), from: opt('from', null), why: opt('why', null) } : null }).catch(e => { console.error(e); process.exit(1); });
