# Sharadar's coverage of the companies the US store is missing — 2026-12-08

A count made from Sharadar's free Tickers table (tickers.csv.zip; 74,856 rows, 20,988 of them price series, 14,715 of those delisted) against `compounder/data/us/survivors.json` (as of 2026-11-23). No price has been seen and nothing was bought. Counts only: the Tickers file itself is not in the repository and may not be (sharadar.com/terms).

## The departed companies in the screen's band

| | companies | share |
|---|---|---|
| in the $300M–$10B band on at least one cohort date, not in the store | 1,675 | |
| known to Sharadar by CIK | 1,522 | 90.9% |
| with a price series | 1,522 | 90.9% |
| with a common-stock price series | 1,522 | 90.9% |
| priced on at least one of its cohort dates | **1,454** | **86.8%** |
| priced on every one of its cohort dates | 562 | 33.6% |

Of the 1,557 that left a Form 25 (they were on an exchange), 1,443 are priced on a cohort date: 92.7%.

"Priced on a date" means the date lies between a series' first and last price day in the Tickers table — the series exists then; the price itself has not been read.

## Company-cohorts

**19,610 of 24,186 departed company-cohorts in the band are priced on the date: 81.1%.**

| cohort year | departed company-cohorts in the band | priced on the date | share |
|---|---|---|---|
| 2015 | 3,340 | 2,909 | 87.1% |
| 2016 | 3,223 | 2,750 | 85.3% |
| 2017 | 2,788 | 2,299 | 82.5% |
| 2018 | 2,511 | 2,094 | 83.4% |
| 2019 | 2,391 | 1,968 | 82.3% |
| 2020 | 2,096 | 1,699 | 81.1% |
| 2021 | 1,830 | 1,484 | 81.1% |
| 2022 | 2,108 | 1,688 | 80.1% |
| 2023 | 1,756 | 1,312 | 74.7% |
| 2024 | 1,258 | 878 | 69.8% |
| 2025 | 885 | 529 | 59.8% |

## The control: companies that are in the store

Of 3,022 screenable store companies that were filing on a cohort date, 3,020 are known to Sharadar by CIK (99.9%), 3,007 with a price series (99.5%); 97,770 of their 101,628 company-cohorts are priced on the date (96.2%). These companies are listed today, so this should be close to all of them: if it is not, the CIK is not being read from the file as expected (608 of 74,856 rows gave no CIK) and the table above undercounts.

## The largest departed companies Sharadar does not know

| company (EDGAR name) | CIK | largest reported float | cohorts in the band | Form 25 |
|---|---|---|---|---|
| BUNGELTD | 1144519 | $9,792M | 16 | yes |
| WRKCo Inc. | 1636023 | $9,711M | 8 | yes |
| XEROX CORP | 108772 | $9,616M | 35 | yes |
| Noble Corp | 1458891 | $9,500M | 30 | yes |
| Paramount Global | 813828 | $9,349M | 7 | yes |
| L 3 COMMUNICATIONS HOLDINGS INC | 1056239 | $9,200M | 6 | yes |
| BLUE SPHERE CORP. | 1419582 | $8,670M | 9 |  |
| ENCANA CORP | 1157806 | $8,563M | 8 | yes |
| Eline Entertainment Group, Inc. | 1043150 | $8,525M | 2 |  |
| DraftKings Holdings Inc. | 1772757 | $8,500M | 8 | yes |
| TWINLAB CONSOLIDATED HOLDINGS, INC. | 1590695 | $8,251M | 13 |  |
| QUIDEL CORP /DE/ | 353569 | $8,173M | 34 | yes |
| HollyFrontier Corp | 48039 | $8,000M | 30 | yes |
| Weatherford International Ltd./Switzerland | 1453090 | $8,000M | 2 | yes |
| STERIS Ltd | 1624899 | $7,421M | 13 | yes |
| ASHLAND LLC | 1305014 | $7,318M | 9 | yes |
| Envision Healthcare Holdings, Inc. | 1578318 | $7,300M | 9 | yes |
| CORE LABORATORIES N V | 1000229 | $7,275M | 38 | yes |
| Green Thumb Industries Inc. | 1795139 | $6,536M | 19 |  |
| Macquarie Infrastructure Corp | 1289790 | $6,128M | 30 | yes |
| Waste Connections US, Inc. | 1057058 | $5,988M | 10 | yes |
| InnoVision Labs, Inc | 1487522 | $5,404M | 5 |  |
| MARVELL TECHNOLOGY GROUP LTD | 1058057 | $5,333M | 16 |  |
| APACHE CORP | 6769 | $5,096M | 4 | yes |
| Viva Entertainment Group Inc. | 1479000 | $4,974M | 3 |  |

153 in all; 53 of them left a Form 25. Known to Sharadar but without a price series: 0. Names and floats are EDGAR's. A company that reorganised under a new registrant number can be missing here and present under the new one.

## What this says and does not say

- It says whether the purchase can close the hole the survivor count measured: the share of departed company-cohorts for which a price series exists on the date.
- It does not say the prices are right, and it does not depend on the plan: the Tickers table is the same on every plan. A plan with five or ten years of history reaches only the cohorts inside those years, whatever this table says.
- Float is not market cap, and the band here is by float, as in the survivor count; the rebuild will place companies by price × shares.
