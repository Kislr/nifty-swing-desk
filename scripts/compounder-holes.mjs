#!/usr/bin/env node
/* Compounder — the three holes under the third hypothesis's test, counted and sorted by cause before the run (26 Dec 2026, owner).
 *
 *   node scripts/compounder-holes.mjs          # from home, after the load and the cross-check, before the backtest
 *   options: --dir <the three downloads>  --store <the loader's store>  --data <universe.json …>  --out reports  --from 2013-01-01
 *
 * Three things were counted on 26 Dec and not explained: (1) departed filers in the size band that have no price series; (2) store
 * companies with no series in the Sharadar store; (3) companies whose Sharadar and Yahoo prices the cross-check puts apart. This reads
 * Sharadar's tickers and actions tables where they lie, the loader's store, the cross-check's list and the repository's own filer
 * lists, and sorts every one of them by what the files say about it. It decides nothing, changes nothing and is no part of the test:
 * what to do about each cause is the owner's, before the run.
 *
 * What it writes. For the repository: reports/compounder-holes-<date>.md and .json — counts by cause, no ticker, no name, no SEC number.
 * For the owner's eyes: holes-detail.json inside the store folder, which .gitignore excludes — one line a company with its cause and,
 * where there are any, the Sharadar rows that could be its series. No key and no network. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTable, eachRow, normName, isCommon, listingOf } from './compounder-sharadar-us.mjs';
import { cikOf } from './compounder-sharadar-coverage.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isKept = isCommon;   // the loader's own rule, so the two cannot drift apart
const dayDiff = (a, b) => Math.abs(Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000));
export const STRUCTURAL = new Set(['split', 'spinoff', 'spinoffdividend', 'spunofffrom', 'adrratiosplit']);

/** Sharadar's tickers rows → the price-series rows this script reads, with indexes by SEC number, ticker and loose name. */
export function indexSeries(rows) {
  const list = []; for (const r of rows || []) { if (!/^(stocks|sep)$/i.test((r.table || '').trim())) continue;
    list.push({ ticker: (r.ticker || '').trim(), cik: cikOf(r.secfilings), name: r.name || '', category: (r.category || '').trim(), first: (r.firstpricedate || '').slice(0, 10), last: (r.lastpricedate || '').slice(0, 10), delisted: /^y/i.test(r.isdelisted || '') }); }
  const byCik = new Map(), byTicker = new Map(), byName = new Map(); const push = (m, k, v) => { if (k == null || k === '') return; if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const s of list) { push(byCik, s.cik, s); push(byTicker, s.ticker, s); push(byName, normName(s.name, true), s); }
  return { list, byCik, byTicker, byName };
}
const vettedMaps = vetted => { const keep = new Set(((vetted && vetted.keep) || []).map(k => Number(k.cik))); const drop = new Map(((vetted && vetted.drop) || []).map(k => [Number(k.cik), /^subsidiary/i.test(k.why || '') ? 'subsidiary of a listed parent' : /shell/i.test(k.why || '') ? 'merged into a listed shell later' : 'a different company with a similar name']));
  return { keep, drop }; };
const hasSeries = (entry, keep, cik) => (entry || []).some(e => e.how === 'cik' || e.how === 'tie') || ((entry || []).length > 0 && keep.has(Number(cik)));
const slim = s => ({ ticker: s.ticker, name: s.name, category: s.category, first: s.first, last: s.last });
/** What Sharadar's own rows say of a filer that has no series in the test. → { cause, candidates } */
function causeOf({ cik, name, tickers }, S, from) {
  const mine = S.byCik.get(cik) || [];
  if (mine.length) { const kept = mine.filter(s => isKept(s.category));
    if (kept.length) return kept.every(s => !s.first || !s.last) ? { cause: 'in Sharadar by SEC number: no price dates', candidates: kept } : kept.every(s => s.last < from) ? { cause: `in Sharadar by SEC number: its prices end before ${from.slice(0, 4)}`, candidates: kept } : { cause: 'in Sharadar by SEC number in a kept category: not tied (to be looked at)', candidates: kept };
    const cat = mine[0].category || '(no category)'; return { cause: 'in Sharadar by SEC number, in a category the test leaves out: ' + cat, candidates: mine }; }
  const sameTicker = (tickers || []).flatMap(t => S.byTicker.get(t) || []);
  if (sameTicker.length) return { cause: sameTicker.some(s => isKept(s.category)) ? 'same ticker in Sharadar under another SEC number, a kept category' : 'same ticker in Sharadar under another SEC number, another category', candidates: sameTicker };
  const key = normName(name, true); const sameName = key ? (S.byName.get(key) || []) : [];
  if (sameName.length) return { cause: sameName.length === 1 ? 'one Sharadar series of the same name, another SEC number' : 'several Sharadar series of the same name', candidates: sameName };
  return { cause: null, candidates: [] };
}
const tally = () => ({ filers: 0, cohorts: 0 }); const add = (m, k, n) => { if (!m[k]) m[k] = tally(); m[k].filers++; m[k].cohorts += n || 0; };

/** Hole 1: the departed filers in the band (universe.json → departed) and why each one without a series has none. */
export function holeDeparted({ departed, filers, vetted, S, from = '2013-01-01', listing = null }) {
  const { keep, drop } = vettedMaps(vetted); const dr = listingOf(listing).depositary; const out = { total: tally(), priced: tally(), byCause: {}, detail: [] };
  for (const d of departed || []) { const n = d.cohorts || 0; out.total.filers++; out.total.cohorts += n;
    if (hasSeries(filers[d.cik], keep, d.cik)) { out.priced.filers++; out.priced.cohorts += n; continue; }
    let cause, candidates = [];
    if (dr.has(d.cik) && !dr.get(d.cik)) cause = DEPOSITARY;
    else if (drop.has(d.cik)) cause = 'read on the vetted list and left out: ' + drop.get(d.cik);
    else { const c = causeOf({ cik: d.cik, name: d.name, tickers: [] }, S, from); candidates = c.candidates; cause = c.cause || (d.form25 ? 'no trace in Sharadar; left a Form 25 (a listed security was delisted)' : 'no trace in Sharadar; no Form 25'); }
    add(out.byCause, cause, n); out.detail.push({ cik: d.cik, name: d.name, sic: d.sic, cause, cohorts: n, firstCohort: d.firstCohort, lastCohort: d.lastCohort, form25: !!d.form25, lastAnnual: d.lastAnnual, candidates: candidates.slice(0, 6).map(slim) }); }
  return out;
}
const DEPOSITARY = 'left out by rule: a depositary receipt that stands for a number of shares other than one (listing-ties.json)';
/** Hole 2: the store's screenable companies with no series in the Sharadar store, and why. */
export function holeStore({ companies, filers, vetted, S, from = '2013-01-01', listing = null }) {
  const { keep } = vettedMaps(vetted); const dr = listingOf(listing).depositary; const out = { total: 0, priced: 0, byCause: {}, detail: [] };
  for (const c of companies || []) { if (!(c.domestic && !c.financial)) continue; out.total++;
    if (hasSeries(filers[c.cik], keep, c.cik)) { out.priced++; continue; }
    const r = causeOf({ cik: c.cik, name: c.name, tickers: [c.ticker, ...(c.tickers || [])].filter(Boolean) }, S, from); const cause = dr.has(c.cik) && !dr.get(c.cik) ? DEPOSITARY : r.cause || 'no trace in Sharadar';
    add(out.byCause, cause, 0); out.detail.push({ cik: c.cik, ticker: c.ticker, name: c.name, exchange: c.exchange, sic: c.sic, cause, candidates: r.candidates.slice(0, 6).map(slim) }); }
  return out;
}
/** Hole 3: the companies the cross-check puts apart, sorted by what Sharadar's own rows say of the day of the largest difference.
 *  rows = crosscheck.json's rows; actions = Map(ticker → [{ date, action }]). `many` = more than three cohort pairs apart. */
export function holeApart({ rows, actions, S, near = 7 }) {
  const out = { total: 0, pairsApart: 0, many: 0, byCause: {}, detail: [] };
  for (const r of rows || []) { if (r.cls !== 'apart') continue; const ts = r.sharadar || []; const acts = ts.flatMap(t => actions.get(t) || []); const cats = ts.flatMap(t => (S.byTicker.get(t) || []).map(s => s.category));
    const onDay = a => r.maxDate && a.date && dayDiff(a.date, r.maxDate) <= near; const inWindow = a => a.date && (!r.first || a.date >= r.first) && (!r.last || a.date <= r.last);
    let cause;
    if (acts.some(a => STRUCTURAL.has(a.action) && onDay(a))) cause = 'a split or spin-off in Sharadar\'s actions within a week of the largest difference';
    else if (!ts.includes(r.ticker) || ts.length > 1 || /[-.][A-Z]$/.test(r.ticker || '') || cats.some(c => /class/i.test(c))) cause = 'another ticker or share class on the two sides';
    else if (acts.some(a => a.action === 'dividend' && onDay(a))) cause = 'a dividend in Sharadar\'s actions within a week of the largest difference';
    else if (acts.some(a => STRUCTURAL.has(a.action) && inWindow(a))) cause = 'a split or spin-off elsewhere in the common window';
    else cause = 'no action of Sharadar\'s explains it';
    const many = (r.pairsApart || 0) > 3; out.total++; out.pairsApart += r.pairsApart || 0; if (many) out.many++;
    if (!out.byCause[cause]) out.byCause[cause] = { companies: 0, pairsApart: 0, many: 0, noPairApart: 0 }; const B = out.byCause[cause]; B.companies++; B.pairsApart += r.pairsApart || 0; if (many) B.many++; if (!(r.pairsApart > 0)) B.noPairApart++;
    out.detail.push({ cik: r.cik, ticker: r.ticker, sharadar: ts, cause, pairs: r.pairs, pairsApart: r.pairsApart, daysApart: r.apart, maxDate: r.maxDate, maxDiff: r.maxDiff, end: r.end }); }
  out.detail.sort((a, b) => (b.pairsApart || 0) - (a.pairsApart || 0)); return out;
}

const nf = n => Number(n).toLocaleString('en-US'); const pc = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '—'); const sorted = o => Object.entries(o).sort((a, b) => (b[1].cohorts || b[1].companies || b[1].filers || 0) - (a[1].cohorts || a[1].companies || a[1].filers || 0));
export function reportLines({ stamp, H1, H2, H3, madeUp }) {
  const L = [`# Compounder — the three holes under the test, by cause (${stamp})`, ''];
  if (madeUp) L.push('**MADE-UP FILES, NOT A RESULT.** A trial of the script on made-up files; it says nothing about any company.', '');
  L.push('Counted before the backtest, from Sharadar\'s tickers and actions tables, the loader\'s store, the cross-check\'s list and the repository\'s filer lists (`node scripts/compounder-holes.mjs`). Counts only: no ticker, no name, no SEC number. The per-company list is `holes-detail.json` beside the store and stays out of the repository. This sorts; it decides nothing.', '');
  const un1 = { filers: H1.total.filers - H1.priced.filers, cohorts: H1.total.cohorts - H1.priced.cohorts };
  L.push('## 1. Departed filers in the band with no price series', '', `${nf(H1.total.filers)} departed filers were in the band on at least one cohort date (${nf(H1.total.cohorts)} company-cohorts). ${nf(H1.priced.filers)} have a series in the test (${pc(H1.priced.cohorts, H1.total.cohorts)} of the company-cohorts); ${nf(un1.filers)} have none (${nf(un1.cohorts)} company-cohorts, ${pc(un1.cohorts, H1.total.cohorts)}).`, '', '| what the files say of a filer with no series | filers | company-cohorts | share of the departed company-cohorts |', '|---|---|---|---|');
  for (const [k, v] of sorted(H1.byCause)) L.push(`| ${k} | ${nf(v.filers)} | ${nf(v.cohorts)} | ${pc(v.cohorts, H1.total.cohorts)} |`);
  L.push('', 'A company-cohort here is a cohort date on which the filer was in the band by the survivor count; some fall after its stock\'s last price day (`reports/compounder-sharadar-coverage-2026-12-15.md`), so the share is an upper bound on what could have been bought.', '');
  L.push('## 2. Store companies with no series in the Sharadar store', '', `${nf(H2.total)} screenable store companies; ${nf(H2.priced)} have a series; ${nf(H2.total - H2.priced)} have none.`, '', '| what the files say | companies |', '|---|---|');
  for (const [k, v] of sorted(H2.byCause)) L.push(`| ${k} | ${nf(v.filers)} |`);
  L.push('', '## 3. Companies the cross-check puts apart', '', `${nf(H3.total)} companies apart, ${nf(H3.pairsApart)} cohort pairs apart among them; ${nf(H3.many)} with more than three pairs apart.`, '', '| what Sharadar\'s own rows say | companies | of them, no cohort pair apart | more than three pairs apart | cohort pairs apart |', '|---|---|---|---|---|');
  for (const [k, v] of sorted(H3.byCause)) L.push(`| ${k} | ${nf(v.companies)} | ${nf(v.noPairApart)} | ${nf(v.many)} | ${nf(v.pairsApart)} |`);
  L.push('', 'The causes are tried in the order of the table\'s first four rows as written in the script: an action on the day first, then ticker or class, then a dividend on the day, then an action elsewhere. A company is counted once, under the first that fits. "No cohort pair apart" are companies that differ only in where the years of adjustment end.', '');
  return L;
}

export async function main(argv) {
  const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; }; const stop = m => { console.error(m); process.exit(2); };
  const data = arg('data', path.join(ROOT, 'compounder', 'data', 'us')); const dir = arg('dir', path.join(data, 'sharadar')); const store = arg('store', path.join(dir, 'store')); const OUT = arg('out', path.join(ROOT, 'reports')); const from = arg('from', '2013-01-01');
  const names = (await fs.readdir(dir).catch(() => [])).filter(f => /\.(csv|zip)$/i.test(f)).sort(); const find = re => { const hit = names.filter(f => re.test(f)); return hit.length ? path.join(dir, hit[hit.length - 1]) : null; };
  const tickersFile = arg('tickers', find(/ticker/i)), actionsFile = arg('actions', find(/action/i)); if (!tickersFile || !actionsFile) stop(`Sharadar's tickers and actions downloads are not in ${path.relative(ROOT, dir) || dir} — pass --dir, or --tickers and --actions.`);
  const read = async (p, d) => { try { return JSON.parse(await fs.readFile(p, 'utf8')); } catch { return d; } };
  const universe = await read(path.join(data, 'universe.json'), null), filers = await read(path.join(store, 'filers.json'), null), meta = await read(path.join(store, 'meta.json'), {}), cross = await read(path.join(store, 'crosscheck.json'), null), vetted = await read(path.join(data, 'name-matches-vetted.json'), null);
  if (!universe || !filers) stop(`no universe.json in ${data} or no filers.json in ${store} — run the loader first (node scripts/compounder-sharadar-us.mjs).`); if (!cross) stop(`no crosscheck.json in ${store} — run node scripts/compounder-sharadar-crosscheck.mjs first.`);
  const S = indexSeries(await readTable(tickersFile)); console.log(`tickers: ${nf(S.list.length)} price series read`);
  const want = new Set((cross.rows || []).filter(r => r.cls === 'apart').flatMap(r => r.sharadar || [])); const actions = new Map(); let col = null, seen = 0;
  await eachRow(actionsFile, (f, h) => { if (!col) col = { date: h.indexOf('date'), action: h.indexOf('action'), ticker: h.indexOf('ticker') }; seen++; const t = (f[col.ticker] || '').trim(); if (!want.has(t)) return; const action = (f[col.action] || '').trim().toLowerCase(); if (!STRUCTURAL.has(action) && action !== 'dividend') return; if (!actions.has(t)) actions.set(t, []); actions.get(t).push({ date: (f[col.date] || '').slice(0, 10), action }); });
  console.log(`actions: ${nf(seen)} rows read, kept for ${nf(actions.size)} of the ${nf(want.size)} series of the companies apart`);
  const listing = await read(path.join(data, 'listing-ties.json'), null);
  const H1 = holeDeparted({ departed: universe.departed || [], filers, vetted, S, from, listing }), H2 = holeStore({ companies: universe.companies, filers, vetted, S, from, listing }), H3 = holeApart({ rows: cross.rows, actions, S });
  const stamp = new Date().toISOString().slice(0, 10); const madeUp = !/^Sharadar bulk files/.test(meta.source || ''); const pick = H => { const { detail, ...rest } = H; return rest; };
  await fs.mkdir(OUT, { recursive: true }); const name = `compounder-holes-${stamp}${madeUp ? '-made-up' : ''}`;
  await fs.writeFile(path.join(OUT, name + '.md'), reportLines({ stamp, H1, H2, H3, madeUp }).join('\n') + '\n'); await fs.writeFile(path.join(OUT, name + '.json'), JSON.stringify({ stamp, madeUp, from, departed: pick(H1), store: pick(H2), apart: pick(H3) }, null, 1));
  await fs.writeFile(path.join(store, 'holes-detail.json'), JSON.stringify({ stamp, note: 'Per-company causes with Sharadar tickers and names: this file stays beside the store and out of the repository.', departed: H1.detail, store: H2.detail, apart: H3.detail }, null, 1));
  const show = (title, o, key) => { console.log(title); for (const [k, v] of sorted(o)) console.log(`  ${String(nf(v[key])).padStart(6)}  ${k}`); };
  show(`\n1. departed filers in the band: ${nf(H1.total.filers)}; with a series ${nf(H1.priced.filers)}; without ${nf(H1.total.filers - H1.priced.filers)} (${nf(H1.total.cohorts - H1.priced.cohorts)} of ${nf(H1.total.cohorts)} company-cohorts)`, H1.byCause, 'filers');
  show(`\n2. store companies: ${nf(H2.total)}; without a series ${nf(H2.total - H2.priced)}`, H2.byCause, 'filers'); show(`\n3. companies apart: ${nf(H3.total)}; more than three pairs apart ${nf(H3.many)}`, H3.byCause, 'companies');
  console.log(`\nwrote ${path.relative(ROOT, path.join(OUT, name + '.md'))} (and .json) — counts only${madeUp ? '; MADE-UP: not for the repository' : '; commit those'}\nwrote ${path.relative(ROOT, path.join(store, 'holes-detail.json'))} — the per-company list, for reading; it stays out of the repository`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
