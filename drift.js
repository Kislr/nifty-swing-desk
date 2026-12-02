/* Nifty Swing Desk — the Results drift card (21 Nov 2026, audit A1, owner's decision).
 * Post-results drift passed its written test by the letter on 19 Nov 2026; instead of a live setup the rule was frozen and each results
 * season is read off the backtest's own trade list after it has happened (reports/pead-results-drift-reading-2026-11-21.md).
 * scripts/backtest-pead.mjs writes data/results/drift.json; this file only draws it. Trades "showing promise" — at least +1R and
 * ahead of the NIFTY 50 over the same bars, a mark fixed before any forward trade existed — are listed first and highlighted.
 * Nothing here is an order, and nothing here feeds the engine, the queue or the digest.
 *
 * 1 Dec 2026 (owner's request): the card is open when the page loads, and a trade that is freshly out of a positive results day
 * carries a "buy if you can" tag beside the stock — see FRESH and freshTrades. The tag is the owner's marker for his own decision.
 * The ten-year test bought at the open after the results day; an entry later than that is not what was measured, the rule stays
 * frozen and its verdict (watched, not traded) is unchanged. The tag is worked out in the browser from the repository's own last
 * snapshots, so it moves with each day's close; the trade list it reads is only as new as the last `npm run backtest:pead`.
 *
 * 2 Dec 2026 (owner's call of 1 Dec): the daily job keeps that list current — after the snapshot it tops up the results dates
 * (scripts/results-dates.mjs --tail) and re-runs the list (scripts/backtest-pead.mjs --card). The file now says how far the results
 * list reaches (`events.to`), and the card says so when that is behind the last close: a list that has not been read is not the same
 * as a list with no new result on it — see listAge. */
(() => {
'use strict';
/** What "freshly out of a positive result" means (owner, 1 Dec 2026): the first `sessions` sessions of the hold, the entry day included,
 *  and a last close no more than `above` over the rule's entry — the rule's own limit for a gap (RULE.gapSkip in scripts/backtest-pead.mjs). */
const FRESH = { sessions: 5, above: 0.03 };
/** The trades that carry the tag at the last close on file. `dates` = the sessions on file, ascending, the last one being the day
 *  shown; `rows(date)` → { SYM: { low, ltp } } for that session, or null. Returns { 'SYM|results day': { bar, close, over } } — bar 0
 *  is the entry day, over is the last close against the entry in per cent. A trade is left out when the list has it closed, when its
 *  entry is `sessions` or more sessions back, when a session since the entry has no row for it (nothing is assumed), when a low since
 *  the entry has touched the stop, or when the last close is at or under the stop or more than `above` over the entry. */
function freshTrades(D, dates, rows, o) {
  o = Object.assign({}, FRESH, o || {}); const out = {}; const N = (dates || []).length; if (!N || !D) return out;
  for (const S of D.seasons || []) for (const t of S.trades || []) {
    if (!t.open || !(t.entry > 0) || !(t.stop > 0)) continue; const i = dates.indexOf(t.entryDate); if (i < 0 || N - 1 - i >= o.sessions) continue;
    let close = null, ok = true;
    for (let k = i; k < N; k++) { const day = rows(dates[k]); const r = day && day[t.sym]; if (!r || !(r.ltp > 0)) { ok = false; break; } if (r.low != null && r.low <= t.stop) { ok = false; break; } close = r.ltp; }
    if (!ok || close == null || close <= t.stop || close > t.entry * (1 + o.above)) continue;
    out[t.sym + '|' + t.R] = { bar: N - 1 - i, close, over: +((close / t.entry - 1) * 100).toFixed(2) };
  }
  return out;
}
/** How far behind the last session on file the card's two sources are, in sessions: `behind` — the bars the trade list was built on
 *  (D.asOf); `eventsBehind` — the results list it was built from (D.events.to), null when the file does not say. One session behind is
 *  the ordinary state for the minutes between the evening's snapshot and the re-run; two or more means the daily top-up is not getting
 *  through, and the card says so. */
function listAge(D, dates) { const after = d0 => (dates || []).filter(d => d > d0).length; const to = D && D.events && D.events.to;
  return { behind: D && D.asOf ? after(D.asOf) : 0, eventsBehind: to ? after(to) : null, eventsTo: to || null, stale: !!to && after(to) >= 2 }; }
if (typeof module === 'object' && module.exports) { module.exports = { FRESH, freshTrades, listAge }; return; }   // the tests read the rule; everything below needs a page
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sg = (x, d, suf) => x == null ? '—' : (x > 0 ? '+' : '') + Number(x).toFixed(d) + (suf || '');
const chg = (x, d, suf) => x == null ? '—' : `<span class="chg ${x > 0 ? 'up' : x < 0 ? 'down' : ''}">${sg(x, d, suf)}</span>`;
const d2 = x => Number(x).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** `live` = { fresh, latest, behind } once the last snapshots are in: the tagged trades, the day they were read on, and how many sessions the trade list is behind that day. */
function render(D, live) {
  const card = $('driftCard'); if (!card) return; const body = $('driftBody'), sub = $('driftSub'); const f = D.forward || { n: 0 };
  const fresh = (live && live.fresh) || {}; const all = (D.seasons || []).flatMap(S => S.trades || []); const buys = all.filter(t => fresh[t.sym + '|' + t.R]); const hold = (D.rule && D.rule.hold) || 20;
  const buyTip = t => { const b = fresh[t.sym + '|' + t.R]; return `Session ${b.bar + 1} of ${hold} since the rule bought at ${d2(t.entry)}; last close ${d2(b.close)} (${sg(b.over, 1, '%')} against that entry), stop ${d2(t.stop)}. A later entry than the open after the results day is not what the ten-year test measured.`; };
  const share = n => (n ? Math.round(n * 100) : 0) + '%';
  sub.innerHTML = `paper reading, no orders · rule frozen <b>${esc(D.frozen)}</b> · data to ${esc(D.asOf)}${D.events && D.events.to ? ` · results read to ${esc(D.events.to)}` : ''} · ${f.n ? `<b>${f.n}</b> forward trade${f.n === 1 ? '' : 's'}, ${f.starred} ★` : 'no forward trade yet'}${buys.length ? ` · <b>${buys.length}</b> to buy if you can` : ''}`;
  const p = D.primary || {}, v = D.verdict || {};
  let html = `<div class="note" style="margin-bottom:12px">Ten-year test of the rule: <b>${esc(String(v.result || '').toUpperCase())} by the letter</b> — ${sg(p.expectancy, 3, 'R')} a trade over ${p.n} trades, but only ${sg(p.meanExcess, 2, '%')} ahead of the NIFTY 50 per trade, and the four-slot version a desk could actually run made ${sg(D.desk && D.desk.expectancy, 3, 'R')}. So the rule is <b>watched, not traded</b>: it was fixed on ${esc(D.frozen)} and each results season is read afterwards. `
    + (f.n ? `Since then: <b>${f.n}</b> trades (${f.open} open), ${sg(f.expectancy, 3, 'R')} a trade, ${sg(f.meanExcess, 2, '%')} against the index; ${f.starred} starred (${share(f.starred / f.n)}, against ${(D.recordShare * 100).toFixed(1)}% on the record). One season is about 60 trades — a record, not a verdict.`
      : `No trade has a results day after the freeze yet; the first season to read is January–February 2027.`)
    + ` <b>★ showing promise</b> = at least +${D.starR}R and ahead of the NIFTY 50 over the same days; ${(D.recordShare * 100).toFixed(1)}% of trades on the ten-year record earned it, so a star describes — it is not a signal. ${p.openAtEnd ? `${p.openAtEnd} trades are still open and can change.` : ''} Full tables: <code>${esc(D.report || 'reports/')}</code>${D.reportAsOf && D.reportAsOf !== D.asOf ? ` (written at the close of ${esc(D.reportAsOf)}; the figures here are the same run at the close of ${esc(D.asOf)}, rebuilt by the daily job)` : ''}.</div>`;
  // The owner's tag (1 Dec 2026): which trades carry it today, or why none does.
  if (live) { const newest = all.reduce((p, t) => (t.entryDate > p ? t.entryDate : p), '');
    html += `<div class="note ${buys.length ? 'up' : ''}" style="margin-bottom:12px"><b>Buy if you can${buys.length ? ` (${buys.length})` : ''}</b> — at the close of ${esc(live.latest)}: `
      + (buys.length ? buys.map(t => { const b = fresh[t.sym + '|' + t.R]; return `<b>${esc(t.sym)}</b> <span class="muted">session ${b.bar + 1} of ${hold} · last ${d2(b.close)} · entry ${d2(t.entry)} · stop ${d2(t.stop)}</span>`; }).join(' · ') + '. '
        : `none. ${newest ? `The newest entry on file is ${esc(newest)}. ` : ''}${live.behind >= FRESH.sessions ? `The trade list was built on data to ${esc(D.asOf)}, ${live.behind} sessions back, so nothing on it can be inside the window: the daily job rebuilds it after each snapshot (its log says why not), and from home it is the results-dates top-up and <code>npm run backtest:pead</code> (BACKFILL.md, “Results dates”). ` : ''}`)
      + (live.stale ? `<b>The results list was last read on ${esc(live.eventsTo)}</b>, ${live.eventsBehind} sessions back: a result published since is not on this list yet, so a trade it would have opened is missing here. The daily job’s top-up has not got through since (its log says why); from home, <code>node scripts/results-dates.mjs</code> then <code>npm run backtest:pead</code> (BACKFILL.md, “Results dates — the top-up”). ` : '')
      + `The tag marks a trade in the <b>first ${FRESH.sessions} sessions</b> after the rule bought, with no low since at the stop and a last close above the stop and at most ${(FRESH.above * 100).toFixed(0)}% over the rule’s entry — its own limit for a gap. It is the owner’s marker, not the rule’s: the test bought at the open after the results day, and the rule itself stays watched, not traded.</div>`; }
  for (const S of (D.seasons || []).slice().reverse()) { const a = S.all;
    html += `<div class="drift-season"><b>${esc(S.label)}</b> <span class="muted">· ${a.n} trades (${S.forward.n} forward, ${S.seen.n} seen before the freeze; ${a.open} open) · ${sg(a.expectancy, 3, 'R')} a trade · ${sg(a.meanExcess, 2, '%')} vs the index · ${a.starred} ★</span></div>`
      + `<div class="tbl-wrap"><table class="drift-tbl"><thead><tr><th></th><th>Stock</th><th>Results day</th><th class="r">Jump</th><th>Bought</th><th class="r">Entry</th><th class="r">Stop</th><th>Status</th><th class="r">Return</th><th class="r">R</th><th class="r">vs Nifty</th><th>Desk</th><th>When</th></tr></thead><tbody>`
      + S.trades.map(t => `<tr class="${t.promise ? 'star' : ''}"><td class="starcell">${t.promise ? '<span class="tag star" title="Showing promise: at least +1R and ahead of the NIFTY 50 over the same days">★ promise</span>' : ''}</td><td><span class="sym">${esc(t.sym)}</span>${fresh[t.sym + '|' + t.R] ? ` <span class="tag buy" title="${esc(buyTip(t))}">buy if you can</span>` : ''}</td><td class="num">${esc(t.R)}</td><td class="num r">${sg(t.retR, 1, '%')}</td><td class="num">${esc(t.entryDate)}</td><td class="num r">${esc(t.entry)}</td><td class="num r">${esc(t.stop)}</td><td>${t.open ? `<span class="tag open">open · ${t.bars} bars</span>` : esc(t.reason) + ' <span class="num muted">' + esc(t.exitDate) + '</span>'}</td><td class="num r">${chg(t.ret, 1, '%')}</td><td class="num r">${chg(t.Rm, 2, 'R')}</td><td class="num r">${chg(t.excess, 1, '%')}</td><td>${t.desk ? '<span class="tag" title="The four-slot, one-per-sector version of the rule would have taken this trade">desk</span>' : ''}</td><td>${t.forward ? '<span class="tag fwd" title="Results day after the rule was frozen: forward evidence">forward</span>' : '<span class="muted small" title="Results day before the rule was frozen: already seen, context only">seen</span>'}</td></tr>`).join('')
      + `</tbody></table></div>`; }
  if (!(D.seasons || []).length) html += `<div class="empty">No trade with a results day on or after ${esc(D.showFrom)}.</div>`;
  body.innerHTML = html; card.hidden = false;
}
const J = u => fetch(u, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
J('data/results/drift.json').then(async D => { if (!D || !D.seasons) return; render(D, null);   // the record at once; the tag when the last snapshots are in
  const idx = await J('data/index.json'); const dates = idx && Array.isArray(idx.dates) ? idx.dates.slice().sort() : []; if (!dates.length) return;
  const need = dates.slice(-FRESH.sessions); const docs = await Promise.all(need.map(d => J(`data/snapshots/${d}.json`))); const E = window.SwingEngine; const byDate = {};
  need.forEach((d, k) => { const s = docs[k]; if (!s || !s.rows) return; const o = {}; for (const [sym, a] of Object.entries(s.rows)) o[sym] = E && E.rowObj ? E.rowObj(sym, a) : { low: a[2], ltp: a[4] }; byDate[d] = o; });
  render(D, Object.assign({ fresh: freshTrades(D, dates, d => byDate[d] || null), latest: dates[dates.length - 1] }, listAge(D, dates)));
});
const openIt = () => { if (location.hash === '#driftCard') { const d = $('driftCard'); if (d && 'open' in d) d.open = true; } }; openIt(); window.addEventListener('hashchange', openIt);
})();
