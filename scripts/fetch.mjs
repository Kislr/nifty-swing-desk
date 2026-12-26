#!/usr/bin/env node
/* Daily job: pull the NSE market-watch table, save a snapshot into data/, recompute
 * signals, and (optionally) send a Telegram digest.
 *
 *   node scripts/fetch.mjs            # normal run
 *   node scripts/fetch.mjs --force    # save even if the snapshot date already exists with the same time
 *   node scripts/fetch.mjs --dry      # fetch + compute, print digest, write nothing
 *   node scripts/fetch.mjs --resend   # send the digest of the snapshot on file again; no call to NSE, nothing written
 *
 * Env: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (optional) — set as GitHub Actions secrets.
 *
 * Paper book (13 Nov 2026): with config.paper = {from, capital?, benchmarks: [...]} the job also replays the momentum engine's
 * rules from `from` on the history it already has (M.paperBook), saves each benchmark index's close for the day into
 * data/benchmarks/live.json, prints a PAPER BOOK block in the digest and writes the book into latest.json for the site.
 * Twenty-one books (A21, 23 Nov 2026): config.paper.books = 21 replays the same rules from each of the first 21 sessions on or after
 * `from` (M.paperBooks; book 1 is the book above, unchanged), adds one line to the PAPER BOOK block — median, range, how many are ahead
 * of config.paper.fund over their own days — and writes the table into latest.json as paperBooks. config.paper.starts, once set, fixes
 * the 21 start days. The rule for reading them: reports/momentum-books-reading-rule-2026-11-23.md.
 * Series (A22 step 1, 25 Nov 2026): NSE's row names the series each share trades in (EQ; BE / BZ = trade-for-trade; RR, IV). The job keeps
 * the names that are not in EQ in the snapshot (`series`) and in the history file (`series[date]`), beside the rows and bars, which are
 * unchanged; the PAPER BOOK block gains a TRADE-FOR-TRADE line on a day a holding is in BE / BZ or a trade was made at its band, and
 * latest.json carries the record (paper.t2t, paperBooks.t2t). Nothing is bought, sold or skipped because of it. The live momentum list
 * is ranked on the point-in-time membership, as the books are.
 * Special sessions (18 Dec 2026; reports/special-sessions-rule-2026-12-18.md): the workflow now has slots on Saturday and Sunday and two
 * late ones every evening, and this job no longer reads "14:30 or later" as the close. E.pullPlan says whether to ask NSE at all — on a
 * weekend with no session listed the run is a probe: it asks once, and a refusal is a warning, not an alert. E.sessionState says whether
 * the table is its session's closing table, from the table's stamp, the clock and config.json → sessions.special; the answer is saved
 * with the snapshot (`session`, only when the day was not an ordinary one) and in data/index.json (`latestSession`). A scheduled run
 * that finds a session still open saves nothing and leaves it to a later slot, so a Muhurat hour is never kept half-way through.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { membershipFilter } from './membership.mjs';
import { NSE_DEFAULT, nseSession as openSession, nseHeaders, originOf, describeRefusal, parseIndexHistory } from './nse.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const E = require(path.join(ROOT, 'engine.js')); const M = require(path.join(ROOT, 'momentum.js')); 
const config = JSON.parse(await fs.readFile(path.join(ROOT, 'config.json'), 'utf8'));
const args = new Set(process.argv.slice(2));
const DRY = args.has('--dry'), FORCE = args.has('--force');
const DATA = path.join(ROOT, 'data'), SNAPS = path.join(DATA, 'snapshots');
const SPECIAL = (config.sessions && Array.isArray(config.sessions.special)) ? config.sessions.special : [];   // listed special sessions: [{date, name?, open?, close?}]
const SCHEDULED = process.env.GITHUB_EVENT_NAME === 'schedule';
let PROBE = false;   // a scheduled run on a weekend with no session listed: it asks NSE once, and a refusal is not an alert

// NSE's host (audit A17, 21 Nov 2026): the first visit says where NSE answers from this connection (www.nseindia.com, or www.nseindia.in
// when .com redirects there) and every API call goes to that host — a call sent to .com with a cookie issued on .in is refused, because
// fetch drops the Cookie header when a redirect crosses hosts. scripts/nse.mjs holds the logic; results-dates.mjs has done this since PR #45.
let ORIGIN = NSE_DEFAULT; let LAST_NSE = null;   // LAST_NSE: what NSE last answered and where, for the failure message
const PAGE = '/market-data/live-equity-market';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function nseSession() {
  // NSE sits behind a bot-filter that wants a browser-like first visit; keep the cookies it sets and note the host that answered.
  const s = await openSession(PAGE, { origin: ORIGIN });
  if (s.origin !== ORIGIN) { console.log(`NSE answered on ${s.origin}; the API calls go there`); ORIGIN = s.origin; }
  return s;
}
/** One API call inside a fresh session. Throws with the status and the host that answered, so a refusal can be read from the log. */
async function nseApi(pathAndQuery) {
  const s = await nseSession(); await sleep(800);
  const res = await fetch(s.origin + pathAndQuery, { headers: nseHeaders(s, { Referer: s.origin + PAGE }) });
  const landed = originOf(res.url || s.origin, s.origin); if (landed !== ORIGIN) { console.log(`NSE's API answered on ${landed}; the next call starts there`); ORIGIN = landed; }
  const text = await res.text();
  if (!res.ok) { LAST_NSE = describeRefusal(res.status, s, res.url); throw new Error(LAST_NSE); }
  return text;
}
async function fetchIndex(indexName, attempts = 4) {
  let lastErr;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const text = await nseApi(`/api/NextApi/apiClient/marketWatchApi?functionName=getIndicesData&symbol=${encodeURIComponent(indexName)}`);
      if (!text.trim().startsWith('{')) throw new Error(`non-JSON body from ${ORIGIN.replace('https://', '')} (bot filter?)`);
      const json = JSON.parse(text);
      const rows = E.rowsFromNseApi(json);
      if (rows.filter(r => !r.isIndex).length < 10) throw new Error(`only ${rows.length} rows parsed`);
      const meta = json && json.data && !Array.isArray(json.data) ? json.data : {};
      if (meta.marketStatus) console.log(`market: ${meta.marketStatus.marketStatusMessage || meta.marketStatus.marketStatus} · ${meta.timestamp || ''}`);
      return rows;
    } catch (e) { lastErr = e; console.warn(`attempt ${attempt} failed: ${e.message}`); await sleep(2500 * attempt); }
  }
  throw lastErr;
}
/** NIFTY 50 bars for a range of dates from NSE's index history — the source the October 2026 holes were filled from by hand. Used by the
 *  index repair below, best effort: at most four calls of 90 days, and a refusal is the caller's warning, not a failed job. */
async function fetchIndexHistory(fromISO, toISO) {
  const dmy = d => d.split('-').reverse().join('-'); const iso = d => d.toISOString().slice(0, 10); const out = {};
  let a = new Date(fromISO + 'T00:00:00Z'); const end = new Date(toISO + 'T00:00:00Z'); let calls = 0;
  while (a <= end && calls++ < 4) { const b = new Date(Math.min(end.getTime(), a.getTime() + 89 * 86400000));
    Object.assign(out, parseIndexHistory(JSON.parse(await nseApi(`/api/historicalOR/indicesHistory?indexType=${encodeURIComponent('NIFTY 50')}&from=${dmy(iso(a))}&to=${dmy(iso(b))}`))));
    a = new Date(b.getTime() + 86400000); }
  return out;
}
function stampOf(rows) {
  // "2026-10-16 15:30:00" → {date:'2026-10-16', time:'15:30'}; fall back to IST now.
  const lu = rows.map(r => r.lastUpdate).filter(Boolean).sort().pop();
  const m = lu && String(lu).match(/(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/);
  if (m) return { date: m[1], time: m[2] };
  const d = new Date(Date.now() + 330 * 60000); return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16) };
}
async function readJSON(p, fallback) { try { return JSON.parse(await fs.readFile(p, 'utf8')); } catch { return fallback; } }
async function loadHistory(limit) {
  const idx = await readJSON(path.join(DATA, 'index.json'), { dates: [] });
  const dates = idx.dates.slice(-limit);
  const snaps = []; for (const d of dates) { const s = await readJSON(path.join(SNAPS, d + '.json'), null); if (s) snaps.push(s); }
  return snaps;
}
const HISTDIR = path.join(DATA, 'history');
async function loadHistoryFiles(year, fromYear) { // this year and the previous one: enough for 52-week levels and all indicators; back to the year before the paper book started, so the book can be replayed from its first day
  const first = Math.min(year - 1, fromYear ? fromYear - 1 : year - 1); const out = []; for (let y = first; y <= year; y++) { const f = await readJSON(path.join(HISTDIR, y + '.json'), null); if (f) out.push(f); } return out;
}
const PAPER = config.paper || null; const LIVE_BM = path.join(DATA, 'benchmarks', 'live.json');   // paper book (13 Nov 2026): {from, capital?, benchmarks: [index names]}; the job saves those indices' closes here, one series per index
/** NSE's index list (display name → the short code the market-watch call takes). Best effort: E.indexCode falls back to the codes it carries. */
async function fetchIndexList() {
  try { const text = await nseApi('/api/NextApi/apiClient/marketWatchApi?functionName=getIndexList'); if (!text.trim().startsWith('{')) throw new Error('non-JSON body'); return JSON.parse(text); }
  catch (e) { console.warn(`index list unavailable (${e.message}); using the built-in index codes`); return null; }
}
/** Today's close (and the previous close) of each benchmark index — price index, from the same market-watch call the universe comes from.
 *  The call wants NSE's short code (NIFTY500MOMENTM50), not the display name in config.json: with the display name it answers {"data":{}},
 *  which is why no close was saved from 13 to 17 Nov 2026 (found 18 Nov). Never fatal: a missing day is a gap in the comparison, not a failed job. */
async function fetchBenchmarks(names, date) {
  const out = {}; const wanted = names.filter(n => n !== 'NIFTY 50'); if (!wanted.length) return out;   // NIFTY 50 is already the history's index series
  const list = await fetchIndexList();
  for (const name of wanted) { const code = E.indexCode(name, list);
    try { const bm = E.benchmarkClose(await fetchIndex(code, 2), name); if (bm) { out[name] = bm; console.log(`benchmark ${name} (${code}): ${bm.close}`); } else console.warn(`benchmark ${name} (${code}): index row not found; no close saved for ${date}`); }
    catch (e) { console.warn(`benchmark ${name} (${code}): fetch failed (${e.message}); no close saved for ${date}`); } }
  return out;
}
/** Telegram caps a message at 4,096 characters; the digest passed that on 13 Nov 2026 when the paper book joined it, so a long
 *  digest now goes as consecutive messages split at blank lines (E.chunks; a block is never cut in half unless it is itself over the cap). */
/** Sends `text` to Telegram; resolves to true when every part was taken, false when not (and true when Telegram is not configured —
 *  there is nothing to send). Never throws (15 Dec 2026): on 14 Dec the run that had fetched and computed the whole evening lost its
 *  connection to Telegram on this call ("fetch failed"), the error ended the run before the snapshot was committed, and the digest came
 *  two hours later from the next slot. Each message is now tried up to four times (E.retry: a lost connection, a 429 or a 5xx is tried
 *  again after 2, 5 and 15 seconds; a refusal — a 400 — is not), and a digest that still cannot be sent is the caller's to report. */
async function telegram(text, opts) {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) { console.log('(telegram not configured)'); return true; }
  const send = async body => { const r = await E.retry(async () => { const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text: body, disable_web_page_preview: true }), signal: AbortSignal.timeout(10000) });
      if (res.ok) return { ok: true }; const why = `HTTP ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`; return { ok: false, retry: res.status === 429 || res.status >= 500, why }; }, opts);
    if (!r.ok) console.warn(`telegram failed after ${r.tries} ${r.tries === 1 ? 'try' : 'tries'}: ${r.why}`); else if (r.tries > 1) console.log(`telegram: sent on try ${r.tries}`); return r; };
  // One message whenever the text fits Telegram's cap (18 Nov 2026); if Telegram refuses it anyway, or it is longer, split at blank lines — 4,000 leaves room for the "(1/2) " prefix.
  // A message that could not be delivered at all (no connection after every try) is not split and tried again: the parts would not get through either.
  if (text.length <= E.TELEGRAM_MAX) { const r = await send(text); if (r.ok) return true; if (!r.refused) return false; }
  const parts = E.chunks(text, 4000);
  for (let k = 0; k < parts.length; k++) if (!(await send((parts.length > 1 ? `(${k + 1}/${parts.length}) ` : '') + parts[k])).ok) return false;
  return true;
}

// --resend (15 Dec 2026): send the digest of the snapshot on file again and nothing else — no call to NSE, nothing written. The workflow
// runs it after the commit when the evening's send did not get through; it waits longer between tries (five, fifteen seconds apart; two minutes at the most).
if (args.has('--resend')) { const latest = await readJSON(path.join(DATA, 'latest.json'), null);
  if (!latest || !latest.digest) { console.error('--resend: data/latest.json has no digest'); process.exit(1); }
  if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) { console.log('(telegram not configured) — nothing to send'); process.exit(0); }
  const sent = await telegram(latest.digest, { tries: 5, waits: [15000] });
  console.log(sent ? `digest of ${latest.date} ${latest.time || ''} sent` : `::error::The digest of ${latest.date} could not be sent to Telegram. The snapshot is saved and the site is current; the digest's text is in data/latest.json.`); process.exit(sent ? 0 : 1); }

try {
  // Nothing new to fetch (21 Nov 2026): once the snapshot on file is the last session's, with its closing stamp, NSE is not called at all.
  // The slot ladder runs about a dozen more slots after the one that sends the digest; each used to make four calls to learn "snapshot
  // unchanged", and on 19 and 20 Nov one a night was refused (HTTP 403) and failed the run. --force and --dry always fetch.
  const idx0 = await readJSON(path.join(DATA, 'index.json'), null); const latest0 = idx0 && idx0.latest ? { date: idx0.latest, time: idx0.latestTime, session: idx0.latestSession || null } : null;
  if (!DRY && !FORCE) { const plan = E.pullPlan(latest0, Date.now(), SPECIAL);
    if (plan.plan === 'done') { console.log(`snapshot ${latest0.date} ${latest0.time} is the latest NSE can have published — nothing to fetch, NSE not called`); process.exit(0); }
    if (plan.plan === 'probe' && SCHEDULED) { PROBE = true; console.log(`weekend probe (${plan.why}): asking NSE once whether a session was held`); } }
  const rows = await fetchIndex(config.index || 'NIFTY 500', PROBE ? 2 : 4);
  const { date, time } = stampOf(rows);
  // Special sessions (18 Dec 2026): is this the session's closing table? Read off the stamp, the clock and the listed sessions — E.sessionState.
  const sess = E.sessionState({ date, time }, Date.now(), SPECIAL);
  if (PROBE && latest0 && date > latest0.date) { PROBE = false; console.log(`weekend probe: NSE has a session of ${date} — from here on this is an ordinary run`); }
  if (sess.kind !== 'regular' || !sess.final) console.log(`session: ${date} ${time} — ${sess.final ? 'closing table' : 'not final'} (${sess.kind}${sess.name ? ', ' + sess.name : ''}${sess.hours ? ', listed ' + sess.hours : ''}): ${sess.why}`);
  // Nothing new: the table is the one already on file. Asked before the NIFTY 50 and index-fund calls (18 Dec 2026), so a holiday or a
  // weekend probe costs NSE one call. One exception — the table on file was saved while its session was open, and the same stamp is now final.
  const existing = await readJSON(path.join(SNAPS, date + '.json'), null);
  const reopen = !!(existing && existing.session && existing.session.final === false && sess.final);
  if (existing && existing.time === time && !FORCE && !reopen) { console.log('snapshot unchanged (market closed today?) — nothing to do'); process.exit(0); }
  // A scheduled run never saves a session that is still open: the slot that finds the closing table does (the late slots, or tomorrow's first).
  if (!sess.final && SCHEDULED && !FORCE && !DRY) { console.log(`::notice::NSE's table for ${date} is stamped ${time} and is not final (${sess.why}). Nothing saved; a later slot saves the session once it has closed.`); process.exit(0); }
  // The history files carry NIFTY 50 as the benchmark (see backfill.mjs). When the universe is a different index its
  // market-watch payload only includes that index's row, so fetch the NIFTY 50 row separately and use it as doc.index;
  // the universe's own index row is kept as doc.universeIndex for display.
  if ((config.index || 'NIFTY 500') !== 'NIFTY 50') {
    try { const n50 = (await fetchIndex('NIFTY 50')).filter(r => r.isIndex && /^NIFTY 50$/.test(r.sym)); if (n50.length) rows.push(n50[0]); else console.warn('NIFTY 50 row not found; index bar will not be appended to history'); }
    catch (e) { console.warn('NIFTY 50 fetch failed (' + e.message + '); index bar will not be appended to history'); }
  }
  const doc = E.toSnapshotDoc(rows, date, time, 'nse-api');
  // The session's record travels with the snapshot when the day was not an ordinary one, so the site reads it as the job did (E.analyzeLatest → snap.session.final).
  if (sess.kind !== 'regular' || !sess.final) doc.session = { final: sess.final, rule: sess.rule, kind: sess.kind, name: sess.name || undefined, hours: sess.hours || undefined };
  console.log(`fetched ${doc.count} stocks for ${date} ${time} (${config.index})`);
  // Series (A22, 25 Nov 2026): NSE's row says which series each share trades in today; the snapshot and the history keep the ones that are not EQ.
  if (doc.series) { const by = {}; for (const sr of Object.values(doc.series)) by[sr] = (by[sr] || 0) + 1; const t2t = Object.keys(doc.series).filter(k => E.T2T.includes(doc.series[k])).sort();
    console.log(`series: ${doc.count - Object.keys(doc.series).length} in EQ${Object.keys(by).sort().map(k => `, ${by[k]} in ${k}`).join('')}${t2t.length ? ` — trade-for-trade: ${t2t.join(', ')}` : ''}`); }
  else console.warn('series: the payload names no series today — none recorded for this day (the bhavcopy has them: BACKFILL.md, "Series — the home run")');


  const hist = (await loadHistory(config.historyDays || 90)).filter(s => s.date !== date);
  const snaps = [...hist, doc].sort((a, b) => a.date.localeCompare(b.date));
  const custom = (await readJSON(path.join(DATA, 'sectors.json'), { map: {} })).map || {};
  const year = Number(date.slice(0, 4)); const histFiles = await loadHistoryFiles(year, PAPER && PAPER.from ? Number(String(PAPER.from).slice(0, 4)) : null);
  let adjustments = await readJSON(path.join(DATA, 'adjustments.json'), null);   // corporate actions, optional (scripts/corporate-actions.mjs)
  // Data notices (19 Nov 2026, audit A7 / A18), before anything is computed: a bonus or split that went ex today and is not in the table yet is
  // read off NSE's own row and applied now, provisionally — otherwise the bars show a fall of a third or more and the paper book sells on it;
  // and a day on which most previous closes disagree with NSE's means the history is missing a session.
  const pre = E.buildBars(histFiles, snaps, { adjustments }); const iL = pre.dates.length - 1; const pend = E.pendingAdjustments(pre, iL), gap = E.sessionGap(pre, iL); const applyPend = pend.length > 0 && pend.length <= 5;
  if (applyPend) { if (!adjustments) adjustments = { asOf: date, source: 'daily job (provisional entries only; run scripts/corporate-actions.mjs)', symbols: {} }; const table = adjustments.symbols || adjustments;
    for (const p of pend) { (table[p.sym] = table[p.sym] || []).push(E.provisionalEvent(p)); console.log(`corporate action: ${p.sym} ÷${p.factor} before ${p.exDate} (NSE change ${p.pct}%, bars ${((p.close / p.yclose - 1) * 100).toFixed(1)}%) — provisional entry added to data/adjustments.json`); } }
  else if (pend.length) console.warn(`corporate actions: ${pend.length} names look adjusted today (${pend.map(p => p.sym).join(', ')}) — too many to apply unseen; nothing written`);
  if (gap && gap.missing) console.warn(`history gap: ${gap.off} of ${gap.n} previous closes differ from NSE's — a session between ${gap.prevDate} and ${gap.date} is missing`);
  // Index repair (audit A8, 21 Nov 2026), before anything is computed: a day saved without its NIFTY 50 bar (the second fetch failed that
  // evening) is filled here, so a hole lasts until the next run instead of for good. Yesterday's close comes with today's own NIFTY 50 row
  // (its previous close — no extra call, and not used when the history is missing a session); older holes are asked of NSE's index history.
  // Whatever stays missing is named in the digest, and the gate's average steps over up to five missing closes meanwhile (momentum.js).
  const repairs = []; { const holes = E.indexHoles(pre, iL).filter(d => d !== date);
    if (holes.length) { const fills = {}; const prevDate = pre.dates[iL - 1]; const n50 = rows.find(r => r.isIndex && /^NIFTY 50$/.test(r.sym));
      if (holes.includes(prevDate) && n50 && n50.prev > 0 && !(gap && gap.missing)) fills[prevDate] = { c: n50.prev, source: "from today's previous close" };
      const older = holes.filter(d => !fills[d]);
      if (older.length) { try { const got = await fetchIndexHistory(older[0], older[older.length - 1]); for (const d of holes) if (got[d]) fills[d] = Object.assign({ source: "from NSE's index history" }, got[d]); }
        catch (e) { console.warn(`index repair: NSE's index history did not answer (${e.message}); ${older.length} NIFTY 50 close(s) still missing: ${older.slice(0, 6).join(', ')}`); } }
      for (const d of Object.keys(fills).sort()) { const f = fills[d]; const file = histFiles.find(h => h.dates && h.dates.includes(d)); if (!file) continue;
        const snap = { date: d, rows: {}, index: { name: 'NIFTY 50', open: f.o ?? null, high: f.h ?? null, low: f.l ?? null, ltp: f.c } };
        E.appendSnapshotToHistory(file, snap); repairs.push({ date: d, source: f.source, snap }); console.log(`index repair: NIFTY 50 ${d} = ${f.c} (${f.source})`); } } }
  // Official closes (10 Dec 2026, owner's decision; reports/official-closes-2026-12-10.md), before anything is computed. NSE's row gives the last
  // traded price and that is what a day is saved with; the official close — what the backfill's bars and every backtest carry — comes with the
  // next row, as its previous close. So each run sets the earlier day's close from the rows on file: yesterday's from today's, and on its first
  // run every earlier day's from the snapshots kept since 16 Oct. No call to NSE. Today's bar is the last price until tomorrow's run; if
  // yesterday's digest said something of the books that the official close does not bear out, today's says so (the flips, below).
  const CONFIRMED = (config.closes && Array.isArray(config.closes.confirmed)) ? config.closes.confirmed : [];   // closes read on NSE's archive by a person (26 Dec 2026): [{date, sym, close, read, source}]
  const closeFix = E.officialCloses(histFiles, snaps, { confirmed: CONFIRMED }); const yesterday = pre.dates[iL - 1] || null;
  if (closeFix.fixes.length) { const big = closeFix.fixes.reduce((m, x) => (Math.abs(x.from / x.to - 1) > Math.abs(m.from / m.to - 1) ? x : m)); const ds = Object.keys(closeFix.days).sort();
    console.log(`official closes: ${closeFix.fixes.length} bar(s) on ${ds.length} day(s) (${ds[0]}${ds.length > 1 ? ' → ' + ds[ds.length - 1] : ''}) set from the next row's previous close — ${closeFix.days[yesterday] || 0} of them yesterday's (${yesterday}); largest ${big.sym} ${big.date} ${big.from} → ${big.to}`); }
  else console.log('official closes: nothing to set');
  for (const x of closeFix.fixes.filter(x => x.confirmed)) console.log(`official closes: ${x.sym} ${x.date} ${x.from} → ${x.to} — more than 5% apart, set because the figure was read on NSE's archive (config.json → closes.confirmed)`);
  for (const d of closeFix.gapDays) console.warn(`official closes: ${d} left as saved — the session after it is not in the history, so the next row's previous close is another day's`);
  for (const x of closeFix.far) console.warn(`official closes: ${x.sym} ${x.date} left as saved — the bar (${x.bar}) is ${((x.bar / x.prev - 1) * 100).toFixed(1)}% from NSE's previous close (${x.prev}); check it from home`);
  const result = E.analyzeLatest(histFiles, snaps, config.risk, custom, adjustments);
  // The live list is ranked on the point-in-time NIFTY 500 membership, as the paper books are (A22 step 1 (v), 25 Nov 2026). Until now it relied
  // on a non-member having no bar today — true every evening except one on which a members top-up has just loaded a past member's bars.
  const MEMB = await readJSON(path.join(DATA, 'membership', 'members.json'), null); const memFilter = MEMB ? membershipFilter(MEMB) : null;
  const mom = M.selectAt(result.bars, result.bars.dates.length - 1, config.momentum || {}, custom, memFilter);
  E.tagMomentum(result.signals, mom.ranked, (config.momentum && config.momentum.holdRank) || M.DEFAULTS.holdRank);   // momentum pullbacks first, tagged for the digest and latest.json
  // Paper book: the engine's rules replayed from PAPER.from on the same bars, beside the index funds (price indices saved day by day in data/benchmarks/live.json).
  let paper = null, books = null, live = null, todayBm = {}, flips = [];
  if (PAPER && PAPER.from) {
    live = await readJSON(LIVE_BM, {}); const got = await fetchBenchmarks(PAPER.benchmarks || [], date);
    // The call also carries the previous close: if the last trading day's close is missing (a failed fetch that day), fill it — a one-day gap heals itself.
    const prevDate = result.bars.dates.filter(d => d < date).pop();
    for (const [name, bm] of Object.entries(got)) { todayBm[name] = { [date]: bm.close }; if (prevDate && bm.prev && !(live[name] && live[name][prevDate] != null)) { todayBm[name][prevDate] = bm.prev; console.log(`benchmark ${name}: filled ${prevDate} from the previous close (${bm.prev})`); } }
    const merged = JSON.parse(JSON.stringify(live)); for (const [name, days] of Object.entries(todayBm)) Object.assign(merged[name] = merged[name] || {}, days);
    for (const name of PAPER.benchmarks || []) if (name !== 'NIFTY 50' && !merged[name]) merged[name] = {};
    // point-in-time NIFTY 500 membership (audit A6): the book ranks what the backtest ranks — MEMB, read above for the live list
    // Book 1 is the book the digest has carried since 13 Nov 2026 — the same call with the same arguments; books 2…n start on the following sessions (A21).
    const bookOpts = { from: PAPER.from, books: PAPER.books || 1, starts: PAPER.starts, fund: PAPER.fund || (PAPER.benchmarks || []).find(n => n !== 'NIFTY 50'), capital: PAPER.capital || config.risk.capital, benchmarks: merged, filter: memFilter, membersAsOf: MEMB ? MEMB.asOf : null };
    books = M.paperBooks(result.bars, config.momentum || {}, custom, bookOpts);
    // The flips (10 Dec 2026): the same replay on the closes as they stood before today's repair — the last traded prices yesterday's digest went
    // by. A book that holds other names, or has closed a different number of trades, is named in the digest once; the replay at NSE's close is the record.
    if (books && closeFix.fixes.length) { E.applyCloseFixes(histFiles, closeFix.fixes, true); const was = M.paperBooks(E.buildBars(histFiles, snaps, { adjustments }), config.momentum || {}, custom, bookOpts); E.applyCloseFixes(histFiles, closeFix.fixes);
      flips = M.booksFlips(was, books); for (const f of flips) console.log(`official closes: book ${f.k} (from ${f.from}) — at NSE's closes it holds ${f.now.join(', ') || 'the same names'}${f.was.length ? ` where the last traded prices had ${f.was.join(', ')}` : ''}; closed trades ${f.tradesWas} → ${f.tradesNow}`);
      if (!flips.length) console.log(`official closes: the ${books.started} book(s) hold the same names and have closed the same trades on either close`); }
    paper = books ? books.list[0] : null;
    if (!paper) console.log(`paper book starts ${PAPER.from}; no bar on or after that date yet`);
    else if (books.n > 1) { console.log(`paper books: ${books.started} of ${books.n} started (${books.starts[0]} → ${books.starts[books.started - 1]})${books.frozen ? ', start days from config.json' : ''}${books.inexact.length ? `; fund close missing on the first or last day of book ${books.inexact.join(', ')}` : ''}`);
      if (!books.pending && !books.frozen) console.log(`paper books: all ${books.n} have started — freeze the start days: config.json → paper.starts = ${JSON.stringify(books.starts)}`); }
    const T = books && books.t2t; if (T) console.log(`paper books, trade-for-trade (A22): series on record for ${T.known} of book 1's ${T.days} days${T.from ? ` (from ${T.from})` : ''}; held in BE / BZ today: ${T.held.length ? T.held.map(h => `${h.sym} ${h.series} (books ${h.books.join(', ')})`).join('; ') : 'none'}; purchases or sales at a band on those days: ${T.fills.length ? T.fills.map(f => `${f.date} ${f.side} ${f.sym} ${f.band} (books ${f.books.join(', ')})`).join('; ') : 'none'}`);
  }
  const notices = E.noticesDigest(pend, gap, pend.length ? applyPend : undefined, { repaired: repairs, missing: E.indexHoles(result.bars, result.bars.dates.length - 1), gate: mom.gate, closes: { flips, far: closeFix.far.filter(x => x.date === yesterday) }, session: sess });
  // One Telegram message whenever possible: the watch-only lists give way first (E.DIGEST_CAPS); momentum, the paper book, the pullbacks and the reminders never do.
  // Open positions pasted into config.json get one rule line each (E.positionLine); a hand-bought momentum name is read against today's ranking.
  // A reminder is printed once (2 Dec 2026): in the first digest on or after its date. The digest before this one is the last snapshot on file
  // from an earlier day — the job saves a snapshot on every day it runs, and a home backfill writes bars, not snapshots.
  const prevDigest = hist.map(s => s.date).filter(d => d < date).sort().pop() || null;
  const rankOf = Object.fromEntries(mom.ranked.map(r => [r.sym, r.rank])); const positions = E.positionsDigest(config.positions, result.bars, { rank: rankOf, holdRank: (config.momentum && config.momentum.holdRank) || M.DEFAULTS.holdRank });
  const fit = E.digestFit(result, config.risk, { momentum: M.digest(mom, E.fmt), paper: M.paperDigest(paper, E.fmt, books), positions, notices, reminders: E.remindersDue(config.reminders, date, undefined, prevDigest) }); const text = fit.text;
  console.log('\n' + text + '\n'); console.log(`digest: ${text.length} characters, ${fit.fits ? 'one message' + (fit.level ? ` (lists trimmed to level ${fit.level})` : '') : 'over the cap — sent in parts'}`);

  if (DRY) process.exit(0);
  await fs.mkdir(SNAPS, { recursive: true });
  await fs.writeFile(path.join(SNAPS, date + '.json'), JSON.stringify(doc));
  // append today's bar to the history file so indicators keep working without re-reading every snapshot; repaired index bars go into the
  // files they belong to, read fresh from disk (a hole can sit in last year's file), whether or not today's bar is appended
  await fs.mkdir(HISTDIR, { recursive: true });
  const yfs = {}; const yearFile = async y => yfs[y] || (yfs[y] = (await readJSON(path.join(HISTDIR, y + '.json'), null)) || { year: Number(y), dates: [], symbols: {}, index: null });
  for (const r of repairs) { const yf = await yearFile(r.date.slice(0, 4)); if (yf.dates.includes(r.date)) E.appendSnapshotToHistory(yf, r.snap); }
  for (const y of new Set(closeFix.fixes.map(x => x.date.slice(0, 4)))) await yearFile(y);   // the official closes go into the files read fresh from disk, as the index repairs do
  if (closeFix.fixes.length) E.applyCloseFixes(Object.values(yfs), closeFix.fixes);
  if (!result.reg.intraday || config.alertIntraday) E.appendSnapshotToHistory(await yearFile(String(year)), doc);
  for (const yf of Object.values(yfs)) await fs.writeFile(path.join(HISTDIR, yf.year + '.json'), JSON.stringify(yf));
  if (!result.reg.intraday || config.alertIntraday) {
    if (applyPend) await fs.writeFile(path.join(DATA, 'adjustments.json'), JSON.stringify(adjustments, null, 1));   // the provisional corporate-action entries, saved with the bar they belong to
    if (live && Object.keys(todayBm).length) { for (const [name, days] of Object.entries(todayBm)) { const merged = Object.assign(live[name] || {}, days); live[name] = Object.fromEntries(Object.keys(merged).sort().map(d => [d, merged[d]])); } await fs.mkdir(path.dirname(LIVE_BM), { recursive: true }); await fs.writeFile(LIVE_BM, JSON.stringify(live, null, 1)); }
  }
  const idx = await readJSON(path.join(DATA, 'index.json'), { dates: [] });
  const dates = [...new Set([...idx.dates, date])].sort();
  const keep = config.keepDays || 400; const pruned = dates.slice(-keep);
  for (const old of dates.filter(d => !pruned.includes(d))) await fs.rm(path.join(SNAPS, old + '.json'), { force: true });
  const historyYears = (await fs.readdir(HISTDIR).catch(() => [])).filter(f => /^\d{4}\.json$/.test(f)).map(f => Number(f.slice(0, 4))).sort();
  await fs.writeFile(path.join(DATA, 'index.json'), JSON.stringify({ dates: pruned, latest: date, latestTime: time, latestSession: doc.session || null, index: config.index, historyYears, generatedAt: new Date().toISOString() }, null, 1));
  const strip = s => ({ sym: s.sym, sector: s.sector, kind: s.kind, setup: s.setup, tag: s.tag || null, momRank: s.momRank ?? null, score: s.score, entry: s.entry ?? null, stop: s.stop ?? null, target: s.target ?? null, qty: s.size ? s.size.qty : null, trigger: s.trigger || null, ltp: s.row.ltp, pct: s.row.pct, d30: s.row.d30, reasons: s.reasons });
  const momOut = { date: mom.date, gate: mom.gate, params: mom.params, picks: mom.picks.map(r => ({ rank: r.rank, sym: r.sym, sector: r.sector, ltp: r.ltp, ret: r.ret, ret1: r.ret1, ret6: r.ret6, ret12: r.ret12, offHigh: r.offHigh })) };
  await fs.writeFile(path.join(DATA, 'latest.json'), JSON.stringify({ date, time, regime: { ...result.reg }, leaders: [...result.board.leaders], laggards: [...result.board.laggards], signals: result.signals.map(strip), momentum: momOut, paper, paperBooks: books ? (({ list, ...rest }) => rest)(books) : null, session: doc.session || null, digest: text }, null, 1));
  console.log(`wrote data/snapshots/${date}.json, data/index.json, data/latest.json`);
  const intraday = result.reg.intraday;
  // Tells the workflow that this run saved the day's closing snapshot (2 Dec 2026): only that run goes on to the results-dates top-up and
  // the Results drift list, so the slots after it still do not call NSE at all (A19).
  if (process.env.GITHUB_OUTPUT && (!intraday || config.alertIntraday)) await fs.appendFile(process.env.GITHUB_OUTPUT, `saved=${date}\n`).catch(() => {});
  // A digest Telegram would not take does not fail the run (15 Dec 2026): the snapshot is written and the workflow commits it first; its
  // next step sends the digest again from data/latest.json (--resend) and that step, not this one, fails the run if it still cannot.
  if (!intraday || config.alertIntraday || FORCE) { const sent = await telegram(text);
    if (!sent) { console.log('::warning::The digest was not sent: Telegram did not take it after four tries. The snapshot is saved; the workflow sends the digest again after committing it.');
      if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, 'digest=unsent\n').catch(() => {}); } }
} catch (e) {
  console.error('FETCH FAILED:', e.message); if (LAST_NSE && !String(e.message).includes(LAST_NSE)) console.error('last answer from NSE:', LAST_NSE);
  // A weekend probe that NSE refused (18 Dec 2026) is not a failed evening: no session was listed, nothing is known to be missing, the other
  // weekend slots ask again, and a session that slips through all of them is the HISTORY GAP line of the next digest. A warning in the log, no alert.
  if (PROBE) { console.log(`::warning::Weekend probe: NSE did not answer (${e.message}). No session is listed for this weekend, so nothing is known to be missing; the other weekend slots ask again.`); process.exit(0); }
  // The alert says what failed, what is already on file and what happens next (21 Nov 2026) — the old one said "run it from your own
  // machine" on two nights when the digest had already gone out and nothing was missing.
  const idxF = await readJSON(path.join(DATA, 'index.json'), null); const env = process.env;
  await telegram(E.failureNotice({ what: e.message, nowMs: Date.now(), latest: idxF && idxF.latest ? { date: idxF.latest, time: idxF.latestTime } : null, scheduled: env.GITHUB_EVENT_NAME === 'schedule',
    runUrl: env.GITHUB_RUN_ID && env.GITHUB_REPOSITORY ? `${env.GITHUB_SERVER_URL || 'https://github.com'}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}` : null }));
  process.exit(1);
}
