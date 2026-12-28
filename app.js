/* Nifty Swing Desk — site UI. Market data comes from data/ (written by the daily job);
 * settings, sector overrides, journal and manual snapshots live in this browser's localStorage
 * (Backup / Restore moves them between devices). */
(() => {
'use strict';
const E = window.SwingEngine;
const { fmt, pct, esc, tick, rowObj } = E;
const fmt0 = n => fmt(n, 0);
const $ = id => document.getElementById(id);
const todayISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
let toastT; const toast = m => { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2600); };

const S = {
  repoSnaps: [], manualSnaps: [], snaps: [], histFiles: [], bars: null, coverage: 0,
  settings: { ...E.DEFAULTS }, custom: {}, repoSectors: {}, journal: [],
  meta: null, pending: null,
  tab: 'act', sector: null, open: null, closing: null,
  uniSort: { key: 'pct', dir: -1 }, search: '', view: 'industries', allSectors: false,
};
const sectorMap = () => Object.assign({}, S.repoSectors, S.custom); // repo industry map, overridden by this browser's assignments
const sectorOf = sym => E.sectorOf(sym, sectorMap());

/* ---------- persistence (localStorage) ---------- */
const LS = 'nifty-swing-desk-v1';
function load() { try { const d = JSON.parse(localStorage.getItem(LS) || 'null'); if (d) { S.settings = { ...E.DEFAULTS, ...(d.settings || {}) }; S.custom = d.custom || {}; S.journal = d.journal || []; S.manualSnaps = d.manualSnaps || []; if (d.view === 'all' || d.view === 'industries') S.view = d.view; } } catch (e) {} }
function save() { try { localStorage.setItem(LS, JSON.stringify({ settings: S.settings, custom: S.custom, journal: S.journal, manualSnaps: S.manualSnaps, view: S.view })); } catch (e) { toast('Could not save in this browser (private mode?)'); } }
function mergeSnaps() {
  const by = {}; for (const s of S.manualSnaps) by[s.date] = s;
  for (const s of S.repoSnaps) { const m = by[s.date]; if (!m || (s.time || '') >= (m.time || '')) by[s.date] = s; } // job data wins unless the manual one is later in the day
  S.snaps = Object.values(by).sort((a, b) => a.date.localeCompare(b.date));
}
async function loadRepoData() {
  try {
    const idx = await (await fetch('data/index.json', { cache: 'no-cache' })).json(); S.meta = idx;
    const dates = (idx.dates || []).slice(-120);
    const docs = await Promise.all(dates.map(d => fetch(`data/snapshots/${d}.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null)));
    S.repoSnaps = docs.filter(d => d && d.rows);
    const years = (idx.historyYears && idx.historyYears.length ? idx.historyYears : [new Date().getFullYear() - 1, new Date().getFullYear()]).slice(-2);
    const hf = await Promise.all(years.map(y => fetch(`data/history/${y}.json`, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null)));
    S.histFiles = hf.filter(Boolean);
    try { const sj = await fetch('data/sectors.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null); S.repoSectors = (sj && sj.map) || {}; } catch (e) {}
    try { S.adjustments = await fetch('data/adjustments.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null); } catch (e) { S.adjustments = null; }   // corporate actions, optional
    // paper book (13 Nov 2026): config.paper says when it started; data/benchmarks/live.json holds the index funds' closes the job saves each day
    try { const cfg = await fetch('config.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null); S.paperCfg = cfg && cfg.paper ? cfg.paper : null; } catch (e) { S.paperCfg = null; }
    try { S.liveBm = await fetch('data/benchmarks/live.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}); } catch (e) { S.liveBm = {}; }
    try { S.members = await fetch('data/membership/members.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null); } catch (e) { S.members = null; }   // point-in-time NIFTY 500 membership: the paper book ranks on it, as the daily job does (19 Nov 2026, audit A6)
    const latest = S.repoSnaps[S.repoSnaps.length - 1];
    pillSet('pillData', 'accent', latest ? `Auto data · ${idx.index || ''} · updated ${idx.generatedAt ? new Date(idx.generatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : latest.date}` : 'No job data yet');
  } catch (e) { pillSet('pillData', 'warn', 'Job data not found — upload manually'); }
  mergeSnaps(); render();
}

/* ---------- render ---------- */
/** Point-in-time NIFTY 500 membership as a filter (sym, date) → boolean, or null without the list. Same rule as scripts/membership.mjs memberOn: [from, to) intervals per symbol. */
function memberFilter() { const memb = S.members && S.members.symbols ? S.members : null;
  return memb ? (s, d) => { const iv = memb.symbols[s]; if (!iv) return false; for (const [a, b] of iv) if ((a == null || d >= a) && (b == null || d < b)) return true; return false; } : null; }
function pillSet(id, cls, text) { const el = $(id); el.className = 'pill ' + (cls || ''); el.innerHTML = '<span class="dot"></span>' + text; }
function render() {
  const res = E.analyzeLatest(S.histFiles, S.snaps, S.settings, sectorMap(), S.adjustments);
  const { signals, reg, board, universe, snap } = res; S.bars = res.bars; S.coverage = res.coverage;
  const M = window.MomentumEngine; const mom = M && res.bars && res.bars.dates.length ? M.withHealth(res.bars, res.bars.dates.length - 1, M.selectAt(res.bars, res.bars.dates.length - 1, {}, sectorMap(), memberFilter()), sectorMap(), memberFilter()) : null; S.momSel = mom;   // ranked on the membership list, as the paper books and the daily job's list are (A22, 25 Nov 2026)
  if (mom) E.tagMomentum(signals, mom.ranked, mom.params.holdRank);   // momentum pullbacks (the slice that passed its backtest) first, with a badge
  renderStrip(snap, reg); renderRegime(reg, snap); renderSizing(reg); renderRules(reg, snap);
  renderSectors(board, signals); renderQueue(signals, reg); renderMomentum(res.bars, mom); renderUniverse(universe); renderPaper(res.bars); S.momRank = mom ? Object.fromEntries(mom.ranked.map(r => [r.sym, r.rank])) : null; S.holdRank = mom ? mom.params.holdRank : null; renderPositions(); renderJournal(); renderSnaplist();
  $('secList').innerHTML = [...new Set([...Object.keys(E.SECTOR_LISTS), ...Object.values(S.repoSectors)])].sort().map(s => `<option value="${esc(s)}">`).join('');
}
function renderStrip(snap, reg) {
  if (!snap) { pillSet('pillRegime', '', 'No data yet'); pillSet('pillIndex', '', 'Index —'); pillSet('pillBreadth', '', 'Breadth —'); pillSet('pillAsOf', '', 'Waiting for a snapshot'); return; }
  pillSet('pillRegime', { Strong: 'up', Weak: 'down', Mixed: 'warn' }[reg.state], `${reg.state} tape`);
  pillSet('pillIndex', reg.idx == null ? '' : (reg.idx >= 0 ? 'up' : 'down'), snap.index ? `${esc(snap.index.name)} ${fmt(snap.index.ltp)} <span class="num">${pct(snap.index.pct)}</span>` : 'Index not in data');
  pillSet('pillBreadth', reg.breadth >= 0.6 ? 'up' : reg.breadth <= 0.4 ? 'down' : 'warn', `Breadth ${reg.up}▲ ${reg.down}▼`);
  pillSet('pillAsOf', reg.intraday ? 'warn' : 'accent', `As of ${snap.date}${snap.time ? ' ' + snap.time : ''}${reg.intraday ? ' · intraday' : ''}${snap.session && snap.session.kind && snap.session.kind !== 'regular' ? ' · ' + esc(snap.session.name || 'special session') : ''}`);   // the session's record, when the job saved one (18 Dec 2026: a Muhurat hour, a weekend session)
}
function renderRegime(reg, snap) {
  const st = $('regimeStats'), n = $('regimeNote');
  if (!reg) { st.innerHTML = ''; n.className = 'note'; n.textContent = 'Regime is computed from breadth (advances vs declines) and the index move in the latest snapshot. The daily job fills this in after each close.'; return; }
  st.innerHTML = `<div class="stat"><span class="v">${(reg.breadth * 100).toFixed(0)}%</span><span class="l">advancing</span></div>
    <div class="stat"><span class="v ${reg.idx > 0 ? 'chg up' : reg.idx < 0 ? 'chg down' : ''}">${pct(reg.idx)}</span><span class="l">index</span></div>
    <div class="stat"><span class="v">${snap.count}</span><span class="l">stocks</span></div>
    <div class="stat"><span class="v">${S.coverage}<span class="muted" style="font-size:13px">/250</span></span><span class="l">bars of history</span></div>`;
  const msgs = { Strong: 'Broad participation. Full position size; momentum and breakout setups have the wind behind them.',
    Mixed: 'Narrow tape — gains concentrated in a few sectors. Trade only the leading sectors, keep size normal, expect failed breakouts.',
    Weak: 'More decliners than advancers. Size is halved automatically, new longs limited to the strongest sector, and no mean-reversion buys.' };
  n.className = 'note' + (reg.state === 'Weak' ? ' down' : reg.state === 'Mixed' ? ' warn' : '');
  n.innerHTML = msgs[reg.state] + (reg.intraday ? ' <br><b>Intraday snapshot:</b> every signal is provisional until the post-close snapshot lands.' : '') + (S.coverage < 50 ? ` <br>Moving averages, ATR, RSI and 52-week levels need up to 250 bars of history (you have ~${S.coverage}). Run <code>scripts/backfill.mjs</code> once to load it.` : '');
}
function renderSizing(reg) {
  const st = S.settings; ['capital', 'riskPct', 'minRR', 'maxPos'].forEach(k => { const el = $(k); if (document.activeElement !== el) el.value = st[k]; });
  const mult = reg ? reg.sizeMult : 1; const riskAmt = st.capital * st.riskPct / 100 * mult;
  $('sizingNote').innerHTML = `Risking <b class="num">₹${fmt0(riskAmt)}</b> per trade${mult < 1 ? ' (halved — weak breadth)' : ''}. Quantity = risk ÷ (entry − stop), capped at ${st.maxPos}% of capital per name. Only setups with at least <b>${st.minRR}:1</b> reward-to-risk are shown as actionable. <span class="muted">Telegram digests use the figures in config.json.</span>`;
}
function renderRules(reg, snap) {
  const now = new Date(); const istMin = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440; const hhmm = `${String(Math.floor(istMin / 60)).padStart(2, '0')}:${String(istMin % 60).padStart(2, '0')}`;
  const mktOpen = istMin >= 555 && istMin <= 930; const afterCutoff = istMin >= 870;
  const items = [
    { ok: !mktOpen || afterCutoff, bad: mktOpen && !afterCutoff, t: mktOpen ? (afterCutoff ? `It's ${hhmm} IST — entries allowed (after 2:30 pm)` : `It's ${hhmm} IST — no entries before 2:30 pm; the close decides`) : `Market closed (${hhmm} IST) — plan, don't trade` },
    { ok: !!snap && !(reg && reg.intraday), bad: !!(reg && reg.intraday), t: snap ? (reg.intraday ? 'Latest snapshot is intraday — wait for the post-close run' : 'Latest snapshot reflects the close') : 'No snapshot loaded' },
    { ok: reg ? reg.state !== 'Weak' : false, bad: !!(reg && reg.state === 'Weak'), t: reg ? (reg.state === 'Weak' ? 'Weak breadth — half size, leaders only' : 'Breadth permits normal size') : 'Regime unknown' },
    { ok: true, t: "Never chase the day's biggest gainer; buy pullbacks or confirmed breakouts" },
    { ok: true, t: 'An order that does not fill tomorrow is cancelled, not chased. Setups that vanish from the list the next day were never trades' },
    { ok: true, t: 'Stop goes in with the order. Move it to breakeven at +1R, never lower it' },
    { ok: true, t: 'Max 4 open positions, no two in the same sector' },
  ];
  $('rules').innerHTML = items.map(i => `<li class="${i.bad ? 'bad' : i.ok ? 'ok' : ''}"><span class="tick">${i.bad ? '✕' : i.ok ? '✓' : ''}</span><span>${i.t}</span></li>`).join('');
}
function sigDots(c) {
  const parts = [];
  if (c.act) parts.push(`<span class="sig" title="${c.act} order${c.act > 1 ? 's' : ''} for tomorrow"><i class="sdot act"></i>${c.act}</span>`);
  if (c.alert) parts.push(`<span class="sig" title="${c.alert} alert${c.alert > 1 ? 's' : ''} to set"><i class="sdot alert"></i>${c.alert}</span>`);
  if (c.watch) parts.push(`<span class="sig" title="${c.watch} on watch"><i class="sdot watch"></i>${c.watch}</span>`);
  return parts.length ? `<span class="sigs">${parts.join('')}</span>` : '';
}
function renderSectors(board, signals) {
  const el = $('sectors');
  if (!board) { el.innerHTML = '<div class="empty">Sectors rank by a blend of today\'s average move, 30-day momentum and breadth within the sector. The top three with a positive score are <b>leaders</b>; momentum signals only fire inside them.</div>'; return; }
  const counts = {}; const total = { act: 0, alert: 0, watch: 0 };
  for (const g of signals || []) { if (g.kind === 'avoid') continue; const c = counts[g.sector] || (counts[g.sector] = { act: 0, alert: 0, watch: 0 }); c[g.kind]++; total[g.kind]++; }
  const full = board.list; const cap = 12; const collapsed = S.view === 'industries' && !S.allSectors && full.length > cap;
  const list = collapsed ? full.slice(0, cap).concat(S.sector && !full.slice(0, cap).some(x => x.sec === S.sector) ? full.filter(x => x.sec === S.sector) : []) : full;
  const max = Math.max(0.5, ...full.map(s => Math.abs(s.avgPct || 0)));
  const more = $('secMore'); more.hidden = !(S.view === 'industries' && full.length > cap); if (!more.hidden) { $('secMoreBtn').textContent = collapsed ? `Show all ${full.length} sectors` : `Show top ${cap} only`; $('secMoreBtn').onclick = () => { S.allSectors = !S.allSectors; render(); }; }
  const allRow = `<div class="sec-row all ${S.sector == null ? 'active' : ''}" data-sec="" role="button" tabindex="0">
      <span class="name">All sectors<span class="n">${list.reduce((a, s) => a + s.n, 0)}</span>${sigDots(total)}</span>
      <span class="muted small" style="grid-column:span 4">${S.sector ? 'click to clear the ' + esc(S.sector) + ' filter' : 'no filter — the queue shows every sector'}</span></div>`;
  el.innerHTML = allRow + list.map(s => { const w = Math.min(50, Math.abs(s.avgPct || 0) / max * 50); const lead = board.leaders.has(s.sec), lag = board.laggards.has(s.sec);
    return `<div class="sec-row ${S.sector === s.sec ? 'active' : ''}" data-sec="${esc(s.sec)}" role="button" tabindex="0">
      <span class="name">${esc(s.sec)}<span class="n">${s.n}</span>${lead ? ' <span class="tag act" style="font-size:10px">LEAD</span>' : lag ? ' <span class="tag avoid" style="font-size:10px">LAG</span>' : ''}${sigDots(counts[s.sec] || {})}</span>
      <span class="bar-track"><span class="zero"></span><span class="bar ${s.avgPct >= 0 ? 'pos' : 'neg'}" style="width:${w}%"></span></span>
      <span class="num chg ${s.avgPct > 0 ? 'up' : s.avgPct < 0 ? 'down' : ''}">${pct(s.avgPct)}</span>
      <span class="num chg ${s.avg30 > 0 ? 'up' : s.avg30 < 0 ? 'down' : ''}">${pct(s.avg30, 1)}</span>
      <span class="num muted">${(s.breadth * 100).toFixed(0)}%↑</span></div>`; }).join('');
  el.querySelectorAll('.sec-row').forEach(r => { const f = () => { const sec = r.dataset.sec || null; S.sector = (sec === null || S.sector === sec) ? null : sec; S.open = null; render(); }; r.onclick = f; r.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }; });
  $('secSub').innerHTML = (S.sector ? `filtered to <b>${esc(S.sector)}</b> — click it again or "All sectors" to clear` : (S.view === 'industries' ? 'click a sector to filter the queue and list its stocks' : 'click a sector to filter the queue')) + ' · <i class="sdot act"></i>order <i class="sdot alert"></i>alert <i class="sdot watch"></i>watch';
}
// Swing mode is a verdict of the backtest, not a user setting, so it is read from the engine's defaults, never from localStorage.
const WATCH_ONLY = E.DEFAULTS.swingMode === 'watch';
const TABS = [['act', WATCH_ONLY ? 'Setups (watch only)' : 'Orders for tomorrow'], ['alert', 'Set alerts'], ['watch', 'Watch'], ['avoid', 'Avoid']];
const stripTags = s => s.replace(/<[^>]+>/g, '');
// Out-link to the live NSE quote page for a symbol (opens in a new tab; the click must not toggle the row's detail)
const symLink = sym => `<a class="symlink" href="https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(sym)}" target="_blank" rel="noopener" title="Live quote on nseindia.com" onclick="event.stopPropagation()">&#8599;</a>`;
function renderQueue(signals, reg) {
  const counts = {}, inSec = {}; signals.forEach(s => { counts[s.kind] = (counts[s.kind] || 0) + 1; if (S.sector && s.sector === S.sector) inSec[s.kind] = (inSec[s.kind] || 0) + 1; });
  $('tabs').innerHTML = TABS.map(([k, l]) => `<button class="tab" role="tab" data-k="${k}" aria-selected="${S.tab === k}">${l}<span class="count" title="${S.sector ? `${inSec[k] || 0} in ${esc(S.sector)}, ${counts[k] || 0} overall` : 'across all sectors'}">${S.sector ? `${inSec[k] || 0}<span class="muted">/${counts[k] || 0}</span>` : (counts[k] || 0)}</span></button>`).join('');
  $('tabs').querySelectorAll('.tab').forEach(b => (b.onclick = () => { S.tab = b.dataset.k; S.open = null; render(); }));
  let rows = signals.filter(s => s.kind === S.tab); if (S.sector) rows = rows.filter(s => s.sector === S.sector);
  const tbl = $('queueTbl'), empty = $('queueEmpty');
  $('queueSub').textContent = S.snaps.length ? `${signals.length} flagged of ${Object.keys(S.snaps[S.snaps.length - 1].rows).length}` : '';
  const withLevels = S.tab !== 'avoid' && S.tab !== 'watch';
  tbl.querySelector('thead').innerHTML = `<tr><th>Symbol</th><th>Setup</th><th class="r">Score</th><th class="r">LTP</th><th class="r">Today</th><th class="r">30D</th>${withLevels ? (WATCH_ONLY ? '<th class="r" title="The level the rule would have bought above">Trigger</th><th class="r" title="Below this the setup is void">Invalid below</th><th class="r">2R level</th><th class="r" title="What fixed-fraction sizing would give — for paper trades">Qty (paper)</th>' : '<th class="r" title="Buy-stop price for the next session">Buy-stop</th><th class="r">Stop-loss</th><th class="r">Target</th><th class="r">Qty</th>') : '<th>Trigger / reason</th>'}<th></th></tr>`;
  $('queueNote').hidden = S.tab !== 'act';
  if (WATCH_ONLY) $('queueNote').innerHTML = '<b>Watch only — these are not orders.</b> Over ten years (Feb 2017 &rarr; Nov 2026, corporate-action-adjusted, on the names that were in the NIFTY 500 each day) the swing rules have <b>no edge after costs</b>: &minus;0.03R per trade over 891 trades, profit factor 0.93 (<code>reports/backtest-2026-11-23-adjusted-members.md</code>, with every member&rsquo;s bars loaded that day; &minus;0.05R over 872 on 21 Nov with the weekend sessions, &minus;0.03R over 865 before them, &minus;0.01R over 885 on today&rsquo;s names before the membership correction); no exit, score or regime change tested reached the +0.1R over 300 trades the roadmap requires. <b>One slice did (12 Nov 2026): pullback buys on names in the momentum engine\'s top 30</b> &mdash; +0.16R over 638 trades, profit factor 1.39, seven of ten years positive (<code>reports/swing-universe-2026-11-12-adjusted.md</code>). Those rows carry a <span class="tag mom">momentum #rank</span> badge and sit first. On the names that were actually in the NIFTY 500 each day (survivorship correction complete, 12 Nov 2026) the slice is <b>+0.06R over 616 trades</b>, profit factor 1.13, under the bar (<code>reports/swing-membership-2026-11-23-adjusted-members.md</code>, with every member&rsquo;s bars loaded; +0.08R over 587 on 21 Nov; +0.09R over 594 before the weekend sessions were loaded): <b>it did not survive.</b> Watch-only stands; log any paper trades with setup <b>Momentum pullback</b> so the live record stays separate. Breakouts inside the list did not pass (+0.08R).';
  if (!rows.length) { tbl.querySelector('tbody').innerHTML = ''; empty.hidden = false;
    const m = { act: WATCH_ONLY ? 'No swing setups today.' : 'No orders to place for tomorrow. That is the normal state — most days the right trade is no trade.', alert: 'No stocks within 2% of a 52-week high today.', watch: 'No momentum names in leading sectors today.', avoid: 'Nothing near its 52-week low.' };
    empty.innerHTML = S.snaps.length ? (S.sector ? `No ${TABS.find(t => t[0] === S.tab)[1].toLowerCase()} signals in <b>${esc(S.sector)}</b>${counts[S.tab] ? ` — ${counts[S.tab]} across all sectors.` : '.'} <button class="btn small" id="clearSec" style="margin-left:8px">Show all sectors</button>` : m[S.tab]) : 'The queue fills in once the daily job has written a snapshot (or you upload one below).';
    const cb = $('clearSec'); if (cb) cb.onclick = () => { S.sector = null; render(); }; return; }
  empty.hidden = true;
  tbl.querySelector('tbody').innerHTML = rows.map(s => { const r = s.row; const open = S.open === s.sym;
    const lv = withLevels ? `<td class="r num">${fmt(s.entry)}</td><td class="r num">${fmt(s.stop)}</td><td class="r num">${fmt(s.target)}</td><td class="r num">${s.size ? fmt0(s.size.qty) : '—'}</td>` : `<td style="white-space:normal;max-width:420px">${s.trigger ? '<span class="muted">Trigger:</span> ' + esc(s.trigger) : stripTags(s.why).slice(0, 120) + '…'}</td>`;
    return `<tr class="row" data-sym="${esc(s.sym)}"><td><span class="sym">${esc(s.sym)}${symLink(s.sym)}<span class="sec">${esc(s.sector)}</span></span></td><td><span class="tag ${s.kind}">${esc(s.setup)}</span>${s.tag ? `<span class="tag mom" title="Pullback on a name in the momentum engine's top 30 — passed on today's names (+0.16R over 638 trades), failed on the full membership (+0.06R over 616). Paper trades only; log as Momentum pullback.">momentum #${s.momRank}</span>` : s.momRank ? `<span class="tag momq" title="In the momentum top 30, but not a pullback — breakouts inside the list did not pass (+0.08R)">#${s.momRank}</span>` : ''}</td>
      <td class="r"><span class="score ${s.score >= 70 ? 'hi' : s.score >= 55 ? 'mid' : 'lo'}" title="${esc(s.confidence)} confidence">${s.score}</span></td><td class="r num">${fmt(r.ltp)}</td><td class="r num chg ${r.pct > 0 ? 'up' : r.pct < 0 ? 'down' : ''}">${pct(r.pct)}</td><td class="r num chg ${r.d30 > 0 ? 'up' : r.d30 < 0 ? 'down' : ''}">${pct(r.d30, 1)}</td>${lv}
      <td class="r"><button class="btn small" data-open="${esc(s.sym)}">${open ? 'Hide' : 'Detail'}</button></td></tr>${open ? detailRow(s) : ''}`; }).join('');
  tbl.querySelectorAll('[data-open]').forEach(b => (b.onclick = e => { e.stopPropagation(); S.open = S.open === b.dataset.open ? null : b.dataset.open; render(); }));
  tbl.querySelectorAll('tr.row').forEach(tr => (tr.onclick = () => { S.open = S.open === tr.dataset.sym ? null : tr.dataset.sym; render(); }));
  tbl.querySelectorAll('[data-log]').forEach(b => (b.onclick = e => { e.stopPropagation(); prefillJournal(rows.find(x => x.sym === b.dataset.log)); }));
}
function detailRow(s) { const r = s.row; const sz = s.size;
  const cells = [['52W range', `${fmt(r.l52)} – ${fmt(r.h52)}`], ['Pos. in range', r.pos52 != null ? (r.pos52 * 100).toFixed(0) + '%' : '—'], ['Day range', `${fmt(r.low)} – ${fmt(r.high)}`], ['Close in range', r.closePos != null ? (r.closePos * 100).toFixed(0) + '%' : '—'], ['Turnover', r.val != null ? '₹' + fmt(r.val, 0) + ' cr' : '—'], ['Rel. volume', r.relVol != null ? r.relVol.toFixed(2) + '×' : `needs ${Math.max(0, 3 - r.histDays)} more days`]];
  cells.push(['20 / 50-day avg', r.sma20 != null ? `${fmt(r.sma20, 0)} / ${r.sma50 != null ? fmt(r.sma50, 0) : '—'}` : 'needs history'], ['ATR (14)', r.atr != null ? fmt(r.atr) : '—'], ['RSI (14)', r.rsi != null ? r.rsi.toFixed(0) : '—'], ['Rel. strength', r.rsPct != null ? `top ${Math.max(1, Math.round(100 - r.rsPct))}%` : '—'], ['Candle', (r.candle.bull.concat(r.candle.bear).filter((x, i, a) => a.indexOf(x) === i).join(', ') || 'plain')]);
  if (s.entry) { cells.push(['Risk / share', fmt(s.entry - s.stop)], ['Stop distance', ((s.entry - s.stop) / s.entry * 100).toFixed(1) + '%'], ['Reward:risk', s.rr + ':1']); if (sz) cells.push(['Position', `${fmt0(sz.qty)} sh ≈ ₹${fmt0(sz.value)}${sz.capped ? ' (capped)' : ''}`], ['₹ at risk', '₹' + fmt0(sz.riskActual)]); }
  return `<tr class="detail"><td colspan="11"><div class="detail-grid">${cells.map(([l, v]) => `<div><div class="l">${l}</div><div class="v">${v}</div></div>`).join('')}</div>
    <div class="why">${s.why}</div><div class="why" style="margin-top:8px"><b>Score ${s.score} (${esc(s.confidence)})</b>: base 50${s.reasons.length ? ', ' + s.reasons.map(esc).join(', ') : ''}.</div>${s.entry ? `<div style="margin-top:10px"><button class="btn small primary" data-log="${esc(s.sym)}">Log this trade</button></div>` : ''}</td></tr>`;
}
/* Momentum health (28 Dec 2026, owner): the label in a bubble of its colour — Intact / Slowing / Breaking — and the tag Stretched.
 * From M.healthOf: fixed measures on closes (MOMENTUM-HEALTH.md). A description, not a rule and — by the ten-year test of the same day
 * (reports/momentum-health-2026-12-28-adjusted-members.md) — not a forecast of falls; the hover text says which measures are met. */
const HEALTH_PILL = { intact: ['up', 'Intact'], slowing: ['warn', 'Slowing'], breaking: ['down', 'Breaking'] };
function healthPill(h) {
  if (!h) return '<span class="muted">—</span>'; const up1 = t => t.charAt(0).toUpperCase() + t.slice(1); const [cls, label] = HEALTH_PILL[h.state];
  const tip = h.why.length ? up1(h.why.join('; ')) + '.' : 'None of the slowing or breaking measures is met.';
  return `<span class="pill ${cls} health" title="${esc(tip)}">${label}</span>` + (h.stretched ? ` <span class="pill health stretched" title="${esc(h.above50 + '% above its 50-session average. Over ten years names with this tag went on to do better than the rest on average, with more sharp falls on the way: it marks a fast, volatile run, not a top.')}">Stretched</span>` : '');
}
/** The health of a share that is held (paper book, a Momentum trade in the journal): today's rank from the list, null when it is not ranked. */
function healthOfHeld(sym) { const M = window.MomentumEngine, sel = S.momSel, bars = S.bars; if (!M || !sel || !bars || !bars.sym[sym]) return null; const r = sel.ranked.find(x => x.sym === sym); if (r && r.health) return r.health;
  const b = sel.rankBefore ? sel.rankBefore[sym] : null; return M.healthOf(bars, bars.dates.length - 1, sym, { rank: null, rankBefore: b == null ? null : b }, sel.params); }
function renderMomentum(bars, sel) {
  const M = window.MomentumEngine; const tbl = $('momTbl'), empty = $('momEmpty'), note = $('momNote');
  if ($('momMore')) $('momMore').hidden = true;
  if (!M || !bars || !bars.dates.length || !sel) { $('momSub').textContent = ''; note.hidden = true; empty.hidden = false; empty.textContent = 'Needs history.'; tbl.querySelector('tbody').innerHTML = ''; return; }
  const P = sel.params; const g = sel.gate;
  $('momSub').textContent = `${P.lookback}-bar momentum, skip ${P.skip}, top ${P.topN}, rebalance every ${P.rebalance} bars, ${P.trail}% trailing stop · ${sel.ranked.length} eligible of ${sel.universe.length}`;
  const gateTxt = g.open == null ? 'Regime gate: <b>unknown</b> (not enough index history)' : g.source === 'index' ? `Regime gate <b>${g.open ? 'OPEN' : 'CLOSED'}</b>: Nifty ${fmt(g.index)} ${g.open ? 'above' : 'below'} its ${g.n}-day average ${fmt(g.sma)}${g.asOf !== sel.date ? ` (index as of ${g.asOf})` : ''}` : `Regime gate <b>${g.open ? 'OPEN' : 'CLOSED'}</b> by breadth: ${Math.round(g.breadth * 100)}% of stocks above their 200-day average (index bars missing)`;
  note.hidden = false; note.innerHTML = `${gateTxt}. ${g.open === false ? '<b>No new buys.</b> Existing holdings exit on their trailing stops or when they drop below rank ' + P.holdRank + '.' : 'This is the list to hold, equal-weighted, until the next rebalance' + (P.refill === 'close' ? '; a free slot is filled from the top of it at today\'s close' : '') + '; between rebalances the only exit is a ' + P.trail + '% fall from the highest close since entry' + (P.volScale ? '; new buys are half size while the Nifty\'s 20-day volatility is above its one-year median' : '') + '.'} A second, independent engine: ranked strength over months, not a trigger for tomorrow. Judge it on <code>reports/momentum-*.md</code> and the paper book below, not on today's list. Since 13 Nov 2026 the momentum index fund is the holding and this engine is paper-traded beside it.`;
  tbl.querySelector('thead').innerHTML = '<tr><th class="r">Rank</th><th>Symbol</th><th>Health</th><th class="r">LTP</th><th class="r">Momentum</th><th class="r">1M</th><th class="r">6M</th><th class="r">12M</th><th class="r">Off high</th><th class="r">Turnover</th><th class="r">Trail stop</th></tr>';
  if (!sel.picks.length) { tbl.querySelector('tbody').innerHTML = ''; empty.hidden = false; empty.textContent = `Not enough history for a ${P.lookback + P.skip}-bar lookback yet.`; return; }
  empty.hidden = true;
  const pc = (x, d = 0) => x == null ? '—' : `<span class="num chg ${x > 0 ? 'up' : x < 0 ? 'down' : ''}">${(x * 100 > 0 ? '+' : '') + (x * 100).toFixed(d)}%</span>`;
  // The whole ranked list behind a button (15 Dec 2026, owner): the table opens on the list to hold — the top 15 after the sector cap —
  // and the button shows every name the engine ranks today, so a "momentum #24" tag elsewhere on the page can be found here. A name
  // outside the list is greyed and says why it is not on it; the line under rank 30 (holdRank) is where a holding is sold at a rebalance.
  const picked = new Set(sel.picks.map(r => r.sym)); const all = !!S.momAll && sel.ranked.length > sel.picks.length; const list = all ? sel.ranked : sel.picks;
  const lastHold = all ? sel.ranked.filter(r => r.rank <= P.holdRank).length : 0;
  const why = r => picked.has(r.sym) ? '' : r.skipped ? ` <span class="tag momq" title="Ranked high enough for the list, but ${P.maxPerSector} names of its sector are already on it — the sector cap">sector cap</span>`
    : r.rank <= P.holdRank ? ` <span class="tag momq" title="Not one of the ${P.topN} to buy, but inside rank ${P.holdRank}: a name already held is kept at the monthly rebalance">kept if held</span>` : '';
  const more = $('momMore'), moreBtn = $('momMoreBtn'); if (more && moreBtn) { more.hidden = sel.ranked.length <= sel.picks.length; moreBtn.textContent = all ? `Show the top ${sel.picks.length} only` : `Show all ${sel.ranked.length} ranked`; moreBtn.setAttribute('aria-expanded', String(all));
    moreBtn.onclick = () => { S.momAll = !all; renderMomentum(bars, sel); if (all) $('momCard').scrollIntoView({ block: 'nearest' }); };
    $('momMoreNote').textContent = all ? `Every name the engine ranks today, strongest first. The list to hold is the ${sel.picks.length} not greyed out; below rank ${P.holdRank} a holding is sold at the next rebalance.` : `The table shows the list to hold; ${sel.ranked.length - sel.picks.length} more are ranked below it or left out by the sector cap.`; }
  tbl.querySelector('tbody').innerHTML = list.map((r, k) => `<tr class="${all && !picked.has(r.sym) ? 'mom-rest' : ''}${all && k + 1 === lastHold && k + 1 < list.length ? ' mom-cut' : ''}"><td class="r num">${r.rank}</td><td><span class="sym">${esc(r.sym)}${symLink(r.sym)}${all ? why(r) : ''}<span class="sec">${esc(r.sector)}</span></span></td><td class="health-cell">${healthPill(r.health)}</td><td class="r num">${fmt(r.ltp)}</td><td class="r num">${P.volAdjust ? r.score.toFixed(2) : pc(r.ret)}</td><td class="r">${pc(r.ret1)}</td><td class="r">${pc(r.ret6)}</td><td class="r">${pc(r.ret12)}</td><td class="r num">${r.offHigh.toFixed(1)}%</td><td class="r num">₹${fmt(r.avgTurn, 0)} cr</td><td class="r num">${fmt(r.ltp * (1 - P.trail / 100))}</td></tr>`).join('');
  // Names that were on the list to hold in the last five sessions and are not today — with why. A name more than maxOffHigh% below its
  // high is not ranked at all, so it used to vanish from this card on the day a holder most needs to see it (owner, 28 Dec 2026: CUPID).
  const leftEl = $('momLeft'); if (leftEl) { const left = sel.left || []; leftEl.hidden = !left.length;
    leftEl.innerHTML = left.length ? `<b>Left the list in the last 5 sessions</b> — still shown here so a name you hold does not simply vanish:<ul class="mom-left">` + left.map(x => `<li><span class="sym">${esc(x.sym)}${symLink(x.sym)}</span> ${healthPill(x.health)} <span class="muted">last on the list at the ${esc(x.lastOn)} close · today ${x.ltp != null ? fmt(x.ltp) : 'no price'} · ${esc(x.why)}${/off its high/.test(x.why) ? ` (the list takes no name more than ${P.maxOffHigh}% below its 252-session high)` : ''}</span></li>`).join('') + '</ul>' : ''; }
}
const T2T_TIP = 'In trade-for-trade: NSE has moved the share to the BE or BZ series, where it trades inside a 5% daily band with no intraday trading. Locked at the band, the close is not always a price one could have had.';
/* Paper book (13 Nov 2026): the momentum engine's rules, both switches on, replayed from config.paper.from on the same bars the
 * rest of the page uses (M.paperBook — the same function the daily job and the digest use), beside the index funds. This is the
 * positions card for the momentum book: one line per holding, from fixed rules, no discretion. The swing journal below stays manual. */
function renderPaper(bars) {
  const M = window.MomentumEngine; const cfg = S.paperCfg; const stats = $('paperStats'), note = $('paperNote'), tbl = $('paperTbl'), empty = $('paperEmpty'), sub = $('paperSub');
  const hide = msg => { stats.innerHTML = ''; note.hidden = true; tbl.querySelector('thead').innerHTML = ''; tbl.querySelector('tbody').innerHTML = ''; empty.hidden = false; empty.innerHTML = msg; $('paperBooks').hidden = true; };
  if (!M || !cfg || !cfg.from) { sub.textContent = ''; return hide('No paper book configured (config.json → paper).'); }
  const bm = {}; for (const name of cfg.benchmarks || []) if (name !== 'NIFTY 50') bm[name] = (S.liveBm && S.liveBm[name]) || {};
  const memb = S.members && S.members.symbols ? S.members : null;   // same rule as scripts/membership.mjs memberOn: [from, to) intervals per symbol
  const memFilter = memberFilter();
  // Book 1 is the book this card has always shown; with config.paper.books = 21 the same rules are also replayed from each of the next twenty sessions (A21, 23 Nov 2026)
  const books = bars && bars.dates.length ? M.paperBooks(bars, {}, sectorMap(), { from: cfg.from, books: cfg.books || 1, starts: cfg.starts, fund: cfg.fund || (cfg.benchmarks || []).find(n => n !== 'NIFTY 50'), capital: cfg.capital || S.settings.capital, benchmarks: bm, filter: memFilter, membersAsOf: memb ? memb.asOf : null }) : null;
  const pb = books ? books.list[0] : null;
  sub.innerHTML = `the momentum engine's rules, both switches on, run forward from <b>${esc(cfg.from)}</b> on ₹${fmt0(cfg.capital || S.settings.capital)} reinvested — no human input; the index funds are the alternative holding`;
  if (pb) { const nb = pb.positions.filter(x => x.noBar); if (nb.length) sub.innerHTML += ` · <b>no bar today: ${nb.map(x => esc(x.sym) + ' (last ' + esc(x.lastBar) + ')').join(', ')}</b> — out of the index or not trading; see BACKFILL.md, "After each index review"`; if (pb.membersStale) sub.innerHTML += ` · <b>membership list is as of ${esc(pb.membersAsOf)}</b> — an index review has passed`; }
  if (!pb) return hide(`Starts at the first close on or after <b>${esc(cfg.from)}</b>. Until then there is nothing to show; the daily job will buy the first book at that close.`);
  empty.hidden = true;
  const pc = (x, d = 1) => x == null ? '—' : `<span class="chg ${x > 0 ? 'up' : x < 0 ? 'down' : ''}">${(x > 0 ? '+' : '') + (x * 100).toFixed(d)}%</span>`;
  const bmCells = pb.benchmarks.map(b => b.missing ? `<div class="stat"><span class="v">—</span><span class="l">${esc(b.name)} · no closes saved yet</span></div>` : `<div class="stat"><span class="v">${pc(b.ret)}</span><span class="l">${esc(b.name)}${b.stale ? ' · to ' + esc(b.asOf) : ''} · price index</span></div>`).join('');
  stats.innerHTML = `<div class="stat"><span class="v">₹${fmt0(pb.value)}</span><span class="l">book value · ${pb.days} day${pb.days === 1 ? '' : 's'} since ${esc(pb.from)}</span></div><div class="stat"><span class="v">${pc(pb.ret)}</span><span class="l">engine, reinvested</span></div>${bmCells}<div class="stat"><span class="v">${(pb.maxDrawdown * 100).toFixed(1)}%</span><span class="l">max drawdown</span></div><div class="stat"><span class="v">${pb.positions.length}<span class="muted" style="font-size:13px">/${pb.params.topN}</span></span><span class="l">names · ${Math.round(pb.investedShare * 100)}% invested</span></div>`;
  const g = pb.gate; const acts = [];
  if (pb.buys.length) acts.push(`<b>Bought at today's close:</b> ${pb.buys.map(b => `${esc(b.sym)} ${b.qty} @ ${fmt(b.price)}${b.size === 'half' ? ' (half size)' : ''}${b.fill === 'refill' ? ' (refill)' : ''}`).join(', ')}.`);
  if (pb.sells.length) acts.push(`<b>Sold at today's close:</b> ${pb.sells.map(s => `${esc(s.sym)} ${s.qty} @ ${fmt(s.price)} (${esc(s.reason)}, ${s.ret >= 0 ? '+' : ''}${s.ret}%)`).join(', ')}.`);
  if (!acts.length) acts.push('No trades today.');
  const atBand = pb.buys.concat(pb.sells).filter(x => x.band); if (atBand.length) acts.push(`<b>At a band today (trade-for-trade):</b> ${atBand.map(x => `${esc(x.sym)} ${esc(x.series)}, ${esc(x.band)} band`).join(', ')} — the close may not have been a price to be had; the book's rules do not read this (A22).`);
  note.hidden = false; note.innerHTML = `Gate <b>${g.open == null ? 'unknown' : g.open ? 'OPEN' : 'CLOSED'}</b>${pb.volHigh == null ? '' : pb.volHigh ? ' · Nifty 20-day volatility <b>above</b> its one-year median → new buys at <b>half</b> size' : ' · volatility normal → full size'} · slot ₹${fmt0(pb.slot)}${pb.halfSize ? ' (₹' + fmt0(pb.slot * pb.params.volFactor) + ' today)' : ''} · next rebalance in ${pb.nextRebalanceIn} bar${pb.nextRebalanceIn === 1 ? '' : 's'} · ${pb.trades} closed trade${pb.trades === 1 ? '' : 's'} so far. ${acts.join(' ')} <span class="muted">Rules: top ${pb.params.topN} equal-weighted; a free slot is filled at the close when the gate is open; ${pb.params.trail}% trailing stop from the highest close; below rank ${pb.params.holdRank} out at the rebalance. Index funds are price indices from NSE's daily close (dividends add about a point a year — the TR files in data/benchmarks/ are the dividend-inclusive record).</span>`;
  tbl.querySelector('thead').innerHTML = '<tr><th>Holding</th><th>Bought</th><th class="r">Entry</th><th class="r">Qty</th><th class="r">LTP</th><th class="r">Return</th><th class="r">Peak close</th><th class="r">Stop</th><th>Line</th></tr>';
  tbl.querySelector('tbody').innerHTML = pb.positions.map(p => { const room = (p.last / p.stop - 1) * 100; return `<tr><td><span class="sym">${esc(p.sym)}${symLink(p.sym)}${p.series && E.T2T.includes(p.series) ? ` <span class="tag momq" title="${T2T_TIP}">${esc(p.series)}</span>` : ''}<span class="sec">${esc(p.sector)}</span></span> ${healthPill(healthOfHeld(p.sym))}</td><td class="num">${esc(p.entryDate)}${p.size === 'half' ? ' <span class="tag momq" title="bought at half size: volatility was high">½</span>' : ''}${p.fill === 'refill' ? ' <span class="tag momq" title="bought mid-cycle into a freed slot">refill</span>' : ''}</td><td class="r num">${fmt(p.entry)}</td><td class="r num">${p.qty}</td><td class="r num">${fmt(p.last)}</td><td class="r">${pc(p.ret / 100, 1)}</td><td class="r num">${fmt(p.peak)}</td><td class="r num">${fmt(p.stop)}</td><td><b>Hold</b> · exit on a close below ${fmt(p.stop)} (${room.toFixed(1)}% away) or below rank ${pb.params.holdRank} at the rebalance</td></tr>`; }).join('');
  if (!pb.positions.length) { empty.hidden = false; empty.textContent = g.open === false ? 'No holdings: the gate is closed, so nothing is bought until the Nifty is back above its 200-day average.' : 'No holdings yet.'; }
  renderBooks(books);
}
/* The twenty-one books (A21): one row per book — started, value, return, the fund over the same days, the gap, both drawdowns, holdings.
 * The summary line is the digest's line. The verdict is shown only from the reading day on, by the rule written before the books existed
 * (reports/momentum-books-reading-rule-2026-11-23.md, M.booksReading); until then the table is a record. */
function renderBooks(B) {
  const box = $('paperBooks'); if (!B || B.n < 2) { box.hidden = true; return; } box.hidden = false;
  const pc = (x, d = 1) => x == null ? '—' : `<span class="chg ${x > 0 ? 'up' : x < 0 ? 'down' : ''}">${(x > 0 ? '+' : '') + (x * 100).toFixed(d)}%</span>`; const pts = x => x == null ? '—' : `<span class="chg ${x > 0 ? 'up' : x < 0 ? 'down' : ''}">${(x > 0 ? '+' : '') + (x * 100).toFixed(1)} pts</span>`;
  const R = B.reading, rule = window.MomentumEngine.READING; const need = Math.ceil(B.n * rule.share - 1e-9);
  $('paperBooksSum').innerHTML = `${B.pending ? `${B.started} of ${B.n} started, one a day · ` : ''}median ${pc(B.ret.median)}, ${pc(B.ret.min)} to ${pc(B.ret.max)}${B.measured ? ` · ahead of ${esc(B.fund)} over their own days: <b>${B.A} of ${B.measured}</b>, median gap ${pts(B.G)}` : ''}${B.readingFrom ? ` · read on ${esc(B.readingFrom)}` : ''}`;
  const verdict = !B.due || !R ? '' : ` <b>The reading day has come:</b> return <b>${esc(R.ret)}</b>${R.losesLess ? ', clearly better on drawdown' : ', not clearly better on drawdown'} → <b>${R.verdict === 'ahead' ? 'ahead — the owner’s call on real money' : esc(R.verdict) + ' — the fund stays the holding'}</b>. Check the data conditions in the rule before writing it down.`;
  $('paperBooksNote').innerHTML = `The engine rebalances every 21 bars counted from its first day, and over ten years the same rules made 14.2% to 23.1% a year depending on that day alone at the books’ own fills, a purchase or a sale made at the day’s close (12.7% to 21.3% with the fill rule the report card above quotes; <code>reports/momentum-fill-2026-11-25.md</code>). So the six-month question is put to twenty-one books, not one: book 1 is the book above; books 2–${B.n} are the same rules and the same ₹${fmt0(B.list[0].capital)}, started at the close of each of the next ${B.n - 1} sessions${B.pending ? ` — <b>${B.pending} still to start</b>` : ''}${B.frozen ? '' : B.pending ? '' : ' — <b>all started: copy the start days into config.json → paper.starts</b> so a session loaded later cannot move them'}. Each is measured against ${esc(B.fund || 'the fund')} (price index) over its own days. <b>The rule was written before the books existed</b> (<code>reports/momentum-books-reading-rule-2026-11-23.md</code>): read on the first session on or after ${B.readingFrom ? '<b>' + esc(B.readingFrom) + '</b>' : 'six months from book ' + B.n + '’s first day'}; <b>ahead</b> = median gap of +${(rule.gap * 100).toFixed(1)} point or more <i>and</i> at least ${need} of ${B.n} books ahead; anything else and the fund stays the holding. Until that day this table is a record, not a verdict — ${B.n} books in one market hold overlapping names.${verdict}${B.inexact.length ? ` <b>Fund close missing on the first or last day of book ${B.inexact.join(', ')}</b> — fill data/benchmarks/live.json from NSE’s index history before any reading.` : ''}`;
  // Trade-for-trade (A22, 25 Nov 2026): said, not acted on — which holdings are in BE / BZ and which purchases and sales were made on a day the share closed at its band
  const T = B.t2t; const bk = x => (x.books.length === B.started ? 'all books' : 'book' + (x.books.length === 1 ? ' ' : 's ') + x.books.join(', ')); const sg = x => (x >= 0 ? '+' : '') + x.toFixed(1) + '%';
  if (T) $('paperBooksNote').innerHTML += `<div style="margin-top:8px"><b>Trade-for-trade (A22).</b> ${T2T_TIP} Nothing in the books’ rules reads this; it is said here so that the reading can be weighed. Series on record for <b>${T.known} of book 1’s ${T.days} day${T.days === 1 ? '' : 's'}</b>${T.from ? ' (from ' + esc(T.from) + ')' : ''}${T.known < T.days ? ' — the earlier days are filled in by the series home run (BACKFILL.md)' : ''}. Held in BE or BZ today: ${T.held.length ? T.held.map(h => `<b>${esc(h.sym)}</b> ${esc(h.series)}${h.since ? ' since ' + esc(h.since) : ''}${h.band ? `, at its ${esc(h.band)} band today (${sg(h.pct)})` : ''} — ${bk(h)}`).join('; ') : (T.today ? '<b>none</b>' : 'not known — today’s series are not on record')}. Purchases and sales made on a day the share closed at its band${T.known && T.known < T.days ? `, on the ${T.known} day${T.known === 1 ? '' : 's'} on record` : ''}: ${!T.known ? 'not known yet' : T.fills.length ? T.fills.map(f => `${esc(f.date)} ${f.side === 'sell' ? 'sold' : 'bought'} <b>${esc(f.sym)}</b> at its ${esc(f.band)} band (${sg(f.pct)}) — ${bk(f)}${f.doubtful ? '' : ' <span class="muted">(the easy side of the band)</span>'}`).join('; ') : '<b>none</b>'}.${T.share != null ? ` Part of the median book’s profit from trades held through a trade-for-trade day: <b>${(T.share * 100).toFixed(0)}%</b> (book${T.medianBooks.length === 1 ? ' ' : 's '}${T.medianBooks.join(' and ')}).` : ''}</div>`;
  const t2tOf = T ? Object.fromEntries(T.held.map(h => [h.sym, h.series])) : {};
  const tbl = $('paperBooksTbl');
  tbl.querySelector('thead').innerHTML = '<tr><th>Book</th><th>Started</th><th class="r">Days</th><th class="r">Value</th><th class="r">Return</th><th class="r" title="The index over the same days as this book">Fund, same days</th><th class="r" title="Book minus fund, in percentage points">Gap</th><th class="r">Max DD</th><th class="r" title="The index’s largest fall on closes over the same days">Fund DD</th><th class="r">Names</th><th>Holding</th></tr>';
  tbl.querySelector('tbody').innerHTML = B.rows.map(r => `<tr><td class="num">${r.k}${r.k === 1 ? ' <span class="muted">(above)</span>' : ''}</td><td class="num">${esc(r.from)}</td><td class="r num">${r.days}</td><td class="r num">₹${fmt0(r.value)}</td><td class="r">${pc(r.ret)}</td><td class="r">${pc(r.fundRet)}${r.gap != null && !r.fundExact ? ' <span class="muted" title="No fund close on this book’s first or last day">*</span>' : ''}</td><td class="r">${pts(r.gap)}</td><td class="r num">${(r.maxDrawdown * 100).toFixed(1)}%</td><td class="r num">${r.fundDrawdown == null ? '—' : (r.fundDrawdown * 100).toFixed(1) + '%'}</td><td class="r num">${r.names}</td><td class="muted" style="white-space:normal;min-width:260px">${r.holdings.map(h => (t2tOf[h.sym] && (r.t2t || []).includes(h.sym) ? `<b title="${T2T_TIP}">${esc(h.sym)} (${esc(t2tOf[h.sym])})</b>` : esc(h.sym))).join(' · ') || '—'}${r.bandFills ? ` <span class="muted">· ${r.bandFills} trade${r.bandFills === 1 ? '' : 's'} at a band</span>` : ''}</td></tr>`).join('')
    + Array.from({ length: B.pending }, (_, j) => `<tr><td class="num muted">${B.started + j + 1}</td><td class="muted" colspan="10">starts at the close of the ${j === 0 ? 'next' : 'following'} session</td></tr>`).join('');
}
function renderView() {
  $('viewInd').setAttribute('aria-pressed', S.view === 'industries'); $('viewAll').setAttribute('aria-pressed', S.view === 'all');
  const show = S.view === 'all' || !!S.sector; $('universeCard').hidden = !show;
  $('uniTitle').textContent = S.view === 'all' ? 'Universe' : (S.sector ? `Stocks in ${S.sector}` : 'Universe');
}
function renderUniverse(universe) {
  renderView();
  const tbl = $('uniTbl'), empty = $('uniEmpty'); if ($('universeCard').hidden) return;
  if (!universe.length) { tbl.querySelector('thead').innerHTML = ''; tbl.querySelector('tbody').innerHTML = ''; empty.hidden = false; empty.textContent = 'Every stock in the latest snapshot appears here with its sector, 52-week position and today\'s move.'; return; }
  empty.hidden = true;
  let rows = universe; if (S.sector) rows = rows.filter(r => r.sector === S.sector); if (S.search) rows = rows.filter(r => r.sym.includes(S.search) || r.sector.toUpperCase().includes(S.search));
  const { key, dir } = S.uniSort; rows = [...rows].sort((a, b) => { const x = a[key], y = b[key]; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * dir; });
  const cols = [['sym', 'Symbol'], ['sector', 'Sector'], ['ltp', 'LTP', 'r'], ['pct', 'Today', 'r'], ['d30', '30D', 'r'], ['rsPct', 'RS %ile', 'r'], ['rsi', 'RSI', 'r'], ['val', 'Turnover ₹cr', 'r'], ['pos52', '52W position', 'r'], ['distHi', 'To 52W high', 'r']];
  tbl.querySelector('thead').innerHTML = '<tr>' + cols.map(([k, l, r]) => `<th class="sortable ${r || ''} ${key === k ? 'sorted' : ''}" data-k="${k}">${l}${key === k ? (dir < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('') + '</tr>';
  tbl.querySelectorAll('th').forEach(th => (th.onclick = () => { const k = th.dataset.k; S.uniSort = S.uniSort.key === k ? { key: k, dir: -S.uniSort.dir } : { key: k, dir: (k === 'sym' || k === 'sector') ? 1 : -1 }; render(); }));
  tbl.querySelector('tbody').innerHTML = rows.slice(0, 600).map(r => `<tr><td><span class="sym">${esc(r.sym)}${symLink(r.sym)}</span></td><td class="muted">${esc(r.sector)}</td><td class="r num">${fmt(r.ltp)}</td>
    <td class="r num chg ${r.pct > 0 ? 'up' : r.pct < 0 ? 'down' : ''}">${pct(r.pct)}</td><td class="r num chg ${r.d30 > 0 ? 'up' : r.d30 < 0 ? 'down' : ''}">${pct(r.d30, 1)}</td><td class="r num">${r.rsPct != null ? r.rsPct.toFixed(0) : '—'}</td><td class="r num">${r.rsi != null ? r.rsi.toFixed(0) : '—'}</td><td class="r num">${fmt(r.val, 0)}</td>
    <td class="r">${r.pos52 != null ? `<span class="range ${r.pos52 >= 0.95 ? 'hi' : r.pos52 <= 0.05 ? 'lo' : ''}" title="${(r.pos52 * 100).toFixed(0)}% of 52W range"><span class="mk" style="left:${(r.pos52 * 100).toFixed(1)}%"></span></span>` : '—'}</td>
    <td class="r num">${r.distHi != null ? '-' + r.distHi.toFixed(1) + '%' : '—'}</td></tr>`).join('');
  $('uniSub').textContent = `${rows.length} stocks${S.sector ? ' in ' + S.sector : ''} · sorted by ${cols.find(c => c[0] === key)[1].toLowerCase()}${S.view === 'industries' ? ' · clear the sector filter to hide' : ''}`;
}
/* Positions card, swing half (18 Nov 2026): one rule line a day for every open journal trade — hold / raise the stop / exit — from E.positionLine,
 * which applies the backtest's management and nothing else. The same lines reach the digest only for positions pasted into config.json. */
function renderPositions() {
  const card = $('positionsCard'), tbl = $('posTbl'); const open = S.journal.filter(t => t.status !== 'closed'); card.hidden = !open.length; if (!open.length) return;
  const bars = S.bars || { dates: [], sym: {} }; const lines = open.map(t => ({ t, p: E.positionLine(t, bars, { rank: S.momRank || undefined, holdRank: S.holdRank || undefined }) }));
  const order = { exit: 0, raise: 1, hold: 2, wait: 3 }; lines.sort((a, b) => order[a.p.action] - order[b.p.action] || a.t.sym.localeCompare(b.t.sym));
  const n = k => lines.filter(x => x.p.action === k).length; const asOf = bars.dates.length ? bars.dates[bars.dates.length - 1] : null;
  $('posSub').textContent = `${open.length} open · ${n('exit')} to exit · ${n('raise')} stop to raise · ${n('hold') + n('wait')} hold${asOf ? ' · as of the ' + asOf + ' close' : ''}`;
  const tag = { exit: ['avoid', 'Exit'], raise: ['act', 'Raise stop'], hold: ['alert', 'Hold'], wait: ['', 'Wait'] };
  // a list, not a table: on a phone the line itself has to be readable without scrolling sideways
  tbl.innerHTML = lines.map(({ t, p }) => `<div class="pos-row"><div class="pos-head"><span class="sym">${esc(t.sym)}${symLink(t.sym)}</span><span class="tag ${tag[p.action][0]}">${tag[p.action][1]}</span>${t.setup === 'Momentum' ? healthPill(healthOfHeld(t.sym)) : ''}<span class="muted small">${esc(t.setup || '')} · entered ${esc(t.date)}${t.qty ? ' · ' + fmt0(t.qty) + ' sh' : ''}</span></div><div class="pos-line">${esc(p.text)}</div></div>`).join('');
  $('posCopy').onclick = async () => { const out = JSON.stringify(open.map(t => ({ sym: t.sym, date: t.date, entry: t.entry, stop: t.stop, target: t.target, qty: t.qty, setup: t.setup })), null, 2);
    try { await navigator.clipboard.writeText('"positions": ' + out); toast('Copied — paste into config.json to get these lines in the digest (the file is public)'); } catch (e) { $('posJson').hidden = false; $('posJson').value = '"positions": ' + out; $('posJson').select(); toast('Select and copy the text below'); } };
}
function renderJournal() {
  const tbl = $('jTbl'), empty = $('jEmpty'); const open = S.journal.filter(t => t.status !== 'closed'), closed = S.journal.filter(t => t.status === 'closed');
  if (!S.journal.length) { tbl.querySelector('thead').innerHTML = ''; tbl.querySelector('tbody').innerHTML = ''; empty.hidden = false; }
  else { empty.hidden = true;
    tbl.querySelector('thead').innerHTML = '<tr><th>Symbol</th><th>Setup</th><th>Entered</th><th class="r">Entry</th><th class="r">Stop</th><th class="r">Target</th><th class="r">Qty</th><th class="r">Mark</th><th class="r">R</th><th class="r">P&amp;L ₹</th><th>Status</th><th></th></tr>';
    const list = [...open, ...closed].sort((a, b) => b.date.localeCompare(a.date));
    tbl.querySelector('tbody').innerHTML = list.map(t => { const st = E.journalStatus(t, S.bars); const cls = st.R > 0 ? 'r-pos' : st.R < 0 ? 'r-neg' : '';
      return `<tr class="jrow"><td><span class="sym">${esc(t.sym)}${symLink(t.sym)}</span></td><td class="muted">${esc(t.setup || '')}${t.why ? `<span class="jwhy">${esc(t.why)}</span>` : ''}</td><td class="num">${t.date}</td><td class="r num">${fmt(t.entry)}</td><td class="r num">${fmt(t.stop)}</td><td class="r num">${fmt(t.target)}</td><td class="r num">${fmt0(t.qty)}</td>
        <td class="r num">${fmt(st.mark)}</td><td class="r num ${cls}">${st.R != null ? (st.R > 0 ? '+' : '') + st.R.toFixed(2) + 'R' : '—'}</td><td class="r num ${cls}">${st.pnl != null ? fmt0(st.pnl) : '—'}</td>
        <td><span class="tag ${t.status === 'closed' ? '' : st.stopHit ? 'avoid' : st.targetHit ? 'act' : 'alert'}">${esc(st.label)}</span></td>
        <td class="r" style="white-space:nowrap">${t.status !== 'closed' ? `<button class="btn small" data-close="${esc(t.id)}">Close…</button> ` : ''}<button class="btn small danger" data-del="${esc(t.id)}">Delete</button></td></tr>
        ${S.closing === t.id ? `<tr class="detail"><td colspan="12"><div class="form-row"><div class="field w-110"><label for="xPrice">Exit price</label><input id="xPrice" type="number" step="0.05" value="${st.mark ?? ''}"></div><div class="field w-150"><label for="xDate">Exit date</label><input id="xDate" type="date" value="${todayISO()}"></div><button class="btn primary" data-confirm="${esc(t.id)}">Confirm close</button><button class="btn" data-cancel="1">Cancel</button></div></td></tr>` : ''}`; }).join('');
    tbl.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => { S.closing = b.dataset.close; render(); }));
    tbl.querySelectorAll('[data-cancel]').forEach(b => (b.onclick = () => { S.closing = null; render(); }));
    tbl.querySelectorAll('[data-confirm]').forEach(b => (b.onclick = () => { const t = S.journal.find(x => x.id === b.dataset.confirm); const exit = parseFloat($('xPrice').value); if (!(exit > 0)) return toast('Enter an exit price');
      Object.assign(t, { status: 'closed', exit, exitDate: $('xDate').value || todayISO() }); S.closing = null; save(); render(); toast('Trade closed'); }));
    tbl.querySelectorAll('[data-del]').forEach(b => (b.onclick = () => { if (b.dataset.armed) { S.journal = S.journal.filter(x => x.id !== b.dataset.del); save(); render(); } else { b.dataset.armed = '1'; b.textContent = 'Sure?'; setTimeout(() => { b.dataset.armed = ''; b.textContent = 'Delete'; }, 2500); } }));
  }
  const Rs = closed.map(t => E.journalStatus(t, S.bars).R).filter(x => x != null); const wins = Rs.filter(x => x > 0).length; const avgR = Rs.length ? Rs.reduce((a, b) => a + b, 0) / Rs.length : null;
  const openRisk = open.reduce((a, t) => a + (t.entry - t.stop) * t.qty, 0); const openPnl = open.reduce((a, t) => a + (E.journalStatus(t, S.bars).pnl || 0), 0);
  $('perfStats').innerHTML = `<div class="stat"><span class="v">${open.length}</span><span class="l">open trades</span></div><div class="stat"><span class="v">₹${fmt0(openRisk)}</span><span class="l">capital at risk</span></div>
    <div class="stat"><span class="v ${openPnl > 0 ? 'chg up' : openPnl < 0 ? 'chg down' : ''}">${openPnl ? fmt0(openPnl) : '—'}</span><span class="l">open P&amp;L ₹</span></div>
    <div class="stat"><span class="v">${Rs.length ? ((wins / Rs.length) * 100).toFixed(0) + '%' : '—'}</span><span class="l">win rate (${Rs.length})</span></div><div class="stat"><span class="v">${avgR != null ? (avgR > 0 ? '+' : '') + avgR.toFixed(2) + 'R' : '—'}</span><span class="l">expectancy / trade</span></div>`;
  // Book by book, in R (18 Nov 2026): the discretionary book and the momentum-pullback paper trades are each read on their own record.
  const books = E.bookStats(S.journal, S.bars || { dates: [], sym: {} }); const pb = $('perfBooks'); pb.hidden = !books.length; const sR = x => (x > 0 ? '+' : '') + x.toFixed(2) + 'R';
  if (books.length) pb.innerHTML = `<div style="overflow-x:auto"><table class="books"><thead><tr><th>Book</th><th class="r">Open</th><th class="r">Closed</th><th class="r">Avg</th><th class="r">Total</th></tr></thead><tbody>${books.map(b => `<tr><td>${esc(b.book)}</td><td class="r num">${b.open}${b.book === E.DISCRETIONARY.setup ? '/' + E.DISCRETIONARY.maxOpen : ''}${b.open && Math.abs(b.openR) >= 0.005 ? ` <span class="muted">${sR(b.openR)}</span>` : ''}</td><td class="r num">${b.closed}${b.closed ? ` <span class="muted">${Math.round(b.wins / b.closed * 100)}%</span>` : ''}</td><td class="r num ${b.avgR > 0 ? 'r-pos' : b.avgR < 0 ? 'r-neg' : ''}">${b.avgR != null ? sR(b.avgR) : '—'}</td><td class="r num">${b.closed ? sR(b.totalR) : '—'}</td></tr>`).join('')}</tbody></table><div class="muted small" style="margin-top:4px">By book, in R. Open: positions (Discretionary out of its ${E.DISCRETIONARY.maxOpen}) and their R at the last close; Closed: count and win rate.</div></div>`;
  const secs = new Set(open.map(t => sectorOf(t.sym))); const dup = open.length - secs.size;
  discNote();   // the discretionary budget line follows the journal (a close frees a slot)
  $('perfNote').innerHTML = !S.journal.length ? 'Expectancy = average R per closed trade. A system with 40% winners and +0.5R expectancy is profitable; a system with 70% winners and −0.2R is not. Judge yourself on R, not on rupees. The journal lives in this browser — use Backup to keep a copy.'
    : `${open.length > 4 ? '<b>More than 4 open positions</b> — above the rule. ' : ''}${dup > 0 ? `<b>${dup} overlapping sector exposure${dup > 1 ? 's' : ''}</b> — correlated risk. ` : ''}${Rs.length < 20 ? 'Fewer than 20 closed trades: the win rate is noise until then.' : 'Enough trades to start trusting the statistics.'}`;
}
const SNAP_RECENT = 5;   // chips shown when the strip is collapsed; the daily job keeps up to keepDays (400) snapshots
function renderSnaplist() {
  const el = $('snaplist'); const manual = new Set(S.manualSnaps.map(s => s.date)); const all = S.snaps; const n = all.length;
  const chip = (s, i) => `<span class="snap ${i === n - 1 ? 'cur' : ''}" title="${s.source === 'nse-api' ? 'from the daily job' : 'uploaded manually'}"><span class="num">${s.date}${s.time ? ' ' + s.time : ''}</span><span class="muted">${s.count}${s.source === 'nse-api' ? ' · auto' : ''}</span>${manual.has(s.date) && s.source !== 'nse-api' ? `<button title="Remove manual snapshot" data-delsnap="${s.date}">×</button>` : ''}</span>`;
  const collapsible = n > SNAP_RECENT + 2; const collapsed = collapsible && !S.allSnaps;
  // collapsed: the most recent few, plus any manual uploads (they carry the delete button), in date order
  const shown = collapsed ? all.map((s, i) => [s, i]).filter(([s, i]) => i >= n - SNAP_RECENT || (manual.has(s.date) && s.source !== 'nse-api')) : all.map((s, i) => [s, i]);
  el.innerHTML = n ? shown.map(([s, i]) => chip(s, i)).join('') : '<span class="muted small">None yet. The first run of the daily job (or a manual upload) adds one.</span>';
  const auto = all.filter(s => s.source === 'nse-api').length; const last = all[n - 1];
  $('snapSummary').textContent = n ? `${n} snapshot${n === 1 ? '' : 's'}${n > 1 ? ` · ${all[0].date} → ${last.date}` : ''}${auto ? ` · ${auto} from the daily job` : ''}${n > auto ? ` · ${n - auto} manual` : ''}` : '';
  const btn = $('snapMoreBtn'); btn.hidden = !collapsible;
  if (collapsible) { btn.textContent = collapsed ? `Show all ${n}` : `Show latest ${SNAP_RECENT} only`; btn.onclick = () => { S.allSnaps = !S.allSnaps; renderSnaplist(); }; }
  el.querySelectorAll('[data-delsnap]').forEach(b => (b.onclick = () => { if (b.dataset.armed) { S.manualSnaps = S.manualSnaps.filter(s => s.date !== b.dataset.delsnap); save(); mergeSnaps(); render(); } else { b.dataset.armed = '1'; b.textContent = '✓?'; setTimeout(() => { b.dataset.armed = ''; b.textContent = '×'; }, 2500); } }));
}
function prefillJournal(s) { if (!s) return; $('jSym').value = s.sym; $('jEntry').value = s.entry; $('jStop').value = s.stop; $('jTarget').value = s.target; $('jQty').value = s.size ? s.size.qty : ''; $('jDate').value = todayISO(); $('jSetup').value = s.tag === 'momentum pullback' ? 'Momentum pullback' : s.setup.includes('breakout') ? 'Breakout' : s.setup.includes('Pullback') ? 'Pullback' : 'Momentum'; discNote(); unfold($('jForm')); $('jForm').scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('Journal form prefilled — review and log'); }

// Discretionary book: the "why" field and the budget line appear with the setup; two open at most, half size, one sentence (E.discretionaryCheck).
const isDisc = () => $('jSetup').value === E.DISCRETIONARY.setup;
const discNote = () => { const on = isDisc(); $('jWhyField').hidden = !on; const n = $('jDiscNote'); n.hidden = !on; if (!on) return;
  const entry = parseFloat($('jEntry').value), stop = parseFloat($('jStop').value); const c = E.discretionaryCheck(S.journal, { entry, stop, why: 'x'.repeat(E.DISCRETIONARY.minWhy) }, S.settings);
  n.className = 'note' + (c.open >= E.DISCRETIONARY.maxOpen ? ' warn' : '');
  n.innerHTML = `<b>Discretionary book</b> — your own calls, kept apart from the rules so they can be scored: <b>${c.open} of ${E.DISCRETIONARY.maxOpen}</b> open, each at <b>half size</b>${entry > stop && stop > 0 ? ` (at most <b>${c.maxQty}</b> shares for this entry and stop; leave Qty empty to use it)` : ''}, one sentence saying why. Read in R at the three- and six-month checks beside the paper book and the index fund; it never changes a rule.`; };

/* ---------- wiring ---------- */
function wire() {
  $('snapDate').value = todayISO(); $('jDate').value = todayISO();
  const setPending = (text, src) => { const rows = E.parseAny(text); const n = rows.filter(r => !r.isIndex).length; const idx = rows.find(r => r.isIndex);
    if (n < 2) { S.pending = null; $('saveSnap').disabled = true; $('parseNote').className = 'note down'; $('parseNote').textContent = `Couldn't read a stock table from the ${src}. Expected columns: symbol, open, high, low, prev close, LTP, change, % change, volume, value, 52W high, 52W low, 30D %.`; return; }
    S.pending = rows; $('saveSnap').disabled = false; $('parseNote').className = 'note';
    $('parseNote').innerHTML = `Parsed <b>${n}</b> stocks${idx ? ` + index <b>${esc(idx.sym)}</b>` : ' (no index row — regime will use breadth only)'} from the ${src}. Set the capture time, then save.`; };
  $('paste').addEventListener('input', e => setPending(e.target.value, 'pasted text'));
  const readFile = f => { if (!f) return; const r = new FileReader(); r.onload = () => setPending(String(r.result), 'file ' + f.name); r.readAsText(f); };
  $('file').addEventListener('change', e => readFile(e.target.files[0]));
  const drop = $('drop'); ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); })); ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => readFile(e.dataTransfer.files[0]));
  $('saveSnap').onclick = () => { if (!S.pending) return; const date = $('snapDate').value; if (!date) return toast('Pick the snapshot date');
    const doc = E.toSnapshotDoc(S.pending, date, $('snapTime').value || null, 'manual');
    S.manualSnaps = S.manualSnaps.filter(s => s.date !== date).concat([doc]).sort((a, b) => a.date.localeCompare(b.date)); save(); mergeSnaps(); render();
    toast(`Saved ${doc.count} stocks for ${date}`); S.pending = null; $('paste').value = ''; $('file').value = ''; $('saveSnap').disabled = true; $('parseNote').className = 'note'; $('parseNote').textContent = 'Saved in this browser. The daily job\'s snapshot for the same date replaces it when it lands.'; };
  let setT; ['capital', 'riskPct', 'minRR', 'maxPos'].forEach(k => $(k).addEventListener('input', e => { const v = parseFloat(e.target.value); if (!(v > 0)) return; S.settings[k] = v; render(); clearTimeout(setT); setT = setTimeout(save, 500); }));
  $('search').addEventListener('input', e => { S.search = e.target.value.trim().toUpperCase(); render(); });
  ['viewInd', 'viewAll'].forEach(id => $(id).onclick = () => { S.view = $(id).dataset.view; save(); render(); if (S.view === 'all') $('universeCard').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('assignBtn').onclick = () => { const sym = $('assignSym').value.trim().toUpperCase(), sec = $('assignSec').value.trim(); if (!sym || !sec) return toast('Enter a symbol and a sector'); S.custom[sym] = sec; save(); render(); $('assignSym').value = ''; toast(`${sym} → ${sec} (add it to data/sectors.json too so the Telegram digest agrees)`); };
  ['jSetup', 'jEntry', 'jStop'].forEach(k => $(k).addEventListener('input', discNote)); $('jSetup').addEventListener('change', discNote); discNote();
  $('jAdd').onclick = () => { const sym = $('jSym').value.trim().toUpperCase(), entry = parseFloat($('jEntry').value), stop = parseFloat($('jStop').value), target = parseFloat($('jTarget').value), date = $('jDate').value || todayISO(); let qty = parseInt($('jQty').value, 10);
    const disc = isDisc(), why = $('jWhy').value.trim();
    if (!sym || !(entry > 0) || !(stop > 0) || (!disc && !(qty > 0))) return toast('Symbol, entry, stop and qty are required'); if (stop >= entry) return toast('Stop must be below entry for a long');
    if (disc) { const c = E.discretionaryCheck(S.journal, { entry, stop, qty: qty > 0 ? qty : null, why }, S.settings); if (!c.ok) return toast(c.reason); if (!(qty > 0)) qty = c.maxQty; }
    S.journal.push({ id: date + '-' + sym + '-' + Date.now().toString(36), sym, entry, stop, target: target > 0 ? target : tick(entry + S.settings.minRR * (entry - stop)), qty, date, setup: $('jSetup').value, ...(disc ? { why } : {}), status: 'open', created: new Date().toISOString() });
    save(); render(); toast(disc ? `Discretionary trade logged — ${qty} shares, half size` : 'Trade logged'); ['jSym', 'jEntry', 'jStop', 'jTarget', 'jQty', 'jWhy'].forEach(k => ($(k).value = '')); discNote(); };
  $('exportBtn').onclick = () => { const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), settings: S.settings, custom: S.custom, journal: S.journal, manualSnaps: S.manualSnaps }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `swing-desk-backup-${todayISO()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
  $('importFile').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(String(r.result)); if (!d || typeof d !== 'object') throw 0;
    S.settings = { ...E.DEFAULTS, ...(d.settings || {}) }; S.custom = d.custom || {}; S.journal = Array.isArray(d.journal) ? d.journal : []; S.manualSnaps = Array.isArray(d.manualSnaps) ? d.manualSnaps : []; save(); mergeSnaps(); render(); toast('Backup restored'); } catch { toast('That file is not a Swing Desk backup'); } e.target.value = ''; }; r.readAsText(f); });
}
load(); wire(); mergeSnaps(); render(); loadRepoData();
// "What the rules have earned" is collapsed by default (15 Nov 2026); a link to #backtestCard opens it so the anchor still lands on the text.
const openBacktest = () => { if (location.hash === '#backtestCard') { const d = $('backtestCard'); if (d && 'open' in d) d.open = true; } }; openBacktest(); window.addEventListener('hashchange', openBacktest);
// A fold button on every card that is not already a <details> (1 Dec 2026, owner's request). The card starts open on every load and
// nothing is remembered; "What the rules have earned" and Results drift keep their own <details>. Folding hides everything under the
// title (index.html: .card.folded); a click on the title's own controls — the "?", a switch, a button — is theirs and folds nothing.
document.querySelectorAll('.card').forEach((card, k) => { const h = card.querySelector(':scope > h2'); if (!h || card.tagName === 'DETAILS') return;
  const name = (h.firstChild && h.firstChild.textContent || h.textContent).trim().replace(/\s+/g, ' '); const b = document.createElement('button'); b.type = 'button'; b.className = 'fold' + ([...h.children].some(c => c.style.marginLeft === 'auto') ? ' tight' : ''); b.innerHTML = '<span aria-hidden="true">&#9660;</span>';
  const set = folded => { card.classList.toggle('folded', folded); b.setAttribute('aria-expanded', String(!folded)); b.title = (folded ? 'Open' : 'Close') + ' this section'; b.setAttribute('aria-label', (folded ? 'Open ' : 'Close ') + name); };
  b.addEventListener('click', e => { e.stopPropagation(); set(!card.classList.contains('folded')); }); h.appendChild(b); set(false); });
/** Open the card around `el` if it has been folded — "Log trade" on a signal row sends the reader to the journal form. */
function unfold(el) { const c = el && el.closest('.card.folded'); const b = c && c.querySelector(':scope > h2 > .fold'); if (b) b.click(); }
})();
