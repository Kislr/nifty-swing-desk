/* Compounder — the adapter: the frozen screen reads Sharadar's fundamentals through the door it reads the EDGAR store through
 * (README, D3; reports/compounder-hypothesis-3-earlier-years-2026-12-27.md, addendum 8 — the field table — and addendum 9).
 *
 * compounder.js screens a store of the shape { universe: { companies: [{ cik, ticker, sic, domestic, financial }] },
 * facts: { cik: { fy: { <fiscal year end>: { rev: { v, filed }, … } } } } }. This file turns the fundamentals store the loader writes
 * (compounder-sharadar-sf1.mjs: the file's own values, untouched) into exactly that, and nothing in compounder.js changes. Every
 * rule the field table states is applied here and nowhere else:
 *   - the store's `ebit` is Sharadar's operating income (opinc), never the field Sharadar calls EBIT;
 *   - a cost of revenue of 0 is "no such line": cost and gross profit are both handed over as not given;
 *   - debt is the total only — the two parts are 0 for a company without a classified balance sheet even when it has debt;
 *   - the diluted weighted share count, and the basic one where the diluted is blank or 0;
 *   - the share count for market value is the cover-page count × the share factor;
 *   - a share count the file gives adjusted for later splits is brought back to the report's own day by the splits on file, so the
 *     screen is handed what the report gave and the two arithmetics of README D0b mean what they meant;
 *   - a foreign-domiciled company with a share factor other than 1 in any year is a depositary receipt of other than one share: left out.
 * A company is known here by Sharadar's permanent number, which stands where the SEC number stands in the EDGAR store; the price
 * store of the earlier window is tied to it by ticker. No SEC number is used and no network. */

/** The store's figure ← the fundamentals column (addendum 8). */
export const FIELD_MAP = { rev: 'revenue', cogs: 'cor', gp: 'gp', ebit: 'opinc', ni: 'netinc', ocf: 'ncfo', da: 'depamor', assets: 'assets', curLiab: 'liabilitiesc', cash: 'cashneq', debtTotal: 'debt' };
/** What the documentation says of each share count, used where the load measured nothing (addendum 8; addendum 9, item 1). */
export const DOCUMENTED = { cover: 'adjusted', weighted: 'own' };
export const CLEAR = 0.9;   // a measured reading is clear when this share of the measured reports agree; under it the run's report says "mixed"

/** How the load's share-count tally is read (addendum 9): of the reports with a split since, is the file's figure the report's own,
 *  or the report's own times / divided by the splits since? The majority decides; with nothing measured, the documentation's reading.
 *  `T`: { split: { own, times, divided } } from the load's report. → { reading: 'own' | 'adjusted', convention, n, share, measured, mixed } */
export function readingOf(T, documented) {
  const s = (T && T.split) || {}; const own = s.own || 0, times = s.times || 0, divided = s.divided || 0; const n = own + times + divided;
  if (!n) return { reading: documented, convention: null, n: 0, share: null, measured: false, mixed: false };
  const adj = Math.max(times, divided); const reading = adj > own ? 'adjusted' : own > adj ? 'own' : documented; const top = Math.max(own, adj);
  return { reading, convention: times === divided ? null : times > divided ? 'direct' : 'inverse', n, share: +(top / n).toFixed(4), measured: true, mixed: top / n < CLEAR };
}

/** The splits of one series after a day, as one factor on a share count: > 1 for a forward split. `splits`: Map ticker → [{ date, value }];
 *  `convention`: 'direct' (the count is multiplied by the value) or 'inverse'. */
export function splitsSince(splits, ticker, day, convention = 'direct') {
  let f = 1; for (const s of (splits && splits.get(ticker)) || []) if (s.date > day && s.value > 0) f *= convention === 'inverse' ? 1 / s.value : s.value; return f;
}

/** The fundamentals store → the store compounder.js reads. `doc`: fy.json of the loader. `opts.splits`, `opts.convention`: the splits
 *  on file and which way their value runs; `opts.counts`: { cover, weighted } — 'adjusted' or 'own', how the file gives each count.
 *  → { universe, facts, stat, idOf (ticker → number), tickerOf (number → ticker) } */
export function toStore(doc, { splits = new Map(), convention = 'direct', counts = DOCUMENTED } = {}) {
  const F = doc.fields; const ix = Object.fromEntries(F.map((k, i) => [k, i])); const need = ['end', 'filed', ...Object.values(FIELD_MAP), 'shareswadil', 'shareswa', 'sharesbas', 'sharefactor'];
  const missing = need.filter(k => ix[k] == null); if (missing.length) throw new Error(`the fundamentals store has no field ${missing.join(', ')} — load it again with compounder-sharadar-sf1.mjs`);
  const companies = [], facts = {}, idOf = new Map(), tickerOf = new Map();
  const stat = { companies: 0, years: 0, out: { noNumber: 0, sameNumber: 0, depositary: 0, noYears: 0 }, costNotGiven: 0, basicForDiluted: 0, factorApplied: 0, broughtBack: { cover: 0, weighted: 0 }, counts: { cover: counts.cover, weighted: counts.weighted }, convention };
  for (const [t, c] of Object.entries(doc.companies || {})) {
    const id = c.permaticker; if (id == null) { stat.out.noNumber++; continue; } if (tickerOf.has(id)) { stat.out.sameNumber++; continue; }
    const rows = c.rows || []; if (!rows.length) { stat.out.noYears++; continue; }
    if (c.foreign && rows.some(r => r[ix.sharefactor] != null && r[ix.sharefactor] !== 1)) { stat.out.depositary++; continue; }
    const fy = {};
    for (const r of rows) { const end = r[ix.end], filed = r[ix.filed]; const g = k => r[ix[k]]; const rec = {}; const put = (k, v) => { if (v != null) rec[k] = { v, filed }; };
      for (const [k, col] of Object.entries(FIELD_MAP)) { if (k === 'cogs' || k === 'gp') continue; put(k, g(col)); }
      if (g('cor') != null && g('cor') !== 0) { put('cogs', g('cor')); put('gp', g('gp')); } else stat.costNotGiven++;
      const back = splitsSince(splits, t, filed, convention);
      let dil = g('shareswadil'); if (!(dil > 0)) { dil = g('shareswa'); if (dil > 0) stat.basicForDiluted++; }
      if (dil > 0) { if (counts.weighted === 'adjusted' && back !== 1) { dil = dil / back; stat.broughtBack.weighted++; } put('sharesDil', dil); }
      let out = g('sharesbas'); if (out > 0) { const fac = g('sharefactor'); if (fac != null && fac !== 1 && fac > 0) { out = out * fac; stat.factorApplied++; }
        if (counts.cover === 'adjusted' && back !== 1) { out = out / back; stat.broughtBack.cover++; } put('sharesOut', out); }
      fy[end] = rec; stat.years++; }
    idOf.set(t, id); tickerOf.set(id, t); stat.companies++;
    companies.push({ cik: id, ticker: t, name: t, sic: c.sic == null ? null : c.sic, sicDesc: null, fye: null, annualForm: '10-K', domestic: true, financial: false, foreign: !!c.foreign });
    facts[id] = { cik: id, ticker: t, name: t, fy };
  }
  return { universe: { asOf: doc.stamp || null, source: 'Sharadar fundamentals, annual as reported — through the adapter', companies }, facts, stat, idOf, tickerOf };
}
