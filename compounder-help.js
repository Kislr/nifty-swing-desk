/* US Compounder — the plain-words explanation behind every "?" and every underlined label on compounder.html (27 Dec 2026, owner's
 * request: "just like the nifty swing desk, can we have mouse-over layman explanation of everything on the dashboard").
 * For someone seeing the page for the first time, possibly new to investing. One entry per thing on the page, keyed by its
 * data-help attribute. The page's own script only puts the keys on; this file holds the words and the popup.
 *
 * Behaviour, the desk's (help.js): the popup opens on hover or keyboard focus and closes when the pointer leaves; a click or tap on
 * a "?" pins it open until the "?" is clicked again, the × is pressed, Esc is pressed, or anything outside is clicked. On a phone,
 * which has no hover, a tap on an underlined label does the same. Unlike the
 * desk's file this one listens on the document, because most of this page is drawn after its data arrives. No dependencies; if this
 * file fails to load the page works as before and the "?" buttons do nothing.
 *
 * Writing rule, the desk's: no jargon without its meaning in the same sentence, no numbers that will go stale (the page carries
 * those), and never a word that reads as a recommendation — this screen failed its test, and the page is a record, not a list to buy from. */
(() => {
'use strict';
const HELP = {
  // ---- the page and its header ----
  page: { title: 'US Compounder — what this page is',
    what: 'A research page about one idea: that US companies which earn a lot on the money invested in them, keep growing, turn their profits into cash and carry little debt will fall less than the market when it falls. A fixed, written screen picks such companies, and the idea was tested on eleven years of past prices.',
    use: 'Read it as the record of an experiment. The test came out as a fail, and the page says so first. It also follows the same screen forward on paper, with no money, to see what it does in years it has not seen. Nothing here is advice to buy or sell.',
    more: 'It is a separate page from the Nifty Swing Desk: a different market, a different currency, its own data. The link in the corner goes back.' },
  pillTest: { title: 'Test: failed',
    what: 'The screen was tested once on past data under rules written down beforehand. It did not clear all of them, so by its own rule it failed. The date is the day the test was run.' },
  pillPaper: { title: 'Paper record',
    what: 'Whether the forward record has started, and how many quarterly groups of companies (cohorts) it holds so far. "On paper" means nothing is actually bought.' },
  pillAsOf: { title: 'Prices to',
    what: 'The last trading day whose closing prices the page has. The list and the record are only as fresh as this date.' },

  // ---- the verdict ----
  verdict: { title: 'This screen failed its test',
    what: 'Before the test was run, three bars were written down. All three had to be cleared, counted two ways (the "verdict row" and a harsher "pessimistic row"). The screen cleared two and missed one by a very small margin on the verdict row. The rule said a miss is a fail.',
    use: 'The three boxes show each bar: what was measured, what was needed, and whether it passed. A near miss is still a miss — moving the bar after seeing the result would make the test worthless.' },
  bar1: { title: 'Bar 1 — the largest fall',
    what: 'The worst drop from a high point to the following low over the whole test, for the screen\'s companies and for the market they are drawn from. The screen\'s worst drop had to be no more than four-fifths of the market\'s.',
    use: 'This is the heart of the idea: do these companies lose less in the worst stretch? The ratio is the screen\'s fall divided by the market\'s; lower is better.' },
  bar2: { title: 'Bar 2 — each large fall',
    what: 'Every time the market fell by 15% or more, did the screen\'s companies fall by less? They had to do so in at least three of every four such falls.',
    use: 'It checks that falling less is a habit, not one lucky episode.' },
  bar3: { title: 'Bar 3 — not just less risk',
    what: 'A portfolio can fall less simply by earning less. This bar asks for more: a better return for each unit of ups and downs (the Sharpe ratio), and a yearly return no more than one point below the market\'s.',
    use: 'It guards against a screen that is only a slower, sleepier version of the market.' },
  pessimistic: { title: 'Pessimistic row',
    what: 'The same sums, counted harshly: every company that left the stock exchange for a reason other than being bought out is treated as a total loss.',
    use: 'If a result only holds when such exits are counted kindly, it is fragile. The two rows are shown side by side so you can see how much it matters.' },
  robustness: { title: 'Shifting a threshold',
    what: 'The screen uses a few cut-off numbers. Each was moved up and down by a fifth, one at a time, and the test repeated, to see whether the result depends on the exact numbers chosen.',
    use: 'A result that flips when a cut-off moves a little is not a sturdy one.' },

  // ---- the paper record ----
  paper: { title: 'Paper record',
    what: 'From January 2027, on the first trading day of each quarter, the screen\'s top companies are "bought" on paper and held for twelve months, alongside the whole group they were picked from. No money is involved; the page just keeps score each week.',
    use: 'It shows what the screen does in years it was not tested on, which is the only truly new evidence there can be. It cannot be read early: nothing counts until the first group has been held a full year and the market has had a fall of 15% or more.',
    more: 'Entries are never back-dated. A group for a past quarter would only contain companies that still exist today, which flatters the result. The rules are in compounder/PAPER.md.' },
  reading: { title: 'Not a reading yet',
    what: 'The figures are shown every week, but they do not count as a result until two things have happened: the first group has been held twelve months, and the market has fallen 15% or more at some point. The idea is about falls; a calm year says nothing about it.' },
  growth100: { title: 'Growth of 100',
    what: 'What 100 put in at the start would be worth at each month end. All lines start at 100, so you can compare them directly: a line at 130 is up 30%.',
    use: 'Move the pointer across the chart to read each month. The gaps between the lines matter more than their height, and the depth of the dips matters most.',
    more: 'The two portfolios hold four quarterly groups at a time, a quarter of the money in each. Until four groups exist, part of the money sits idle, so their lines move less than the index at first.' },
  sTop: { title: 'Top decile',
    what: 'The screen\'s choice: the first tenth of the band. Companies that pass every check come first, ordered by how much they earn on the money invested in them.' },
  sBand: { title: 'Equal-weight band (the benchmark)',
    what: 'The whole group the screen picks from — every qualifying mid-sized US company, each given the same weight. It is the fair comparison: did picking the top tenth beat simply holding all of them?' },
  sIndex: { title: 'Russell 2000',
    what: 'A well-known index of about two thousand smaller US companies. It is shown because it is something a person could actually buy through a fund; the band is not.' },
  cohorts: { title: 'Cohorts',
    what: 'A cohort is one quarter\'s group of companies, bought on the same day and held for twelve months. Each row is one cohort and how it has done so far.',
    use: 'Compare the top decile\'s return with the band\'s in the same row. One row means little; the pattern across many rows, and above all in bad markets, is what the record is for.' },
  cBought: { title: 'Bought', what: 'The day the cohort was bought on paper: the first trading day of a quarter, at that day\'s closing prices.' },
  cSold: { title: 'Sold', what: 'The day the cohort is sold, twelve months after it was bought. "Held" means that day has not come yet.' },
  cTop: { title: 'Top decile (count)', what: 'How many companies the screen chose in this cohort.' },
  cBand: { title: 'Band (count)', what: 'How many companies were in the whole group the screen chose from.' },
  cTopRet: { title: 'Top decile, so far', what: 'The return on the screen\'s companies since they were bought, dividends included, after trading costs.' },
  cBandRet: { title: 'Band, so far', what: 'The return on the whole group over the same days, counted the same way. This is the number the top decile is measured against.' },
  cIndex: { title: 'Russell 2000', what: 'What the index of smaller US companies did over the same days, for scale. It does not include dividends.' },
  cEnded: { title: 'Series ended',
    what: 'Companies whose shares stopped trading during the year — usually because they were bought by another company, sometimes because they failed. Each is closed at its last price. "To classify" means nobody has yet looked up which it was, so it is counted cautiously until then.' },

  // ---- today's list ----
  list: { title: 'What the screen ranks first today',
    what: 'The first tenth of the band as of the last close: the companies the frozen screen puts at the top right now.',
    use: 'Use it to see what kind of company the screen favours, and to look any of them up — each ticker opens the company\'s own annual reports at the US regulator. It is not a list to buy from: the screen that makes it failed its test.',
    more: 'Click a column title to sort by it; type in the box to filter. The paper record does not buy this list — it buys only on the first trading day of a quarter.' },
  colRank: { title: '# — rank', what: 'The company\'s place in the screen\'s order. Companies that pass all the checks come first; among those, the higher the return on capital, the higher the place.' },
  colTicker: { title: 'Ticker', what: 'The short code the shares trade under. Clicking it opens the company\'s annual reports on SEC EDGAR, the US regulator\'s public filing site.' },
  colName: { title: 'Company', what: 'The company\'s name as registered with the US regulator.' },
  colIndustry: { title: 'Industry', what: 'The line of business the company reports itself under. Banks, insurers and other financial companies are left out of the screen altogether, because their accounts work differently.' },
  colRoce: { title: 'ROCE, 3-year average',
    what: 'Return on capital employed: the profit from running the business, as a percentage of the money tied up in it, averaged over three years. A company earning 20 on every 100 invested has a ROCE of 20%.',
    use: 'It is the screen\'s main yardstick of quality — a high figure kept up for years suggests the business has something competitors cannot easily copy. It says nothing about whether the share price is cheap or dear.' },
  colGrowth: { title: 'Revenue growth a year', what: 'How fast sales have grown each year on average over the last five years. The screen wants growth, because a good business that is shrinking does not compound.' },
  colShares: { title: 'Shares, 5 years', what: 'How much the number of shares has changed in five years. A plus means the company issued more shares, which spreads the same business over more owners; a minus means it bought shares back. The screen wants growth that was not paid for by issuing shares.' },
  colCash: { title: 'Cash ÷ earnings', what: 'Cash that actually came in from the business, divided by the profit it reported, over three years. Around 1 or above means the profits are backed by real cash; well below 1 means the profit is partly on paper.' },
  colDebt: { title: 'Net debt ÷ EBITDA', what: 'What the company owes, less the cash it holds, compared with about a year of its operating earnings. It is roughly how many years of earnings it would take to pay off the debt. "Net cash" means it holds more cash than it owes.' },
  colValue: { title: 'Value, $M', what: 'What the whole company is worth on the stock market, in millions of dollars: the share price times the number of shares. The screen looks only at mid-sized companies, the "band".' },
  colGates: { title: 'Gates', what: 'How many of the screen\'s three pass-or-fail checks the company clears: growing revenue without issuing shares, profits backed by cash, and modest debt.' },
  colLatest: { title: 'Latest year', what: 'The end of the most recent financial year the figures come from. Annual reports arrive a couple of months after the year ends, so the figures can be some months old.' },

  // ---- the test ----
  test: { title: 'The test, 2015 to 2025',
    what: 'How the test was run. On the first trading day of every quarter the screen was applied using only what was known on that day, its top tenth was "bought" and held for twelve months, and the same was done for the whole band. Companies that later went bust or were taken over were kept in, as they would have been in real life.',
    use: 'The chart shows how each portfolio grew; the tables show the whole period and each large fall. This is the evidence the verdict at the top rests on.',
    more: 'Past results do not tell you what will happen next, and this one was a fail. The numbers shown are whole-portfolio results; the test\'s price data came from a licensed source and is not published here.' },
  wReturn: { title: 'Return a year', what: 'The average yearly growth over the whole period, with each year\'s gain building on the last (compounding).' },
  wFall: { title: 'Largest fall', what: 'The biggest drop from a high point to the low that followed, at any time in the period. It is the worst an investor would have sat through.' },
  wSharpe: { title: 'Sharpe', what: 'Return compared with bumpiness: how much was earned for each unit of ups and downs along the way. Higher means a smoother ride for the same gain.' },
  wTotal: { title: 'Total', what: 'The whole gain from the first day to the last, as a percentage.' },
  falls: { title: 'Each fall of 15% or more',
    what: 'Every stretch in which the band dropped 15% or more from a high to a low, and how far the screen\'s companies dropped between the same two dates.',
    use: '"Fell less" is what the idea predicts. Bar 2 needed it in at least three of every four falls.' },
};
if (typeof module !== 'undefined' && module.exports) module.exports = HELP;   // for the checks (scripts/test-compounder.mjs); a browser has no `module`
if (typeof document === 'undefined') return;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let pop = null, owner = null, pinned = false, hideT = null, showT = null;
const hoverable = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : { matches: true };
const target = n => (n && n.closest ? n.closest('[data-help]') : null);
const isBtn = t => t.matches('button.help');

function build() {
  pop = document.createElement('div'); pop.id = 'helppop'; pop.className = 'helppop'; pop.setAttribute('role', 'note'); pop.hidden = true;
  pop.addEventListener('mouseenter', () => clearTimeout(hideT)); pop.addEventListener('mouseleave', () => { if (!pinned) later(); });
  pop.addEventListener('click', e => { if (e.target.closest('.helppop-x')) { const b = owner; close(); if (b && b.focus) b.focus(); } });
  document.body.appendChild(pop);
}
function place(t) {
  const r = t.getBoundingClientRect(); const sx = window.scrollX, sy = window.scrollY; const vw = document.documentElement.clientWidth, vh = window.innerHeight; const m = 12;
  pop.style.left = '0px'; pop.style.top = '0px'; const w = pop.offsetWidth, h = pop.offsetHeight;
  let left = r.left + Math.min(r.width / 2, 60) - 28; left = Math.max(m, Math.min(left, vw - w - m));
  let top = r.bottom + 8; const above = r.top - 8 - h; if (top + h > vh - m && above > m) top = above;   // flip above when there is no room below
  pop.style.left = (left + sx) + 'px'; pop.style.top = (top + sy) + 'px';
}
function open(t, pin) {
  const h = HELP[t.dataset.help]; if (!h) return; if (!pop) build(); clearTimeout(hideT);
  if (owner && owner !== t && isBtn(owner)) owner.setAttribute('aria-expanded', 'false');
  owner = t; pinned = !!pin;
  pop.innerHTML = `<button type="button" class="helppop-x" aria-label="Close">×</button><h3 id="helppop-t">${esc(h.title)}</h3>` +
    `<p><span class="helppop-l">What this is</span>${esc(h.what)}</p>` + (h.use ? `<p><span class="helppop-l">What you can do with it</span>${esc(h.use)}</p>` : '') + (h.more ? `<p class="helppop-m">${esc(h.more)}</p>` : '');
  pop.classList.toggle('pinned', pinned); pop.hidden = false; if (isBtn(t)) t.setAttribute('aria-expanded', 'true'); t.setAttribute('aria-describedby', 'helppop'); place(t);
}
function close() { clearTimeout(hideT); clearTimeout(showT); if (owner) { if (isBtn(owner)) owner.setAttribute('aria-expanded', 'false'); owner.removeAttribute('aria-describedby'); } if (pop) pop.hidden = true; owner = null; pinned = false; }
function later() { clearTimeout(hideT); hideT = setTimeout(() => { if (!pinned) close(); }, 220); }

document.addEventListener('mouseover', e => { const t = target(e.target); if (!t || !hoverable.matches) return; if (owner === t) { clearTimeout(hideT); return; } if (pinned) return;
  clearTimeout(showT); showT = setTimeout(() => open(t, false), isBtn(t) ? 120 : 350); });   // a label waits a little longer than a "?", so the popup does not flicker as the pointer crosses a table's titles
document.addEventListener('mouseout', e => { const t = target(e.target); if (!t || (e.relatedTarget && t.contains(e.relatedTarget))) return; clearTimeout(showT); if (owner === t && !pinned) later(); });
document.addEventListener('focusin', e => { const t = target(e.target); if (t && !owner && e.target.matches(':focus-visible')) open(t, false); });
document.addEventListener('focusout', e => { const t = target(e.target); if (t && owner === t && !pinned) later(); });
document.addEventListener('click', e => { const b = e.target.closest ? e.target.closest('button.help[data-help]') : null;
  if (b) { e.preventDefault(); e.stopPropagation(); if (owner === b && pinned) close(); else open(b, true); return; }
  const t = target(e.target);   // a phone has no hover: there a tap on an underlined label opens its explanation (a column title still sorts as well)
  if (t && !hoverable.matches && !e.target.closest('a')) { if (owner === t) close(); else open(t, true); return; }
  if (owner && !e.target.closest('.helppop')) close(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && owner) { const b = owner; close(); if (b.focus && isBtn(b)) b.focus(); } });
window.addEventListener('resize', () => { if (owner) place(owner); });
})();
