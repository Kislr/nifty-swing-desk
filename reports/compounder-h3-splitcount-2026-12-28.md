# The test of 26 Dec 2026 — share counts stale after a split, counted

*Written 2026-12-28 by `scripts/compounder-splitcount.mjs`. README, known limit C1. Counts only: no return is computed here, and the verdict of 26 Dec stands whatever this says (owner, 27 Dec 2026, C0).*

**In one line:** of the test's 50,406 benchmark holdings, 513 (1.02%) were of a company with a split since its annual report; bringing the count up to the date takes 222 out of the band and brings 29 in — 0.50% of the holdings change. **That is below the 1% line: no corrected run is called for.**

## The fault

A market value is the close × the share count of the latest annual report. After a split dated later than that report the count is stale by the split's ratio: a forward split understates the value, a reverse split overstates it. The test of 26 Dec has this arithmetic.

## What was counted

| | benchmark | top decile |
|---|---:|---:|
| holdings in the test | 50,406 | 5,062 |
| of a company with a split since its report | 513 (1.02%) | 61 |
| — forward splits / reverse splits | 292 / 221 | |
| no longer in the band with the count brought up | 222 | 30 |
| brought into the band by it | 29 | |
| the top decile: out / in | | 42 / 19 (1.21%) |

**How the 1% line is read (written before the count):** on the holdings whose membership changes — those that leave plus those that enter, over the benchmark's holdings. A stale count that leaves a company inside the band changes nothing: the portfolios are equal-weight and the order is by gates and ROCE, not by size. The wider count, every holding of a company with a stale count, is the second row above.

## Which way a split's value runs — settled by the prices, not assumed

For every split of a series in the store, the unadjusted close of the day before ÷ that of the day was set against the row's value and against 1/value. **2,365 say the share count is multiplied by the value, 2 say divided**; 176 fit neither, 162 were too small to tell from a day's move, 2,563 had no price on the day. Used: **multiplied**. The actions file holds 13,520 split rows in 736,047.

## Is the correction right? — against the next annual report

One judgment per company and report: the report's own count, and that count times the splits on file up to the next annual report, each against the count that next report gives. **The corrected count is the closer in 238, the report's own in 32**; 15 have no later report to judge by.

The same cases, sorted three ways — to see what the ones the correction gets wrong have in common:

| size of the split | corrected closer | the report's own closer |
|---|---:|---:|
| under 10% | 17 | 2 |
| 10% to two for one | 91 | 2 |
| two for one or more | 130 | 28 |

| how soon after the report | corrected closer | the report's own closer |
|---|---:|---:|
| within 10 days of the report | 12 | 2 |
| 11 to 45 days | 34 | 4 |
| later | 192 | 26 |

| the count the report gave | corrected closer | the report's own closer |
|---|---:|---:|
| the cover-page count | 204 | 29 |
| the year's average diluted count | 34 | 3 |

## Cohort by cohort

| cohort | benchmark | stale | leave | enter | top decile | stale | out / in |
|---|---:|---:|---:|---:|---:|---:|---:|
| 2015-01-02 | 1,115 | 30 | 5 | 0 | 112 | 3 | 1 / 0 |
| 2015-04-01 | 1,196 | 7 | 2 | 0 | 120 | 0 | 0 / 0 |
| 2015-07-01 | 1,179 | 17 | 4 | 0 | 118 | 2 | 1 / 1 |
| 2015-10-01 | 1,110 | 20 | 6 | 1 | 111 | 1 | 1 / 1 |
| 2016-01-04 | 1,093 | 25 | 7 | 0 | 110 | 5 | 1 / 0 |
| 2016-04-01 | 1,159 | 3 | 0 | 0 | 116 | 1 | 0 / 0 |
| 2016-07-01 | 1,118 | 9 | 4 | 0 | 112 | 1 | 0 / 0 |
| 2016-10-03 | 1,106 | 15 | 6 | 0 | 111 | 1 | 1 / 0 |
| 2017-01-03 | 1,106 | 22 | 8 | 2 | 111 | 1 | 1 / 0 |
| 2017-04-03 | 1,161 | 4 | 3 | 0 | 117 | 0 | 1 / 0 |
| 2017-07-03 | 1,131 | 10 | 3 | 1 | 114 | 1 | 1 / 0 |
| 2017-10-02 | 1,110 | 14 | 5 | 1 | 111 | 0 | 0 / 0 |
| 2018-01-02 | 1,085 | 21 | 5 | 1 | 109 | 1 | 0 / 0 |
| 2018-04-02 | 1,195 | 8 | 4 | 0 | 120 | 0 | 0 / 0 |
| 2018-07-02 | 1,198 | 10 | 3 | 0 | 120 | 2 | 0 / 0 |
| 2018-10-01 | 1,141 | 10 | 5 | 1 | 115 | 2 | 1 / 0 |
| 2019-01-02 | 1,141 | 11 | 3 | 0 | 115 | 2 | 1 / 0 |
| 2019-04-01 | 1,179 | 5 | 2 | 0 | 118 | 0 | 0 / 0 |
| 2019-07-01 | 1,147 | 7 | 3 | 0 | 115 | 1 | 1 / 1 |
| 2019-10-01 | 1,117 | 11 | 5 | 0 | 112 | 1 | 1 / 1 |
| 2020-01-02 | 1,110 | 9 | 2 | 0 | 111 | 0 | 0 / 0 |
| 2020-04-01 | 1,113 | 5 | 2 | 0 | 112 | 1 | 1 / 1 |
| 2020-07-01 | 1,125 | 10 | 6 | 1 | 113 | 0 | 1 / 0 |
| 2020-10-01 | 1,081 | 12 | 7 | 2 | 109 | 1 | 1 / 0 |
| 2021-01-04 | 1,110 | 19 | 9 | 3 | 111 | 1 | 0 / 0 |
| 2021-04-01 | 1,261 | 9 | 4 | 0 | 127 | 1 | 1 / 0 |
| 2021-07-01 | 1,208 | 10 | 4 | 1 | 121 | 1 | 1 / 1 |
| 2021-10-01 | 1,146 | 11 | 5 | 0 | 115 | 1 | 1 / 1 |
| 2022-01-03 | 1,093 | 11 | 6 | 0 | 110 | 1 | 1 / 0 |
| 2022-04-01 | 1,181 | 3 | 0 | 0 | 119 | 0 | 0 / 0 |
| 2022-07-01 | 1,154 | 11 | 5 | 0 | 116 | 1 | 1 / 0 |
| 2022-10-03 | 1,105 | 11 | 7 | 2 | 111 | 1 | 2 / 1 |
| 2023-01-03 | 1,097 | 11 | 5 | 2 | 110 | 3 | 3 / 3 |
| 2023-04-03 | 1,158 | 4 | 3 | 0 | 116 | 2 | 2 / 2 |
| 2023-07-03 | 1,140 | 9 | 8 | 0 | 114 | 1 | 1 / 1 |
| 2023-10-02 | 1,094 | 9 | 3 | 0 | 110 | 2 | 0 / 0 |
| 2024-01-02 | 1,092 | 9 | 4 | 0 | 110 | 3 | 1 / 0 |
| 2024-04-01 | 1,222 | 4 | 3 | 0 | 123 | 0 | 1 / 0 |
| 2024-07-01 | 1,187 | 13 | 8 | 1 | 119 | 1 | 1 / 0 |
| 2024-10-01 | 1,135 | 16 | 12 | 3 | 114 | 4 | 3 / 2 |
| 2025-01-02 | 1,153 | 22 | 18 | 4 | 116 | 5 | 4 / 2 |
| 2025-04-01 | 1,221 | 5 | 3 | 1 | 123 | 2 | 2 / 1 |
| 2025-07-01 | 1,211 | 14 | 7 | 0 | 122 | 2 | 1 / 0 |
| 2025-10-01 | 1,222 | 17 | 8 | 2 | 123 | 2 | 1 / 0 |

## What this does not say

- Nothing about returns: none was computed. Whether the verdict would differ is not known from a count.
- Nothing about a split the actions file does not hold, or one the annual report's count already includes — the check against the next report is the measure of those.
- The companies behind each number are in `splitcount-detail.json` beside the store, on the owner's computer only.
