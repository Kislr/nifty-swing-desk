# Sharadar's prices beside the Yahoo store's, for the companies both have — 2026-12-26

The store written by `scripts/compounder-sharadar-us.mjs` (compounder\data\us\sharadar\store; years 2013–2026) against the Yahoo price store (compounder\data\us\prices; years 2014–2026), for the 3,152 store companies that can be screened. Returns are compared, not levels: each source anchors its adjusted closes where it likes. Counts and distributions only — no ticker, no name, no price; the per-company list is `crosscheck.json` in the Sharadar store folder, which is not in the repository.

## The companies

| | companies | share |
|---|---|---|
| screenable store companies | 3,152 | |
| priced by both on at least one common day | 3,097 | 98.3% |
| **agree** — no cohort-to-cohort return more than 1% apart, end values within 1% | **2,441** | **78.8%** of those compared |
| **close** — at most one cohort pair in twenty apart, end values within 5% | 385 | 12.4% |
| **apart** — to be read one by one before anything is replaced | **271** | **8.8%** |
| in the Yahoo store, not in the Sharadar store | 53 | 1.7% |
| in the Sharadar store, not in the Yahoo store | 0 | 0.0% |
| in both stores but on no common day | 2 | 0.1% |
| in neither | 0 | 0.0% |

27 of the companies have more than one Sharadar series (a ticker change) and are read as one.

## Days and cohort pairs

- **7,172,671 company-days** priced by both; on **72,666** (1.013%) the day's return differs by more than 0.5%.
- **98,549 cohort-to-cohort returns**; **826** (0.84%) differ by more than 1% — these are the figures the backtest reads.
- Days only the Sharadar store prices: 429,317; days only the Yahoo store prices: 175,223 (a company-day counts when the company is in both stores).

| per company | median | 90th percentile | 99th | largest |
|---|---|---|---|---|
| share of its days apart | 0.000% | 0.786% | 23.789% | 100.000% |
| largest one-day difference | 0.32% | 6.18% | 2520.76% | 131664.52% |
| largest cohort-pair difference | 0.03% | 1.32% | 31.14% | 145516.77% |
| end values apart, over the whole common window | 0.00% | 2.60% | 2400.00% | 2894357.03% |

## By year

| year | company-days priced by both | days apart | share |
|---|---|---|---|
| 2014 | 69,436 | 585 | 0.843% |
| 2015 | 419,201 | 4,208 | 1.004% |
| 2016 | 439,520 | 5,477 | 1.246% |
| 2017 | 462,046 | 4,503 | 0.975% |
| 2018 | 491,063 | 6,023 | 1.227% |
| 2019 | 520,844 | 7,267 | 1.395% |
| 2020 | 554,226 | 7,033 | 1.269% |
| 2021 | 623,382 | 2,463 | 0.395% |
| 2022 | 674,070 | 7,461 | 1.107% |
| 2023 | 692,058 | 7,794 | 1.126% |
| 2024 | 721,813 | 7,738 | 1.072% |
| 2025 | 745,350 | 5,642 | 0.757% |
| 2026 | 759,662 | 6,472 | 0.852% |

## How to read this

- A day apart that is undone the next day is one source's bad print; it does not move a cohort return unless it falls on a cohort date. A day apart that is never undone is a split or a dividend one source has and the other does not: it shows in the end values and in every cohort pair across it.
- **Agree** and **close** together are the share of the survivors for which either source gives the backtest the same answer. The **apart** ones are few enough to read: `crosscheck.json` lists them first, each with its largest one-day difference and the day it fell on.
- This says nothing of the departed companies directly — only Sharadar prices them. It says how far Sharadar can be trusted where it can be checked.
- The 0 in the Sharadar store and not in the Yahoo one are companies the screen has had no price for until now.
