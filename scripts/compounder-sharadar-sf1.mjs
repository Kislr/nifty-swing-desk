#!/usr/bin/env node
/* Compounder — the fundamentals store for the earlier-years run, built from Sharadar's bulk file (README, D2; a home run).
 *
 *   node scripts/compounder-sharadar-sf1.mjs --check     # reads the header, the tickers table and the row counts; writes nothing
 *   node scripts/compounder-sharadar-sf1.mjs             # the load: the annual as-reported rows → the git-ignored store, and a report of counts
 *   options: --dir <folder holding the downloads>   --sf1 f --tickers f --actions f   --out <store folder>   --data <EDGAR store: facts/>
 *            --reports reports   --stamp YYYY-MM-DD   --made-up
 *
 * What it reads, as downloaded (.zip) or unzipped (.csv), from compounder/data/us/sharadar/ unless --dir says otherwise: the fundamentals
 * table (every dimension; read as a stream, never into memory), the tickers table, and the actions table for its splits. And the
 * repository's own EDGAR store (facts/NN.json), for one check. No key and no network anywhere in this script.
 *
 * What it keeps (reports/compounder-hypothesis-3-earlier-years-2026-12-27.md, addendum 8 — the field table):
 *   - the rows of the annual as-reported dimension (ARY): restatements left out, each indexed to the day its filing reached the SEC;
 *   - where a fiscal year has more than one such row, the one first filed;
 *   - of a company the tickers table lists for this table as common stock — the plain or the primary class, domestic or
 *     foreign-domiciled — with an SIC code outside 6000–6799.
 * Every column the field table names is looked for by name, and a missing one stops the load. The values are written as the file gives
 * them: what the screen is handed — a cost of 0 read as not given, total debt only, the share count brought back to the report's day —
 * is the adapter's work (README, D3), not the store's.
 *
 * What it writes, under compounder/data/us/sharadar/store/sf1/ (git-ignored — sharadar.com/terms: the data may not be published):
 *   fy.json     { fields, companies: { ticker: { permaticker, cik, category, sic, rows: [[end, filed, ...the fields]] } } }
 *   meta.json   what was read, when, and the counts.
 * And one file that IS for the repository: reports/compounder-sf1-load-<date>.md and .json — counts only: no ticker, no name, no SEC
 * number, no figure of any company.
 *
 * What it counts, before any return is computed anywhere:
 *   1. the rows by dimension, the companies kept and left out by reason, the fiscal years with more than one row;
 *   2. the years missing from a company's history (a company that catches up on several late reports in one day shows only the latest);
 *   3. each field: how often it is blank, how often 0 — and the three cases the field table rests on: a cost of revenue of 0, debt whose
 *      two parts are both 0, a share factor other than 1;
 *   4. how long after the fiscal year end a report was filed;
 *   5. cohort by cohort, 2 Jan 2003 → 1 Oct 2013: the companies with an annual report in the previous 456 days, and of them those with
 *      five and with six fiscal years on file — the window's coverage, which is reported and moves no date;
 *   6. the share counts (addendum 8, item 3): on the reports both stores hold, the file's cover-page count and its weighted count are
 *      set against the count the report itself gave (the EDGAR store, as first reported). Where a split is on file after the report,
 *      is the file's figure the report's own, or the report's own times the splits since? Nothing is assumed about which way a
 *      split's value runs: both are tried and the tally says. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eachRow, readTable } from './compounder-sharadar-us.mjs';
import { cikOf } from './compounder-sharadar-coverage.mjs';
import { readSplits } from './compounder-splitcount.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_DIR = path.join(ROOT, 'compounder', 'data', 'us', 'sharadar');

/** The columns the field table names (addendum 8), in the order they are stored after the two dates. */
export const FIELDS = ['revenue', 'cor', 'gp', 'opinc', 'netinc', 'ncfo', 'depamor', 'assets', 'liabilitiesc', 'cashneq', 'debt', 'debtc', 'debtnc', 'shareswadil', 'shareswa', 'sharesbas', 'sharefactor'];
export const DIMENSION = 'ARY';
export const WIN_FROM = '2003-01-02', WIN_TO = '2013-10-01';   // the earlier-years window: first and last cohort
export const ACTIVE_DAYS = 456;    // an annual report in the previous 456 days, as everywhere else
export const GAP_DAYS = 550;       // two fiscal year ends further apart than this have a year missing between them
export const MATCH = 0.05;         // two share counts of one report agree when within this, in logs (5%)
export const NEAR = 0.10;          // and a count is read as "the report's own" or "times the splits" when within this of one of them
const day = d => Date.parse(d + 'T00:00:00Z') / 86400000;
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const num = x => { if (x == null || x === '') return null; const v = Number(x); return Number.isFinite(v) ? v : null; };

/** Where each column is. The date key is `datekey` in the bulk file and `date` in Sharadar's indicator list: either is taken.
 *  → { ticker, dimension, filed, end, fields: [index…] }; throws, naming every column that is not there. */
export function columnsOf(head) {
  const at = n => head.indexOf(n); const missing = [];
  const need = n => { const i = at(n); if (i < 0) missing.push(n); return i; };
  const out = { ticker: need('ticker'), dimension: need('dimension'), end: need('reportperiod'), filed: at('datekey') >= 0 ? at('datekey') : at('date') };
  if (out.filed < 0) missing.push('datekey');
  out.fields = FIELDS.map(need);
  if (missing.length) throw new Error(`the fundamentals file has no column named ${missing.join(', ')} — the field table (earlier-years file, addendum 8) names it. Nothing was loaded. Columns found: ${head.join(', ')}`);
  return out;
}

const isCommonCat = cat => /^(domestic|canadian|adr) common stock/i.test(cat || '');
/** The tickers table → the companies of the fundamentals table that are kept, and a count of those left out, by reason. */
export function selectCompanies(rows) {
  const keep = new Map(); const stat = { rows: rows.length, sf1Rows: 0, kept: 0, keptForeign: 0, keptDelisted: 0, noSic: 0, out: { notCommon: 0, secondaryClass: 0, financial: 0 } };
  for (const r of rows) {
    if (!/^sf1$/i.test((r.table || '').trim())) continue; stat.sf1Rows++;
    const cat = (r.category || '').trim(); const t = (r.ticker || '').trim(); if (!t) continue;
    if (!isCommonCat(cat)) { stat.out.notCommon++; continue; }
    if (/secondary/i.test(cat)) { stat.out.secondaryClass++; continue; }
    const sic = num(r.siccode); if (sic != null && sic >= 6000 && sic <= 6799) { stat.out.financial++; continue; }
    if (sic == null) stat.noSic++;
    const foreign = /^(canadian|adr) /i.test(cat), delisted = /^y/i.test(r.isdelisted || '');
    keep.set(t, { permaticker: num(r.permaticker), cik: cikOf(r.secfilings), category: cat, sic, foreign, delisted });
    stat.kept++; if (foreign) stat.keptForeign++; if (delisted) stat.keptDelisted++;
  }
  return { keep, stat };
}

/** The fundamentals file, one row at a time → the annual as-reported rows of the kept companies, the first filed of each fiscal year.
 *  `keep`: Map ticker → anything (null keeps every ticker). → { byTicker: Map ticker → [[end, filed, ...FIELDS]] sorted by end, stat } */
export async function readAnnual(file, keep = null) {
  const stat = { rows: 0, byDimension: {}, annual: 0, keptRows: 0, notKept: 0, tickersNotKept: 0, unreadable: 0, duplicates: 0, yearsWithDuplicates: 0, laterKept: 0 };
  const by = new Map(); const dupYears = new Set(); const dropped = new Set(); let cols = null;
  const head = await eachRow(file, (f, h) => {
    if (!cols) cols = columnsOf(h);
    stat.rows++; const dim = (f[cols.dimension] || '').trim().toUpperCase(); stat.byDimension[dim] = (stat.byDimension[dim] || 0) + 1;
    if (dim !== DIMENSION) return; stat.annual++;
    const t = (f[cols.ticker] || '').trim(); if (keep && !keep.has(t)) { stat.notKept++; dropped.add(t); return; }
    const end = (f[cols.end] || '').slice(0, 10), filed = (f[cols.filed] || '').slice(0, 10);
    if (!t || !isDate(end) || !isDate(filed)) { stat.unreadable++; return; }
    const row = [end, filed, ...cols.fields.map(i => num(f[i]))];
    let m = by.get(t); if (!m) by.set(t, m = new Map());
    const had = m.get(end);
    if (!had) { m.set(end, row); return; }
    // a second row for one fiscal year: the one first filed stands; of two filed the same day, the one read first
    stat.duplicates++; dupYears.add(t + '|' + end); if (filed < had[1]) { m.set(end, row); stat.laterKept++; }
  });
  if (!head) throw new Error('the fundamentals file is empty');
  if (!cols) columnsOf(head);
  const byTicker = new Map(); for (const [t, m] of by) { const rows = [...m.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1)); byTicker.set(t, rows); stat.keptRows += rows.length; }
  stat.yearsWithDuplicates = dupYears.size; stat.tickersNotKept = dropped.size; stat.companies = byTicker.size;
  return { byTicker, stat, columns: head };
}

/** Years missing from each company's history: two consecutive fiscal year ends more than GAP_DAYS apart. */
export function gaps(byTicker) {
  const out = { companies: 0, gaps: 0, yearsMissing: 0, inWindow: 0, shortYears: 0 };
  for (const rows of byTicker.values()) { let any = false;
    for (let k = 1; k < rows.length; k++) { const d = day(rows[k][0]) - day(rows[k - 1][0]);
      if (d > GAP_DAYS) { any = true; out.gaps++; out.yearsMissing += Math.max(1, Math.round(d / 365.25) - 1); if (rows[k][0] >= '1997-01-01' && rows[k - 1][0] <= '2013-12-31') out.inWindow++; }
      else if (d < 300) out.shortYears++; }
    if (any) out.companies++; }
  return out;
}

/** Each field: blank, 0, and the three cases the field table rests on. */
export function fieldStats(byTicker, companies = null) {
  const F = Object.fromEntries(FIELDS.map(k => [k, { blank: 0, zero: 0 }])); const ix = Object.fromEntries(FIELDS.map((k, i) => [k, i + 2]));
  const out = { rows: 0, fields: F, costZero: 0, costZeroGrossIsRevenue: 0, debtPartsZero: 0, debtPartsDiffer: 0, noCurrentLiabilities: 0, dilutedBlankBasicGiven: 0, bothWeightedBlank: 0, factorNotOne: { rows: 0, companies: 0, foreign: 0 }, filedBeforeEnd: 0 };
  for (const [t, rows] of byTicker) { let fac = false;
    for (const r of rows) { out.rows++; if (r[1] < r[0]) out.filedBeforeEnd++;
      for (const k of FIELDS) { const v = r[ix[k]]; if (v == null) F[k].blank++; else if (v === 0) F[k].zero++; }
      const g = k => r[ix[k]];
      if (g('cor') === 0 && g('revenue') > 0) { out.costZero++; if (g('gp') != null && Math.abs(g('gp') - g('revenue')) <= Math.abs(g('revenue')) * 1e-6) out.costZeroGrossIsRevenue++; }
      if (g('debt') > 0) { const parts = (g('debtc') || 0) + (g('debtnc') || 0); if (parts === 0) out.debtPartsZero++; else if (Math.abs(parts - g('debt')) > Math.abs(g('debt')) * 0.01) out.debtPartsDiffer++; }
      if (g('liabilitiesc') == null) out.noCurrentLiabilities++;
      if (g('shareswadil') == null || g('shareswadil') === 0) { if (g('shareswa') > 0) out.dilutedBlankBasicGiven++; else out.bothWeightedBlank++; }
      if (g('sharefactor') != null && g('sharefactor') !== 1) { out.factorNotOne.rows++; fac = true; } }
    if (fac) { out.factorNotOne.companies++; if (companies && companies.get(t) && companies.get(t).foreign) out.factorNotOne.foreign++; } }
  return out;
}

/** Days from the fiscal year end to the filing. */
export function lagStats(byTicker) {
  const lags = []; for (const rows of byTicker.values()) for (const r of rows) lags.push(day(r[1]) - day(r[0]));
  lags.sort((a, b) => a - b); const q = p => (lags.length ? lags[Math.min(lags.length - 1, Math.floor(p * lags.length))] : null);
  return { n: lags.length, median: q(0.5), p90: q(0.9), over120: lags.filter(x => x > 120).length, over365: lags.filter(x => x > 365).length };
}

/** The quarterly cohort dates of a window, as calendar days: the first of January, April, July and October. */
export function quarterDates(from = WIN_FROM, to = WIN_TO) { const out = []; for (let y = +from.slice(0, 4); y <= +to.slice(0, 4); y++) for (const m of ['01', '04', '07', '10']) { const d = `${y}-${m}-01`; if (d >= from.slice(0, 8) + '01' && d <= to) out.push(d); } return out; }
/** Cohort by cohort: companies with an annual report filed in the previous ACTIVE_DAYS, and of them those with five and six years on file. */
export function coverage(byTicker, dates = quarterDates()) {
  return dates.map(d => { const lo = new Date((day(d) - ACTIVE_DAYS) * 86400000).toISOString().slice(0, 10); let active = 0, five = 0, six = 0;
    for (const rows of byTicker.values()) { let seen = 0, live = false; for (const r of rows) if (r[1] <= d) { seen++; if (r[1] >= lo) live = true; }
      if (live) { active++; if (seen >= 5) five++; if (seen >= 6) six++; } }
    return { date: d, active, five, six }; });
}

/** The share counts, on the reports both stores hold (addendum 8, item 3). `facts`: the EDGAR store, { cik: { fy: { end: { sharesOut:{v}, sharesDil:{v} } } } };
 *  `splits`: Map ticker → [{ date, value }]. For each kind of count and each report: with no split on file after the filing, do the two
 *  agree? With one, is the file's figure the report's own, the report's own times the values since, or divided by them? */
export function shareCheck(byTicker, companies, facts, splits) {
  const blank = () => ({ reports: 0, noSplit: { same: 0, differs: 0 }, split: { own: 0, times: 0, divided: 0, neither: 0, small: 0 } });
  const out = { companies: 0, cover: blank(), weighted: blank() }; const ix = Object.fromEntries(FIELDS.map((k, i) => [k, i + 2]));
  for (const [t, rows] of byTicker) { const c = companies.get(t); const co = c && c.cik != null ? facts[c.cik] : null; if (!co || !co.fy) continue; let any = false;
    const ends = Object.keys(co.fy); const sp = splits.get(t) || [];
    for (const r of rows) { const e = ends.find(x => Math.abs(day(x) - day(r[0])) <= 10); if (!e) continue; const fy = co.fy[e];
      let lf = 0; for (const s of sp) if (s.date > r[1] && s.value > 0) lf += Math.log(s.value);
      for (const [name, mine, theirs] of [['cover', r[ix.sharesbas], fy.sharesOut && fy.sharesOut.v], ['weighted', r[ix.shareswadil] || r[ix.shareswa], fy.sharesDil && fy.sharesDil.v]]) {
        if (!(mine > 0) || !(theirs > 0)) continue; const T = out[name]; T.reports++; any = true; const x = Math.log(mine / theirs);
        if (Math.abs(lf) < 1e-12) { if (Math.abs(x) <= MATCH) T.noSplit.same++; else T.noSplit.differs++; continue; }
        if (Math.abs(lf) < 2 * NEAR) { T.split.small++; continue; }
        const d = [['own', Math.abs(x)], ['times', Math.abs(x - lf)], ['divided', Math.abs(x + lf)]].sort((a, b) => a[1] - b[1])[0];
        if (d[1] <= NEAR) T.split[d[0]]++; else T.split.neither++; } }
    if (any) out.companies++; }
  return out;
}

const nf = x => Number(x).toLocaleString('en-US'); const pc = (a, b, d = 1) => (b ? (a / b * 100).toFixed(d) + '%' : '—');
export function reportLines(R) {
  const L = []; const s = R.file, c = R.companies, g = R.gaps, f = R.fields, lag = R.lag, sc = R.shares;
  L.push(`# The fundamentals store for the earlier-years run — the load, counted${R.madeUp ? ' (MADE-UP FILES)' : ''}`, '', `*Written ${R.stamp} by \`scripts/compounder-sharadar-sf1.mjs\`. README, D2. Counts only: no ticker, no name, no SEC number and no figure of any company is here, and no return was computed. The store itself is beside Sharadar's files on the owner's computer and never in the repository.*`, '');
  L.push(`**In one line:** ${nf(s.keptRows)} annual as-reported rows of ${nf(s.companies)} companies are in the store, fiscal years ${R.span.from} → ${R.span.to}; every column the field table names was found.`, '');
  L.push('## What was read and what was kept', '', '| | |', '|---|---:|', `| rows in the fundamentals file | ${nf(s.rows)} |`, `| — of the annual as-reported dimension | ${nf(s.annual)} |`, `| — of them, of a company that is not kept | ${nf(s.notKept)} (${nf(s.tickersNotKept)} companies) |`, `| — unreadable (no date) | ${nf(s.unreadable)} |`, `| — a second row for a fiscal year already read (the first filed stands) | ${nf(s.duplicates)} rows, ${nf(s.yearsWithDuplicates)} fiscal years |`, `| **rows kept** | **${nf(s.keptRows)}** |`, `| **companies kept** | **${nf(s.companies)}** |`, '');
  L.push(`The tickers table lists ${nf(c.sf1Rows)} companies for this table. Kept: ${nf(c.kept)} — common stock, the plain or the primary class, SIC outside 6000–6799 — of them ${nf(c.keptForeign)} foreign-domiciled and ${nf(c.keptDelisted)} no longer listed; ${nf(c.noSic)} have no SIC code and are kept. Left out: ${nf(c.out.notCommon)} not common stock, ${nf(c.out.secondaryClass)} a secondary class, ${nf(c.out.financial)} financial by SIC code. ${nf(R.keptWithoutRows)} kept companies have no annual as-reported row at all.`, '');
  L.push('## Years missing from a company\'s history', '', `Two consecutive fiscal year ends more than ${GAP_DAYS} days apart: **${nf(g.gaps)} gaps in ${nf(g.companies)} companies**, about ${nf(g.yearsMissing)} fiscal years missing; ${nf(g.inWindow)} of the gaps touch fiscal years 1997–2013. A year that is missing counts against the five the screen needs, so such a company is screened later or not at all — it is never screened on figures it did not have. ${nf(g.shortYears)} fiscal years are shorter than 300 days (a change of year end).`, '');
  L.push('## The fields', '', '| field | blank | 0 |', '|---|---:|---:|'); for (const k of FIELDS) L.push(`| ${k} | ${nf(f.fields[k].blank)} (${pc(f.fields[k].blank, f.rows)}) | ${nf(f.fields[k].zero)} (${pc(f.fields[k].zero, f.rows)}) |`);
  L.push('', `Of ${nf(f.rows)} rows — the cases the field table (earlier-years file, addendum 8) rests on:`, '',
    `- **A cost of revenue of 0 beside a revenue:** ${nf(f.costZero)} rows (${pc(f.costZero, f.rows)}); in ${nf(f.costZeroGrossIsRevenue)} of them gross profit equals revenue. The adapter reads both as not given.`,
    `- **Debt whose two parts are both 0:** ${nf(f.debtPartsZero)} rows (${pc(f.debtPartsZero, f.rows)}); the two parts do not add up to the total in ${nf(f.debtPartsDiffer)} more. The adapter hands over the total only.`,
    `- **No current-liabilities line:** ${nf(f.noCurrentLiabilities)} rows (${pc(f.noCurrentLiabilities, f.rows)}) — ROCE is not computable for those years.`,
    `- **No diluted weighted share count:** ${nf(f.dilutedBlankBasicGiven)} rows where the basic one is given and stands in, ${nf(f.bothWeightedBlank)} where neither is.`,
    `- **A share factor other than 1:** ${nf(f.factorNotOne.rows)} rows of ${nf(f.factorNotOne.companies)} companies, ${nf(f.factorNotOne.foreign)} of them foreign-domiciled.`,
    `- **Filed before the fiscal year ended:** ${nf(f.filedBeforeEnd)} rows — an error in a date if there are any.`, '');
  L.push('## From the fiscal year end to the filing', '', `Median ${lag.median} days; nine in ten within ${lag.p90}; ${nf(lag.over120)} of ${nf(lag.n)} later than 120 days and ${nf(lag.over365)} later than a year. A year is visible to the screen from its filing day and not before.`, '');
  L.push(`## The window's coverage — ${R.coverage.length} cohorts, ${R.coverage[0] ? R.coverage[0].date : '—'} → ${R.coverage.length ? R.coverage[R.coverage.length - 1].date : '—'}`, '', 'Companies with an annual report filed in the previous 456 days, and of them those with five and with six fiscal years on file by the date. Before a price, a band or a floor: these are the companies the screen can read, not the benchmark. The window\'s dates were fixed before the file was seen and are not moved by this table.', '', '| cohort | active | five years on file | six |', '|---|---:|---:|---:|');
  for (const r of R.coverage) L.push(`| ${r.date} | ${nf(r.active)} | ${nf(r.five)} | ${nf(r.six)} |`);
  L.push('', '## The share counts — is the file\'s figure the report\'s own, or adjusted since?', '');
  if (!sc) L.push('Not run: ' + (R.sharesWhy || 'the actions file or the EDGAR store was not given.'), '');
  else { const row = (name, T) => `| ${name} | ${nf(T.reports)} | ${nf(T.noSplit.same)} / ${nf(T.noSplit.differs)} | ${nf(T.split.own)} | ${nf(T.split.times)} | ${nf(T.split.divided)} | ${nf(T.split.neither)} | ${nf(T.split.small)} |`;
    L.push(`Sharadar's documentation says its cover-page share count is "after adjustment for stock splits" and says nothing of the weighted counts (earlier-years file, addendum 8). Measured on the reports both stores hold — ${nf(sc.companies)} companies — against the count the report itself gave, as first reported, in the repository's EDGAR store:`, '',
      '| count | reports | no split since: agree / differ | split since: the report\'s own | × the splits since | ÷ the splits since | neither | split too small to tell |', '|---|---:|---:|---:|---:|---:|---:|---:|', row('cover page', sc.cover), row('weighted (diluted, else basic)', sc.weighted), '',
      `"Agree" is within ${(MATCH * 100).toFixed(0)}%; a figure is read as one of the three when within ${(NEAR * 100).toFixed(0)}% of it. Which way a split's value runs is not assumed: "×" and "÷" are both tried, and the larger of the two is the direction. **How this is read is the adapter's step (README, D3), written before any return: a count that is adjusted is brought back to the report's day by the splits on file; one that is the report's own is used as it stands.**`, ''); }
  L.push('## What this does not say', '', '- Nothing about returns, the band or the benchmark: no price was read.', '- Nothing about whether a figure is right — only whether it is there, and what the file does where a line is absent.', '- The companies behind each number are in the store, on the owner\'s computer only.');
  return L;
}

async function findFile(dir, re) { const names = await fs.readdir(dir).catch(() => []); const hit = names.filter(n => re.test(n) && /\.(zip|csv)$/i.test(n)).sort(); return hit.length ? path.join(dir, hit[hit.length - 1]) : null; }

export async function main(argv = []) {
  const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; }; const flag = k => argv.includes('--' + k);
  const dir = arg('dir', DEFAULT_DIR); const rel = p => path.relative(ROOT, p) || p;
  const sf1 = arg('sf1', await findFile(dir, /sf1|fundamental/i)), tickers = arg('tickers', await findFile(dir, /ticker/i)), actions = arg('actions', await findFile(dir, /action/i));
  const miss = [!sf1 && 'the fundamentals table (a file with SF1 in its name)', !tickers && 'the tickers table'].filter(Boolean);
  if (miss.length) throw new Error(`Put Sharadar's bulk downloads in ${rel(dir)} (the .zip as downloaded), or pass --dir / --sf1 / --tickers / --actions. Missing: ${miss.join(' and ')}. This runs from home, where the files are.`);
  const { keep, stat: cstat } = selectCompanies(await readTable(tickers));
  console.log(`tickers: ${nf(cstat.sf1Rows)} companies listed for the fundamentals table; kept ${nf(cstat.kept)} (${nf(cstat.keptForeign)} foreign-domiciled, ${nf(cstat.keptDelisted)} no longer listed); left out ${nf(cstat.out.notCommon)} not common, ${nf(cstat.out.secondaryClass)} secondary class, ${nf(cstat.out.financial)} financial`);
  if (!cstat.sf1Rows) throw new Error(`the tickers table in ${rel(tickers)} lists no company for the fundamentals table (no row whose table is SF1) — is it the tickers download of the fundamentals plan? Nothing was loaded.`);
  const A = await readAnnual(sf1, keep);
  console.log(`fundamentals: ${nf(A.stat.rows)} rows (${Object.entries(A.stat.byDimension).map(([k, v]) => `${k || '(none)'} ${nf(v)}`).join(', ')}); ${DIMENSION} ${nf(A.stat.annual)}; kept ${nf(A.stat.keptRows)} rows of ${nf(A.stat.companies)} companies; ${nf(A.stat.duplicates)} second rows for a fiscal year, ${nf(A.stat.unreadable)} unreadable`);
  if (!A.stat.annual) throw new Error(`no row of the ${DIMENSION} dimension in ${rel(sf1)} — the annual as-reported rows are what the run reads. Nothing was loaded.`);
  if (flag('check')) { console.log(`columns: every one the field table names is there (${FIELDS.join(', ')}). --check: nothing written.`); return { check: true, companies: cstat, file: A.stat }; }
  const data = arg('data', path.join(ROOT, 'compounder', 'data', 'us')); let shares = null, sharesWhy = null;
  if (!actions) sharesWhy = 'no actions file was found, so no split is known.';
  else { const facts = {}; const fd = path.join(data, 'facts'); for (const f of (await fs.readdir(fd).catch(() => [])).sort()) if (f.endsWith('.json')) Object.assign(facts, JSON.parse(await fs.readFile(path.join(fd, f), 'utf8')));
    if (!Object.keys(facts).length) sharesWhy = `no EDGAR store in ${rel(fd)}.`; else { const S = await readSplits(actions); shares = shareCheck(A.byTicker, keep, facts, S.by); } }
  let from = '9999', to = '0000'; for (const rows of A.byTicker.values()) { if (rows[0][0] < from) from = rows[0][0]; if (rows[rows.length - 1][0] > to) to = rows[rows.length - 1][0]; }
  const stamp = arg('stamp', new Date().toISOString().slice(0, 10)); const madeUp = flag('made-up');
  const R = { stamp, madeUp, dimension: DIMENSION, fieldsRead: FIELDS, span: { from, to }, file: A.stat, companies: cstat, keptWithoutRows: [...keep.keys()].filter(t => !A.byTicker.has(t)).length, gaps: gaps(A.byTicker), fields: fieldStats(A.byTicker, keep), lag: lagStats(A.byTicker), coverage: coverage(A.byTicker), shares, sharesWhy };
  const out = arg('out', path.join(dir, 'store', 'sf1')); await fs.mkdir(out, { recursive: true });
  const companies = {}; for (const [t, rows] of A.byTicker) companies[t] = Object.assign({}, keep.get(t), { rows });
  await fs.writeFile(path.join(out, 'fy.json'), JSON.stringify({ stamp, source: madeUp ? 'made-up files' : 'Sharadar bulk files (fundamentals, tickers)', dimension: DIMENSION, fields: ['end', 'filed', ...FIELDS], companies }));
  await fs.writeFile(path.join(out, 'meta.json'), JSON.stringify({ stamp, madeUp, files: { fundamentals: path.basename(sf1), tickers: path.basename(tickers), actions: actions ? path.basename(actions) : null }, columns: A.columns, counts: { file: A.stat, companies: cstat } }, null, 1));
  const REP = arg('reports', path.join(ROOT, 'reports')); await fs.mkdir(REP, { recursive: true }); const name = `compounder-sf1-load-${stamp}${madeUp ? '-made-up' : ''}`;
  await fs.writeFile(path.join(REP, name + '.md'), reportLines(R).join('\n') + '\n'); await fs.writeFile(path.join(REP, name + '.json'), JSON.stringify(R, null, 1));
  const g = R.gaps; console.log(`years missing: ${nf(g.gaps)} gaps in ${nf(g.companies)} companies; a cost of 0: ${nf(R.fields.costZero)} rows; debt with both parts 0: ${nf(R.fields.debtPartsZero)} rows; share factor not 1: ${nf(R.fields.factorNotOne.companies)} companies`);
  if (shares) for (const [n, T] of [['cover-page count', shares.cover], ['weighted count', shares.weighted]]) console.log(`${n}: ${nf(T.reports)} reports in both stores; no split since — agree ${nf(T.noSplit.same)}, differ ${nf(T.noSplit.differs)}; split since — the report's own ${nf(T.split.own)}, × the splits ${nf(T.split.times)}, ÷ the splits ${nf(T.split.divided)}, neither ${nf(T.split.neither)}, too small ${nf(T.split.small)}`);
  else console.log('share counts: not checked — ' + sharesWhy);
  console.log(`wrote ${rel(path.join(out, 'fy.json'))} and meta.json — the store; it stays out of the repository\nwrote reports/${name}.md and .json — counts only${madeUp ? '; MADE-UP: not for the repository' : '; commit those two'}`);
  return R;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message || e); process.exit(1); });
