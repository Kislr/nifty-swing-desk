# The compounder's third hypothesis, tested — 2026-12-26

Screen v0.3.0, frozen, on 44 quarterly cohorts, 2015-01-02 → 2025-10-01, each held twelve months (last exit 2026-10-01). The claim, the benchmark, the three conditions, the rows and the delisting convention are those of `reports/compounder-hypothesis-3-2026-11-23.md`, final before any price of a departed company was loaded; nothing here was chosen after a result was seen. Universe: every filer with five fiscal years filed and a 10-K in the previous 15 months — 3,152 store companies and the 1,675 that have left — priced from the survivor-complete store (2013-01-02 → 2026-12-24), inside the $300M–$10,000M band on the date and above the $3M-a-day floor: 1,146 companies a cohort on average, held equal-weight, are the benchmark; the top decile is 115. Costs: 25 basis points a side, on every portfolio alike. **Research aid, not investment advice.** No ticker, name or price of any share is in this report.

## Verdict: FAIL

| condition (bars fixed on 23 Nov 2026) | row 1 — the convention as written | pass | row 2 — every delisting that is not an acquisition a total loss | pass |
|---|---|---|---|---|
| **1 Drawdown** — the top decile's largest fall is no more than 80% of the benchmark's | 28.0% against 35.0%: 0.80 | **no** | 28.0% against 35.0%: 0.80 | yes |
| **2 Down episodes** — over each fall of the benchmark of 15% or more the top decile falls less, in three of every four | 4 of 4 (needs 3) | yes | 4 of 4 (needs 3) | yes |
| **3 Not just less risk** — Sharpe above the benchmark's, and annual return no more than 1.0 point below it | Sharpe 0.60 against 0.54; +9.9% a year against +9.3% (+0.6 pts) | yes | Sharpe 0.60 against 0.54; +9.9% a year against +9.3% (+0.6 pts) | yes |
| **all three** | | **no** | | yes |

Robustness — no single ±20% shift of a v0.3 threshold may turn a pass into a fail: rows 1 and 2 do not both pass, so there is no pass to hold; the table below is for the record.

A pass is all three conditions on both rows, robust to the shifts, and none of the four readings further down against it. **A result that misses a bar but moves the right way is a measurement, not a pass.** By the decision rule of the hypothesis file: on a pass the screen's top decile becomes a paper list for twelve months and no money goes on it before that reading; on a fail the screen is closed for good.

## Row 1 — the rolling portfolios, the convention as written

The last four cohorts held, a quarter of capital each, marked at 142 month ends, 2015-01-02 → 2026-10-01 (124 of them with four cohorts held: the first three quarters are part cash, and so is the last year, as the cohorts run off — for every portfolio alike).

| portfolio | total | a year | largest fall | Sharpe |
|---|---|---|---|---|
| **Top decile** (v0.3) | +202% | +9.9% | 28.0% | 0.60 |
| **Benchmark** — the equal-weight band | +184% | +9.3% | 35.0% | 0.54 |
| Quality list (for information) | +211% | +10.1% | 29.4% | 0.59 |
| Bottom decile (for information) | +148% | +8.0% | 48.9% | 0.42 |
| Control: top decile on gross profit ÷ assets (for information) | +106% | +6.4% | 40.5% | 0.39 |
| Russell 2000 — price index, held throughout, no cost: the thing one could buy | +134% | +7.5% | 33.8% | 0.46 |

## Row 2 — the same, every delisting that is not an acquisition a total loss

The last four cohorts held, a quarter of capital each, marked at 142 month ends, 2015-01-02 → 2026-10-01 (124 of them with four cohorts held: the first three quarters are part cash, and so is the last year, as the cohorts run off — for every portfolio alike).

| portfolio | total | a year | largest fall | Sharpe |
|---|---|---|---|---|
| **Top decile** (v0.3) | +202% | +9.9% | 28.0% | 0.60 |
| **Benchmark** — the equal-weight band | +183% | +9.3% | 35.0% | 0.54 |
| Quality list (for information) | +211% | +10.1% | 29.4% | 0.59 |
| Bottom decile (for information) | +144% | +7.9% | 49.0% | 0.42 |
| Control: top decile on gross profit ÷ assets (for information) | +106% | +6.3% | 40.6% | 0.39 |
| Russell 2000 — price index, held throughout, no cost: the thing one could buy | +134% | +7.5% | 33.8% | 0.46 |

## The down episodes

Each fall of the benchmark of 15% or more on its own monthly marks, from a high to the lowest mark before that high is regained. They are whatever the curve shows; none was chosen.

| row | from the high of | to the low of | benchmark | top decile | fell less |
|---|---|---|---|---|---|
| 1 | 2015-05-29 | 2016-01-29 | -15.6% | -8.8% | yes |
| 1 | 2018-08-31 | 2020-03-31 | -35.0% | -27.4% | yes |
| 1 | 2021-06-30 | 2022-09-30 | -24.7% | -18.2% | yes |
| 1 | 2024-11-29 | 2025-04-30 | -20.1% | -19.8% | yes |
| 2 | 2015-05-29 | 2016-01-29 | -15.7% | -8.8% | yes |
| 2 | 2018-08-31 | 2020-03-31 | -35.0% | -27.4% | yes |
| 2 | 2021-06-30 | 2022-09-30 | -24.7% | -18.2% | yes |
| 2 | 2024-11-29 | 2025-04-30 | -20.1% | -19.8% | yes |

## Row 3 — every enabled threshold ±20%, one at a time

The benchmark does not move with a threshold; only the top decile does. (The ROCE level is the rank in v0.3 and its threshold only draws the quality list, so shifting it leaves the top decile where it was.)

| threshold | as written | shifted to | drawdown ratio | episodes | Sharpe, top − benchmark | return, top − benchmark | row 1 — this is row 3 | row 2, for information |
|---|---|---|---|---|---|---|---|---|
| ROCE level | 12 | 9.6 | 0.80 | 4 of 4 | +0.07 | +0.6 pts | **no** | yes |
| ROCE level | 12 | 14.4 | 0.80 | 4 of 4 | +0.07 | +0.6 pts | **no** | yes |
| revenue CAGR | 10 | 8 | 0.79 | 4 of 4 | +0.09 | +1.2 pts | yes | yes |
| revenue CAGR | 10 | 12 | 0.80 | 4 of 4 | +0.07 | +0.6 pts | yes | yes |
| share-count growth | 10 | 8 | 0.80 | 4 of 4 | +0.09 | +1.0 pts | yes | yes |
| share-count growth | 10 | 12 | 0.79 | 4 of 4 | +0.08 | +0.8 pts | yes | yes |
| OCF / NI | 0.8 | 0.64 | 0.80 | 4 of 4 | +0.06 | +0.5 pts | yes | yes |
| OCF / NI | 0.8 | 0.96 | 0.80 | 4 of 4 | +0.08 | +0.9 pts | **no** | **no** |
| net debt / EBITDA | 2 | 1.6 | 0.79 | 4 of 4 | +0.08 | +0.6 pts | yes | yes |
| net debt / EBITDA | 2 | 2.4 | 0.82 | 3 of 4 | +0.06 | +0.5 pts | **no** | **no** |

## Beside the rows — without the prices the two sources dispute

Rows 1 and 2 again with 24 companies' holdings taken out of every portfolio and of the benchmark: the ones the cross-check left apart from the Yahoo store with no split, dividend or other action of Sharadar's to explain it (the list of 2026-12-26, beside the store). On row 1 they are 140 of the benchmark's company-cohorts and 12 of the top decile's. The deciles are not redrawn. This decides nothing; it says whether the verdict leans on a price that could not be confirmed.

| | drawdown ratio | episodes | Sharpe, top − benchmark | return, top − benchmark | passes |
|---|---|---|---|---|---|
| row 1 without them | 0.80 | 4 of 4 | +0.06 | +0.5 pts | **no** |
| row 2 without them | 0.80 | 4 of 4 | +0.07 | +0.6 pts | yes |

## The four readings that count against a pass

**One episode.** The top decile's fall less the benchmark's, episode by episode on row 1: +6.8 pts, +7.6 pts, +6.5 pts, +0.2 pts; the largest single advantage is 36% of all the advantage there is. 4 of 4 went the top decile's way.

**One sector.** Where the top decile's company-cohorts sit against the benchmark's, by SIC division, and the six two-digit groups where the two differ most:

| SIC division | top decile | benchmark |
|---|---|---|
| Manufacturing | 51.3% | 49.6% |
| Services | 20.3% | 20.6% |
| Transport, communications, utilities | 5.2% | 10.4% |
| Retail | 12.8% | 7.7% |
| Mining, oil and gas | 3.3% | 5.3% |
| Wholesale | 4.4% | 3.4% |
| Construction | 2.1% | 2.4% |
| Agriculture, forestry, fishing | 0.7% | 0.3% |
| not given | 0.0% | 0.2% |

| SIC group | top decile | benchmark | difference |
|---|---|---|---|
| 28 — chemicals and drugs | 10.3% | 14.9% | -4.6 pts |
| 49 — utilities | 0.4% | 4.5% | -4.2 pts |
| 34 — fabricated metal | 3.9% | 2.0% | +1.9 pts |
| 13 — oil and gas extraction | 2.4% | 4.1% | -1.8 pts |
| 36 — electronics | 8.5% | 6.8% | +1.7 pts |
| 37 — transport equipment | 5.0% | 3.6% | +1.4 pts |

**The convention.** Row 2 is the reading for it: row 1 does not pass.

**The control.** The top decile on gross profit ÷ total assets alone, same universe, same test: row 1 does not pass all three (drawdown ratio 1.16, 2 of 4 episodes, Sharpe 0.39 against 0.54, -2.9 pts a year against the benchmark); row 2 does not pass.  Of the ranked company-cohorts 23.1% have no gross-profit line and cannot be in the control's top decile.

## What the departed companies changed — for information

Rows 1 and 4 again with the filers that have left taken out of the universe (the benchmark is then the equal-weight band of today's survivors), priced from the same store so that only the universe differs.

| | largest fall, top / benchmark (ratio) | episodes | Sharpe, top / benchmark | a year, top / benchmark | all three |
|---|---|---|---|---|---|
| v0.3 top decile — whole universe, row 1 | 28.0% / 35.0% (0.80) | 4 of 4 | 0.60 / 0.54 | +9.9% / +9.3% | **no** |
| v0.3 top decile — survivors only, as written | 26.1% / 32.4% (0.80) | 4 of 4 | 0.66 / 0.59 | +11.0% / +10.4% | **no** |
| v0.3 top decile — survivors only, total loss | 26.1% / 32.4% (0.80) | 4 of 4 | 0.66 / 0.58 | +11.0% / +10.4% | **no** |
| control — whole universe, row 1 | 40.5% / 35.0% (1.16) | 2 of 4 | 0.39 / 0.54 | +6.4% / +9.3% | **no** |
| control — survivors only, as written | 40.2% / 32.4% (1.24) | 2 of 4 | 0.46 / 0.59 | +8.0% / +10.4% | **no** |

Of the benchmark's company-cohorts 28.9% are filers that have since left, on average (46.5% in the first cohort, 6.7% in the last).

## Holdings closed inside their year

Company-cohorts on row 1. What a closed holding leaves earns the benchmark's return for the rest of its year.

| how it ended | benchmark | share | top decile | share |
|---|---|---|---|---|
| acquired or merged — the last traded price | 2,628 | 5.2% | 133 | 2.6% |
| bankrupt or liquidated — less the haircut | 71 | 0.1% | 3 | 0.1% |
| delisted by the exchange — less the haircut | 2 | 0.0% | 0 | 0.0% |
| voluntary delisting — less the haircut | 8 | 0.0% | 0 | 0.0% |
| moved over the counter — the last price before the move, less the haircut | 76 | 0.2% | 0 | 0.0% |
| reason not given — less the haircut | 4 | 0.0% | 0 | 0.0% |
| held to the exit | 47,617 | 94.5% | 4,926 | 97.3% |

Closed at a dated event: 2,789 holdings; the series stopped more than 10 sessions before the exit and its event is dated later: 0; stopped with no event at all (closed as "reason not given"): 0. Filers priced through a series matched by name, not by CIK: 0.4% of the benchmark — of the filers the loader tied by name, 28 are on the vetted list and used, 42 are not and are left out; a filer tied by name was left out on 6 cohort dates because its series was priced for a filer tied by CIK, or for another filer not tied by CIK whose annual report was the newer. Filers priced through a tie — the series Sharadar files under another SEC number, the same listed company before it re-registered (`listing-ties.json`): 40 in the store, 1.0% of the benchmark. Filers left out on a date because their only priced series had already left its exchange: 8,840 company-cohorts.

## By cohort — twelve-month returns after costs, row 1

| bought | sold | active filers | priced | in the benchmark | of them departed | in the top decile | benchmark | top decile | bottom decile | quality list | control | Russell 2000 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2015-01-02 | 2015-12-31 | 2,065 | 1,882 | 1,115 | 519 | 112 | -7% | -1% | -21% | +6% | -7% | -5% |
| 2015-04-01 | 2016-03-31 | 2,331 | 2,059 | 1,196 | 561 | 120 | -12% | -4% | -27% | -8% | -9% | -11% |
| 2015-07-01 | 2016-06-30 | 2,312 | 2,047 | 1,179 | 545 | 118 | -8% | -3% | -18% | -9% | -11% | -8% |
| 2015-10-01 | 2016-09-30 | 2,348 | 2,052 | 1,110 | 491 | 111 | +17% | +12% | +16% | +9% | +7% | +14% |
| 2016-01-04 | 2017-01-03 | 2,351 | 2,043 | 1,093 | 481 | 110 | +23% | +19% | +25% | +19% | +14% | +23% |
| 2016-04-01 | 2017-03-31 | 2,483 | 2,139 | 1,159 | 504 | 116 | +22% | +14% | +39% | +12% | +11% | +24% |
| 2016-07-01 | 2017-06-30 | 2,369 | 2,063 | 1,118 | 471 | 112 | +19% | +14% | +18% | +11% | +8% | +22% |
| 2016-10-03 | 2017-10-03 | 2,373 | 2,036 | 1,106 | 457 | 111 | +19% | +12% | +7% | +8% | +6% | +21% |
| 2017-01-03 | 2018-01-03 | 2,375 | 2,023 | 1,106 | 439 | 111 | +17% | +16% | +12% | +15% | +16% | +14% |
| 2017-04-03 | 2018-04-03 | 2,536 | 2,155 | 1,161 | 478 | 117 | +11% | +20% | -1% | +17% | +19% | +10% |
| 2017-07-03 | 2018-07-03 | 2,411 | 2,100 | 1,131 | 456 | 114 | +17% | +23% | +16% | +25% | +32% | +16% |
| 2017-10-02 | 2018-10-02 | 2,398 | 2,088 | 1,110 | 433 | 111 | +14% | +24% | +22% | +24% | +28% | +10% |
| 2018-01-02 | 2019-01-02 | 2,392 | 2,071 | 1,085 | 419 | 109 | -13% | -7% | -20% | -12% | -3% | -13% |
| 2018-04-02 | 2019-04-02 | 2,579 | 2,241 | 1,195 | 457 | 120 | +7% | +10% | +5% | +6% | +16% | +4% |
| 2018-07-02 | 2019-07-02 | 2,487 | 2,195 | 1,198 | 453 | 120 | -4% | -1% | -10% | -9% | -2% | -6% |
| 2018-10-01 | 2019-10-01 | 2,482 | 2,181 | 1,141 | 415 | 115 | -10% | -6% | -22% | -9% | -13% | -11% |
| 2019-01-02 | 2020-01-02 | 2,482 | 2,154 | 1,141 | 386 | 115 | +24% | +27% | +17% | +27% | +12% | +23% |
| 2019-04-01 | 2020-03-31 | 2,610 | 2,252 | 1,179 | 394 | 118 | -28% | -23% | -40% | -17% | -36% | -26% |
| 2019-07-01 | 2020-06-30 | 2,529 | 2,218 | 1,147 | 379 | 115 | -5% | +3% | -12% | +4% | -2% | -8% |
| 2019-10-01 | 2020-09-30 | 2,514 | 2,192 | 1,117 | 347 | 112 | +10% | +11% | +15% | +10% | +15% | +1% |
| 2020-01-02 | 2020-12-31 | 2,518 | 2,164 | 1,110 | 338 | 111 | +22% | +25% | +37% | +26% | +31% | +18% |
| 2020-04-01 | 2021-04-01 | 2,629 | 2,251 | 1,113 | 294 | 112 | +135% | +112% | +186% | +116% | +143% | +110% |
| 2020-07-01 | 2021-07-01 | 2,531 | 2,214 | 1,125 | 305 | 113 | +76% | +56% | +99% | +54% | +76% | +63% |
| 2020-10-01 | 2021-10-01 | 2,523 | 2,199 | 1,081 | 299 | 109 | +62% | +43% | +69% | +38% | +69% | +46% |
| 2021-01-04 | 2022-01-04 | 2,523 | 2,190 | 1,110 | 312 | 111 | +28% | +28% | +24% | +31% | +30% | +17% |
| 2021-04-01 | 2022-04-01 | 2,658 | 2,313 | 1,261 | 358 | 127 | -2% | +2% | +6% | +1% | -11% | -7% |
| 2021-07-01 | 2022-07-01 | 2,563 | 2,283 | 1,208 | 330 | 121 | -23% | -15% | -25% | -16% | -34% | -26% |
| 2021-10-01 | 2022-09-30 | 2,551 | 2,272 | 1,146 | 290 | 115 | -22% | -18% | -24% | -21% | -34% | -26% |
| 2022-01-03 | 2023-01-03 | 2,554 | 2,254 | 1,093 | 257 | 110 | -17% | -15% | -16% | -18% | -27% | -23% |
| 2022-04-01 | 2023-03-31 | 2,696 | 2,386 | 1,181 | 284 | 119 | -9% | -0% | -14% | +3% | -14% | -14% |
| 2022-07-01 | 2023-06-30 | 2,592 | 2,341 | 1,154 | 245 | 116 | +15% | +21% | +15% | +28% | +14% | +9% |
| 2022-10-03 | 2023-10-03 | 2,595 | 2,328 | 1,105 | 217 | 111 | +7% | +10% | +8% | +17% | +10% | +1% |
| 2023-01-03 | 2024-01-03 | 2,593 | 2,306 | 1,097 | 208 | 110 | +14% | +19% | +22% | +25% | +17% | +12% |
| 2023-04-03 | 2024-04-02 | 2,744 | 2,434 | 1,158 | 215 | 116 | +15% | +22% | +10% | +26% | +14% | +15% |
| 2023-07-03 | 2024-07-02 | 2,651 | 2,401 | 1,140 | 199 | 114 | +5% | +10% | +2% | +8% | +1% | +7% |
| 2023-10-02 | 2024-10-01 | 2,648 | 2,381 | 1,094 | 175 | 110 | +21% | +20% | +24% | +14% | +15% | +25% |
| 2024-01-02 | 2024-12-31 | 2,648 | 2,352 | 1,092 | 162 | 110 | +7% | +5% | +11% | -0% | +5% | +11% |
| 2024-04-01 | 2025-04-01 | 2,903 | 2,576 | 1,222 | 184 | 123 | -11% | -8% | -7% | -3% | -4% | -4% |
| 2024-07-01 | 2025-07-01 | 2,785 | 2,532 | 1,187 | 163 | 119 | +4% | -0% | +6% | +8% | +10% | +8% |
| 2024-10-01 | 2025-10-01 | 2,785 | 2,523 | 1,135 | 145 | 114 | +10% | -1% | +22% | +6% | +10% | +11% |
| 2025-01-02 | 2026-01-02 | 2,787 | 2,494 | 1,153 | 133 | 116 | +11% | +1% | +22% | +2% | +0% | +12% |
| 2025-04-01 | 2026-04-01 | 3,018 | 2,692 | 1,221 | 119 | 123 | +31% | +22% | +23% | +28% | -0% | +25% |
| 2025-07-01 | 2026-07-01 | 2,916 | 2,651 | 1,211 | 97 | 122 | +42% | +25% | +35% | +40% | +10% | +37% |
| 2025-10-01 | 2026-10-01 | 2,904 | 2,632 | 1,222 | 82 | 123 | +18% | +12% | +4% | +10% | -5% | +15% |

## Readings this script takes — the owner's to change before the real run, not after

The hypothesis file fixes what is tested. It leaves these details of the arithmetic open; each is taken the same way for the top decile and the benchmark.

1. **Costs on a holding that is closed early.** 25 basis points when it is bought and 25 on what it is closed at — an acquisition too, since the convention closes it at what a holder could have sold for. What is left then earns the benchmark's return for the rest of the year at no further cost: it is a convention for idle money (the alternative was cash at zero), not a purchase.
2. **"Earns the benchmark's return"** is the return of the same cohort's benchmark — the equal-weight band bought on the same day — from the closing day to the exit. For the benchmark's own closed holdings that is the return of what the benchmark still holds, the day's close-outs included.
3. **An episode** runs from a high of the benchmark's monthly curve to its lowest mark before that high is regained, and counts when that fall is 15% or more; a fall still open when the window ends counts with its lowest mark so far. "Falls less" compares the two curves between those two marks. A window with no such fall would leave condition 2 not testable, and that is not a pass.
4. **The rolling portfolio** is a quarter of capital in each of the last four cohorts, brought back to a quarter each at every month end at no cost, as in the reports of 5 Nov; a quarter not yet bought earns nothing, so the first three quarters and the last year are part cash. A cohort is sold no later than the day the same quarter's next cohort is bought. Annual return is the curve's total over the calendar years it spans; Sharpe is the mean of the monthly returns over their standard deviation, times √12, no risk-free rate — `momentum.js`'s measure on monthly marks.
5. **Which series a filer is priced through**: the first of its series — tied by CIK before tied by name, the oldest first — with a close in the 10 sessions to the date, still trading on or after it, and with no closing event dated on or before it. A share that has already moved over the counter is not bought. A filer tied by name is used only if its SEC number is on the vetted list (`compounder/data/us/name-matches-vetted.json`; read 26 Dec 2026, before any result), up to the entry's end date where it has one, and not on a date its series is priced for a filer tied by CIK.
6. **When a holding is closed**: at the first closing event dated after the purchase and on or before the exit — at the last close on or before the event's day, or for a move over the counter the last close before it; and when a series stops more than 10 sessions before the exit with no such event, at its last close, by its next event if it has one and otherwise as "reason not given" at the haircut of the exchange it was last listed on.
7. **The control** ranks the same benchmark on gross profit ÷ total assets from the latest 10-K filed by the date (revenue less cost of revenue where no gross-profit line is tagged); a company without either cannot be in its top decile, which is the top tenth of the whole benchmark by count.
8. **Survivors only** takes the departed filers out of the universe and keeps the price source, so the two rows differ in the universe alone. How the two price sources differ for the companies both have is the cross-check's question (`scripts/compounder-sharadar-crosscheck.mjs`).

Reproduce: `node scripts/compounder-backtest-us.mjs --h3` (44 s here). The monthly curves and every cohort's counts and returns are in the .json beside this file; each cohort's members and close-outs are in `backtest-detail.json` beside the store, which stays out of the repository.

