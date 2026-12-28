/* Self-test: node scripts/test.mjs  (engine rules + a synthetic end-to-end backtest) */
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const E = require(path.join(ROOT, 'engine.js')); const M = require(path.join(ROOT, 'momentum.js'));
let fails = 0; const assert = (c, m) => { if (!c) { fails++; console.error('FAIL:', m); } else console.log('ok  ', m); };

// 1. NSE API payload (shape served by /api/NextApi/apiClient/marketWatchApi?functionName=getIndicesData)
const api = { data: { timestamp: '16-Oct-2026 16:00:00', marketStatus: { marketStatus: 'Closed' }, data: [
  { priority: 1, symbol: 'NIFTY 50', open: 23065.1, dayHigh: 23149.85, dayLow: 22913.8, previousClose: 22997.35, lastPrice: 23106.5, change: 109.15, pChange: 0.47, totalTradedVolume: 299922266, totalTradedValue: 300481157847.69, yearHigh: 26373.2, yearLow: 22179.9, perChange30d: -0.48, lastUpdateTime: '2026-10-16 15:30:14' },
  { priority: 0, symbol: 'BHARTIARTL', open: 1866, dayHigh: 1909.7, dayLow: 1857.7, previousClose: 1854, lastPrice: 1898, change: 44, pChange: 2.37, totalTradedVolume: 19257193, totalTradedValue: 36437690306.88, yearHigh: 2174.5, yearLow: 1726.3, perChange30d: 2.89, lastUpdateTime: '2026-10-16 15:30:01' },
  { priority: 0, symbol: 'KOTAKBANK', open: 448.7, dayHigh: 450.85, dayLow: 444, previousClose: 447.95, lastPrice: 450.3, change: 2.35, pChange: 0.52, totalTradedVolume: 4411576, totalTradedValue: 1969900000, yearHigh: 453.2, yearLow: 345.5, perChange30d: 8.58, lastUpdateTime: '2026-10-16 15:30:01' },
] } };
assert(E.rowsFromNseApi({ data: api.data.data }).length === 3, 'flat payload shape also accepted');
const rows = E.rowsFromNseApi(api); assert(rows.length === 3 && rows[0].isIndex, 'api rows parsed, index flagged');
assert(Math.abs(rows[1].val - 3643.77) < 0.01, 'traded value converted to ₹ crore');
const doc = E.toSnapshotDoc(rows, '2026-10-16', '15:30', 'nse-api'); assert(doc.count === 2 && doc.index.name === 'NIFTY 50', 'snapshot doc built');

// 2. engine on a lone snapshot (no history → fallback rules)
const res = E.buildSignals([doc], E.DEFAULTS, {});
const kb = res.signals.find(s => s.sym === 'KOTAKBANK');
assert(kb && kb.kind === 'alert' && kb.setup === '52W breakout', 'KOTAKBANK flagged as 52W breakout alert');
assert(kb.entry === 454.55 && kb.stop === 443.2 && kb.target === 477.25, `fallback levels ${kb.entry}/${kb.stop}/${kb.target} (2R)`);
assert(kb.size && kb.size.qty === 274 && kb.size.capped, 'sizing capped at 25% of capital');
assert(typeof kb.score === 'number' && Array.isArray(kb.reasons), 'score and reasons present');

// 3. history-aware path: synthetic bars with a trending stock, verify indicators + pullback detection
function synth(nSyms, nDays, seed = 7) {
  let x = seed; const rnd = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648;
  const dates = []; let d = new Date('2025-01-01'); while (dates.length < nDays) { if (d.getUTCDay() % 6) dates.push(d.toISOString().slice(0, 10)); d = new Date(d.getTime() + 86400000); }
  const symbols = {}; const idx = { name: 'NIFTY 50', o: [], h: [], l: [], c: [] }; let ic = 20000;
  for (let i = 0; i < nDays; i++) { const r = (rnd() - 0.5) * 0.02; const o = ic; ic = ic * (1 + r); idx.o.push(o); idx.c.push(ic); idx.h.push(Math.max(o, ic) * 1.004); idx.l.push(Math.min(o, ic) * 0.996); }
  for (let s = 0; s < nSyms; s++) { const drift = (s % 3 === 0 ? 0.0015 : s % 3 === 1 ? 0 : -0.001); const vol = 0.015 + (s % 5) * 0.004; let c = 100 + s * 7; const b = { o: [], h: [], l: [], c: [], v: [], t: [] };
    for (let i = 0; i < nDays; i++) { const o = c * (1 + (rnd() - 0.5) * 0.006); c = c * (1 + drift + (rnd() - 0.5) * 2 * vol); const h = Math.max(o, c) * (1 + rnd() * 0.01), l = Math.min(o, c) * (1 - rnd() * 0.01); const v = 1e5 * (0.5 + rnd() * (i % 17 === 0 ? 4 : 1));
      b.o.push(+o.toFixed(2)); b.h.push(+h.toFixed(2)); b.l.push(+l.toFixed(2)); b.c.push(+c.toFixed(2)); b.v.push(Math.round(v)); b.t.push(+(v * c / 1e7).toFixed(2)); }
    symbols['SYM' + s] = b; }
  return { year: 2025, dates, symbols, index: idx };
}
const hf = synth(60, 300); const bars = E.buildBars([hf], []);
const last = bars.dates.length - 1; const custom = {}; Object.keys(hf.symbols).forEach((s, i) => (custom[s] = 'Sector ' + (i % 6)));
const a = E.analyzeAt(bars, last, { custom });
const r0 = a.universe[0];
assert(r0.sma20 != null && r0.sma50 != null && r0.atr != null && r0.rsi != null && r0.rsPct != null, 'indicators computed from history');
assert(r0.h52 != null && r0.histDays >= 250, '52-week levels derived from bars');
assert(a.signals.every(s => s.score >= 0 && s.score <= 100), 'scores within 0–100');
// hand-check one indicator against a naive computation
const B = bars.sym.SYM3; const naive = B.c.slice(last - 19, last + 1).reduce((p, c) => p + c, 0) / 20; assert(Math.abs(E.indicators.sma(B.c, 20, last) - naive) < 1e-9, 'SMA20 matches naive mean');
// candles: construct an obvious bullish engulfing
const cb = { o: [100, 95], h: [101, 103], l: [94, 94.5], c: [95, 102], v: [1, 1], t: [1, 1] }; const cd = E.indicators.candles(cb, 1); assert(cd.bull.includes('bullish engulfing'), 'bullish engulfing detected');

// 3b. breakout trigger: the level is the 52-week high BEFORE today, so a close above it can actually fire
{ const n = 300; const dates = hf.dates.slice(0, n); const flat = { o: [], h: [], l: [], c: [], v: [], t: [] };
  for (let i = 0; i < n; i++) { const c = 100 + (i % 7) * 0.1; flat.o.push(c); flat.h.push(c + 0.5); flat.l.push(c - 0.5); flat.c.push(c); flat.v.push(1e5); flat.t.push(1); }
  const peak = 110; flat.h[200] = peak; flat.c[200] = 109; // prior 52-week high set 100 bars ago
  const brk = JSON.parse(JSON.stringify(flat)); brk.o[n - 1] = 108; brk.h[n - 1] = 112; brk.l[n - 1] = 107.5; brk.c[n - 1] = 111; // today closes above it
  const near = JSON.parse(JSON.stringify(flat)); near.o[n - 1] = 108; near.h[n - 1] = 109.5; near.l[n - 1] = 107.5; near.c[n - 1] = 109; // today stays below it
  const far = JSON.parse(JSON.stringify(flat)); far.o[n - 1] = 112; far.h[n - 1] = 118; far.l[n - 1] = 111; far.c[n - 1] = 117; // >4% through: extended
  const b2 = E.buildBars([{ year: 2025, dates, symbols: { BRK: brk, NEAR: near, FAR: far, FILL: flat }, index: null }], []);
  const a2 = E.analyzeAt(b2, n - 1, { custom: { BRK: 'X', NEAR: 'X', FAR: 'X', FILL: 'X' } });
  const g = sym => a2.signals.find(s => s.sym === sym);
  assert(g('BRK') && g('BRK').row.priorHi === peak && g('BRK').level === peak, 'breakout level is the prior 52-week high, not today\'s high');
  assert(g('BRK').kind === 'act' && g('BRK').setup === '52W breakout', 'close above the prior high fires as an order for tomorrow');
  assert(g('NEAR').kind === 'alert' && /Close above/.test(g('NEAR').trigger), 'close below the prior high stays an alert');
  assert(g('FAR').kind === 'alert' && /Extended/.test(g('FAR').trigger), 'close >4% through the level is extended, not an order'); }

// 3c. index guard: a snapshot whose index is a different index must not be spliced into the history series
{ const h = { year: 2026, dates: ['2026-10-14', '2026-10-15'], symbols: { A: { o: [1, 1], h: [1, 1], l: [1, 1], c: [1, 1], v: [1, 1], t: [1, 1] } }, index: { name: 'NIFTY 50', o: [100, 101], h: [100, 101], l: [100, 101], c: [100, 101] } };
  const s500 = { date: '2026-10-16', time: '16:00', rows: { A: [1, 1, 1, 1, 1, 0, 0, 1, 1, null, null, null] }, index: { name: 'NIFTY 500', ltp: 90, pct: 0.4, open: 90, high: 90, low: 90 } };
  const s50 = { date: '2026-10-19', time: '16:00', rows: { A: [1, 1, 1, 1, 1, 0, 0, 1, 1, null, null, null] }, index: { name: 'NIFTY 50', ltp: 102, pct: 1, open: 102, high: 102, low: 102 } };
  const b = E.buildBars([h], [s500, s50]);
  assert(b.index.c.join() === '100,101,,102', 'buildBars keeps a NIFTY 500 close out of the NIFTY 50 series but accepts a NIFTY 50 one');
  assert(b.extras['2026-10-16'].__index.pct === 0.4, 'the snapshot\'s own daily % is still available for the regime');
  const hh = JSON.parse(JSON.stringify(h)); E.appendSnapshotToHistory(hh, s500); E.appendSnapshotToHistory(hh, s50);
  assert(hh.index.c.join() === '100,101,,102' && hh.symbols.A.c.length === 4, 'appendSnapshotToHistory applies the same guard and keeps arrays aligned'); }

// 3d. momentum engine on the synthetic history: ranks, gate, sector cap, simulation
{ const sel = M.selectAt(bars, last, { topN: 5, maxPerSector: 2 }, custom);
  assert(sel.ranked.length > 0 && sel.ranked.every((r, k) => k === 0 || r.score <= sel.ranked[k - 1].score), 'momentum ranking is sorted by score');
  assert(sel.picks.length === 5 && Object.values(sel.picks.reduce((m, r) => (m[r.sector] = (m[r.sector] || 0) + 1, m), {})).every(n => n <= 2), 'top-N respects the per-sector cap');
  assert(sel.gate.open != null && sel.gate.source === 'index', 'regime gate computed from index bars');
  const noIdx = { dates: bars.dates, sym: bars.sym, index: null, extras: {} }; const g = M.gateAt(noIdx, last, M.DEFAULTS); assert(g.source === 'breadth' && typeof g.open === 'boolean', 'gate falls back to breadth without index bars');
  const sim = M.simulate(bars, { topN: 5 }, custom, { capital: 500000 }); const st = M.stats(sim);
  assert(sim.trades.length > 0 && sim.equity.length === bars.dates.length - sim.warmup, `momentum simulation ran (${sim.trades.length} trades, synthetic data — numbers are meaningless)`);
  assert(Math.abs(sim.equity[sim.equity.length - 1].value - st.final) < 1 && st.maxDrawdown >= 0 && st.maxDrawdown <= 1, 'momentum stats consistent with the equity curve');
  assert(/MOMENTUM/.test(M.digest(sel, E.fmt)), 'momentum digest renders');
  // compound option (6 Nov 2026 finding: fixed slots leave profits idle). Fixed mode: no buy ever exceeds capital / topN.
  // Compound mode: same first rebalance, later buys sized from current equity. A longer series (500 days) is needed so that
  // some buys happen after equity has grown — on the 300-day series above the two modes are identical, which proves nothing.
  assert(sim.trades.every(t => (t.entry * t.qty) <= 500000 / 5 + 1e-6) && sim.equity.every(e => e.invested >= 0 && e.invested <= e.value + 1), 'fixed slots: every buy ≤ capital ÷ topN; invested never exceeds equity');
  const lb = E.buildBars([synth(60, 500)], []); const fxL = M.simulate(lb, { topN: 5 }, custom, { capital: 500000 }); const cmp = M.simulate(lb, { topN: 5, compound: true }, custom, { capital: 500000 }); const cst = M.stats(cmp);
  const firstDay = fxL.trades.reduce((d, t) => t.entryDate < d ? t.entryDate : d, '9999'); const firstSet = s => s.trades.filter(t => t.entryDate === firstDay).map(t => t.sym + ':' + t.qty).sort().join();
  assert(firstSet(fxL) === firstSet(cmp), 'compound: the first rebalance buys the same names in the same sizes (equity = capital before any trade)');
  const slotOk = cmp.trades.every(t => { const k = cmp.equity.findIndex(e => e.date === t.entryDate); const eqPrev = k > 0 ? cmp.equity[k - 1].value : 500000; return t.entry * t.qty <= eqPrev * 1.5 / 5 + t.entry; });
  const bigger = cmp.trades.filter(t => t.entry * t.qty > 500000 / 5 + t.entry).length;   // a buy larger than the fixed slot by more than one share: impossible in fixed mode
  assert(slotOk && bigger > 0 && fxL.trades.every(t => t.entry * t.qty <= 500000 / 5 + 1e-6) && cst.final !== M.stats(fxL).final && cst.atWork > 0 && cst.atWork <= 1, `compound: ${bigger} buy(s) larger than the fixed slot and a different end value (fixed ₹${M.stats(fxL).final}, reinvested ₹${cst.final}, synthetic)`); }

// 3d2. momentum health (28 Dec 2026, MOMENTUM-HEALTH.md): the label is a function of the closes and the rank, and nothing reads it
{ const D = Array.from({ length: 320 }, (_, k) => 'd' + String(k).padStart(3, '0')); const mk = f => ({ c: D.map((_, k) => +f(k).toFixed(2)), t: D.map(() => 10) }); const i = D.length - 1;
  const hb = { dates: D, sym: { UP: mk(k => 100 + k * 0.3), RUN: mk(k => k < 290 ? 100 + k * 0.1 : (100 + 29) * Math.pow(1.02, k - 289)), DROP: mk(k => k < 300 ? 100 + k * 0.3 : 190 * (1 - (k - 299) * 0.009)), STALL: mk(k => k < 290 ? 100 + k * 0.3 : 187 - (k - 289) * 0.02) } };
  const up = M.healthOf(hb, i, 'UP', { rank: 3, rankBefore: 3 }), run = M.healthOf(hb, i, 'RUN', { rank: 1, rankBefore: 2 }), drop = M.healthOf(hb, i, 'DROP', { rank: 4, rankBefore: 4 }), stall = M.healthOf(hb, i, 'STALL', { rank: 6, rankBefore: 6 });
  assert(up.state === 'intact' && !up.why.length && !up.stretched && run.state === 'intact' && run.stretched && run.above50 >= 25, 'momentum health: a steady riser is intact; a name 25% or more above its 50-session average is tagged stretched, which is a tag and not a colour');
  assert(drop.state === 'breaking' && drop.offHigh >= 15 && /below its high/.test(drop.why.join()) && stall.state === 'slowing' && stall.why.length >= 2 && stall.offHigh < 10, `momentum health: 15% or more below the high is breaking; two of the slowing measures make slowing (${stall.why.join('; ')})`);
  const gone = M.healthOf(hb, i, 'UP', { rank: null, rankBefore: 3 }), near = M.healthOf(hb, i, 'UP', { rank: 27, rankBefore: 12 }), fell = M.healthOf(hb, i, 'UP', { rank: 9, rankBefore: 3 });
  assert(gone.state === 'breaking' && /no longer on the ranked list/.test(gone.why.join()) && near.state === 'breaking' && /rank 27/.test(near.why.join()) && fell.state === 'intact' && fell.why.length === 1 && /down 6 places/.test(fell.why[0]),
    'momentum health: a name off the ranked list, or within 5 places of the sell line, is breaking; a fall of 5 or more places alone is one slowing measure, noted but not enough');
  hb.sym.UP.t[i - 2] = 20; hb.sym.UP.c[i - 2] = hb.sym.UP.c[i - 3] * 0.975; hb.sym.UP.t[i - 5] = 20; hb.sym.UP.c[i - 5] = hb.sym.UP.c[i - 6] * 0.975;
  assert(M.healthOf(hb, i, 'UP', { rank: 3, rankBefore: 3 }).heavy === 2, 'momentum health: a heavy fall is a day down 2% or more on at least 1.5 times the usual turnover');
  // on the synthetic history: every ranked name gets a label, and a name knocked more than 20% off its high today is listed as having left, with why
  const sel0 = M.withHealth(bars, last, M.selectAt(bars, last, { topN: 5, maxPerSector: 2 }, custom), custom); const victim = sel0.picks[0].sym;
  const cut = { dates: bars.dates, index: bars.index, sym: Object.assign({}, bars.sym, { [victim]: Object.assign({}, bars.sym[victim], { c: bars.sym[victim].c.map((x, k) => k === last ? x * 0.7 : x) }) }) };
  const sel1 = M.withHealth(cut, last, M.selectAt(cut, last, { topN: 5, maxPerSector: 2 }, custom), custom); const L = sel1.left.find(x => x.sym === victim);
  assert(sel0.ranked.every(r => r.health && ['intact', 'slowing', 'breaking'].includes(r.health.state)) && !sel0.left.some(x => sel0.picks.some(p => p.sym === x.sym)) && L && /off its high/.test(L.why) && L.health.state === 'breaking' && L.rank == null && L.lastOn === bars.dates[last - 1] && !sel1.picks.some(p => p.sym === victim),
    `momentum health: every ranked name carries a label, and a name that fell off the list today is still listed — "${L && L.why}", last on the list the session before`);
  // the ten-year test's own arithmetic, on the synthetic history: the parts add up and the reading is a function of the numbers
  const BH = await import('./backtest-momentum-health.mjs'); const K = BH.rankings(bars, { topN: 5, maxPerSector: 2 }, custom, null); const ND = BH.nameDays(bars, K);
  const sim = M.simulate(bars, { topN: 5, maxPerSector: 2 }, custom, { cache: K.cache }); const TC = BH.tradeColours(bars, K, sim.trades); const X = BH.reading(ND, TC);
  assert(ND.list.all.n > 0 && ND.list.all.n === BH.STATES.reduce((s, k) => s + ND.list[k].n, 0) && ND.list.all.n === ND.list.stretched.n + ND.list.notStretched.n && ND.zone.all.n >= ND.list.all.n && TC.trades === sim.trades.filter(t => t.reason !== 'end of data').length && typeof X.warning === 'boolean' && X.warning === (X.c1 && X.c2 && X.c3),
    `momentum health test: every name-day has one colour, the list is inside the top-${K.P.holdRank} zone, every closed trade is read, and the verdict is the three written conditions together (${ND.list.all.n} name-days, ${TC.trades} trades, synthetic — the numbers mean nothing)`);
  const src = await fs.readFile(path.join(ROOT, 'momentum.js'), 'utf8'); const body = src.slice(src.indexOf('function simulate('), src.indexOf('function stats('));
  assert(!/healthOf|HEALTH|\.health\b/.test(body) && !/healthOf|\.health\b/.test(src.slice(src.indexOf('function rankAt('), src.indexOf('function simulate('))), 'momentum health: no rule reads the label — the ranking and the simulation do not mention it'); }

// 3e. momentum refinements (13 Nov 2026, reports/momentum-hypotheses-2026-11-13.md): refill at the close, volatility-scaled sizing. Both ON by default since the
// owner's decision of 13 Nov 2026; the 12 Nov rules are refill: 'rebalance', volScale: false and must still reproduce.
{ const lb = E.buildBars([synth(60, 500)], []); const key = t => [t.sym, t.entryDate, t.exitDate, t.qty].join('|'); const OFF = { refill: 'rebalance', volScale: false };
  assert(M.DEFAULTS.refill === 'close' && M.DEFAULTS.volScale === true, 'defaults: both switches on (owner, 13 Nov 2026)');
  const base = M.simulate(lb, { topN: 5, ...OFF }, custom, { capital: 500000 }); const bst = M.stats(base);
  assert(base.trades.every(t => t.fill === 'rebalance' && t.size === 'full') && bst.refills === 0 && bst.halfSized === 0 && bst.volHighDays === null, 'switches off (12 Nov rules): every buy is a full-size rebalance buy; no refills, no half sizes, no volatility flag in the curve');
  const rf = M.simulate(lb, { topN: 5, refill: 'close', volScale: false }, custom, { capital: 500000 }); const rst = M.stats(rf); const rebDays = new Set(); for (let i = base.warmup; i < lb.dates.length; i += M.DEFAULTS.rebalance) rebDays.add(lb.dates[i]);
  const refills = rf.trades.filter(t => t.fill === 'refill'); const gateOn = Object.fromEntries(rf.equity.map(e => [e.date, e.gate]));
  assert(refills.length > 0 && rst.refills === refills.length && refills.every(t => !rebDays.has(t.entryDate) && gateOn[t.entryDate] !== false) && rf.trades.filter(t => t.fill === 'rebalance').every(t => rebDays.has(t.entryDate)), `refill=close: ${refills.length} refill buys, none on a rebalance day or with the gate closed; rebalance buys only on rebalance days`);
  assert(rf.equity.every(e => e.positions <= 5) && rf.equity.filter(e => e.gate && e.positions < 5).length <= base.equity.filter(e => e.gate && e.positions < 5).length, 'refill=close: never more than topN names; fewer gate-open days with a short book than at the defaults');
  const closedOn = {}; for (const t of rf.trades) (closedOn[t.exitDate] = closedOn[t.exitDate] || []).push(t.sym);
  assert(refills.every(t => !(closedOn[t.entryDate] || []).includes(t.sym)), 'refill=close: a name closed at a close is not bought back at the same close');
  const flags = M.volFlags(lb, M.DEFAULTS); const k = 400; const sf = synth(60, 500); const sl = a => a.slice(0, k + 1);
  const cut = E.buildBars([{ year: sf.year, dates: sl(sf.dates), symbols: Object.fromEntries(Object.entries(sf.symbols).map(([s, b]) => [s, Object.fromEntries(Object.entries(b).map(([q, a]) => [q, sl(a)]))])), index: { name: sf.index.name, o: sl(sf.index.o), h: sl(sf.index.h), l: sl(sf.index.l), c: sl(sf.index.c) } }], []);
  const cutFlags = M.volFlags(cut, M.DEFAULTS);
  assert(flags.slice(0, 20 + 250 - 1).every(f => f === null) && flags.slice(20 + 250 - 1).every(f => typeof f === 'boolean') && flags.some(f => f) && flags.some(f => f === false) && cutFlags.every((f, i) => f === flags[i]), 'volFlags: null until 20 + 250 bars exist, then boolean, both values occur; flags up to bar k are the same when the series is cut at k (no look-ahead)');
  const vs = M.simulate(lb, { topN: 5, volScale: true, refill: 'rebalance' }, custom, { capital: 500000 }); const vst = M.stats(vs); const halves = vs.trades.filter(t => t.size === 'half'); const flagOn = Object.fromEntries(lb.dates.map((d, i) => [d, flags[i]]));
  assert(halves.length > 0 && vst.halfSized === halves.length && halves.every(t => flagOn[t.entryDate] === true && t.entry * t.qty <= 500000 / 5 / 2 + 1e-6) && vs.trades.filter(t => t.size === 'full').every(t => flagOn[t.entryDate] !== true) && vst.volHighDays > 0 && vst.volHighDays < 1 && vs.equity.every(e => e.volHigh === flagOn[e.date]), `volScale: ${halves.length} half-size buys, each on a flagged day and ≤ half the slot; full-size buys only on unflagged days; the curve carries the flag`);
  const noIdx = { dates: lb.dates, sym: lb.sym, index: null, extras: {} }; assert(M.volFlags(noIdx, M.DEFAULTS).every(f => f === null) && M.simulate(noIdx, { topN: 5, volScale: true, refill: 'rebalance' }, custom, { capital: 500000 }).trades.every(t => t.size === 'full'), 'volScale without index bars: no flag, every buy full size');
  // windowed run (13 Nov 2026 fix): positions open at --to are closed at the last bar inside the window, not at the end of the whole history
  const to = lb.dates[300]; const win = M.simulate(lb, { topN: 5 }, custom, { capital: 500000, to }); const eod = win.trades.filter(t => t.reason === 'end of data');
  const lastEq = win.equity[win.equity.length - 1]; const exitCost = lastEq.invested * M.DEFAULTS.costBps / 2 / 10000;   // the curve marks open names at the close; closing them pays half the round trip
  assert(win.trades.every(t => t.exitDate <= to) && eod.length > 0 && eod.every(t => t.exitDate === to) && Math.abs(lastEq.value - exitCost - (500000 + win.trades.reduce((p, t) => p + t.pnl, 0))) < eod.length + 2, `windowed run: ${eod.length} end-of-data exits on ${to}, none after it; trade P&L sums to the last equity point less the exit cost`); }

// 3f. paper book (13 Nov 2026): the engine's rules replayed from a start date, beside the index funds; the same function feeds the job, the digest and the site
{ const lb = E.buildBars([synth(60, 500)], []); const D = lb.dates; const from = D[300]; const today = D[D.length - 1];
  const bm = { 'TEST MOMENTUM 50': Object.fromEntries(D.slice(290).map((d, k) => [d, 1000 + k * 2])), 'TEST EMPTY': {} };
  const pb = M.paperBook(lb, {}, custom, { from, capital: 500000, benchmarks: bm }); const sim = M.simulate(lb, { compound: true }, custom, { from, capital: 500000, stale: 20 });
  assert(pb && pb.from === from && pb.to === today && pb.capital === 500000 && pb.params.compound === true && pb.params.refill === 'close' && pb.params.volScale === true && pb.days === sim.equity.length && pb.value === sim.equity[sim.equity.length - 1].value, `paperBook: runs the defaults (both switches on, reinvested) from ${from} to ${today}; value equals the simulation's last equity point`);
  const held = sim.trades.filter(t => t.reason === 'end of data').map(t => t.sym).sort();
  assert(pb.positions.map(p => p.sym).join() === held.join() && pb.positions.every(p => p.stop === +(p.peak * 0.8).toFixed(2) && p.last > p.stop && p.qty > 0 && lb.sym[p.sym].c[D.length - 1] === p.last), `paperBook: ${pb.positions.length} holdings = the names still open at the end, each with stop = peak × 0.8, LTP above it`);
  assert(pb.buys.every(b => b.price > 0 && b.qty > 0) && pb.sells.every(x => x.reason !== 'end of data') && typeof pb.nextRebalanceIn === 'number' && pb.nextRebalanceIn >= 0 && pb.nextRebalanceIn < 21 && pb.gate && (pb.volHigh === null || typeof pb.volHigh === 'boolean') && pb.slot > 0, 'paperBook: today\'s buys / sells, next rebalance, gate, volatility flag and slot are all present');
  const b50 = pb.benchmarks.find(b => b.name === 'NIFTY 50'), bt = pb.benchmarks.find(b => b.name === 'TEST MOMENTUM 50'), be = pb.benchmarks.find(b => b.name === 'TEST EMPTY');
  assert(b50 && b50.from === from && Math.abs(b50.ret - (lb.index.c[D.length - 1] / lb.index.c[300] - 1)) < 1e-12 && bt && bt.from === from && Math.abs(bt.ret - ((1000 + (D.length - 1 - 290) * 2) / (1000 + 10 * 2) - 1)) < 1e-12 && bt.stale === false && be && be.missing === true, 'paperBook: NIFTY 50 from the bars and a saved index series are both measured from the book\'s first day; a series with no closes is reported missing, not zero');
  const txt = M.paperDigest(pb, E.fmt);
  assert(/^PAPER BOOK — /.test(txt) && txt.includes(`since ${from}`) && txt.includes('TEST MOMENTUM 50') && !txt.includes('TEST EMPTY') && /gate (OPEN|CLOSED|n\/a)/.test(txt) && /next rebalance in \d+ bar/.test(txt) && (pb.positions.length ? /holding .*\(hold unless a close is below the stop\)/.test(txt) : true), 'paperDigest: header with the fund comparison, the gate / size / rebalance line, and the holdings line');
  assert(M.paperBook(lb, {}, custom, { from: '2099-01-01', capital: 500000 }) === null && M.paperBook(lb, {}, custom, { capital: 500000 }) === null && M.paperDigest(null) === null, 'paperBook: null before the start date exists or without one; paperDigest(null) is null');
  const full = E.digest(E.analyzeLatest([synth(60, 300)], [], E.DEFAULTS, custom), E.DEFAULTS, { momentum: 'MOMENTUM test', paper: txt, reminders: null });
  assert(full.indexOf('MOMENTUM test') < full.indexOf('PAPER BOOK') && full.indexOf('PAPER BOOK') < full.indexOf('SWING'), 'digest: the paper book block follows the momentum list and precedes the swing setups');
  const long = Array.from({ length: 12 }, (_, k) => `BLOCK ${k}\n` + 'x'.repeat(600)).join('\n\n'); const parts = E.chunks(long, 2000);
  assert(parts.length > 1 && parts.every(p => p.length <= 2000) && parts.join('\n\n') === long && parts.every(p => /^BLOCK \d+\n/.test(p)) && E.chunks('short').length === 1 && E.chunks('short')[0] === 'short', `chunks: a ${long.length}-character digest splits into ${parts.length} messages at blank lines, each under the cap, nothing lost; a short one is one message`); }


// 3f-2. the twenty-one paper books (A21, 23 Nov 2026): the same rules started on 21 consecutive sessions, book 1 unchanged, each read against the
// fund over its own days; the reading rule (reports/momentum-books-reading-rule-2026-11-23.md) as a function of the numbers
{ const lb = E.buildBars([synth(60, 500)], []); const D = lb.dates; const b = 340; const from = D[b]; const L = D.length - 1; const fundName = 'TEST MOMENTUM 50';   // the synthetic gate is open from bar 336 to 398, so every book buys on its first day
  const fund = Object.fromEntries(D.slice(290).map((d, k) => [d, 1000 + k * 2 - (k % 9 === 0 ? 40 : 0)])); const bm = { [fundName]: fund, 'TEST EMPTY': {} };
  const opt = { from, capital: 500000, benchmarks: bm, books: 21, fund: fundName };
  const B = M.paperBooks(lb, {}, custom, opt); const one = M.paperBook(lb, {}, custom, { from, capital: 500000, benchmarks: bm });
  assert(B && B.n === 21 && B.started === 21 && B.pending === 0 && B.frozen === false && B.list.length === 21 && B.rows.length === 21 && JSON.stringify(B.list[0]) === JSON.stringify(one), 'paperBooks: 21 books; book 1 is the paper book itself, to the last field');
  assert(B.rows.every((r, k) => r.k === k + 1 && r.from === D[b + k] && r.days === L - b - k + 1) && B.starts.join() === D.slice(b, b + 21).join() && B.from === from && B.to === D[L], 'paperBooks: book k starts at the close of the k-th session on or after `from`, one a day');
  const alone = [1, 7, 20].map(k => M.paperBook(lb, {}, custom, { from: D[b + k], capital: 500000, benchmarks: bm }));
  assert(alone.every((pb, j) => JSON.stringify(pb) === JSON.stringify(B.list[[1, 7, 20][j]])), 'paperBooks: a book replayed alone, without the shared ranking, is the same book (books 2, 8 and 21)');
  assert(new Set(B.rows.map(r => r.value)).size > 1, 'paperBooks: the start day changes the result on the same rules — the reason there are twenty-one');
  const fr = k => fund[D[L]] / fund[D[b + k]] - 1; const mdd = k => { let pk = -Infinity, dd = 0; for (const d of D.slice(b + k)) { pk = Math.max(pk, fund[d]); dd = Math.max(dd, (pk - fund[d]) / pk); } return dd; };
  assert(B.fund === fundName && B.measured === 21 && B.inexact.length === 0 && B.rows.every((r, k) => r.fundExact && Math.abs(r.fundRet - fr(k)) < 1e-12 && Math.abs(r.gap - (r.ret - fr(k))) < 1e-12 && r.ahead === (r.gap > 0) && Math.abs(r.fundDrawdown - mdd(k)) < 1e-12 && Math.abs(r.ddGap - (mdd(k) - r.maxDrawdown)) < 1e-12),
    'paperBooks: each book against the fund over its own days — return, gap, and both drawdowns from the daily closes');
  const med = a => { const x = [...a].sort((p, q) => p - q); return x.length % 2 ? x[(x.length - 1) / 2] : (x[x.length / 2 - 1] + x[x.length / 2]) / 2; };
  assert(Math.abs(B.G - med(B.rows.map(r => r.gap))) < 1e-15 && B.A === B.rows.filter(r => r.gap > 0).length && Math.abs(B.D - med(B.rows.map(r => r.ddGap))) < 1e-15 && B.L === B.rows.filter(r => r.ddGap > 0).length && B.ret.median === med(B.rows.map(r => r.ret)) && B.ret.min === Math.min(...B.rows.map(r => r.ret)) && B.ret.max === Math.max(...B.rows.map(r => r.ret)) && B.gap.min <= B.G && B.G <= B.gap.max,
    `paperBooks: G = median gap, A = books ahead (${B.A} of 21), D and L the same for drawdown, median and range of the returns`);
  // the reading day: six calendar months after the last book starts; the reading exists once all 21 are measured, `due` says whether its day has come
  const six = d => { const t = new Date(d + 'T00:00:00Z'); t.setUTCMonth(t.getUTCMonth() + 6); return t.toISOString().slice(0, 10); };
  assert(B.readingFrom === six(D[b + 20]) && B.due === (D[L] >= B.readingFrom) && B.due === true && B.reading && ['ahead', 'level', 'behind'].includes(B.reading.ret) && B.reading.need === 14, `paperBooks: reading from ${B.readingFrom} (six months after book 21 starts), due on ${D[L]}; two books in three of 21 = 14`);
  const early = M.paperBooks(E.clipBars(lb, D[b + 40]), {}, custom, opt); assert(early.started === 21 && early.reading && early.due === false && JSON.stringify(early.rows[4]) !== JSON.stringify(B.rows[4]), 'paperBooks: before the reading day the rule can be applied but is not due');
  // books not yet started start by themselves; nothing is read until all exist
  const cut = M.paperBooks(E.clipBars(lb, D[b + 5]), {}, custom, opt); const line = M.booksLine(cut);
  assert(cut.started === 6 && cut.pending === 15 && cut.reading === null && cut.readingFrom === null && cut.due === false && cut.rows[5].from === D[b + 5] && cut.rows[5].days === 1 && cut.rows[5].ret < 0 && cut.rows[5].names > 0 && cut.rows[5].maxDrawdown === 0 && cut.rows[5].fundDrawdown === 0,
    'paperBooks: on the sixth day six books exist, fifteen are pending, no reading; a book on its first day is down by its buying costs');
  assert(/^• 21 BOOKS \(6 started, one a day\): median [+-]\d+\.\d%, [+-]\d+\.\d% to [+-]\d+\.\d% · ahead of TEST MOMENTUM 50, own days: \d of 6, median gap [+-]\d+\.\d pts$/.test(line) && line.length < 150 && /^• 21 BOOKS: median /.test(M.booksLine(B)), `booksLine: "${line}"`);
  const day1 = M.paperBooks(E.clipBars(lb, D[b]), {}, custom, opt); const txt1 = M.paperDigest(day1.list[0], E.fmt, day1), txt = M.paperDigest(cut.list[0], E.fmt, cut).split('\n');
  assert(day1.started === 1 && M.booksLine(day1) === null && txt1 === M.paperDigest(day1.list[0], E.fmt) && M.booksLine(null) === null && txt[1] === line && txt.filter(l => / BOOKS/.test(l)).length === 1 && /^PAPER BOOK — /.test(txt[0]) && /^• gate /.test(txt[2]) && txt.length === M.paperDigest(cut.list[0], E.fmt).split('\n').length + 1,
    'paperDigest: the books add exactly one line, under the header, once a second book exists; without them the block is what it was');
  assert(M.paperBooks(lb, {}, custom, { ...opt, from: '2099-01-01' }) === null && M.paperBooks(lb, {}, custom, { ...opt, from: undefined }) === null && M.paperBooks(lb, {}, custom, { ...opt, books: 1 }).started === 1 && M.paperBooks(lb, {}, custom, { from, capital: 500000 }).G === null, 'paperBooks: null before the first day or without one; books: 1 is the single book; no fund → no gap');
  // frozen start days: once in config.json they are used as written, so a session loaded later cannot move a book
  const starts = D.slice(b, b + 21); const fz = M.paperBooks(lb, {}, custom, { ...opt, starts }); const moved = starts.map((d, k) => k >= 10 ? D[b + 1 + k] : d); const mv = M.paperBooks(lb, {}, custom, { ...opt, starts: moved });
  assert(fz.frozen === true && JSON.stringify(fz.rows) === JSON.stringify(B.rows) && mv.rows[9].from === D[b + 9] && mv.rows[10].from === D[b + 11] && JSON.stringify(mv.rows[9]) === JSON.stringify(B.rows[9]) && JSON.stringify({ ...mv.rows[10], k: 0 }) === JSON.stringify({ ...B.rows[11], k: 0 }),
    'paperBooks: opts.starts fixes the start days — the same books when they are the counted days, and each book follows its own date when they are not');
  // a hole in the fund's series on a book's first day: measured from the next close, and said so
  const holed = { ...fund }; delete holed[D[b + 3]]; const hb = M.paperBooks(lb, {}, custom, { ...opt, benchmarks: { [fundName]: holed } });
  assert(hb.inexact.join() === '4' && hb.rows[3].fundExact === false && hb.rows[3].fundFrom === D[b + 4] && hb.rows[2].fundExact && hb.measured === 21, 'paperBooks: a fund close missing on a book\'s first day is flagged (inexact), not hidden');
  assert(M.seriesDrawdown({ a: 100, b: 120, c: 90, d: 130, e: 117 }, 'a', 'e') === 0.25 && M.seriesDrawdown({ a: 100, b: 120, c: 90 }, 'b', 'b') === 0 && M.seriesDrawdown({}, 'a', 'z') === null && M.seriesDrawdown({ a: 100, b: 120, c: 90, d: 130, e: 117 }, 'd', 'e') === 0.1, 'seriesDrawdown: the largest fall from a running peak between two dates');
  // the rule, on the numbers alone
  const S = (G, A, Dg, Lg, more) => M.booksReading({ n: 21, started: 21, measured: 21, G, A, D: Dg, L: Lg, ...more }); const R = M.READING;
  assert(R.gap === 0.01 && R.dd === 0.02 && R.months === 6 && S(0.012, 14, 0, 5).verdict === 'ahead' && S(0.01, 14, -0.05, 0).ret === 'ahead' && S(0.012, 13, 0, 5).ret === 'level' && S(0.0099, 21, 0, 5).ret === 'level' && S(0, 10, 0, 5).ret === 'level' && S(-0.0001, 10, 0, 5).ret === 'behind',
    'booksReading: ahead = median gap ≥ +1.0 point and 14 of 21 ahead; below zero = behind; everything between = level');
  assert(S(0.002, 12, 0.02, 14).verdict === 'monitor, loses less' && S(-0.03, 4, 0.02, 14).verdict === 'monitor, loses less' && S(0.002, 12, 0.0199, 21).verdict === 'monitor' && S(0.002, 12, 0.05, 13).verdict === 'monitor' && S(-0.03, 4, null, 0).verdict === 'monitor' && S(0.02, 20, 0.05, 21).verdict === 'ahead' && S(0.02, 20, 0.05, 21).losesLess === true,
    'booksReading: clearly better on drawdown = 2.0 points at the median and 14 of 21; it changes the wording of a monitor, never an ahead');
  assert(S(0.02, 20, 0, 0, { started: 20 }) === null && S(0.02, 20, 0, 0, { measured: 20 }) === null && S(null, 0, null, 0) === null && M.booksReading(null) === null && M.booksReading({ n: 3, started: 3, measured: 3, G: 0.02, A: 2, D: 0, L: 0 }).need === 2, 'booksReading: no reading until every book has started and has a fund close; the count scales as two in three'); }
// 3g. PEAD (13 Nov 2026, reports/pead-hypotheses-2026-11-13.md): results-date parsing, reaction-day mapping, the study, the script end to end
{ const RD = await import('./results-dates.mjs'); const PD = await import('./backtest-pead.mjs');
  assert(JSON.stringify(RD.parseStamp('13-Nov-2026 18:32:11')) === '{"date":"2026-11-13","time":"18:32"}' && JSON.stringify(RD.parseStamp('13 Nov 2026 02:15 PM')) === '{"date":"2026-11-13","time":"14:15"}' && RD.parseStamp('13-11-2026').time === null && RD.parseStamp('2026-11-13T09:05:00').time === '09:05' && RD.parseStamp('-') === null, 'results-dates: NSE\'s timestamp forms parse to ISO date + HH:MM; a dash is null');
  const fr = RD.normaliseRecord({ symbol: 'TCS', companyName: 'Tata', period: 'Quarterly', relatingTo: 'Second Quarter', exchdisstime: '09-Oct-2026 16:05:00' }, 'fr'), bm = RD.normaliseRecord({ symbol: 'TCS', bm_date: '09-Oct-2026', bm_purpose: 'Financial Results' }, 'bm');
  assert(fr && fr.date === '2026-10-09' && fr.time === '16:05' && fr.period === 'Second Quarter' && fr.src === 'fr' && bm && bm.time === null && bm.src === 'bm' && RD.normaliseRecord({ symbol: 'TCS', bm_date: '20-Oct-2026', bm_purpose: 'Dividend' }, 'bm') === null && RD.normaliseRecord({ symbol: 'TCS', period: 'Annual', exchdisstime: '09-Oct-2026 16:05:00' }, 'fr').skip === 'Annual', 'results-dates: field detection on both lists; a non-results board meeting is dropped, an annual filing is skipped');
  { const inf = RD.normaliseRecord({ symbol: 'JKSHAH', cmName: 'J.K.Shah', broadcast_Date: '18-Nov-2026 23:26:09', creation_Date: '18-Nov-2026 23:26:24', qe_Date: '30-JUN-2026', type_Sub: 'Original', revised_Date: null }, 'fr');
    assert(inf && inf.date === '2026-11-18' && inf.time === '23:26' && inf.period === '30-JUN-2026' && inf.src === 'fr' && RD.normaliseRecord({ symbol: 'JKSHAH', broadcast_Date: null, creation_Date: '19-Nov-2026 10:00:00', revised_Date: '19-Nov-2026 10:00:00', type_Sub: 'Revision' }, 'fr') === null, 'results-dates: an integrated-filing row is read as a timed financial result; a revision without a broadcast time is dropped');
    const cv = RD.coverage(RD.buildEvents([inf, RD.normaliseRecord({ symbol: 'INFY', bm_date: '10-Oct-2026', bm_purpose: 'Financial Results' }, 'bm')], null), null); assert(cv.years['2026'].events === 2 && cv.years['2026'].timed === 1 && cv.lastMonths['2026-11'] === 1 && cv.lastMonths['2026-10'] === 1, 'results-dates: coverage counts timed events per year and events per month'); }
  const ev = RD.buildEvents([fr, bm, fr, RD.normaliseRecord({ symbol: 'OLDTCS', exchdisstime: '10-Jul-2019 17:00:00', period: 'Quarterly' }, 'fr'), RD.normaliseRecord({ symbol: 'INFY', bm_date: '10-Oct-2026', bm_purpose: 'Financial Results' }, 'bm')], { OLDTCS: [{ to: 'TCS', date: '2020-01-01' }] });
  assert(Object.keys(ev.symbols).sort().join() === 'INFY,TCS' && ev.symbols.TCS.length === 2 && ev.symbols.TCS[0].date === '2019-07-10' && ev.symbols.TCS[1].src === 'fr' && ev.renamed === 1 && ev.dupes === 2 && ev.symbols.INFY[0].src === 'bm', 'results-dates: events keyed by today\'s ticker through the rename chain, duplicates and the meeting twin of a filing folded, a lone meeting date kept as bm');
  const lb = E.buildBars([synth(60, 500)], []); const D = lb.dates; const pos = {}; D.forEach((d, i) => (pos[d] = i)); const sat = (() => { const d = new Date(D[50] + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + (6 - d.getUTCDay())); return d.toISOString().slice(0, 10); })();
  assert(PD.reactionIndex(lb, pos, { date: D[50], time: '10:30' }) === 50 && PD.reactionIndex(lb, pos, { date: D[50], time: '17:45' }) === 51 && PD.reactionIndex(lb, pos, { date: D[50], time: null }) === 51 && PD.reactionIndex(lb, pos, { date: sat, time: '12:00' }) === D.findIndex(d => d > sat) && PD.reactionIndex(lb, pos, { date: '2099-01-01', time: null }) === null, 'pead: reaction day = same day before 15:30, next trading day after the close / without a time / on a weekend; null past the end');
  const evs = { built: 'test', sources: ['fr'], symbols: {} }; let n = 0; for (let s = 0; s < 60; s++) { const list = []; for (let i = 40 + (s % 7); i < 480; i += 63) { const kind = n++ % 3; list.push({ date: D[i], time: kind === 0 ? '10:30' : kind === 1 ? '17:45' : null, period: 'Q', src: kind === 2 ? 'bm' : 'fr' }); } evs.symbols['SYM' + s] = list; }
  const S = PD.study(lb, evs, { custom, params: { minWindow: 10, volx: 1.2 } }); const cov = S.coverage; const all = [...S.rows.primary.trades, ...S.rows.noVolume.trades, ...S.rows.baseRate.trades];
  assert(cov.used === 420 && cov.sameDay === 140 && cov.nextDay === 140 && cov.noTime === 140 && S.ranked > 350 && S.ranked < 420, `pead study: 420 reactions measured, mapping split 140 / 140 / 140, ${S.ranked} ranked (the first window has no decile)`);
  assert(all.length > 20 && all.every(t => pos[t.entryDate] === pos[t.R] + 1 && t.exitDate >= t.entryDate && Math.abs(t.stop - (t.entry - Math.max(2 * E.indicators.atr(lb.sym[t.sym], 14, pos[t.R]), t.entry * 0.02))) < 0.02 && t.stop <= t.entry * 0.98 + 1e-9 && Math.sign(t.Rm) === Math.sign(t.exit - t.entry) && (t.reason !== 'time' || t.bars === 20)), `pead study: ${all.length} trades enter at the next open, stop = 2 ATR below entry and never nearer than 2%, R-multiple signed like the P&L, time exits after exactly 20 bars`);
  // One trade per stock and reaction day (8 Dec 2026): a result filed twice — the second filing after the close of the evening before, so
  // both land on one reaction day — is traded once; --keep-duplicates (keepDuplicates) gives the list as it was, with the trade twice.
  { const pt = S.rows.primary.trades; const t0 = pt[0]; const twice = JSON.parse(JSON.stringify(evs)); twice.symbols[t0.sym] = [...twice.symbols[t0.sym], { date: D[pos[t0.R] - 1], time: '23:54', period: 'Q', src: 'fr' }].sort((x, y) => x.date < y.date ? -1 : 1);
    const pp2 = { custom, params: { minWindow: 10, volx: 1.2 } }; const once = PD.study(lb, twice, pp2), kept = PD.study(lb, twice, { ...pp2, keepDuplicates: true }); const key = t => t.sym + '|' + t.R; const nOf = (L, k) => L.filter(t => key(t) === k).length;
    assert(once.coverage.used === 421 && nOf(once.rows.primary.trades, key(t0)) === 1 && new Set(once.rows.primary.trades.map(key)).size === once.rows.primary.trades.length && once.rows.primary.skipped.duplicate >= 1
      && nOf(kept.rows.primary.trades, key(t0)) === 2 && kept.rows.primary.trades.length === once.rows.primary.trades.length + once.rows.primary.skipped.duplicate && !('duplicate' in kept.rows.primary.skipped)
      && JSON.stringify(once.rows.primary.trades.map(key)) === JSON.stringify([...new Set(kept.rows.primary.trades.map(key))]) && !('duplicate' in S.rows.primary.skipped),
      `pead study: a result filed twice is one trade (${once.rows.primary.trades.length} trades, ${once.rows.primary.skipped.duplicate} filing passed over; ${kept.rows.primary.trades.length} with keepDuplicates); the ranking still counts every filing, and no other trade moves`); }
  const desk = S.rows.desk.trades; assert(desk.length > 0 && desk.length <= S.rows.primary.trades.length && desk.every(a => desk.filter(b => b !== a && b.entryDate <= a.entryDate && b.exitDate > a.entryDate).length < 4) && S.rows.info.hold10.n >= 0 && PD.verdict({ n: 10 }).result === 'insufficient' && PD.verdict({ n: 400, expectancy: 0.12, positiveYears: 7, yearsWith20: 9, maxYearShare: 0.3 }).result === 'pass' && PD.verdict({ n: 400, expectancy: 0.12, positiveYears: 4, yearsWith20: 9, maxYearShare: 0.3 }).result === 'fail', 'pead study: the desk row never has four positions open when it enters; verdict() applies the three written conditions and calls under 300 trades insufficient');
  const pdir = await fs.mkdtemp(path.join(os.tmpdir(), 'pead-')); await fs.mkdir(path.join(pdir, 'hist'), { recursive: true }); await fs.writeFile(path.join(pdir, 'hist', '2025.json'), JSON.stringify(synth(60, 500))); await fs.writeFile(path.join(pdir, 'events.json'), JSON.stringify(evs));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'backtest-pead.mjs'), '--hist', path.join(pdir, 'hist'), '--events', path.join(pdir, 'events.json'), '--out', path.join(pdir, 'out'), '--no-members'], { encoding: 'utf8' });
  const pf = r.status === 0 ? await fs.readdir(path.join(pdir, 'out')) : []; const pmd = pf.length ? await fs.readFile(path.join(pdir, 'out', pf.find(f => f.endsWith('.md'))), 'utf8') : '';
  assert(r.status === 0 && pf.length === 2 && /## Verdict: \*\*INSUFFICIENT\*\*/.test(pmd) && /\| \*\*primary\*\*/.test(pmd) && /## Coverage/.test(pmd), 'backtest-pead.mjs runs end to end on synthetic history and events, writes the report and the JSON, and calls a short record insufficient' + (r.status ? '\n' + String(r.stderr).split('\n').slice(0, 6).join('\n') : ''));
  // 3h. PEAD as a portfolio (15 Nov 2026, reports/pead-portfolio-hypotheses-2026-11-15.md): the book over the study's trade list, the no-stop switch, the verdict, the script end to end
  { const PP = await import('./backtest-pead-portfolio.mjs'); const T = S.rows.primary.trades; const sim = PP.simulate(T, lb, { K: 5, capital: 500000 }); const st = PP.stats(sim);
    const lastE = sim.equity[sim.equity.length - 1]; const closed = sim.taken.filter(t => t.exitDate <= lastE.date), stillOpen = sim.taken.filter(t => t.exitDate > lastE.date);
    const expect = 500000 + closed.reduce((p, c) => p + c.pnl, 0) + lastE.invested - stillOpen.reduce((p, c) => p + c.qty * c.entry, 0);   // cash after every closed trade + what the open ones are marked at
    assert(st.n > 0 && st.n + sim.skipped.full + sim.skipped.cash + sim.skipped.price === T.length && sim.equity.every(e => e.positions <= 5) && sim.taken.every(t => t.qty >= 1 && t.qty * t.entry <= 500000 / 5 * 1.5) && Math.abs(st.final - expect) < 1, `pead portfolio: ${st.n} of ${T.length} trades taken, never more than K open, integer quantities within a slot, final value = capital + realised P&L + open positions at the last close (synthetic)`);
    const el = PP.simulate(T, lb, { K: 5, capital: 500000, elastic: true }); const win = PP.simulate(T, lb, { K: 5, capital: 500000, from: T[Math.floor(T.length / 2)].entryDate });
    assert(el.taken.length === T.length - el.skipped.price && el.skipped.full === 0 && win.taken.length < T.length && win.equity[0].date >= T[Math.floor(T.length / 2)].entryDate, 'pead portfolio: the elastic row takes every signal; --from drops the earlier entries and starts the curve there');
    const ns = PD.study(lb, evs, { custom, params: { minWindow: 10, volx: 1.2, noStop: true } }).rows.primary.trades; assert(ns.length === T.length && ns.every(t => t.reason === 'time' || t.reason === 'end of data') && ns.every((t, i) => t.sym === T[i].sym && t.entryDate === T[i].entryDate && t.stop === T[i].stop), 'pead noStop: the same trades, the same stop level for R, exits only at the 20th bar');
    const good = { n: 400, cagr: 0.16, sharpe: 1.1, maxYearShare: 0.3, maxYear: '2020' }, idx = { covered: true, cagr: 0.12, sharpe: 0.8 };
    assert(PP.verdict({ n: 100 }, idx).result === 'insufficient' && PP.verdict(good, null).result === 'insufficient' && PP.verdict(good, idx).result === 'pass' && PP.verdict({ ...good, cagr: 0.139 }, idx).result === 'fail' && PP.verdict({ ...good, sharpe: 0.8 }, idx).result === 'fail' && PP.verdict({ ...good, maxYearShare: 0.41 }, idx).result === 'fail', 'pead portfolio verdict(): CAGR + 2 points over the index, a higher Sharpe and the 40% year cap; no index series = insufficient');
    const r2 = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'backtest-pead-portfolio.mjs'), '--hist', path.join(pdir, 'hist'), '--events', path.join(pdir, 'events.json'), '--out', path.join(pdir, 'out2'), '--no-members', '--benchmarks', path.join(pdir, 'none')], { encoding: 'utf8' });
    const pf2 = r2.status === 0 ? await fs.readdir(path.join(pdir, 'out2')) : []; const md2 = pf2.length ? await fs.readFile(path.join(pdir, 'out2', pf2.find(f => f.endsWith('.md'))), 'utf8') : '';
    assert(r2.status === 0 && pf2.length === 2 && /## Verdict: \*\*INSUFFICIENT\*\*/.test(md2) && /\| \*\*primary\*\*: K = 30/.test(md2) && /## By year/.test(md2), 'backtest-pead-portfolio.mjs runs end to end on synthetic history and events, writes the report and the JSON, and is insufficient without an index series' + (r2.status ? '\n' + String(r2.stderr).split('\n').slice(0, 6).join('\n') : '')); } }

// 4. appendSnapshotToHistory keeps arrays aligned
const f2 = { year: 2026, dates: [], symbols: {}, index: null }; E.appendSnapshotToHistory(f2, doc); E.appendSnapshotToHistory(f2, { date: '2026-10-15', rows: { KOTAKBANK: [1, 2, 0.5, 1, 1.5, 0, 0, 10, 1, null, null, null] }, index: null });
assert(f2.dates.join() === '2026-10-15,2026-10-16' && f2.symbols.KOTAKBANK.c.join() === '1.5,450.3' && f2.symbols.BHARTIARTL.c[0] === null, 'history append aligns dates and pads gaps');

// 5. parsers still accept the NSE CSV
const csv = '"SYMBOL \\n","OPEN \\n","HIGH \\n","LOW \\n","PREV. CLOSE \\n","LTP \\n","INDICATIVE CLOSE \\n","CHNG \\n","%CHNG \\n","VOLUME \\n(shares)","VALUE \\n(₹ Crores)","52W H \\n","52W L \\n","30 D   %CHNG \\n","365 D % CHNG \\n 16-Oct-2025"\n"TECHM","1,712.00","1,767.00","1,690.10","1,650.00","1,760.10","-","110.10","6.67","90,19,758","1,561.08","1,854.00","1,304.10","13.04","5.2"\n"TCS","2,382.00","2,434.00","2,375.70","2,350.00","2,428.60","-","78.60","3.34","36,08,975","871.28","3,350.00","1,976.80","10.98","1"\n';
const c = E.parseAny(csv); assert(c.length === 2 && c[0].h52 === 1854 && c[0].d30 === 13.04, 'CSV parsed with 52W and 30D columns');

// 6. end-to-end backtest on the synthetic history
const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'swing-')); await fs.mkdir(path.join(tmp, 'hist')); await fs.writeFile(path.join(tmp, 'hist', '2025.json'), JSON.stringify(hf));
const bt = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'backtest.mjs'), '--hist', path.join(tmp, 'hist'), '--out', path.join(tmp, 'out'), '--set', 'warmup=60'], { encoding: 'utf8' });
assert(bt.status === 0 && /Overall/.test(bt.stdout), 'backtest runs end to end on synthetic history' + (bt.status ? '\n' + bt.stderr : ''));
const rep = JSON.parse(await fs.readFile(path.join(tmp, 'out', (await fs.readdir(path.join(tmp, 'out'))).find(f => f.endsWith('.json'))), 'utf8'));
assert(rep.trades.length > 0 && rep.trades.every(t => typeof t.R === 'number'), `backtest produced ${rep.trades.length} trades (synthetic data — numbers are meaningless)`);
{ const bt2 = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'backtest.mjs'), '--hist', path.join(tmp, 'hist'), '--out', path.join(tmp, 'out2'), '--set', 'warmup=60', '--set', 'exit=ma10', '--set', 'sectorBump=0', '--set', 'volumeBump=0'], { encoding: 'utf8' });
  const rep2 = bt2.status === 0 ? JSON.parse(await fs.readFile(path.join(tmp, 'out2', (await fs.readdir(path.join(tmp, 'out2'))).find(f => f.endsWith('.json'))), 'utf8')) : null;
  assert(rep2 && rep2.params.exit === 'ma10' && !('time stop' in rep2.byReason) && Object.keys(rep2.byReason).some(k => /10-day/.test(k)), 'backtest variants: ma10 exit replaces the time stop' + (bt2.status ? '\n' + bt2.stderr : ''));
  assert(rep2 && rep2.trades.every(t => t.score <= 85), 'backtest variants: score bumps removed (no trade can exceed 50+10+10+10+5)'); }
// 6a. regime gate and close fill (6 Nov 2026): defaults off; gated trades only on gate-open signal days; close fills at the signal day's close
{ const runBt = async (name, extra) => { const b = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'backtest.mjs'), '--hist', path.join(tmp, 'hist'), '--out', path.join(tmp, name), '--set', 'warmup=60', ...extra], { encoding: 'utf8' });
    return b.status === 0 ? JSON.parse(await fs.readFile(path.join(tmp, name, (await fs.readdir(path.join(tmp, name))).find(f => f.endsWith('.json'))), 'utf8')) : { failed: b.status }; };
  const pos = Object.fromEntries(bars.dates.map((d, i) => [d, i])); const ic = bars.index.c; const avg = (n, i) => ic.slice(i - n + 1, i + 1).reduce((p, c) => p + c, 0) / n;
  assert(rep.params.gate === 0 && rep.params.fill === 'next' && !rep.gate, 'backtest defaults: no gate, buy-stop next day');
  const g = await runBt('out3', ['--set', 'gate=50']);
  assert(g.trades && g.gate && g.gate.open > 0 && g.gate.closed > 0 && g.gate.skipped > 0, `backtest gate: open on ${g.gate && g.gate.open} days, closed on ${g.gate && g.gate.closed}, ${g.gate && g.gate.skipped} signals not ordered`);
  assert(g.trades && g.trades.length > 0 && g.trades.every(t => { const k = pos[t.entryDate] - 1; return ic[k] > avg(50, k); }), 'backtest gate: every trade was signalled on a day the index closed above its own 50-day average (independent check)');
  const cl = await runBt('out4', ['--set', 'fill=close']);
  assert(cl.trades && cl.trades.length > 0 && cl.trades.every(t => t.entry === bars.sym[t.sym].c[pos[t.entryDate]]), 'backtest fill=close: every entry is the close of its entry date');
  assert(rep.trades.every(t => { const B = bars.sym[t.sym], k = pos[t.entryDate]; return t.entry <= B.h[k] && t.entry >= B.l[k]; }) && rep.trades.some(t => t.entry !== bars.sym[t.sym].c[pos[t.entryDate]]), 'backtest fill=next: entries sit inside the next day\'s range and are not simply its close');
  const bad = await runBt('out5', ['--set', 'fill=open']); assert(bad.failed === 2, 'backtest rejects an unknown fill mode');
  // 6a3. momentum universe (12 Nov 2026): orders only for names ranked ≤ N by momentum.js at the signal day's close; nothing before the ranking exists
  const u = await runBt('out6', ['--set', 'universe=momentum:10']);
  const rankOn = (sym, i) => { const r = M.rankAt(bars, i, {}, custom).ranked.find(x => x.sym === sym); return r ? r.rank : null; };
  assert(u.trades && u.universe && u.universe.kept > 0 && u.universe.dropped > 0 && u.universe.firstDefined, `backtest universe=momentum:10: ${u.universe && u.universe.kept} signals kept, ${u.universe && u.universe.dropped} dropped, ranking first defined ${u.universe && u.universe.firstDefined}`);
  assert(u.trades.length > 0 && u.trades.length < rep.trades.length && u.trades.every(t => { const k = pos[t.entryDate] - 1; const rk = rankOn(t.sym, k); return rk != null && rk <= 10 && bars.dates[k] >= u.universe.firstDefined; }), 'backtest universe=momentum:10: every trade was signalled on a day its symbol ranked in the momentum top 10 (independent check), none before the ranking existed');
  const badU = await runBt('out7', ['--set', 'universe=sector']); assert(badU.failed === 2, 'backtest rejects an unknown universe'); }

// 6a2. the momentum backtest script runs end to end and writes its report (6 Nov 2026: it had `const OUT` behind a // comment and died at the write; pairs retired 12 Nov 2026)
for (const [script, prefix] of [['backtest-momentum.mjs', 'momentum-']]) { const out = path.join(tmp, 'out-' + prefix.replace('-', ''));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', script), '--hist', path.join(tmp, 'hist'), '--out', out], { encoding: 'utf8' });
  const written = r.status === 0 ? await fs.readdir(out).catch(() => []) : [];
  assert(r.status === 0 && written.some(f => f.startsWith(prefix) && f.endsWith('.md')) && written.some(f => f.startsWith(prefix) && f.endsWith('.json')), `${script} runs end to end and writes its report` + (r.status ? '\n' + String(r.stderr).split('\n').slice(0, 6).join('\n') : '')); }

// 6a4. benchmarks (12 Nov 2026): niftyindices.com total-return files stitched by scripts/benchmarks.mjs and reported by backtest-momentum.mjs --benchmarks
{ const BM = await import('./benchmarks.mjs'); const D = bars.dates; const n = D.length; const tr = k => +(1000 * Math.pow(1.001, k)).toFixed(2);   // a known curve: +0.1% a day
  const site = d => { const [y, m, dd] = d.split('-'); return `${dd} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m - 1]} ${y}`; };   // the site's "12 Jun 2018"
  const file = (name, lo, hi, ntr) => [`"IndexName","Date","Total Returns Index"${ntr ? ',"Net Total Return Index"' : ''}`, ...D.slice(lo, hi + 1).map((d, j) => `"${name}","${site(d)}","${tr(lo + j)}"${ntr ? `,"${(tr(lo + j) * 0.98).toFixed(2)}"` : ''}`).reverse()].join('\r\n') + '\r\n';   // newest first, CRLF, like the download
  const mid = Math.floor(n / 2); const bdir = path.join(tmp, 'bench'); await fs.mkdir(bdir);
  await fs.writeFile(path.join(bdir, 'TEST 50_Historical_TR_a.csv'), file('TEST 50', 0, mid, true)); await fs.writeFile(path.join(bdir, 'TEST 50_Historical_TR_b.csv'), file('TEST 50', mid, n - 1, true));   // the two files share the day `mid`
  await fs.writeFile(path.join(bdir, 'TEST MOMENTUM 30_Historical_TR_a.csv'), file('TEST MOMENTUM 30', 0, n - 1, false));
  assert(BM.isoDate('12 Jun 2018') === '2018-06-12' && BM.isoDate('05-Sep-2020') === '2020-09-05' && BM.isoDate('2021-01-04') === '2021-01-04' && BM.isoDate('Jun 2018') === null, 'benchmarks: the site\'s date form, dashed and ISO dates parse; junk is null');
  const S = await BM.loadBenchmarks(bdir); const T = S['TEST 50'], TM = S['TEST MOMENTUM 30'];
  assert(Object.keys(S).length === 2 && T && T.files === 2 && T.dates.length === n && T.dates[0] === D[0] && T.dates[n - 1] === D[n - 1] && T.dates.every((d, k) => d === D[k]) && !T.gaps.length, `benchmarks: two files stitched into one ascending series of ${T && T.dates.length} days, overlap day deduplicated, no gaps`);
  assert(T.tr[0] === tr(0) && T.tr[mid] === tr(mid) && T.tr[n - 1] === tr(n - 1) && T.ntr && Math.abs(T.ntr[mid] - tr(mid) * 0.98) < 0.01 && TM.files === 1 && TM.ntr === null, 'benchmarks: TR values land on their dates, Net TR kept where the file has it and null for an index without the column');
  const w = BM.windowStats(T, D[10], D[n - 1]); const exp = tr(n - 1) / tr(10) - 1;
  assert(w.covered && w.days === n - 10 && Math.abs(w.totalReturn - exp) < 1e-9 && Math.abs(w.cagr - (Math.pow(1 + exp, 250 / (n - 11)) - 1)) < 1e-9 && w.maxDrawdown === 0 && w.sharpe > 0, `benchmarks: window stats on a rising curve — total ${(w.totalReturn * 100).toFixed(2)}% as expected, zero drawdown`);
  const by = BM.byYear(T, D[10], D[n - 1]); const yrs = Object.keys(by); const chained = yrs.reduce((p, y) => p * (1 + by[y].ret), 1) - 1;
  assert(yrs.length === 2 && yrs[0] === '2025' && yrs[1] === '2026' && Math.abs(chained - exp) < 1e-9 && by['2026'].start === by['2025'].end, 'benchmarks: calendar-year returns chain to the window total and hand over at the year end');
  assert(BM.windowStats(T, '2010-01-01', D[5]).covered === false && BM.windowStats(TM, D[0], D[n - 1], 'ntr') === null && BM.valueAt(T, D[3]) === tr(3) && BM.valueAt(T, '2010-01-01') === null, 'benchmarks: a window before the series, or a missing Net TR column, is reported as not covered rather than as a number');
  await fs.writeFile(path.join(bdir, 'TEST 50_Historical_TR_c.csv'), file('TEST 50', mid, mid, true).replace(tr(mid).toString(), (tr(mid) + 1).toString()));
  assert(await BM.loadBenchmarks(bdir).then(() => false, e => /differs between files/.test(e.message)), 'benchmarks: two files that disagree about a day stop the load');
  await fs.unlink(path.join(bdir, 'TEST 50_Historical_TR_c.csv'));
  const out = path.join(tmp, 'out-momentum-bm'); const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'backtest-momentum.mjs'), '--hist', path.join(tmp, 'hist'), '--out', out, '--benchmarks', bdir], { encoding: 'utf8' });
  const files = r.status === 0 ? await fs.readdir(out) : []; const md = files.length ? await fs.readFile(path.join(out, files.find(f => f.endsWith('.md'))), 'utf8') : ''; const js = files.length ? JSON.parse(await fs.readFile(path.join(out, files.find(f => f.endsWith('.json'))), 'utf8')) : null;
  assert(r.status === 0 && /\| TEST 50 \(total return index\) \| — \| [\d.]+% \| [\d.]+% \| — \| 0\.0% \|/.test(md) && /\| year \| fixed slots \| reinvested \| Nifty 50 \| TEST 50 TR \| TEST Momentum 30 TR \|/.test(md) && /## Against NSE's own indices/.test(md) && /\*\*TEST MOMENTUM 30\*\* — /.test(md), 'backtest-momentum --benchmarks: a row per index in Overall, a column per index by year, and the comparison section' + (r.status ? '\n' + String(r.stderr).split('\n').slice(0, 6).join('\n') : ''));
  if (js) { const pos = Object.fromEntries(D.map((d, k) => [d, k])); const b0 = js.benchmarks[0]; const want = tr(pos[js.stats.end]) / tr(pos[js.stats.start]) - 1;
    assert(js.benchmarks.length === 2 && b0.name === 'TEST 50' && b0.window.start === js.stats.start && b0.window.end === js.stats.end && Math.abs(b0.window.totalReturn - want) < 1e-9 && Object.keys(b0.byYear).join() === Object.keys(js.stats.byYear).join(), `backtest-momentum --benchmarks: JSON carries each index measured over exactly the test window ${js.stats.start} → ${js.stats.end} (independent check), same years as the engine`); }
  const plain = JSON.parse(await fs.readFile(path.join(tmp, 'out-momentum', (await fs.readdir(path.join(tmp, 'out-momentum'))).find(f => f.endsWith('.json'))), 'utf8'));
  assert(!('benchmarks' in plain), 'backtest-momentum without --benchmarks: report unchanged (no benchmarks block)'); }

// 6a5. point-in-time membership (12 Nov 2026): scripts/membership.mjs parses NSE press releases, rebuilds the list backwards with checks; --members on both backtests
{ const MB = await import('./membership.mjs');
  assert(MB.isoDate('March 31, 2017') === '2017-03-31' && MB.isoDate('30-OCT-2019') === '2019-10-30' && MB.isoDate('12 June 2018') === '2018-06-12' && MB.fileDate('ind_prs16022017.pdf') === '2017-02-16' && MB.fileDate('ind_prs10082026_3') === '2026-08-10', 'membership: release-date forms and file-name dates parse');
  // a release in the site's layout: numbered sections, two tables, a wrapped company name, an effective date split across a line, a footnote and a page break inside a table
  const rel = ['                     PRESS RELEASE', 'Mumbai, February 16, 2025', '', '              Replacements in indices', 'The Index Maintenance Sub-Committee has decided to make the replacements listed hereunder. These changes shall become effective',
    'from March 28, 2025 (close of March 27, 2025).', '', '1)      NIFTY 50', 'The following company is being excluded:', '     Sr. No.     Company Name            Symbol', '       1      Old Co Ltd.               OLD', 'The following company is being included:',
    '       1      New Co Ltd.               NEW', '', '2)      NIFTY 500 Index', 'The following companies are being excluded:', '     Sr. No.     Company Name            Symbol', '       1      Alpha Industries Ltd.*                 ALPHA', '       2      Beta & Gamma Ltd.                      B&G',
    '* On account of proposed scheme of arrangement', 'The following companies are being included:', '     Sr. No.     Company Name            Symbol', '       1      8K Delta Ltd.                           8KDELTA', '       2      Johnson Controls - Hitachi Air Conditioning India', '              Ltd.',
    '                                                   3', '     Sr. No.     Company Name            Symbol', '       3      Epsilon Ltd.                            EPSILON', 'The above replacements will also be applicable to Nifty500 Multicap 50:25:25 index.', '', '3)      NIFTY Midcap 150',
    'The following companies are being excluded:', '       1      Alpha Industries Ltd.                  ALPHA'].join('\n');
  const P = MB.parseRelease(rel, 'ind_prs16022025.pdf');
  assert(P.released === '2025-02-16' && P.sections.length === 1 && P.sections[0].effective === '2025-03-28' && P.sections[0].excluded.map(r => r.sym).join() === 'ALPHA,B&G' && P.sections[0].included.map(r => r.sym).join() === '8KDELTA,EPSILON', `membership: one NIFTY 500 section, effective date across a line break, symbols with digits and ampersands, page break and footnote skipped (${P.sections[0] && P.sections[0].excluded.map(r => r.sym)} → ${P.sections[0] && P.sections[0].included.map(r => r.sym)})`);
  assert(P.sections[0].unread.length === 3 && P.sections[0].unread.some(l => /Johnson/.test(l)) && P.sections[0].unread.some(l => /^\* On account/.test(l)), 'membership: a wrapped name with no symbol on its line and a footnote are reported as unread, not silently dropped');
  const ch = MB.parseSymbolChanges('NAME OF THE COMPANY,OLD SYMBOL,NEW SYMBOL,EFFECTIVE DATE\n Nava Ltd,NBVENTURES,NAVA,29-JUL-2022\n Some MF,RDAX,NDAX,30-OCT-2019\n Twice Ltd,ONE,TWO,01-JAN-2018\n Twice Ltd,TWO,THREE,01-JAN-2020\n');
  assert(MB.canonical('NBVENTURES', '2017-03-31', ch).sym === 'NAVA' && MB.canonical('NBVENTURES', '2023-01-01', ch).sym === 'NBVENTURES' && MB.canonical('ONE', '2017-01-01', ch).sym === 'THREE' && MB.canonical('ONE', '2019-01-01', ch).sym === 'ONE' && MB.canonical('X', '2020-01-01', ch).sym === 'X', 'membership: renames follow the chain forward from the event date only');
  // end to end on a synthetic folder: three releases (one .txt, one rescheduled pair via an amend override, one ignored), renames from the override, today's list
  const mdir = path.join(tmp, 'members'); await fs.mkdir(path.join(mdir, 'src'), { recursive: true });
  const mk = (date, eff, exc, inc, extra = '') => [`PRESS RELEASE`, `Mumbai, ${date}`, `Replacements in indices`, `These changes shall become effective from ${eff}.`, extra, `1)  NIFTY 500`, `The following companies are being excluded:`, ...exc.map((s, i) => `   ${i + 1}   ${s} Ltd.      ${s}`), `The following companies are being included:`, ...inc.map((s, i) => `   ${i + 1}   ${s} Ltd.      ${s}`), ''].join('\n');
  await fs.writeFile(path.join(mdir, 'src', 'ind_prs15022025.txt'), mk('February 15, 2025', 'March 28, 2025 (close of March 27, 2025)', ['AAA', 'BBB'], ['CCC', 'DDD']));         // AAA/CCC rescheduled by the next file
  await fs.writeFile(path.join(mdir, 'src', 'ind_prs05032025.txt'), mk('March 05, 2025', 'March 12, 2025', ['AAA'], ['CCC']));
  await fs.writeFile(path.join(mdir, 'src', 'ind_prs20082025.txt'), mk('August 20, 2025', 'September 30, 2025', ['OLDNAME', 'DDD'], ['EEE']));                                   // OLDNAME leaves under its old symbol
  await fs.writeFile(path.join(mdir, 'src', 'ind_prs01102025.txt'), mk('October 01, 2025', 'October 10, 2025', ['ZZZ'], ['YYY']));                                                 // ignored by override
  await fs.writeFile(path.join(mdir, 'src', 'symbolchange.csv'), 'NAME OF THE COMPANY,OLD SYMBOL,NEW SYMBOL,EFFECTIVE DATE\n CCC Ltd,CCC,CCX,01-JUN-2025\n');
  await fs.writeFile(path.join(mdir, 'overrides.json'), JSON.stringify({ renames: [{ from: 'OLDNAME', to: 'RENAMED', date: '2025-09-01', why: 'test' }], 'ind_prs15022025.pdf': { note: 'rescheduled', amend: { excluded: { remove: ['AAA'] }, included: { remove: ['CCC'] } } }, 'ind_prs01102025.pdf': { note: 'void', ignore: true } }));
  const run = async (name, extra = []) => { const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'membership.mjs'), '--src', path.join(mdir, 'src'), '--overrides', path.join(mdir, 'overrides.json'), '--out', path.join(mdir, name + '.json'), '--report', path.join(mdir, name + '.md'), '--asof', '2025-11-12', ...extra], { encoding: 'utf8' });
    return { status: r.status, out: r.stdout + r.stderr, M: await fs.readFile(path.join(mdir, name + '.json'), 'utf8').then(JSON.parse, () => null), md: await fs.readFile(path.join(mdir, name + '.md'), 'utf8').catch(() => '') }; };
  await fs.writeFile(path.join(mdir, 'src', 'ind_nifty500list.csv'), 'Company Name,Industry,Symbol,Series,ISIN Code\nCCX,x,CCX,EQ,2\nE,x,EEE,EQ,3\nF,x,FFF,EQ,4\n');   // today: CCX, EEE, FFF (AAA, BBB, DDD and OLDNAME — now RENAMED — have left)
  const ok = await run('good');
  assert(ok.status === 0 && ok.M && ok.M.events.length === 3 && ok.M.events.map(e => e.date).join() === '2025-03-12,2025-03-28,2025-09-30' && /all clean/.test(ok.md), `membership rebuild: three events in effective-date order (ignored file dropped, rescheduled pair not double-counted), checks clean` + (ok.status ? '\n' + ok.out.split('\n').slice(-6).join('\n') : ''));
  const iv = ok.M ? ok.M.symbols : {};
  assert(ok.M && iv.AAA && iv.AAA[0][1] === '2025-03-12' && iv.BBB && iv.BBB[0][1] === '2025-03-28' && iv.AAA[0][0] === null && iv.CCX && iv.CCX[0][0] === '2025-03-12' && iv.CCX[0][1] === null && iv.DDD && iv.DDD[0][0] === '2025-03-28' && iv.DDD[0][1] === '2025-09-30' && iv.RENAMED && iv.RENAMED[0][0] === null && iv.RENAMED[0][1] === '2025-09-30' && iv.FFF[0][0] === null && iv.FFF[0][1] === null && !('OLDNAME' in iv) && !('CCC' in iv), 'membership rebuild: intervals — AAA out 12 Mar, BBB out 28 Mar, CCC→CCX in from 12 Mar and still in, DDD in 28 Mar out 30 Sep, OLDNAME keyed as RENAMED, FFF never changed');
  assert(ok.M && MB.memberOn(ok.M, 'DDD', '2025-05-01') && !MB.memberOn(ok.M, 'DDD', '2025-09-30') && !MB.memberOn(ok.M, 'DDD', '2025-03-27') && MB.membersOn(ok.M, '2025-11-12').sort().join() === 'CCX,EEE,FFF' && MB.membershipFilter(ok.M)('AAA', '2020-01-01') === true && MB.membershipFilter(ok.M)('EEE', '2020-01-01') === false && MB.memberOn(ok.M, 'AAA', '2025-03-11') && !MB.memberOn(ok.M, 'AAA', '2025-03-12'), 'membership lookups: memberOn is [from, to), membersOn today equals the list, dates before the first event use the earliest list');
  // a broken source: CCX excluded in June although it is in today's list and never re-included; DDD included a second time without leaving in between → both checks fail and the exit status says so
  await fs.writeFile(path.join(mdir, 'src', 'ind_prs15062025.txt'), mk('June 15, 2025', 'June 30, 2025', ['CCX'], ['DDD']));
  const bad = await run('bad'); assert(bad.status === 1 && /\*\*3 problems\*\*/.test(bad.md) && /CCX \| excluded here yet a member afterwards/.test(bad.md) && /DDD \| included here but not a member afterwards/.test(bad.md), 'membership rebuild: an exclusion contradicted by a later membership and a double inclusion are reported as problems and fail the run'); await fs.unlink(path.join(mdir, 'src', 'ind_prs15062025.txt'));
  // --members on both backtests: a synthetic list in which S1 leaves half way and S2 joins half way; the engines must never enter a non-member
  const D = bars.dates; const mid = D[Math.floor(D.length / 2)]; const syms = Object.keys(bars.sym); const memb = { asOf: D[D.length - 1], from: D[0], events: [{ date: mid, file: 'synthetic', add: ['S2'], drop: ['S1'] }], symbols: {} };
  for (const s of syms) memb.symbols[s] = s === 'SYM1' ? [[null, mid]] : s === 'SYM2' ? [[mid, null]] : [[null, null]]; delete memb.symbols.SYM3;   // SYM3 was never a member
  await fs.writeFile(path.join(mdir, 'synthetic.json'), JSON.stringify(memb));
  const mm = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'backtest-momentum.mjs'), '--hist', path.join(tmp, 'hist'), '--out', path.join(tmp, 'out-momentum-members'), '--members', path.join(mdir, 'synthetic.json')], { encoding: 'utf8' });
  const mmf = mm.status === 0 ? await fs.readdir(path.join(tmp, 'out-momentum-members')) : []; const mmj = mmf.length ? JSON.parse(await fs.readFile(path.join(tmp, 'out-momentum-members', mmf.find(f => f.endsWith('.json'))), 'utf8')) : null;
  assert(mm.status === 0 && mmf.some(f => /-members\.md$/.test(f)) && mmj && mmj.membership && mmj.membership.everMembers === syms.length - 1 && mmj.membership.barsNotMembers === 1, 'backtest-momentum --members: report gets the -members suffix and the membership block' + (mm.status ? '\n' + String(mm.stderr).split('\n').slice(0, 6).join('\n') : ''));
  assert(mmj && mmj.trades.length > 0 && mmj.trades.every(t => t.sym !== 'SYM3' && !(t.sym === 'SYM1' && t.entryDate >= mid) && !(t.sym === 'SYM2' && t.entryDate < mid)), `backtest-momentum --members: ${mmj && mmj.trades.length} trades, none entered in a non-member (SYM3 never, SYM1 after it left, SYM2 before it joined)`);
  { const flt = MB.membershipFilter(memb); const i0 = D.indexOf(mid) - 1, i1 = D.indexOf(mid) + 1; const before = M.rankAt(bars, i0, {}, custom, flt).universe.map(r => r.sym), after = M.rankAt(bars, i1, {}, custom, flt).universe.map(r => r.sym); const plain = M.rankAt(bars, i1, {}, custom).universe.map(r => r.sym);
    assert(before.includes('SYM1') && !before.includes('SYM2') && !after.includes('SYM1') && after.includes('SYM2') && !before.includes('SYM3') && !after.includes('SYM3') && plain.includes('SYM3') && plain.length === after.length + 2, 'momentum rankAt filter: SYM1 ranked only before it left, SYM2 only after it joined, SYM3 never; the unfiltered ranking sees all three');
    const sa = E.analyzeAt(bars, i1, { settings: {}, custom, filter: flt }).universe.map(r => r.sym), sp = E.analyzeAt(bars, i1, { settings: {}, custom }).universe.map(r => r.sym);
    assert(!sa.includes('SYM1') && !sa.includes('SYM3') && sa.includes('SYM2') && sp.includes('SYM1') && sp.length === sa.length + 2, 'engine analyzeAt filter: the day\'s universe (and so the sector board) holds only that day\'s members'); }
  const sm = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'backtest.mjs'), '--hist', path.join(tmp, 'hist'), '--out', path.join(tmp, 'out-swing-members'), '--set', 'warmup=60', '--members', path.join(mdir, 'synthetic.json')], { encoding: 'utf8' });
  const smf = sm.status === 0 ? await fs.readdir(path.join(tmp, 'out-swing-members')) : []; const smj = smf.length ? JSON.parse(await fs.readFile(path.join(tmp, 'out-swing-members', smf.find(f => f.endsWith('.json'))), 'utf8')) : null;
  assert(sm.status === 0 && smf.some(f => /-members\.json$/.test(f)) && smj && smj.params.members === true && smj.membership && smj.trades.length > 0 && smj.trades.every(t => t.sym !== 'SYM3' && !(t.sym === 'SYM1' && t.entryDate > mid) && !(t.sym === 'SYM2' && t.entryDate <= mid)), `backtest --members: ${smj && smj.trades.length} trades, none in a non-member, -members suffix, membership block` + (sm.status ? '\n' + String(sm.stderr).split('\n').slice(0, 6).join('\n') : ''));
  // backfill --members: a bhavcopy row is kept only for a ticker that was ever a member and is still missing that day, stored under today's ticker
  { const BF = await import('./backfill.mjs'); const row = (sym, c) => ({ sym, o: 1, h: 2, l: 1, c, v: 10, t: 1 });
    const r = BF.membersRows([row('BURGERKING', 1.5), row('NEVER', 1), row('HAVE', 1), row('ZERO', 0)], '2021-06-01', { ever: new Set(['RBA', 'HAVE', 'ZERO']), canon: (sym, d) => ({ sym: sym === 'BURGERKING' && d < '2022-02-14' ? 'RBA' : sym }), has: sym => sym === 'HAVE' });
    assert(Object.keys(r.rows).join() === 'RBA' && r.rows.RBA[4] === 1.5 && r.renamed === 1, 'backfill --members: BURGERKING stored as RBA, a never-member dropped, a ticker already saved that day skipped, a zero close skipped'); }
  // backfill series (audit A20, 23 Nov 2026): a name's bar comes from the series it trades in — EQ first, then BE, BZ, RR, IV — and never from a debt series that reuses its symbol
  { const BF = await import('./backfill.mjs');
    const udiff = ['TradDt,BizDt,Sgmt,Src,FinInstrmTp,FinInstrmId,ISIN,TckrSymb,SctySrs,XpryDt,FininstrmActlXpryDt,StrkPric,OptnTp,FinInstrmNm,OpnPric,HghPric,LwPric,ClsPric,LastPric,PrvsClsgPric,UndrlygPric,SttlmPric,OpnIntrst,ChngInOpnIntrst,TtlTradgVol,TtlTrfVal,TtlNbOfTxsExctd,SsnId,NewBrdLotQty,Rmks,Rsvd1,Rsvd2,Rsvd3,Rsvd4',
      ...[['PLAIN', 'EQ', 100], ['TFT', 'BE', 50], ['ZED', 'BZ', 5], ['EMBASSY', 'RR', 400], ['INVIT', 'IV', 120], ['PLAIN', 'N1', 1012.5], ['BOND', 'N2', 990], ['BOTH', 'BE', 71], ['BOTH', 'EQ', 70], ['BLOCK', 'BL', 33], ['GILT', 'GS', 99]]
        .map(([sym, sr, c]) => `2026-11-08,2026-11-08,CM,NSE,STK,1,INE000,${sym},${sr},,,,,${sym} LTD,${c},${c + 1},${c - 1},${c},${c},${c},,${c},,,1000,${c * 1e5},10,F1,1,,,,,`)].join('\n');
    const old = ['SYMBOL,SERIES,OPEN,HIGH,LOW,CLOSE,LAST,PREVCLOSE,TOTTRDQTY,TOTTRDVAL,TIMESTAMP,TOTALTRADES,ISIN,', 'PLAIN,EQ,10,11,9,10,10,10,100,1000000,08-NOV-2018,5,INE1,', 'TFT,BE,20,21,19,20,20,20,100,2000000,08-NOV-2018,5,INE2,', 'PLAIN,N1,1000,1001,999,1000,1000,1000,1,1000,08-NOV-2018,1,INE3,'].join('\n');
    const eq = BF.parseBhav(udiff), all = BF.bestSeries(BF.parseBhav(udiff, BF.SERIES)); const by = Object.fromEntries(all.map(r => [r.sym, r]));
    assert(BF.SERIES.join() === 'EQ,BE,BZ,RR,IV' && eq.map(r => r.sym).join() === 'PLAIN,BOTH' && eq.every(r => r.series === 'EQ') && BF.parseBhav(old).map(r => r.sym).join() === 'PLAIN' && BF.parseBhav(old, BF.SERIES).map(r => r.sym + ':' + r.series).join() === 'PLAIN:EQ,TFT:BE',
      'backfill series: the default is EQ only, as before, in both bhavcopy formats; with the list, BE rows are read and a debt row is not');
    assert(all.length === 6 && by.PLAIN.c === 100 && by.PLAIN.series === 'EQ' && by.TFT.series === 'BE' && by.ZED.series === 'BZ' && by.EMBASSY.series === 'RR' && by.EMBASSY.c === 400 && by.INVIT.series === 'IV' && by.BOTH.series === 'EQ' && by.BOTH.c === 70 && !by.BOND && !by.BLOCK && !by.GILT,
      'backfill series: one row a symbol — a REIT from RR, trade-for-trade names from BE / BZ, EQ preferred when a symbol has both, the bond that shares a share\'s symbol never taken');
    const mr = BF.membersRows(all, '2026-11-08', { ever: new Set(['PLAIN', 'TFT', 'EMBASSY', 'ZED']), canon: sym => ({ sym }), has: sym => sym === 'PLAIN' });
    assert(Object.keys(mr.rows).sort().join() === 'EMBASSY,TFT,ZED' && mr.rows.EMBASSY[4] === 400 && JSON.stringify(mr.other) === '{"BE":1,"BZ":1,"RR":1}' && BF.bestSeries([{ sym: 'X', c: 5 }, { sym: 'X', c: 0, series: 'EQ' }])[0].c === 5,
      'backfill --members: a member missing that day gets its bar from BE, BZ or RR, counted by series; a row without a series counts as EQ'); }
  // stale exit: a holding whose bars stop is closed after 20 missing closes, only when opts.stale is set
  { const lb = E.buildBars([synth(60, 400)], []); const first = M.simulate(lb, { topN: 5 }, custom, { capital: 500000 }); const held = first.trades[0] && first.trades[0].sym; const k0 = lb.dates.indexOf(first.trades[0].entryDate) + 2;
    const cut = JSON.parse(JSON.stringify(synth(60, 400))); for (let k = k0; k < k0 + 60; k++) for (const key of ['o', 'h', 'l', 'c']) cut.symbols[held][key][k] = null;   // 60 bars of nothing
    const hb = E.buildBars([cut], []); const on = M.simulate(hb, { topN: 5 }, custom, { capital: 500000, stale: 20 }); const off = M.simulate(hb, { topN: 5 }, custom, { capital: 500000 });
    const st = on.trades.find(t => t.sym === held && t.reason === 'stopped trading');
    assert(st && lb.dates.indexOf(st.exitDate) === k0 + 19 && !off.trades.some(t => t.reason === 'stopped trading'), `momentum stale exit: ${held} closed as "stopped trading" on the 20th missing bar with opts.stale=20, never without it`); } }

// 6b. corporate actions: purpose parsing, verification against bars, and application at load (compounding, raw files untouched)
{ const CA = await import('./corporate-actions.mjs');
  const P = CA.parsePurpose;
  assert(P('Bonus 1:1').factor === 2 && P('Bonus 3:2').factor === 2.5 && P('Bonus 1:1').type === 'bonus', 'bonus a:b → (a+b)/b');
  assert(P('Face Value Split (Sub-Division) - From Rs 10/- Per Share To Rs 2/- Per Share').factor === 5 && P('Face Value Split (Sub-Division) - From Rs 10/- Per Share To Rs 2/- Per Share').type === 'split', 'split From Rs X To Rs Y → X/Y');
  assert(Math.abs(P('Consolidation of Shares - From Re 1/- Per Share To Rs 10/- Per Share').factor - 0.1) < 1e-9, 'consolidation → below 1');
  assert(P('Bonus 1:1 and Face Value Split From Rs 10 To Rs 5').factor === 4, 'bonus and split in one line compound');
  assert(P('Dividend - Rs 5 Per Share').factor === 1 && P('Dividend - Rs 5 Per Share').type === 'dividend' && P('Rights 1:4 @ Premium Rs 50').type === 'rights' && P('Scheme of Arrangement').type === 'demerger', 'dividends, rights and demergers are not price factors');
  assert(CA.isoDate('16-Sep-2021') === '2021-09-16' && CA.isoDate('16-SEP-2021') === '2021-09-16' && CA.isoDate('2021-09-16') === '2021-09-16' && CA.isoDate('16/09/2021') === '2021-09-16' && CA.isoDate('') === null, 'NSE date forms → ISO');
  assert(JSON.stringify(CA.parseCSV('SYMBOL,"PURPOSE",EX-DATE\r\nABC,"Bonus 1:1, plus text",16-Sep-2021\n')) === JSON.stringify([['SYMBOL', 'PURPOSE', 'EX-DATE'], ['ABC', 'Bonus 1:1, plus text', '16-Sep-2021']]), 'CSV with quoted commas');
  // synthetic bars: ABC trades at 100 until a 1:1 bonus on day 10 (then 50), and splits 10→2 on day 20 (then 10); XYZ has no gap
  const dates = []; const d0 = new Date('2025-01-01T00:00:00Z'); while (dates.length < 30) { if (d0.getUTCDay() % 6) dates.push(d0.toISOString().slice(0, 10)); d0.setUTCDate(d0.getUTCDate() + 1); }
  const px = i => i < 10 ? 100 : i < 20 ? 50 : 10; const abc = { o: dates.map((_, i) => px(i)), h: dates.map((_, i) => px(i) * 1.01), l: dates.map((_, i) => px(i) * 0.99), c: dates.map((_, i) => px(i)), v: dates.map(() => 1000), t: dates.map((_, i) => px(i) * 1000 / 1e7) };
  const xyz = { o: dates.map(() => 40), h: dates.map(() => 41), l: dates.map(() => 39), c: dates.map(() => 40), v: dates.map(() => 500), t: dates.map(() => 0.002) };
  const hf = { year: 2025, dates, symbols: { ABC: abc, XYZ: xyz }, index: null };
  const raw = E.buildBars([hf], []);
  const rows = [{ symbol: 'ABC', exDate: dates[10], purpose: 'Bonus 1:1' }, { symbol: 'ABC', exDate: dates[20], purpose: 'Face Value Split (Sub-Division) - From Rs 10/- Per Share To Rs 2/- Per Share' }, { symbol: 'XYZ', exDate: dates[15], purpose: 'Bonus 1:1' }, { symbol: 'ABC', exDate: '2024-06-01', purpose: 'Bonus 1:2' }, { symbol: 'ABC', exDate: '2027-01-05', purpose: 'Bonus 1:1' }, { symbol: 'NOPE', exDate: dates[5], purpose: 'Bonus 1:1' }, { symbol: 'ABC', exDate: dates[12], purpose: 'Dividend - Rs 2 Per Share' }, { symbol: 'XYZ', exDate: dates[3], purpose: 'Scheme of Arrangement' }];
  const T = CA.buildTable(rows, raw, true);
  assert(T.counts.parsed === 5 && T.counts.applied === 2 && T.counts.rejected === 1 && T.counts.unchecked === 1 && T.dropped.length === 1 && !T.symbols.NOPE, `verified 2, rejected 1 (XYZ has no gap), 1 after the last bar kept, 1 before the start dropped, unknown symbol ignored (${JSON.stringify(T.counts)})`);
  assert(T.symbols.ABC.length === 3 && T.symbols.ABC[0].apply && T.symbols.ABC[0].observed === 2 && T.symbols.ABC[1].apply && T.symbols.ABC[1].observed === 5 && T.symbols.ABC[2].apply && T.symbols.ABC[2].observed == null, 'ABC: bonus observed 2, split observed 5, future bonus kept unverified');
  assert(T.symbols.XYZ[0].apply === false && Math.abs(T.symbols.XYZ[0].observed - 1) < 0.1 && T.unhandled.demerger && T.unhandled.demerger.length === 1 && !T.unhandled.dividend, 'XYZ bonus rejected (observed ≈ 1); demerger listed as unhandled; dividends not listed');
  const adj = E.buildBars([hf], [], { adjustments: { symbols: T.symbols } });
  assert(adj.adjusted.events === 2 && adj.adjusted.symbols === 1 && adj.sym.ABC.c.every(c => Math.abs(c - 10) < 1e-6) && adj.sym.ABC.v[0] === 10000 && adj.sym.ABC.v[15] === 5000 && adj.sym.ABC.v[25] === 1000 && adj.sym.ABC.t[0] === abc.t[0], 'applied at load: ABC continuous at 10 across both events (factors compound), volume scaled, turnover unchanged; the event after the last bar waits');
  assert(raw.sym.ABC.c[0] === 100 && hf.symbols.ABC.c[0] === 100 && adj.sym.XYZ.c[0] === 40, 'the raw history object and the unadjusted bars are untouched; rejected events are not applied');
  const res2 = E.analyzeLatest([hf], [], E.DEFAULTS, {}, { symbols: T.symbols }); assert(res2.bars.adjusted && res2.bars.adjusted.events === 2, 'analyzeLatest passes adjustments through'); }

// 6c. reminders: due on the date and for a week after; monthly / quarterly repeats; surfaced in the digest
{ const R = [{ date: '2026-11-13', text: 'digest still late?' }, { date: '2026-12-01', text: 'monthly re-run', repeat: 'monthly' }, { date: '2027-01-05', text: 'quarterly corporate actions', repeat: 'quarterly' }, { date: '2026-10-01', text: 'old one-off' }];
  assert(E.remindersDue(R, '2026-11-12') === null, 'nothing due the day before');
  assert(/digest still late/.test(E.remindersDue(R, '2026-11-13')) && /digest still late/.test(E.remindersDue(R, '2026-11-19')) && E.remindersDue(R, '2026-11-20') === null, 'a one-off is due on its date and for seven days');
  assert(/2027-03-01 \(monthly\)/.test(E.remindersDue(R, '2027-03-04')) && /2027-04-05 \(quarterly\)/.test(E.remindersDue(R, '2027-04-05')) && !/old one-off/.test(E.remindersDue(R, '2027-04-05')), 'repeats roll forward by month / quarter; an old one-off stays silent');
  assert(E.remindersDue([], '2026-11-13') === null && E.remindersDue(undefined, '2026-11-13') === null, 'no list → no block');
  const d = E.digest(res, E.DEFAULTS, { reminders: E.remindersDue(R, '2026-11-13') }); assert(/DESK CHECKS DUE/.test(d) && d.indexOf('DESK CHECKS DUE') > d.indexOf('WATCH'), 'digest carries the reminders block after the lists'); }

// 7. digest: watch mode leads with momentum and lists setups without quantities; orders mode is unchanged
{ const blocks = { momentum: 'MOMENTUM (test)\n• #1 X' };
  const w = E.digest(res, { ...E.DEFAULTS, swingMode: 'watch' }, blocks), o = E.digest(res, { ...E.DEFAULTS, swingMode: 'orders' }, blocks);
  assert(w.indexOf('MOMENTUM (') < w.indexOf('MOMENTUM PULLBACKS') && w.indexOf('MOMENTUM PULLBACKS') < w.indexOf('OTHER SWING SETUPS') && /levels to watch, not orders/.test(w) && !/ORDERS FOR TOMORROW/.test(w) && !/[^r] qty \d/.test(w), 'watch-mode digest: momentum list, then momentum pullbacks, then other setups as levels (no quantities except paper qty)');
  // 7a. momentum tagging (12 Nov 2026): pullbacks on names in the momentum top N are tagged, moved first and listed in their own digest block
  { const mk = (sym, setup, score, kind = 'act') => ({ sym, sector: 'S' + sym, kind, setup, score, entry: 100, stop: 95, target: 110, size: { qty: 7 }, row: { val: 1 }, reasons: [] });
    const sig = [mk('A', '52W breakout', 80), mk('B', 'Pullback buy', 60), mk('C', 'Pullback buy', 90), mk('D', 'Pullback buy', 70), mk('E', 'Pullback buy', 55, 'alert')];
    const n = E.tagMomentum(sig, [{ sym: 'B', rank: 3 }, { sym: 'A', rank: 10 }, { sym: 'D', rank: 31 }, { sym: 'E', rank: 1 }], 30);
    assert(n === 1 && sig.map(x => x.sym).join('') === 'BCADE' && sig[0].tag === 'momentum pullback' && sig[0].momRank === 3 && sig[2].momRank === 10 && !sig[2].tag && !sig[3].momRank && sig[4].tag && sig[4].kind === 'alert', `tagMomentum: B (pullback, rank 3) first and tagged; A (breakout, rank 10) ranked but not tagged; D (rank 31) untouched; order BCADE, ${n} act pullback tagged`);
    const d = E.digest({ signals: sig, reg: res.reg, board: res.board, date: '2026-11-12', coverage: 250 }, { ...E.DEFAULTS, swingMode: 'watch' }, {});
    const mp = d.slice(d.indexOf('MOMENTUM PULLBACKS'), d.indexOf('OTHER SWING SETUPS')), rest = d.slice(d.indexOf('OTHER SWING SETUPS'), d.indexOf('ALERTS'));
    assert(/MOMENTUM PULLBACKS \(1\)/.test(mp) && /• B \[60\] momentum #3 — buy-stop 100\.00 tomorrow, stop 95\.00, 2R at 110\.00, paper qty 7/.test(mp) && /OTHER SWING SETUPS \(3\)/.test(rest) && /• C \[90\]/.test(rest) && /• A \[80\] momentum #10 — 52W breakout/.test(rest) && !/• B /.test(rest), 'digest: tagged pullback in its own block with paper qty; breakout in the list shows its rank under other setups');
    E.tagMomentum(sig, [], 30); assert(sig.every(x => !x.tag && x.momRank == null) && sig.map(x => x.sym).join('') === 'CADBE', 'tagMomentum with an empty ranking clears tags and restores score order'); }
  assert(/ORDERS FOR TOMORROW/.test(o) && o.indexOf('ORDERS FOR TOMORROW') < o.indexOf('MOMENTUM') && !/SWING SETUPS/.test(o), 'orders-mode digest unchanged: orders first, then momentum');
  assert(E.DEFAULTS.swingMode === 'watch', 'swing engine is in watch mode by default (demoted 5 Nov 2026 — change only with a passing backtest)'); }
// 8. benchmark index closes (18 Nov 2026): the market-watch call wants NSE's short code, not the display name — with the display name it
//    answered {"data":{}} and no index-fund close was saved for the paper book's first three days. Shapes below are the ones NSE served on 18 Nov.
{ const list = { data: { 'Broad Market Indices': { 'NIFTY 50': 'NIFTY 50', 'NIFTY 500': 'NIFTY 500' }, 'Strategy Market Indices': { 'NIFTY200 MOMENTUM 30': 'NIFTY200MOMENTM30', 'NIFTY500 MOMENTUM 50': 'NIFTY500MOMENTM50', 'NIFTY ALPHA 50': 'NIFTY ALPHA 50' } } };
  assert(E.indexCode('NIFTY500 MOMENTUM 50', list) === 'NIFTY500MOMENTM50' && E.indexCode('NIFTY200 MOMENTUM 30', list) === 'NIFTY200MOMENTM30' && E.indexCode('NIFTY 500', list) === 'NIFTY 500', 'index code: display name → NSE short code from the index list');
  assert(E.indexCode('NIFTY500 MOMENTUM 50', null) === 'NIFTY500MOMENTM50' && E.indexCode('nifty200 momentum 30', {}) === 'NIFTY200MOMENTM30' && E.indexCode('NIFTY 50', null) === 'NIFTY 50' && E.indexCode('NIFTY500MOMENTM50', list) === 'NIFTY500MOMENTM50', 'index code: built-in codes when the list is unavailable; a broad index and a code map to themselves');
  const mk = (symbol, priority, lastPrice, previousClose) => ({ priority, symbol, identifier: symbol, open: lastPrice, dayHigh: lastPrice, dayLow: lastPrice, previousClose, lastPrice, change: 0, pChange: 0, totalTradedVolume: 1, totalTradedValue: 1, yearHigh: lastPrice, yearLow: lastPrice, perChange30d: 0, lastUpdateTime: '2026-11-18 16:00:00' });
  const payload = { data: { timestamp: '18-Nov-2026 16:00:00', data: [mk('NIFTY500 MOMENTUM 50', 1, 53815.15, 54135.7), ...Array.from({ length: 50 }, (_, k) => mk('STK' + k, 0, 100 + k, 100))] } };
  const bm = E.benchmarkClose(E.rowsFromNseApi(payload), 'NIFTY500 MOMENTUM 50');
  assert(bm && bm.close === 53815.15 && bm.prev === 54135.7, 'benchmark close: the index row of its own market-watch call gives the close and the previous close');
  assert(E.benchmarkClose(E.rowsFromNseApi({ data: {} }), 'NIFTY500 MOMENTUM 50') === null && E.benchmarkClose(E.rowsFromNseApi(payload), 'NIFTY200 MOMENTUM 30').close === 53815.15, 'benchmark close: an empty answer is null (no close saved); a lone index row is taken even if NSE renames it'); }

// 9. one Telegram message whenever possible (18 Nov 2026): the watch-only lists give way, momentum / paper book / pullbacks / reminders never do
{ const sig = []; const row = { val: 1 };
  for (let k = 0; k < 4; k++) sig.push({ sym: 'PB' + k, kind: 'act', setup: 'Pullback buy', tag: 'momentum pullback', momRank: k + 1, score: 60, entry: 100, stop: 95, target: 110, size: { qty: 7 }, row });
  for (let k = 0; k < 30; k++) sig.push({ sym: 'OTH' + k, kind: 'act', setup: '52W breakout', score: 70, entry: 100, stop: 95, target: 110, row });
  for (let k = 0; k < 30; k++) sig.push({ sym: 'ALR' + k, kind: 'alert', setup: '52W breakout', score: 70, trigger: 'Close above 123.45', row });
  for (let k = 0; k < 12; k++) sig.push({ sym: 'WAT' + k, kind: 'watch', setup: 'Sector leader', score: 70, trigger: 'Pullback that holds 1,091.95', row });
  const R = { signals: sig, reg: res.reg, board: res.board, date: '2026-11-17', time: '16:00', coverage: 250 }; const W = { ...E.DEFAULTS, swingMode: 'watch' };
  const d0 = E.digest(R, W, {});
  assert((d0.match(/^• WAT/gm) || []).length === 4 && /WATCH \(12\) — top 4/.test(d0) && (d0.match(/^• ALR/gm) || []).length === 4 && (d0.match(/^• OTH/gm) || []).length === 5, 'watch-mode digest: four watch lines, four alerts, five other setups by default');
  const pad = n => 'PAPER BOOK\n' + 'x'.repeat(n); const base = d0.length;
  const f0 = E.digestFit(R, W, { paper: pad(E.TELEGRAM_MAX - base - 30) });
  assert(f0.fits && f0.level === 0 && f0.text.length <= E.TELEGRAM_MAX, 'digestFit: a digest under the cap is returned untrimmed');
  const f1 = E.digestFit(R, W, { paper: pad(E.TELEGRAM_MAX - base + 100), reminders: 'DESK CHECKS DUE\n• check' });
  assert(f1.fits && f1.level > 0 && f1.text.length <= E.TELEGRAM_MAX && (f1.text.match(/^• PB/gm) || []).length === 4 && /DESK CHECKS DUE/.test(f1.text) && /PAPER BOOK/.test(f1.text) && (f1.text.match(/^• WAT/gm) || []).length < 4, `digestFit: a digest over the cap → lists trimmed to level ${f1.level}, one message of ${f1.text.length}; pullbacks, paper book and reminders intact`);
  const lens = E.DIGEST_CAPS.map(c => E.digest(R, W, { caps: c }).length); assert(lens.every((n, k) => !k || n < lens[k - 1]), `digest caps: each level is shorter than the one before (${lens.join(' > ')})`);
  const f3 = E.digestFit(R, W, { paper: pad(E.TELEGRAM_MAX - lens[2] + 20) });   // too long for level 2, fits level 3
  assert(f3.fits && f3.level === 3 && /ALERTS \(30\) — on the site/.test(f3.text) && /WATCH \(12\) — on the site/.test(f3.text) && !/^• (ALR|WAT)/m.test(f3.text), 'digestFit: at the last level alerts and watch are counts only');
  const f9 = E.digestFit(R, W, { paper: pad(E.TELEGRAM_MAX) });
  assert(!f9.fits && f9.level === 0 && f9.text.length > E.TELEGRAM_MAX && (f9.text.match(/^• WAT/gm) || []).length === 4 && E.chunks(f9.text, 4000).length > 1, 'digestFit: when nothing fits the untrimmed digest comes back and is split into parts');
  const o = E.digest(R, { ...E.DEFAULTS, swingMode: 'orders' }, {}); assert((o.match(/^• WAT/gm) || []).length === 8 && (o.match(/^• ALR/gm) || []).length === 8, 'orders-mode digest keeps eight alerts and eight watch lines'); }

// 10. discretionary book (18 Nov 2026): two open at most, half size, one sentence; the journal is read book by book in R
{ const S10 = { ...E.DEFAULTS, capital: 500000, riskPct: 1, maxPos: 25 }; const why = 'Order book doubled and the price has not moved.';
  const full = E.sizing(200, 190, null, S10).qty; const c = E.discretionaryCheck([], { entry: 200, stop: 190, why }, S10);
  assert(c.ok && c.maxQty === 250 && full === 500 && c.open === 0, `discretionary: half size is ${c.maxQty} shares where the rules would take ${full}`);
  assert(E.discretionaryCheck([], { entry: 2000, stop: 1990, why }, S10).maxQty === 31, 'discretionary: the position cap is halved too (12.5% of capital)');
  assert(!E.discretionaryCheck([], { entry: 200, stop: 190, qty: 251, why }, S10).ok && E.discretionaryCheck([], { entry: 200, stop: 190, qty: 250, why }, S10).ok, 'discretionary: a quantity above half size is refused');
  assert(!E.discretionaryCheck([], { entry: 200, stop: 190, why: 'hunch' }, S10).ok && !E.discretionaryCheck([], { entry: 200, stop: 190 }, S10).ok, 'discretionary: the sentence saying why is required');
  const J = [{ sym: 'AAA', setup: 'Discretionary', status: 'open', entry: 100, stop: 90, target: 120, qty: 10, date: '2026-11-18' }, { sym: 'BBB', setup: 'Discretionary', status: 'open', entry: 100, stop: 90, target: 120, qty: 10, date: '2026-11-18' },
    { sym: 'CCC', setup: 'Discretionary', status: 'closed', entry: 100, stop: 90, exit: 115, target: 120, qty: 10, date: '2026-11-01' }, { sym: 'DDD', setup: 'Discretionary', status: 'closed', entry: 100, stop: 90, exit: 95, target: 120, qty: 10, date: '2026-11-01' },
    { sym: 'EEE', setup: 'Momentum pullback', status: 'closed', entry: 50, stop: 45, exit: 60, target: 60, qty: 10, date: '2026-11-01' }, { sym: 'FFF', setup: 'Breakout', status: 'open', entry: 50, stop: 45, target: 60, qty: 10, date: '2026-11-18' }];
  const full2 = E.discretionaryCheck(J, { entry: 200, stop: 190, why }, S10); assert(!full2.ok && full2.open === 2 && /2 of 2/.test(full2.reason), 'discretionary: a third open position is refused');
  assert(E.discretionaryCheck(J.filter(t => t.sym !== 'BBB'), { entry: 200, stop: 190, why }, S10).ok, 'discretionary: closed trades and other setups do not count against the two');
  const bars10 = { dates: ['2026-11-18', '2026-11-19'], sym: { AAA: { c: [100, 105], h: [101, 106], l: [99, 100] }, BBB: { c: [100, 95], h: [101, 100], l: [99, 94] } } };
  const B = E.bookStats(J, bars10); const D = B.find(b => b.book === 'Discretionary'), P = B.find(b => b.book === 'Momentum pullback'), O = B.find(b => b.book === 'Other setups');
  assert(B.length === 3 && B[0].book === 'Discretionary' && D.open === 2 && D.closed === 2 && D.wins === 1 && Math.abs(D.totalR - 1.0) < 1e-9 && Math.abs(D.avgR - 0.5) < 1e-9 && Math.abs(D.openR - 0) < 1e-9, 'book stats: the discretionary book in R — +1.5R and −0.5R closed, +0.5R and −0.5R open');
  assert(P.closed === 1 && P.avgR === 2 && O.open === 1 && O.closed === 0 && O.avgR === null && E.bookStats([], bars10).length === 0, 'book stats: momentum pullbacks and other setups are separate books; an empty journal has none'); }

// 11. positions card, swing half (18 Nov 2026): one rule line per open trade — the backtest's management, bar for bar
{ const D = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24'];
  const mk = closes => ({ o: closes.map(c => c), h: closes.map(c => c + 1), l: closes.map(c => c - 1), c: closes, v: closes.map(() => 1), t: closes.map(() => 10) });
  const T = (setup, extra) => Object.assign({ sym: 'X', date: D[0], entry: 100, stop: 95, target: 110, qty: 10, setup }, extra || {});
  const B = closes => ({ dates: D.slice(0, closes.length), sym: { X: mk(closes) } });
  let p = E.positionLine(T('Breakout'), B([100]));
  assert(p.action === 'wait' && /No close since entry/.test(p.text), 'position line: nothing to say until there is a close after the entry day');
  p = E.positionLine(T('Breakout'), B([100, 101, 102]));
  assert(p.action === 'hold' && p.stop === 95 && p.bars === 2 && /Hold — stop 95\.00/.test(p.text) && /breakeven on a close at 105\.00/.test(p.text) && /bar 2 of 15/.test(p.text), 'position line: hold, with the stop, the +1R level and the bar count');
  p = E.positionLine(T('Breakout'), B([100, 101, 105.5]));
  assert(p.action === 'raise' && p.stop === 100 && /Raise stop to 100\.00 \(breakeven\)/.test(p.text), 'position line: a close at +1R raises the stop to the entry that day');
  p = E.positionLine(T('Breakout'), B([100, 101, 105.5, 104]));
  assert(p.action === 'hold' && p.stop === 100 && /stop at breakeven 100\.00 since 2026-11-04/.test(p.text), 'position line: the day after, it is a hold with the stop at breakeven');
  p = E.positionLine(T('Breakout'), B([100, 101, 105.5, 100.5]));
  assert(p.action === 'exit' && p.exit.reason === 'breakeven stop' && p.exit.price === 100 && Math.abs(p.R) < 1e-9, 'position line: the low trades at the raised stop → out at breakeven, 0R');
  p = E.positionLine(T('Pullback'), B([100, 99, 95.5]));
  assert(p.action === 'exit' && p.exit.reason === 'stop' && p.exit.price === 95 && Math.abs(p.R + 1) < 1e-9 && /stop 95\.00 was hit on 2026-11-04 \(-1\.0R\)/.test(p.text), 'position line: the low trades at the stop → out at the stop, −1R');
  p = E.positionLine(T('Pullback'), B([100, 99, 93]));
  assert(p.action === 'exit' && p.exit.reason === 'gap through stop' && p.exit.price === 93, 'position line: an open below the stop → out at the open');
  p = E.positionLine(T('Momentum pullback'), B([100, 103, 109.5]));
  assert(p.action === 'exit' && p.exit.reason === 'target' && p.exit.price === 110 && Math.abs(p.R - 2) < 1e-9, 'position line: the high reaches the target → out at the target, +2R');
  const flat = [100, ...Array.from({ length: 16 }, () => 101)];
  p = E.positionLine(T('Breakout'), B(flat.slice(0, 15))); const p15 = E.positionLine(T('Breakout'), B(flat.slice(0, 16)));
  assert(p.action === 'hold' && /bar 14 of 15/.test(p.text) && p15.action === 'exit' && p15.exit.reason === 'time stop' && p15.exit.date === D[15], 'position line: a swing trade is out at the close of its 15th bar');
  const d17 = E.positionLine(T('Discretionary'), B(flat));
  assert(d17.action === 'hold' && d17.bars === 16 && !/of 15/.test(d17.text), 'position line: a discretionary trade has the stop and the target but no time stop');
  // a hand-bought momentum name: 20% trailing stop on closes, and the rank rule against today's ranking
  let m = E.positionLine(T('Momentum', { stop: 80, target: 0 }), B([100, 110, 120]), { rank: { X: 4 } });
  assert(m.action === 'raise' && m.stop === 96 && /Raise stop to 96\.00/.test(m.text) && /rank 4/.test(m.text), 'position line (momentum): the trailing stop follows the highest close');
  m = E.positionLine(T('Momentum', { stop: 80, target: 0 }), B([100, 110, 120, 118]), { rank: { X: 4 } });
  assert(m.action === 'hold' && m.stop === 96, 'position line (momentum): hold while the close is above the trailing stop');
  m = E.positionLine(T('Momentum', { stop: 80, target: 0 }), B([100, 110, 120, 95]), { rank: { X: 4 } });
  assert(m.action === 'exit' && m.exit.reason === 'trailing stop' && m.exit.date === D[3], 'position line (momentum): a close below the trailing stop is an exit');
  m = E.positionLine(T('Momentum', { stop: 80, target: 0 }), B([100, 110, 120, 118]), { rank: { X: 41 }, holdRank: 30 }); const m2 = E.positionLine(T('Momentum', { stop: 80, target: 0 }), B([100, 110, 120, 118]), { rank: {} });
  assert(m.action === 'exit' && /rank 41, below 30/.test(m.text) && m2.action === 'exit' && /no longer ranked/.test(m2.text), 'position line (momentum): below rank 30, or unranked, is out at the next rebalance');
  // the digest block: only for positions in config.json; never trimmed by digestFit
  assert(E.positionsDigest([], B([100, 101])) === null && E.positionsDigest(undefined, B([100, 101])) === null, 'positions digest: no block when config.json has no positions');
  const blk = E.positionsDigest([T('Breakout', { sym: 'x' }), T('Pullback', { status: 'closed' })], B([100, 101, 105.5]));
  assert(/^OPEN POSITIONS \(1\)/.test(blk) && /• X \[Breakout\] — Raise stop to 100\.00/.test(blk), 'positions digest: one rule line per open position, closed ones skipped, symbol upper-cased');
  const dg = E.digest(res, { ...E.DEFAULTS, swingMode: 'watch' }, { momentum: 'MOMENTUM test', paper: 'PAPER BOOK test', positions: blk });
  assert(dg.indexOf('PAPER BOOK test') < dg.indexOf('OPEN POSITIONS') && dg.indexOf('OPEN POSITIONS') < dg.indexOf('MOMENTUM PULLBACKS'), 'digest: open positions follow the paper book and precede the swing lists'); }

// 12. risk-adjusted ranking (the volAdjust switch, tested as a hypothesis on 18 Nov 2026): a steady riser outranks a wilder one with the larger raw return
{ const n = 200; const dates = []; let d = new Date('2025-01-01'); while (dates.length < n) { if (d.getUTCDay() % 6) dates.push(d.toISOString().slice(0, 10)); d = new Date(d.getTime() + 86400000); }
  const series = (drift, amp) => { const c = []; let x = 100; for (let i = 0; i < n; i++) { x *= 1 + drift + (i % 2 ? amp : -amp); c.push(+x.toFixed(4)); } return { o: c, h: c, l: c, c, v: c.map(() => 1e6), t: c.map(() => 50) }; };
  const bars12 = { dates, sym: { STEADY: series(0.002, 0.002), WILD: series(0.0026, 0.03) }, index: null };
  const raw = M.rankAt(bars12, n - 1, { volAdjust: false, maxOffHigh: 100 }, {}), adj = M.rankAt(bars12, n - 1, { volAdjust: true, maxOffHigh: 100 }, {});
  assert(raw.ranked[0].sym === 'WILD' && adj.ranked[0].sym === 'STEADY' && adj.ranked[0].vol < adj.ranked[1].vol, `ranking: raw return puts the wilder name first, return ÷ volatility the steadier one (scores ${adj.ranked.map(r => r.score.toFixed(1)).join(' v ')})`); }

// 13. data notices and the paper book at an index review (19 Nov 2026, interim audit A6 / A7 / A18)
{ const mk = rows => ({ dates: ['2026-11-03', '2026-11-04'], sym: Object.fromEntries(rows.map(r => [r[0], { o: [r[1], r[2]], h: [r[1], r[2]], l: [r[1], r[2]], c: [r[1], r[2]], v: [10, 20], t: [1, 1] }])), extras: { '2026-11-04': Object.fromEntries(rows.map(r => [r[0], { prev: r[3], pct: r[4] }])) } });
  // BONUS is CONCORDBIO's own row of 4 Nov 2026 (1:1 bonus); FALL is a real 20% fall; GAPUP is FINCABLES on 9 Nov 2026, the day after a session the bars lack; SPLIT5 a 5-for-1 split
  const rows = [['BONUS', 1234, 655.1, 1227.9, 6.69], ['FALL', 100, 80, 100.2, -20.16], ['GAPUP', 1098, 1229.2, 1309, -6.1], ['FLAT', 200, 202, 199.8, 1.1], ['SPLIT5', 1000, 205, 1001, 2.4]];
  const b = mk(rows); const pend = E.pendingAdjustments(b, 1);
  assert(pend.length === 2 && pend[0].sym === 'BONUS' && pend[0].factor === 2 && Math.abs(pend[0].observed - 1.9998) < 0.001 && pend[1].sym === 'SPLIT5' && pend[1].factor === 5, `pendingAdjustments: a bonus and a split are read off NSE's change (${pend.map(x => x.sym + ' ÷' + x.factor).join(', ')}); a real 20% fall and the day after a missing session are not`);
  assert(E.snapFactor(1.5003) === 1.5 && E.snapFactor(1.2496) === 1.25 && E.snapFactor(10.02) === 10 && E.pendingAdjustments(b, 0).length === 0 && E.pendingAdjustments({ dates: b.dates, sym: b.sym, extras: {} }, 1).length === 0, 'pendingAdjustments: factors snap to simple ratios; nothing without a previous day or without NSE rows');
  const ev = E.provisionalEvent(pend[0]); const b2 = mk(rows); E.applyAdjustments(b2, { symbols: { BONUS: [ev] } });
  assert(ev.apply === true && ev.provisional === true && ev.exDate === '2026-11-04' && b2.sym.BONUS.c[0] === 617 && b2.sym.BONUS.v[0] === 20 && b2.sym.BONUS.c[1] === 655.1 && !E.pendingAdjustments(b2, 1).some(x => x.sym === 'BONUS'), 'provisional entry: applied by applyAdjustments (the bar before the ex-date halves, volume doubles) and not found a second time');
  const many = n => mk(Array.from({ length: 60 }, (_, k) => ['S' + k, 100, 101, k < n ? 103 : 100.1, 1]));
  const g0 = E.sessionGap(many(6), 1), g1 = E.sessionGap(many(45), 1);
  assert(g0.n === 60 && g0.off === 6 && g0.missing === false && g1.off === 45 && g1.missing === true && g1.prevDate === '2026-11-03' && E.sessionGap(b, 1).missing === false && E.sessionGap(b, 0) === null, 'sessionGap: a tenth of previous closes off is an ordinary day, three quarters is a missing session');
  const nd = E.noticesDigest(pend, g1, true);
  assert(/^DATA NOTICES\n• ADJUSTED: BONUS ÷2 before 2026-11-04/.test(nd) && /HISTORY GAP: 45 of 60/.test(nd) && /LOOKS ADJUSTED, NOT APPLIED/.test(E.noticesDigest(pend, null, false)) && E.noticesDigest([], g0) === null && E.noticesDigest(null, null) === null, 'noticesDigest: one line per adjustment, one for a missing session, null when there is nothing');
  const dg = E.digest(res, E.DEFAULTS, { notices: nd, momentum: 'MOMENTUM block' }); assert(dg.indexOf('DATA NOTICES') > 0 && dg.indexOf('DATA NOTICES') < dg.indexOf('MOMENTUM block') && !/DATA NOTICES/.test(E.digest(res, E.DEFAULTS, { momentum: 'MOMENTUM block' })), 'digest: the notices sit above the momentum list and only when there are any');
  const R = [{ date: '2027-04-02', text: 'index review top-up', repeat: 'semiannual' }];
  assert(/index review/.test(E.remindersDue(R, '2027-04-02')) && E.remindersDue(R, '2027-07-02') === null && /2027-10-02 \(semiannual\)/.test(E.remindersDue(R, '2027-10-05')) && E.remindersDue(R, '2027-04-01') === null, 'reminders: a semiannual repeat is due every six months');
  const lb = E.buildBars([synth(60, 500)], []); const D = lb.dates; const from = D[300]; const L = D.length - 1;
  const plain = M.paperBook(lb, {}, custom, { from, capital: 500000 }), all = M.paperBook(lb, {}, custom, { from, capital: 500000, filter: () => true, membersAsOf: D[0] });
  const out = plain.positions[0].sym; const cut = M.paperBook(lb, {}, custom, { from, capital: 500000, filter: (s, d) => !(s === out && d >= D[L - 30]), membersAsOf: D[L - 10] });
  assert(all.value === plain.value && all.membersStale === true && plain.membersStale === false && plain.positions.every(p => p.noBar === false && p.lastBar === D[L]) && cut.membersStale === false && !cut.positions.some(p => p.sym === out) && cut.equity.length === plain.equity.length, `paperBook: a filter that passes everything changes nothing; a name the filter drops (${out}) is gone from the book after the next rebalance; a list older than 200 days is flagged`);
  const lb2 = E.buildBars([synth(60, 500)], []); lb2.sym[out].c[L] = null; const nb = M.paperBook(lb2, {}, custom, { from, capital: 500000 }); const held = nb.positions.find(p => p.sym === out);
  assert(held && held.noBar === true && held.lastBar === D[L - 1] && /NO BAR TODAY: \S+ \(last close /.test(M.paperDigest(nb, E.fmt)) && !/NO BAR TODAY/.test(M.paperDigest(plain, E.fmt)) && /membership list is as of/.test(M.paperDigest(all, E.fmt)), 'paperBook: a holding without a bar today is carried at its last close and named in the digest; a stale membership list is named too'); }

// 14. fourteenth session (21 Nov 2026): the audit decisions — A3 (--to ends the data), A8 (index holes), A17 (NSE's host), A18 (weekend sessions),
//     the daily job's "nothing new to fetch" check and failure alert, and the Results drift reading (A1)
{ const NSE = await import('./nse.mjs'); const BF = await import('./backfill.mjs'); const PD = await import('./backtest-pead.mjs'); const RV = await import('./backtest-reversal.mjs');
  // A8: the gate's average steps over a short hole; a complete series gives the old number to the last digit
  const c = []; for (let i = 0; i < 260; i++) c.push(20000 + 37 * Math.sin(i / 9) * 50 + i * 12); const mk = cc => ({ dates: cc.map((_, i) => 'd' + String(i).padStart(3, '0')), index: { name: 'NIFTY 50', c: cc.slice() }, sym: {} });
  const full = M.gateAt(mk(c), 259, { gateSma: 200 }); assert(full.source === 'index' && full.holes === undefined && full.sma === M.smaAt(c, 200, 259), 'gate: with every index close on file the 200-day average is the old one to the last digit, and no hole is reported');
  const one = c.slice(); one[231] = null; const g1 = M.gateAt(mk(one), 259, { gateSma: 200 }); const expect1 = (c.slice(59, 260).reduce((p, v) => p + v, 0) - c[231]) / 200;
  assert(g1.source === 'index' && g1.holes === 1 && Math.abs(g1.sma - expect1) < 1e-6 && Math.abs(g1.sma / full.sma - 1) < 0.001 && g1.open === full.open, `gate: one missing close is stepped over — the average is the last 200 closes on file, ${(Math.abs(g1.sma / full.sma - 1) * 100).toFixed(3)}% from the true one, and the answer still comes from the index`);
  const six = c.slice(); [200, 210, 220, 230, 240, 250].forEach(k => (six[k] = null)); const five = six.slice(); five[250] = c[250];
  assert(M.gateAt(mk(five), 259, { gateSma: 200 }).holes === 5 && M.gateAt(mk(six), 259, { gateSma: 200 }).source !== 'index' && M.gateAt(mk(one), 259, { gateSma: 200, gateHoles: 0 }).source !== 'index' && M.smaOver(c, 200, 150, 5) === null, 'gate: five holes are stepped over, a sixth sends it to the fallback (as one did before); gateHoles 0 is the old behaviour; a series shorter than the window gives nothing');
  const today = c.slice(); today[259] = null; const gt = M.gateAt(mk(today), 259, { gateSma: 200 }); assert(gt.source === 'index' && gt.asOf === 'd258' && gt.holes === undefined, 'gate: a day without its own index bar still reads the latest bar, unchanged');
  const hb = mk(one); hb.index.c[259] = null; assert(E.indexHoles(hb, 259).join() === 'd231,d259' && E.indexHoles(mk(c), 259).length === 0 && E.indexHoles({ dates: ['a'], index: null, sym: {} }, 0).length === 0 && E.indexHoles(hb, 259, 20).join() === 'd259', 'indexHoles: the dates without an index close inside the span, none on a complete series or without an index');
  const nd = E.noticesDigest([], null, undefined, { repaired: [{ date: '2026-11-20', source: "from today's previous close" }], missing: ['2026-11-11'], gate: { source: 'index', holes: 1, n: 200 } });
  assert(/INDEX REPAIRED: the NIFTY 50 close for 2026-11-20/.test(nd) && /INDEX GAP: no NIFTY 50 close for 2026-11-11/.test(nd) && /steps over it \(1 of 200\)/.test(nd) && E.noticesDigest([], null, undefined, { repaired: [], missing: [], gate: { source: 'index', n: 200 } }) === null && /GATE FROM BREADTH/.test(E.noticesDigest([], null, undefined, { repaired: [], missing: ['a', 'b', 'c', 'd', 'e', 'f'], gate: { source: 'breadth', breadth: 0.52, n: 200 } })) && E.noticesDigest([], null) === null, 'notices: a repaired index close, one still missing and a gate from breadth are each said in the digest; nothing to say is still null');
  // the daily job: nothing new to fetch once the last session's snapshot is on file; the failure alert
  const at = s2 => Date.parse(s2); const L = { date: '2026-11-20', time: '16:00' };
  assert(E.sessionDone(L, at('2026-11-20T13:30:00Z')) && E.sessionDone(L, at('2026-11-20T19:11:00Z')) && E.sessionDone(L, at('2026-11-20T21:45:00Z')), 'sessionDone: with Friday\'s 16:00 snapshot on file a run at 19:00 IST, at 00:41 and at 03:15 the next morning has nothing to fetch (runs #89 and #100 would not have called NSE)');
  assert(!E.sessionDone(L, at('2026-11-23T12:35:00Z')) && !E.sessionDone(L, at('2026-11-21T11:30:00Z')) && !E.sessionDone({ date: '2026-11-20', time: '15:30' }, at('2026-11-20T13:30:00Z')) && !E.sessionDone(null, at('2026-11-20T13:30:00Z')) && !E.sessionDone({ date: '2026-11-20', time: '16:00' }, at('2026-11-23T02:00:00Z')), 'sessionDone: Monday evening, a weekend afternoon, an intraday stamp, no snapshot and Monday before the open all fetch as before');
  const fn = E.failureNotice({ what: 'HTTP 403 from www.nseindia.com', nowMs: at('2026-11-23T13:30:00Z'), latest: L, scheduled: true, runUrl: 'https://github.com/o/r/actions/runs/7' });
  assert(/failed at 2026-11-23 19:00 IST: HTTP 403 from www\.nseindia\.com\./.test(fn) && /Last snapshot on file: 2026-11-20 16:00/.test(fn) && /later slots tonight try again/.test(fn) && /Log: https:\/\/github\.com\/o\/r\/actions\/runs\/7/.test(fn) && !/later slots/.test(E.failureNotice({ what: 'x', scheduled: false })) && /No snapshot on file yet/.test(E.failureNotice({ what: 'x' })), 'failureNotice: what failed and where, the last snapshot on file, what happens next, and the log');
  // A17: NSE's host is followed, and only to NSE
  assert(NSE.originOf('https://www.nseindia.in/market-data/x') === 'https://www.nseindia.in' && NSE.originOf('https://www.nseindia.com/') === NSE.NSE_DEFAULT && NSE.originOf('https://evil.example/www.nseindia.in') === NSE.NSE_DEFAULT && NSE.originOf('http://www.nseindia.in/') === NSE.NSE_DEFAULT && NSE.originOf('not a url') === NSE.NSE_DEFAULT && NSE.cookieHeader(['a=1; Path=/', 'b=2; HttpOnly']) === 'a=1; b=2', 'nse: the host that answered is followed when it is www.nseindia.com or .in over https, and nothing else is');
  const fake = (landing, cookies) => async (url, o) => ({ url: landing || url, status: 200, headers: { getSetCookie: () => cookies } });
  const s1 = await NSE.nseSession('/', { fetch: fake('https://www.nseindia.in/', ['nsit=abc; Path=/']) }); const s0 = await NSE.nseSession('/x', { fetch: fake(null, []) });
  assert(s1.origin === 'https://www.nseindia.in' && s1.moved && s1.cookie === 'nsit=abc' && NSE.nseHeaders(s1).Cookie === 'nsit=abc' && NSE.nseHeaders(s1).Referer === 'https://www.nseindia.in/' && s0.origin === NSE.NSE_DEFAULT && !s0.moved && /HTTP 403 from www\.nseindia\.in; first visit was redirected there/.test(NSE.describeRefusal(403, s1)) && /no cookie was set/.test(NSE.describeRefusal(403, s0)), 'nse: a first visit that lands on .in sends the API calls and the cookie there; a refusal names the status and the host');
  const ih = NSE.parseIndexHistory({ data: [{ EOD_TIMESTAMP: '08-NOV-2026', EOD_OPEN_INDEX_VAL: 25510, EOD_HIGH_INDEX_VAL: 25560, EOD_LOW_INDEX_VAL: 25500, EOD_CLOSE_INDEX_VAL: 25536.4 }, { EOD_TIMESTAMP: '09-Nov-2026', EOD_CLOSE_INDEX_VAL: '25600.5' }, { EOD_TIMESTAMP: 'junk', EOD_CLOSE_INDEX_VAL: 1 }, { EOD_TIMESTAMP: '10-NOV-2026', EOD_CLOSE_INDEX_VAL: 0 }] });
  assert(Object.keys(ih).join() === '2026-11-08,2026-11-09' && ih['2026-11-08'].c === 25536.4 && ih['2026-11-08'].h === 25560 && ih['2026-11-09'].c === 25600.5 && ih['2026-11-09'].o === null && Object.keys(NSE.parseIndexHistory(null)).length === 0, 'nse: index-history rows parsed to dated bars; rows without a date or a close are dropped');
  const ica = 'Index Name,Index Date,Open Index Value,High Index Value,Low Index Value,Closing Index Value,Points Change\nNifty 50,02-03-2024,22406.95,22419.55,22368.35,22378.4,39.65\n"Nifty Next 50",02-03-2024,-,-,-,60000,1\n';
  assert(NSE.parseIndexCloseAll(ica).c === 22378.4 && NSE.parseIndexCloseAll(ica).o === 22406.95 && NSE.parseIndexCloseAll(ica, 'NIFTY NEXT 50').c === 60000 && NSE.parseIndexCloseAll(ica, 'NIFTY NEXT 50').o === null && NSE.parseIndexCloseAll(ica, 'NIFTY 100') === null && NSE.parseIndexCloseAll('') === null && NSE.parseIndexCloseAll('a,b\n1,2') === null, 'nse: an index\'s bar read from NSE\'s daily index file by column name; an index that is not in the file, or a file that is not one, gives nothing');
  { const ib = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'index-bars.json'), 'utf8')); const b = ib['NIFTY 50']['2024-03-02']; const h24 = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'history', '2024.json'), 'utf8').catch(() => 'null'));
    const fri = h24 ? h24.index.c[h24.dates.indexOf('2024-03-01')] : null;
    assert(b.c === 22378.4 && /Business Today/.test(b.source) && Object.values(ib['NIFTY 50']).every(x => x.c > 0 && x.source && x.source.length > 40) && (fri == null || Math.abs(b.c - (fri + 39.65)) < 0.01), 'index-bars.json: every listed bar has a close and says where it comes from; 2 Mar 2024 is Friday\'s close on file plus the published 39.65 points'); }
  assert(/note/.test(E.remindersDue([{ date: '2026-11-23', days: 2, text: 'note' }], '2026-11-24') || '') && E.remindersDue([{ date: '2026-11-23', days: 2, text: 'note' }], '2026-11-25') === null && /check/.test(E.remindersDue([{ date: '2026-11-23', text: 'check' }], '2026-11-29') || ''), 'reminders: one with `days` shows for that many days; without it, for a week as before');
  // A18: weekend dates
  const vk = (d, o) => BF.visitKind(d, Object.assign({ to: '2026-11-20', weekendsOnly: false }, o));
  assert(vk('2024-03-02', {}) === null && vk('2024-03-02', { membersMode: true }) === null && vk('2024-03-02', { membersMode: true, onFile: true }) === 'weekend' && vk('2024-03-02', { onFile: true }) === null && vk('2024-03-04', { membersMode: true, onFile: true }) === 'weekday', 'backfill: a --members run tops up a weekend session that is already on file, however old (audit A20); no other run revisits it');
  assert(vk('2026-11-06') === 'weekday' && vk('2026-11-08') === 'weekend' && vk('2026-09-20') === null && vk('2019-10-27', { weekendsOnly: true }) === 'weekend' && vk('2019-10-28', { weekendsOnly: true }) === null && vk('2026-09-21') === 'weekday', 'backfill: a weekend date is tried when it is within 60 days of the end of the range, or always with --weekends (which leaves weekdays alone)');
  // A3: --to ends the data
  const lb = E.buildBars([synth(60, 500)], []); const D = lb.dates; const cut = E.clipBars(lb, D[300]); const anySym = Object.keys(lb.sym)[0];
  assert(cut.dates.length === 301 && cut.dates[300] === D[300] && cut.sym[anySym].c.length === 301 && cut.sym[anySym].c[300] === lb.sym[anySym].c[300] && (!lb.index || cut.index.c.length === 301) && lb.dates.length === 500 && E.clipBars(lb, '9999') === lb && E.clipBars(lb, null) === lb, 'clipBars: every series is cut at the last date on or before --to; the original is untouched and nothing is copied when there is nothing to cut');
  const evs = { built: 'test', sources: ['fr'], symbols: {} }; let n = 0; for (let k = 0; k < 60; k++) { const list = []; for (let i = 40 + (k % 7); i < 480; i += 21) list.push({ date: D[i], time: n++ % 2 ? '10:30' : '17:45', period: 'Q', src: 'fr' }); evs.symbols[Object.keys(lb.sym)[k]] = list; }
  const pp = { minWindow: 10, volx: 1.0 }; const asThen = PD.study(E.clipBars(lb, D[300]), evs, { params: pp }), withTo = PD.study(lb, evs, { params: pp, to: D[300] }), whole = PD.study(lb, evs, { params: pp });
  const openThen = asThen.rows.primary.trades.filter(t => t.reason === 'end of data');
  assert(asThen.rows.primary.trades.length > 10 && JSON.stringify(withTo.rows.primary.trades) === JSON.stringify(asThen.rows.primary.trades) && JSON.stringify(withTo.rows.desk.trades) === JSON.stringify(asThen.rows.desk.trades) && withTo.rows.primary.trades.every(t => t.exitDate <= D[300]) && whole.rows.primary.trades.some(t => t.exitDate > D[300]), `pead study: --to gives the trade list a run on that day gave — ${asThen.rows.primary.trades.length} trades, none exits after the window (${openThen.length} marked "end of data" there)`);
  const rThen = RV.study(E.clipBars(lb, D[400]), { params: { minEligible: 5, liquid: 0 } }), rTo = RV.study(lb, { params: { minEligible: 5, liquid: 0 }, to: D[400] });
  assert(rThen.rows.primary.trades.length > 10 && JSON.stringify(rTo.rows.primary.trades) === JSON.stringify(rThen.rows.primary.trades) && rTo.rows.primary.trades.every(t => t.exitDate <= D[400]), `reversal study: --to reproduces the run of that day (${rThen.rows.primary.trades.length} trades)`);
  // A1: the Results drift reading — forward / seen, the star, the seasons, the order
  const T = (sym, R, Rm, excess, reason) => ({ sym, R, entryDate: R, exitDate: R, entry: 100, stop: 95, exit: 100, bars: 3, ret: Rm * 5, Rm, excess, reason: reason || 'time', volx: 3, retR: 6 });
  const tr = [T('OLD', '2026-09-30', 3, 5), T('SEEN1', '2026-10-20', 2.5, 4), T('SEEN2', '2026-11-21', 1.2, -0.5), T('FWD0', '2026-11-24', 0.99, 3), T('FWD1', '2027-01-20', 1, 0.1, 'end of data'), T('FWD2', '2027-01-21', 4, 2), T('FWD3', '2027-01-19', -1, -3), T('FWD4', '2027-02-02', 1.5, null)];
  const DR = PD.driftReading(tr, [tr[5]]); const q1 = DR.seasons.find(x => x.key === '2027Q1'), q4 = DR.seasons.find(x => x.key === '2026Q4');
  assert(DR.seasons.length === 2 && q4.trades.map(t => t.sym).join() === 'SEEN1,SEEN2,FWD0' && q4.forward.n === 1 && q4.seen.n === 2 && q4.all.starred === 1 && /Sep-quarter 2026 results/.test(q4.label) && /Dec-quarter 2026 results \(reaction days Jan–Mar 2027\)/.test(q1.label), 'results drift: trades from 1 Oct 2026 by results season; a reaction day after 21 Nov 2026 is forward, on or before it is seen');
  assert(q1.trades.map(t => t.sym).join() === 'FWD2,FWD1,FWD3,FWD4' && q1.trades.map(t => t.promise).join() === 'true,true,false,false' && q1.trades[0].desk && !q1.trades[1].desk && q1.trades[1].open && DR.forward.n === 5 && DR.forward.starred === 2 && DR.forward.open === 1 && PD.showsPromise(tr[4]) && !PD.showsPromise(tr[3]) && !PD.showsPromise(tr[2]) && !PD.showsPromise(tr[7]), 'results drift: showing promise = at least +1R and ahead of the index (0.99R, behind the index and no index figure do not qualify); starred trades come first, largest R first, then the rest by date');
  const mdl = PD.driftMarkdown(DR, '2027-03-31').join('\n'); const md0 = PD.driftMarkdown(PD.driftReading([tr[1]], []), '2026-11-20').join('\n');
  assert(/\*\*Forward trades so far: 5\*\*/.test(mdl) && /\| ★ \| \*\*FWD2\*\* \|/.test(mdl) && /\|  \| FWD3 \|/.test(mdl) && /open, 3 bars/.test(mdl) && /\*\*No forward trade yet\*\*/.test(md0) && PD.DRIFT.frozen === '2026-11-21' && PD.RULE.hold === 20 && PD.RULE.decile === 0.9 && PD.RULE.volx === 2 && PD.RULE.atrMult === 2, 'results drift: the report section marks starred rows and says when no forward trade exists; the frozen rule is the 13 Nov rule'); }

// 15. scripts/paper-books.mjs end to end on a synthetic store (A21, 23 Nov 2026): the live books as of a close, and the reading rule tried on the years before them
{ const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'books-')); const sf = synth(60, 700); const D = sf.dates; const fundName = 'TEST MOMENTUM 50'; const from = D[650];
  await fs.mkdir(path.join(dir, 'hist')); await fs.mkdir(path.join(dir, 'bm')); await fs.writeFile(path.join(dir, 'hist', '2025.json'), JSON.stringify(sf));
  const px = k => +(1000 * Math.pow(1.0004, k) * (1 + 0.02 * Math.sin(k / 9))).toFixed(2); const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; const site = d => `${d.slice(8)} ${mon[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  await fs.writeFile(path.join(dir, 'bm', `${fundName}_Historical_TR_x.csv`), ['"Index Name","Date","Total Returns Index"', ...D.map((d, k) => `"${fundName}","${site(d)}","${px(k)}"`).reverse()].join('\n'));
  await fs.writeFile(path.join(dir, 'live.json'), JSON.stringify({ [fundName]: Object.fromEntries(D.slice(650).map((d, k) => [d, px(650 + k)])) }));
  await fs.writeFile(path.join(dir, 'config.json'), JSON.stringify({ risk: { capital: 500000 }, paper: { from, capital: 500000, books: 21, fund: fundName, benchmarks: [fundName, 'NIFTY 50'] } }));
  await fs.writeFile(path.join(dir, 'sectors.json'), JSON.stringify({ map: custom }));
  const base = ['--hist', path.join(dir, 'hist'), '--config', path.join(dir, 'config.json'), '--live', path.join(dir, 'live.json'), '--benchmarks', path.join(dir, 'bm'), '--sectors', path.join(dir, 'sectors.json'), '--adjust', path.join(dir, 'none.json'), '--no-members', '--out', path.join(dir, 'out')];
  const run = extra => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'paper-books.mjs'), ...base, ...extra], { encoding: 'utf8' }); const err = r => r.status ? '\n' + String(r.stderr).split('\n').slice(0, 6).join('\n') : '';
  const r1 = run(['--to', D[660], '--write']); const lb = E.buildBars([sf], []); const want = M.paperBooks(E.clipBars(lb, D[660]), {}, custom, { from, books: 21, fund: fundName, capital: 500000, benchmarks: { [fundName]: Object.fromEntries(D.slice(650, 661).map((d, k) => [d, px(650 + k)])) } });
  const f1 = r1.status === 0 ? await fs.readFile(path.join(dir, 'out', `momentum-books-${D[660]}.md`), 'utf8').catch(() => '') : '';
  assert(r1.status === 0 && f1.includes(`# The twenty-one paper books — as of ${D[660]}`) && f1.includes('11 of 21 books started') && (f1.match(/^\| \d+ \| \d{4}-\d\d-\d\d \|/gm) || []).length === 11 && f1.includes(`| 1 | ${from} | 11 | ₹${want.rows[0].value} |`) && f1.includes(`Digest line: ${M.booksLine(want)}`) && /\*\*No reading:\*\* 10 book\(s\) have not started/.test(f1),
    `paper-books --to: eleven books on the eleventh day, book 1's value and the digest line as the engine gives them, no reading while ten are pending${err(r1)}`);
  const r2 = run([]); const all = M.paperBooks(lb, {}, custom, { from, books: 21, fund: fundName, capital: 500000, benchmarks: { [fundName]: Object.fromEntries(D.slice(650).map((d, k) => [d, px(650 + k)])) } });
  assert(r2.status === 0 && /21 of 21 books started/.test(r2.stdout) && /not frozen yet/.test(r2.stdout) && /\*\*Not the reading day yet\*\* — the first session on or after /.test(r2.stdout) && r2.stdout.includes(`**A** ${all.A} of 21 ahead`) && all.due === false, `paper-books: all 21 started, start days not frozen, the reading named but not due${err(r2)}`);
  const inr = x => (x < 0 ? '−' : '') + '₹' + Math.round(Math.abs(x)).toLocaleString('en-IN');
  assert(r2.stdout.includes(`**As the actual investment** — ₹5,00,000 a book: the median book has made ${inr(all.ret.median * 500000)};`) && r2.stdout.includes(`the median margin is **${inr(all.G * 500000)}** ${all.G >= 0 ? 'ahead of' : 'behind'} the fund`), `paper-books: the books read as the actual investment — the median margin over the fund in rupees on ₹5,00,000 (${inr(all.G * 500000)})`);
  const r3 = run(['--history', '--step', '40', '--write']); const f3 = r3.status === 0 ? await fs.readFile(path.join(dir, 'out', (await fs.readdir(path.join(dir, 'out'))).find(f => /^momentum-books-history-/.test(f))), 'utf8') : '';
  const rd = (f3.match(/^\| \d{4}-\d\d-\d\d \| \d{4}-\d\d-\d\d \| \d{4}-\d\d-\d\d \|.*$/gm) || []).map(l => l.split('|').map(x => x.trim()));
  assert(r3.status === 0 && rd.length >= 5 && rd.every(c => c[3] < from && c[1] < c[2] && c[2] < c[3] && ['ahead', 'level', 'behind'].includes(c[10]) && /^(ahead|monitor|monitor, loses less)$/.test(c[11])) && new RegExp(`All anchors .*: ${rd.length} readings — ahead \\d+ \\(\\d+%\\), level \\d+`).test(f3) && /Non-overlapping only: \d+ readings/.test(f3) && /total return/.test(f3),
    `paper-books --history: ${rd.length} readings on the synthetic years, every one read before the first live day (${from}), each with a verdict by the rule${err(r3)}`);
  // one reading re-made by hand: 21 books from the anchor, read six calendar months after the last one starts
  if (rd.length) { const c = rd[0]; const a = D.indexOf(c[1]); const tr = Object.fromEntries(D.map((d, k) => [d, px(k)])); const hb = M.paperBooks(E.clipBars(lb, c[3]), {}, custom, { from: c[1], starts: D.slice(a, a + 21), books: 21, fund: fundName, capital: 500000, benchmarks: { [fundName]: tr } });
    const pts = x => (x >= 0 ? '+' : '') + (x * 100).toFixed(1);
    assert(c[2] === D[a + 20] && hb.readingFrom <= c[3] && D[D.indexOf(c[3]) - 1] < hb.readingFrom && c[5] === pts(hb.G) && +c[7] === hb.A && c[10] === hb.reading.ret && c[11] === hb.reading.verdict, `paper-books --history: the first reading (${c[1]} → ${c[3]}) re-made by hand — G ${c[5]} pts, ${c[7]} of 21 ahead, ${c[11]}`); }
  await fs.rm(dir, { recursive: true, force: true }); }

// 16. A22, step 1 (25 Nov 2026): the series each bar came from — kept by the daily job in the snapshot and the history beside the rows, read
//     back by the bars, and said of the paper books' holdings and fills. No rule reads it: a book with the series on record trades as one without.
{ // the payload as NSE served it on 25 Nov 2026: every stock row names its series, the index row has null
  const row = (symbol, series, lastPrice, previousClose) => ({ priority: 0, identifier: symbol + series + 'N', symbol, series, marketType: 'N', open: previousClose, dayHigh: Math.max(lastPrice, previousClose), dayLow: Math.min(lastPrice, previousClose), previousClose, lastPrice, change: +(lastPrice - previousClose).toFixed(2), pChange: +((lastPrice / previousClose - 1) * 100).toFixed(2), totalTradedVolume: 1000, totalTradedValue: 5e8, yearHigh: 900, yearLow: 100, perChange30d: 1, lastUpdateTime: '2026-11-25 16:00:00' });
  const pay = { data: { timestamp: '25-Nov-2026 16:00:00', data: [{ priority: 1, identifier: 'NIFTY 50', symbol: 'NIFTY 50', series: null, marketType: null, open: 25000, dayHigh: 25100, dayLow: 24900, previousClose: 25000, lastPrice: 25050, change: 50, pChange: 0.2, totalTradedVolume: 1, totalTradedValue: 1, yearHigh: 26000, yearLow: 22000, perChange30d: 0, lastUpdateTime: '2026-11-25 16:00:00' },
    row('PLAIN', 'EQ', 101, 100), row('HFCL', 'BE', 169.67, 178.6), row('EMBASSY', 'RR', 418.95, 419.97), row('ZED', 'BZ', 10.5, 10)] } };
  const rs = E.rowsFromNseApi(pay); const by = Object.fromEntries(rs.map(r => [r.sym, r]));
  assert(by.PLAIN.series === 'EQ' && by.HFCL.series === 'BE' && by.EMBASSY.series === 'RR' && by['NIFTY 50'].series === null && rows.every(r => r.series === null), 'series: the market-watch row keeps the series NSE names; the index row and a payload without the field give null');
  const d1 = E.toSnapshotDoc(rs, '2026-11-25', '16:00', 'nse-api'); const bare = E.toSnapshotDoc(rs.map(r => Object.assign({}, r, { series: null })), '2026-11-25', '16:00', 'nse-api');
  assert(JSON.stringify(d1.series) === '{"HFCL":"BE","EMBASSY":"RR","ZED":"BZ"}' && JSON.stringify(d1.rows) === JSON.stringify(bare.rows) && d1.count === 4 && !('series' in bare) && !('series' in doc) && d1.rows.HFCL.length === E.F.length,
    'series: the snapshot lists the names that are not in EQ beside the rows; the rows are what they were, and a source that names no series leaves no list');
  // the history file: the day's list under series[date]; the arrays as before; a snapshot speaks for its own rows only
  const hf1 = { year: 2026, dates: [], symbols: {}, index: null }, hf0 = { year: 2026, dates: [], symbols: {}, index: null }; E.appendSnapshotToHistory(hf1, d1); E.appendSnapshotToHistory(hf0, bare);
  assert(JSON.stringify(hf1.series) === '{"2026-11-25":{"HFCL":"BE","EMBASSY":"RR","ZED":"BZ"}}' && !('series' in hf0) && JSON.stringify(hf1.symbols) === JSON.stringify(hf0.symbols) && JSON.stringify(hf1.index) === JSON.stringify(hf0.index) && hf1.dates.join() === hf0.dates.join(),
    'series: the history file keeps the day\'s list under series[date]; dates, bars and index are the same with and without it');
  hf1.series['2026-11-25'].PASTMEMBER = 'BE';   // a past member's bar, loaded by the backfill: not in the daily job's snapshot
  E.appendSnapshotToHistory(hf1, E.toSnapshotDoc(rs.map(r => (r.sym === 'HFCL' ? Object.assign({}, r, { series: 'EQ' }) : r)), '2026-11-25', '16:05', 'nse-api'));
  E.appendSnapshotToHistory(hf1, { date: '2026-11-25', rows: {}, index: { name: 'NIFTY 50', open: 1, high: 1, low: 1, ltp: 25050 } });   // an index repair names no series
  assert(JSON.stringify(hf1.series['2026-11-25']) === '{"EMBASSY":"RR","ZED":"BZ","PASTMEMBER":"BE"}', 'series: a later snapshot of the same day corrects its own names (HFCL back in EQ), keeps a name it does not carry, and an index repair touches nothing');
  // the bars: series by date, history over snapshot; seriesAt
  const d0 = E.toSnapshotDoc(rs.map(r => Object.assign({}, r, { series: null })), '2026-11-24', '16:00', 'nse-api'); const snapOnly = E.toSnapshotDoc(rs, '2026-11-26', '16:00', 'nse-api');
  const hfB = { year: 2026, dates: [], symbols: {}, index: null }; E.appendSnapshotToHistory(hfB, d0); E.appendSnapshotToHistory(hfB, d1);
  const sb = E.buildBars([hfB], [snapOnly]); const old = E.buildBars([hf0], []);
  assert(sb.dates.join() === '2026-11-24,2026-11-25,2026-11-26' && E.seriesAt(sb, 'HFCL', 1) === 'BE' && E.seriesAt(sb, 'PLAIN', 1) === 'EQ' && E.seriesAt(sb, 'HFCL', 2) === 'BE' && E.seriesAt(sb, 'EMBASSY', 2) === 'RR' && E.seriesAt(sb, 'HFCL', 0) === null && E.seriesAt(sb, 'NOBAR', 1) === null && E.seriesAt(E.clipBars(sb, '2026-11-25'), 'ZED', 1) === 'BZ'
    && JSON.stringify(old.series) === '{}' && E.seriesAt(old, 'HFCL', 0) === null && E.T2T.join() === 'BE,BZ', 'series: the bars carry it by date from the history and from a snapshot; EQ for a bar not listed on a recorded day, null on a day not on record or without a bar');
  // bandAt: trade-for-trade and 4.9% or more from the previous close
  const mkBars = (dates, closes, series) => ({ dates, sym: Object.fromEntries(Object.entries(closes).map(([k, c]) => [k, { o: c, h: c, l: c, c, v: c.map(() => 1), t: c.map(() => 10) }])), index: null, extras: {}, series });
  const dd = ['2026-01-01', '2026-01-02', '2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08'];
  const tb = mkBars(dd, { X: [100, 100, 95, 95, 99.75, 99.75], Y: [50, 51, 52, 53, 54, 56.7], Q: [10, 9.5, 9.2, null, 9.2, 9.66] }, { [dd[1]]: { Q: 'BE' }, [dd[2]]: { X: 'BE', Q: 'BE' }, [dd[3]]: { X: 'BE' }, [dd[4]]: { X: 'BE', Q: 'BZ' }, [dd[5]]: { Y: 'BE', Q: 'BZ' } });
  const bx = (sym, i) => M.bandAt(tb, sym, i);
  assert(bx('X', 2).band === 'lower' && bx('X', 2).pct === -5 && bx('X', 4).band === 'upper' && bx('X', 3).band === null && bx('X', 3).t2t === true && bx('X', 5).t2t === false && bx('X', 5).band === null && bx('Y', 5).band === 'upper' && bx('Q', 1).band === 'lower'
    && bx('X', 0).t2t === null && bx('X', 0).series === null && bx('Q', 4).band === null && bx('Q', 4).pct === null && bx('Q', 5).band === 'upper' && M.BAND === 4.9,
    'bandAt: a BE / BZ share that closes 4.9% or more from the day before is at its band; the same move in EQ is not; no band without the previous day\'s close or on a day whose series are not on record');
  // t2tReport: holdings in trade-for-trade today, fills at a band, and their part of the profit
  const eqv = dd.map((d, k) => ({ date: d, value: 500000 + k * 20 })); const trd = [
    { sym: 'X', entryDate: dd[1], exitDate: dd[2], pnl: -50, reason: 'trailing stop' },   // sold at the lower band: doubtful
    { sym: 'X', entryDate: dd[4], exitDate: dd[5], pnl: 10, reason: 'end of data' },       // bought at the upper band: doubtful; back in EQ today, so not "held in trade-for-trade"
    { sym: 'Y', entryDate: dd[0], exitDate: dd[5], pnl: 200, reason: 'end of data' },      // open, in BE today, at its upper band
    { sym: 'Q', entryDate: dd[1], exitDate: dd[5], pnl: -30, reason: 'rank 31' }];         // bought at the lower band, sold at the upper one: at a band, the easy side both times
  const T = M.t2tReport(tb, trd, eqv, 500000);
  assert(T.days === 6 && T.known === 5 && T.from === dd[1] && T.today === true && T.held.length === 1 && T.held[0].sym === 'Y' && T.held[0].series === 'BE' && T.held[0].band === 'upper' && T.held[0].since === dd[5]
    && T.fills.map(f => `${f.date} ${f.side} ${f.sym} ${f.band} ${f.doubtful}`).join('; ') === `${dd[1]} buy Q lower false; ${dd[2]} sell X lower true; ${dd[4]} buy X upper true; ${dd[5]} sell Q upper false` && T.doubtful === 2 && T.pnl === 130 && T.profit === 100 && T.share === 1.3,
    't2tReport: the holding in BE today, the four trades made at a band — a sale at the lower and a purchase at the upper marked doubtful — and the profit of the trades held through a trade-for-trade day over the book\'s');
  assert(M.t2tReport(tb, trd, eqv.map(e => ({ date: e.date, value: 499000 })), 500000).share === null && M.t2tLine(M.t2tReport(tb, trd.slice(0, 1), eqv, 500000), dd[5], 1) === null && M.t2tLine(null) === null,
    't2tReport: no share of a book that is not in profit; t2tLine: nothing to say on a day without a holding in trade-for-trade or a trade at a band');
  const line = M.t2tLine(T, dd[5], 1);
  assert(/^• TRADE-FOR-TRADE — reported, no rule reads it \(A22\): held: Y BE at its upper band today \(\+5\.0%\) · today: sold Q at its upper band \(\+5\.0%\)$/.test(line), 't2tLine: the holding with its series and band, and today\'s trade at a band; a past fill is left to the site');
  // the paper book and the twenty-one books: the same trades with and without the series on record; holdings and fills said, shares merged by book
  const lb0 = E.buildBars([synth(60, 500)], []); const D = lb0.dates; const L = D.length - 1; const from = D[340]; const opt = { from, capital: 500000, books: 5, fund: 'F', benchmarks: { F: Object.fromEntries(D.slice(330).map((d, k) => [d, 1000 + k])) } };
  const B0 = M.paperBooks(lb0, {}, custom, opt); const p0 = B0.list[0]; const H = p0.positions[0].sym; const allHeld = [...new Set(B0.list.flatMap(pb => pb.positions.map(x => x.sym)))];
  const lb1 = E.buildBars([synth(60, 500)], []); for (let i = L - 4; i <= L; i++) lb1.series[D[i]] = i >= L - 2 ? { [H]: 'BE' } : {};   // five days on record, H in BE on the last three
  const B1 = M.paperBooks(lb1, {}, custom, opt); const p1 = B1.list[0]; const strip = pb => JSON.stringify({ v: pb.value, e: pb.equity, p: pb.positions.map(x => [x.sym, x.qty, x.entry, x.stop]), b: pb.buys.map(x => [x.sym, x.qty]), s: pb.sells.map(x => [x.sym, x.qty, x.reason]), n: pb.trades });
  assert(B1.list.length === 5 && B1.list.every((pb, k) => strip(pb) === strip(B0.list[k])) && JSON.stringify(B1.rows.map(r => [r.ret, r.gap, r.maxDrawdown])) === JSON.stringify(B0.rows.map(r => [r.ret, r.gap, r.maxDrawdown])) && B1.G === B0.G && B1.A === B0.A,
    'paper books: with the series on record every book holds, buys, sells and is worth what it was without — the series is said, never acted on');
  const hk = B1.rows.filter(r => r.t2t.includes(H)).map(r => r.k);
  assert(p0.positions.every(x => x.series === null) && p0.t2t.known === 0 && p0.t2t.today === false && B0.t2t.held.length === 0 && p1.positions.find(x => x.sym === H).series === 'BE' && p1.positions.filter(x => x.sym !== H && !x.noBar).every(x => x.series === 'EQ') && p1.t2t.known === 5 && p1.t2t.from === D[L - 4] && p1.t2t.today === true
    && p1.t2t.held.length === 1 && p1.t2t.held[0].sym === H && p1.t2t.held[0].since === D[L - 2] && B1.t2t.held.length === 1 && B1.t2t.held[0].books.join() === hk.join() && hk.includes(1) && B1.t2t.medianBooks.length === 1 && B1.rows.every(r => 'bandFills' in r && 't2tShare' in r),
    `paper books: ${H} is named as held in BE since ${D[L - 2]}, by the books that hold it (${hk.join(', ')} of 5); a book without the series on record says so (known 0) and names nothing`);
  const dg0 = M.paperDigest(p0, E.fmt, B0), dg1 = M.paperDigest(p1, E.fmt, B1); const extra = dg1.split('\n').filter(l => !dg0.split('\n').includes(l));
  assert(!/TRADE-FOR-TRADE/.test(dg0) && extra.length === 1 && extra[0].startsWith(`• TRADE-FOR-TRADE — reported, no rule reads it (A22): held: ${H} BE`) && extra[0].endsWith(hk.length === 5 ? ', all books' : `, ${hk.length} of 5 books`) && dg1.split('\n').length === dg0.split('\n').length + 1,
    'paperDigest: one line more on a day a holding is in trade-for-trade, under the books\' line; the block is otherwise the same, and has no such line on a day there is nothing to say');
  // the live list on the membership list (step 1 (v)): a name that is not a member is not ranked, though it has a bar
  const selAll = M.selectAt(lb0, L, {}, custom), top = selAll.picks[0].sym, selMem = M.selectAt(lb0, L, {}, custom, s => s !== top);
  assert(selMem.picks.every(r => r.sym !== top) && selMem.picks[0].sym === selAll.picks.filter(r => r.sym !== top)[0].sym && selMem.picks[0].rank === 1 && JSON.stringify(selMem.gate) === JSON.stringify(selAll.gate), 'live list: ranked with the membership filter, a non-member with a bar today is left out and the rest move up; the gate is the same');
  // the backfill: the rows it adds carry their series on a new day or a day already on record, and not on a day on file without a record
  const BF = await import('./backfill.mjs'); const brow = (sym, series, c) => ({ sym, series, o: c, h: c, l: c, c, v: 10, t: 1 });
  const mr = BF.membersRows([brow('PLAIN', 'EQ', 100), brow('TFT', 'BE', 50), brow('REIT', 'RR', 400)], '2026-11-25', { ever: new Set(['PLAIN', 'TFT', 'REIT']), canon: sym => ({ sym }), has: () => false });
  assert(JSON.stringify(mr.series) === '{"TFT":"BE","REIT":"RR"}' && BF.seriesKnown({ dates: ['2026-11-25'] }, '2026-11-25', 0) === false && BF.seriesKnown({ dates: [] }, '2026-11-25', -1) === true && BF.seriesKnown({ series: { '2026-11-25': {} } }, '2026-11-25', 0) === true,
    'backfill: the rows added name their series; they are written on a day new to the file or already on record, and held back on an old day whose other bars are of unknown series'); }

// 17. A22, step 2 (25 Nov 2026): the fill rule at the band as a switch in the momentum engine (bandFill: 'off' by default), the series of the bars
//     already on file written by the members top-up, and the backtest script's guard. Hypothesis: reports/momentum-fill-hypothesis-2026-11-25.md.
{ const mkB = () => { const b = E.buildBars([synth(60, 500)], []); for (const d of b.dates) b.series[d] = {}; return b; };   // every day on record, every bar in EQ
  const D = mkB().dates; const from = D[300]; const run = (bars, bandFill = 'off') => M.simulate(bars, { compound: true, bandFill }, custom, { from, capital: 500000, stale: 20 }); const dflt = bars => M.simulate(bars, { compound: true }, custom, { from, capital: 500000, stale: 20 });
  const key = sim => JSON.stringify([sim.trades, sim.equity]);
  const plain = E.buildBars([synth(60, 500)], []); const base = run(mkB());
  assert(M.DEFAULTS.bandFill === 'both' && key(dflt(plain)) === key(run(plain)) && key(run(plain, 'both')) === key(run(plain)) && key(run(mkB(), 'both')) === key(base) && key(run(mkB(), 'sell')) === key(base) && run(plain, 'both').seriesDays === 0 && base.seriesDays === base.equity.length && base.trades.every(t => !('deferred' in t)),
    'bandFill: on by default since 25 Nov 2026; without the series on record, or with every bar in EQ, the run with the rule on is the run with it off, trade for trade');
  // a sale: the trailing stop falls due on a day the share is locked at its lower band, and again the next day; it is made on the third
  // (the synthetic run has no stop of its own: one is made — a holding falls 30% on its fourth day, in BE, and is locked 6% lower the day after)
  const tr = base.trades.find(t => D.indexOf(t.exitDate) - D.indexOf(t.entryDate) >= 8); const X = tr.sym, b0 = D.indexOf(tr.entryDate) + 3;
  const lock = bars => { const c = bars.sym[X].c; c[b0] = +(c[b0 - 1] * 0.7).toFixed(2); c[b0 + 1] = +(c[b0] * 0.94).toFixed(2); c[b0 + 2] = +(c[b0 + 1] * 1.01).toFixed(2); bars.series[D[b0]][X] = 'BE'; bars.series[D[b0 + 1]][X] = 'BE'; bars.series[D[b0 + 2]][X] = 'BE'; return bars; };
  const off = run(lock(mkB())), both = run(lock(mkB()), 'both'), sellOnly = run(lock(mkB()), 'sell'); const tOff = off.trades.find(t => t.sym === X && t.entryDate === tr.entryDate), tOn = both.trades.find(t => t.sym === X && t.entryDate === tr.entryDate), tS = sellOnly.trades.find(t => t.sym === X && t.entryDate === tr.entryDate);
  assert(tOff.exitDate === D[b0] && tOff.reason === 'trailing stop' && !('deferred' in tOff) && tOn.exitDate === D[b0 + 2] && tOn.reason === 'trailing stop' && tOn.deferred === 2 && tOn.dueDate === D[b0] && tOn.exit < tOff.exit && tOn.qty === tOff.qty && both.unfilled.sells === 1 && both.unfilled.sellDays === 2 && tS.exitDate === tOn.exitDate && tS.exit === tOn.exit && off.unfilled.sells === 0,
    `bandFill: ${X}'s stop falls due on ${D[b0]} with the share at its lower band; with the rule off it is sold that close, with it on (both, or sales only) it is sold two closes later at the lower price, marked two bars late`);
  assert(key(dflt(lock(mkB()))) === key(both) && both.equity.find(e => e.date === D[b0]).positions >= off.equity.find(e => e.date === D[b0]).positions && both.equity.find(e => e.date === D[b0 + 1]).invested > 0 && M.stats(both).band.deferred === 1 && M.stats(both).band.deferredBars === 2 && M.stats(both).band.mode === 'both' && M.stats(off).band.mode === 'off' && M.stats(both).band.seriesDays === both.equity.length,
    'bandFill: while the sale is due the share is still held (its slot is not free to refill); stats count the sales made late and the bars they waited');
  // a purchase: the share closes at its upper band on the day the book would buy it — not bought, and the slot is not handed to the next name
  const bt = [...base.trades].sort((x, y) => y.entryDate.localeCompare(x.entryDate))[0]; const Y = bt.sym, e0 = D.indexOf(bt.entryDate); const bought = (sim, d) => sim.trades.filter(t => t.entryDate === d).length;
  const lockUp = bars => { const c = bars.sym[Y].c; c[e0] = +(c[e0 - 1] * 1.06).toFixed(2); bars.series[D[e0]][Y] = 'BZ'; return bars; };
  const offB = run(lockUp(mkB())), onB = run(lockUp(mkB()), 'both'), sellB = run(lockUp(mkB()), 'sell'); const at = (sim, sym, d) => sim.trades.some(t => t.sym === sym && t.entryDate === d);
  assert(at(offB, Y, D[e0]) && !at(onB, Y, D[e0]) && at(sellB, Y, D[e0]) && onB.unfilled.buys >= 1 && sellB.unfilled.buys === 0 && bought(onB, D[e0]) === bought(offB, D[e0]) - 1 && onB.equity.find(e => e.date === D[e0]).positions === offB.equity.find(e => e.date === D[e0]).positions - 1,
    `bandFill: ${Y} closes at its upper band on ${D[e0]}, the day the book would buy it — bought with the rule off or sales-only, not bought with both sides on, and nothing else is bought in its place that day`);
  // the paper books do not take the rule: fixed on 23 Nov, before it existed
  const pbOff = M.paperBook(lock(mkB()), {}, custom, { from, capital: 500000 }), pbOn = M.paperBook(lock(mkB()), { bandFill: 'both' }, custom, { from, capital: 500000 });
  assert(pbOn.params.bandFill === 'off' && pbOn.value === pbOff.value && JSON.stringify(pbOn.equity) === JSON.stringify(pbOff.equity) && pbOn.trades === pbOff.trades, 'paper books: bandFill is off whatever the parameters say — the books buy and sell at the close, as fixed on 23 Nov');
  // the backfill's series pass: the day's series for the bars already on file, from the bhavcopy the members top-up reads anyway
  const BF = await import('./backfill.mjs'); const brow = (sym, series, c) => ({ sym, series, o: c, h: c, l: c, c, v: 10, t: 1 });
  const dayRows = [brow('PLAIN', 'EQ', 100), brow('TFT', 'BE', 50), brow('OLDNAME', 'BZ', 5), brow('REIT', 'RR', 400), brow('NEVER', 'BE', 9), brow('NOTONFILE', 'BE', 7), brow('ZERO', 'BE', 0)];
  const ms = BF.memberSeries(dayRows, '2020-01-02', { ever: new Set(['PLAIN', 'TFT', 'NEWNAME', 'REIT', 'NOTONFILE', 'ZERO', 'GHOST']), canon: sym => ({ sym: sym === 'OLDNAME' ? 'NEWNAME' : sym }) });
  const bar = v => ({ o: [1, v], h: [1, v], l: [1, v], c: [1, v], v: [1, 1], t: [1, 1] }); const hfile = { year: 2020, dates: ['2020-01-01', '2020-01-02'], symbols: { PLAIN: bar(100), TFT: bar(50), NEWNAME: bar(5), REIT: bar(400), NOTONFILE: bar(null), GHOST: bar(3) }, index: null };
  const w = BF.writeDaySeries(hfile, '2020-01-02', ms, new Set(['PLAIN', 'TFT', 'NEWNAME', 'REIT', 'NEVER', 'NOTONFILE']));
  assert(JSON.stringify(ms) === '{"TFT":"BE","NEWNAME":"BZ","REIT":"RR","NOTONFILE":"BE"}' && JSON.stringify(hfile.series) === '{"2020-01-02":{"TFT":"BE","NEWNAME":"BZ","REIT":"RR"}}' && w.listed === 3 && w.unmatched === 1 && BF.writeDaySeries(hfile, '2019-01-01', ms).listed === 0 && !('2019-01-01' in hfile.series),
    'backfill series pass: a visited day gets the series of every member bar on file that is not in EQ, under today\'s ticker; a name without a bar that day is not listed, a bar with no row in the bhavcopy is counted, and a day not on file is left alone');
  const sb2 = E.buildBars([hfile], []); assert(E.seriesAt(sb2, 'TFT', 1) === 'BE' && E.seriesAt(sb2, 'PLAIN', 1) === 'EQ' && E.seriesAt(sb2, 'TFT', 0) === null, 'backfill series pass: read back by the bars — BE, EQ for the rest of the day, and nothing for a day the pass has not visited');
  // the backtest script: bandFill needs the series; it stops on a store without them and runs when told to
  { const out = path.join(tmp, 'out-bandfill'); const args = [path.join(ROOT, 'scripts', 'backtest-momentum.mjs'), '--hist', path.join(tmp, 'hist'), '--out', out, '--set', 'bandFill=both'];
    const stop = spawnSync(process.execPath, args, { encoding: 'utf8' }); const go = spawnSync(process.execPath, [...args, '--allow-partial-series'], { encoding: 'utf8' }); const wr = go.status === 0 ? await fs.readdir(out).catch(() => []) : []; const mdf = wr.find(f => /^momentum-.*\.md$/.test(f) && !/-closefill|-bandsell/.test(f));
    const txt = mdf ? await fs.readFile(path.join(out, mdf), 'utf8') : '';
    assert(stop.status === 2 && /needs the series of the bars/.test(stop.stderr) && go.status === 0 && mdf && /## Fill rule at the band \(A22\)/.test(txt) && /Series on record for \*\*0 of \d+\*\* days/.test(txt) && /sales not made on the day they fell due: \*\*0\*\*/.test(txt),
      'backtest-momentum --set bandFill=both: asked for by name it refuses a store without the series, runs with --allow-partial-series, and the report says how many days the rule could act on' + (go.status ? '\n' + String(go.stderr).split('\n').slice(0, 6).join('\n') : '')); } }

// 18. Results drift card, the owner's "buy if you can" tag (1 Dec 2026): the first five sessions of an open trade, no low at the stop,
//     and a last close above the stop and at most 3% over the rule's entry. drift.js works it out in the browser; the rule is read here.
{ const DR = require(path.join(ROOT, 'drift.js')); const dates = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7']; const T = (sym, entryDate, o) => Object.assign({ sym, R: 'r-' + sym, entryDate, entry: 100, stop: 92, open: true }, o || {});
  const D = { seasons: [{ trades: [T('NEW', 'd7'), T('FOUR', 'd3'), T('FIVE', 'd2'), T('RAN', 'd5'), T('EDGE', 'd5'), T('STOPPED', 'd4'), T('UNDER', 'd6'), T('SHUT', 'd6', { open: false }), T('GAP', 'd5'), T('OLD', 'd0')] }, { trades: [T('LATER', 'd6')] }] };
  const px = { NEW: 101, FOUR: 99, FIVE: 100, RAN: 103.5, EDGE: 103, STOPPED: 100, UNDER: 92, SHUT: 100, GAP: 100, OLD: 100, LATER: 95 };
  const rows = d => { const o = {}; for (const [s, c] of Object.entries(px)) o[s] = { low: c - 1, ltp: c }; if (d === 'd5') o.STOPPED = { low: 91.5, ltp: 99 }; if (d === 'd6') delete o.GAP; return o; };
  const f = DR.freshTrades(D, dates, rows); const keys = Object.keys(f).sort().join();
  assert(DR.FRESH.sessions === 5 && DR.FRESH.above === 0.03 && keys === 'EDGE|r-EDGE,FOUR|r-FOUR,LATER|r-LATER,NEW|r-NEW',
    `drift tag: carried by an open trade in its first five sessions with the last close above the stop and at most 3% over the entry, in any season — and by nothing else (${keys})`);
  assert(f['NEW|r-NEW'].bar === 0 && f['FOUR|r-FOUR'].bar === 4 && !f['FIVE|r-FIVE'] && f['EDGE|r-EDGE'].over === 3 && !f['RAN|r-RAN'] && f['LATER|r-LATER'].over === -5 && f['LATER|r-LATER'].close === 95,
    'drift tag: the entry day is session 1 and the fifth session is the last; exactly 3% over the entry still counts and 3.5% does not; a close under the entry counts while it is above the stop');
  assert(!f['STOPPED|r-STOPPED'] && !f['UNDER|r-UNDER'] && !f['SHUT|r-SHUT'] && !f['GAP|r-GAP'] && !f['OLD|r-OLD'],
    'drift tag: not on a trade whose low has touched the stop since the entry, whose last close is at the stop, that the list has closed, that has a session without a row, or whose entry day is not on file');
  assert(Object.keys(DR.freshTrades(D, dates, rows, { sessions: 1 })).join() === 'NEW|r-NEW' && Object.keys(DR.freshTrades(D, [], rows)).length === 0 && Object.keys(DR.freshTrades(D, dates, () => null)).length === 0,
    'drift tag: with a one-session window only the entry day carries it; no dates or no snapshots, no tag'); }

// 19. a reminder is printed once (owner, 2 Dec 2026): in the first digest on or after its date, told by the date of the digest before — the
//     30 Nov and 1 Dec 2026 digests carried the 25 Nov reminder for the fourth and fifth time and went out as two messages
{ const R = [{ date: '2026-11-25', text: 'slot ladder' }, { date: '2026-11-30', text: 'month-end', repeat: 'monthly' }, { date: '2026-12-01', text: 'monthly re-run', repeat: 'monthly' }, { date: '2026-12-05', text: 'falls on a Saturday' }, { date: '2026-12-15', days: 2, text: 'two-day note' }];
  const due = (today, prev) => (E.remindersDue(R, today, undefined, prev) || '').split('\n').slice(1).map(l => l.slice(2, 12)).join();
  assert(due('2026-11-25', '2026-11-23') === '2026-11-25' && due('2026-11-26', '2026-11-25') === '' && due('2026-11-27', '2026-11-26') === '', 'reminders, printed once: on its date, and not in the digests after it');
  assert(due('2026-11-30', '2026-11-27') === '2026-11-30' && due('2026-12-01', '2026-11-30') === '2026-12-01' && due('2026-12-02', '2026-12-01') === '', 'reminders, printed once: 30 Nov and 1 Dec 2026 each carry the one that fell due that day (they carried two and three)');
  assert(due('2026-12-07', '2026-12-04') === '2026-12-05' && due('2026-12-08', '2026-12-07') === '', 'reminders, printed once: one dated on a day without a digest is in the next digest, once');
  assert(due('2026-11-30', '2026-11-24') === '2026-11-25,2026-11-30' && due('2026-12-03', '2026-11-24') === '2026-11-30,2026-12-01', 'reminders, printed once: after days without a digest the missed ones come together — and one more than a week old has lapsed, as before');
  assert(due('2026-12-15', '2026-12-14') === '2026-12-15' && due('2026-12-16', '2026-12-15') === '2026-12-15' && due('2026-12-17', '2026-12-16') === '', 'reminders, printed once: a note with `days` keeps its days');
  assert(due('2026-11-25', null) === '2026-11-25' && due('2026-11-27', null) === '2026-11-25', 'reminders, printed once: with no digest before it, a reminder inside its week is printed');
  assert(/slot ladder/.test(E.remindersDue(R, '2026-11-27')) && /slot ladder/.test(E.remindersDue(R, '2026-11-27', 7)), 'reminders: without the previous digest\'s date the week applies, as before'); }

// 20. the "buy if you can" tag kept current (owner's call of 1 Dec, built 2 Dec 2026): the daily job tops up the results dates
//     (results-dates.mjs --tail) and re-runs the trade list for the site's card (backtest-pead.mjs --card); the card says how far its
//     results list has been read. NSE is a stand-in here: a preload that answers the three filings lists from a JSON given in the environment.
{ const RD = await import('./results-dates.mjs'); const DR = require(path.join(ROOT, 'drift.js'));
  const names = ['fr-2026-09-16-2026-11-12.json', 'fr-2026-09-16-2026-11-18.json', 'if-2026-09-23-2026-11-18-p1.json', 'if-2026-09-23-2026-11-18-p5.json', 'bm-2026-09-16-2026-11-10.json', 'notes.txt', 'tail'];
  assert(JSON.stringify(RD.rawWindow('if-2026-09-23-2026-11-18-p5.json')) === '{"src":"if","from":"2026-09-23","to":"2026-11-18","page":5}' && RD.rawWindow('bm-2026-09-16-2026-11-10.json').page === null && RD.rawWindow('events.json') === null && JSON.stringify(RD.windowEnds(names)) === '{"fr":"2026-11-18","if":"2026-11-18","bm":"2026-11-10"}',
    'results top-up: a saved window is read from its name, and each list reaches as far as its latest one');
  assert(JSON.stringify(RD.tailWindow(names, 'if', '2026-12-01')) === '{"from":"2026-11-18","to":"2026-12-01"}' && RD.tailWindow(names, 'bm', '2026-12-01').from === '2026-11-10' && RD.tailWindow(names, 'if', '2026-11-18').from === '2026-11-18' && RD.tailWindow(names, 'if', '2026-11-17') === null && RD.tailWindow([], 'if', '2026-12-01') === null,
    'results top-up: a list is asked from the last day its saved windows reach, that day again, to today; nothing to ask without a saved window or before its end');
  const tails = ['bm-2026-11-18-2026-12-01.json', 'if-2026-11-18-2026-12-01-p2.json', 'if-2026-11-18-2026-12-01-p1.json', 'if-2026-12-01-2026-12-02-p1.json', 'fr-2026-11-18-2026-12-01.json', 'fr-2026-12-01-2026-12-02.json'];
  assert(RD.tailOrder(tails).join() === 'bm-2026-11-18-2026-12-01.json,fr-2026-11-18-2026-12-01.json,fr-2026-12-01-2026-12-02.json,if-2026-11-18-2026-12-01-p1.json,if-2026-11-18-2026-12-01-p2.json,if-2026-12-01-2026-12-02-p1.json',
    'results top-up: its files are read list by list, the oldest window first and its pages in order — as the home run\'s windows are');
  assert(RD.coveredTail(tails, ['fr-2026-09-16-2026-12-01.json', 'if-2026-09-23-2026-12-01-p1.json', 'bm-2026-09-16-2026-11-30.json']).sort().join() === 'fr-2026-11-18-2026-12-01.json,if-2026-11-18-2026-12-01-p1.json,if-2026-11-18-2026-12-01-p2.json' && RD.coveredTail(tails, []).length === 0,
    'results top-up: a full pull makes redundant the tail files its own windows reach, list by list, and no others');
  const sess = ['2026-11-18', '2026-11-19', '2026-11-20', '2026-11-23'];
  assert(JSON.stringify(DR.listAge({ asOf: '2026-11-23', events: { to: '2026-11-23' } }, sess)) === '{"behind":0,"eventsBehind":0,"eventsTo":"2026-11-23","stale":false}' && DR.listAge({ asOf: '2026-11-20', events: { to: '2026-11-20' } }, sess).stale === false && DR.listAge({ asOf: '2026-11-23', events: { to: '2026-11-19' } }, sess).stale === true && DR.listAge({ asOf: '2026-11-23', events: { to: '2026-11-19' } }, sess).eventsBehind === 2
    && DR.listAge({ asOf: '2026-11-18' }, sess).behind === 3 && DR.listAge({ asOf: '2026-11-18' }, sess).eventsBehind === null && DR.listAge({ asOf: '2026-11-18' }, sess).stale === false,
    'drift card: a results list one session behind is the evening\'s ordinary minute; two or more is said on the card; a file that does not say how far it reaches is not called stale');

  // the top-up end to end, three evenings: results arrive, a later filing the same day replaces the earlier one as a home pull would have it, and NSE refuses
  const tdir = await fs.mkdtemp(path.join(os.tmpdir(), 'tail-')); const raw = path.join(tdir, 'raw'); await fs.mkdir(raw, { recursive: true }); await fs.mkdir(path.join(tdir, 'hist'), { recursive: true });
  await fs.writeFile(path.join(raw, 'fr-2026-01-01-2026-01-10.json'), '[]'); await fs.writeFile(path.join(raw, 'bm-2026-01-01-2026-01-10.json'), '[]');
  await fs.writeFile(path.join(raw, 'if-2026-01-01-2026-01-10-p1.json'), JSON.stringify({ data: [{ symbol: 'ZZTESTA', broadcast_Date: '09-Jan-2026 18:00:00', qe_Date: '31-DEC-2025' }], page: 0, size: 1000, totalCount: 1 }));
  const pre = path.join(tdir, 'nse-stand-in.mjs'); await fs.writeFile(pre, `const A = JSON.parse(process.env.FAKE_NSE || '{}'); const asked = [];
globalThis.fetch = async url => { const u = new URL(String(url)); if (!/^www\\.nseindia\\.(com|in)$/.test(u.hostname)) throw new Error('no network in the tests: ' + u.hostname);
  if (!u.pathname.startsWith('/api/')) return new Response('<html></html>', { status: 200, headers: { 'set-cookie': 'nsit=test; Path=/' } });
  if (process.env.FAKE_NSE_REFUSE) return new Response('<html>Access Denied</html>', { status: 403 });
  const src = u.pathname.endsWith('/corporates-financial-results') ? 'fr' : u.pathname.endsWith('/integrated-filing-results') ? 'if' : 'bm'; const list = A[src] || [];
  console.log('ASKED ' + src + ' ' + u.searchParams.get('from_date') + ' ' + u.searchParams.get('to_date'));
  return new Response(JSON.stringify(src === 'if' ? { data: list, page: 0, size: 1000, totalCount: list.length } : list), { status: 200 }); };`);
  const out = path.join(tdir, 'events.json'); const run = (to, answers, refuse) => spawnSync(process.execPath, ['--import', pre, path.join(ROOT, 'scripts', 'results-dates.mjs'), '--tail', '--to', to, '--raw', raw, '--hist', path.join(tdir, 'hist'), '--out', out, '--pause', '1'],
    { encoding: 'utf8', env: Object.assign({}, process.env, { FAKE_NSE: JSON.stringify(answers || {}), FAKE_NSE_REFUSE: refuse ? '1' : '', GITHUB_ACTIONS: 'true' }) });
  const reportsBefore = (await fs.readdir(path.join(ROOT, 'reports'))).length;
  const e1 = run('2026-01-12', { if: [{ symbol: 'ZZTESTB', broadcast_Date: '12-Jan-2026 14:00:00', qe_Date: '31-DEC-2025' }], bm: [{ bm_symbol: 'ZZTESTC', bm_date: '12-Jan-2026', bm_purpose: 'Financial Results' }] });
  const ev1 = e1.status === 0 ? JSON.parse(await fs.readFile(out, 'utf8')) : { symbols: {} }; const t1 = (await fs.readdir(path.join(raw, 'tail')).catch(() => [])).sort();
  assert(e1.status === 0 && /ASKED fr 10-01-2026 12-01-2026/.test(e1.stdout) && /ASKED if 10-01-2026 12-01-2026/.test(e1.stdout) && /ASKED bm 10-01-2026 12-01-2026/.test(e1.stdout) && t1.join() === 'bm-2026-01-10-2026-01-12.json,fr-2026-01-10-2026-01-12.json,if-2026-01-10-2026-01-12-p1.json'
    && ev1.to === '2026-01-12' && ev1.sources.join() === 'raw,tail' && Object.keys(ev1.symbols).sort().join() === 'ZZTESTA,ZZTESTB,ZZTESTC' && ev1.symbols.ZZTESTB[0].time === '14:00' && ev1.symbols.ZZTESTC[0].src === 'bm' && ev1.symbols.ZZTESTA[0].date === '2026-01-09',
    'results-dates.mjs --tail: each list is asked once from the last saved day to today, the answers are saved under raw/tail/, and events.json is rebuilt from every saved answer and says how far it reaches' + (e1.status ? '\n' + String(e1.stderr).split('\n').slice(0, 6).join('\n') : ''));
  const late = [{ symbol: 'ZZTESTC', broadcast_Date: '12-Jan-2026 21:00:00', qe_Date: '31-DEC-2025' }, { symbol: 'ZZTESTB', broadcast_Date: '12-Jan-2026 20:15:00', qe_Date: '31-DEC-2025' }, { symbol: 'ZZTESTB', broadcast_Date: '12-Jan-2026 14:00:00', qe_Date: '31-DEC-2025' }];
  const e2 = run('2026-01-13', { if: late }); const ev2 = e2.status === 0 ? JSON.parse(await fs.readFile(out, 'utf8')) : { symbols: {} };
  // what one home pull of the same days would have made: the board-meetings window, then the filings, each as NSE lists them (newest first)
  const home = RD.buildEvents([RD.normaliseRecord({ bm_symbol: 'ZZTESTC', bm_date: '12-Jan-2026', bm_purpose: 'Financial Results' }, 'bm'), RD.normaliseRecord({ symbol: 'ZZTESTA', broadcast_Date: '09-Jan-2026 18:00:00', qe_Date: '31-DEC-2025' }, 'fr'), ...late.map(r => RD.normaliseRecord(r, 'fr'))], null).symbols;
  assert(e2.status === 0 && /ASKED if 12-01-2026 13-01-2026/.test(e2.stdout) && ev2.to === '2026-01-13' && ['ZZTESTA', 'ZZTESTB', 'ZZTESTC'].every(k => JSON.stringify(ev2.symbols[k]) === JSON.stringify(home[k])) && ev2.symbols.ZZTESTB.length === 1 && ev2.symbols.ZZTESTC.length === 1 && ev2.symbols.ZZTESTC[0].src === 'fr' && ev2.symbols.ZZTESTC[0].time === '21:00' && (await fs.readdir(path.join(raw, 'tail'))).length === 6,
    `results-dates.mjs --tail: the next evening asks the last day again — a filing that came after the first run is read, the filing takes the place of the board-meeting date, and two filings of one day fold to the event a home pull of the same days makes (time ${ev2.symbols.ZZTESTB && ev2.symbols.ZZTESTB[0].time})`);
  // two filings of one symbol on one day: the earliest gives the time, whatever order the rows come in (2 Dec 2026)
  { const mk = (sym, stamp, qe) => RD.normaliseRecord({ symbol: sym, broadcast_Date: stamp, qe_Date: qe || '31-DEC-2025' }, 'fr'); const bmr = (sym, d) => RD.normaliseRecord({ bm_symbol: sym, bm_date: d, bm_purpose: 'Financial Results' }, 'bm');
    const rows = [mk('ZZA', '12-Jan-2026 20:15:00'), mk('ZZA', '12-Jan-2026 14:00:00'), mk('ZZA', '12-Jan-2026 15:45:00'), bmr('ZZA', '12-Jan-2026'), mk('ZZB', '13-Jan-2026 16:00:00', '31-DEC-2025'), mk('ZZB', '13-Jan-2026 16:00:00', '30-SEP-2025'), bmr('ZZB', '20-Jan-2026'), bmr('ZZB', '14-Jan-2026'), mk('ZZA', '10-Apr-2026 09:20:00'), mk('ZZA', '10-Apr-2026 18:05:00')];
    for (let k = 0; k < 40; k++) rows.push(mk('ZZC', `${String(1 + (k % 28)).padStart(2, '0')}-${['Jan', 'Feb', 'Mar', 'Apr', 'May'][k % 5]}-2025 ${String(9 + (k * 7) % 12).padStart(2, '0')}:${String((k * 13) % 60).padStart(2, '0')}:00`), mk('ZZC', `${String(1 + (k % 28)).padStart(2, '0')}-${['Jan', 'Feb', 'Mar', 'Apr', 'May'][k % 5]}-2025 ${String(9 + (k * 5) % 12).padStart(2, '0')}:${String((k * 29) % 60).padStart(2, '0')}:00`));
    const A = RD.buildEvents(rows, null).symbols; const orders = [rows.slice().reverse(), rows.slice().sort((x, y) => (x.time || '') < (y.time || '') ? 1 : -1), rows.filter((_, i) => i % 2).concat(rows.filter((_, i) => !(i % 2))), rows.concat(rows.slice(0, 30))];
    const earliest = sym => Object.values(A[sym].reduce((m, e) => (m[e.date] = e, m), {})).every(e => e.time === rows.filter(r => r.symbol === sym && r.date === e.date && r.time).map(r => r.time).sort()[0]);
    assert(A.ZZA.length === 2 && A.ZZA[0].time === '14:00' && A.ZZA[0].src === 'fr' && A.ZZA[1].time === '09:20' && A.ZZB.length === 2 && A.ZZB[0].period === '30-SEP-2025' && A.ZZB[1].date === '2026-01-20' && A.ZZB[1].src === 'bm' && earliest('ZZC') && A.ZZC.length === new Set(rows.filter(r => r.symbol === 'ZZC').map(r => r.date)).size
      && orders.every(o => { const B = RD.buildEvents(o, null).symbols; return ['ZZA', 'ZZB', 'ZZC'].every(k => JSON.stringify(B[k]) === JSON.stringify(A[k])); }),
      'results dates: of two filings of one symbol on one day the earliest gives the event its time, a filing still takes the place of the board-meeting date — and the events are the same whatever order the rows arrive in (reversed, re-sorted, interleaved, read twice)'); }
  const before = await fs.readFile(out, 'utf8'); const e3 = run('2026-01-14', {}, true); const t3 = await fs.readdir(path.join(raw, 'tail'));
  assert(e3.status === 0 && /::warning::Results-dates top-up: NSE did not answer for fr 2026-01-13→2026-01-14 \(HTTP 403/.test(e3.stdout) && /still reaches 2026-01-13/.test(e3.stdout) && (await fs.readFile(out, 'utf8')) === before && t3.length === 6 && (await fs.readdir(path.join(ROOT, 'reports'))).length === reportsBefore,
    'results-dates.mjs --tail: when NSE refuses, the job is told in one warning line, nothing is rewritten, the run does not fail — and no run of the top-up writes a report');

  // the card's copy of the trade list, re-run by the daily job: the same study, nothing written but that file
  const custom = {}; await fs.writeFile(path.join(tdir, 'hist', '2025.json'), JSON.stringify(synth(60, 500))); const lb = E.buildBars([synth(60, 500)], []); const D = lb.dates;
  const evs = { built: 'test', to: D[470], sources: ['raw', 'tail'], symbols: {} }; let n = 0; for (let s = 0; s < 60; s++) { const list = []; for (let i = 40 + (s % 7); i < 480; i += 63) { const kind = n++ % 3; list.push({ date: D[i], time: kind === 0 ? '10:30' : kind === 1 ? '17:45' : null, period: 'Q', src: kind === 2 ? 'bm' : 'fr' }); } evs.symbols['SYM' + s] = list; }
  await fs.writeFile(path.join(tdir, 'ev.json'), JSON.stringify(evs)); await fs.writeFile(path.join(tdir, 'members.json'), JSON.stringify({ asOf: D[D.length - 1], symbols: Object.fromEntries(Array.from({ length: 60 }, (_, s) => ['SYM' + s, [[null, null]]])) }));
  const dp = path.join(tdir, 'drift.json'); await fs.writeFile(dp, JSON.stringify({ asOf: '2026-11-20', report: 'reports/pead-2026-11-23-adjusted-members.md', seasons: [] }));
  const card = extra => spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'backtest-pead.mjs'), '--hist', path.join(tdir, 'hist'), '--events', path.join(tdir, 'ev.json'), '--members', path.join(tdir, 'members.json'), '--drift', dp, '--card', ...(extra || [])], { encoding: 'utf8' });
  const c1 = card(); const d1 = c1.status === 0 ? JSON.parse(await fs.readFile(dp, 'utf8')) : {}; const c2 = card(); const d2 = c2.status === 0 ? JSON.parse(await fs.readFile(dp, 'utf8')) : {};
  assert(c1.status === 0 && d1.asOf === D[D.length - 1] && d1.report === 'reports/pead-2026-11-23-adjusted-members.md' && d1.reportAsOf === '2026-11-20' && d1.by === 'daily job' && d1.events.to === D[470] && d1.events.built === 'test' && Array.isArray(d1.seasons) && d1.verdict && d1.primary && d1.primary.n > 0 && d1.frozen === PDRIFT()
    && d2.reportAsOf === '2026-11-20' && d2.report === d1.report && JSON.stringify(d2) === JSON.stringify(d1) && (await fs.readdir(path.join(ROOT, 'reports'))).length === reportsBefore,
    'backtest-pead.mjs --card: only the card\'s file is written — data to the last bar, how far the results list reaches, the report on file still named with the close it was written at, the same again on a second run' + (c1.status ? '\n' + String(c1.stderr).split('\n').slice(0, 6).join('\n') : ''));
  const c3 = card(['--to', D[400]]); assert(c3.status === 2 && /not with --out, --from, --to or --no-members/.test(c3.stderr) && JSON.stringify(JSON.parse(await fs.readFile(dp, 'utf8'))) === JSON.stringify(d1), 'backtest-pead.mjs --card: refused for a windowed run, and the card\'s file is left alone');
  function PDRIFT() { return '2026-11-21'; } }

// The evening's two commits are titled with the session's date, not the clock's (8 Dec 2026): the session of 2 Dec, saved at 00:57 UTC on
// 3 Dec, was "data: snapshot 2026-12-03". Read off the workflow file and tried in a shell, with and without the fetch step's `saved` output.
{ const wf = await fs.readFile(path.join(ROOT, '.github', 'workflows', 'daily.yml'), 'utf8');
  const titles = [...wf.matchAll(/git commit -m "(data: (?:snapshot|results drift) [^"]+)"/g)].map(m => m[1]);
  const sessionEnv = (wf.match(/SESSION: \$\{\{ steps\.fetch\.outputs\.saved \}\}/g) || []).length;
  assert(titles.length === 2 && titles.every(t => t.endsWith('${SESSION:-$(date -u +%Y-%m-%d)}')) && sessionEnv === 2, 'daily.yml: both evening commits take their date from the fetch step\'s saved output');
  const sh = (t, env) => spawnSync('bash', ['-c', `printf '%s' "${t}"`], { encoding: 'utf8', env: { ...process.env, ...env } }).stdout;
  const today = new Date().toISOString().slice(0, 10); const near = d => Math.abs(Date.parse(d) - Date.parse(today)) <= 86400000;
  assert(sh(titles[0] || '', { SESSION: '2026-12-02' }) === 'data: snapshot 2026-12-02' && sh(titles[1] || '', { SESSION: '2026-12-02' }) === 'data: results drift 2026-12-02', 'daily.yml: a session saved after midnight UTC keeps its own date in both titles');
  const bare = sh(titles[1] || '', { SESSION: '' }); assert(/^data: results drift \d{4}-\d\d-\d\d$/.test(bare) && near(bare.slice(-10)), 'daily.yml: without a saved session (the top-up by itself) the UTC date stands in'); }

// ---- official closes (10 Dec 2026; reports/official-closes-2026-12-10.md): the day's bar is saved with NSE's last traded price, and the official close comes with the next row ----
{ // a history file of three sessions, sixty names; rows are [open, high, low, prev, ltp, chg, pct, vol, val]
  const names = Array.from({ length: 60 }, (_, i) => 'S' + String(i).padStart(2, '0')); const D = ['2026-12-01', '2026-12-02', '2026-12-03'];
  const mkFile = () => ({ year: 2026, dates: D.slice(0, 2), symbols: Object.fromEntries(names.map((n, i) => [n, { o: [100, 101], h: [103, 104], l: [99, 100], c: [100 + i, 102 + i], v: [1000, 1100], t: [1, 1.1] }])), index: { name: 'NIFTY 50', o: [1, 1], h: [1, 1], l: [1, 1], c: [26000, 26100] } });
  const row = (prev, ltp) => [ltp, ltp, ltp, prev, ltp, +(ltp - prev).toFixed(2), 0, 1000, 1];
  // 2 Dec's rows give 1 Dec's official close: the same figure for most, another for S00 … S03 and S10, nothing for S59
  const snap2 = { date: D[1], time: '16:00', rows: Object.fromEntries(names.slice(0, 59).map((n, i) => [n, row(i < 4 ? +(100 + i + 0.35).toFixed(2) : i === 10 ? 121 : 100 + i, 102 + i)])) };
  // 3 Dec (today: its bar is in no file yet) gives 2 Dec's: S05 a little off, S06 10% off, and S07 on the day its 1:1 bonus went ex — the previous close stays raw
  const snap3 = { date: D[2], time: '16:00', rows: Object.fromEntries(names.map((n, i) => [n, row(i === 5 ? 107.6 : i === 6 ? 120 : 102 + i, i === 7 ? 54.6 : 103 + i)])) };
  const f = mkFile(); const R = E.officialCloses([f], [snap3, snap2]);
  assert(R.fixes.length === 5 && R.days[D[0]] === 4 && R.days[D[1]] === 1 && f.symbols.S00.c[0] === 100.35 && f.symbols.S03.c[0] === 103.35 && f.symbols.S04.c[0] === 104 && f.symbols.S05.c[1] === 107.6 && f.symbols.S59.c[0] === 159 && f.symbols.S07.c[1] === 109
    && R.fixes[0].date === D[0] && R.fixes[0].sym === 'S00' && R.fixes[0].from === 100 && R.fixes[0].to === 100.35 && f.symbols.S00.o[0] === 100 && f.symbols.S00.h[0] === 103 && f.symbols.S00.v[0] === 1000 && f.index.c[0] === 26000 && f.dates.length === 2,
    'officialCloses: a day\'s close is set to the next row\'s previous close where the two differ — yesterday\'s from today\'s row though today has no bar on file yet; nothing else of the bar moves, and an ex-date needs no exception');
  assert(R.far.length === 2 && R.far.some(x => x.sym === 'S10' && x.date === D[0] && x.bar === 110 && x.prev === 121) && R.far.some(x => x.sym === 'S06' && x.date === D[1]) && f.symbols.S10.c[0] === 110 && f.symbols.S06.c[1] === 108 && R.gapDays.length === 0,
    'officialCloses: a bar more than 5% from NSE\'s figure is no rounding of a close — reported, never written');
  { const g2 = mkFile(); const C = E.officialCloses([g2], [snap3, snap2], { confirmed: [{ date: D[0], sym: 'S10', close: 121 }, { date: D[1], sym: 'S06', close: 119.5 }, { date: D[0], sym: 'S20', close: 999 }] });
    assert(C.fixes.length === 6 && C.fixes.filter(x => x.confirmed).length === 1 && C.fixes.some(x => x.confirmed && x.sym === 'S10' && x.date === D[0] && x.from === 110 && x.to === 121) && g2.symbols.S10.c[0] === 121 && g2.symbols.S10.h[0] === 103
      && C.far.length === 1 && C.far[0].sym === 'S06' && g2.symbols.S06.c[1] === 108 && g2.symbols.S20.c[0] === 120 && C.days[D[0]] === 5,
      'officialCloses, confirmed closes: a bar more than 5% off is set when the list names the day and the stock and its figure is the row\'s previous close; a listed figure that is not NSE\'s sets nothing and the bar is still reported; a listed name whose bar is already right is untouched');
    assert(E.officialCloses([g2], [snap3, snap2], { confirmed: [{ date: D[0], sym: 'S10', close: 121 }] }).fixes.length === 0 && E.officialCloses([mkFile()], [snap3, snap2], { confirmed: [{ date: D[0], sym: 'S10' }, null, { sym: 'S10', close: 121 }] }).far.length === 2,
      'officialCloses, confirmed closes: a second run changes nothing; an entry without a date, a stock or a figure is passed over'); }
  assert(E.officialCloses([f], [snap2, snap3]).fixes.length === 0 && E.officialCloses([mkFile()], []).fixes.length === 0 && E.officialCloses([mkFile()], [{ date: '2026-11-28', rows: snap2.rows }]).fixes.length === 0, 'officialCloses: a second run changes nothing; no snapshot, or one from before the first bar, changes nothing');
  // the session between is not in the history: most previous closes are another day's — the day is left alone, far list and all
  const g = mkFile(); const gapSnap = { date: D[2], time: '16:00', rows: Object.fromEntries(names.map((n, i) => [n, row(+((102 + i) * (i % 2 ? 1.02 : 1.09)).toFixed(2), 105 + i)])) }; const G = E.officialCloses([g], [gapSnap]);
  assert(G.fixes.length === 0 && G.gapDays.join() === D[1] && G.far.length === 0 && g.symbols.S01.c[1] === 103, 'officialCloses: after a session the history lacks (most names more than 0.5% off) the day is left as saved and named');
  // the same fixes into a fresh copy of the files, and back
  const fresh = mkFile(); const n1 = E.applyCloseFixes([fresh], R.fixes); const moved = fresh.symbols.S00.c[0] === 100.35 && fresh.symbols.S05.c[1] === 107.6; fresh.symbols.S01.c[0] = 555; const n2 = E.applyCloseFixes([fresh], R.fixes, true);
  assert(n1 === 5 && moved && n2 === 4 && fresh.symbols.S00.c[0] === 100 && fresh.symbols.S05.c[1] === 105 + 2 && fresh.symbols.S01.c[0] === 555, 'applyCloseFixes: the fixes go into another copy of the files and come out again; a bar that is no longer the figure a fix expects is left alone');
  // history wins over a snapshot when the bars are built, so the official close is what every reader sees
  const snap1 = { date: D[0], time: '16:00', rows: Object.fromEntries(names.map((n, i) => [n, row(99, 100 + i)])) }; const bars = E.buildBars([f], [snap1, snap2, snap3]);
  assert(bars.dates.join() === D.join() && bars.sym.S00.c[0] === 100.35 && bars.sym.S00.c[2] === 103 && bars.sym.S05.c[1] === 107.6, 'officialCloses: the bars carry the official close for the earlier days and the last traded price only for today');
  // the books, before and after
  const bk = (names, trades) => ({ from: '2026-11-17', trades, positions: names.map(sym => ({ sym })) });
  const flips = M.booksFlips({ list: [bk(['A', 'B', 'C'], 0), bk(['A', 'B', 'C'], 0), bk(['A', 'B'], 1)] }, { list: [bk(['A', 'B', 'C'], 0), bk(['A', 'B', 'D'], 0), bk(['A', 'B'], 2)] });
  assert(flips.length === 2 && flips[0].k === 2 && flips[0].was.join() === 'C' && flips[0].now.join() === 'D' && flips[1].k === 3 && flips[1].was.length === 0 && flips[1].tradesWas === 1 && flips[1].tradesNow === 2 && M.booksFlips(null, { list: [] }).length === 0,
    'booksFlips: a book that holds other names, or has closed other trades, on the official closes is named; one that only changed in value is not');
  const nd = E.noticesDigest([], null, undefined, { repaired: [], missing: [], gate: { source: 'index', n: 200 }, closes: { flips, far: [{ date: D[1], sym: 'S06', bar: 108, prev: 120 }] } });
  const many = E.noticesDigest([], null, undefined, { closes: { flips: [1, 2, 3, 4, 5].map(k => ({ k, was: ['X'], now: ['Y'], tradesWas: 0, tradesNow: 0 })), far: [] } });
  assert(/^DATA NOTICES\n• OFFICIAL CLOSE: book 2 holds D where the last traded prices had C — the replay at NSE's close is the record\n• OFFICIAL CLOSE: book 3 has closed 2 trades where the last traded prices had 1 /.test(nd) && /• CLOSE NOT SET: S06 2026-12-02 — the bar on file \(108\.00\) is -10\.0% from NSE's previous close \(120\.00\)/.test(nd)
    && (many.match(/OFFICIAL CLOSE/g) || []).length === 3 && /and 2 more books/.test(many) && E.noticesDigest([], null, undefined, { repaired: [], missing: [], gate: { source: 'index', n: 200 }, closes: { flips: [], far: [] } }) === null,
    'noticesDigest: a book the official close changed and a close that could not be set are each said once; an ordinary evening says nothing of the repair');
}

// 24. the digest's send no longer costs the evening its snapshot (15 Dec 2026): on 14 Dec run #302 had fetched and computed everything,
//     lost its connection to Telegram on the digest ("fetch failed") and failed before the commit. E.retry tries a message again when
//     trying again can help; fetch.mjs reports an unsent digest instead of failing; the workflow commits first and sends it again after.
{ const waits = []; const sleep = async ms => { waits.push(ms); }; let n = 0;
  const first = await E.retry(async () => ({ ok: true }), { sleep });
  const third = await E.retry(async k => { n = k; if (k < 3) throw new TypeError('fetch failed'); return { ok: true }; }, { sleep });
  assert(first.ok && first.tries === 1 && third.ok && third.tries === 3 && n === 3 && waits.join() === '2000,5000', 'E.retry: sent at once is one try; a lost connection ("fetch failed") is tried again after 2 and 5 seconds and the third try gets through');
  waits.length = 0; const refused = await E.retry(async () => ({ ok: false, retry: false, why: 'HTTP 400 chat not found' }), { sleep });
  const down = await E.retry(async () => ({ ok: false, retry: true, why: 'HTTP 502' }), { sleep }); const w4 = waits.join(); waits.length = 0;
  const long = await E.retry(async () => { throw new Error('fetch failed'); }, { sleep, tries: 5, waits: [15000] });
  assert(!refused.ok && refused.tries === 1 && refused.refused === true && /400/.test(refused.why) && !down.ok && !down.refused && down.tries === 4 && down.why === 'HTTP 502' && w4 === '2000,5000,15000' && !long.ok && long.tries === 5 && long.why === 'fetch failed' && waits.join() === '15000,15000,15000,15000',
    'E.retry: a refusal is not tried again; four tries 2, 5 and 15 seconds apart and then it says why; the resend\'s five tries are fifteen seconds apart; it never throws');
  const wf = await fs.readFile(path.join(ROOT, '.github', 'workflows', 'daily.yml'), 'utf8'); const src = await fs.readFile(path.join(ROOT, 'scripts', 'fetch.mjs'), 'utf8');
  const at = name => wf.indexOf('- name: ' + name); const resend = wf.slice(at('Send the digest again if Telegram did not take it'), at('Telegram alert if this run failed'));
  assert(at('Commit snapshot') > 0 && at('Commit snapshot') < at('Results dates top-up and the Results drift list') && at('Results dates top-up and the Results drift list') < at('Send the digest again if Telegram did not take it') && at('Send the digest again if Telegram did not take it') < at('Telegram alert if this run failed')
    && /if: steps\.gate\.outputs\.run == 'true' && steps\.fetch\.outputs\.digest == 'unsent'/.test(resend) && /run: node scripts\/fetch\.mjs --resend/.test(resend) && /TELEGRAM_BOT_TOKEN/.test(resend),
    'daily.yml: the digest is sent again only when the fetch step says it was not sent, and only after the snapshot and the results list are committed');
  assert(/'digest=unsent\\n'/.test(src) && /const sent = await telegram\(text\);/.test(src) && !/FORCE\) await telegram\(text\);/.test(src) && /AbortSignal\.timeout/.test(src) && /E\.retry\(/.test(src), 'fetch.mjs: an unsent digest is an output for the workflow, not an error that ends the run before the commit');
  const before = (await fs.stat(path.join(ROOT, 'data', 'latest.json')).catch(() => null) || {}).mtimeMs; const env = { ...process.env }; delete env.TELEGRAM_BOT_TOKEN; delete env.TELEGRAM_CHAT_ID; delete env.GITHUB_OUTPUT;
  const rs = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'fetch.mjs'), '--resend'], { encoding: 'utf8', env });
  assert(rs.status === 0 && /telegram not configured/.test(rs.stdout) && !/NSE answered|fetched \d+ stocks/.test(rs.stdout + rs.stderr) && (await fs.stat(path.join(ROOT, 'data', 'latest.json')).catch(() => null) || {}).mtimeMs === before, 'fetch.mjs --resend: reads the digest on file, calls nothing at NSE and writes nothing'); }

// The failure alert says what is on file (23 Dec 2026, owner's word; run #372 of 19 Dec failed at checkout seven hours after the day's work was
// saved, and its alert could not say so). The step's own script, read off the workflow file and run in a shell with a stand-in for curl:
// the site answers, the site cannot be reached, the site answers with something that is not the index, and the unsent-digest alert.
{ const wf = await fs.readFile(path.join(ROOT, '.github', 'workflows', 'daily.yml'), 'utf8'); const step = wf.slice(wf.indexOf('- name: Telegram alert if this run failed'));
  const head = step.slice(0, step.indexOf('        run: |\n')); const script = step.slice(step.indexOf('        run: |\n') + 15).split('\n').map(l => l.replace(/^ {10}/, '')).join('\n');
  assert(/if: \(failure\(\) \|\| cancelled\(\)\) && steps\.fetch\.outcome != 'failure'/.test(head) && (script.match(/api\.telegram\.org/g) || []).length === 1 && /On file: \$ONFILE\./.test(script) && /\/data\/index\.json/.test(script)
    && script.indexOf('telegram not configured') < script.indexOf('index.json') && (script.match(/\|\| true\)/g) || []).length === 3,
    'daily.yml: the failure alert is sent on the condition it always was, once, and the look at the site sits between the secrets check and the message with nothing in it that can end the step');
  if (process.platform !== 'win32') {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'alert-')); const out = path.join(dir, 'sent.txt'); const asked = path.join(dir, 'asked.txt');
    await fs.writeFile(path.join(dir, 'curl'), `#!/bin/bash\nfor a in "$@"; do case "$a" in */data/index.json) printf '%s\\n' "$a" >> "$STUB_ASKED"; if [ "$STUB_INDEX" = "__fail__" ]; then echo "curl: (6) could not resolve host" >&2; exit 6; fi; printf '%s' "$STUB_INDEX"; exit 0;; esac; done\nprintf '%s\\n' "$@" > "$STUB_OUT"\n`, { mode: 0o755 });
    const run = async (index, extra) => { await fs.rm(out, { force: true }); await fs.rm(asked, { force: true });
      const r = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], { encoding: 'utf8', env: { PATH: dir + ':' + process.env.PATH, TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: '1', GITHUB_REPOSITORY: 'Kislr/nifty-swing-desk', RUN_URL: 'https://example.test/run/372', WHAT: 'Daily NSE snapshot #372 (schedule)', DIGEST: '', SAVED: '', STUB_INDEX: index, STUB_OUT: out, STUB_ASKED: asked, ...extra } });
      return { status: r.status, sent: await fs.readFile(out, 'utf8').catch(() => ''), asked: (await fs.readFile(asked, 'utf8').catch(() => '')).trim().split('\n').filter(Boolean) }; };
    const onFile = await fs.readFile(path.join(ROOT, 'data', 'index.json'), 'utf8'); const idx = JSON.parse(onFile);
    const a = await run(onFile), b = await run('__fail__'), c = await run('<!DOCTYPE html><html><title>Site not found</title></html>'), d = await run(JSON.stringify({ latest: '2026-12-18', latestSession: { close: '13:45' } })), u = await run(onFile, { DIGEST: 'unsent', SAVED: '2026-12-14' }), n = await run(onFile, { TELEGRAM_BOT_TOKEN: '' });
    const body = x => x.sent.split('\n'); const common = x => x.status === 0 && /text=⚠ Nifty Swing Desk — Daily NSE snapshot #372 \(schedule\) failed at \d{4}-\d\d-\d\d \d\d:\d\d IST, outside the NSE fetch/.test(x.sent) && /if no digest has come by morning, use Run workflow\./.test(x.sent) && body(x).includes('Log: https://example.test/run/372') && /chat_id=1/.test(x.sent);
    assert(common(a) && body(a).includes(`On file: the session of ${idx.latest}, ${idx.latestTime}.`) && a.asked.length === 1 && a.asked[0] === 'https://kislr.github.io/nifty-swing-desk/data/index.json',
      `daily.yml, the failure alert: with the site answering it says "On file: the session of ${idx.latest}, ${idx.latestTime}." between the alert's own text and the log's address — one request, to the site`);
    assert(common(b) && body(b).includes('On file: could not be read.') && b.asked.length === 1 && common(c) && body(c).includes('On file: could not be read.') && common(d) && body(d).includes('On file: the session of 2026-12-18.'),
      'daily.yml, the failure alert: a site that cannot be reached or answers with another page is "could not be read", an index without a time gives the date alone, and the alert goes out all the same');
    assert(u.status === 0 && /the snapshot of 2026-12-14 is saved and the site is current, but Telegram did not take the digest/.test(u.sent) && !/On file/.test(u.sent) && u.asked.length === 0 && n.status === 0 && n.sent === '' && n.asked.length === 0,
      'daily.yml, the failure alert: the unsent-digest alert is as it was and asks the site nothing; without the two secrets nothing is asked and nothing is sent');
    await fs.rm(dir, { recursive: true, force: true }); } }

// 25. the twenty-one books' start days are frozen (A21, 15 Dec 2026): config.json → paper.starts, the line the job printed on 14 Dec
{ const cfg = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8')); const st = (cfg.paper || {}).starts || [];
  assert(st.length === cfg.paper.books && st.length === 21 && st[0] === cfg.paper.from && st.every((d, k) => /^\d{4}-\d\d-\d\d$/.test(d) && (k === 0 || d > st[k - 1]) && ![0, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())) && st[20] === '2026-12-14' && !st.includes('2026-11-24'),
    'config.json: paper.starts holds the 21 start days, 13 Nov → 14 Dec 2026, in order, one a session (24 Nov, a holiday, is not among them)');
  const B = (starts) => M.paperBooks(bars, {}, {}, { from: bars.dates[250], books: 3, starts, capital: 500000, benchmarks: null });
  const free = B(undefined), froz = B(bars.dates.slice(250, 253)); const strip = b => JSON.stringify(b && b.rows.map(r => [r.from, r.value, r.ret]));
  assert(free && froz && !free.frozen && froz.frozen && strip(free) === strip(froz) && froz.starts.join() === bars.dates.slice(250, 253).join(), 'paperBooks: frozen on the days they were counted from, the books are the same books — only "frozen" changes'); }

// 26. where each stock on the Results drift card stands today (owner, 15 Dec 2026; reports/results-drift-standing-2026-12-15.md): the four
//     labels, the day count, the link out, and the script that stamps them into drift.json
{ const DR = require(path.join(ROOT, 'drift.js')); const PD = await import('./backtest-pead.mjs'); const t = { entry: 100, stop: 92, open: true };
  const st = (c, rank, o) => { const r = DR.standing(Object.assign({}, t, (o || {}).t), Object.assign({ closes: c, lows: c.map(x => x - 0.5), prior: [90, 91, 92, 93, 94], rank }, (o || {}).s)); return r && r.label + '/' + r.why; };
  const up = n => Array.from({ length: n }, (_, i) => 101 + i);
  assert(DR.STAND.hold === 20 && DR.STAND.minLeft === 5 && DR.STAND.stall === 3 && DR.STAND.look === 5 && DR.STAND.rank === M.DEFAULTS.holdRank && DR.LABELS.asap === 'buy ASAP' && DR.LABELS.buy === 'still buyable' && DR.LABELS.maybe === 'maybe' && /^don.t buy$/.test(DR.LABELS.no),
    'drift labels: four of them, and the numbers of the rule file — 20 sessions, 5 left, 3 without a high, a 5-session look, the momentum engine\'s own rank 30');
  assert(st([101, 102], null) === 'asap/results just out' && st([101, 102, 103, 102, 103], 200) === 'asap/results just out' && st([103], 3) === 'asap/results just out' && st([101, 102, 103, 102, 103, 102.9], 200) !== 'asap/results just out' && st([101, 102], null, { s: { lows: [91, 101] } }) !== 'asap/results just out',
    'drift labels: buy ASAP is the 1 Dec tag — the first five sessions, at most 3% over the entry, the stop untouched — whatever the momentum list says');
  assert(st([104, 105], 12) === 'buy/rally with momentum' && st(up(7), 30) === 'buy/rally with momentum' && st(up(7), 31) === 'maybe/no momentum behind it' && st(up(7), null) === 'maybe/no momentum behind it' && st([104, 105], null) === 'maybe/no momentum behind it',
    'drift labels: still buyable needs the rally, a close above the entry and a momentum rank of 30 or better; without the rank it is a maybe that says so — also for a stock that ran more than 3% in its first sessions');
  assert(st(up(30), 5) === 'buy/on momentum, past the 20 sessions' && st(up(30), 45) === 'no/window over' && st(up(21), null) === 'no/window over' && st(up(18), 45) === 'maybe/late' && st(up(18), 5) === 'buy/rally with momentum',
    'drift labels: a stock on the momentum list is judged on its rally at any age, and the label says when the 20 sessions are over; any other stock is on the results clock — late with under five sessions left, don\'t buy after the twentieth');
  const stall = [101, 103, 110, 106, 107, 108, 107], fade = [101, 103, 105, 104, 99, 98, 97];
  assert(st(stall, 12) === 'maybe/slowing' && st(stall, 99) === 'maybe/slowing' && st(up(14).concat([113, 112, 111, 110]), 99) === 'no/late and slowing' && st(up(14).concat([113, 112, 111, 110]), 9) === 'maybe/slowing' && st(up(30).concat([120, 119, 118]), 9) === 'maybe/slowing' && st(up(30).concat([120, 119, 118]), 99) === 'no/window over',
    'drift labels: slowing — no new closing high for three sessions, or the last five flat or down — is a yellow maybe while there is time or the momentum list behind it, and a don\'t buy when there is neither');
  assert(st(fade, 12) === 'no/given back' && st([97, 96, 96.5, 97, 98, 99, 99.5], 12) === 'maybe/under the entry' && st([101, 103, 91.5], 5) === 'no/under the stop' && st([101, 103, 92], 5) === 'no/under the stop'
    && st([101, 91, 104, 106, 108, 110, 112], 5, { s: { lows: [100, 90, 103, 105, 107, 109, 111] } }) === 'buy/rally with momentum',
    'drift labels: at or under the entry and slowing is given back; rallying from under it is a maybe; a close at or under the stop is a don\'t buy — but a stop touched on the way to new highs does not make a stock red today');
  const closed = DR.standing({ entry: 100, stop: 92, open: false, reason: 'stop' }, { closes: up(30), lows: up(30), prior: [], rank: 4 });
  assert(DR.standing(t, { closes: [101, null, 105], rank: 5 }) === null && DR.standing(t, {}) === null && DR.standing(null, {}) === null && closed.label === 'buy' && closed.k === 29 && closed.left === -9 && closed.over === 30 && closed.sinceHigh === 0 && closed.rank === 4,
    'drift labels: a missing close gives no label — nothing is assumed; a trade the list closed long ago is read like any other, on where the stock stands today');
  assert(DR.daysSince('2026-11-16', Date.parse('2026-12-15T03:00:00Z')) === 29 && DR.daysSince('2026-12-15', Date.parse('2026-12-14T19:00:00Z')) === 0 && DR.daysSince('2026-12-14', Date.parse('2026-12-14T19:00:00Z')) === 1 && DR.daysSince('nonsense') === null,
    'drift card: the days since a results day are counted on the Indian calendar — 00:30 IST on the 15th is already the 15th');
  // the script's side: today's ranks, what the rule is given, and the stamp on every trade
  const N = bars.dates.length; const ranks = PD.momentumRanks(bars, N - 1, null, {}); const R0 = M.rankAt(bars, N - 1, {}, {}, null); const top = R0.ranked[0].sym, out = Object.keys(bars.sym).find(s2 => !(s2 in ranks)) || null;
  const onlyTop = PD.momentumRanks(bars, N - 1, { symbols: { [top]: [[null, null]] } }, {});
  assert(R0.ranked.length > 5 && R0.ranked.every(r => ranks[r.sym] === r.rank) && Object.keys(ranks).length === R0.ranked.length && Object.keys(onlyTop).join() === top && onlyTop[top] === 1, 'momentumRanks: the engine\'s rank of every ranked stock at that close, on the membership list when one is given');
  const Bt = bars.sym[top]; const i0 = N - 4; const inp = PD.standingInput(Bt, i0, N - 1, ranks[top]);
  assert(inp.closes.length === 4 && inp.closes[3] === Bt.c[N - 1] && inp.lows.length === 4 && inp.prior.length === DR.STAND.look && inp.prior[DR.STAND.look - 1] === Bt.c[i0 - 1] && inp.rank === 1 && PD.standingInput(Bt, i0, N - 2, undefined).closes.length === 3 && PD.standingInput(Bt, i0, N - 2, undefined).rank === null,
    'standingInput: closes and lows from the entry day to the day read, the five closes before the entry, the rank or null');
  const mk = (sym, back, o) => Object.assign({ sym, R: bars.dates[N - 1 - back - 1], entryDate: bars.dates[N - 1 - back], entry: bars.sym[sym].c[N - 1 - back], stop: bars.sym[sym].c[N - 1 - back] * 0.5, open: true, reason: 'end of data' }, o || {});
  const D = PD.driftStanding({ seasons: [{ trades: [mk(top, 3), mk(top, 30, { open: false, reason: 'time' }), mk(top, 3, { entryDate: '1999-01-01' }), Object.assign(mk(top, 3), { sym: 'NOSUCH' })] }] }, bars, ranks); const T = D.seasons[0].trades;
  const direct = DR.standing(T[0], PD.standingInput(Bt, N - 4, N - 1, 1));
  assert(T[0].now && T[0].now.label === direct.label && T[0].now.why === direct.why && T[0].now.k === 3 && T[0].now.sinceR === 4 && T[0].now.rank === 1 && T[1].now && T[1].now.k === 30 && T[1].now.sinceR === 31 && !('now' in T[2]) && !('now' in T[3])
    && D.standing.asOf === bars.dates[N - 1] && D.standing.counts.none === 2 && D.standing.counts.asap + D.standing.counts.buy + D.standing.counts.maybe + D.standing.counts.no === 2 && D.standing.rule.rank === 30 && D.standing.rule.fresh.sessions === 5,
    'driftStanding: every trade on the card carries its label at the last close with the sessions since its results day; a trade without bars or without its entry day on file carries none, and the count says so');
  // the check on the record: label-days and their means
  const CK = await import('./drift-standing-check.mjs'); const ld = CK.labelDays([mk(top, 20, { stop: 1 })], bars, () => ranks, { span: 5, ahead: 3 }); const Bx = bars.sym[top]; const d0 = N - 21; const want = (Bx.c[d0 + 3] * (1 - 0.0015)) / (Bx.o[d0 + 1] * (1 + 0.0015)) - 1;
  assert(ld.length === 6 && ld[0].k === 0 && ld[5].k === 5 && Math.abs(ld[0].ret - want * 100) < 1e-9 && Math.abs(ld[0].excess - (want - (bars.index.c[d0 + 3] / bars.index.c[d0] - 1)) * 100) < 1e-9 && CK.labelDays([mk(top, 2)], bars, () => ranks, { span: 5, ahead: 3 }).length === 0
    && CK.summarize(ld).n === 6 && CK.summarize(ld).trades === 1 && CK.summarize([]).n === 0 && CK.summarize([{ ret: 2, excess: 1, id: 0 }, { ret: -1, excess: -2, id: 1 }]).ret === 0.5,
    'drift-standing-check: one label-day per close from the entry, bought at the next open and sold at the close `ahead` sessions on, less 30 bps and less the index; a day without that later close is left out');
  // the page: the link out, the Today column, the day count; the journal between Results drift and the manual snapshot, in its own colour; the whole ranked list behind a button
  const js = await fs.readFile(path.join(ROOT, 'drift.js'), 'utf8'), html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8'), app = await fs.readFile(path.join(ROOT, 'app.js'), 'utf8');
  const link = (app.match(/const symLink = sym => `([^`]+)`/) || [])[1] || '', link2 = (js.match(/const symLink = sym => `([^`]+)`/) || [])[1] || '';
  assert(/nseindia\.com\/get-quotes\/equity\?symbol=\$\{encodeURIComponent\(sym\)\}/.test(link2) && link.split('" target')[0] === link2.split('" target')[0] && /\$\{esc\(t\.sym\)\}\$\{symLink\(t\.sym\)\}/.test(js) && /<th[^>]*>Today<\/th>/.test(js) && /class="days"/.test(js) && !/buy if you can/.test(js.slice(js.indexOf('function render'))),
    'drift card: every stock carries the same link to its NSE quote page as the other tables, a Today label and the days since its results; the old tag\'s name is gone from the page');
  const pos = id => html.indexOf(`id="${id}"`);
  assert(pos('positionsCard') > 0 && pos('positionsCard') < pos('driftCard') && pos('driftCard') < pos('journalGrid') && pos('journalGrid') < pos('importCard') && pos('importCard') < pos('backtestCard') && (html.match(/class="card journal /g) || []).length === 2 && /\.card\.journal\{background:var\(--journal\)/.test(html) && (html.match(/--journal:#/g) || []).length === 3 && pos('jForm') > pos('journalGrid') && pos('jForm') < pos('importCard'),
    'index.html: the trade journal sits between Results drift and the manual snapshot, and it and its performance card have a colour of their own in the light and both dark themes');
  assert(pos('momMoreBtn') > pos('momTbl') && pos('momMoreBtn') < pos('momEmpty') && /S\.momAll/.test(app) && /all \? sel\.ranked : sel\.picks/.test(app) && /Show all \$\{sel\.ranked\.length\} ranked/.test(app) && /sector cap/.test(app),
    'momentum card: the table opens on the list to hold and a button shows every ranked stock, each one outside the list saying why'); }

// 27. special sessions (owner, 18 Dec 2026; reports/special-sessions-rule-2026-12-18.md): the pull must not miss a session held at odd hours,
//     on a holiday or at a weekend. Until now the job ran Monday to Friday and read "14:30 or later" as the close: Sunday 8 Nov 2026 was
//     never asked for, an evening session would have been saved half-way through and kept, and one over by 12:30 never reached the history.
{ const at = s2 => Date.parse(s2); const st = (date, time, now, sp) => E.sessionState({ date, time }, at(now), sp || []);
  const muh = [{ date: '2027-10-29', name: 'Muhurat trading', open: '18:15', close: '19:15' }], drill = [{ date: '2026-12-19', name: 'DR drill', open: '09:15', close: '12:30' }], aft = [{ date: '2026-11-08', name: 'Muhurat trading', open: '14:20', close: '15:30' }], budget = [{ date: '2026-02-01', name: 'Budget day', open: '09:15', close: '15:30' }];
  // the regular day is what it was
  const r1 = st('2026-12-17', '16:00', '2026-12-17T12:35:00Z'), r2 = st('2026-12-17', '10:59', '2026-12-17T05:30:00Z'), r3 = st('2026-12-17', '15:00', '2026-12-17T09:31:00Z');
  assert(r1.final && r1.rule === 'regular' && r1.kind === 'regular' && r1.age === 125 && !r2.final && r2.kind === 'regular' && r3.final && r3.rule === 'regular' && E.sessionState(null) === null && E.sessionState({ date: '2026-12-17', time: null }, at('2026-12-17T12:35:00Z')).final === true,
    'sessionState: a regular day is read as before — the 16:00 table at 18:05 is the close, a stamp of 10:59 is intraday, 15:00 is taken as the close, a table without a time too');
  // an evening session nobody listed: open, just closed, settled
  const e1 = st('2027-10-29', '18:31', '2027-10-29T13:02:00Z'), e2 = st('2027-10-29', '19:27', '2027-10-29T14:02:00Z'), e3 = st('2027-10-29', '19:27', '2027-10-29T15:32:00Z'), e4 = st('2027-10-29', '19:27', '2027-10-30T02:32:00Z');
  assert(!e1.final && e1.rule === 'evening' && e1.age === 1 && !e2.final && e2.age === 5 && e3.final && e3.kind === 'evening' && e3.age === 95 && e4.final,
    'sessionState: a stamp after 16:10 is a session in the evening — not saved while its table is moving or has stood still for five minutes, saved once it is half an hour old (the 21:02 slot, or the next morning\'s first)');
  // a weekend: the afternoon Muhurat hour of Sunday 8 Nov 2026, and a drill over by 12:30 that nobody listed
  const w1 = st('2026-11-08', '15:45', '2026-11-08T13:02:00Z'), w2 = st('2026-12-19', '12:45', '2026-12-19T08:00:00Z'), w3 = st('2026-12-19', '12:45', '2026-12-19T13:02:00Z'), w4 = st('2026-12-21', '13:10', '2026-12-21T12:35:00Z');
  assert(w1.final && w1.kind === 'weekend' && w1.rule === 'regular' && w1.weekend && !w2.final && w3.final && w3.rule === 'short' && w3.kind === 'weekend' && w4.final && w4.kind === 'short' && !w4.weekend,
    'sessionState: Sunday 8 Nov 2026\'s table (14:20–15:30) is a close like any other and is marked a weekend session; a stamp of 12:45 is intraday at 13:30 and a short session once it is past 18:00 IST — on a weekend or a weekday');
  // listed sessions: the close is the list's, and a wrong list delays a session without losing it
  const l1 = st('2027-10-29', '18:31', '2027-10-29T13:02:00Z', muh), l2 = st('2027-10-29', '19:27', '2027-10-29T14:02:00Z', muh), l3 = st('2027-10-29', '19:27', '2027-10-29T15:32:00Z', muh), l4 = st('2027-10-29', '15:45', '2027-10-29T13:02:00Z', muh), l5 = st('2027-10-29', '15:45', '2027-10-29T15:32:00Z', muh);
  const l6 = st('2026-12-19', '12:45', '2026-12-19T08:00:00Z', drill), l7 = st('2026-12-19', '10:05', '2026-12-19T05:20:00Z', drill), l8 = st('2026-11-08', '14:40', '2026-11-08T09:11:00Z', aft), l9 = st('2026-11-08', '15:45', '2026-11-08T12:35:00Z', aft), l10 = st('2026-02-01', '16:00', '2026-02-01T12:35:00Z', budget);
  assert(!l1.final && !l2.final && l3.final && l3.rule === 'listed' && l3.kind === 'special' && l3.name === 'Muhurat trading' && l3.hours === '18:15–19:15' && !l4.final && /before the listed close/.test(l4.why) && l5.final && /hours wrong/.test(l5.why),
    'sessionState: a listed evening session is saved once its stamp is at or after the listed close and half an hour old; if the list has the hours wrong (held in the afternoon) it is saved all the same, once the clock is an hour past the listed close');
  assert(l6.final && l6.rule === 'listed' && !l7.final && !l8.final && l9.final && l9.rule === 'listed' && l10.final && l10.rule === 'regular' && l10.kind === 'special',
    'sessionState: a listed drill over by 12:30 is final at 13:30 and not in the break between its two sessions; a listed afternoon Muhurat hour is not final at 14:40 (the old rule said it was); a listed session at regular hours is read as a regular day');
  // sessionDone reads the record left with the snapshot
  const done = (L, now) => E.sessionDone(L, at(now));
  assert(!done({ date: '2027-10-29', time: '18:31', session: { final: false, rule: 'evening' } }, '2027-10-29T15:32:00Z') && done({ date: '2027-10-29', time: '19:27', session: { final: true, rule: 'evening', kind: 'evening' } }, '2027-10-29T17:32:00Z')
    && done({ date: '2026-12-19', time: '12:45', session: { final: true, rule: 'listed', kind: 'special' } }, '2026-12-19T15:32:00Z') && !done({ date: '2026-12-19', time: '12:45', session: { final: true, rule: 'short', kind: 'weekend' } }, '2026-12-19T15:32:00Z')
    && done({ date: '2026-12-18', time: '16:00', session: null }, '2026-12-18T13:30:00Z') && !done({ date: '2026-12-18', time: '15:00' }, '2026-12-18T13:30:00Z') && E.sessionCutoff(at('2026-12-18T10:29:00Z')) === '2026-12-17' && E.sessionCutoff(at('2026-12-18T10:30:00Z')) === '2026-12-18',
    'sessionDone: a table saved while its session was open is never the last word (the old code kept an 18:31 table for good); a listed session\'s closing table is, whatever its stamp; a short session nobody listed is asked for again; without a record the 16:00 stamp decides, as before');
  // pullPlan: done, pull or probe
  const fri = { date: '2026-12-18', time: '16:00' }; const plan = (now, sp, L) => E.pullPlan(L === undefined ? fri : L, at(now), sp || []).plan;
  assert(plan('2026-12-19T02:32:00Z') === 'done' && plan('2026-12-19T13:02:00Z') === 'probe' && plan('2026-12-20T13:02:00Z') === 'probe' && plan('2026-12-20T20:30:00Z') === 'probe' && plan('2026-12-21T12:35:00Z') === 'pull' && plan('2026-12-19T13:02:00Z', drill) === 'pull'
    && plan('2026-12-20T13:02:00Z', [{ date: '2026-12-20', name: 'x' }]) === 'pull' && plan('2026-12-21T12:35:00Z', [], null) === 'pull' && plan('2026-12-21T12:35:00Z', [], { date: '2026-12-21', time: '10:59', session: { final: false, rule: 'short' } }) === 'pull' && /weekend with no session listed/.test(E.pullPlan(fri, at('2026-12-19T13:02:00Z'), []).why),
    'pullPlan: with Friday\'s close on file a Saturday morning has nothing to fetch, the weekend\'s evenings and Monday at 02:00 are probes, Monday evening is a pull; a listed weekend date is a pull; no snapshot, or an intraday one, is a pull');
  // the flag reaches the analysis: the site and the digest read a snapshot as the job did
  const mkSnap = (time, session) => { const d2 = JSON.parse(JSON.stringify(doc)); d2.time = time; if (session) d2.session = session; return d2; };
  const a1 = E.analyzeLatest([], [mkSnap('12:45', { final: true, rule: 'listed', kind: 'special' })], E.DEFAULTS, {}), a2 = E.analyzeLatest([], [mkSnap('18:31', { final: false, rule: 'evening', kind: 'evening' })], E.DEFAULTS, {}), a3 = E.analyzeLatest([], [mkSnap('12:45')], E.DEFAULTS, {}), a4 = E.analyzeLatest([], [mkSnap('18:31')], E.DEFAULTS, {});
  assert(a1.reg.intraday === false && a2.reg.intraday === true && a3.reg.intraday === true && a4.reg.intraday === false && /\(intraday\)/.test(E.digest(a2, E.DEFAULTS).split('\n')[0]) && !/\(intraday\)/.test(E.digest(a1, E.DEFAULTS).split('\n')[0]),
    'analysis: a snapshot that carries its session\'s record is read by it — a 12:45 closing table is not intraday, an 18:31 table saved while open is — and one without a record by its stamp, as before');
  // the digest says so once, on the day; an ordinary day says nothing
  const n1 = E.noticesDigest([], null, undefined, { session: l3 }), n2 = E.noticesDigest([], null, undefined, { session: w1 }), n3 = E.noticesDigest([], null, undefined, { session: w3 });
  assert(/^DATA NOTICES\n• SPECIAL SESSION: Muhurat trading, Friday \(listed 18:15–19:15\) — NSE's table closed at 19:27\./.test(n1) && /SPECIAL SESSION: a weekend session, Sunday — NSE's table closed at 15:45/.test(n2) && /a weekend session, Saturday/.test(n3) && n1.length < 190
    && E.noticesDigest([], null, undefined, { session: r1 }) === null && E.noticesDigest([], null, undefined, { session: e1 }) === null,
    `notices: a special session is one line in the digest (${n1.length} characters with a name and hours), and a regular day or a table that is not final says nothing`);
  // a reminder can come round once a year; the list in config.json is well formed
  const cfg = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8')); const yr = cfg.reminders.find(r => r.repeat === 'yearly'); const hhmm = x => x == null || /^\d{2}:\d{2}$/.test(x);
  assert(yr && /sessions\.special/.test(yr.text) && yr.text.length <= 245 && /DESK CHECKS DUE\n• 2028-10-01 \(yearly\)/.test(E.remindersDue([yr], '2028-10-02', undefined, '2028-09-29') || '') && E.remindersDue([yr], '2028-09-30', undefined, '2028-09-29') === null && E.remindersDue([yr], '2028-10-03', undefined, '2028-10-02') === null
    && cfg.sessions && Array.isArray(cfg.sessions.special) && cfg.sessions.special.every(x => /^\d{4}-\d{2}-\d{2}$/.test(x.date) && hhmm(x.open) && hhmm(x.close)),
    `reminders: 'yearly' comes round every 1 Oct and is printed once (${yr ? yr.text.length : 0} characters); config.json → sessions.special is a list of dated entries with hours as HH:MM`);
  // the workflow: slots on Saturday and Sunday, two late ones every day, the weekday ladder as it was; the job reads the plan and the session
  const wf = await fs.readFile(path.join(ROOT, '.github', 'workflows', 'daily.yml'), 'utf8'); const crons = (wf.match(/- cron: '([^']+)'/g) || []).map(x => x.slice(9, -1)); const dow = c => c.split(' ')[4];
  const fj = await fs.readFile(path.join(ROOT, 'scripts', 'fetch.mjs'), 'utf8');
  assert(crons.filter(c => dow(c) === '1-5').length === 14 && crons.filter(c => dow(c) === '0,6').length === 3 && crons.filter(c => dow(c) === '*').join() === '32 15 * * *,32 17 * * *' && new Set(crons).size === crons.length && crons.length === 19,
    'daily.yml: the fourteen weekday slots as they were, two late slots on every day (21:02 and 23:02 IST) and three more on Saturday and Sunday');
  assert(/E\.pullPlan\(latest0, Date\.now\(\), SPECIAL\)/.test(fj) && /E\.sessionState\(\{ date, time \}, Date\.now\(\), SPECIAL\)/.test(fj) && /if \(PROBE\) \{[^\n]*process\.exit\(0\)/.test(fj) && fj.indexOf('if (PROBE) {') < fj.indexOf('await telegram(E.failureNotice')
    && /!sess\.final && SCHEDULED && !FORCE && !DRY/.test(fj) && fj.indexOf('snapshot unchanged') < fj.indexOf("fetchIndex('NIFTY 50')") && /latestSession: doc\.session \|\| null/.test(fj) && /existing\.session\.final === false && sess\.final/.test(fj),
    'fetch.mjs: the plan is read before NSE is called and the session off the table\'s stamp; a refused weekend probe ends quietly, before the alert; a scheduled run saves no open session; "unchanged" is found before the second call; a table saved while open is saved again once final'); }

// 28. the Results drift card opens on its green rows (owner, 18 Dec 2026): each season has a small button of its own that shows every stock
//     of that season and hides them again — apart from the card's fold in its title.
{ const DR = require(path.join(ROOT, 'drift.js')); const H = DR.highlighted;
  assert(H({ promise: true }, { label: 'no' }) && H({ promise: true }, null) && H({}, { label: 'asap' }) && H({}, { label: 'buy' }) && !H({}, { label: 'maybe' }) && !H({}, { label: 'no' }) && !H({}, null) && !H(null, { label: 'buy' }),
    'drift card: the rows a season opens on are the ★ rows and the stocks labelled buy ASAP or still buyable; maybe, don\'t buy and unlabelled rows are behind the season\'s button');
  const js = await fs.readFile(path.join(ROOT, 'drift.js'), 'utf8'), html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8'); const page = js.slice(js.indexOf('function render'));
  assert(/const all = !rest \|\| !!OPEN\[S\.label\]; const list = all \? rowsAll : hi;/.test(page) && /Show all \$\{rowsAll\.length\}/.test(page) && /Show the \$\{hi\.length\} highlighted only/.test(page) && /aria-expanded="\$\{all\}"/.test(page) && /const OPEN = \{\};/.test(js) && !/localStorage|sessionStorage/.test(js)
    && /closest\('#driftBody \.drift-more'\)/.test(page) && /\.btn\.drift-more\{[^}]*font-size:11\.5px/.test(html) && /<details class="card" id="driftCard" open hidden>/.test(html) && /small button on the season’s line/.test(await fs.readFile(path.join(ROOT, 'help.js'), 'utf8')),
    'drift card: a season with rows to hide gets a small button — Show all N / Show the N highlighted only — smaller than the card\'s own fold, which is unchanged; nothing is remembered between loads; the "?" box says so');
  const D = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'results', 'drift.json'), 'utf8')); const S0 = D.seasons[D.seasons.length - 1]; const hi = S0.trades.filter(t => H(t, t.now || null));
  assert(hi.length > 0 && hi.length < S0.trades.length && hi.filter(t => t.promise).length === S0.trades.filter(t => t.promise).length && S0.trades.filter(t => t.now && (t.now.label === 'asap' || t.now.label === 'buy')).every(t => hi.includes(t)),
    `drift card, on the file as committed: the newest season opens on ${hi.length} of its ${S0.trades.length} stocks — every ★ row and every stock labelled buy ASAP or still buyable`); }

console.log('\n' + E.digest(res, E.DEFAULTS).split('\n').slice(0, 6).join('\n'));
if (fails) { console.error(`\n${fails} test(s) failed`); process.exit(1); } else console.log('\nall tests passed');
