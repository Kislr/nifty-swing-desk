#!/usr/bin/env node
/* What the Results drift card's four labels were worth on the ten-year list (15 Dec 2026; reports/results-drift-standing-2026-12-15.md,
 * section 2 — the rule and what would count against it were written before this script existed).
 *
 *   node scripts/drift-standing-check.mjs                 # prints the tables as markdown; writes nothing
 *   node scripts/drift-standing-check.mjs --span 40 --ahead 10
 *
 * For every primary-row trade of scripts/backtest-pead.mjs (that day's NIFTY 500 members, corporate actions applied) and every close
 * from its entry day to --span sessions after it (40), the label is worked out as the card would have that evening — drift.js's
 * `standing`, with the momentum engine's rank of that day on the membership list — and the outcome is a purchase at the next open sold
 * at the close --ahead sessions after the label (10), less the rule's 30 bps, and the same less the NIFTY 50 from the label's close to
 * that close. A label-day without the next open, that later close or the index is left out. A trade gives up to span + 1 label-days and
 * they overlap, so the tables give means and counts and no t-statistic. Nothing here feeds the rule, the card or the digest. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { study, RULE, momentumRanks, standingInput } from './backtest-pead.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const E = require(path.join(ROOT, 'engine.js')); const DR = require(path.join(ROOT, 'drift.js'));
const argv = process.argv.slice(2); const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };

/** The label-days of a trade list. Returns [{ label, why, k, ret, excess, year, id }] — ret and excess in per cent. `rankAt(i)` → { SYM: rank }. */
export function labelDays(trades, bars, rankAt, o) {
  o = Object.assign({ span: 40, ahead: 10, costBps: RULE.costBps }, o || {}); const pos = {}; bars.dates.forEach((d, i) => (pos[d] = i)); const N = bars.dates.length; const out = []; const half = o.costBps / 2 / 10000; const ix = bars.index && bars.index.c;
  trades.forEach((t, id) => { const B = bars.sym[t.sym], i = pos[t.entryDate]; if (!B || i == null) return;
    for (let d = i; d <= i + o.span && d + o.ahead < N; d++) { const buy = B.o[d + 1], sell = B.c[d + o.ahead]; if (!(buy > 0) || !(sell > 0)) continue;
      const now = DR.standing(t, standingInput(B, i, d, rankAt(d)[t.sym])); if (!now) continue;
      const ret = (sell * (1 - half)) / (buy * (1 + half)) - 1; const nifty = ix && ix[d] > 0 && ix[d + o.ahead] > 0 ? ix[d + o.ahead] / ix[d] - 1 : null; if (nifty == null) continue;
      out.push({ label: now.label, why: now.why, k: now.k, ret: ret * 100, excess: (ret - nifty) * 100, year: bars.dates[d].slice(0, 4), id }); } });
  return out;
}
export function summarize(rows) { const n = rows.length; if (!n) return { n: 0, trades: 0, ret: null, excess: null, up: null }; const m = f => rows.reduce((p, r) => p + f(r), 0) / n;
  return { n, trades: new Set(rows.map(r => r.id)).size, ret: +m(r => r.ret).toFixed(2), excess: +m(r => r.excess).toFixed(2), up: Math.round(rows.filter(r => r.ret > 0).length / n * 100), ahead: Math.round(rows.filter(r => r.excess > 0).length / n * 100) }; }

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const HIST = arg('hist', path.join(ROOT, 'data', 'history')); const files = []; for (const f of (await fs.readdir(HIST)).sort()) if (/^\d{4}\.json$/.test(f)) files.push(JSON.parse(await fs.readFile(path.join(HIST, f), 'utf8')));
  const adjustments = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'adjustments.json'), 'utf8').catch(() => 'null')); const bars = E.buildBars(files, [], { adjustments }); const N = bars.dates.length;
  const MEM = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'membership', 'members.json'), 'utf8')); const custom = (JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'sectors.json'), 'utf8').catch(() => '{"map":{}}'))).map || {};
  const eventsDoc = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'results', 'events.json'), 'utf8')); const S = study(bars, eventsDoc, { members: MEM, custom }); const trades = S.rows.primary.trades;
  const cache = new Map(); const rankAt = i => { let r = cache.get(i); if (!r) cache.set(i, r = momentumRanks(bars, i, MEM, custom)); return r; };
  const span = +arg('span', 40), ahead = +arg('ahead', 10); const rows = labelDays(trades, bars, rankAt, { span, ahead });
  const sg = x => x == null ? '—' : (x > 0 ? '+' : '') + x.toFixed(2) + '%'; const line = (name, r) => { const s = summarize(r); return `| ${name} | ${s.n} | ${s.trades} | ${sg(s.ret)} | ${sg(s.excess)} | ${s.up == null ? '—' : s.up + '%'} | ${s.ahead == null ? '—' : s.ahead + '%'} |`; };
  const hdr = `| label | label-days | trades | mean ${ahead}-session return | mean excess vs NIFTY 50 | up | ahead of the index |\n|---|---|---|---|---|---|---|`; const L = DR.LABELS; const order = ['asap', 'buy', 'maybe', 'no'];
  const out = [`History ${bars.dates[0]} → ${bars.dates[N - 1]}, ${trades.length} trades on the list, ${rows.length} label-days (entry day to ${span} sessions after it; bought at the next open, sold at the close ${ahead} sessions after the label, ${RULE.costBps} bps).`, '',
    hdr, line('**all label-days**', rows), ...order.map(k => line(L[k], rows.filter(r => r.label === k))), '',
    'By reason:', '', hdr, ...order.flatMap(k => [...new Set(rows.filter(r => r.label === k).map(r => r.why))].sort().map(w => line(`${L[k]} — ${w}`, rows.filter(r => r.label === k && r.why === w)))), '',
    `Inside the rule's ${RULE.hold} sessions (k < ${RULE.hold}) and past them:`, '', hdr, ...order.flatMap(k => [line(`${L[k]}, inside`, rows.filter(r => r.label === k && r.k < RULE.hold)), line(`${L[k]}, past`, rows.filter(r => r.label === k && r.k >= RULE.hold))]), line('all, inside', rows.filter(r => r.k < RULE.hold)), line('all, past', rows.filter(r => r.k >= RULE.hold)), '',
    'By year — still buyable against all label-days (mean excess vs NIFTY 50):', '', '| year | still buyable: label-days | mean excess | all label-days | mean excess | maybe | don’t buy |', '|---|---|---|---|---|---|---|',
    ...[...new Set(rows.map(r => r.year))].sort().map(y => { const a = rows.filter(r => r.year === y); const f = k => summarize(a.filter(r => r.label === k)); return `| ${y} | ${f('buy').n} | ${sg(f('buy').excess)} | ${a.length} | ${sg(summarize(a).excess)} | ${sg(f('maybe').excess)} | ${sg(f('no').excess)} |`; })];
  console.log(out.join('\n'));
}
