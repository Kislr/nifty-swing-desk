# Risk-adjusted ranking on the US store — the short file (23 Dec 2026)

**Written 23 Dec 2026, before the Sharadar subscription exists, before any Sharadar file has been read and before the third hypothesis's result exists.** This is the "own short file" that the last section of `reports/compounder-hypothesis-3-2026-11-23.md` asks for: the universe, the rebalance calendar and the costs of the one reading the decision of 18 Nov left to `volAdjust`. The claim and the three conditions are that file's and are not touched here. The numbers and choices marked *(owner)* are the session's proposals; each is free to change until the day the Sharadar prices are loaded, and not after.

Research aid, not investment advice.

## Where this starts from

- **18 Nov 2026, on NSE — FAIL, 2 of 4** (`reports/momentum-volatility-hypotheses-2026-11-18.md`). Ranking by return per unit of volatility made 16.2% a year against 18.6% for the paper book's rules, with Sharpe 1.04 against 0.97, a largest fall of 25.1% against 27.3% and winners 49% against 46%. It failed the way it was expected to: return given up for a smoother path. The decision gave it one more reading, on the survivor-complete US store, with a test written for that claim.
- **23 Nov 2026** — the third hypothesis's file says which test: its three conditions, "with the momentum engine's rules and `volAdjust` on as the portfolio and the same rules with it off as the benchmark".
- Nothing of it is built. `scripts/compounder-h3.mjs` holds the three conditions, the episodes and the delisting convention as code; `momentum.js` has never been run on a US store.

## What is tested

**The rule, as fixed on 18 Nov:** `volAdjust: true` — the 126-bar return, skipping the last 21 bars, divided by the annualised standard deviation of daily returns over the same 126 bars. No parameter is added and none is tuned.

**Both sides run the engine's rules as they stand in `momentum.js`** — top 15, hold to rank 30, a 21-bar rebalance, the 20% trailing stop, the 200-day gate, not more than 20% off the 252-bar high, four per sector, `refill: 'close'`, `volScale: true` — reinvested (`compound: true`), as the NSE rows were. The portfolio and the benchmark differ in one switch.

## The universe

**On any day, the companies the third hypothesis's rolling benchmark holds that day** *(owner)*: a filer ranked on at least one of the last four cohort dates — five fiscal years filed, a 10-K in the last 15 months, priced, inside $300M–$10B and above the liquidity floor on that date — and not yet closed by the delisting convention. It is the market that file calls "the market it is drawn from", survivor-complete by the same construction, with no new definition and no new list.

- What that leaves out: a company with fewer than five fiscal years filed, so recent listings are not ranked. *The alternative: drop the five-year requirement, which needs market cap for filers the screen never ranks and is a larger build.*
- A share that rises past $10B or falls below $300M stays in the universe for up to a year after its last cohort date inside the band, so a winner is not sold for having won.
- **Liquidity:** the engine's own floor, at the US figure of `SCREEN.md`: average dollar volume of $3 million a day over 20 bars (`minTurnover: 3` on the store's `t`, which is in $ millions).
- **Sector, for the cap of four:** the two-digit SIC group of the filer *(owner)*. The universe file's 4,209 non-financial companies fall into 63 such groups, the largest — 28, chemicals and drugs — 19% of them. *The alternative, the ten SIC divisions, would put half of them under Manufacturing.*
- **Gate and volatility scaling:** the Russell 2000, as the store carries it — the gate index `SCREEN.md` names for the US.
- **Band fill:** nothing to do. The store has no trade-for-trade series, and the switch acts only where a series is on record.

## The rebalance calendar

- **The window:** the first trading day of January 2015 to the last trading day of December 2025 *(owner)*, so that no day's membership is more than a quarter old. Bars from January 2013 are the warm-up. *The alternative: on to October 2026, as the third hypothesis's last cohort runs, on a universe that takes in no new company after October 2025.*
- **Every 21 bars, from each of the 21 possible first days** *(owner)*. On NSE the paper book's rules made 12.7% to 21.3% a year across the 21 starts (`reports/momentum-fill-2026-11-25.md`): one start is one draw. The portfolio and the benchmark are compared start by start, each pair on the same calendar.

## Costs

**25 basis points a side** *(owner)* on every purchase and sale, both sides alike — the third hypothesis's figure, so the two tests on this store carry one cost (`costBps: 50`). *The alternative: the engine's NSE figure, 30 basis points a round trip.*

## A holding whose share stops trading

Closed on the day of its closing event by the convention of the third hypothesis's file and its addendum 3: acquired or merged at the last traded price, everything else at the last traded price less the haircut. It counts as a sale and pays the cost of one. The cash goes back to the book and the slot is filled, or not, by the engine's own rules. The pessimistic row: every closing that is not an acquisition is a total loss.

## The test

The three conditions of the third hypothesis's file, at its bars, read on month-end marks of the two reinvested equity curves by the functions of `scripts/compounder-h3.mjs`:

1. the portfolio's largest fall is no more than 80% of the benchmark's;
2. over each fall of the benchmark of 15% or more, the portfolio falls less, in at least three of every four episodes, rounded up;
3. the portfolio's Sharpe ratio is above the benchmark's and its annual return is no more than 1.0 point below.

**A pass is all three, on the main convention and on the pessimistic row, from at least 16 of the 21 starts** *(owner: three in four, rounded up, the fraction condition 2 already uses)*. A result that misses but moves the right way is a measurement, not a pass.

## Rows, fixed in advance

1. **The verdict row:** `volAdjust` on against off, main convention, 21 starts.
2. **The pessimistic row:** the same. The verdict must hold on both.

For information only: the Russell 2000 and the third hypothesis's equal-weight band over the same window; survivors only, to show what the departed companies changed; the by-year table; winners, stop-outs and closings by kind on each side.

## What is expected

**It is not expected to pass.** On NSE the largest fall was 92% of the benchmark's (the bar is 80%) and the return was 2.4 points lower (the bar allows 1.0). Expected here: winners up two to four points, stop-outs down, a largest fall between 85% and 100% of the benchmark's, a return one to three points lower, a Sharpe ratio level or a little higher. Conditions 1 and 3 are the likely fails; condition 2 may well pass.

## What would count against a reading even if it passes

- **One episode**, or **one sector**: said beside the verdict, as in the third hypothesis's file.
- **The convention:** a pass on row 1 that fails on row 2 is a fail.
- **The calendar:** a pass from 16 starts with the other five far behind is said in those words.
- **A higher win rate presented as the result.** It is the mechanism, not the pay-off.

## What this test can and cannot say

- The companies are new evidence: the rule has never been run on a US store. The years are not: 2015 to 2025 overlaps the NSE window, and the large falls of 2020 and 2022 were falls in both markets.
- The engine's numbers are NSE conventions. Both sides share them, so the comparison is fair; neither side is a tuned US strategy, and the benchmark's own return is not a finding.
- This file must be committed before the first Sharadar file is read, and the run is made after the third hypothesis's, not instead of it.

## Decision rule

**Pass:** nothing is switched on for money, and the twenty-one paper books are not touched. A paper book with `volAdjust: true` is started on NSE beside them, read by a rule written before it starts *(owner)* — the step the 18 Nov rule kept for a pass.

**Fail:** closed for good. `volAdjust` stays in the code, off. No further volatility variant on either store.

Either way the result is written into the README and `ROADMAP.md` the day it is read.

## Left to the build

Details of the arithmetic this file does not spell out — how a filer's series are joined into one bar history, how a closing event that falls on a rebalance day is ordered, what the first month's mark is — are listed for the owner when the script is built on made-up files, as the eight readings of 23 Dec were, to change before the real run and not after.
