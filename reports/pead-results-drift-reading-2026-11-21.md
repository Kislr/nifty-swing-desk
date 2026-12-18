# Results drift — how the paper season is read (written 21 Nov 2026, before the season exists)

Owner's decision, 21 Nov 2026 (fourteenth session), on audit item A1. On the complete results file the PEAD setup **passes by the letter** of the 13 Nov rule (`reports/pead-2026-11-19-adjusted-members.md`: +0.150R over 1,929 trades, excess over the NIFTY 50 positive in 7 of 10 years, largest year 39% of the R). The rule's consequence for a pass is a paper season for "Results drift", no orders. The owner takes that season **as a frozen re-run**: nothing is built into `engine.js`, the digest and the queue, the rule is fixed as it stands today, and after the next results season the same script is run again on the new events and the season's trades are read off. Trades that show promise are to be shown differently from the rest in the Results drift section. This file fixes what "frozen" and "showing promise" mean before any of those trades exists.

## Why a re-run and not a live setup

Read from the committed trade list (`reports/pead-2026-11-19-adjusted-members.json`), all on record before this decision:

- The pass is by 0.7 of a point and not yet final: 2023 supplies 113.9R of 290.0R, **39.3%** against the 40% cap, and 51 of the 1,929 trades were still open at the end of the data, marked at +26.5R together. If they give back 5.2R of that, 2023 is over the cap again.
- The mean 20-bar excess over the NIFTY 50 is +0.16%, with a t of 0.74: the R the row earns is mostly the market's own rise while the trades were open, not drift over it.
- 2020, 2021 and 2023 supply 279.7R of the 290.0R (96%); the other years make +0.007R a trade over 1,382 trades, and 2024–2026 make +0.03R over 563 with a mean excess of −0.35%.
- The desk row — four slots, one per sector, what the digest would actually print — is +0.067R over 334 trades with −0.37% excess. The hypothesis listed "a desk version far below the primary row" among the things that count against a pass.
- One season is about 55 to 65 trades. The standard deviation of a trade's R on the record is 1.39, so a season's mean carries a standard error of about 0.19R: a paper season cannot tell +0.15R from zero, whichever way it is run. The cheap way is therefore the right one.

## What is frozen

- **The rule**: `RULE` in `scripts/backtest-pead.mjs` as committed today — reaction-day return in the top decile of the trailing 90 days, volume ≥ 2× the 20-day mean, buy at the next open unless it gaps more than 3%, stop 2 × ATR(14) below the entry (floor 2%), out at the stop or at the close of the 20th bar, 30 bps round trip, that day's NIFTY 500 members. No parameter is changed between now and the reading; a change makes the season a new backtest, not a paper season.
- **The freeze date**: 21 Nov 2026. A trade is **forward** when its reaction day is after that date. Everything up to it — including the Sep-quarter 2026 season, whose trades were on the page on 19 Nov — has been seen and is context, not evidence.
- **The events**: `data/results/events.json`, topped up from home after the season with `node scripts/results-dates.mjs` (BACKFILL.md, "Results dates") — the same pull that closed the gap on 19 Nov.

## The Results drift section

`scripts/backtest-pead.mjs` writes it into every report from now on, and into `data/results/drift.json`: every primary-row trade with a reaction day on or after 1 Oct 2026, grouped by results season (the calendar quarter of the reaction day), each trade tagged *forward* or *seen before the freeze*, *open* or closed, and whether the four-slot desk row would have taken it.

**Showing promise (★)** — fixed here: a trade, open or closed, whose result at the reading is **at least +1R and ahead of the NIFTY 50 over the same bars** (R-multiple ≥ 1.0 and excess > 0). In words: it has moved at least the distance of its own stop in the right direction, and by more than the market did. Starred trades are listed first in their season, in bold, with the mark; the rest follow in date order, plain.

The mark describes; it does not select. On the ten-year record **23.6% of closed trades** carry it (443 of 1,878; their mean is +2.14R) — the right tail every 46%-winner rule has. A season in which about a quarter of the trades are starred is the record repeating itself, not news. An open trade can lose its star before it closes.

## The reading

1. **After 16 Dec 2026** — the 51 trades open on 19 Nov have closed (20 bars after the last entry, 17 Nov). Re-run `npm run backtest:pead` and read the three conditions of the 13 Nov rule on the completed list. If 2023 is back over 40%, the setup is a fail by the letter again, PEAD is closed as the rule says, and the paper season below is not owed. (Since 21 Nov `--to` ends the data, so this report will reproduce later — audit A3.)
2. **After 12 Apr 2027** — the Dec-quarter 2026 results season (reaction days in January and February 2027) has run its 20 bars. From home: the results-dates top-up; then `npm run backtest:pead` and `npm run backtest:pead-portfolio`. Read the forward season in the Results drift section: trades, expectancy in R, mean excess over the NIFTY 50, the starred share against 23.6%, and the desk row's trades among them.
3. **What the season can and cannot say.** It is a record, not a verdict: with a standard error near 0.19R it neither confirms nor refutes the ten-year row. It is appended; forward seasons accumulate in the same section. Building the setup into the engine stays the owner's call and stays out of reach of one season — the sensible moment to ask is when the forward trades number 150 or more (about three seasons) and their own expectancy, excess over the index and desk row can be read against the +0.1R bar without the years that made the record.

Nothing in this file changes `swingMode`, the digest or the queue. The 15 Nov portfolio verdict (fail on two of three conditions) stands.

## Later the same day — the trade list on the complete history

Everything above was written from the trade list of 19 Nov. That evening the ten weekend sessions were loaded (audit A18) and the study re-run (`reports/pead-2026-11-21-adjusted-members.md`); nothing in the rule, the freeze date or the mark changes, and the figures above stay as what was known when they were written. On the complete history:

- 1,926 trades, +0.152R; excess over the NIFTY 50 +0.15% a trade (t 0.68), positive in 7 of 10 years.
- **The largest year is now 2020, 104.6R of 292.9R — 35.7%** (2023: 35.6%). The pass by the letter is no longer within a point of the cap: the 44 trades still open are marked at +27.1R together and the cap is breached only if they give back 31.5R. Reading 1 above therefore asks whether *any* year is over 40% once they have closed.
- 2020, 2021 and 2023 supply 94% of the R; the other years make +0.012R a trade over 1,385 trades; 2024–2026 make +0.04R over 566 with a mean excess of −0.53%. The desk row is +0.064R over 340 trades.
- The mark's share on the record is unchanged: 444 of 1,882 closed trades, 23.6%.
- The Sep-quarter 2026 season: 63 trades, 44 open, +0.375R a trade, −6.6% against the index, 5 starred — all seen before the freeze.

The case for a re-run rather than a live setup is the same case with slightly different digits.

## 8 Dec 2026 — a dated change: one trade per stock and reaction day

Found 1 Dec, made 8 Dec on the owner's yes, before the first reading and before any forward trade exists. NSE lists some results twice and six trades of the list were the same trade counted twice (NILKAMAL 2019-08-07, ARE&M 2020-02-03, JSWSTEEL 2020-05-26, APOLLOHOSP 2020-11-13, METROBRAND 2023-05-24, AMBER 2026-11-13; +1.84R together). From today a stock is traded at most once on a reaction day. `RULE`, the freeze date, the mark and the ranking are untouched, so no other trade moves: 1,928 trades → 1,922, +0.156R before and after, the verdict and the largest year's share (35%) the same, the mark's share still 23.6%. `--keep-duplicates` reproduces the list as it was, byte for byte. Detail, and the stricter change that was tried and not kept: `reports/pead-duplicates-2026-12-08.md`.

The readings above are made on the list as it now stands. Reading 1 (after 16 Dec) is unchanged in what it asks.

## 18 Dec 2026 — reading 1, made

`npm run backtest:pead` on the history to the close of 17 Dec (2,508 days; events to 17 Dec, 96,101 on 2,833 symbols), the one-trade-per-stock list at NSE's official closes: `reports/pead-2026-12-18-adjusted-members.md`. Not one trade is open at the end of the data.

**The three conditions of the 13 Nov rule, on the finished list:**

| condition | bar | reading |
|---|---|---|
| expectancy of the primary row | at least +0.1R over 300 trades or more | **+0.156R over 1,920 trades** (profit factor 1.33, 46% winners) |
| mean 20-bar excess over the NIFTY 50 | positive in 6 or more of the years with 20 trades or more | **7 of 10** (+0.20% a trade over all) |
| no year over 40% of the total R | 40% | **2020: 104.2R of 299.7R, 34.8%**; 2023: 103.3R, 34.5% |

**The pass by the letter stands, and it is now final for this list:** no open trade is left to move a year's share. So the setup is not closed, and the paper season is owed as written — reading 2, after 12 Apr 2027.

**The trades that were open.** 44 were open on the list of 20 Nov (`pead-2026-11-23-adjusted-members`), marked at +27.1R together. Three of them are not trades at NSE's official closes (INTELLECT, MEDANTA, SUNDARMFIN — the three named in `reports/official-closes-2026-12-10.md`; marked +1.1R together). The other 41 all ran their 20 bars — none was stopped — and closed at **+29.5R** together, against +26.0R as they were marked on 20 Nov. The cap would have been breached only had they given back about 31R.

**What has not changed** — the reasons the rule is watched and not traded read as they did on 21 Nov: 2020, 2021 and 2023 supply 93% of the R; the other eight years make +0.015R a trade over 1,382 trades; 2024–2026 make +0.05R over 563 with a mean excess of −0.40%; the four-slot desk row is +0.093R over 340 trades, under the bar, with −0.16% against the index. The mark's share on the record is unchanged: 454 of 1,920 closed trades, 23.6%.

**The Sep-quarter 2026 season, closed** (reaction days October to December 2026; all 60 trades seen before the freeze — context, not evidence): +0.461R a trade and **−6.13% against the NIFTY 50** — the index rose faster than the trades did — 11 ★ (18%), the desk row took 7. No trade has a results day after the freeze; the first forward season is the Dec-quarter one, January and February 2027.

Nothing in the rule, the freeze date or the mark was touched. The Today labels on the site's card (15 Dec) are no part of this reading.

