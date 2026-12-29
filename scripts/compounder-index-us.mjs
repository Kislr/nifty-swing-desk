#!/usr/bin/env node
/* Compounder — the Russell 2000's closes for the earlier-years window (README, D5).
 *
 *   node scripts/compounder-index-us.mjs                  # one request to Yahoo's chart API; writes compounder/data/us/index-early.json
 *   options: --from 2002-01-01 --to 2014-12-31   --out <file>
 *
 * The earlier-years run scales the screen's size band by the level of the index (reports/compounder-hypothesis-3-earlier-years-
 * 2026-12-27.md), and the price store of the earlier window carries the index beside its prices. The repository's own price store has
 * the index from 2014 on; this fetches the years before, once. An index level is public and is committed, as the later years are.
 * It refuses to write a series with a hole in it: fewer than 240 trading days in a whole year, or more than 7 calendar days between
 * two closes. Where the new series and the store overlap, the two are set against each other and the largest difference is printed.
 * The span is asked by its days, twelve before the first and ten after the last: asked as "max", Yahoo answers in bars of three months
 * (the first run, 29 Dec 2026, was refused for that). An answer that is not in days is refused by name. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chart, readYear, INDEX } from './compounder-prices-us.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FROM = '2002-01-01', TO = '2014-12-31';
const day = d => Date.parse(d + 'T00:00:00Z') / 86400000;

/** Chart bars [{ d, o, h, l, c }] → the file's document, or throws naming what is wrong with the series. */
export function buildIndex(bars, { from = FROM, to = TO, asOf = new Date().toISOString().slice(0, 10) } = {}) {
  const rows = (bars || []).filter(b => b && b.d >= from && b.d <= to && b.c != null).sort((a, b) => (a.d < b.d ? -1 : 1));
  if (!rows.length) throw new Error(`no close of the index between ${from} and ${to}`);
  for (let i = 1; i < rows.length; i++) { if (rows[i].d === rows[i - 1].d) throw new Error(`the day ${rows[i].d} is there twice`); if (day(rows[i].d) - day(rows[i - 1].d) > 7) throw new Error(`no close between ${rows[i - 1].d} and ${rows[i].d} — a hole of more than 7 days; nothing written`); }
  if (day(rows[0].d) - day(from) > 7 || day(to) - day(rows[rows.length - 1].d) > 7) throw new Error(`the series runs ${rows[0].d} → ${rows[rows.length - 1].d}, short of ${from} → ${to}; nothing written`);
  const perYear = {}; for (const r of rows) perYear[r.d.slice(0, 4)] = (perYear[r.d.slice(0, 4)] || 0) + 1;
  const whole = Object.keys(perYear).filter(y => `${y}-01-08` >= from && `${y}-12-24` <= to); const thin = whole.filter(y => perYear[y] < 240);
  if (thin.length) throw new Error(`fewer than 240 trading days in ${thin.join(', ')}; nothing written`);
  const col = k => rows.map(r => (r[k] != null ? r[k] : null));
  return { name: INDEX, source: 'Yahoo Finance chart API', asOf, from: rows[0].d, to: rows[rows.length - 1].d, days: rows.length, perYear, dates: rows.map(r => r.d), o: col('o'), h: col('h'), l: col('l'), c: col('c') };
}
/** The new series against a year file of the store, on the days both hold: → { days, maxDiffPct } or null. */
export function overlap(doc, yearFile) {
  if (!yearFile || !yearFile.index || !yearFile.dates) return null; const at = new Map(doc.dates.map((d, i) => [d, doc.c[i]])); let days = 0, max = 0;
  yearFile.dates.forEach((d, i) => { const a = at.get(d), b = yearFile.index.c ? yearFile.index.c[i] : null; if (a == null || b == null) return; days++; const x = Math.abs(a / b - 1) * 100; if (x > max) max = x; });
  return days ? { days, maxDiffPct: +max.toFixed(4) } : null;
}

export async function main(argv = [], { chartFn = chart, readYearFn = readYear } = {}) {
  const arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
  const from = arg('from', FROM), to = arg('to', TO), out = arg('out', path.join(ROOT, 'compounder', 'data', 'us', 'index-early.json'));
  const shift = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const got = await chartFn(INDEX, { from: shift(from, -12), to: shift(to, 10) }); if (got.error) throw new Error(`the index was not read: ${got.error}`);
  if (got.meta && got.meta.granularity && got.meta.granularity !== '1d') throw new Error(`the answer is in bars of ${got.meta.granularity}, not of a day; nothing written`);
  const doc = buildIndex(got.bars, { from, to });
  const seen = []; for (const y of Object.keys(doc.perYear)) { const yf = await readYearFn(y).catch(() => null); const o = overlap(doc, yf); if (o) seen.push({ year: y, ...o }); }
  doc.overlap = seen;
  await fs.mkdir(path.dirname(out), { recursive: true }); await fs.writeFile(out, JSON.stringify(doc));
  console.log(`${INDEX}: ${doc.days} closes, ${doc.from} → ${doc.to} (${Object.entries(doc.perYear).map(([y, n]) => `${y} ${n}`).join(', ')})`);
  console.log(seen.length ? `against the store, on the days both hold: ${seen.map(o => `${o.year} — ${o.days} days, largest difference ${o.maxDiffPct}%`).join('; ')}` : 'no day in common with the store, so nothing to set it against');
  console.log(`wrote ${path.relative(ROOT, out) || out}`);
  return doc;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch(e => { console.error(e.message || e); process.exit(1); });
