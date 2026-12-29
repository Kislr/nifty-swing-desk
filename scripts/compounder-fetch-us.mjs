/* Compounder — US fundamentals store from SEC EDGAR (point-in-time).
 *
 *   node scripts/compounder-fetch-us.mjs --universe          build compounder/data/us/universe.json (tickers → CIK, exchange, SIC, fiscal year end)
 *   node scripts/compounder-fetch-us.mjs --facts             pull XBRL company facts for every universe member → compounder/data/us/facts/NN.json
 *   node scripts/compounder-fetch-us.mjs --all               both
 *   node scripts/compounder-fetch-us.mjs --departed          add the departed filers to universe.json, from survivors.json — no network (15 Dec 2026)
 *   node scripts/compounder-fetch-us.mjs --facts-departed    pull company facts for those departed filers into the same facts/NN.json; one already fetched is skipped
 *   options: --limit N (first N companies, for testing)  --cik 320193,1018724 (only these)  --fresh (ignore existing store, refetch everything)
 *
 * The departed filers (15 Dec 2026; the third hypothesis, reports/compounder-hypothesis-3-2026-11-23.md, step (b)). The store holds the
 * companies listed today, so every past cohort is survivors only. The survivor count (compounder-survivors-us.mjs → survivors.json)
 * names the filers that are gone, and 1,675 of them were non-financial 10-K filers with a reported float inside the screen's band on
 * a cohort date — companies the screen could have held. `--departed` writes them into universe.json under a key of their own,
 * `departed`, each marked departed: true with no ticker; `companies`, `count` and `screenable` are not touched, so everything that
 * reads the store — the weekly screen, the Yahoo prices, the survivor count, the coverage check, the Sharadar loader — sees exactly
 * what it saw. `--facts-departed` pulls their company facts the same way as the store's, into the same shards (a CIK is in one
 * list or the other, never both); the screen skips a facts entry whose CIK is not in `companies`, so nothing changes until the
 * backtest on the Sharadar store asks for them. A rebuild of the universe (--universe) writes the list again from survivors.json.
 *
 * What "point-in-time" means here. A 10-K for fiscal 2023 also restates fiscal 2022 and 2021 as comparatives, so EDGAR holds
 * several values for the same (concept, period), each with the date it was filed. For each fiscal-year end we keep the value
 * from the EARLIEST filing (what an investor could have known on that filing date) as `v`/`filed`, and, when a later filing
 * reports a different number, the latest one under `r` (restated). The screen and the backtest read `v`; `r` is for audits.
 *
 * Source: https://data.sec.gov/api/xbrl/companyfacts/CIK##########.json  (free; ≤ 10 requests/second; a User-Agent with contact
 * details is required by SEC's fair-access policy — set EDGAR_USER_AGENT, e.g. "nifty-swing-desk you@example.com").
 * No dependencies; Node 20+.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { departedInBand } from './compounder-sharadar-coverage.mjs';
import { cohortDates } from './compounder-survivors-us.mjs';
import { readRenumbered, annualOf } from './compounder-renumbered.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'compounder', 'data', 'us');
const UA = process.env.EDGAR_USER_AGENT || 'nifty-swing-desk research (https://github.com/Kislr/nifty-swing-desk)';
const RPS = Number(process.env.EDGAR_RPS || 8);          // stay under SEC's 10/s
const args = process.argv.slice(2);
const flag = n => args.includes('--' + n);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

/** The concepts behind the five traits, in priority order per field. First tag with data for a period wins; the tag used is recorded. */
export const FIELDS = {
  rev:       { kind: 'duration', unit: 'USD',    tags: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'RevenuesNetOfInterestExpense',
                                                      'RegulatedAndUnregulatedOperatingRevenue', 'RegulatedOperatingRevenue', 'ElectricUtilityRevenue', 'RealEstateRevenueNet', 'OilAndGasRevenue', 'HealthCareOrganizationRevenue', 'RevenueMineralSales', 'RevenuesExcludingInterestAndDividends', 'SalesRevenueGoodsNet'] },
  cogs:      { kind: 'duration', unit: 'USD',    tags: ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsSold', 'CostOfGoodsAndServiceExcludingDepreciationDepletionAndAmortization'] },
  gp:        { kind: 'duration', unit: 'USD',    tags: ['GrossProfit'] },
  ebit:      { kind: 'duration', unit: 'USD',    tags: ['OperatingIncomeLoss'] },
  ni:        { kind: 'duration', unit: 'USD',    tags: ['NetIncomeLoss', 'ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic'] },
  ocf:       { kind: 'duration', unit: 'USD',    tags: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'] },
  da:        { kind: 'duration', unit: 'USD',    tags: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'Depreciation'] },
  sharesDil: { kind: 'duration', unit: 'shares', tags: ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfShareOutstandingBasicAndDiluted', 'WeightedAverageNumberOfSharesOutstandingBasic'] },
  assets:    { kind: 'instant',  unit: 'USD',    tags: ['Assets'] },
  curLiab:   { kind: 'instant',  unit: 'USD',    tags: ['LiabilitiesCurrent'] },
  cash:      { kind: 'instant',  unit: 'USD',    tags: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents', 'Cash'] },
  debtLT:    { kind: 'instant',  unit: 'USD',    tags: ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations', 'LongTermDebt', 'LongTermNotesPayable', 'SeniorLongTermNotes'] },
  debtST:    { kind: 'instant',  unit: 'USD',    tags: ['LongTermDebtCurrent', 'DebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent', 'ShortTermBorrowings', 'NotesPayableCurrent', 'LinesOfCreditCurrent', 'ConvertibleNotesPayableCurrent'] },
  debtTotal: { kind: 'instant',  unit: 'USD',    tags: ['DebtLongtermAndShorttermCombinedAmount', 'DebtInstrumentCarryingAmount', 'LongTermDebtAndCapitalLeaseObligationsIncludingCurrentMaturities', 'LineOfCredit', 'ConvertibleNotesPayable', 'NotesPayable'] },
  sharesOut: { kind: 'instant',  unit: 'shares', tags: ['dei:EntityCommonStockSharesOutstanding'] },
  float:     { kind: 'instant',  unit: 'USD',    tags: ['dei:EntityPublicFloat'] },
};
// Service businesses (consultancies, software) often report no cost-of-revenue line and debt-free companies report no debt tag at all;
// the engine treats a missing debt tag as zero debt only when `assets` and `curLiab` are present (the balance sheet was tagged), and
// a missing gross margin as "trait not applicable", which fails the all-five rule — see compounder/SCREEN.md.
const ANNUAL_FORMS = /^10-K/;           // 10-K, 10-K405, 10-KT, 10-K/A — never 10-Q, 8-K, S-1, 20-F
const MIN_DAYS = 350, MAX_DAYS = 380;   // an annual duration; 52/53-week years included

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/** Reduce one companyfacts document to {end → {field: {v, filed, tag, acc, r?}}}. Pure; unit-tested in scripts/test.mjs. */
export function extractFacts(doc) {
  const byEnd = {};
  const facts = doc.facts || {};
  const accnEnd = {};   // accession → fiscal-year end it reports (max annual-duration end seen in that filing)
  for (const [field, spec] of Object.entries(FIELDS)) {
    const isDei = spec.tags[0].startsWith('dei:');
    for (const tagName of spec.tags) {
      const [ns, tag] = tagName.includes(':') ? tagName.split(':') : ['us-gaap', tagName];
      const units = facts[ns] && facts[ns][tag] && facts[ns][tag].units; if (!units) continue;
      const list = units[spec.unit]; if (!list || !list.length) continue;
      const perEnd = {};
      for (const f of list) {
        if (!ANNUAL_FORMS.test(f.form || '')) continue;
        if (spec.kind === 'duration') { if (!f.start) continue; const d = daysBetween(f.start, f.end); if (d < MIN_DAYS || d > MAX_DAYS) continue; }
        if (!isDei && (!accnEnd[f.accn] || f.end > accnEnd[f.accn])) accnEnd[f.accn] = f.end;
        if (typeof f.val !== 'number') continue;
        (perEnd[isDei ? (f.accn + '|' + f.end) : f.end] || (perEnd[isDei ? (f.accn + '|' + f.end) : f.end] = [])).push(f);
      }
      for (const [end, fl] of Object.entries(perEnd)) {
        const slot = byEnd[end] || (byEnd[end] = {}); if (slot[field]) continue;   // an earlier-priority tag already filled this period; tags may differ across years (companies re-tag over time)
        fl.sort((a, b) => a.filed < b.filed ? -1 : a.filed > b.filed ? 1 : 0);
        const first = fl[0], last = fl[fl.length - 1];
        const rec = { v: first.val, filed: first.filed, tag: tagName, acc: first.accn };
        if (last.val !== first.val) rec.r = { v: last.val, filed: last.filed };
        slot[field] = rec;
      }
    }
  }
  // Balance-sheet instants sometimes carry a date a few days off the fiscal year end (a 52/53-week year tagged 12-28 on the income
  // statement and 12-31 on the balance sheet), or appear at dates that are not a fiscal year end at all (a 10-K/A balance sheet, a
  // transition period). A fiscal-year record needs duration facts; merge an instant-only date into a duration date within 10 days,
  // otherwise drop it.
  const DUR = Object.keys(FIELDS).filter(k => FIELDS[k].kind === 'duration');
  const realEnds = Object.keys(byEnd).filter(e => !e.includes('|') && DUR.some(k => byEnd[e][k])).sort();
  for (const end of Object.keys(byEnd)) {
    if (end.includes('|') || realEnds.includes(end)) continue;
    const slot = byEnd[end]; delete byEnd[end];
    const target = realEnds.find(e => Math.abs(daysBetween(e, end)) <= 10);
    if (target) for (const [k, rec] of Object.entries(slot)) if (!byEnd[target][k]) byEnd[target][k] = Object.assign({ asOf: end }, rec);
  }
  // dei instants (cover-page share count, public float) are dated to the cover date or mid-year, not the fiscal year end.
  // Each was keyed 'accn|date' above; attach it to the fiscal year end that the same filing reports.
  for (const key of Object.keys(byEnd)) {
    if (!key.includes('|')) continue;
    const [accn, asOf] = key.split('|'); const slot = byEnd[key]; delete byEnd[key];
    let target = accnEnd[accn]; if (!target) continue;
    if (!byEnd[target]) target = realEnds.find(e => Math.abs(daysBetween(e, target)) <= 10);   // the filing's balance-sheet date was merged into a nearby year end
    if (!target) continue;
    for (const [k, rec] of Object.entries(slot)) if (!byEnd[target][k]) byEnd[target][k] = Object.assign({ asOf }, rec);
  }
  return byEnd;
}

/** One rate-limited fetch with retries. SEC answers 403/429 when the limit is exceeded and 404 for filers with no XBRL. */
let lastTick = 0; const gap = 1000 / RPS;
async function sec(url, tries = 4) {
  for (let t = 0; t < tries; t++) {
    const now = Date.now(); const wait = lastTick + gap - now; if (wait > 0) await new Promise(r => setTimeout(r, wait)); lastTick = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip, deflate', 'Accept': 'application/json' } });
    if (res.status === 404) return null;
    if (res.ok) return res.json();
    if (res.status === 403 || res.status === 429 || res.status >= 500) { await new Promise(r => setTimeout(r, 2000 * (t + 1))); continue; }
    throw new Error(`${res.status} ${url}`);
  }
  throw new Error(`gave up on ${url}`);
}

/** The departed filers the screen could have held, as universe entries: the survivor count's own definition (departedInBand — an annual
 *  report in the 456 days before a cohort date, not in the store, not a financial, a reported float inside $300M–$10B), in CIK order.
 *  No ticker: EDGAR does not keep one for a filer that has left, and the price series is tied to the filer by the Sharadar loader. */
export function departedList({ universe, survivors, dates = cohortDates(), renumbered = [] }) {
  if (!survivors || !survivors.filings || !survivors.departed) return [];
  const band = departedInBand({ filings: survivors.filings, universe, departed: survivors.departed, dates });
  // the old number of a company that carries on under a new one (renumbered.json; README, C4f) has not departed: its fiscal years stay in the store as that company's
  const carriesOn = new Set(renumbered.map(c => Number(c.cik)));
  return [...band.entries()].filter(([cik]) => !carriesOn.has(Number(cik))).sort((a, b) => a[0] - b[0]).map(([cik, e]) => { const d = survivors.departed[cik] || {}, f = survivors.filings[cik] || {};
    return { cik, ticker: null, tickers: [], name: d.name || e.name || null, exchange: null, sic: d.sic == null ? null : d.sic, sicDesc: d.sicDesc || null, fye: null, state: d.state || null, annualForm: '10-K', financial: false, domestic: true,
      departed: true, cohorts: e.dates.length, firstCohort: e.dates[0], lastCohort: e.dates[e.dates.length - 1], form25: !!e.form25, lastAnnual: (f.annual || []).slice(-1)[0] || null }; });
}
/** universe.json with its `departed` list written from survivors.json; `companies`, `count` and `screenable` as they were. Returns the document. */
export function withDeparted(universe, survivors, renumbered = []) { const list = departedList({ universe, survivors, renumbered }); const doc = Object.assign({}, universe); delete doc.departed; delete doc.departedAsOf; delete doc.departedCount;
  if (!list.length) return doc; return Object.assign(doc, { departedAsOf: survivors.asOf || null, departedCount: list.length, departed: list }); }
const readSurvivors = async () => JSON.parse(await fs.readFile(path.join(OUT, 'survivors.json'), 'utf8').catch(() => 'null'));

export async function buildUniverse() {
  const tk = await sec('https://www.sec.gov/files/company_tickers_exchange.json');
  const F = tk.fields; const rows = tk.data.map(r => Object.fromEntries(F.map((k, i) => [k, r[i]])));
  const listed = rows.filter(r => /^(NYSE|Nasdaq)/i.test(r.exchange || ''));
  const byCik = {};
  for (const r of listed) { const c = byCik[r.cik] || (byCik[r.cik] = { cik: r.cik, name: r.name, tickers: [], exchange: r.exchange }); c.tickers.push(r.ticker); }
  const ciks = Object.keys(byCik).map(Number).sort((a, b) => a - b);
  console.log(`universe: ${rows.length} tickers on file, ${listed.length} on NYSE/Nasdaq, ${ciks.length} distinct filers`);
  // a company that carries on under a new SEC number (README, C4f): until the new number files an annual report of its own, its form is the old number's
  const tookOver = new Map((await readRenumbered(path.join(OUT, 'renumbered.json'))).map(c => [c.to, c.cik])); let inherited = 0;
  const out = []; let n = 0;
  for (const cik of ciks) {
    const s = await sec(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`);
    n++; if (n % 250 === 0) console.log(`  submissions ${n}/${ciks.length}`);
    if (!s) continue;
    const forms = (s.filings && s.filings.recent && s.filings.recent.form) || [];
    let annual = forms.find(f => /^(10-K|20-F|40-F)/.test(f)) || null; let annualFrom = null;
    if (!annual && tookOver.has(cik)) { const o = await sec(`https://data.sec.gov/submissions/CIK${String(tookOver.get(cik)).padStart(10, '0')}.json`); const a = annualOf(forms, (o && o.filings && o.filings.recent && o.filings.recent.form) || [], tookOver.get(cik)); annual = a.annual; annualFrom = a.from; if (annualFrom) inherited++; }
    const sic = Number(s.sic) || null;
    out.push({ cik, ticker: byCik[cik].tickers[0], tickers: byCik[cik].tickers, name: s.name || byCik[cik].name, exchange: byCik[cik].exchange,
      sic, sicDesc: s.sicDescription || null, fye: s.fiscalYearEnd || null, state: s.stateOfIncorporation || null, annualForm: annual ? annual.slice(0, 4) : null,
      financial: sic != null && sic >= 6000 && sic <= 6799, domestic: annual ? /^10-K/.test(annual) : false, ...(annualFrom ? { annualFrom } : {}) });
  }
  await fs.mkdir(OUT, { recursive: true });
  const doc = withDeparted({ asOf: new Date().toISOString().slice(0, 10), source: 'sec.gov company_tickers_exchange.json + data.sec.gov submissions', count: out.length,
    screenable: out.filter(c => c.domestic && !c.financial).length, companies: out }, await readSurvivors(), await readRenumbered(path.join(OUT, 'renumbered.json')));   // the departed list is written again from survivors.json, so a rebuild does not drop it (15 Dec 2026)
  await fs.writeFile(path.join(OUT, 'universe.json'), JSON.stringify(doc));
  console.log(`wrote universe.json: ${doc.count} filers, ${doc.screenable} screenable (10-K filers, non-financial)${doc.departed ? `; ${doc.departedCount} departed filers kept beside them` : ''}${inherited ? `; ${inherited} with the annual form of the SEC number it took over from (renumbered.json)` : ''}`);
  return doc;
}

const shardOf = cik => String(cik % 100).padStart(2, '0');

/** `departed: true` pulls the departed filers of universe.departed instead of the store's companies (15 Dec 2026): the same extraction
 *  into the same shards, an entry marked departed: true. Their facts do not change — they have stopped filing — so one already in its
 *  shard is skipped unless `fresh`, and the store's facts.meta.json keeps its own figures with a `departed` block beside them.
 *  `get` and `dir` are the tests' (a stand-in for SEC, another folder). */
export async function buildFacts(universe, { limit, ciks, fresh, departed, get = sec, dir: outDir } = {}) {
  if (departed) return buildDepartedFacts(universe, { limit, ciks, fresh, get, dir: outDir });
  let list = universe.companies.filter(c => c.domestic && !c.financial);
  if (ciks) list = list.filter(c => ciks.includes(c.cik));
  if (limit) list = list.slice(0, limit);
  const dir = path.join(OUT, 'facts'); await fs.mkdir(dir, { recursive: true });
  const shards = {}; const load = async s => { if (shards[s]) return shards[s]; try { shards[s] = fresh ? {} : JSON.parse(await fs.readFile(path.join(dir, s + '.json'), 'utf8')); } catch { shards[s] = {}; } return shards[s]; };
  const today = new Date().toISOString().slice(0, 10); let n = 0, ok = 0, empty = 0;
  for (const c of list) {
    const shard = await load(shardOf(c.cik)); n++;
    const doc = await sec(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(c.cik).padStart(10, '0')}.json`);
    if (!doc) { empty++; shard[c.cik] = { cik: c.cik, ticker: c.ticker, fetched: today, fy: {} }; continue; }
    const fy = extractFacts(doc);
    shard[c.cik] = { cik: c.cik, ticker: c.ticker, name: doc.entityName || c.name, fetched: today, fy };
    if (Object.keys(fy).length) ok++;
    if (n % 100 === 0) { console.log(`  facts ${n}/${list.length} (${ok} with data, ${empty} none)`); for (const [s, d] of Object.entries(shards)) await fs.writeFile(path.join(dir, s + '.json'), JSON.stringify(d)); }
  }
  // the old numbers on the hand list of renumbered companies (README, C4f): no longer in the universe, but their fiscal years are the history of a
  // company that is — kept in the store, and pulled again where a fresh run or a first run has none. They have stopped filing, so one on file is left.
  let kept = 0; if (!ciks && !limit) { const members = new Set(universe.companies.map(c => c.cik)); for (const e of await readRenumbered(path.join(OUT, 'renumbered.json'))) { if (members.has(e.cik) || !members.has(e.to)) continue; const shard = await load(shardOf(e.cik));
      if (shard[e.cik] && Object.keys(shard[e.cik].fy || {}).length) { kept++; continue; }
      const doc = await sec(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(e.cik).padStart(10, '0')}.json`); if (!doc) continue;
      shard[e.cik] = { cik: e.cik, ticker: null, name: doc.entityName || e.name || null, renumberedTo: e.to, fetched: today, fy: extractFacts(doc) }; kept++; }
    if (kept) console.log(`  ${kept} earlier SEC numbers of renumbered companies kept in the store (renumbered.json)`); }
  for (const [s, d] of Object.entries(shards)) await fs.writeFile(path.join(dir, s + '.json'), JSON.stringify(d));
  const meta = { asOf: today, companies: n, withData: ok, noXbrl: empty, fields: Object.fromEntries(Object.entries(FIELDS).map(([k, v]) => [k, v.tags])), pointInTime: 'v/filed = earliest 10-K reporting the period; r = latest differing restatement' };
  await fs.writeFile(path.join(OUT, 'facts.meta.json'), JSON.stringify(meta, null, 2));
  console.log(`facts done: ${n} companies, ${ok} with annual data, ${empty} without XBRL`);
  return meta;
}

async function buildDepartedFacts(universe, { limit, ciks, fresh, get, dir: outDir }) {
  let list = (universe.departed || []).slice(); if (ciks) list = list.filter(c => ciks.includes(c.cik)); if (limit) list = list.slice(0, limit);
  const base = outDir || OUT; const dir = path.join(base, 'facts'); await fs.mkdir(dir, { recursive: true }); const shards = {}; const load = async s => { if (shards[s]) return shards[s]; try { shards[s] = JSON.parse(await fs.readFile(path.join(dir, s + '.json'), 'utf8')); } catch { shards[s] = {}; } return shards[s]; };
  const save = async () => { for (const [s, d] of Object.entries(shards)) await fs.writeFile(path.join(dir, s + '.json'), JSON.stringify(d)); };
  const today = new Date().toISOString().slice(0, 10); let n = 0, asked = 0, ok = 0, empty = 0, skipped = 0, withData = 0;
  for (const c of list) { const shard = await load(shardOf(c.cik)); n++; const have = shard[c.cik];
    if (have && !have.departed) throw new Error(`CIK ${c.cik} is in the store's facts and on the departed list: rebuild the list (--departed) before pulling`);
    if (have && !fresh) { skipped++; if (Object.keys(have.fy || {}).length) withData++; continue; }
    const doc = await get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(c.cik).padStart(10, '0')}.json`); asked++;
    if (!doc) { empty++; shard[c.cik] = { cik: c.cik, ticker: null, name: c.name, departed: true, fetched: today, fy: {} }; }
    else { const fy = extractFacts(doc); shard[c.cik] = { cik: c.cik, ticker: null, name: doc.entityName || c.name, departed: true, fetched: today, fy }; if (Object.keys(fy).length) { ok++; withData++; } }
    if (asked && asked % 100 === 0) { console.log(`  departed facts ${n}/${list.length} (${ok} with data, ${empty} none, ${skipped} already on file)`); await save(); } }
  await save();
  const mp = path.join(base, 'facts.meta.json'); const meta = JSON.parse(await fs.readFile(mp, 'utf8').catch(() => '{}'));
  meta.departed = { asOf: today, listAsOf: universe.departedAsOf || null, companies: n, asked, withData, noXbrl: empty, alreadyOnFile: skipped }; await fs.writeFile(mp, JSON.stringify(meta, null, 2));
  console.log(`departed facts done: ${n} filers — ${asked} asked of EDGAR (${ok} with annual data, ${empty} without XBRL), ${skipped} already on file; ${withData} of the ${n} have annual data`);
  return meta.departed;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  (async () => {
    const doUni = flag('universe') || flag('all'), doFacts = flag('facts') || flag('all'), doDep = flag('departed'), doDepFacts = flag('facts-departed');
    if (!doUni && !doFacts && !doDep && !doDepFacts) { console.log('usage: --universe | --facts | --all | --departed | --facts-departed  [--limit N] [--cik a,b] [--fresh]'); process.exit(1); }
    let uni = null;
    if (doUni) uni = await buildUniverse();
    if (doDep || doDepFacts) { if (!uni) uni = JSON.parse(await fs.readFile(path.join(OUT, 'universe.json'), 'utf8'));
      if (doDep || !uni.departed) { const sv = await readSurvivors(); if (!sv) { console.error('compounder/data/us/survivors.json not found — run node scripts/compounder-survivors-us.mjs first'); process.exit(2); }
        uni = withDeparted(uni, sv, await readRenumbered(path.join(OUT, 'renumbered.json'))); await fs.writeFile(path.join(OUT, 'universe.json'), JSON.stringify(uni)); console.log(`universe.json: ${uni.count} filers and ${uni.screenable} screenable as before; ${uni.departedCount || 0} departed filers written beside them (survivors.json as of ${sv.asOf})`); }
      if (doDepFacts) { const ciks = opt('cik') ? opt('cik').split(',').map(Number) : null; await buildFacts(uni, { limit: Number(opt('limit', 0)) || null, ciks, fresh: flag('fresh'), departed: true }); } }
    if (doFacts) {
      if (!uni) uni = JSON.parse(await fs.readFile(path.join(OUT, 'universe.json'), 'utf8'));
      const ciks = opt('cik') ? opt('cik').split(',').map(Number) : null;
      await buildFacts(uni, { limit: Number(opt('limit', 0)) || null, ciks, fresh: flag('fresh') });
    }
  })().catch(e => { console.error(e); process.exit(1); });
}
