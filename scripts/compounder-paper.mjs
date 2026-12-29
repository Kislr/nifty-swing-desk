/* Compounder — the paper record: the third hypothesis' two portfolios, bought on paper from January 2027 and followed.
 * The rules are compounder/PAPER.md, fixed on 27 Dec 2026 before the first entry. This file is those rules and nothing else.
 *
 *   node scripts/compounder-paper.mjs               what the weekly job runs: today's list, a cohort if one is due, the marks, the record
 *   node scripts/compounder-paper.mjs --no-fetch    today's list and the record from what is already stored (no price request; opens nothing)
 *   node scripts/compounder-paper.mjs --rehearse    a made-up cohort on a past date, fetched and marked for real, printed, nothing written
 *
 * What is followed is what was tested on 26 Dec 2026 and failed (reports/compounder-backtest-us-h3-2026-12-26.md): screen v0.3, frozen —
 * the top decile of the band against the equal-weight band, a cohort on the first trading day of each quarter, held twelve months,
 * 25 basis points a side, the last four cohorts a quarter of capital each, marked at month ends, the same three conditions. The
 * portfolio arithmetic is imported from the test (compounder-h3.mjs), not written again.
 *
 * Public data only: annual reports from EDGAR by the date each was filed, closes from Yahoo. No Sharadar file is read here and none
 * can be: this runs on GitHub, where they are not. Returns are not taken from the price store, whose older bars are not re-adjusted
 * after a split or a dividend: each run asks Yahoo afresh for every holding of an open cohort, and a holding's value is the ratio
 * of two adjusted closes of one answer — a total return, whatever has been paid or split since.
 *
 * Writes compounder/data/us/paper/: cohort-DATE.json (the members, written once and never again), marks.json (each holding's value
 * at each mark), record.json (what the page reads). No dependencies; Node 20+. */
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { COST, HOLD_DAYS, STALE_BARS, ACTIVE_DAYS, TURNOVER_BARS, EPISODE_FALL, legPath, legValue, rollingValues, curveStats, conditions, monthMarks } from './compounder-h3.mjs';
import { HAIRCUT } from './compounder-sharadar-us.mjs';
import { chart } from './compounder-prices-us.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = require(path.join(ROOT, 'compounder.js'));
const E = require(path.join(ROOT, 'engine.js'));

export const START = '2027-01-01';     // no cohort before the first trading day of January 2027: nothing is bought before the rules were written
export const OPEN_WITHIN = 28;         // days after its date within which a cohort is opened; after that it is recorded as missed, never filled in later
export const DECILES = 10, SLOTS = 4;
export const MAX_FETCH_ERRORS = 0.02;  // a run in which more than 2% of the requests fail for a reason other than "no such symbol" writes nothing
const QUARTER = new Set(['01', '04', '07', '10']);

const addDays = (date, n) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => (Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000;
const r5 = x => (x == null || !Number.isFinite(x) ? null : +x.toFixed(5));
const onOrBefore = (dates, date) => { let lo = 0, hi = dates.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (dates[m] <= date) { r = m; lo = m + 1; } else hi = m - 1; } return r; };

/* ---------- which dates ---------- */
/** The first trading day of each quarter in a calendar, on or after `from`. The calendar's first day is never one: nothing shows it is a month's first. */
export function cohortDatesIn(dates, from = START) {
  const out = []; for (let i = 1; i < dates.length; i++) { const d = dates[i]; if (d >= from && QUARTER.has(d.slice(5, 7)) && dates[i - 1].slice(0, 7) !== d.slice(0, 7)) out.push(d); } return out;
}
/** A cohort's exit: the last trading day on or before twelve months (365 days) after its date — null until the calendar has reached it. */
export function exitOf(dates, date) { const x = addDays(date, HOLD_DAYS); if (dates[dates.length - 1] < x) return null; return dates[onOrBefore(dates, x)]; }
/** The dates on which holdings are valued: every cohort's date and exit, every month's last trading day from the first cohort on, and the calendar's last day. */
export function gridOf(dates, cohortDates) {
  if (!cohortDates.length) return []; const first = cohortDates[0], last = dates[dates.length - 1]; const g = new Set([last]);
  for (const d of cohortDates) { g.add(d); const x = exitOf(dates, d); if (x) g.add(x); }
  for (let i = 0; i + 1 < dates.length; i++) if (dates[i] >= first && dates[i].slice(0, 7) !== dates[i + 1].slice(0, 7)) g.add(dates[i]);
  return [...g].filter(d => d >= first).sort();
}

/* ---------- who is bought ---------- */
/** Price, date and 20-day average dollar turnover at bar i for every company with a ticker — as the weekly screen reads the store. */
export function pricesAt(bars, universe, i) {
  const prices = {}; const byTicker = {}; for (const c of universe.companies) if (c.ticker) byTicker[c.ticker] = c.cik;
  for (const [t, B] of Object.entries(bars.sym)) { const cik = byTicker[t]; if (cik == null) continue; let j = i; while (j >= 0 && B.c[j] == null) j--; if (j < 0 || i - j > STALE_BARS) continue;
    const turn = []; for (let k = Math.max(0, j - TURNOVER_BARS + 1); k <= j; k++) if (B.t[k] != null) turn.push(B.t[k]);
    prices[cik] = { price: B.c[j], date: bars.dates[j], avgTurnover: turn.length ? +(turn.reduce((a, b) => a + b, 0) / turn.length).toFixed(3) : null }; }
  return prices;
}
/** By how much a share count reported on `after` has been multiplied by `upTo`: the product of the ratios of the splits on file between the two.
 *  `splits` is the price store's record for one symbol, { date: 'new:old' } — '25:1' is twenty-five shares for one, '1:10' one for ten,
 *  '103:100' a 3% stock dividend. The source files a spin-off's price adjustment the same way ('1272:1000'): no share changes hands in
 *  one, so a ratio whose two sides in lowest terms are both over 100 is not applied. */
export function splitFactor(splits, after, upTo) {
  const gcd = (a, b) => (b ? gcd(b, a % b) : a); let f = 1;
  for (const [d, s] of Object.entries(splits || {})) { if (!(d > after && d <= upTo)) continue; const [n, m] = String(s).split(':').map(Number); if (!(n > 0 && m > 0)) continue;
    const g = Number.isInteger(n) && Number.isInteger(m) ? gcd(n, m) : 1; if (n / g > 100 && m / g > 100) continue; f *= n / m; }
  return f;
}
/** The band on a date, ranked — the test's recipe (compounder-h3.mjs, cohortRowsFresh) on the public stores: every screenable company
 *  whose latest annual report was filed within 456 days, priced on the date, inside the cap band and above the turnover floor; ordered
 *  by gates passed and then by the level of ROCE; deciles cut from that order. Only reports filed on or before the date are read. */
export function selectCohort({ universe, facts, screen, bars, date }) {
  const i = bars.dates.indexOf(date); if (i < 0) throw new Error(`${date} is not a trading day in the price store`);
  // A market value is the close × the share count of the latest annual report. After a split dated later than that report the
  // count is stale by the split's ratio (found 27 Dec 2026: a 25-for-1 split put a $120,000M company in the band at $4,800M), so
  // the count is brought up to the date by every split on file after the report and on or before the date. screenAt multiplies
  // price by shares, so the ratio is put on the price it is given; the close that is written down is the close.
  const prices = pricesAt(bars, universe, i); const raw = {}; let splitFixed = 0;
  for (const c of universe.companies) { const p = prices[c.cik]; const co = facts[c.cik]; if (!p || !co) continue; raw[c.cik] = p.price; const ys = C.visibleYears(co, date); const y = ys[ys.length - 1]; if (!y) continue;
    const f = splitFactor(bars.splits && bars.splits[c.ticker], y.filed, date); if (f !== 1) { prices[c.cik] = Object.assign({}, p, { price: p.price * f }); splitFixed++; } }
  const S = C.screenAt({ universe, facts }, screen, date, 'us', prices);
  const active = S.universe.filter(r => !r.reason && r.latestFiled && r.latestFiled >= addDays(date, -ACTIVE_DAYS)); const priced = active.filter(r => r.price != null);
  const ranked = C.rankUniverse(priced.filter(r => r.inBand === true && r.illiquid !== true), DECILES, 'pass-first', screen.composite);
  const ex = new Map(universe.companies.map(c => [c.cik, c.exchange || null]));
  const tv = t => (t && t.value != null ? t.value : null);
  const rows = ranked.map(r => ({ cik: r.cik, ticker: r.ticker, name: r.name, sicDesc: r.sicDesc || null, exchange: ex.get(r.cik) || null, rank: r.uRank, decile: r.decile, gates: r.gatesPassed, ok: !!r.ok,
    cap: r.cap, price: raw[r.cik] != null ? raw[r.cik] : r.price, priceDate: r.priceDate, avgTurnover: r.avgTurnover, latest: r.latest, latestFiled: r.latestFiled,
    roce: tv(r.traits.roce), growth: tv(r.traits.growth), dilution: r.traits.growth && r.traits.growth.dilution != null ? r.traits.growth.dilution : null, cashConversion: tv(r.traits.cashConversion), leverage: tv(r.traits.leverage),
    pass: { growth: r.traits.growth ? r.traits.growth.pass : null, cashConversion: r.traits.cashConversion ? r.traits.cashConversion.pass : null, leverage: r.traits.leverage ? r.traits.leverage.pass : null } }));
  return { date, rows, counts: { screened: S.universe.length, active: active.length, priced: priced.length, ranked: rows.length, top: rows.filter(r => r.decile === 1).length, sharesBroughtUpForASplit: splitFixed } };
}
/** What goes into the file: the top decile in full, the rest of the band as the benchmark needs it. */
const slimRow = r => (r.decile === 1 ? r : { cik: r.cik, ticker: r.ticker, name: r.name, exchange: r.exchange, rank: r.rank, decile: r.decile, price: r.price });

/* ---------- what a holding is worth ---------- */
/** One holding's value at each grid date, as a multiple of its value on the cohort's date, from one answer of the price source.
 *  `bars` [{ d, c }] ascending, closes adjusted for splits and dividends as of the answer; `latest` the calendar's last day.
 *  → { a, last: [date, ratio], stop } — or { error } when the answer has no close on the cohort's date or within 10 days before it.
 *  A date with no bar takes the last close before it. `stop` is the day of the last bar when that is more than `stale` trading days
 *  before the calendar's last day: the series has ended, and every later date carries its last value. */
export function valueOnGrid(bars, grid, date, dates, stale = STALE_BARS) {
  if (!bars || !bars.length) return { error: 'no bars' };
  let k = -1; for (let j = 0; j < bars.length && bars[j].d <= date; j++) k = j;
  if (k < 0 || !(bars[k].c > 0) || daysBetween(bars[k].d, date) > 10) return { error: 'no close on the cohort date', first: bars[0].d, last: bars[bars.length - 1].d, n: bars.length, at: k >= 0 ? [bars[k].d, bars[k].c] : null };   // the detail is for the log: what the answer did hold
  const base = bars[k].c; const a = []; let j = k;
  for (const g of grid) { while (j + 1 < bars.length && bars[j + 1].d <= g) j++; a.push(r5(bars[j].c / base)); }
  const lastBar = bars[bars.length - 1]; const li = onOrBefore(dates, lastBar.d); const stopped = li >= 0 && dates.length - 1 - li > stale;
  return { a, last: [lastBar.d, r5(lastBar.c / base)], stop: stopped ? lastBar.d : null };
}
/** The ratio a fresh answer gives between the cohort's date and a later day — only if it has a bar on exactly that day. Splits and
 *  dividends since restate every earlier close by the same factor, so for one and the same share this ratio does not change from week to week. */
export function ratioOn(bars, date, at) { let k = -1, j = -1; for (let i = 0; i < bars.length; i++) { if (bars[i].d <= date) k = i; if (bars[i].d === at) j = i; } return k >= 0 && j >= 0 && bars[k].c > 0 ? bars[j].c / bars[k].c : null; }
export const MISMATCH = 0.02;   // a fresh answer more than 2% from what the record holds for a day already marked is not trusted that week
/** SEC's list of tickers as it stands today (one request): → { tickersOf: Map SEC number → [tickers], ownerOf: Map ticker → SEC number }.
 *  The store's own list is a quarter old at worst; a purchase of a held company shows here within days. */
export async function secTickers(fetchFn = fetch) {
  const res = await fetchFn('https://www.sec.gov/files/company_tickers_exchange.json', { headers: { 'User-Agent': process.env.EDGAR_USER_AGENT || 'nifty-swing-desk research (https://github.com/Kislr/nifty-swing-desk)', 'Accept-Encoding': 'gzip, deflate' } });
  if (!res.ok) throw new Error(`SEC's ticker list: http ${res.status}`); const j = await res.json(); const f = j.fields || []; const ci = f.indexOf('cik'), ti = f.indexOf('ticker'); if (ci < 0 || ti < 0 || !Array.isArray(j.data) || j.data.length < 1000) throw new Error('SEC\'s ticker list: not the shape expected');
  return tickerMaps(j.data.map(r => ({ cik: Number(r[ci]), tickers: [r[ti]] })));
}
/** The companies whose ticker SEC's list gives to another filer today: → [{ cik, ticker, name, to }]. A ticker the list does not hold at
 *  all says nothing and is left alone. Used by the weekly screen (README, C4e — 29 Dec 2026: a company bought on 2 Nov 2026 whose symbol
 *  and price series went on as its buyer's): such a company is no longer the listed one, and is not screened through another's prices. */
export function passedTickers(companies, ownerOf) { const out = []; for (const c of companies || []) { if (!c.ticker) continue; const o = ownerOf.get(c.ticker); if (o != null && Number(o) !== Number(c.cik)) out.push({ cik: c.cik, ticker: c.ticker, name: c.name || '', to: Number(o) }); } return out; }
/** [{ cik, tickers }] → the two maps; a ticker belongs to the first SEC number that lists it. */
export function tickerMaps(list) { const tickersOf = new Map(), ownerOf = new Map(); for (const c of list) for (const t of c.tickers || []) { if (!t) continue; if (!tickersOf.has(c.cik)) tickersOf.set(c.cik, []); if (!tickersOf.get(c.cik).includes(t)) tickersOf.get(c.cik).push(t); if (!ownerOf.has(t)) ownerOf.set(t, c.cik); } return { tickersOf, ownerOf }; }
/** A holding the source no longer answers for, from what was stored: its values stand up to the last close seen, which every later date carries. */
export function carryForward(prev, prevGrid, grid, ended) {
  const at = new Map(prevGrid.map((g, k) => [g, prev.a[k]])); const [ld, lr] = prev.last;
  return { a: grid.map(g => (g <= ld && at.has(g) ? at.get(g) : lr)), last: prev.last, stop: prev.stop || (ended ? ld : null), t: prev.t };
}
/** Marks one cohort. `fetched`: Map symbol → { bars, error } ('not found' / 'no data' = the source has no such series any more;
 *  an answer that holds bars but none on or before the cohort's date says the same: only the symbol's last days are left).
 *  `tickerNow(cik, prefer)`: the company's ticker on SEC's list today, so a holding is followed by its SEC number through a change of ticker.
 *  `ownerOf(ticker)`: the SEC number that ticker belongs to today. Two guards for a ticker that changes hands (README, A9; 28 Dec 2026 —
 *  the merger case showed a bought company's ticker and price series carrying on as its buyer's):
 *    - a holding whose SEC number has no ticker today, while the ticker it was followed under belongs to another filer, has ended:
 *      it is closed at the last close the record saw, and the answer under that ticker is not read — unless a person has entered it
 *      as the same company under a new SEC number (`renumbered`), from when it is followed again and its values stand as answered;
 *    - an answer that no longer gives, for the last day already marked, the ratio the record holds for it (more than 2% apart) is
 *      another series or a changed one: it is not used that week, the holding keeps its last value, and the log names it.
 *  → { grid, h: { cik: { t, a, last, stop, noFetch? } }, counts, leftOut: [{ cik, ticker, decile, why, first, last, bars, at }] } — leftOut: never valued, and why */
export function markCohort({ cohort, prev, grid, dates, fetched, tickerNow, ownerOf }) {
  const h = {}; const counts = { live: 0, stopped: 0, carried: 0, dropped: 0, passed: 0, mismatch: 0 }; const notes = []; const leftOut = []; const gone = e => e === 'not found' || e === 'no data' || e === 'no bars';
  for (const r of cohort.rows) { const was = prev && prev.h[r.cik]; const used = (was && was.t) || r.ticker; const now = tickerNow ? tickerNow(r.cik, used) : null; const sym = now || r.ticker;
    const taken = !now && ownerOf ? [used, r.ticker].find(t => { const o = ownerOf(t); return o != null && Number(o) !== Number(r.cik); }) : null;
    if (taken) { if (!was) { counts.dropped++; leftOut.push({ cik: r.cik, ticker: r.ticker, decile: r.decile, why: 'its ticker belongs to another filer on SEC\'s list', first: null, last: null, bars: 0, at: null }); continue; }
      h[r.cik] = carryForward(was, prev.grid, grid, true); counts.stopped++; if (!was.stop) { counts.passed++; notes.push(`${r.ticker} (SEC ${r.cik}): no ticker on SEC's list today and ${taken} belongs to SEC ${ownerOf(taken)} — ended at its last close seen, ${was.last[0]}`); } continue; }
    let f = fetched.get(sym); if ((!f || f.error) && sym !== r.ticker && fetched.get(r.ticker) && !fetched.get(r.ticker).error) f = fetched.get(r.ticker);
    const v = f && !f.error ? valueOnGrid(f.bars, grid, cohort.date, dates) : { error: (f && f.error) || 'not asked' };
    if (!v.error && was && !was.stop && was.last) { const fresh = ratioOn(f.bars, cohort.date, was.last[0]);   // the same share gives the same ratio for a day already marked
      if (fresh != null && Math.abs(fresh / was.last[1] - 1) > MISMATCH) { h[r.cik] = carryForward(was, prev.grid, grid, false); h[r.cik].noFetch = `the answer under ${sym} no longer matches the record: ${((fresh / was.last[1] - 1) * 100).toFixed(1)}% apart on ${was.last[0]}`; counts.carried++; counts.mismatch++; notes.push(`${r.ticker} (SEC ${r.cik}): ${h[r.cik].noFetch} — not used this week`); continue; } }
    if (!v.error) { h[r.cik] = { t: sym, a: v.a, last: v.last, stop: v.stop }; v.stop ? counts.stopped++ : counts.live++; continue; }   // an answer with a close on the cohort's date is this holding's series, and stands — also after a gap that looked like an end
    if (!was) { counts.dropped++; leftOut.push({ cik: r.cik, ticker: sym, decile: r.decile, why: v.error, first: v.first || null, last: v.last || null, bars: v.n || 0, at: v.at || null }); continue; }                                   // never valued: at the opening it is left out of the cohort before the file is written
    // Found by the rehearsal of 27 Dec 2026: once a share has stopped trading the source still answers for its symbol, but only with
    // its last day or days. For a holding already valued that answer is an end, on the day it shows — not a week without an answer.
    const stub = v.error === 'no close on the cohort date' && v.n > 0; const ended = gone(v.error) || stub || !!was.stop; h[r.cik] = carryForward(was, prev.grid, grid, ended);
    if (stub && !was.stop && v.last > h[r.cik].last[0]) h[r.cik].stop = v.last;   // its true last day, later than the last close the record saw; the value stays that close
    if (ended) counts.stopped++; else { h[r.cik].noFetch = v.error; counts.carried++; } }
  return { grid, h, counts, leftOut, notes };
}

/* ---------- the record ---------- */
const haircutFor = ex => (/^nyse$/i.test(ex || '') ? HAIRCUT.nyse : /^nasdaq$/i.test(ex || '') ? HAIRCUT.nasdaq : HAIRCUT.other);
/** The record from the cohorts and their marks. `departures`: [{ cik, kind: 'acquired' | 'failed' | 'otc' | 'other', … }] read from EDGAR by hand.
 *  A holding whose series has ended is closed at the first grid date on or after its last close, at that close: in full if it was
 *  acquired; less the test's haircut for anything else, and for an ending nobody has classified yet; at nothing on the pessimistic row. */
export function buildRecord({ cohorts, marks, dates, indexClose, departures = [], cost = COST }) {
  const cds = cohorts.map(c => c.date).sort(); const G = gridOf(dates, cds); const pos = new Map(G.map((g, k) => [g, k])); const kindOf = new Map(departures.map(d => [Number(d.cik), d.kind]));
  const out = { grid: G, cohorts: [], rows: {} }; if (!cds.length) return out;
  const legs = { main: { top: [], bench: [] }, pessimistic: { top: [], bench: [] } };
  for (const c of cohorts.slice().sort((a, b) => (a.date < b.date ? -1 : 1))) { const M = marks[c.date]; if (!M) continue;
    const exit = exitOf(dates, c.date); const s = pos.get(c.date); const eIdx = exit ? pos.get(exit) : G.length - 1; const len = eIdx - s + 1; const gi = new Map(M.grid.map((g, k) => [g, k]));
    const paths = []; const awaiting = [];
    for (const r of c.rows) { const hd = M.h[r.cik]; if (!hd) continue; const a = new Float64Array(len); for (let k = 0; k < len; k++) { const v = hd.a[gi.get(G[s + k])]; a[k] = v != null ? v : hd.last[1]; }
      let kc = -1, kind = null; if (hd.stop) { for (let k = 0; k < len; k++) if (G[s + k] >= hd.stop) { kc = k; break; } if (kc >= 0) { kind = kindOf.get(r.cik) || 'unknown'; if (kind === 'unknown') awaiting.push({ cik: r.cik, name: r.name, ticker: r.ticker, lastClose: hd.stop, top: r.decile === 1 }); } }
      paths.push({ a: kc >= 0 ? a.slice(0, kc + 1) : a, kc, kind, haircut: kind === 'acquired' ? 0 : haircutFor(r.exchange), top: r.decile === 1 }); }
    const one = { date: c.date, exit, open: !exit, n: { bench: paths.length, top: paths.filter(p => p.top).length }, awaiting, ret: {}, closed: {} };
    for (const row of ['main', 'pessimistic']) { const pess = row === 'pessimistic';
      const bench = legPath(paths, len, { cost, pessimistic: pess }); const top = legPath(paths.filter(p => p.top), len, { bench: bench.T, cost, pessimistic: pess });
      const e = exit ? eIdx : G.length;                                           // a cohort not yet at its exit is not sold: no cost of selling is charged at the last mark
      legs[row].bench.push({ s, e, leg: bench }); legs[row].top.push({ s, e, leg: top });
      one.ret[row] = { bench: r5(legValue(bench, len - 1, cost, !!exit) - 1), top: top.n ? r5(legValue(top, len - 1, cost, !!exit) - 1) : null }; if (!pess) one.closed = { bench: bench.closed, top: top.closed }; }
    const i0 = indexClose(c.date), i1 = indexClose(G[eIdx]); one.ret.index = i0 > 0 && i1 > 0 ? r5(i1 / i0 - 1) : null; out.cohorts.push(one); }
  if (!out.cohorts.length) return out;
  const first = pos.get(out.cohorts[0].date); const marksIdx = monthMarks(G, first, G.length - 1); const markDates = marksIdx.map(k => G[k]);
  const ix0 = indexClose(markDates[0]); const index = markDates.map(d => { const v = indexClose(d); return ix0 > 0 && v > 0 ? r5(v / ix0) : null; });
  for (const row of ['main', 'pessimistic']) { const top = rollingValues(legs[row].top, marksIdx, cost, SLOTS).values, bench = rollingValues(legs[row].bench, marksIdx, cost, SLOTS).values;
    out.rows[row] = { curves: { top: top.map(r5), bench: bench.map(r5) }, tests: markDates.length > 2 ? conditions(top, bench, markDates) : null, stats: markDates.length > 1 ? { top: curveStats(top, markDates), bench: curveStats(bench, markDates) } : null }; }
  out.markDates = markDates; out.index = index; out.months = markDates.length - 1; return out;
}
/** May the record be read yet? Not before its first cohort has run its twelve months, and not until the benchmark has had a fall of 15% or more. */
export function readingOf(record) {
  const c0 = record.cohorts && record.cohorts[0]; const t = record.rows && record.rows.main && record.rows.main.tests; const falls = t ? t.c2.episodes.length : 0;
  if (!c0) return { ready: false, why: 'no cohort has been opened yet' };
  if (c0.open) return { ready: false, why: `the first cohort (${c0.date}) has not run its twelve months` };
  if (!falls) return { ready: false, why: `the benchmark has had no fall of ${Math.round(EPISODE_FALL * 100)}% or more on this record yet — it runs on until it has` };
  return { ready: true, why: `the first cohort has run its twelve months and the benchmark has had ${falls} fall${falls === 1 ? '' : 's'} of ${Math.round(EPISODE_FALL * 100)}% or more`, falls };
}

/* ---------- when a cohort is opened ---------- */
/** → [{ date, action: 'have' | 'open' | 'wait' | 'missed' | 'stopped', why }] for every cohort date in the calendar. `factsAsOf` is the day the
 *  EDGAR store was last refreshed: a cohort is opened only once that is on or after its date, so every report filed by the date is in it. */
export function due({ dates, have, missed = [], factsAsOf, rules }) {
  const last = dates[dates.length - 1]; const out = [];
  for (const d of cohortDatesIn(dates, rules.start || START)) {
    if (have.includes(d)) { out.push({ date: d, action: 'have' }); continue; }
    if (missed.includes(d)) { out.push({ date: d, action: 'missed', why: 'recorded as missed earlier' }); continue; }
    if (rules.stopped && d >= rules.stopped) { out.push({ date: d, action: 'stopped', why: `the record was stopped on ${rules.stopped}` }); continue; }
    if (daysBetween(d, last) > OPEN_WITHIN) { out.push({ date: d, action: 'missed', why: `not opened within ${OPEN_WITHIN} days of its date` }); continue; }
    if (!factsAsOf || factsAsOf < d) { out.push({ date: d, action: 'wait', why: `the EDGAR store was last refreshed on ${factsAsOf || 'no known date'}, before the cohort's date` }); continue; }
    out.push({ date: d, action: 'open' }); }
  return out;
}

/* ---------- reading and writing ---------- */
const readJson = async (p, d) => { try { return JSON.parse(await fs.readFile(p, 'utf8')); } catch (e) { if (e.code === 'ENOENT' && d !== undefined) return d; throw e; } };
async function loadBars(dir, fromYear) {
  const pdir = path.join(dir, 'prices'); const files = []; const seen = new Set();
  for (const f of (await fs.readdir(pdir)).sort()) { if (!/^\d{4}\.json(\.gz)?$/.test(f) || seen.has(f.slice(0, 4)) || +f.slice(0, 4) < fromYear) continue; seen.add(f.slice(0, 4)); const raw = await fs.readFile(path.join(pdir, f)); files.push(JSON.parse((f.endsWith('.gz') ? zlib.gunzipSync(raw) : raw).toString())); }
  if (!files.length) throw new Error(`no price files from ${fromYear} on in ${pdir}`); const bars = E.buildBars(files, []);
  bars.splits = {}; for (const f of files) for (const [t, m] of Object.entries(f.splits || {})) bars.splits[t] = Object.assign(bars.splits[t] || {}, m);   // buildBars drops them; the band needs them
  return bars;
}
/** Asks the price source for each symbol once. → Map symbol → { bars: [{ d, c }], error } */
export async function fetchAll(symbols, { chartFn = chart, range = '2y', log = () => {} } = {}) {
  const out = new Map(); let n = 0;
  for (const s of symbols) { let r; try { r = await chartFn(s, range); } catch (e) { r = { error: 'request failed: ' + (e && e.message ? e.message : e), bars: [] }; }
    out.set(s, r.error ? { error: r.error, bars: [] } : { bars: r.bars.map(b => ({ d: b.d, c: b.c })) }); if (++n % 300 === 0) log(`  ${n}/${symbols.length} asked`); }
  return out;
}
/** The companies a cohort could not hold, for the log: how many for each reason, then each one with what the source's answer did hold. */
export function leftOutLines(leftOut, max = 40) {
  if (!leftOut.length) return []; const by = {}; for (const x of leftOut) by[x.why] = (by[x.why] || 0) + 1;
  const lines = ['  left out, by reason: ' + Object.entries(by).map(([k, n]) => `${n} ${k}`).join('; ') + ` (${leftOut.filter(x => x.decile === 1).length} of them in the top decile)`];
  for (const x of leftOut.slice(0, max)) lines.push(`    ${x.ticker} (SEC ${x.cik}, decile ${x.decile}): ${x.why}` + (x.bars ? ` — the answer holds ${x.bars} bars, ${x.first} to ${x.last}` + (x.at ? `; last close on or before the date: ${x.at[0]} at ${x.at[1]}` : '; none on or before the date') : ''));
  if (leftOut.length > max) lines.push(`    … and ${leftOut.length - max} more`); return lines;
}
const fetchStats = fetched => { let ok = 0, gone = 0, failed = 0; for (const f of fetched.values()) { if (!f.error) ok++; else if (f.error === 'not found' || f.error === 'no data') gone++; else failed++; } return { ok, gone, failed, asked: fetched.size }; };

export async function main(argv = []) {
  const flag = n => argv.includes('--' + n); const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const dir = opt('data', path.join(ROOT, 'compounder', 'data', 'us')); const pdir = path.join(dir, 'paper'); const noFetch = flag('no-fetch'), rehearse = flag('rehearse'); const chartFn = main.chartFn || chart;
  const screen = await readJson(opt('screen', path.join(ROOT, 'compounder', 'screen-v0.3.json'))); const rules = await readJson(opt('rules', path.join(ROOT, 'compounder', 'paper.json')), { start: START, stopped: null });
  const universe = await readJson(path.join(dir, 'universe.json')); const factsMeta = await readJson(path.join(dir, 'facts.meta.json'), {}); const facts = {};
  for (const f of (await fs.readdir(path.join(dir, 'facts'))).sort()) if (f.endsWith('.json')) Object.assign(facts, await readJson(path.join(dir, 'facts', f)));
  const factsAsOf = [universe.asOf, factsMeta.asOf].filter(Boolean).sort()[0] || null;
  // two years back from the first cohort: a report can be 456 days old, and a split since it has to be on file
  const bars = await loadBars(dir, Math.min(+(rules.start || START).slice(0, 4), new Date().getUTCFullYear()) - 2); const dates = bars.dates; const last = dates[dates.length - 1];
  const indexClose = d => { const i = onOrBefore(dates, d); for (let j = i; j >= 0 && j >= i - STALE_BARS; j--) if (bars.index && bars.index.c[j] != null) return bars.index.c[j]; return null; };
  // SEC's list as of today where it can be read (one request; README, A9), else the store's own, which is a quarter old at worst
  let maps = tickerMaps(universe.companies.map(c => ({ cik: c.cik, tickers: [c.ticker, ...(c.tickers || [])] }))); let listOf = `the store's list of ${universe.asOf}`;
  const secFn = main.secFn || (main.chartFn ? null : secTickers);   // a run with a stand-in price source (the checks) does not go to SEC either, unless it brings a stand-in for that too
  if (!noFetch && !rehearse && secFn) { try { maps = await secFn(); listOf = "SEC's list of today"; } catch (e) { console.log(`SEC's ticker list was not read (${e.message || e}): following holdings by the store's list of ${universe.asOf}`); } }
  // a company that carries on under a new SEC number (a re-registration, a new holding company) is the same share: entered by hand in
  // departures.json as { cik, kind: 'renumbered', to: <the new SEC number> }, it is followed under the new number and not ended
  const renumbered = new Map((((await readJson(path.join(pdir, 'departures.json'), { departures: [] })).departures) || []).filter(d => d && d.kind === 'renumbered' && d.to != null).map(d => [Number(d.cik), Number(d.to)]));
  // and the store's own hand list of such companies (README, C4f — 29 Dec 2026), which the weekly screen reads too: one company is entered once
  for (const c of ((await readJson(path.join(dir, 'renumbered.json'), { companies: [] })).companies) || []) if (c && c.cik != null && c.to != null && !renumbered.has(Number(c.cik))) renumbered.set(Number(c.cik), Number(c.to));
  const tickerNow = (cik, prefer) => { const l = maps.tickersOf.get(Number(cik)) || (renumbered.has(Number(cik)) ? maps.tickersOf.get(renumbered.get(Number(cik))) : null); return !l ? null : prefer && l.includes(prefer) ? prefer : l[0]; }; const ownerOf = t => (maps.ownerOf.has(t) ? maps.ownerOf.get(t) : null);
  const symbolsOf = cohort => [...new Set(cohort.rows.flatMap(r => [tickerNow(r.cik, r.ticker), r.ticker]).filter(Boolean))];
  console.log(`paper record: screen v${screen.version}; EDGAR store of ${factsAsOf}; prices to ${last}`);

  if (rehearse) {   // the whole path once, for real, on a date that is not a cohort of the record — to see the machinery work before the first entry depends on it
    const cand = cohortDatesIn(dates, '2000-01-01').filter(d => daysBetween(d, last) >= 45); const date = opt('date', cand[cand.length - 1]); if (!date) throw new Error('no quarter start at least 45 days before the last price');
    const sel = selectCohort({ universe, facts, screen, bars, date }); const cohort = { date, rows: sel.rows.map(slimRow) }; const fetched = await fetchAll(symbolsOf(cohort), { chartFn, log: console.log }); const st = fetchStats(fetched);
    const grid = gridOf(dates, [date]); const M = markCohort({ cohort, prev: null, grid, dates, fetched, tickerNow }); cohort.rows = cohort.rows.filter(r => M.h[r.cik]);
    const R = buildRecord({ cohorts: [cohort], marks: { [date]: M }, dates, indexClose }); const c0 = R.cohorts[0];
    console.log(`REHEARSAL — a made-up cohort on ${date}. It is back-dated and holds only companies still listed today: not a record, not a result, and nothing is written.`);
    console.log(`  band ${sel.counts.ranked} (top decile ${sel.counts.top}); asked ${st.asked}: ${st.ok} answered, ${st.gone} unknown to the source, ${st.failed} failed`);
    console.log(`  valued ${M.counts.live + M.counts.stopped} (${M.counts.stopped} series ended), left out ${M.counts.dropped}; grid ${grid.join(' ')}`);
    for (const l of leftOutLines(M.leftOut)) console.log(l);
    console.log(`  arithmetic check: top ${(c0.ret.main.top * 100).toFixed(2)}%, band ${(c0.ret.main.bench * 100).toFixed(2)}%, Russell 2000 ${c0.ret.index == null ? 'n/a' : (c0.ret.index * 100).toFixed(2) + '%'} from ${date} to ${last}, after the cost of buying`);
    if (st.failed > MAX_FETCH_ERRORS * st.asked) throw new Error(`${st.failed} of ${st.asked} requests failed: above the ${MAX_FETCH_ERRORS * 100}% a real run allows`);
    return { rehearsal: true, sel, st, M, R };
  }

  await fs.mkdir(pdir, { recursive: true });
  const state = await readJson(path.join(pdir, 'marks.json'), { asOf: null, cohorts: {}, missed: [] }); const departures = (await readJson(path.join(pdir, 'departures.json'), { departures: [] })).departures || [];
  const cohorts = []; for (const f of (await fs.readdir(pdir)).sort()) if (/^cohort-\d{4}-\d\d-\d\d\.json$/.test(f)) cohorts.push(await readJson(path.join(pdir, f)));
  const plan = due({ dates, have: cohorts.map(c => c.date), missed: (state.missed || []).map(m => m.date), factsAsOf, rules });
  for (const p of plan) if (p.action === 'missed' && !(state.missed || []).some(m => m.date === p.date)) { (state.missed = state.missed || []).push({ date: p.date, why: p.why, recorded: last }); console.log(`cohort ${p.date}: MISSED — ${p.why}. It is not filled in later.`); }
  const waiting = plan.filter(p => p.action === 'wait'); for (const p of waiting) console.log(`cohort ${p.date}: waiting — ${p.why}`);

  if (!noFetch) {
    const grid = gridOf(dates, [...cohorts.map(c => c.date), ...plan.filter(p => p.action === 'open').map(p => p.date)]);
    const opening = plan.filter(p => p.action === 'open').map(p => { const sel = selectCohort({ universe, facts, screen, bars, date: p.date }); return { date: p.date, sel, cohort: { date: p.date, rows: sel.rows.map(slimRow) } }; });
    const openOld = cohorts.filter(c => !(state.cohorts[c.date] && state.cohorts[c.date].final));
    const symbols = [...new Set([...openOld, ...opening.map(o => o.cohort)].flatMap(symbolsOf))];
    if (symbols.length) {
      console.log(`asking the price source for ${symbols.length} symbols (${openOld.length} open cohort${openOld.length === 1 ? '' : 's'}, ${opening.length} to open)`);
      const fetched = await fetchAll(symbols, { chartFn, log: console.log }); const st = fetchStats(fetched);
      console.log(`  ${st.ok} answered, ${st.gone} unknown to the source, ${st.failed} failed`);
      if (st.failed > MAX_FETCH_ERRORS * st.asked) throw new Error(`${st.failed} of ${st.asked} requests failed — more than ${MAX_FETCH_ERRORS * 100}%. Nothing is written; the next run tries again.`);
      for (const c of openOld) { const g = grid.filter(d => d >= c.date && (!exitOf(dates, c.date) || d <= exitOf(dates, c.date))); const M = markCohort({ cohort: c, prev: state.cohorts[c.date], grid: g, dates, fetched, tickerNow, ownerOf });
        state.cohorts[c.date] = { grid: M.grid, h: M.h, final: !!exitOf(dates, c.date), marked: last }; console.log(`cohort ${c.date}: ${M.counts.live} live, ${M.counts.stopped} ended, ${M.counts.carried} carried (no answer this week)${state.cohorts[c.date].final ? ' — at its exit, final' : ''}; followed by ${listOf}`); for (const n of M.notes) console.log('    ' + n); }
      for (const o of opening) { const g = grid.filter(d => d >= o.date); const M = markCohort({ cohort: o.cohort, prev: null, grid: g, dates, fetched, tickerNow, ownerOf });
        const rows = o.cohort.rows.filter(r => M.h[r.cik]); const leftOut = o.cohort.rows.length - rows.length; const top = rows.filter(r => r.decile === 1).length;
        const file = { date: o.date, opened: last, screenVersion: screen.version, edgarStore: factsAsOf, costPerSide: COST, holdDays: HOLD_DAYS,
          note: 'Written once by scripts/compounder-paper.mjs under compounder/PAPER.md and never rewritten. EDGAR filings on or before the date; the close of the date. Deciles are those of the whole band as ranked, before any company was left out for want of a return series.',
          counts: Object.assign({}, o.sel.counts, { leftOutNoReturnSeries: leftOut, held: rows.length, heldTop: top }), leftOut: M.leftOut, rows };
        const fp = path.join(pdir, `cohort-${o.date}.json`); await fs.writeFile(fp, JSON.stringify(file), { flag: 'wx' });   // wx: never over a file that exists
        cohorts.push(file); state.cohorts[o.date] = { grid: M.grid, h: M.h, final: false, marked: last };
        console.log(`cohort ${o.date}: OPENED — band ${rows.length} (top decile ${top}); ${leftOut} left out, no return series at the source`); for (const l of leftOutLines(M.leftOut)) console.log(l); }
      state.asOf = last; await fs.writeFile(path.join(pdir, 'marks.json'), JSON.stringify(state));
    } else console.log('no open cohort and none to open: nothing to ask the price source for');
  }

  const R = buildRecord({ cohorts, marks: state.cohorts, dates, indexClose, departures }); const reading = readingOf(R);
  const today = selectCohort({ universe, facts, screen, bars, date: last }); const nextDue = plan.filter(p => p.action === 'wait' || p.action === 'open').map(p => p.date)[0] || null;
  const slimTests = t => (t ? { pass: t.pass, c1: t.c1, c2: t.c2, c3: t.c3 } : null);
  const record = { asOf: last, written: new Date().toISOString().slice(0, 10), screenVersion: screen.version, edgarStore: factsAsOf, rules: { start: rules.start || START, stopped: rules.stopped || null, costPerSide: COST, holdDays: HOLD_DAYS, openWithinDays: OPEN_WITHIN },
    status: rules.stopped ? 'stopped' : cohorts.length ? 'running' : 'waiting for the first cohort', waiting: waiting.map(p => ({ date: p.date, why: p.why })), nextCohort: nextDue, missed: state.missed || [], reading,
    cohorts: R.cohorts, markDates: R.markDates || [], index: R.index || [], months: R.months || 0,
    rows: Object.fromEntries(Object.entries(R.rows).map(([k, v]) => [k, { curves: v.curves, stats: v.stats, tests: slimTests(v.tests) }])),
    today: { date: last, note: 'What the frozen screen ranks first on the last close in the store. Not a cohort: the record buys only on the first trading day of a quarter.', counts: today.counts, top: today.rows.filter(r => r.decile === 1) } };
  await fs.writeFile(path.join(pdir, 'record.json'), JSON.stringify(record));
  console.log(`record: ${cohorts.length} cohort${cohorts.length === 1 ? '' : 's'}, ${record.months} month${record.months === 1 ? '' : 's'} of marks; reading: ${reading.ready ? 'may be read' : 'not yet'} — ${reading.why}`);
  console.log(`today (${last}): band ${today.counts.ranked}, top decile ${today.counts.top}\nwrote compounder/data/us/paper/record.json`);
  return record;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message || e); process.exit(1); });
