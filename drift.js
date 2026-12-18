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
 * as a list with no new result on it — see listAge.
 *
 * 15 Dec 2026 (owner's request): every stock on the card says where it stands today — buy ASAP, still buyable, maybe, don't buy —
 * with the days since its results, and carries the same link to its NSE quote page as the other tables. The rule is `standing`,
 * below, written down first in reports/results-drift-standing-2026-12-15.md; scripts/backtest-pead.mjs applies it at the last close
 * and writes each trade's `now` into drift.json, so the page only draws it. "Buy ASAP" is the 1 Dec tag under its new name. The
 * labels are the owner's marker: the ten-year test never bought on a later day, and the frozen rule and its readings do not use them.
 *
 * 18 Dec 2026 (owner's request): each season's table opens on its green rows only — see `highlighted` — with a small button on the
 * season's line that shows every stock of that season and hides them again. It is apart from the card's own fold (the title), and
 * nothing is remembered between loads. */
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
/** Where a trade stands today (15 Dec 2026): the numbers of reports/results-drift-standing-2026-12-15.md. hold — the rule's 20 sessions;
 *  minLeft — sessions of them that must still be to come for "still buyable"; stall — sessions without a new closing high that count as
 *  slowing; look — the sessions the short return is measured over; rank — the momentum engine's line for keeping a holding (holdRank). */
const STAND = { hold: 20, minLeft: 5, stall: 3, look: 5, rank: 30 };
const LABELS = { asap: 'buy ASAP', buy: 'still buyable', maybe: 'maybe', no: 'don’t buy' };
/** The label of one stock on the list at the last close. `t` = its trade (entry, stop). `s` = { closes, lows: the stock's closes and
 *  lows from the entry day to the last close, both included; prior: its closes before the entry day, oldest first (for the
 *  five-session return in the first sessions); rank: its momentum rank today, or null }. Returns { label: 'asap' | 'buy' | 'maybe' |
 *  'no', why, k, left, over, sinceHigh, ret5, rank, close } — k sessions since the entry (the entry day is 0), left = hold − k, over =
 *  the last close against the entry in per cent — or null when a close is missing (nothing is assumed). Open or closed on the list
 *  makes no difference: the label is about the stock today. The first line that applies:
 *    1 close at or under the stop → no;  2 the first five sessions, the stop untouched, at most 3% over the entry → asap (the 1 Dec tag);
 *    3 at or under the entry and slowing → no;  4 above the entry, rallying, on the momentum list (rank ≤ 30) → buy, at any age;
 *    5 above the entry and on the list but slowing → maybe;  6 the 20 sessions over → no;  7 fewer than minLeft left and slowing → no;
 *    8 everything else → maybe, with what is missing.
 *  Slowing = no new closing high for `stall` sessions, or the last `look` sessions flat or down; rallying = not slowing. */
function standing(t, s, o) {
  if (!t) return null; o = Object.assign({}, STAND, o || {}); const fr = Object.assign({}, FRESH, o.fresh || {}); s = s || {};
  const c = Array.isArray(s.closes) ? s.closes : []; if (!c.length || !c.every(x => x > 0) || !(t.entry > 0) || !(t.stop > 0)) return null;
  const m = c.length - 1, close = c[m]; let hi = 0; for (let j = 1; j <= m; j++) if (c[j] >= c[hi]) hi = j;
  const all = (s.prior || []).concat(c); const b = all[all.length - 1 - o.look]; const ret5 = b > 0 ? +((close / b - 1) * 100).toFixed(2) : null; const rank = s.rank != null ? s.rank : null;
  const x = { k: m, left: o.hold - m, over: +((close / t.entry - 1) * 100).toFixed(2), sinceHigh: m - hi, ret5, rank, close }; const out = (label, why) => Object.assign({ label, why }, x);
  const slowing = x.sinceHigh >= o.stall || (ret5 != null && ret5 <= 0), above = close > t.entry, ranked = rank != null && rank <= o.rank, over = x.left <= 0, late = x.left < o.minLeft;
  if (close <= t.stop) return out('no', 'under the stop');
  if (m < fr.sessions && close <= t.entry * (1 + fr.above) && !(s.lows || []).some(l => l != null && l <= t.stop)) return out('asap', 'results just out');
  if (!above && slowing) return out('no', 'given back');
  if (above && !slowing && ranked) return out('buy', over ? 'on momentum, past the ' + o.hold + ' sessions' : 'rally with momentum');
  if (above && ranked) return out('maybe', 'slowing');
  if (over) return out('no', 'window over');
  if (late && slowing) return out('no', 'late and slowing');
  return out('maybe', slowing ? 'slowing' : !above ? 'under the entry' : late ? 'late' : 'no momentum behind it');
}
/** Calendar days from a results day (YYYY-MM-DD) to `nowMs`, both read as Indian dates. */
function daysSince(date, nowMs) { const t0 = Date.parse(date + 'T00:00:00Z'); if (!isFinite(t0)) return null; const ist = (nowMs == null ? Date.now() : nowMs) + 330 * 60000; return Math.max(0, Math.floor((ist - t0) / 86400000)); }
/** The rows a season's table opens on (18 Dec 2026, owner: "the default view is all the stocks highlighted in green"): a ★ row — the
 *  row the card tints green — and a stock whose Today label is one of the two that say it can be bought, buy ASAP or still buyable,
 *  starred or not, so that the short view never hides a stock the card's own Today line names as one to buy. `now` = where the stock
 *  stands (its label), or null. Every other row is behind the season's button. */
function highlighted(t, now) { return !!(t && (t.promise || (now && (now.label === 'asap' || now.label === 'buy')))); }
if (typeof module === 'object' && module.exports) { module.exports = { FRESH, freshTrades, listAge, STAND, LABELS, standing, daysSince, highlighted }; return; }   // the tests read the rule; everything below needs a page
/** What the labels were worth on the ten-year list, in one sentence for the card (reports/results-drift-standing-2026-12-15.md, section 2). */
const CHECK = 'Tried on the ten-year list on 15 Dec 2026 (77,491 stock-days of 1,920 trades, bought at the next open and held ten sessions): <b>the labels did not sort what came next</b> — still buyable +0.16% (−0.17% against the NIFTY 50), maybe +0.46% (+0.08%), don’t buy +0.40% (+0.01%), buy ASAP +0.44% (−0.07%), every stock-day +0.41% (+0.01%). They say where a stock stands, not what it will do.';
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sg = (x, d, suf) => x == null ? '—' : (x > 0 ? '+' : '') + Number(x).toFixed(d) + (suf || '');
const chg = (x, d, suf) => x == null ? '—' : `<span class="chg ${x > 0 ? 'up' : x < 0 ? 'down' : ''}">${sg(x, d, suf)}</span>`;
const d2 = x => Number(x).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** The same link out as every other table on the page (app.js, symLink): the stock's live quote on nseindia.com, in a new tab. */
const symLink = sym => `<a class="symlink" href="https://www.nseindia.com/get-quotes/equity?symbol=${encodeURIComponent(sym)}" target="_blank" rel="noopener" title="Live quote on nseindia.com">&#8599;</a>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** The seasons whose whole table is showing (18 Dec 2026) — by season label, set by the button on the season's line; empty on every load. */
const OPEN = {}; let LAST = null;
/** `live` = { fresh, latest, behind } once the last snapshots are in: the trades inside the first-five-sessions window at the last snapshot, the day they were read on, and how many sessions the trade list is behind that day. */
function render(D, live) {
  const card = $('driftCard'); if (!card) return; const body = $('driftBody'), sub = $('driftSub'); const f = D.forward || { n: 0 }; LAST = [D, live];
  const fresh = (live && live.fresh) || {}; const all = (D.seasons || []).flatMap(S => S.trades || []); const hold = STAND.hold; const key = t => t.sym + '|' + t.R;
  // Where a trade stands: the daily job's reading at the list's last close (t.now). The page's own reading of the last snapshots stands
  // in for "buy ASAP" when the file has no label yet (a list written before 15 Dec) or is behind the last snapshot.
  const st = t => { const b = fresh[key(t)]; if (b && (!t.now || (live && live.behind > 0))) return { label: 'asap', why: 'results just out', k: b.bar, left: hold - b.bar, over: b.over, close: b.close, rank: t.now ? t.now.rank : null, live: true }; return t.now || null; };
  const labelled = all.some(t => t.now); const asOf = (D.standing && D.standing.asOf) || D.asOf; const by = { asap: [], buy: [], maybe: [], no: [] }; for (const t of all) { const n = st(t); if (n && by[n.label]) by[n.label].push(t); }
  const days = t => daysSince(t.R); const sessions = t => (t.now && t.now.sinceR != null ? t.now.sinceR : null);
  const ago = t => { const d = days(t), n = sessions(t); return d == null ? '' : `${plural(d, 'day')} since the results day${n != null ? ` (${plural(n, 'session')} to the close of ${asOf})` : ''}`; };
  const tip = t => { const n = st(t); if (!n) return ''; const rk = n.rank != null ? `Momentum rank #${n.rank}${n.rank <= STAND.rank ? ', inside the top ' + STAND.rank : ''}.` : 'Not on the momentum list today.'; const L = [`${LABELS[n.label]} — ${n.why}.`, `Results day ${t.R}: ${ago(t)}.`];
    if (t.open && n.k != null) L.push(`Session ${n.k + 1} since the rule bought at ${d2(t.entry)} on ${t.entryDate}; ${n.left > 0 ? plural(n.left, 'session') + ' of its ' + hold + ' left' : 'its ' + hold + ' sessions are over'}. Stop ${d2(t.stop)}.`);
    else if (!t.open) L.push(`The rule bought at ${d2(t.entry)} on ${t.entryDate} and was out on ${t.exitDate} (${t.reason}).`);
    if (n.close != null) L.push(`Last close ${d2(n.close)}, ${sg(n.over, 1, '%')} against that entry.`);
    if (t.open && n.sinceHigh != null) L.push(`${n.sinceHigh === 0 ? 'The last close is the highest since the entry' : 'Highest close since the entry ' + plural(n.sinceHigh, 'session') + ' ago'}${n.ret5 != null ? '; last ' + STAND.look + ' sessions ' + sg(n.ret5, 1, '%') : ''}.`);
    L.push(rk, 'The owner’s marker, not the tested rule: the ten-year test bought at the open after the results day and on no later day.'); return L.join(' '); };
  const tag = t => { const n = st(t); if (!n) return labelled ? '<span class="muted small" title="A close is missing since the entry, so nothing is said">—</span>' : ''; const quiet = n.label === 'no' || n.label === 'maybe' ? ` <span class="st-why">${esc(n.why)}</span>` : ''; return `<span class="tag st st-${n.label}" title="${esc(tip(t))}">${esc(LABELS[n.label])}</span>${quiet}`; };
  const share = n => (n ? Math.round(n * 100) : 0) + '%';
  sub.innerHTML = `paper reading, no orders · rule frozen <b>${esc(D.frozen)}</b> · data to ${esc(D.asOf)}${D.events && D.events.to ? ` · results read to ${esc(D.events.to)}` : ''} · ${f.n ? `<b>${f.n}</b> forward trade${f.n === 1 ? '' : 's'}, ${f.starred} ★` : 'no forward trade yet'}${by.asap.length ? ` · <b>${by.asap.length}</b> to buy ASAP` : ''}${by.buy.length ? ` · <b>${by.buy.length}</b> still buyable` : ''}`;
  const p = D.primary || {}, v = D.verdict || {};
  let html = `<div class="note" style="margin-bottom:12px">Ten-year test of the rule: <b>${esc(String(v.result || '').toUpperCase())} by the letter</b> — ${sg(p.expectancy, 3, 'R')} a trade over ${p.n} trades, but only ${sg(p.meanExcess, 2, '%')} ahead of the NIFTY 50 per trade, and the four-slot version a desk could actually run made ${sg(D.desk && D.desk.expectancy, 3, 'R')}. So the rule is <b>watched, not traded</b>: it was fixed on ${esc(D.frozen)} and each results season is read afterwards. `
    + (f.n ? `Since then: <b>${f.n}</b> trades (${f.open} open), ${sg(f.expectancy, 3, 'R')} a trade, ${sg(f.meanExcess, 2, '%')} against the index; ${f.starred} starred (${share(f.starred / f.n)}, against ${(D.recordShare * 100).toFixed(1)}% on the record). One season is about 60 trades — a record, not a verdict.`
      : `No trade has a results day after the freeze yet; the first season to read is January–February 2027.`)
    + ` <b>★ showing promise</b> = at least +${D.starR}R and ahead of the NIFTY 50 over the same days; ${(D.recordShare * 100).toFixed(1)}% of trades on the ten-year record earned it, so a star describes how the rule’s trade has done — it does not say the stock can still be bought; the <b>Today</b> column does that. ${p.openAtEnd ? `${p.openAtEnd} trades are still open and can change.` : ''} Full tables: <code>${esc(D.report || 'reports/')}</code>${D.reportAsOf && D.reportAsOf !== D.asOf ? ` (written at the close of ${esc(D.reportAsOf)}; the figures here are the same run at the close of ${esc(D.asOf)}, rebuilt by the daily job)` : ''}.</div>`;
  // Where each stock stands today (15 Dec 2026, owner): the four labels, the stocks under each, and what the labels are worth.
  if (labelled || live) { const newest = all.reduce((p, t) => (t.entryDate > p ? t.entryDate : p), ''); const names = (L, why) => L.map(t => `<b>${esc(t.sym)}</b>${symLink(t.sym)}${why ? ` <span class="muted">${esc(st(t).why)}</span>` : ''}`).join(' · ');
    const noOpen = by.no.filter(t => t.open), noDone = by.no.length - noOpen.length; const group = (k, L, why) => `<span class="tag st st-${k}">${esc(LABELS[k])}</span> ${L.length ? names(L, why) : '<span class="muted">none</span>'}`;
    html += `<div class="note" style="margin-bottom:12px"><b>Today</b> — where each stock stands at the close of ${esc(labelled ? asOf : live.latest)}: ${group('asap', by.asap)}`
      + (labelled ? ` &nbsp; ${group('buy', by.buy)} &nbsp; ${group('maybe', by.maybe, true)} &nbsp; <span class="tag st st-no">${esc(LABELS.no)}</span> ${noOpen.length ? names(noOpen, true) + (noDone ? ' · ' : '') : ''}${noDone ? `<span class="muted">${noOpen.length ? 'and ' : ''}${noDone} whose trade on the list closed some time ago</span>` : noOpen.length ? '' : '<span class="muted">none</span>'}. ` : '. ')
      + (!by.asap.length && newest ? `The newest entry on file is ${esc(newest)}; the next results season is January–February 2027. ` : '')
      + (live && live.behind >= 1 && labelled ? `The labels were worked out at the close of ${esc(asOf)}; the last snapshot is ${esc(live.latest)}${live.behind >= FRESH.sessions ? `, ${live.behind} sessions later — the daily job rebuilds the list after each snapshot, and its log says why not` : ''}. ` : '')
      + (live && live.stale ? `<b>The results list was last read on ${esc(live.eventsTo)}</b>, ${live.eventsBehind} sessions back: a result published since is not on this list yet, so a trade it would have opened is missing here. The daily job’s top-up has not got through since (its log says why); from home, <code>node scripts/results-dates.mjs</code> then <code>npm run backtest:pead</code> (BACKFILL.md, “Results dates — the top-up”). ` : '')
      + (labelled ? `<b>Buy ASAP</b> = the first ${FRESH.sessions} sessions after the rule bought, stop untouched, last close at most ${(FRESH.above * 100).toFixed(0)}% over the rule’s entry. <b>Still buyable</b> = above the rule’s entry, still rallying (a new closing high inside the last ${STAND.stall} sessions and the last ${STAND.look} sessions up) and in the momentum engine’s top ${STAND.rank} — strong before the results too — however long ago the results were. <b>Maybe</b> = slowing with the momentum list behind it, or inside the ${hold} sessions with one thing missing; the label says which. <b>Don’t buy</b> = a close under the rule’s stop, the move given back, the ${hold} sessions over with no momentum behind it, or late and slowing. Hover over a label for the numbers; the figure beside each results day is the days since.${CHECK ? ' ' + CHECK : ''} These are the owner’s markers, not the tested rule and not advice: the ten-year test bought at the open after the results day and on no later day (<code>reports/results-drift-standing-2026-12-15.md</code>).`
        : `Buy ASAP is read from the last five snapshots; the other three labels appear with the daily job’s next run (or Actions → Daily NSE snapshot → Run workflow → <i>Results top-up only</i>). `) + `</div>`; }
  // Each season's table opens on its green rows (18 Dec 2026, owner): the ★ rows and any stock labelled buy ASAP or still buyable. The small
  // button on the season's line shows every stock of that season and hides them again (a second one under the open table saves the scroll
  // back up); a season with nothing to hide has no button. The card's own fold, in its title, is a different switch and is untouched.
  for (const S of (D.seasons || []).slice().reverse()) { const a = S.all; const rowsAll = S.trades || []; const hi = rowsAll.filter(t => highlighted(t, st(t))); const rest = rowsAll.length - hi.length; const all = !rest || !!OPEN[S.label]; const list = all ? rowsAll : hi;
    const btn = cls => rest ? `<button type="button" class="btn small drift-more${cls ? ' ' + cls : ''}" data-season="${esc(S.label)}" aria-expanded="${all}" title="${all ? 'Back to the highlighted rows of this season' : 'Every stock of this season, the ones not highlighted too'}">${all ? `Show the ${hi.length} highlighted only &#9652;` : `Show all ${rowsAll.length} &#9662;`}</button>` : '';
    html += `<div class="drift-season" data-season="${esc(S.label)}"><span><b>${esc(S.label)}</b> <span class="muted">· ${a.n} trades (${S.forward.n} forward, ${S.seen.n} seen before the freeze; ${a.open} open) · ${sg(a.expectancy, 3, 'R')} a trade · ${sg(a.meanExcess, 2, '%')} vs the index · ${a.starred} ★</span></span>${btn('')}</div>`
      + (rest && !all ? `<div class="muted small drift-count">${hi.length ? `Showing the ${plural(hi.length, 'highlighted stock')} of ${rowsAll.length}` : `No stock of this season is highlighted today; ${rowsAll.length} are behind the button`} — highlighted = a green ★ row, or a stock labelled buy ASAP or still buyable.</div>` : '')
      + (!list.length ? '' : `<div class="tbl-wrap"><table class="drift-tbl"><thead><tr><th></th><th>Stock</th><th title="Where the stock stands at the last close: buy ASAP, still buyable, maybe or don’t buy">Today</th><th>Results day</th><th class="r">Jump</th><th>Bought</th><th class="r">Entry</th><th class="r">Stop</th><th>Status</th><th class="r">Return</th><th class="r">R</th><th class="r">vs Nifty</th><th>Desk</th><th>When</th></tr></thead><tbody>`
      + list.map(t => `<tr class="${t.promise ? 'star' : ''}"><td class="starcell">${t.promise ? '<span class="tag star" title="Showing promise: the rule’s own trade is at least +1R and ahead of the NIFTY 50 over the same days. It says how the trade has done, not whether the stock can still be bought — see Today">★ promise</span>' : ''}</td><td><span class="sym">${esc(t.sym)}${symLink(t.sym)}</span></td><td class="st-cell">${tag(t)}</td><td class="num">${esc(t.R)}${days(t) == null ? '' : ` <span class="days" title="${esc(ago(t))}" tabindex="0">${days(t)}d</span>`}</td><td class="num r">${sg(t.retR, 1, '%')}</td><td class="num">${esc(t.entryDate)}</td><td class="num r">${esc(t.entry)}</td><td class="num r">${esc(t.stop)}</td><td>${t.open ? `<span class="tag open">open · ${t.bars} bars</span>` : esc(t.reason) + ' <span class="num muted">' + esc(t.exitDate) + '</span>'}</td><td class="num r">${chg(t.ret, 1, '%')}</td><td class="num r">${chg(t.Rm, 2, 'R')}</td><td class="num r">${chg(t.excess, 1, '%')}</td><td>${t.desk ? '<span class="tag" title="The four-slot, one-per-sector version of the rule would have taken this trade">desk</span>' : ''}</td><td>${t.forward ? '<span class="tag fwd" title="Results day after the rule was frozen: forward evidence">forward</span>' : '<span class="muted small" title="Results day before the rule was frozen: already seen, context only">seen</span>'}</td></tr>`).join('')
      + `</tbody></table></div>`) + (rest && all ? `<div class="drift-foot">${btn('')}</div>` : ''); }
  if (!(D.seasons || []).length) html += `<div class="empty">No trade with a results day on or after ${esc(D.showFrom)}.</div>`;
  body.innerHTML = html; card.hidden = false;
}
// The season buttons (18 Dec 2026): one listener on the card's body, since every render replaces the buttons. Hiding brings the season's
// line back into view, and the keyboard's place stays on that season's button.
document.addEventListener('click', e => { const b = e.target && e.target.closest ? e.target.closest('#driftBody .drift-more') : null; if (!b || !LAST) return; const k = b.dataset.season; OPEN[k] = !OPEN[k]; render(LAST[0], LAST[1]);
  const line = [...document.querySelectorAll('#driftBody .drift-season')].find(x => x.dataset.season === k); if (!line) return; if (!OPEN[k]) line.scrollIntoView({ block: 'nearest' }); const nb = line.querySelector('.drift-more'); if (nb) nb.focus({ preventScroll: true }); });
const J = u => fetch(u, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
J('data/results/drift.json').then(async D => { if (!D || !D.seasons) return; render(D, null);   // the record and the labels at once; the page's own reading of the last snapshots when they are in
  const idx = await J('data/index.json'); const dates = idx && Array.isArray(idx.dates) ? idx.dates.slice().sort() : []; if (!dates.length) return;
  const need = dates.slice(-FRESH.sessions); const docs = await Promise.all(need.map(d => J(`data/snapshots/${d}.json`))); const E = window.SwingEngine; const byDate = {};
  need.forEach((d, k) => { const s = docs[k]; if (!s || !s.rows) return; const o = {}; for (const [sym, a] of Object.entries(s.rows)) o[sym] = E && E.rowObj ? E.rowObj(sym, a) : { low: a[2], ltp: a[4] }; byDate[d] = o; });
  render(D, Object.assign({ fresh: freshTrades(D, dates, d => byDate[d] || null), latest: dates[dates.length - 1] }, listAge(D, dates)));
});
const openIt = () => { if (location.hash === '#driftCard') { const d = $('driftCard'); if (d && 'open' in d) d.open = true; } }; openIt(); window.addEventListener('hashchange', openIt);
})();
