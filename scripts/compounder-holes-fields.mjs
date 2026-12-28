#!/usr/bin/env node
/* Compounder — the departed filers with no price series, sorted by a field of a file (README, known limit C2; 28 Dec 2026)
 *
 *   node scripts/compounder-holes-fields.mjs              # from home, after compounder-holes.mjs has written holes-detail.json
 *   options: --no-fetch (the repository's own filing dates only)   --store <the loader's store>   --data <compounder/data/us>   --out reports
 *
 * The question. 97 departed filers were in the size band on a cohort date and have no price series in the test (652 company-cohorts,
 * 2.7% of the departed ones — reports/compounder-holes-2026-12-26.md). On 26 Dec they were read by name: over-the-counter and
 * never-listed filers for the most part. A name is not a field. This sorts each of them by what EDGAR's own files say:
 *   - the exchange field of the filer's EDGAR record (data.sec.gov/submissions) — a national exchange, over the counter, or empty;
 *   - a Form 25 / 25-NSE: a class of securities was removed from a national exchange — and whether it is dated before the filer's
 *     first cohort in the band (it had already left, which the test leaves out by rule) or after (it was listed while in the band);
 *   - the section its registration was made or ended under: 12(b) is a class on a national exchange (8-A12B, 10-12B, 15-12B),
 *     12(g) is a class that is not (8-A12G, 10-12G, 15-12G), 15(d) is no registered class at all (15-15D).
 * A filer is put in the first class that fits, in the order of CLASSES below. It decides nothing and changes nothing in the test.
 *
 * What it reads. holes-detail.json beside the store (written by compounder-holes.mjs; it stays out of the repository), the
 * repository's survivors.json (Form 25 and Form 15 dates from EDGAR's quarterly index since 2013 Q4), and — unless --no-fetch — one
 * small request a filer to data.sec.gov, which is public and needs no key. SEC's fair-access policy asks for a User-Agent that says
 * who is asking: set EDGAR_USER_AGENT, e.g. "nifty-swing-desk you@example.com", if the default is refused.
 *
 * What it writes. For the repository: reports/compounder-holes-fields-<date>.md and .json — counts by class, no ticker, no name, no
 * SEC number. For the owner's eyes: holes-fields-detail.json inside the store folder, which .gitignore excludes.
 * If a request fails it writes nothing: run it again. Node 20+.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = process.env.EDGAR_USER_AGENT || 'nifty-swing-desk research (https://github.com/Kislr/nifty-swing-desk)';
const RPS = Number(process.env.EDGAR_RPS || 5);

export const CLASSES = [
  'EDGAR\'s exchange field names a national exchange today',
  'a Form 25 after its first cohort in the band: a class of its securities was on an exchange while it was in the band',
  'a Form 25 before its first cohort in the band only: it had left its exchange',
  'registered under section 12(b), no Form 25 on file: a class on a national exchange at some time',
  'over the counter by EDGAR\'s exchange field',
  'registered under section 12(g) only: a class of shares, not on a national exchange',
  'reported under section 15(d) only: no registered class of shares',
  'a Form 15 on file, no Form 25 — the section was not read (run without --no-fetch)',
  'no field says',
  'EDGAR has no record of this filer',
];
const FORM25 = /^25(-NSE)?(\/A)?$/, S12B = /^(8-A12B|10-12B|15-12B)(\/A)?$/, S12G = /^(8-A12G|10-12G|15-12G|10-SB|10SB12G)(\/A)?$/, S15D = /^15-15D(\/A)?$/;
const NATIONAL = /NYSE|NASDAQ|CBOE|BATS|IEX|AMEX|ARCA/i, OTC = /OTC|PINK/i;

/** The forms of one EDGAR record (and of its older pages) → [{ form, date }]. */
export function formsOf(doc, pages = []) {
  const out = []; const take = r => { if (!r || !r.form) return; for (let i = 0; i < r.form.length; i++) out.push({ form: String(r.form[i]).toUpperCase().trim(), date: (r.filingDate && r.filingDate[i]) || null }); };
  take(doc && doc.filings && doc.filings.recent); for (const p of pages) take(p); return out;
}

/** One filer → { cls, evidence }. `d`: its line in holes-detail.json; `known`: its filing dates in survivors.json ({ delist, dereg });
 *  `rec`: its EDGAR record ({ doc, pages }), null when EDGAR has none, undefined when it was not asked. */
export function classify(d, known, rec) {
  const forms = rec ? formsOf(rec.doc, rec.pages) : []; const dates = re => forms.filter(f => re.test(f.form) && f.date).map(f => f.date);
  const f25 = [...new Set([...((known && known.delist) || []), ...dates(FORM25)])].sort(); const f15 = [...new Set([...((known && known.dereg) || [])])].sort();
  const ex = rec && rec.doc ? (rec.doc.exchanges || []).filter(Boolean) : []; const first = d.firstCohort || null;
  const ev = { exchanges: ex, form25: f25, form15: f15, s12b: dates(S12B).sort(), s12g: dates(S12G).sort(), s15d: dates(S15D).sort(), filings: forms.length };
  const cls = rec === null ? 9
    : ex.some(x => NATIONAL.test(x)) ? 0
    : f25.some(x => !first || x > first) ? 1
    : f25.length ? 2
    : ev.s12b.length ? 3
    : ex.some(x => OTC.test(x)) ? 4
    : ev.s12g.length ? 5
    : ev.s15d.length ? 6
    : rec === undefined && f15.length ? 7
    : 8;
  return { cls: CLASSES[cls], evidence: ev };
}

/** Every filer → the counts by class, in the order of CLASSES. */
export function tally(rows) {
  const by = {}; for (const c of CLASSES) by[c] = { filers: 0, cohorts: 0 }; const total = { filers: 0, cohorts: 0 };
  for (const r of rows) { by[r.cls].filers++; by[r.cls].cohorts += r.cohorts || 0; total.filers++; total.cohorts += r.cohorts || 0; }
  return { total, by };
}

const nf = n => Number(n).toLocaleString('en-US');
export function reportLines(R) {
  const T = R.tally, L = []; const pc = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '—'; const g = (...i) => i.reduce((p, k) => ({ filers: p.filers + T.by[CLASSES[k]].filers, cohorts: p.cohorts + T.by[CLASSES[k]].cohorts }), { filers: 0, cohorts: 0 });
  const listed = g(0, 1), left = g(2), once = g(3), off = g(4, 5, 6), unread = g(7, 8, 9);
  L.push(`# Compounder — the departed filers with no price series, by a field of a file (${R.stamp})`, '',
    `**In one line:** of the ${nf(T.total.filers)} departed filers in the band with no price series (${nf(T.total.cohorts)} company-cohorts), ${nf(listed.filers)} show a field that puts a class of theirs on a national exchange while they were in the band (${nf(listed.cohorts)} company-cohorts), ${nf(left.filers)} had left their exchange before, ${nf(once.filers)} were registered for an exchange at some time with no Form 25 on file, ${nf(off.filers)} are over the counter or never registered for an exchange by their own filings, and ${nf(unread.filers)} no field places.`, '',
    `Sorted by \`node scripts/compounder-holes-fields.mjs\` (README, known limit C2)${R.fetched ? ' from each filer\'s EDGAR record and the repository\'s filing dates' : ' from the repository\'s filing dates only (`--no-fetch`): the section of a registration was not read'}. Counts only: no ticker, no name, no SEC number. The per-company list is \`holes-fields-detail.json\` beside the store and stays out of the repository. A filer is put in the first class that fits, in the order of the table. This sorts; it decides nothing.`, '',
    '| what the files say | filers | company-cohorts | share of these company-cohorts |', '|---|---:|---:|---:|');
  for (const c of CLASSES) if (T.by[c].filers) L.push(`| ${c} | ${nf(T.by[c].filers)} | ${nf(T.by[c].cohorts)} | ${pc(T.by[c].cohorts, T.total.cohorts)} |`);
  L.push('', '## How to read it', '',
    '- **A Form 25 is filed for any listed class** — a bond, a warrant or a preferred share as well as common stock. A filer in the first two rows had something on an exchange; whether it was its common stock the form does not say.',
    '- **Section 12(b)** registers a class on a national exchange; **12(g)** registers a class that is not on one; **15(d)** is a duty to report that follows a registered offering, with no registered class. A filer whose only trace is 12(g) or 15(d) was not exchange-listed by its own filings.',
    '- **The exchange field** is today\'s, and is empty for most filers that have stopped filing.',
    '- **A company-cohort** is a cohort date on which the filer was in the band by its reported float; some fall after its share stopped trading, so the counts are upper bounds on what could have been bought.',
    '- The size of the whole — every departed filer in the band, with a series or without — is in `reports/compounder-holes-2026-12-26.md`.', '');
  return L;
}

let lastTick = 0;
async function sec(url) {
  for (let t = 0; t < 5; t++) {
    const wait = lastTick + 1000 / RPS - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait)); lastTick = Date.now();
    let res; try { res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip, deflate' } }); } catch (e) { await new Promise(r => setTimeout(r, 2000 * (t + 1))); continue; }
    if (res.status === 404) return null; if (res.ok) return res.json();
    if (res.status === 403 && t >= 1) throw new Error(`EDGAR refused the request (403). Set EDGAR_USER_AGENT to a name and an e-mail address, e.g. "nifty-swing-desk you@example.com", and run it again.`);
    if (res.status === 403 || res.status === 429 || res.status >= 500) { await new Promise(r => setTimeout(r, 3000 * (t + 1))); continue; }
    throw new Error(`${res.status} ${url}`);
  }
  throw new Error(`gave up on ${url}`);
}

export async function main(argv = []) {
  const flag = n => argv.includes('--' + n); const opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const data = opt('data', path.join(ROOT, 'compounder', 'data', 'us')); const store = opt('store', path.join(data, 'sharadar', 'store')); const out = opt('out', path.join(ROOT, 'reports')); const stamp = opt('stamp', new Date().toISOString().slice(0, 10)); const get = main.get || sec; const noFetch = flag('no-fetch');
  const read = async p => { try { return JSON.parse(await fs.readFile(p, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
  const detail = await read(path.join(store, 'holes-detail.json')); if (!detail || !detail.departed) throw new Error(`no holes-detail.json in ${store} — run node scripts/compounder-holes.mjs first.`);
  const survivors = await read(path.join(data, 'survivors.json')); const filings = (survivors && survivors.filings) || {};
  const list = detail.departed; console.log(`${list.length} departed filers in the band with no price series (holes-detail.json of ${detail.stamp || 'no date'})`);
  const rows = []; let n = 0;
  for (const d of list) { let rec;
    if (!noFetch) { const doc = await get(`https://data.sec.gov/submissions/CIK${String(d.cik).padStart(10, '0')}.json`);
      if (!doc) rec = null; else { const pages = []; for (const f of (doc.filings && doc.filings.files) || []) { const p = await get(`https://data.sec.gov/submissions/${f.name}`); if (p) pages.push(p); } rec = { doc, pages }; } }
    const c = classify(d, filings[d.cik], rec); rows.push({ cik: d.cik, name: d.name, cohorts: d.cohorts || 0, firstCohort: d.firstCohort, lastCohort: d.lastCohort, was: d.cause, cls: c.cls, evidence: c.evidence });
    if (++n % 25 === 0) console.log(`  ${n}/${list.length} read`); }
  const T = tally(rows); const R = { stamp, fetched: !noFetch, tally: T };
  await fs.mkdir(out, { recursive: true }); const name = `compounder-holes-fields-${stamp}`;
  await fs.writeFile(path.join(out, name + '.md'), reportLines(R).join('\n') + '\n'); await fs.writeFile(path.join(out, name + '.json'), JSON.stringify(R, null, 1));
  await fs.writeFile(path.join(store, 'holes-fields-detail.json'), JSON.stringify({ stamp, note: 'Per-company classes with names and SEC numbers: this file stays beside the store and out of the repository.', rows }, null, 1));
  for (const c of CLASSES) if (T.by[c].filers) console.log(`  ${String(T.by[c].filers).padStart(4)} filers, ${String(T.by[c].cohorts).padStart(4)} company-cohorts — ${c}`);
  console.log(`wrote reports/${name}.md (and .json) — counts only; commit those\nwrote holes-fields-detail.json beside the store — the per-company list, for reading; it stays out of the repository`);
  return R;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message || e); process.exit(1); });
