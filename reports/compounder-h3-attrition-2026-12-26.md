# Compounder — what the third hypothesis's run says about the companies that left (2026-12-26)

Statistics of the run of 2026-12-26, from its detail file and its published result (`node scripts/compounder-h3-attrition.mjs`). Counts and averages only: no ticker, no name, no date or price of any one company. A return is printed only for a cell of at least 5 holdings; a smaller cell shows its count and "—". A holding is one company in one quarterly cohort, held twelve months; the same company is a holding in every cohort it is ranked in.

## Holdings that left inside their year, by cohort year

| cohort year | cohorts | benchmark holdings | left | share | acquired or merged | bankruptcy or liquidation | delisted by the exchange | delisted by the company | moved over the counter | reason not given | top-decile holdings | left | share |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2015 | 4 | 4,600 | 257 | 5.6% | 228 | 2 | 0 | 4 | 23 | 0 | 461 | 18 | 3.9% |
| 2016 | 4 | 4,476 | 303 | 6.8% | 297 | 1 | 0 | 0 | 5 | 0 | 449 | 17 | 3.8% |
| 2017 | 4 | 4,508 | 252 | 5.6% | 244 | 0 | 0 | 0 | 8 | 0 | 453 | 22 | 4.9% |
| 2018 | 4 | 4,619 | 280 | 6.1% | 258 | 8 | 0 | 0 | 14 | 0 | 464 | 15 | 3.2% |
| 2019 | 4 | 4,584 | 263 | 5.7% | 242 | 5 | 0 | 0 | 16 | 0 | 460 | 8 | 1.7% |
| 2020 | 4 | 4,429 | 204 | 4.6% | 186 | 7 | 1 | 0 | 10 | 0 | 445 | 3 | 0.7% |
| 2021 | 4 | 4,725 | 252 | 5.3% | 251 | 1 | 0 | 0 | 0 | 0 | 474 | 10 | 2.1% |
| 2022 | 4 | 4,533 | 229 | 5.1% | 212 | 17 | 0 | 0 | 0 | 0 | 456 | 8 | 1.8% |
| 2023 | 4 | 4,489 | 210 | 4.7% | 194 | 15 | 1 | 0 | 0 | 0 | 450 | 15 | 3.3% |
| 2024 | 4 | 4,636 | 239 | 5.2% | 225 | 12 | 0 | 0 | 0 | 2 | 466 | 12 | 2.6% |
| 2025 | 4 | 4,807 | 300 | 6.2% | 291 | 3 | 0 | 4 | 0 | 2 | 484 | 8 | 1.7% |
| all | 44 | 50,406 | 2,789 | 5.5% | 2,628 | 71 | 2 | 8 | 76 | 4 | 5,062 | 136 | 2.7% |

## How they left and what they were worth — the benchmark (every ranked company, equal weight)

| how | holdings | share of all holdings | mean return to the last price | median | mean after the convention's haircut | median days held |
|---|---|---|---|---|---|---|
| acquired or merged | 2,628 | 5.21% | +27.7% | +11.8% | +27.7% | 179 |
| bankruptcy or liquidation | 71 | 0.14% | -88.9% | -95.9% | -94.4% | 247 |
| delisted by the exchange | 2 | 0.00% | — | — | — | — |
| delisted by the company | 8 | 0.02% | +6.4% | +6.3% | -38.0% | 176 |
| moved over the counter | 76 | 0.15% | -78.4% | -88.1% | -88.5% | 243 |
| reason not given | 4 | 0.01% | — | — | — | — |
| all that left | 2,789 | 5.53% | +21.7% | | +21.0% | 182 |

## How they left and what they were worth — the top decile

| how | holdings | share of all holdings | mean return to the last price | median | mean after the convention's haircut | median days held |
|---|---|---|---|---|---|---|
| acquired or merged | 133 | 2.63% | +22.0% | +16.5% | +22.0% | 185 |
| bankruptcy or liquidation | 3 | 0.06% | — | — | — | — |
| delisted by the exchange | 0 | 0.00% | — | — | — | — |
| delisted by the company | 0 | 0.00% | — | — | — | — |
| moved over the counter | 0 | 0.00% | — | — | — | — |
| reason not given | 0 | 0.00% | — | — | — | — |
| all that left | 136 | 2.69% | +19.5% | | +19.4% | 186 |

"Return to the last price" is from the purchase to the last traded price before the holding was closed; "after the haircut" applies the delisting convention of the hypothesis file (an acquisition at the last price; everything else less 30% for a share last on NYSE or NYSE American and 55% for any other venue). Neither includes the cost of trading or what the proceeds earned afterwards.

## Survivors only against the full universe, by cohort year

The same cohorts and the same rules, once on every company that was listed on the date and once on the companies still listed today. The difference is what a test on survivors-only prices overstates.

| cohort year | cohorts | holdings, full | holdings, survivors | benchmark, full | survivors only | overstated by | top decile, full | survivors only | overstated by |
|---|---|---|---|---|---|---|---|---|---|
| 2015 | 4 | 4,600 | 2,484 | -2.6% | +0.6% | +3.16% | +0.9% | +2.4% | +1.53% |
| 2016 | 4 | 4,476 | 2,563 | +20.8% | +22.7% | +1.86% | +15.1% | +16.9% | +1.86% |
| 2017 | 4 | 4,508 | 2,702 | +14.7% | +18.0% | +3.28% | +20.8% | +23.6% | +2.75% |
| 2018 | 4 | 4,619 | 2,875 | -5.1% | -1.6% | +3.46% | -1.0% | +1.2% | +2.18% |
| 2019 | 4 | 4,584 | 3,078 | +0.1% | +1.6% | +1.44% | +4.5% | +7.5% | +3.02% |
| 2020 | 4 | 4,429 | 3,193 | +73.4% | +74.0% | +0.56% | +58.7% | +57.0% | -1.71% |
| 2021 | 4 | 4,725 | 3,435 | -4.9% | -5.2% | -0.27% | -0.7% | +0.4% | +1.03% |
| 2022 | 4 | 4,533 | 3,530 | -1.0% | -0.4% | +0.60% | +3.9% | +4.3% | +0.45% |
| 2023 | 4 | 4,489 | 3,692 | +13.9% | +14.2% | +0.26% | +17.7% | +18.9% | +1.22% |
| 2024 | 4 | 4,636 | 3,982 | +2.4% | +2.0% | -0.44% | -1.1% | -1.0% | +0.06% |
| 2025 | 4 | 4,807 | 4,376 | +25.4% | +23.9% | -1.49% | +14.9% | +14.3% | -0.60% |
| mean of the years | | | | +12.5% | +13.6% | +1.13% | +12.2% | +13.2% | +1.07% |

Returns are the mean twelve-month return of the year's cohorts on the verdict row (costs and the delisting convention included).

## What this is for, and its limit

A later test on free prices sees only the companies that are still listed. These tables say, for this universe (US domestic common stock in the size band, financials out), these years and this screen, how many holdings such a test would be missing each year, how those holdings ended, and by how much the survivors-only figure stands above the full one. They are measurements of this run, not a model: a different rule picks different companies, and the ones that left behave differently under it, so the figures bound such a test and do not replace the prices.

