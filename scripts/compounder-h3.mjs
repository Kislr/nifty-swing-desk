#!/usr/bin/env node
/* Compounder — the test of the third hypothesis, "loses less, and not merely by holding less risk" (Session B, 23 Dec 2026).
 *
 *   node scripts/compounder-backtest-us.mjs --h3                    # the test, on compounder/data/us/sharadar/store/
 *   node scripts/compounder-backtest-us.mjs --h3 --no-robustness    # without the ±20% threshold re-runs
 *   options: --store <the loader's store>  --data <universe.json and facts/>  --out reports  --screen <file>  --from 2015-01-01
 *            --to 2025-10-31  --deciles 10  --cost 0.0025  --no-name-matches  --made-up  --vetted <file>
 *            --close-at-end   a series' end date closes a holding there (README, D0c; for the earlier-years run — the test of 26 Dec 2026 was made without it)
 *            --share-count reported|corrected|measured   which share count a market value uses (README, D0b; earlier-years file, addendum 2).
 *                             reported: the annual report's own — the default, and the test of 26 Dec 2026. corrected: brought up to the date by
 *                             the splits on file. measured: each is set against an independent count before any return is computed, the closer
 *                             in more company-cohorts decides, and the other is run beside the rows. The last two need --actions FILE (Sharadar's
 *                             actions download) and take --convention direct|inverse where the prices do not settle a split's direction.
 * Ties (26 Dec 2026, owner): a filer the loader tied to the series Sharadar files under another SEC number (how: 'tie', from
 * <data>/listing-ties.json) is used as it stands, up to the entry's `until` where it has one; where two filers not tied by CIK share a
 * series on a date, the one whose annual report is the newer stands. Beside the rows, deciding nothing: rows 1 and 2 without the series
 * the cross-check could not reconcile (holes-detail.json beside the store), when that file is there.
 * Name matches (26 Dec 2026, owner): a filer tied to its series by name is used only when its SEC number is on the vetted list,
 * <data>/name-matches-vetted.json — { keep: [{ cik, until? }] } — and, where the entry has `until`, only up to that date; and a filer
 * tied by name is left out on a date on which its series is priced for a filer tied by CIK (one series, one company).
 *
 * What is tested is written in reports/compounder-hypothesis-3-2026-11-23.md, which was final before any Sharadar price was loaded.
 * Nothing in this script decides a number of that file; where the file leaves a detail of the arithmetic open, the reading taken here
 * is listed under "Readings this script takes" in the report it writes, each one the owner's to change before the real run.
 *
 * What it reads. The store the loader writes (scripts/compounder-sharadar-us.mjs): prices/YYYY.json — c is the adjusted close that
 * returns are measured on, u the unadjusted close that market cap on a date is computed from, t the dollars traded that day in
 * $ millions; filers.json — SEC filer → its price series; departures.json — per series, the dated events that close a holding.
 * And the EDGAR side, as the earlier backtests: universe.json (the store's companies and, under `departed`, the filers that have left)
 * and facts/NN.json (as-first-reported annual figures with their filing dates). No key and no network.
 *
 * What it does, per quarterly cohort (the first trading day of Jan / Apr / Jul / Oct, January 2015 to October 2025, held twelve months):
 *   - the screen runs point-in-time, as before, on every filer with five fiscal years filed and a 10-K in the last 15 months; a filer
 *     is priced through the first of its series that has a close within ten sessions and has not left its exchange by the date;
 *   - the ranked universe — priced, inside the cap band, above the liquidity floor — is the BENCHMARK, held equal-weight;
 *   - the v0.3 top decile is the portfolio under test; the bottom decile, the quality list and a control (the top decile on gross
 *     profit ÷ total assets) are carried for information;
 *   - every holding pays 25 basis points when bought and 25 when sold. A holding whose share stops trading inside the year is closed
 *     by the delisting convention — acquired: the last traded price; everything else: the last traded price less the haircut (the
 *     pessimistic row: a total loss) — and what is left earns the benchmark's return for the rest of the year.
 * The rolling portfolio holds the last four cohorts, a quarter of capital each, marked at every month end; the three conditions —
 * drawdown, down episodes, not just less risk — are read off those marks for the top decile against the benchmark.
 *
 * What it writes. For the repository: reports/compounder-backtest-us-h3-<date>.md and .json — returns of portfolios and counts; no
 * ticker, no name, no price of any share (sharadar.com/terms). For the owner's eyes: backtest-detail.json inside the store folder,
 * which .gitignore excludes — each cohort's members and how every departed holding was closed. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { readYear, yearsOnDisk } from './compounder-prices-us.mjs';
import { seriesOf } from './compounder-sharadar-crosscheck.mjs';
import { haircutOf } from './compounder-sharadar-us.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = require(path.join(ROOT, 'compounder.js'));

/* ---------- the numbers of the hypothesis file, as code ---------- */
export const COST = 0.0025;             // 25 basis points a side (owner)
export const DD_RATIO = 0.80;           // condition 1: the top decile's largest fall is no more than 80% of the benchmark's (owner)
export const EPISODE_FALL = 0.15;       // condition 2: a fall of the benchmark of 15% or more, peak to trough on its own curve (owner)
export const EPISODE_SHARE = 0.75;      // … the top decile falls less in at least three of every four, rounded up (owner)
export const RETURN_SLACK = 0.010;      // condition 3: annual return no more than 1.0 point below the benchmark's (owner)
export const HOLD_DAYS = 365, STALE_BARS = 10, ACTIVE_DAYS = 456, TURNOVER_BARS = 20;

const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const stdev = a => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((p, c) => p + (c - m) * (c - m), 0) / (a.length - 1)); };   // as momentum.js
const addDays = (date, n) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000;

/* ---------- one holding ---------- */
/** One holding from bar s to bar e. `close(i)` is the series' adjusted close at bar i or NaN; `last` the last bar with a close;
 *  `dep` the series' entry in departures.json ({ listed, events: [{ date, kind, haircut }] }) or null; `dates` the calendar.
 *  → { a, kc, kind, haircut, why }: a[k] is the value at bar s + k of one unit bought at s — a missing close inside a live series
 *  carries the last one forward — up to kc, the offset at which the holding is closed (−1: held to the exit).
 *  A holding is closed (a) at the first closing event dated after the purchase and on or before the exit: at the last close on or
 *  before the event's day — for a move over the counter, the last close before it — or (b) when the series stops more than `stale`
 *  bars before the exit with no such event: at its last close, by the next event if there is one, else as "reason not given".
 *  `until` (README, D0c — agreed 28 Dec 2026, after the merger case; null unless the run asks for it, and the test of 26 Dec 2026 did
 *  not): the series is this company's only up to that date. A holding still open then is closed there at its last traded price,
 *  like any other acquisition, unless a closing event comes first — it does not follow the series into another company's prices. */
export function holdingPath({ close, last, s, e, dates, dep, stale = STALE_BARS, until = null }) {
  let p0 = NaN; for (let j = s; j >= 0 && j >= s - stale; j--) { const c = close(j); if (c > 0) { p0 = c; break; } }
  if (!(p0 > 0)) return null;
  const events = ((dep && dep.events) || []).slice().sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0)); let ev = events.find(x => x.date > dates[s]); let kcBar = -1, kind = null, haircut = 0, why = null;
  const ends = until && until < dates[e] && !(ev && ev.date <= until); if (ends) ev = { date: until, kind: 'acquired', haircut: 0 };
  if (ev && ev.date <= dates[e]) {
    let b = e; while (b > s && (ev.kind === 'otc' ? dates[b] >= ev.date : dates[b] > ev.date)) b--;
    kcBar = Math.max(s, Math.min(b, last)); kind = ev.kind; haircut = ev.haircut; why = ends ? 'series end date' : 'event';
  } else if (last < e - stale) { kcBar = Math.max(s, last); kind = ev ? ev.kind : 'unknown'; haircut = ev ? ev.haircut : haircutOf(dep && dep.listed); why = ev ? 'stopped before its event' : 'stopped, no event'; }
  const end = kcBar >= 0 ? kcBar : e; const a = new Float64Array(end - s + 1); let cur = p0;
  for (let i = s; i <= end; i++) { const c = close(i); if (c > 0) cur = c; a[i - s] = cur / p0; }
  return { a, kc: kcBar >= 0 ? kcBar - s : -1, kind, haircut: kind === 'acquired' ? 0 : haircut, why };
}
/** What a closed holding is worth on its closing day, before the cost of selling: the last traded price for an acquisition; less the
 *  haircut for everything else — or nothing at all on the pessimistic row. */
export const proceedsOf = (p, pessimistic) => (p.kind === 'acquired' ? p.a[p.kc] : pessimistic ? 0 : p.a[p.kc] * (1 - p.haircut));

/* ---------- one cohort's portfolio, day by day ---------- */
/** An equal-weight portfolio of `paths` over len bars. → { T, A, D, closed }: per bar and per unit of capital at the purchase, before
 *  the cost of buying — A the holdings still held, D what closed holdings have left (sold at `cost`, then parked), T = A + D.
 *  `bench` is the benchmark's own T for the same cohort: parked money earns its return. With bench null the portfolio IS the benchmark,
 *  and its parked money earns the return of the portfolio itself — which comes to the return of what is still held, the day's
 *  close-outs included (T′/T = A′/A, where A′ counts a holding closed that day at what it left). */
export function legPath(paths, len, { bench = null, cost = COST, pessimistic = false } = {}) {
  const n = paths.length; const T = new Float64Array(len), A = new Float64Array(len), D = new Float64Array(len); const closed = {};
  if (!n) return { T, A, D, closed, n };
  let parked = 0; T[0] = 1; A[0] = 1; D[0] = 0;
  // a holding closed on the day it is bought (kc = 0) is settled before the first step
  const settle = (p, k) => { closed[p.kind] = (closed[p.kind] || 0) + 1; return proceedsOf(p, pessimistic) * (1 - cost); };
  let alive = paths.filter(p => p.kc !== 0); for (const p of paths) if (p.kc === 0) parked += settle(p, 0);
  { let a0 = 0; for (const p of alive) a0 += p.a[0]; A[0] = a0 / n; D[0] = parked / n; T[0] = A[0] + D[0]; }
  for (let k = 1; k < len; k++) {
    let prev = 0, held = 0, out = 0; const next = [];
    for (const p of alive) { prev += p.a[k - 1]; if (p.kc === k) out += settle(p, k); else { held += p.a[k]; next.push(p); } }
    const r = bench ? (bench[k - 1] > 0 ? bench[k] / bench[k - 1] : 1) : (prev > 0 ? (held + out) / prev : 1);
    parked = parked * r + out; alive = next; A[k] = held / n; D[k] = parked / n; T[k] = A[k] + D[k];
  }
  return { T, A, D, closed, n };
}
/** The leg's value at offset k, net of the cost of buying — and, `sold`, of selling what is still held (a closed holding has paid). */
export const legValue = (leg, k, cost = COST, sold = false) => (1 - cost) * (sold ? (1 - cost) * leg.A[k] + leg.D[k] : leg.T[k]);

/* ---------- the rolling portfolio ---------- */
/** Month-end bars after `first` up to `last`, with `first` in front and `last` at the end: the marks. */
export function monthMarks(dates, first, last) {
  const m = [first]; for (let i = first + 1; i <= last; i++) if (i === last || dates[i].slice(0, 7) !== dates[i + 1].slice(0, 7)) m.push(i); return m;
}
/** The last four cohorts, a quarter of capital each, marked at `marks`. legs: [{ s, e, leg }] — bought at bar s, sold at bar e (the
 *  caller ends a leg no later than the day the same quarter's next cohort is bought, so no more than four are ever held). Each
 *  month's return is the average of the four quarters' returns that month — a quarter not yet bought, or between a sale and the next
 *  purchase, earns nothing — so the legs are brought back to a quarter each at every mark, as in the earlier reports. The cost of
 *  buying falls in the month of the purchase and the cost of selling in the month of the sale. → { values, returns } per mark. */
export function rollingValues(legs, marks, cost = COST, slots = 4) {
  const values = [1], returns = [];
  for (let m = 1; m < marks.length; m++) { const a = marks[m - 1], b = marks[m]; let r = 0;
    for (const L of legs) { if (!L.leg.n || L.s >= b || L.e <= a) continue;
      const v0 = L.s >= a ? 1 : legValue(L.leg, a - L.s, cost); const v1 = L.e <= b ? legValue(L.leg, L.e - L.s, cost, true) : legValue(L.leg, b - L.s, cost);
      if (v0 > 0) r += (v1 / v0 - 1) / slots; }
    returns.push(r); values.push(values[values.length - 1] * (1 + r)); }
  return { values, returns };
}
/** What a curve of monthly marks says: total, annual return, largest fall, Sharpe (monthly, annualised, no risk-free rate). */
export function curveStats(values, markDates) {
  const returns = []; for (let k = 1; k < values.length; k++) returns.push(values[k] / values[k - 1] - 1);
  let peak = values[0], dd = 0; for (const v of values) { peak = Math.max(peak, v); dd = Math.max(dd, 1 - v / peak); }
  const years = daysBetween(markDates[0], markDates[markDates.length - 1]) / 365.25; const total = values[values.length - 1] / values[0] - 1; const sd = stdev(returns);
  return { total, cagr: years > 0 && values[values.length - 1] > 0 ? Math.pow(values[values.length - 1] / values[0], 1 / years) - 1 : null, maxDrawdown: dd, sharpe: sd ? mean(returns) / sd * Math.sqrt(12) : null, months: returns.length, years };
}

/* ---------- the three conditions ---------- */
/** The falls of a curve of `threshold` or more, peak to trough: an episode runs from a high to the lowest mark before the curve is
 *  back at that high (or to the lowest mark so far, if it never is), so two episodes never overlap. → [{ peak, trough, fall, recovered }] (indices). */
export function episodes(values, threshold = EPISODE_FALL) {
  const out = []; let pk = 0, tr = 0;
  const flush = recovered => { const fall = 1 - values[tr] / values[pk]; if (tr > pk && fall >= threshold - 1e-12) out.push({ peak: pk, trough: tr, fall, recovered }); };
  for (let k = 1; k < values.length; k++) { if (values[k] >= values[pk]) { flush(true); pk = k; tr = k; } else if (values[k] < values[tr]) tr = k; }
  flush(false); return out;
}
/** Conditions 1–3 for a portfolio's marks against the benchmark's, on the same mark dates. */
export function conditions(top, bench, markDates) {
  const st = curveStats(top, markDates), sb = curveStats(bench, markDates);
  const ratio = sb.maxDrawdown > 0 ? st.maxDrawdown / sb.maxDrawdown : null;
  const eps = episodes(bench).map(x => { const b = bench[x.trough] / bench[x.peak] - 1, t = top[x.trough] / top[x.peak] - 1; return { from: markDates[x.peak], to: markDates[x.trough], recovered: x.recovered, bench: b, top: t, fellLess: t > b }; });
  const need = Math.ceil(eps.length * EPISODE_SHARE - 1e-9), won = eps.filter(x => x.fellLess).length;
  const c1 = { ratio, top: st.maxDrawdown, bench: sb.maxDrawdown, pass: ratio != null && ratio <= DD_RATIO + 1e-12 };
  const c2 = { episodes: eps, won, need, pass: eps.length ? won >= need : null };   // no fall of 15% in the window: nothing to count, and that is not a pass
  const c3 = { sharpeTop: st.sharpe, sharpeBench: sb.sharpe, cagrTop: st.cagr, cagrBench: sb.cagr, gap: st.cagr != null && sb.cagr != null ? st.cagr - sb.cagr : null,
    pass: st.sharpe != null && sb.sharpe != null && st.cagr != null && sb.cagr != null && st.sharpe > sb.sharpe && st.cagr >= sb.cagr - RETURN_SLACK - 1e-12 };
  return { c1, c2, c3, pass: c1.pass === true && c2.pass === true && c3.pass === true, top: st, bench: sb };
}

/* ---------- the store ---------- */
/** Reads the loader's store into typed arrays, a year at a time. → { dates, sym: Map ticker → { seg, first, last }, index, close, … } */
export async function loadStore(dir) {
  const pdir = path.join(dir, 'prices'); const years = await yearsOnDisk(pdir); if (!years.length) return null;
  const dates = [], yearStart = [], yearOf = []; const sym = new Map(); const index = []; let hasU = 0, noU = 0, indexName = null;
  for (let y = 0; y < years.length; y++) { const f = await readYear(years[y], pdir); const n = f.dates.length; const base = dates.length; yearStart.push(base);
    for (let k = 0; k < n; k++) { dates.push(f.dates[k]); yearOf.push(y); index.push(f.index && f.index.c && f.index.c[k] != null ? f.index.c[k] : NaN); } if (f.index && f.index.name) indexName = f.index.name;
    for (const [t, S] of Object.entries(f.symbols)) { let e = sym.get(t); if (!e) { e = { seg: [], first: -1, last: -1 }; sym.set(t, e); }
      const c = new Float64Array(n).fill(NaN), tt = new Float32Array(n).fill(NaN), u = new Float32Array(n).fill(NaN); if (S.u) hasU++; else noU++;
      for (let k = 0; k < n; k++) { const v = S.c[k]; if (v != null && v > 0) { c[k] = v; if (e.first < 0) e.first = base + k; e.last = base + k; } if (S.t && S.t[k] != null) tt[k] = S.t[k]; const uu = S.u ? S.u[k] : null; u[k] = uu != null ? uu : v != null ? v : NaN; }
      e.seg[y] = { c, t: tt, u }; } }
  const get = (t, i, a) => { const e = sym.get(t); if (!e) return NaN; const y = yearOf[i]; const g = e.seg[y]; return g ? g[a][i - yearStart[y]] : NaN; };
  return { dir, years, dates, sym, index, indexName, noU, hasU, close: (t, i) => get(t, i, 'c'), unadj: (t, i) => get(t, i, 'u'), turnover: (t, i) => get(t, i, 't') };
}
const readJson = async (f, d) => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch (e) { if (d !== undefined && e.code === 'ENOENT') return d; throw e; } };

/* ---------- the run ---------- */
const SIC_DIVISION = sic => { const m = Math.floor((sic || 0) / 100); return sic == null ? 'not given' : m < 10 ? 'Agriculture, forestry, fishing' : m < 15 ? 'Mining, oil and gas' : m < 18 ? 'Construction' : m < 40 ? 'Manufacturing' : m < 50 ? 'Transport, communications, utilities' : m < 52 ? 'Wholesale' : m < 60 ? 'Retail' : m < 68 ? 'Finance, property' : m < 90 ? 'Services' : 'Other'; };
const SIC_GROUP = { 13: 'oil and gas extraction', 20: 'food', 28: 'chemicals and drugs', 33: 'primary metals', 34: 'fabricated metal', 35: 'machinery and computers', 36: 'electronics', 37: 'transport equipment', 38: 'instruments', 48: 'communications', 49: 'utilities', 50: 'wholesale, durable', 51: 'wholesale, non-durable', 56: 'apparel shops', 58: 'restaurants', 59: 'other retail', 73: 'business services and software', 80: 'health services', 87: 'engineering and management services' };
const THRESHOLDS = [['traits.roce.threshold', 'ROCE level'], ['traits.growthWithoutDilution.minRevenueCagr', 'revenue CAGR'], ['traits.growthWithoutDilution.maxShareCountGrowth', 'share-count growth'], ['traits.cashConversion.minRatio', 'OCF / NI'], ['traits.leverage.maxNetDebtToEbitda', 'net debt / EBITDA']];

const byName = how => how === 'name' || how === 'name-loose';
export async function run(o) {
  const t0 = Date.now(); const log = o.quiet ? () => {} : s => console.log(s);
  const screen = await readJson(o.screen); const M = screen.markets.us; const D = o.deciles; const cost = o.cost;
  const universe = await readJson(path.join(o.data, 'universe.json')); const facts = {};
  for (const f of (await fs.readdir(path.join(o.data, 'facts'))).sort()) if (f.endsWith('.json')) Object.assign(facts, await readJson(path.join(o.data, 'facts', f)));
  const P = await loadStore(o.store); if (!P) throw new Error(`no price files in ${path.join(o.store, 'prices')} — the store is written by node scripts/compounder-sharadar-us.mjs, from home, after the three bulk files are downloaded.`);
  const filers = await readJson(path.join(o.store, 'filers.json'), null), depFile = await readJson(path.join(o.store, 'departures.json'), null), meta = await readJson(path.join(o.store, 'meta.json'), {});
  if (!filers || !depFile) throw new Error(`${o.store} has prices but no filers.json or departures.json — it is not the loader's store.`);
  const vetted = await readJson(o.vetted || path.join(o.data, 'name-matches-vetted.json'), null); const keep = new Map(((vetted && vetted.keep) || []).filter(k => k && k.cik != null).map(k => [Number(k.cik), k.until || null]));
  const names = { listed: keep.size, used: 0, leftOut: 0, shared: 0 };
  const departures = depFile.series || {}; const madeUp = o.madeUp || !/^Sharadar bulk files/.test(meta.source || '');
  const { dates } = P; const N = dates.length; const pos = new Map(dates.map((d, i) => [d, i]));
  const onOrBefore = date => { let lo = 0, hi = N - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (dates[m] <= date) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
  const onOrAfter = date => { const r = onOrBefore(addDays(date, -1)) + 1; return r < N ? r : -1; };
  const departed = universe.departed || []; const isDeparted = new Set(departed.map(c => c.cik));
  const inStore = new Set(universe.companies.map(c => c.cik)); const store = { universe: { companies: [...universe.companies, ...departed.filter(c => !inStore.has(c.cik))] }, facts };
  const sicOf = new Map(store.universe.companies.map(c => [c.cik, c.sic]));
  // filer → its series, in the order they are tried: tied by CIK before tied by name, the oldest first
  // a tie (listing-ties.json, written into filers.json by the loader) is a filer priced through the series Sharadar files under another SEC number:
  // read one by one like the vetted names, so it is used as it stands; an entry's own `until` ends it, whatever tied it
  const seriesByCik = new Map(); const howOf = new Map(), untilOf = new Map(); const ties = { filers: 0 };
  for (const [cik, entry] of Object.entries(filers)) { const ok = o.nameMatches && keep.has(Number(cik)); if (entry.some(e => byName(e.how))) { if (ok) names.used++; else names.leftOut++; } if (entry.some(e => e.how === 'tie')) ties.filers++;
    const list = entry.filter(e => !byName(e.how) || ok); if (!list.length) continue; seriesByCik.set(Number(cik), seriesOf(list));
    for (const e of list) { const key = Number(cik) + '|' + e.ticker; howOf.set(key, e.how); const until = e.until || (byName(e.how) ? keep.get(Number(cik)) : null); if (until) untilOf.set(key, until); } }
  log(`store: ${N} days ${dates[0]} → ${dates[N - 1]}, ${P.sym.size} series${P.noU ? ` (${P.noU} symbol-years without an unadjusted close: the adjusted one stands in)` : ''}; filers with a series: ${seriesByCik.size}; facts: ${Object.keys(facts).length} filers (${departed.length} departed in universe.json); screen v${screen.version}${madeUp ? ' — MADE-UP OR UNIDENTIFIED STORE' : ''}`);

  /* cohort dates: the first trading day of the quarter, with twelve months of prices after it */
  const cohortDates = [];
  { const y0 = +dates[0].slice(0, 4), y1 = +dates[N - 1].slice(0, 4);
    for (let y = y0; y <= y1; y++) for (const m of ['01', '04', '07', '10']) { const i = onOrAfter(`${y}-${m}-01`); if (i < 1) continue; const d = dates[i];
      if (d.slice(5, 7) !== m || d < o.from || d > o.to || addDays(d, HOLD_DAYS) > dates[N - 1]) continue; cohortDates.push(d); } }
  if (!cohortDates.length) throw new Error(`no cohort between ${o.from} and ${o.to} has twelve months of prices after it in this store (${dates[0]} → ${dates[N - 1]})`);
  const exitOf = d => onOrBefore(addDays(d, HOLD_DAYS));

  /* prices on a date, by filer */
  const priceCache = new Map();
  function pricesAt(i) {
    if (priceCache.has(i)) return priceCache.get(i);
    const prices = {}; const stat = { offExchange: 0, byName: 0 }; const date = dates[i];
    for (const [cik, tickers] of seriesByCik) { let off = false;
      for (const t of tickers) { const S = P.sym.get(t); if (!S || S.last < i || S.first > i) continue; const how = howOf.get(cik + '|' + t) || 'cik'; const until = untilOf.get(cik + '|' + t); if (until && date > until) continue;   // a vetted name match, a tie or a depositary receipt with an end date
        let j = i; while (j >= 0 && j >= i - STALE_BARS && !(P.close(t, j) > 0)) j--; if (j < 0 || j < i - STALE_BARS) continue;
        const dep = departures[t]; if (dep && dep.events.some(e => e.date <= date)) { off = true; continue; }   // it has left its exchange: not a purchase of this screen
        let sum = 0, n = 0; for (let k = Math.max(0, j - TURNOVER_BARS + 1); k <= j; k++) { const x = P.turnover(t, k); if (x === x) { sum += x; n++; } }
        const u = P.unadj(t, j); prices[cik] = { price: u > 0 ? u : P.close(t, j), date: dates[j], avgTurnover: n ? +(sum / n).toFixed(3) : null, series: t, how }; break; }
      if (!prices[cik] && off) stat.offExchange++; }
    const out = { prices, stat }; priceCache.set(i, out); return out;
  }
  /* a holding's path, by cohort and series: the same whatever portfolio holds it */
  const pathCache = new Map();
  // o.closeAtEnd (README, D0c): an entry's end date closes a holding there. A depositary receipt's end date is not one of these — the share
  // goes on being the same share, only price × shares stops being its market value — so it is the end dates of ties and vetted names.
  const endOf = (cik, t) => (o.closeAtEnd && howOf.get(cik + '|' + t) !== 'cik' ? untilOf.get(cik + '|' + t) || null : null);
  const pathOf = (t, s, e, cik) => { const until = endOf(cik, t); const key = s + ':' + t + (until ? ':' + until : ''); let p = pathCache.get(key); if (p === undefined) { const S = P.sym.get(t); p = holdingPath({ close: i => P.close(t, i), last: S.last, s, e, dates, dep: departures[t], until }); pathCache.set(key, p); } return p; };
  const gpa = (cik, date) => { const co = facts[cik]; if (!co) return null; const ys = C.visibleYears(co, date); const y = ys[ys.length - 1]; if (!y) return null; const v = k => (y[k] && typeof y[k].v === 'number' ? y[k].v : null);
    const assets = v('assets'), rev = v('rev'); const gp = v('gp') != null ? v('gp') : rev != null && v('cogs') != null ? rev - v('cogs') : null; return gp != null && assets > 0 ? gp / assets : null; };

  /* Off unless asked for, and never asked for by the test of 26 Dec 2026, whose arithmetic this leaves as it was (README, known limit C1).
     A market value is the close × the share count of the latest annual report; after a split dated later than that report the count is
     stale by the split's ratio. With o.splitFactor(series, reportFiled, date) the count is brought up to the date: screenAt multiplies
     price by shares, so the ratio goes on the price it is given. Used by scripts/compounder-splitcount.mjs, which counts and computes no return. */
  // o.shareCount (README, D0b): 'reported' — the test of 26 Dec; 'corrected' — brought up to the date; 'measured' — settled below by countCheck, before any return.
  // BRING says which the rows are computed with; the other arithmetic is run beside them and decides nothing.
  const mode = o.shareCount || (o.splitFactor ? 'corrected' : 'reported'); if (!['reported', 'corrected', 'measured'].includes(mode)) throw new Error(`--share-count is reported, corrected or measured, not "${mode}"`);
  let F = o.splitFactor || null, convention = null;
  if (mode !== 'reported' && !F) { if (!o.splits) throw new Error(`--share-count ${mode} needs the splits: pass --actions FILE, Sharadar's actions download (the .zip as downloaded, or .csv)`);
    const SC = await import('./compounder-splitcount.mjs'); const tally = SC.detectConvention(o.splits, P); const used = SC.chooseConvention(tally, o.convention || null); F = SC.factorFn(o.splits, used); convention = { tally, used, forced: !!o.convention }; }
  let BRING = mode === 'corrected';
  const splitCache = new Map();
  function splitPrices(PA, date) {
    let out = splitCache.get(date); if (out) return out; out = {};
    for (const [cik, p] of Object.entries(PA.prices)) { const co = facts[cik]; const ys = co ? C.visibleYears(co, date) : []; const y = ys[ys.length - 1]; const f = y ? F(p.series, y.filed, date) : 1; out[cik] = f > 0 && f !== 1 ? Object.assign({}, p, { price: p.price * f }) : p; }
    splitCache.set(date, out); return out;
  }
  /** One cohort under one screen definition and one universe: the ranked rows, each with its series, decile and control decile. */
  const rowCache = new WeakMap();
  function cohortRows(date, scr, survivorsOnly, bring = BRING) {
    let byScr = rowCache.get(scr); if (!byScr) rowCache.set(scr, byScr = new Map()); const key = (survivorsOnly ? 's:' : 'a:') + (bring ? 'b:' : '') + date; if (byScr.has(key)) return byScr.get(key);
    const out = cohortRowsFresh(date, scr, survivorsOnly, bring); byScr.set(key, out); return out;
  }
  function cohortRowsFresh(date, scr, survivorsOnly, bring) {
    const i = pos.get(date); const PA = pricesAt(i); const S = C.screenAt(store, scr, date, 'us', bring ? splitPrices(PA, date) : PA.prices);
    const all = S.universe.filter(r => !survivorsOnly || !isDeparted.has(r.cik));
    const active = all.filter(r => !r.reason && r.latestFiled && r.latestFiled >= addDays(date, -ACTIVE_DAYS)); const priced0 = active.filter(r => r.price != null);
    // one series, one company (26 Dec 2026): a filer tied by name is left out on a date its series is priced for a filer tied by CIK — the registrant that took the listing over
    // and of two filers neither tied by CIK that share a series on a date, the one whose latest annual report is the newer stands — the registrant reporting then
    const cikTied = new Set(priced0.filter(r => PA.prices[r.cik].how === 'cik').map(r => PA.prices[r.cik].series)); const newest = new Map();
    for (const r of priced0) { const p = PA.prices[r.cik]; if (p.how === 'cik' || cikTied.has(p.series)) continue; const b = newest.get(p.series); if (!b || r.latestFiled > b.latestFiled || (r.latestFiled === b.latestFiled && r.cik > b.cik)) newest.set(p.series, r); }
    const priced = priced0.filter(r => PA.prices[r.cik].how === 'cik' || newest.get(PA.prices[r.cik].series) === r);
    const ranked = C.rankUniverse(priced.filter(r => r.inBand === true && r.illiquid !== true), D, 'pass-first', scr.composite);
    for (const r of ranked) { r.series = PA.prices[r.cik].series; r.how = PA.prices[r.cik].how; r.gpa = gpa(r.cik, date); }
    const byGpa = ranked.slice().sort((a, b) => (b.gpa == null ? -Infinity : b.gpa) - (a.gpa == null ? -Infinity : a.gpa)); byGpa.forEach((r, k) => { r.ctlDecile = Math.min(D, Math.floor(k * D / ranked.length) + 1); });
    return { date, i, e: exitOf(date), ranked, priced, counts: { screened: all.length, active: active.length, priced: priced.length, ranked: ranked.length, departedRanked: ranked.filter(r => isDeparted.has(r.cik)).length, byName: ranked.filter(r => byName(r.how)).length, byTie: ranked.filter(r => r.how === 'tie').length, sharedSeries: priced0.length - priced.length, offExchange: PA.stat.offExchange, noGpa: ranked.filter(r => r.gpa == null).length } };
  }
  /* README, D0b — before any return is computed: every company-cohort whose two market values differ, each count against an independent one.
     The cases are the companies the screen could have held that day — screenable, active, priced — with a split on file between the report and the date. */
  let shareCheck = null;
  if (mode === 'measured') { const SC = await import('./compounder-splitcount.mjs'); const cases = [];
    for (const d of cohortDates) { const a = cohortRows(d, screen, false, false), b = cohortRows(d, screen, false, true); const inA = new Set(a.ranked.map(r => r.cik)), inB = new Set(b.ranked.map(r => r.cik)); const PA = pricesAt(a.i);
      for (const r of a.priced) { const p = PA.prices[r.cik]; const f = F(p.series, r.latestFiled, d); if (!(f > 0) || f === 1) continue;
        cases.push({ date: d, cik: r.cik, series: p.series, latestFiled: r.latestFiled, price: p.price, inBand: inA.has(r.cik) ? (inB.has(r.cik) ? 'both' : 'own') : inB.has(r.cik) ? 'corrected' : null }); } }
    shareCheck = SC.countCheck(cases, facts, F, { fileValue: o.marketValue || null }); BRING = shareCheck.decides === 'corrected';
    log(`share count, measured before any return: ${shareCheck.cases} company-cohorts differ; corrected closer ${shareCheck.corrected}, the report's own closer ${shareCheck.own}, level ${shareCheck.tie} → the ${BRING ? 'corrected' : "report's own"} count decides (${shareCheck.why})`); }
  // who is in each cohort and nothing else: no path, no leg, no return (scripts/compounder-splitcount.mjs)
  if (o.membersOnly) return { membersOnly: true, cohortDates, madeUp, cohorts: cohortDates.map(d => { const c = cohortRows(d, screen, false); return { date: d, counts: c.counts, rows: c.ranked.map(r => ({ cik: r.cik, series: r.series, decile: r.decile, cap: r.cap, latestFiled: r.latestFiled })) }; }) };
  const PICK = { bench: () => true, top: r => r.decile === 1, bottom: r => r.decile === D, quality: r => r.ok, control: r => r.ctlDecile === 1 && r.gpa != null };

  /** A whole row of the report: every cohort's legs for the portfolios asked for, the rolling curves and the conditions. */
  function runRow({ scr = screen, pessimistic = false, survivorsOnly = false, keys = ['top'], keepCohorts = false, without = null }) {
    const cohorts = cohortDates.map(d => cohortRows(d, scr, survivorsOnly)); const legs = Object.fromEntries(['bench', ...keys].map(k => [k, []])); const perCohort = [];
    cohorts.forEach((c, ci) => { const len = c.e - c.i + 1; const next = cohorts[ci + 4]; const e = next ? Math.min(c.e, next.i) : c.e;
      const paths = k => c.ranked.filter(PICK[k]).filter(r => !without || !without.has(r.series)).map(r => pathOf(r.series, c.i, c.e, r.cik)).filter(Boolean);
      const bench = legPath(paths('bench'), len, { cost, pessimistic }); legs.bench.push({ s: c.i, e, leg: bench });
      const row = { date: c.date, exit: dates[c.e], counts: c.counts, ret: {}, n: {}, closed: {} };
      for (const k of ['bench', ...keys]) { const leg = k === 'bench' ? bench : legPath(paths(k), len, { bench: bench.T, cost, pessimistic }); if (k !== 'bench') legs[k].push({ s: c.i, e, leg });
        row.n[k] = leg.n; row.ret[k] = leg.n ? legValue(leg, len - 1, cost, true) - 1 : null; row.closed[k] = leg.closed; }
      const i0 = P.index[c.i], i1 = (() => { let j = c.e; while (j > c.i && !(P.index[j] > 0)) j--; return P.index[j]; })(); row.ret.index = i0 > 0 && i1 > 0 ? i1 / i0 - 1 : null;
      if (keepCohorts) row.rows = c.ranked; perCohort.push(row); });
    const first = legs.bench[0].s, last = Math.max(...legs.bench.map(L => L.e)); const marks = monthMarks(dates, first, last); const markDates = marks.map(i => dates[i]);
    const curves = {}; for (const k of Object.keys(legs)) curves[k] = rollingValues(legs[k], marks, cost).values;
    { let cur = NaN; const v = marks.map(i => { let j = i; while (j > first && !(P.index[j] > 0)) j--; if (P.index[j] > 0) cur = P.index[j]; return cur; }); curves.index = v.every(x => x > 0) ? v.map(x => x / v[0]) : null; }
    const stats = {}; for (const [k, v] of Object.entries(curves)) if (v) stats[k] = curveStats(v, markDates);
    const tests = {}; for (const k of keys) tests[k] = conditions(curves[k], curves.bench, markDates);
    const heldFour = marks.slice(1).filter((b, m) => legs.bench.filter(L => L.s < b && L.e > marks[m]).length >= 4).length;
    return { markDates, curves, stats, tests, cohorts: perCohort, months: marks.length - 1, monthsFullyInvested: heldFour };
  }

  /* rows 1 and 2, and what is carried beside them */
  log(`cohorts: ${cohortDates.length}, ${cohortDates[0]} → ${cohortDates[cohortDates.length - 1]}`);
  const info = ['top', 'bottom', 'quality', 'control'];
  const row1 = runRow({ keys: info, keepCohorts: true }); log(`row 1 (main convention): ${Math.round((Date.now() - t0) / 1000)}s`);
  const row2 = runRow({ keys: info, pessimistic: true });
  /* beside the rows, deciding nothing (README, D0b): rows 1 and 2 with the other share count */
  let otherCount = null;
  if (mode !== 'reported') { BRING = !BRING; const a = runRow({}), b = runRow({ pessimistic: true }); BRING = !BRING; const sum = k => a.cohorts.reduce((n, c) => n + c.n[k], 0);
    otherCount = { which: BRING ? 'reported' : 'corrected', main: slim(a.tests.top), pessimistic: slim(b.tests.top), stats: { main: { top: a.stats.top, bench: a.stats.bench }, pessimistic: { top: b.stats.top, bench: b.stats.bench } }, holdings: { bench: sum('bench'), top: sum('top') } }; }
  const surv1 = runRow({ keys: ['top', 'control'], survivorsOnly: true }), surv2 = runRow({ keys: ['top', 'control'], survivorsOnly: true, pessimistic: true });
  /* beside the rows, deciding nothing (26 Dec 2026): rows 1 and 2 again with the holdings taken out of every portfolio and the benchmark whose series is one the
     cross-check left apart from the Yahoo store with no action of Sharadar's to explain it — the list is holes-detail.json beside the store, written by compounder-holes.mjs */
  let disputed = null;
  { const H = await readJson(path.join(o.store, 'holes-detail.json'), null); const list = H && Array.isArray(H.apart) ? H.apart.filter(r => /^no action/i.test(r.cause || '')) : null;
    if (list) { const without = new Set(list.flatMap(r => r.sharadar || [])); const held = k => row1.cohorts.reduce((n, c) => n + c.rows.filter(PICK[k]).filter(r => without.has(r.series)).length, 0);
      const a = runRow({ without }), b = runRow({ without, pessimistic: true }); disputed = { listStamp: H.stamp || null, companies: list.length, series: without.size, heldBench: held('bench'), heldTop: held('top'), main: slim(a.tests.top), pessimistic: slim(b.tests.top), stats: { top: a.stats.top, bench: a.stats.bench } }; } }
  /* row 3: every enabled threshold ±20%, one at a time, on row 1 */
  const robustness = [];
  if (o.robustness) for (const [key, name] of THRESHOLDS) { const ks = key.split('.'); let base = screen; for (const k of ks.slice(0, -1)) base = base && base[k]; if (!base || base.enabled === false || typeof base[ks[ks.length - 1]] !== 'number') continue;
    for (const mult of [0.8, 1.2]) { const s2 = JSON.parse(JSON.stringify(screen)); let q = s2; for (const k of ks.slice(0, -1)) q = q[k]; q[ks[ks.length - 1]] = +(base[ks[ks.length - 1]] * mult).toFixed(3);
      const r = runRow({ scr: s2 }); const pz = runRow({ scr: s2, pessimistic: true }); robustness.push({ threshold: name, key, base: base[ks[ks.length - 1]], value: q[ks[ks.length - 1]], main: r.tests.top, pessimistic: pz.tests.top }); log(`robustness: ${name} ×${mult} — ${r.tests.top.pass ? 'pass' : 'fail'} / ${pz.tests.top.pass ? 'pass' : 'fail'}`); } }

  /* the verdict */
  const t1 = row1.tests.top, t2 = row2.tests.top; const both = t1.pass && t2.pass;
  const flips = robustness.filter(r => !r.main.pass); /* row 3 is the shifts on row 1; row 2 of each shift is carried for information */ const robust = !o.robustness ? null : both ? flips.length === 0 : null;
  const verdict = both && robust === true ? 'PASS' : both && robust === null ? 'PASS on rows 1 and 2 — the ±20% shifts were not run' : 'FAIL';

  /* the readings the hypothesis file asks for beside a pass */
  const mix = (key) => { const div = {}, grp = {}; let n = 0; for (const c of row1.cohorts) for (const r of c.rows) { if (!PICK[key](r)) continue; n++; const sic = sicOf.get(r.cik); const d = SIC_DIVISION(sic); div[d] = (div[d] || 0) + 1; const g = sic == null ? null : Math.floor(sic / 100); if (g != null) grp[g] = (grp[g] || 0) + 1; } return { n, div, grp }; };
  const mixTop = mix('top'), mixBench = mix('bench');
  const closedAgg = key => { const out = { n: 0 }; for (const c of row1.cohorts) { out.n += c.n[key]; for (const [k, v] of Object.entries(c.closed[key] || {})) out[k] = (out[k] || 0) + v; } return out; };
  const whyAgg = {}; for (const p of pathCache.values()) if (p && p.kc >= 0) whyAgg[p.why] = (whyAgg[p.why] || 0) + 1;
  const closedAtEnd = { bench: 0, top: 0 }; for (const c of row1.cohorts) for (const r of c.rows) { const p = pathOf(r.series, pos.get(c.date), exitOf(c.date), r.cik); if (p && p.kc >= 0 && p.why === 'series end date') { closedAtEnd.bench++; if (PICK.top(r)) closedAtEnd.top++; } }   // company-cohorts on row 1 (README, D0c)

  const stamp = o.stamp || new Date().toISOString().slice(0, 10);
  const result = { stamp, madeUp, screenVersion: screen.version, names, ties, disputed, params: { from: o.from, to: o.to, deciles: D, cost, holdDays: HOLD_DAYS, nameMatches: o.nameMatches, robustness: o.robustness, closeAtEnd: !!o.closeAtEnd, shareCount: mode, bars: { ddRatio: DD_RATIO, episodeFall: EPISODE_FALL, episodeShare: EPISODE_SHARE, returnSlack: RETURN_SLACK } },
    store: { from: dates[0], to: dates[N - 1], series: P.sym.size, fileEnd: depFile.fileEnd || null, loaded: meta.asOf || null }, verdict, robust,
    row1: strip(row1), row2: strip(row2), survivors: { main: strip(surv1), pessimistic: strip(surv2) }, robustness: robustness.map(r => ({ threshold: r.threshold, base: r.base, value: r.value, main: slim(r.main), pessimistic: slim(r.pessimistic) })),
    sectorMix: { top: mixTop, bench: mixBench }, closed: { bench: closedAgg('bench'), top: closedAgg('top') }, closedHow: whyAgg, closedAtEnd, shareCount: mode === 'reported' ? null : { mode, decides: BRING ? 'corrected' : 'reported', convention, check: shareCheck ? Object.assign({}, shareCheck, { detail: undefined }) : null, other: otherCount }, seconds: Math.round((Date.now() - t0) / 1000) };
  const detail = { stamp, shareCount: shareCheck ? shareCheck.detail : undefined, note: 'Members and close-outs by cohort — names Sharadar tickers beside figures derived from its prices: this file stays beside the store and out of the repository.',
    cohorts: row1.cohorts.map(c => ({ date: c.date, exit: c.exit, top: c.rows.filter(PICK.top).map(r => r.series), control: c.rows.filter(PICK.control).map(r => r.series), quality: c.rows.filter(PICK.quality).map(r => r.series), bottom: c.rows.filter(PICK.bottom).map(r => r.series), benchmark: c.rows.map(r => r.series), band: c.rows.length,
      closed: c.rows.map(r => ({ r, p: pathOf(r.series, pos.get(c.date), exitOf(c.date), r.cik) })).filter(x => x.p && x.p.kc >= 0).map(x => ({ series: x.r.series, cik: x.r.cik, decile: x.r.decile, kind: x.p.kind, haircut: x.p.haircut, on: dates[pos.get(c.date) + x.p.kc], at: +x.p.a[x.p.kc].toFixed(4), why: x.p.why })) })) };
  return { result, detail, lines: reportLines(result, { M, screen, universe, departed: departed.length }) };
}
const slim = t => ({ pass: t.pass, c1: t.c1, c2: { won: t.c2.won, need: t.c2.need, n: t.c2.episodes.length, pass: t.c2.pass }, c3: t.c3 });
const strip = r => ({ markDates: r.markDates, curves: Object.fromEntries(Object.entries(r.curves).map(([k, v]) => [k, v && v.map(x => +x.toFixed(5))])), stats: r.stats, tests: r.tests, months: r.months, monthsFullyInvested: r.monthsFullyInvested,
  cohorts: r.cohorts.map(c => ({ date: c.date, exit: c.exit, counts: c.counts, n: c.n, ret: c.ret, closed: c.closed })) });

/* ---------- the report ---------- */
const f = (x, d = 1) => (x == null || !isFinite(x) ? '—' : (x * 100).toFixed(d) + '%'); const sg = (x, d = 1) => (x == null || !isFinite(x) ? '—' : (x >= 0 ? '+' : '') + (x * 100).toFixed(d) + '%');
const pp = (x, d = 1) => (x == null || !isFinite(x) ? '—' : (x >= 0 ? '+' : '') + (x * 100).toFixed(d) + ' pts'); const n2 = x => (x == null || !isFinite(x) ? '—' : x.toFixed(2)); const nf = x => Number(x).toLocaleString('en-US'); const yn = p => (p === true ? 'yes' : p === false ? '**no**' : '**not testable**');
/** README, D0b: the share-count measure, written into the report ahead of the verdict and the returns. Counts only. */
export function shareCountLines(S) {
  const L = []; const K = S.check, c = S.convention; const name = w => (w === 'corrected' ? 'count brought up to the date' : 'report\'s own count'); const tri = x => `${nf(x.corrected)} / ${nf(x.own)} / ${nf(x.tie)}`;
  const fault = 'A market value is the close × a share count. After a split dated later than the annual report, the report\'s own count is stale by the split\'s ratio; the count brought up to the date by the splits on file is not — unless the report\'s count already held the split, or the split record is itself wrong, and then it counts the split twice.';
  if (!K) { L.push(`## Which share count — the ${name(S.decides)}, as asked for`, '', `${fault} This run was asked for the ${name(S.decides)} (\`--share-count ${S.mode}\`); nothing was measured. Rows 1 and 2 with the other count are beside the rows further down and decide nothing.`, ''); }
  else {
    L.push(`## Which share count — measured before any return was computed`, '', `${fault} So neither is assumed (earlier-years file, addendum 2, 27 Dec 2026). For every company-cohort in which the two give a different market value — a company the screen could have held that day, with a split on file between its report and the date — each count is set against an independent one: ${K.usedFileValue ? 'the file\'s own market value where it has one, otherwise ' : ''}the share count of the first annual report filed after the cohort's date. Later information audits a figure here; it chooses no holding.`, '',
      `| | company-cohorts |`, `|---|---:|`, `| the two market values differ | ${nf(K.cases)} |`, `| — of them in the benchmark under either count | ${nf(K.inBand.cases)} |`, `| judged | ${nf(K.judged)} |`, `| **the count brought up to the date is the closer** | **${nf(K.corrected)}** |`, `| **the report's own count is the closer** | **${nf(K.own)}** |`, `| level | ${nf(K.tie)} |`,
      `| not judged — no later annual report with a count | ${nf(K.notJudged.noNext)} |`, `| not judged — another split on file before the next report | ${nf(K.notJudged.furtherSplit)} |`, `| not judged — the report gives no share count | ${nf(K.notJudged.noCount)} |`, '',
      `**The ${name(S.decides)} decides this run** — ${K.why === 'measured' ? 'it is the closer in more of the judged company-cohorts' : K.why === 'level' ? 'the judged company-cohorts are level, so the corrected count stands as decided on 27 Dec 2026' : 'nothing could be judged, so the corrected count stands as decided on 27 Dec 2026'}. Rows 1 and 2 with the ${name(S.other ? S.other.which : S.decides === 'corrected' ? 'reported' : 'corrected')} are beside the rows further down and decide nothing.`, '',
      `Beside this count, deciding nothing (corrected closer / the report's own closer / level): one judgment per company and report, ${tri(K.perReport)}; the company-cohorts in the benchmark under either count, ${tri(K.inBand)}; the cases with another split before the next report, judged with that report's count brought back by it, ${tri(K.further)} — they are left out of the count that decides because the yardstick would lean on the split file that is on trial.`, '');
    const ORDER = ['forward splits', 'reverse splits', 'under 10%', '10% to two for one', 'two for one or more']; const tbl = (title, group) => { const rows = Object.keys(K.by[group]).sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y)); if (!rows.length) return; L.push(`| ${title} | corrected closer | the report's own closer |`, '|---|---:|---:|'); for (const k of rows) L.push(`| ${k} | ${nf(K.by[group][k].corrected)} | ${nf(K.by[group][k].own)} |`); L.push(''); };
    tbl('direction of the split', 'direction'); tbl('size of the split', 'size'); tbl('judged against', 'how'); }
  if (c) L.push(`Which way a split's value runs was read off the prices, not assumed: ${nf(c.tally.direct)} splits say the share count is multiplied by the value, ${nf(c.tally.inverse)} say divided; ${nf(c.tally.neither)} fit neither, ${nf(c.tally.small)} were too small to tell from a day's move, ${nf(c.tally.noPrice)} had no price on the day. Used: **${c.used === 'direct' ? 'multiplied' : 'divided'}**${c.forced ? ' (given on the command line)' : ''}.`, '');
  return L;
}
export function reportLines(R, ctx) {
  const L = []; const { row1, row2 } = R; const t1 = row1.tests.top, t2 = row2.tests.top; const cs = row1.cohorts; const D = R.params.deciles;
  const avg = k => Math.round(mean(cs.map(c => c.n[k])));
  L.push(`# The compounder's third hypothesis, tested — ${R.stamp}${R.madeUp ? ' — MADE-UP FILES, NOT A RESULT' : ''}`, '');
  if (R.madeUp) L.push(`> **This run is a trial of the script on made-up prices.** The store it read was not written from Sharadar's files (or \`--made-up\` was passed), so every figure below is arithmetic on invented numbers and says nothing about the screen. The verdict is read only from a run on the real store, from home.`, '');
  L.push(`Screen v${R.screenVersion}, frozen, on ${cs.length} quarterly cohorts, ${cs[0].date} → ${cs[cs.length - 1].date}, each held twelve months (last exit ${cs[cs.length - 1].exit}). The claim, the benchmark, the three conditions, the rows and the delisting convention are those of \`reports/compounder-hypothesis-3-2026-11-23.md\`, final before any price of a departed company was loaded; nothing here was chosen after a result was seen. Universe: every filer with five fiscal years filed and a 10-K in the previous 15 months — ${nf(ctx.universe.screenable || ctx.universe.companies.length)} store companies and the ${nf(ctx.departed)} that have left — priced from the survivor-complete store (${R.store.from} → ${R.store.to}), inside the $${ctx.M.marketCap.min}M–$${nf(ctx.M.marketCap.max)}M band on the date and above the $${ctx.M.minAvgDailyDollarVolume}M-a-day floor: ${nf(avg('bench'))} companies a cohort on average, held equal-weight, are the benchmark; the top decile is ${nf(avg('top'))}. Costs: ${(R.params.cost * 1e4).toFixed(0)} basis points a side, on every portfolio alike. **Research aid, not investment advice.** No ticker, name or price of any share is in this report.`, '');
  if (R.shareCount) L.push(...shareCountLines(R.shareCount));
  L.push(`## Verdict: ${R.verdict}${R.verdict === 'PASS' ? ' — on the three conditions, both rows and the shifts; the four readings below are read before it stands' : ''}`, '',
    `| condition (bars fixed on 23 Nov 2026) | row 1 — the convention as written | pass | row 2 — every delisting that is not an acquisition a total loss | pass |`, `|---|---|---|---|---|`,
    `| **1 Drawdown** — the top decile's largest fall is no more than ${f(DD_RATIO, 0)} of the benchmark's | ${f(t1.c1.top)} against ${f(t1.c1.bench)}: ${t1.c1.ratio == null ? '—' : n2(t1.c1.ratio)} | ${yn(t1.c1.pass)} | ${f(t2.c1.top)} against ${f(t2.c1.bench)}: ${t2.c1.ratio == null ? '—' : n2(t2.c1.ratio)} | ${yn(t2.c1.pass)} |`,
    `| **2 Down episodes** — over each fall of the benchmark of ${f(EPISODE_FALL, 0)} or more the top decile falls less, in three of every four | ${t1.c2.won} of ${t1.c2.episodes.length} (needs ${t1.c2.need}) | ${yn(t1.c2.pass)} | ${t2.c2.won} of ${t2.c2.episodes.length} (needs ${t2.c2.need}) | ${yn(t2.c2.pass)} |`,
    `| **3 Not just less risk** — Sharpe above the benchmark's, and annual return no more than ${(RETURN_SLACK * 100).toFixed(1)} point below it | Sharpe ${n2(t1.c3.sharpeTop)} against ${n2(t1.c3.sharpeBench)}; ${sg(t1.c3.cagrTop)} a year against ${sg(t1.c3.cagrBench)} (${pp(t1.c3.gap)}) | ${yn(t1.c3.pass)} | Sharpe ${n2(t2.c3.sharpeTop)} against ${n2(t2.c3.sharpeBench)}; ${sg(t2.c3.cagrTop)} a year against ${sg(t2.c3.cagrBench)} (${pp(t2.c3.gap)}) | ${yn(t2.c3.pass)} |`,
    `| **all three** | | ${yn(t1.pass)} | | ${yn(t2.pass)} |`, '',
    `Robustness — no single ±20% shift of a v0.3 threshold may turn a pass into a fail: ${!R.params.robustness ? 'not run (`--no-robustness`).' : R.robust === true ? 'none does.' : R.robust === false ? 'it does not hold — see the table below.' : 'rows 1 and 2 do not both pass, so there is no pass to hold; the table below is for the record.'}`, '',
    `A pass is all three conditions on both rows, robust to the shifts, and none of the four readings further down against it. **A result that misses a bar but moves the right way is a measurement, not a pass.** By the decision rule of the hypothesis file: on a pass the screen's top decile becomes a paper list for twelve months and no money goes on it before that reading; on a fail the screen is closed for good.`, '');
  const statRow = (name, s) => `| ${name} | ${sg(s && s.total, 0)} | ${sg(s && s.cagr)} | ${f(s && s.maxDrawdown)} | ${n2(s && s.sharpe)} |`;
  for (const [title, r] of [['Row 1 — the rolling portfolios, the convention as written', row1], ['Row 2 — the same, every delisting that is not an acquisition a total loss', row2]])
    L.push(`## ${title}`, '', `The last four cohorts held, a quarter of capital each, marked at ${r.months} month ends, ${r.markDates[0]} → ${r.markDates[r.markDates.length - 1]} (${r.monthsFullyInvested} of them with four cohorts held: the first three quarters are part cash, and so is the last year, as the cohorts run off — for every portfolio alike).`, '',
      `| portfolio | total | a year | largest fall | Sharpe |`, `|---|---|---|---|---|`, statRow('**Top decile** (v0.3)', r.stats.top), statRow('**Benchmark** — the equal-weight band', r.stats.bench), statRow('Quality list (for information)', r.stats.quality), statRow('Bottom decile (for information)', r.stats.bottom), statRow('Control: top decile on gross profit ÷ assets (for information)', r.stats.control), statRow('Russell 2000 — price index, held throughout, no cost: the thing one could buy', r.stats.index), '');
  L.push(`## The down episodes`, '', `Each fall of the benchmark of ${f(EPISODE_FALL, 0)} or more on its own monthly marks, from a high to the lowest mark before that high is regained. They are whatever the curve shows; none was chosen.`, '', `| row | from the high of | to the low of | benchmark | top decile | fell less |`, `|---|---|---|---|---|---|`);
  for (const [name, t] of [['1', t1], ['2', t2]]) { if (!t.c2.episodes.length) L.push(`| ${name} | — | — | no fall of ${f(EPISODE_FALL, 0)} | | |`); for (const e of t.c2.episodes) L.push(`| ${name} | ${e.from} | ${e.to}${e.recovered ? '' : ' (high not regained by the end)'} | ${sg(e.bench)} | ${sg(e.top)} | ${e.fellLess ? 'yes' : 'no'} |`); }
  L.push('');
  if (R.params.robustness) { L.push(`## Row 3 — every enabled threshold ±20%, one at a time`, '', `The benchmark does not move with a threshold; only the top decile does. (The ROCE level is the rank in v0.3 and its threshold only draws the quality list, so shifting it leaves the top decile where it was.)`, '', `| threshold | as written | shifted to | drawdown ratio | episodes | Sharpe, top − benchmark | return, top − benchmark | row 1 — this is row 3 | row 2, for information |`, `|---|---|---|---|---|---|---|---|---|`);
    for (const r of R.robustness) L.push(`| ${r.threshold} | ${r.base} | ${r.value} | ${r.main.c1.ratio == null ? '—' : n2(r.main.c1.ratio)} | ${r.main.c2.won} of ${r.main.c2.n} | ${r.main.c3.sharpeTop == null || r.main.c3.sharpeBench == null ? '—' : (r.main.c3.sharpeTop - r.main.c3.sharpeBench >= 0 ? '+' : '') + (r.main.c3.sharpeTop - r.main.c3.sharpeBench).toFixed(2)} | ${pp(r.main.c3.gap)} | ${yn(r.main.pass)} | ${yn(r.pessimistic.pass)} |`); L.push(''); }
  if (R.shareCount && R.shareCount.other) { const o = R.shareCount.other, m = o.main, z = o.pessimistic; const sh = t => (t.c3.sharpeTop == null || t.c3.sharpeBench == null ? '—' : (t.c3.sharpeTop - t.c3.sharpeBench >= 0 ? '+' : '') + (t.c3.sharpeTop - t.c3.sharpeBench).toFixed(2)); const own = o.which === 'reported';
    L.push(`## Beside the rows — the other share count`, '', `Rows 1 and 2 again with ${own ? 'the annual report\'s own share count, not brought up for splits — the arithmetic of the test of 26 Dec 2026' : 'the share count brought up to the date by the splits on file'}: ${nf(o.holdings.bench)} benchmark holdings and ${nf(o.holdings.top)} in the top decile, against ${nf(cs.reduce((p, c) => p + c.n.bench, 0))} and ${nf(cs.reduce((p, c) => p + c.n.top, 0))} above. The band, the deciles and the benchmark are redrawn with it. This decides nothing (earlier-years file, addendum 2).`, '',
      `| | top decile, a year | benchmark, a year | drawdown ratio | episodes | Sharpe, top − benchmark | return, top − benchmark | passes |`, `|---|---|---|---|---|---|---|---|`,
      `| row 1 with it | ${sg(o.stats.main.top && o.stats.main.top.cagr)} | ${sg(o.stats.main.bench && o.stats.main.bench.cagr)} | ${m.c1.ratio == null ? '—' : n2(m.c1.ratio)} | ${m.c2.won} of ${m.c2.n} | ${sh(m)} | ${pp(m.c3.gap)} | ${yn(m.pass)} |`, `| row 2 with it | ${sg(o.stats.pessimistic.top && o.stats.pessimistic.top.cagr)} | ${sg(o.stats.pessimistic.bench && o.stats.pessimistic.bench.cagr)} | ${z.c1.ratio == null ? '—' : n2(z.c1.ratio)} | ${z.c2.won} of ${z.c2.n} | ${sh(z)} | ${pp(z.c3.gap)} | ${yn(z.pass)} |`, ''); }
  if (R.disputed) { const d = R.disputed, m = d.main, z = d.pessimistic; const sh = t => (t.c3.sharpeTop == null || t.c3.sharpeBench == null ? '—' : (t.c3.sharpeTop - t.c3.sharpeBench >= 0 ? '+' : '') + (t.c3.sharpeTop - t.c3.sharpeBench).toFixed(2));
    L.push(`## Beside the rows — without the prices the two sources dispute`, '', `Rows 1 and 2 again with ${nf(d.companies)} companies' holdings taken out of every portfolio and of the benchmark: the ones the cross-check left apart from the Yahoo store with no split, dividend or other action of Sharadar's to explain it (the list of ${d.listStamp || 'no date'}, beside the store). On row 1 they are ${nf(d.heldBench)} of the benchmark's company-cohorts and ${nf(d.heldTop)} of the top decile's. The deciles are not redrawn. This decides nothing; it says whether the verdict leans on a price that could not be confirmed.`, '',
      `| | drawdown ratio | episodes | Sharpe, top − benchmark | return, top − benchmark | passes |`, `|---|---|---|---|---|---|`,
      `| row 1 without them | ${m.c1.ratio == null ? '—' : n2(m.c1.ratio)} | ${m.c2.won} of ${m.c2.n} | ${sh(m)} | ${pp(m.c3.gap)} | ${yn(m.pass)} |`, `| row 2 without them | ${z.c1.ratio == null ? '—' : n2(z.c1.ratio)} | ${z.c2.won} of ${z.c2.n} | ${sh(z)} | ${pp(z.c3.gap)} | ${yn(z.pass)} |`, ''); }
  // the four readings
  const ctl1 = row1.tests.control, ctl2 = row2.tests.control; const epsWon = t1.c2.episodes.filter(e => e.fellLess); const adv = t1.c2.episodes.map(e => e.top - e.bench);
  const shares = (m, key) => Object.fromEntries(Object.entries(m[key]).map(([k, v]) => [k, v / m.n])); const dT = shares(R.sectorMix.top, 'div'), dB = shares(R.sectorMix.bench, 'div'); const gT = shares(R.sectorMix.top, 'grp'), gB = shares(R.sectorMix.bench, 'grp');
  const groups = [...new Set([...Object.keys(gT), ...Object.keys(gB)])].map(g => ({ g, top: gT[g] || 0, bench: gB[g] || 0 })).sort((a, b) => Math.abs(b.top - b.bench) - Math.abs(a.top - a.bench)).slice(0, 6);
  L.push(`## The four readings that count against a pass`, '',
    `**One episode.** The top decile's fall less the benchmark's, episode by episode on row 1: ${adv.length ? adv.map(x => pp(x)).join(', ') : 'no episode'}${adv.length > 1 && Math.max(...adv) > 0 ? `; the largest single advantage is ${f(Math.max(...adv) / adv.filter(x => x > 0).reduce((p, c) => p + c, 0), 0)} of all the advantage there is` : ''}. ${epsWon.length} of ${t1.c2.episodes.length} went the top decile's way.`, '',
    `**One sector.** Where the top decile's company-cohorts sit against the benchmark's, by SIC division, and the six two-digit groups where the two differ most:`, '', `| SIC division | top decile | benchmark |`, `|---|---|---|`, ...[...new Set([...Object.keys(dB), ...Object.keys(dT)])].sort((a, b) => (dB[b] || 0) - (dB[a] || 0)).map(k => `| ${k} | ${f(dT[k] || 0)} | ${f(dB[k] || 0)} |`), '',
    `| SIC group | top decile | benchmark | difference |`, `|---|---|---|---|`, ...groups.map(x => `| ${x.g}${SIC_GROUP[x.g] ? ' — ' + SIC_GROUP[x.g] : ''} | ${f(x.top)} | ${f(x.bench)} | ${pp(x.top - x.bench)} |`), '',
    `**The convention.** Row 2 is the reading for it: ${t1.pass && !t2.pass ? 'row 1 passes and row 2 does not — that is a fail.' : t1.pass && t2.pass ? 'both rows pass.' : 'row 1 does not pass.'}`, '',
    `**The control.** The top decile on gross profit ÷ total assets alone, same universe, same test: row 1 ${ctl1.pass ? 'passes' : 'does not pass'} all three (drawdown ratio ${ctl1.c1.ratio == null ? '—' : n2(ctl1.c1.ratio)}, ${ctl1.c2.won} of ${ctl1.c2.episodes.length} episodes, Sharpe ${n2(ctl1.c3.sharpeTop)} against ${n2(ctl1.c3.sharpeBench)}, ${pp(ctl1.c3.gap)} a year against the benchmark); row 2 ${ctl2.pass ? 'passes' : 'does not pass'}. ${ctl1.pass && t1.pass ? 'If one ratio passes as comfortably as the screen, the finding is "profitability", not this screen.' : ''} Of the ranked company-cohorts ${f(mean(cs.map(c => c.counts.ranked ? c.counts.noGpa / c.counts.ranked : 0)))} have no gross-profit line and cannot be in the control's top decile.`, '');
  // what the departed changed
  const s1 = R.survivors.main, s2 = R.survivors.pessimistic;
  const line = (name, t) => `| ${name} | ${f(t.c1.top)} / ${f(t.c1.bench)} (${t.c1.ratio == null ? '—' : n2(t.c1.ratio)}) | ${t.c2.won} of ${t.c2.episodes.length} | ${n2(t.c3.sharpeTop)} / ${n2(t.c3.sharpeBench)} | ${sg(t.c3.cagrTop)} / ${sg(t.c3.cagrBench)} | ${yn(t.pass)} |`;
  L.push(`## What the departed companies changed — for information`, '', `Rows 1 and 4 again with the filers that have left taken out of the universe (the benchmark is then the equal-weight band of today's survivors), priced from the same store so that only the universe differs.`, '',
    `| | largest fall, top / benchmark (ratio) | episodes | Sharpe, top / benchmark | a year, top / benchmark | all three |`, `|---|---|---|---|---|---|`,
    line('v0.3 top decile — whole universe, row 1', t1), line('v0.3 top decile — survivors only, as written', s1.tests.top), line('v0.3 top decile — survivors only, total loss', s2.tests.top), line('control — whole universe, row 1', ctl1), line('control — survivors only, as written', s1.tests.control), '',
    `Of the benchmark's company-cohorts ${f(mean(cs.map(c => c.counts.ranked ? c.counts.departedRanked / c.counts.ranked : 0)))} are filers that have since left, on average (${f(cs[0].counts.ranked ? cs[0].counts.departedRanked / cs[0].counts.ranked : 0)} in the first cohort, ${f(cs[cs.length - 1].counts.ranked ? cs[cs.length - 1].counts.departedRanked / cs[cs.length - 1].counts.ranked : 0)} in the last).`, '');
  const cb = R.closed.bench, ct = R.closed.top; const kinds = [['acquired', 'acquired or merged — the last traded price'], ['failed', 'bankrupt or liquidated — less the haircut'], ['forcause', 'delisted by the exchange — less the haircut'], ['voluntary', 'voluntary delisting — less the haircut'], ['otc', 'moved over the counter — the last price before the move, less the haircut'], ['unknown', 'reason not given — less the haircut']];
  L.push(`## Holdings closed inside their year`, '', `Company-cohorts on row 1. What a closed holding leaves earns the benchmark's return for the rest of its year.`, '', `| how it ended | benchmark | share | top decile | share |`, `|---|---|---|---|---|`,
    ...kinds.filter(([k]) => cb[k] || ct[k]).map(([k, name]) => `| ${name} | ${nf(cb[k] || 0)} | ${f((cb[k] || 0) / cb.n)} | ${nf(ct[k] || 0)} | ${f((ct[k] || 0) / ct.n)} |`), `| held to the exit | ${nf(cb.n - kinds.reduce((p, [k]) => p + (cb[k] || 0), 0))} | ${f(1 - kinds.reduce((p, [k]) => p + (cb[k] || 0), 0) / cb.n)} | ${nf(ct.n - kinds.reduce((p, [k]) => p + (ct[k] || 0), 0))} | ${f(1 - kinds.reduce((p, [k]) => p + (ct[k] || 0), 0) / ct.n)} |`, '',
    `Closed at a dated event: ${nf(R.closedHow.event || 0)} holdings; the series stopped more than ${STALE_BARS} sessions before the exit and its event is dated later: ${nf(R.closedHow['stopped before its event'] || 0)}; stopped with no event at all (closed as "reason not given"): ${nf(R.closedHow['stopped, no event'] || 0)}. Filers priced through a series matched by name, not by CIK: ${f(mean(cs.map(c => c.counts.ranked ? c.counts.byName / c.counts.ranked : 0)))} of the benchmark${R.params.nameMatches ? '' : ' (`--no-name-matches`: none used)'} — of the filers the loader tied by name, ${nf(R.names.used)} are on the vetted list and used, ${nf(R.names.leftOut)} are not and are left out; a filer tied by name was left out on ${nf(cs.reduce((p, c) => p + (c.counts.sharedSeries || 0), 0))} cohort dates because its series was priced for a filer tied by CIK, or for another filer not tied by CIK whose annual report was the newer. Filers priced through a tie — the series Sharadar files under another SEC number, the same listed company before it re-registered (\`listing-ties.json\`): ${nf((R.ties || {}).filers || 0)} in the store, ${f(mean(cs.map(c => c.counts.ranked ? (c.counts.byTie || 0) / c.counts.ranked : 0)))} of the benchmark. Filers left out on a date because their only priced series had already left its exchange: ${nf(cs.reduce((p, c) => p + c.counts.offExchange, 0))} company-cohorts.`, '');
  L.push(`## By cohort — twelve-month returns after costs, row 1`, '', `| bought | sold | active filers | priced | in the benchmark | of them departed | in the top decile | benchmark | top decile | bottom decile | quality list | control | Russell 2000 |`, `|---|---|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const c of cs) L.push(`| ${c.date} | ${c.exit} | ${nf(c.counts.active)} | ${nf(c.counts.priced)} | ${nf(c.n.bench)} | ${nf(c.counts.departedRanked)} | ${c.n.top} | ${sg(c.ret.bench, 0)} | ${sg(c.ret.top, 0)} | ${sg(c.ret.bottom, 0)} | ${c.n.quality ? sg(c.ret.quality, 0) : '—'} | ${sg(c.ret.control, 0)} | ${sg(c.ret.index, 0)} |`);
  L.push('', `## Readings this script takes — the owner's to change before the real run, not after`, '',
    `The hypothesis file fixes what is tested. It leaves these details of the arithmetic open; each is taken the same way for the top decile and the benchmark.`, '',
    `1. **Costs on a holding that is closed early.** ${(R.params.cost * 1e4).toFixed(0)} basis points when it is bought and ${(R.params.cost * 1e4).toFixed(0)} on what it is closed at — an acquisition too, since the convention closes it at what a holder could have sold for. What is left then earns the benchmark's return for the rest of the year at no further cost: it is a convention for idle money (the alternative was cash at zero), not a purchase.`,
    `2. **"Earns the benchmark's return"** is the return of the same cohort's benchmark — the equal-weight band bought on the same day — from the closing day to the exit. For the benchmark's own closed holdings that is the return of what the benchmark still holds, the day's close-outs included.`,
    `3. **An episode** runs from a high of the benchmark's monthly curve to its lowest mark before that high is regained, and counts when that fall is ${f(EPISODE_FALL, 0)} or more; a fall still open when the window ends counts with its lowest mark so far. "Falls less" compares the two curves between those two marks. A window with no such fall would leave condition 2 not testable, and that is not a pass.`,
    `4. **The rolling portfolio** is a quarter of capital in each of the last four cohorts, brought back to a quarter each at every month end at no cost, as in the reports of 5 Nov; a quarter not yet bought earns nothing, so the first three quarters and the last year are part cash. A cohort is sold no later than the day the same quarter's next cohort is bought. Annual return is the curve's total over the calendar years it spans; Sharpe is the mean of the monthly returns over their standard deviation, times √12, no risk-free rate — \`momentum.js\`'s measure on monthly marks.`,
    `5. **Which series a filer is priced through**: the first of its series — tied by CIK before tied by name, the oldest first — with a close in the ${STALE_BARS} sessions to the date, still trading on or after it, and with no closing event dated on or before it. A share that has already moved over the counter is not bought. A filer tied by name is used only if its SEC number is on the vetted list (\`compounder/data/us/name-matches-vetted.json\`; read 26 Dec 2026, before any result), up to the entry's end date where it has one, and not on a date its series is priced for a filer tied by CIK.`,
    `6. **When a holding is closed**: at the first closing event dated after the purchase and on or before the exit — at the last close on or before the event's day, or for a move over the counter the last close before it; and when a series stops more than ${STALE_BARS} sessions before the exit with no such event, at its last close, by its next event if it has one and otherwise as "reason not given" at the haircut of the exchange it was last listed on.${R.params.closeAtEnd ? ` **And at a series' end date** (README, D0c; agreed 28 Dec 2026, before this run): where a filer is priced through a series only up to a date — a tie or a vetted name with an end date — a holding still open on that date is closed there at its last traded price, like any other acquisition, unless a closing event comes first; it does not follow the series past it. ${R.closedAtEnd.bench} of the benchmark's company-cohorts and ${R.closedAtEnd.top} of the top decile's were closed this way.` : ''}`,
    `7. **The control** ranks the same benchmark on gross profit ÷ total assets from the latest 10-K filed by the date (revenue less cost of revenue where no gross-profit line is tagged); a company without either cannot be in its top decile, which is the top ${D === 10 ? 'tenth' : '1/' + D} of the whole benchmark by count.`,
    `8. **Survivors only** takes the departed filers out of the universe and keeps the price source, so the two rows differ in the universe alone. How the two price sources differ for the companies both have is the cross-check's question (\`scripts/compounder-sharadar-crosscheck.mjs\`).`, '',
    `Reproduce: \`node scripts/compounder-backtest-us.mjs --h3\` (${R.seconds} s here). The monthly curves and every cohort's counts and returns are in the .json beside this file; each cohort's members and close-outs are in \`backtest-detail.json\` beside the store, which stays out of the repository.`, '');
  return L;
}

/* ---------- main ---------- */
export async function main(argv) {
  const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; }; const flag = k => argv.includes('--' + k);
  const data = arg('data', path.join(ROOT, 'compounder', 'data', 'us')); const storeDir = arg('store', path.join(data, 'sharadar', 'store'));
  const o = { data, store: storeDir, screen: arg('screen', path.join(ROOT, 'compounder', 'screen-v0.3.json')), from: arg('from', '2015-01-01'), to: arg('to', '2025-10-31'), deciles: Number(arg('deciles', 10)), cost: Number(arg('cost', COST)),
    robustness: !flag('no-robustness'), nameMatches: !flag('no-name-matches'), madeUp: flag('made-up'), vetted: arg('vetted', null), closeAtEnd: flag('close-at-end'), shareCount: arg('share-count', 'reported'), convention: arg('convention', null), stamp: arg('stamp', null) };
  if (o.shareCount !== 'reported') { const af = arg('actions', null); if (!af) { console.error(`--share-count ${o.shareCount} needs --actions FILE: Sharadar's actions download (the .zip as downloaded, or .csv)`); process.exit(2); }
    try { const SC = await import('./compounder-splitcount.mjs'); o.splits = (await SC.readSplits(af)).by; } catch (e) { console.error(e.message); process.exit(2); } }
  let out; try { out = await run(o); } catch (e) { console.error(e.message); process.exit(2); }
  const OUT = arg('out', path.join(ROOT, 'reports')); await fs.mkdir(OUT, { recursive: true }); const name = `compounder-backtest-us-h3-${out.result.stamp}${out.result.madeUp ? '-made-up' : ''}`;
  await fs.writeFile(path.join(OUT, name + '.md'), out.lines.join('\n') + '\n'); await fs.writeFile(path.join(OUT, name + '.json'), JSON.stringify(out.result, null, 1));
  const dp = arg('detail', path.join(storeDir, 'backtest-detail.json')); await fs.writeFile(dp, JSON.stringify(out.detail));
  const rel = p => path.relative(ROOT, p) || p; console.log('\n' + out.lines.slice(0, 16).join('\n'));
  console.log(`\nwrote ${rel(path.join(OUT, name + '.md'))} (and .json) — returns of portfolios and counts${out.result.madeUp ? '; MADE-UP: not for the repository' : '; commit those'}\nwrote ${rel(dp)} — members and close-outs, for reading; it stays out of the repository`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
