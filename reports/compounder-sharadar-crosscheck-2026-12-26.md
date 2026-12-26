# Sharadar's prices beside the Yahoo store's, for the companies both have — 2026-12-26

The store written by `scripts/compounder-sharadar-us.mjs` (compounder\data\us\sharadar\store; years 2013–2026) against the Yahoo price store (compounder\data\us\prices; years 2014–2026), for the 3,152 store companies that can be screened. Returns are compared, not levels: each source anchors its adjusted closes where it likes. Counts and distributions only — no ticker, no name, no price; the per-company list is `crosscheck.json` in the Sharadar store folder, which is not in the repository.

## The companies

| | companies | share |
|---|---|---|
| screenable store companies | 3,152 | |
| priced by both on at least one common day | 3,123 | 99.1% |
| **agree** — no cohort-to-cohort return more than 1% apart, end values within 1% | **2,456** | **78.6%** of those compared |
| **close** — at most one cohort pair in twenty apart, end values within 5% | 390 | 12.5% |
| **apart** — to be read one by one before anything is replaced | **277** | **8.9%** |
| in the Yahoo store, not in the Sharadar store | 27 | 0.9% |
| in the Sharadar store, not in the Yahoo store | 0 | 0.0% |
| in both stores but on no common day | 2 | 0.1% |
| in neither | 0 | 0.0% |

30 of the companies have more than one Sharadar series (a ticker change) and are read as one.

## Days and cohort pairs

- **7,231,362 company-days** priced by both; on **73,914** (1.022%) the day's return differs by more than 0.5%.
- **99,352 cohort-to-cohort returns**; **854** (0.86%) differ by more than 1% — these are the figures the backtest reads.
- Days only the Sharadar store prices: 434,214; days only the Yahoo store prices: 178,809 (a company-day counts when the company is in both stores).

| per company | median | 90th percentile | 99th | largest |
|---|---|---|---|---|
| share of its days apart | 0.000% | 0.792% | 24.354% | 100.000% |
| largest one-day difference | 0.32% | 6.48% | 2522.67% | 131664.52% |
| largest cohort-pair difference | 0.03% | 1.34% | 33.82% | 145516.77% |
| end values apart, over the whole common window | 0.00% | 2.79% | 2400.00% | 2894357.03% |

## By year

| year | company-days priced by both | days apart | share |
|---|---|---|---|
| 2014 | 70,038 | 587 | 0.838% |
| 2015 | 423,030 | 4,326 | 1.023% |
| 2016 | 443,552 | 5,656 | 1.275% |
| 2017 | 466,062 | 4,680 | 1.004% |
| 2018 | 495,122 | 6,236 | 1.259% |
| 2019 | 525,171 | 7,468 | 1.422% |
| 2020 | 558,612 | 7,107 | 1.272% |
| 2021 | 628,040 | 2,468 | 0.393% |
| 2022 | 679,144 | 7,462 | 1.099% |
| 2023 | 697,509 | 7,823 | 1.122% |
| 2024 | 727,609 | 7,833 | 1.077% |
| 2025 | 751,451 | 5,748 | 0.765% |
| 2026 | 766,022 | 6,520 | 0.851% |

## How to read this

- A day apart that is undone the next day is one source's bad print; it does not move a cohort return unless it falls on a cohort date. A day apart that is never undone is a split or a dividend one source has and the other does not: it shows in the end values and in every cohort pair across it.
- **Agree** and **close** together are the share of the survivors for which either source gives the backtest the same answer. The **apart** ones are few enough to read: `crosscheck.json` lists them first, each with its largest one-day difference and the day it fell on.
- This says nothing of the departed companies directly — only Sharadar prices them. It says how far Sharadar can be trusted where it can be checked.
- The 0 in the Sharadar store and not in the Yahoo one are companies the screen has had no price for until now.
