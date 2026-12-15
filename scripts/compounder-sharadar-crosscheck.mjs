#!/usr/bin/env node
/* Do Sharadar's prices and the Yahoo store's tell the same story for the companies both have? (15 Dec 2026)
 *
 *   node scripts/compounder-sharadar-crosscheck.mjs                 # the loader's store against compounder/data/us/prices/
 *   node scripts/compounder-sharadar-crosscheck.mjs --sharadar <dir> --yahoo <dir> --universe <file> --out reports
 *
 * Why. The third hypothesis (reports/compounder-hypothesis-3-2026-11-23.md) is tested on the store the Sharadar loader writes
 * (scripts/compounder-sharadar-us.mjs → compounder/data/us/sharadar/store/), because only Sharadar prices the companies that have
 * left. The companies that are still listed are in both stores, so before one replaces the other they are set side by side: if the two
 * sources disagree about companies anyone can check, the departed ones — which nothing else prices — cannot be taken on trust either.
 * This is run from home after the load and before the backtest; nothing is replaced by it.
 *
 * What is compared. Both stores hold adjusted closes (splits and dividends folded in), but each anchors the adjustment where it likes,
 * so levels are not comparable and returns are. For every store company that could be screened (domestic, not a financial) and every
 * trading day both stores price it:
 *   - the day's return in each store; a day the two differ by more than DAY_TOL (half a point) is a "day apart";
 *   - the return from one cohort date to the next (the first common day on or after each quarter's first day — what the backtest
 *     reads); a pair that differs by more than PAIR_TOL (one point) is a "cohort pair apart";
 *   - the whole common window: how far apart the two end values are, as a share of one another.
 * A company is AGREE when no cohort pair is apart and the end values are within 1%; CLOSE when at most one pair in twenty is apart and
 * the end values are within 5%; APART otherwise. Beside those: not in the Sharadar store, not in the Yahoo store, no day in common.
 * A filer with several Sharadar series (a ticker change) is read as one: each day from the first of its series that has a close.
 *
 * What is written. For the repository: reports/compounder-sharadar-crosscheck-<date>.md — counts and distributions only, no ticker, no
 * name, no price (sharadar.com/terms: the data may not be published; statistics may be kept). For the owner's eyes: crosscheck.json
 * inside the Sharadar store folder, which .gitignore excludes — one line a company, the ones APART first, to be read before anything
 * is replaced. No key and no network. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readYear, yearsOnDisk } from './compounder-prices-us.mjs';
import { cohortDates } from './compounder-survivors-us.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DAY_TOL = 0.005, PAIR_TOL = 0.01, END_AGREE = 0.01, END_CLOSE = 0.05, PAIR_CLOSE = 0.05;

/* ---------- the pieces, exported for the tests ---------- */
export const newTally = () => ({ common: 0, onlyS: 0, onlyY: 0, apart: 0, maxDiff: 0, maxDate: null, sumS: 0, sumY: 0, prevS: null, prevY: null, first: null, last: null, marks: [], next: 0 });
/** One day of one company: `s` and `y` are the two stores' closes, or null. `cohorts` = the cohort dates, ascending. */
export function feed(T, date, s, y, cohorts) {
  const hasS = s > 0, hasY = y > 0; if (!hasS && !hasY) return T; if (hasS && !hasY) { T.onlyS++; return T; } if (hasY && !hasS) { T.onlyY++; return T; }
  T.common++; if (!T.first) T.first = date; T.last = date;
  if (T.prevS != null) { const rs = Math.log(s / T.prevS), ry = Math.log(y / T.prevY); const d = Math.abs(Math.expm1(rs) - Math.expm1(ry)); if (d > DAY_TOL) T.apart++; if (d > T.maxDiff) { T.maxDiff = d; T.maxDate = date; } T.sumS += rs; T.sumY += ry; }
  T.prevS = s; T.prevY = y;
  if (cohorts) { let hit = false; while (T.next < cohorts.length && cohorts[T.next] <= date) { T.next++; hit = true; } if (hit) T.marks.push({ date, s, y }); }   // the first common day on or after a cohort date; two cohort dates passed without a common day share one mark
  return T;
}
/** What a tally says: counts, the cohort pairs, the end values, the class. */
export function verdict(T) {
  let pairs = 0, pairsApart = 0, maxPair = 0; for (let k = 1; k < T.marks.length; k++) { const a = T.marks[k - 1], b = T.marks[k]; const d = Math.abs(b.s / a.s - b.y / a.y); pairs++; if (d > PAIR_TOL) pairsApart++; if (d > maxPair) maxPair = d; }
  const end = Math.expm1(Math.abs(T.sumS - T.sumY));   // how far one end value is above the other, as a share
  const cls = !T.common ? 'no day in common' : (pairsApart === 0 && end <= END_AGREE) ? 'agree' : (pairsApart <= Math.max(1, pairs * PAIR_CLOSE) && end <= END_CLOSE) ? 'close' : 'apart';
  return { cls, common: T.common, onlyS: T.onlyS, onlyY: T.onlyY, apart: T.apart, apartShare: T.common > 1 ? T.apart / (T.common - 1) : 0, maxDiff: T.maxDiff, maxDate: T.maxDate, first: T.first, last: T.last, pairs, pairsApart, maxPair, end };
}
/** The Sharadar tickers of a filer, in the order they are read each day: tied by CIK before tied by name, then the oldest first. */
export function seriesOf(entry) { return (entry || []).slice().sort((a, b) => ((a.how === 'cik' ? 0 : 1) - (b.how === 'cik' ? 0 : 1)) || String(a.first || '').localeCompare(String(b.first || ''))).map(e => e.ticker); }
/** Feeds one year of both stores into the tallies. yf, sf = the year files ({ dates, symbols }) or null. companies = [{ cik, ticker }]. */
export function feedYear(tallies, companies, filers, yf, sf, cohorts, byYear) {
  const dates = [...new Set([...(yf ? yf.dates : []), ...(sf ? sf.dates : [])])].sort(); const yPos = new Map((yf ? yf.dates : []).map((d, i) => [d, i])), sPos = new Map((sf ? sf.dates : []).map((d, i) => [d, i]));
  for (const c of companies) { const T = tallies.get(c.cik); const Y = yf && yf.symbols[c.ticker] ? yf.symbols[c.ticker].c : null; const S = sf ? seriesOf(filers[c.cik]).map(t => sf.symbols[t] && sf.symbols[t].c).filter(Boolean) : [];
    if (Y) T.inY = true; if (S.length) T.inS = true; if (!Y && !S.length) continue;
    for (const d of dates) { const iy = yPos.get(d), is = sPos.get(d); const y = Y && iy != null ? Y[iy] : null; let s = null; if (is != null) for (const a of S) if (a[is] > 0) { s = a[is]; break; }
      const before = T.common, wasApart = T.apart; feed(T, d, s, y, cohorts);
      if (byYear && T.common > before) { const B = byYear[d.slice(0, 4)] || (byYear[d.slice(0, 4)] = { days: 0, apart: 0 }); B.days++; if (T.apart > wasApart) B.apart++; } } }
  return tallies;
}
const q = (a, p) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };
/** Everything the report says, from the tallies. */
export function summarize(tallies, companies, filers) {
  const rows = []; const C = { n: companies.length, agree: 0, close: 0, apart: 0, 'no day in common': 0, 'not in the Sharadar store': 0, 'not in the Yahoo store': 0, 'in neither': 0 }; let yahooLacksSharadarHas = 0, several = 0;
  for (const c of companies) { const T = tallies.get(c.cik); const inS = !!T.inS, inY = !!T.inY; if (seriesOf(filers[c.cik]).length > 1) several++;
    let v; if (!inS && !inY) v = { cls: 'in neither' }; else if (!inS) v = { cls: 'not in the Sharadar store' }; else if (!inY) { v = { cls: 'not in the Yahoo store' }; yahooLacksSharadarHas++; } else v = verdict(T);
    C[v.cls]++; rows.push(Object.assign({ cik: c.cik, ticker: c.ticker, sharadar: seriesOf(filers[c.cik]) }, v)); }
  const both = rows.filter(r => r.common > 0); const dist = f => { const a = both.map(f); return { median: q(a, 0.5), p90: q(a, 0.9), p99: q(a, 0.99), max: a.length ? Math.max(...a) : null }; };
  const sum = f => both.reduce((p, r) => p + f(r), 0);
  return { counts: C, compared: both.length, several, yahooLacksSharadarHas, days: sum(r => r.common), daysApart: sum(r => r.apart), onlyS: sum(r => r.onlyS), onlyY: sum(r => r.onlyY), pairs: sum(r => r.pairs), pairsApart: sum(r => r.pairsApart),
    dist: { apartShare: dist(r => r.apartShare), end: dist(r => r.end), maxDiff: dist(r => r.maxDiff), maxPair: dist(r => r.maxPair) }, rows };
}
const nf = x => Number(x).toLocaleString('en-US'); const pc = (a, b, d = 1) => (b ? (a / b * 100).toFixed(d) + '%' : '—'); const pt = (x, d = 2) => (x == null ? '—' : (x * 100).toFixed(d) + '%');
export function reportLines(R, byYear, meta) {
  const C = R.counts, D = R.dist; const L = [];
  L.push(`# Sharadar's prices beside the Yahoo store's, for the companies both have — ${meta.stamp}`, '',
    `The store written by \`scripts/compounder-sharadar-us.mjs\` (${meta.sharadar}; years ${meta.sYears}) against the Yahoo price store (${meta.yahoo}; years ${meta.yYears}), for the ${nf(C.n)} store companies that can be screened. Returns are compared, not levels: each source anchors its adjusted closes where it likes. Counts and distributions only — no ticker, no name, no price; the per-company list is \`crosscheck.json\` in the Sharadar store folder, which is not in the repository.${meta.madeUp ? ' **Made-up files: this is a trial of the script, not a finding.**' : ''}`, '',
    '## The companies', '', '| | companies | share |', '|---|---|---|',
    `| screenable store companies | ${nf(C.n)} | |`,
    `| priced by both on at least one common day | ${nf(R.compared)} | ${pc(R.compared, C.n)} |`,
    `| **agree** — no cohort-to-cohort return more than ${pt(PAIR_TOL, 0)} apart, end values within ${pt(END_AGREE, 0)} | **${nf(C.agree)}** | **${pc(C.agree, R.compared)}** of those compared |`,
    `| **close** — at most one cohort pair in twenty apart, end values within ${pt(END_CLOSE, 0)} | ${nf(C.close)} | ${pc(C.close, R.compared)} |`,
    `| **apart** — to be read one by one before anything is replaced | **${nf(C.apart)}** | **${pc(C.apart, R.compared)}** |`,
    `| in the Yahoo store, not in the Sharadar store | ${nf(C['not in the Sharadar store'])} | ${pc(C['not in the Sharadar store'], C.n)} |`,
    `| in the Sharadar store, not in the Yahoo store | ${nf(C['not in the Yahoo store'])} | ${pc(C['not in the Yahoo store'], C.n)} |`,
    `| in both stores but on no common day | ${nf(C['no day in common'])} | ${pc(C['no day in common'], C.n)} |`,
    `| in neither | ${nf(C['in neither'])} | ${pc(C['in neither'], C.n)} |`, '',
    `${nf(R.several)} of the companies have more than one Sharadar series (a ticker change) and are read as one.`, '',
    '## Days and cohort pairs', '',
    `- **${nf(R.days)} company-days** priced by both; on **${nf(R.daysApart)}** (${pc(R.daysApart, R.days, 3)}) the day's return differs by more than ${pt(DAY_TOL, 1)}.`,
    `- **${nf(R.pairs)} cohort-to-cohort returns**; **${nf(R.pairsApart)}** (${pc(R.pairsApart, R.pairs, 2)}) differ by more than ${pt(PAIR_TOL, 0)} — these are the figures the backtest reads.`,
    `- Days only the Sharadar store prices: ${nf(R.onlyS)}; days only the Yahoo store prices: ${nf(R.onlyY)} (a company-day counts when the company is in both stores).`, '',
    '| per company | median | 90th percentile | 99th | largest |', '|---|---|---|---|---|',
    `| share of its days apart | ${pt(D.apartShare.median, 3)} | ${pt(D.apartShare.p90, 3)} | ${pt(D.apartShare.p99, 3)} | ${pt(D.apartShare.max, 3)} |`,
    `| largest one-day difference | ${pt(D.maxDiff.median)} | ${pt(D.maxDiff.p90)} | ${pt(D.maxDiff.p99)} | ${pt(D.maxDiff.max)} |`,
    `| largest cohort-pair difference | ${pt(D.maxPair.median)} | ${pt(D.maxPair.p90)} | ${pt(D.maxPair.p99)} | ${pt(D.maxPair.max)} |`,
    `| end values apart, over the whole common window | ${pt(D.end.median)} | ${pt(D.end.p90)} | ${pt(D.end.p99)} | ${pt(D.end.max)} |`, '',
    '## By year', '', '| year | company-days priced by both | days apart | share |', '|---|---|---|---|',
    ...Object.keys(byYear).sort().map(y => `| ${y} | ${nf(byYear[y].days)} | ${nf(byYear[y].apart)} | ${pc(byYear[y].apart, byYear[y].days, 3)} |`), '',
    '## How to read this', '',
    '- A day apart that is undone the next day is one source\'s bad print; it does not move a cohort return unless it falls on a cohort date. A day apart that is never undone is a split or a dividend one source has and the other does not: it shows in the end values and in every cohort pair across it.',
    '- **Agree** and **close** together are the share of the survivors for which either source gives the backtest the same answer. The **apart** ones are few enough to read: `crosscheck.json` lists them first, each with its largest one-day difference and the day it fell on.',
    '- This says nothing of the departed companies directly — only Sharadar prices them. It says how far Sharadar can be trusted where it can be checked.',
    `- The ${nf(C['not in the Yahoo store'])} in the Sharadar store and not in the Yahoo one are companies the screen has had no price for until now.`, '');
  return L;
}

/* ---------- main ---------- */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const argv = process.argv.slice(2); const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; }; const flag = k => argv.includes('--' + k);
  const SH = arg('sharadar', path.join(ROOT, 'compounder', 'data', 'us', 'sharadar', 'store')), YH = arg('yahoo', path.join(ROOT, 'compounder', 'data', 'us', 'prices')); const UF = arg('universe', path.join(ROOT, 'compounder', 'data', 'us', 'universe.json'));
  const filers = JSON.parse(await fs.readFile(path.join(SH, 'filers.json'), 'utf8').catch(() => 'null'));
  if (!filers) { console.error(`${path.join(SH, 'filers.json')} not found — the Sharadar store is written by node scripts/compounder-sharadar-us.mjs, from home, after the three bulk files are downloaded.`); process.exit(2); }
  const universe = JSON.parse(await fs.readFile(UF, 'utf8')); const companies = universe.companies.filter(c => c.domestic && !c.financial && c.ticker).map(c => ({ cik: c.cik, ticker: c.ticker }));
  const sYears = await yearsOnDisk(path.join(SH, 'prices')), yYears = await yearsOnDisk(YH); const years = sYears.filter(y => yYears.includes(y)); if (!years.length) { console.error(`no year is in both stores (Sharadar: ${sYears.join(' ') || 'none'}; Yahoo: ${yYears.join(' ') || 'none'})`); process.exit(2); }
  const cohorts = cohortDates(); const tallies = new Map(companies.map(c => [c.cik, newTally()])); const byYear = {};
  for (const y of years) { const yf = await readYear(y, YH).catch(() => null), sf = await readYear(y, path.join(SH, 'prices')).catch(() => null); feedYear(tallies, companies, filers, yf, sf, cohorts, byYear); console.log(`  ${y}: ${nf((byYear[y] || { days: 0 }).days)} company-days priced by both`); }
  const R = summarize(tallies, companies, filers); const stamp = new Date().toISOString().slice(0, 10); const rel = p => path.relative(ROOT, p) || p;
  const L = reportLines(R, byYear, { stamp, sharadar: rel(SH), yahoo: rel(YH), sYears: `${sYears[0]}–${sYears[sYears.length - 1]}`, yYears: `${yYears[0]}–${yYears[yYears.length - 1]}`, madeUp: flag('made-up') });
  const OUT = arg('out', path.join(ROOT, 'reports')); await fs.mkdir(OUT, { recursive: true }); const rp = path.join(OUT, `compounder-sharadar-crosscheck-${stamp}.md`); await fs.writeFile(rp, L.join('\n'));
  const order = { apart: 0, close: 1, 'no day in common': 2, 'not in the Sharadar store': 3, 'not in the Yahoo store': 4, 'in neither': 5, agree: 6 }; const dp = arg('detail', path.join(SH, 'crosscheck.json'));
  await fs.writeFile(dp, JSON.stringify({ asOf: stamp, tolerances: { DAY_TOL, PAIR_TOL, END_AGREE, END_CLOSE, PAIR_CLOSE }, rows: R.rows.slice().sort((a, b) => (order[a.cls] - order[b.cls]) || ((b.end || 0) - (a.end || 0))) }, null, 1));
  const C = R.counts; console.log(`\n${nf(R.compared)} of ${nf(C.n)} screenable store companies priced by both: ${nf(C.agree)} agree (${pc(C.agree, R.compared)}), ${nf(C.close)} close, ${nf(C.apart)} apart; ${nf(C['not in the Sharadar store'])} not in the Sharadar store, ${nf(C['not in the Yahoo store'])} only in it`);
  console.log(`${nf(R.daysApart)} of ${nf(R.days)} company-days apart (${pc(R.daysApart, R.days, 3)}); ${nf(R.pairsApart)} of ${nf(R.pairs)} cohort pairs apart (${pc(R.pairsApart, R.pairs, 2)})`);
  console.log(`\nwrote ${rel(rp)} — counts only; commit that\nwrote ${rel(dp)} — the per-company list, for reading; it stays out of the repository`);
}
