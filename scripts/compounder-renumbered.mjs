/* Compounder — a company that carries on under a new SEC number (README, C4f — 29 Dec 2026).
 *
 * SEC gives a new holding company, a re-domiciled company or the survivor of a one-for-one merger a new filer number, and its ticker
 * with it. Nothing else about the listed company changes: the same shares trade under the same symbol. But everything here that
 * follows a company by its SEC number sees the old number lose its ticker and a new number appear with no history:
 *   - the weekly screen's ticker guard (README, C4e) takes the old number out, as if it had been bought;
 *   - at the next build of the universe the new number has filed no annual report, so it is not a 10-K filer, gets no prices, and
 *     has no five fiscal years on file for two or three years.
 * compounder/data/us/renumbered.json is the hand list of such companies, each read on EDGAR first — one share for one and nothing
 * else. This file is what reads it. No network here. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LIST = path.join(ROOT, 'compounder', 'data', 'us', 'renumbered.json');

/** The hand list → [{ cik, to, ticker, name, since, source }]; no file is an empty list. An entry without both numbers, or with no
 *  source to show it was read, is refused by name: a guess must not be able to keep a bought company in the screen. */
export async function readRenumbered(file = LIST) {
  let doc; try { doc = JSON.parse(await fs.readFile(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  const out = [];
  for (const c of (doc && doc.companies) || []) { const cik = Number(c.cik), to = Number(c.to);
    if (!(cik > 0) || !(to > 0) || cik === to || !c.source || !String(c.source).trim()) throw new Error(`renumbered.json: the entry ${JSON.stringify({ cik: c.cik, to: c.to, ticker: c.ticker })} needs two different SEC numbers and a source — what was read on EDGAR`);
    if (out.some(x => x.cik === cik || x.to === to)) throw new Error(`renumbered.json: SEC number ${cik} or ${to} is entered twice`);
    out.push(Object.assign({}, c, { cik, to })); }
  return out;
}

/** The guard's list, split by the hand list: a company whose ticker SEC now gives to the very number the list names for it is the
 *  same company and is kept; every other one is gone. `passed`: [{ cik, ticker, name, to }] from passedTickers. */
export function splitPassed(passed, list) {
  const to = new Map(list.map(c => [c.cik, c.to])); const gone = [], kept = [];
  for (const p of passed || []) (to.get(Number(p.cik)) === Number(p.to) ? kept : gone).push(p);
  return { gone, kept };
}

/** After the universe has been built again from SEC's list: the new number is in it and the old one is not. The new number is given
 *  the old number's fiscal years, each figure as first reported — where both hold a figure for one year end, the one filed first
 *  stands, which is the old number's own report and not the comparative column of the new number's. And where the new number has
 *  filed no annual report yet, it is a 10-K filer if the old one was (its facts are in the store only if it was).
 *  Changes `universe.companies` entries and `facts` in memory only; nothing is written. → [{ cik, from, ticker, years, figures, form }] */
export function carryYears(universe, facts, list) {
  const out = []; const byCik = new Map((universe.companies || []).map(c => [Number(c.cik), c]));
  for (const e of list) { const nu = byCik.get(e.to); const old = facts[e.cik]; if (!nu || byCik.has(e.cik) || !old || !old.fy) continue;
    const cur = facts[e.to] || (facts[e.to] = { cik: e.to, ticker: nu.ticker, name: nu.name, fy: {} }); if (!cur.fy) cur.fy = {};
    let years = 0, figures = 0;
    for (const [end, rec] of Object.entries(old.fy)) { const have = cur.fy[end];
      if (!have) { cur.fy[end] = Object.assign({}, rec); years++; continue; }
      for (const [k, v] of Object.entries(rec)) if (v && v.filed && (!have[k] || !have[k].filed || v.filed < have[k].filed)) { have[k] = v; figures++; } }
    let form = false; if (!nu.annualForm && Object.keys(old.fy).length) { nu.annualForm = '10-K'; nu.domestic = true; form = true; }
    cur.carried = { from: e.cik, years, figures };
    out.push({ cik: e.to, from: e.cik, ticker: nu.ticker || e.ticker || null, years, figures, form }); }
  return out;
}

/** The annual form a filer's recent forms show; where they show none and the filer took over from another number, that number's.
 *  → { annual, from }: `from` is the old number when the form is inherited, else null. (The universe's build, compounder-fetch-us.mjs.) */
export function annualOf(forms, olderForms = null, olderCik = null) {
  const pick = f => (f || []).find(x => /^(10-K|20-F|40-F)/.test(x)) || null; const own = pick(forms); if (own) return { annual: own, from: null };
  const older = pick(olderForms); return { annual: older, from: older ? olderCik : null };
}
