/* Run the compounder screen on the stored fundamentals and write the result.
 *   node scripts/compounder-screen.mjs                 # US, as of today
 *   node scripts/compounder-screen.mjs --asof 2022-04-01   # point-in-time: only filings on or before that date
 * Writes compounder/data/us/screen-latest.json (or screen-DATE.json with --asof) and reports/compounder-us-DATE.md.
 * No prices yet: the market-cap band uses each company's 10-K public float as a labelled proxy. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readRenumbered, splitPassed, carryYears } from './compounder-renumbered.mjs';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = require(path.join(ROOT, 'compounder.js'));
const args = process.argv.slice(2); const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const market = opt('market', 'us'); const asOf = opt('asof', new Date().toISOString().slice(0, 10));
const isLive = asOf === new Date().toISOString().slice(0, 10) && !args.includes('--no-sec');

const screen = JSON.parse(await fs.readFile(path.join(ROOT, 'compounder', 'screen.json'), 'utf8'));
const dir = path.join(ROOT, 'compounder', 'data', market);
const universe = JSON.parse(await fs.readFile(path.join(dir, 'universe.json'), 'utf8'));
// A ticker that has passed to another filer (README, C4e — 29 Dec 2026). The universe is a quarter old at worst; a company bought since
// keeps its ticker here while SEC's list of today gives that ticker to its buyer — and the price store, which follows the symbol, goes on
// with the buyer's prices. Such a company is no longer the listed one: it is taken out before anything is priced or ranked, and named in
// the report. Only for a run as of today, with one request to SEC; if the list cannot be read the run goes on without the guard and says so.
// A company that only changed its SEC number (README, C4f — 29 Dec 2026) is not one of those: renumbered.json is the hand list of them, each
// read on EDGAR first. The guard leaves such a company in; and once the universe has been built again and holds the new number, the new
// number carries the old number's fiscal years, as first reported. Read for every run, live or not: the second half needs no SEC list.
const renumbered = market === 'us' ? await readRenumbered(path.join(dir, 'renumbered.json')) : [];
let passed = [], kept = [], guard = isLive && market === 'us' ? 'not read' : 'not asked';
if (guard === 'not read') { try { const { secTickers, passedTickers } = await import('./compounder-paper.mjs'); const maps = await secTickers((u, o) => fetch(u, Object.assign({}, o, { signal: AbortSignal.timeout(20000) })));
    passed = passedTickers(universe.companies, maps.ownerOf);
    if (passed.length > 25) { guard = 'too many'; console.log(`SEC's list gives ${passed.length} of the universe's tickers to another filer — more than a quarter's changes could be: none is taken out, and the list is to be looked at`); passed = []; }   // a list that disagrees this much is more likely wrong than right
    else { guard = 'read'; const sp = splitPassed(passed, renumbered); kept = sp.kept; const by = new Map(universe.companies.map(c => [c.cik, c]));
      passed = sp.gone.map(p => Object.assign({}, p, { screenable: !!(by.get(p.cik) && by.get(p.cik).domestic && !by.get(p.cik).financial) }));
      const gone = new Set(passed.map(p => p.cik)); universe.companies = universe.companies.filter(c => !gone.has(c.cik)); }
  } catch (e) { console.log(`SEC's ticker list was not read (${e.message || e}): no company is taken out for a ticker that has passed to another filer`); } }
const facts = {}; for (const f of await fs.readdir(path.join(dir, 'facts'))) if (f.endsWith('.json')) Object.assign(facts, JSON.parse(await fs.readFile(path.join(dir, 'facts', f), 'utf8')));
const carried = renumbered.length ? carryYears(universe, facts, renumbered) : [];

// Prices (optional): compounder/data/<market>/prices/YYYY.json (or the older .json.gz) in the desk's history shape → bars via engine.buildBars.
// From them: last close × cover-page shares = market cap, 20-day average dollar turnover = liquidity, and the momentum overlay.
const E = require(path.join(ROOT, 'engine.js')); const MOM = require(path.join(ROOT, 'momentum.js'));
const zlib = await import('node:zlib');
let bars = null, prices = null, priceMeta = null;
try {
  const pdir = path.join(dir, 'prices'); const yearFiles = [];
  const seen = new Set();
  for (const f of (await fs.readdir(pdir)).sort()) if (/^\d{4}\.json(\.gz)?$/.test(f) && !seen.has(f.slice(0, 4))) { seen.add(f.slice(0, 4)); const raw = await fs.readFile(path.join(pdir, f)); yearFiles.push(JSON.parse((f.endsWith('.gz') ? zlib.gunzipSync(raw) : raw).toString())); }
  // prices/adjustments.json (README, C4b): where the source restated a symbol's history after a split, the older bars on file are corrected here, at load
  const adjustments = JSON.parse(await fs.readFile(path.join(pdir, 'adjustments.json'), 'utf8').catch(e => { if (e.code !== 'ENOENT') throw e; return 'null'; }));
  if (yearFiles.length) { bars = E.buildBars(yearFiles, [], adjustments ? { adjustments } : undefined); priceMeta = JSON.parse(await fs.readFile(path.join(pdir, 'meta.json'), 'utf8')).asOf; }
} catch (e) { if (e.code !== 'ENOENT') throw e; }
if (bars) {
  // the bar on or before asOf
  let i = bars.dates.length - 1; while (i > 0 && bars.dates[i] > asOf) i--;
  prices = {}; const byTicker = {}; for (const c of universe.companies) if (c.ticker) byTicker[c.ticker] = c.cik;
  for (const [t, B] of Object.entries(bars.sym)) { const cik = byTicker[t]; if (!cik) continue; let j = i; while (j >= 0 && B.c[j] == null) j--; if (j < 0 || i - j > 10) continue;
    const turn = []; for (let k = Math.max(0, j - 19); k <= j; k++) if (B.t[k] != null) turn.push(B.t[k]);
    prices[cik] = { price: B.c[j], date: bars.dates[j], avgTurnover: turn.length ? +(turn.reduce((a, b) => a + b, 0) / turn.length).toFixed(2) : null }; }
}
const S = C.screenAt({ universe, facts }, screen, asOf, market, prices);   // market value: the share count as reported, not brought up for splits — the weekly v0.2 report (README, known limit C1; step B11 decides its future)
// Momentum overlay: the desk's momentum engine on the quality list, with the market's turnover floor in its own units ($M here).
let mom = null;
if (bars && S.quality.length) {
  const O = screen.momentumOverlay; const Mk = screen.markets[market];
  let i = bars.dates.length - 1; while (i > 0 && bars.dates[i] > asOf) i--;
  const sub = { dates: bars.dates, index: bars.index, sym: {} }; for (const r of S.quality) if (bars.sym[r.ticker]) sub.sym[r.ticker] = bars.sym[r.ticker];
  const R = MOM.rankAt(sub, i, { lookback: O.lookback, skip: O.skip, maxOffHigh: O.maxOffHigh, gateSma: O.gateSma, minTurnover: Mk.minAvgDailyDollarVolume != null ? Mk.minAvgDailyDollarVolume : Mk.minAvgDailyTurnoverCrore, volAdjust: false }, {});
  const byT = {}; for (const r of R.universe) byT[r.sym] = r; const half = Math.ceil(S.quality.length / 2);
  for (const r of S.quality) { const m = byT[r.ticker]; r.momentum = m ? { rank: m.rank || null, eligible: m.eligible, why: m.why || null, ret6: m.ret6 != null ? +(m.ret6 * 100).toFixed(1) : null, ret1: m.ret1 != null ? +(m.ret1 * 100).toFixed(1) : null, offHigh: m.offHigh != null ? +m.offHigh.toFixed(1) : null } : { rank: null, eligible: false, why: 'no price history' };
    r.moving = !!(m && m.eligible && m.rank <= half && R.gate.open === true); }
  mom = { date: bars.dates[i], gate: R.gate, half, intersection: S.quality.filter(r => r.moving).map(r => r.ticker) };
}
const slim = r => ({ rank: r.rank, cik: r.cik, ticker: r.ticker, name: r.name, sic: r.sic, sicDesc: r.sicDesc, latest: r.latest, latestFiled: r.latestFiled, cap: r.cap, capSource: r.capSource, inBand: r.inBand, rankSum: r.rankSum, ranks: r.ranks, failed: r.failed, na: r.na,
  price: r.price, priceDate: r.priceDate, avgTurnover: r.avgTurnover, illiquid: r.illiquid, momentum: r.momentum, moving: r.moving,
  traits: Object.fromEntries(Object.entries(r.traits).map(([k, t]) => [k, { pass: t.pass, value: t.value, series: t.series, dilution: t.dilution, why: t.why }])) });
const out = { asOf, market, screenVersion: S.screenVersion, dataVintage: universe.asOf, priceVintage: priceMeta, counts: S.counts, capNote: bars ? 'cap = last close × cover-page shares (diluted FY-average shares for dual-class filers with no cover-page total); public float where no price' : 'no price feed yet: cap = 10-K public float', momentum: mom,
  tickerGuard: guard, tickerPassed: passed, tickerKept: kept, yearsCarried: carried,
  quality: S.quality.map(slim), nearMiss: S.nearMiss.map(slim), allPassersOutOfBand: S.universe.filter(r => r.ok && r.inBand === false).map(slim), illiquidPassers: S.universe.filter(r => r.ok && r.inBand !== false && r.illiquid === true).map(slim) };
const isToday = asOf === new Date().toISOString().slice(0, 10);
await fs.writeFile(path.join(dir, isToday ? 'screen-latest.json' : `screen-${asOf}.json`), JSON.stringify(out));

const M = screen.markets[market]; const L = [];
L.push(`# Compounder screen — ${M.name}, as of ${asOf}`, '', `Screen v${screen.version} on the EDGAR store of ${universe.asOf}${bars ? ` and prices to ${mom ? mom.date : priceMeta}` : ''}. **Research aid, not investment advice.** ${bars ? `Market cap = last close × cover-page shares, or × diluted FY-average shares for dual-class filers whose cover-page count is tagged per class (${S.counts.pricedRows} companies priced); liquidity floor $${M.minAvgDailyDollarVolume}M average daily turnover.` : 'Market cap here is the 10-K public float (no price feed yet).'} The cap band is $${M.marketCap.min}M–$${M.marketCap.max}M.`, '');
L.push(`## Funnel`, '', `| step | companies |`, `|---|---|`, `| screenable (10-K filers, non-financial) | ${S.counts.screened} |`, `| with 5+ fiscal years filed by ${asOf} | ${S.counts.enoughYears} |`, `| pass all five traits | ${S.counts.passAll} |`, `| …and inside the cap band and liquid (the quality list) | ${S.counts.inBand} |`, `| pass but below the liquidity floor | ${S.counts.illiquidPassers} |`, `| four passes, one trait not applicable (near-miss) | ${S.counts.nearMiss} |`, '');
L.push(guard === 'read' ? `**Taken out before screening — the ticker now belongs to another filer on SEC's list (${passed.length}${passed.length ? `; ${passed.filter(p => p.screenable).length} of them screenable` : ''}):** ${passed.map(p => `${p.ticker} (${p.name}; SEC ${p.cik} → ${p.to})`).join(', ') || 'none'}. Such a company has been bought, has given up its symbol, or has changed its SEC number and has not been read and entered in \`compounder/data/us/renumbered.json\`; until it is, the prices on file under the symbol are not taken to be its own.` : guard === 'not read' || guard === 'too many' ? `**The ticker guard did not run:** SEC's ticker list ${guard === 'too many' ? 'disagreed with the universe on more than 25 tickers and was not trusted' : 'could not be read'}, so no company was taken out for a ticker that has passed to another filer.` : '', '');
if (kept.length) L.push(`**Kept — the same company under a new SEC number, read on EDGAR and entered by hand (${kept.length}):** ${kept.map(p => `${p.ticker} (${p.name}; SEC ${p.cik} → ${p.to})`).join(', ')}. Its shares became the new company's one for one and trade under the same symbol, so the prices on file are its own (README, C4f).`, '');
if (carried.length) L.push(`**Carrying an earlier SEC number's fiscal years (${carried.length}):** ${carried.map(c => `${c.ticker || '—'} (SEC ${c.from} → ${c.cik}: ${c.years} fiscal years${c.figures ? ` and ${c.figures} figures first reported under the earlier number` : ''}${c.form ? '; no annual report under the new number yet, so its form is the earlier number\'s' : ''})`).join(', ')}. The same company, entered by hand in \`compounder/data/us/renumbered.json\`: each figure stands as first reported (README, C4f).`, '');
L.push(`Failed by trait (a company can fail several): ${Object.entries(S.counts.failedBy).map(([k, v]) => `${k} ${v}`).join(', ')}.`, `Not applicable by trait: ${Object.entries(S.counts.naBy).map(([k, v]) => `${k} ${v}`).join(', ')}.`, '');
L.push(`## Quality list (${S.quality.length})`, '', `| # | ticker | company | industry | ROCE med | GM | 5y rev CAGR | shares 5y | OCF/NI | net debt/EBITDA | cap $M | latest FY |${mom ? ' 6m mom | off high | moving |' : ''}`, `|---|---|---|---|---|---|---|---|---|---|---|---|${mom ? '---|---|---|' : ''}`);
const tl = t => `[${t}](https://stockanalysis.com/stocks/${String(t).toLowerCase().replace(/\./g, '-')}/)`;   // out-link to a live quote page
for (const r of S.quality) L.push(`| ${r.rank} | ${tl(r.ticker)} | ${r.name} | ${r.sicDesc || ''} | ${r.traits.roce.value}% | ${r.traits.grossMargin.value}% | ${r.traits.growth.value}% | ${r.traits.growth.dilution >= 0 ? '+' : ''}${r.traits.growth.dilution}% | ${r.traits.cashConversion.value} | ${r.traits.leverage.value === 0 ? 'net cash' : r.traits.leverage.value} | ${r.cap != null ? r.cap : '—'} | ${r.latest} |${mom ? ` ${r.momentum.ret6 != null ? r.momentum.ret6 + '%' : '—'} | ${r.momentum.offHigh != null ? r.momentum.offHigh + '%' : '—'} | ${r.moving ? '**yes**' : r.momentum.eligible ? 'no' : (r.momentum.why || '—')} |` : ''}`);
if (mom) L.push('', `## Quality AND momentum (${mom.intersection.length})`, '', `Gate: Russell 2000 ${mom.gate.open === true ? 'above' : mom.gate.open === false ? 'below' : 'n/a vs'} its ${mom.gate.n}-day average${mom.gate.index != null ? ` (${mom.gate.index.toFixed(0)} vs ${mom.gate.sma.toFixed(0)})` : ''} on ${mom.date}. "Moving" = momentum-eligible (turnover ≥ $${M.minAvgDailyDollarVolume}M, within ${screen.momentumOverlay.maxOffHigh}% of its 52-week high) and ranked in the top half of the quality list on 6-month return skipping the last month, with the gate open. This is the only list that is meant to trigger an alert.`, '', mom.intersection.length ? mom.intersection.join(', ') : (mom.gate.open === false ? 'none: the gate is closed' : 'none'), '');
L.push('', `## Near-misses: four passes, one trait not applicable (${S.nearMiss.length})`, '', `These fail the "all five" rule only because one trait cannot be computed, mostly gross margin for businesses with no cost-of-revenue line. The rule decision is open (SCREEN.md).`, '', `| ticker | company | industry | not applicable | why |`, `|---|---|---|---|---|`);
for (const r of S.nearMiss.slice(0, 60)) L.push(`| ${tl(r.ticker)} | ${r.name} | ${r.sicDesc || ''} | ${r.na[0]} | ${r.traits[r.na[0]].why} |`);
const oob = S.universe.filter(r => r.ok && r.inBand === false);
L.push('', `## Pass all five but outside the cap band (${oob.length})`, '', oob.map(r => `${r.ticker} ($${r.cap}M)`).join(', ') || 'none', '');
const ill = S.universe.filter(r => r.ok && r.inBand !== false && r.illiquid === true);
if (bars) L.push(`## Pass all five but below the liquidity floor (${ill.length})`, '', ill.map(r => `${r.ticker} ($${r.avgTurnover}M/day)`).join(', ') || 'none', '');
// Sensitivity: how many names each threshold set yields. The backtest decides which set is right; this only shows how binding each rule is.
const variants = [
  [`v${screen.version} as written`, {}],
  ['v0.1 strict: ROCE 15 in 4/5 floor 10, GM 2 pts, CAGR 12', s => { s.traits.roce.threshold = 15; s.traits.roce.floor = 10; s.traits.grossMargin.maxDropFromHighPts = 2; s.traits.growthWithoutDilution.minRevenueCagr = 12; }],
  ['relaxed: ROCE 12 in 3/5 floor 8, GM 4 pts, CAGR 8', s => { s.traits.roce.threshold = 12; s.traits.roce.minYearsPassing = 3; s.traits.roce.floor = 8; s.traits.growthWithoutDilution.minRevenueCagr = 8; s.traits.grossMargin.maxDropFromHighPts = 4; }],
  ['ROCE only at v0.1 (15 in 4/5, floor 10)', s => { s.traits.roce.threshold = 15; s.traits.roce.floor = 10; }],
  ['CAGR only at v0.1 (12)', s => { s.traits.growthWithoutDilution.minRevenueCagr = 12; }],
  ['gross margin only at v0.1 (2 pts)', s => { s.traits.grossMargin.maxDropFromHighPts = 2; }],
];
L.push(`## Sensitivity of the thresholds`, '', `| thresholds | pass all five | in cap band | near-miss |`, `|---|---|---|---|`);
for (const [name, mod] of variants) { const s2 = JSON.parse(JSON.stringify(screen)); if (typeof mod === 'function') mod(s2); const S2 = C.screenAt({ universe, facts }, s2, asOf, market, prices); L.push(`| ${name} | ${S2.counts.passAll} | ${S2.counts.inBand} | ${S2.counts.nearMiss} |`); }
L.push('', `Per-trait pass rates where the trait is computable: ${['roce', 'grossMargin', 'growth', 'cashConversion', 'leverage'].map(k => { const app = S.universe.filter(r => !r.reason && r.traits[k].pass != null); return `${k} ${Math.round(100 * app.filter(r => r.traits[k].pass).length / app.length)}% of ${app.length}`; }).join('; ')}.`, '');
L.push(`## How to read this`, '', `Every number is as first reported in the 10-K that covered that year (point-in-time), not as later restated. ROCE = operating income / (total assets − current liabilities); the rule is 4 of 5 years ≥ ${screen.traits.roce.threshold}% and no year under ${screen.traits.roce.floor}%. Gross margin must be within ${screen.traits.grossMargin.maxDropFromHighPts} points of its 5-year high. Revenue CAGR ≥ ${screen.traits.growthWithoutDilution.minRevenueCagr}% with diluted shares up ≤ ${screen.traits.growthWithoutDilution.maxShareCountGrowth}%. 3-year OCF / net income ≥ ${screen.traits.cashConversion.minRatio}. Net debt / EBITDA ≤ ${screen.traits.leverage.maxNetDebtToEbitda} (net cash passes). Rank = sum of the five per-trait ranks, no weights. None of this has been backtested yet; see SCREEN.md for the pass criteria it must meet.`);
await fs.mkdir(path.join(ROOT, 'reports'), { recursive: true });
await fs.writeFile(path.join(ROOT, 'reports', `compounder-${market}-${asOf}.md`), L.join('\n'));
console.log(C.digest(S, 40));
console.log(`\nwrote compounder/data/${market}/${isToday ? 'screen-latest.json' : 'screen-' + asOf + '.json'} and reports/compounder-${market}-${asOf}.md`);
