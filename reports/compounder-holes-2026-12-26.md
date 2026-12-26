# Compounder — the three holes under the test, by cause (2026-12-26)

Counted before the backtest, from Sharadar's tickers and actions tables, the loader's store, the cross-check's list and the repository's filer lists (`node scripts/compounder-holes.mjs`). Counts only: no ticker, no name, no SEC number. The per-company list is `holes-detail.json` beside the store and stays out of the repository. This sorts; it decides nothing.

## 1. Departed filers in the band with no price series

1,675 departed filers were in the band on at least one cohort date (24,186 company-cohorts). 1,531 have a series in the test (94.0% of the company-cohorts); 144 have none (1,458 company-cohorts, 6.0%).

| what the files say of a filer with no series | filers | company-cohorts | share of the departed company-cohorts |
|---|---|---|---|
| no trace in Sharadar; no Form 25 | 91 | 707 | 2.9% |
| no trace in Sharadar; left a Form 25 (a listed security was delisted) | 32 | 445 | 1.8% |
| read on the vetted list and left out: a different company with a similar name | 3 | 73 | 0.3% |
| in Sharadar by SEC number, in a category the test leaves out: ADR Common Stock | 6 | 69 | 0.3% |
| in Sharadar by SEC number: its prices end before 2013 | 3 | 44 | 0.2% |
| read on the vetted list and left out: subsidiary of a listed parent | 2 | 43 | 0.2% |
| one Sharadar series of the same name, another SEC number | 3 | 31 | 0.1% |
| several Sharadar series of the same name | 1 | 30 | 0.1% |
| read on the vetted list and left out: merged into a listed shell later | 1 | 7 | 0.0% |
| in Sharadar by SEC number, in a category the test leaves out: ADR Common Stock Primary Class | 1 | 5 | 0.0% |
| in Sharadar by SEC number, in a category the test leaves out: Canadian Common Stock | 1 | 4 | 0.0% |

A company-cohort here is a cohort date on which the filer was in the band by the survivor count; some fall after its stock's last price day (`reports/compounder-sharadar-coverage-2026-12-15.md`), so the share is an upper bound on what could have been bought.

## 2. Store companies with no series in the Sharadar store

3,152 screenable store companies; 3,099 have a series; 53 have none.

| what the files say | companies |
|---|---|
| in Sharadar by SEC number, in a category the test leaves out: ADR Common Stock | 19 |
| no trace in Sharadar | 14 |
| in Sharadar by SEC number, in a category the test leaves out: Canadian Common Stock | 7 |
| in Sharadar by SEC number, in a category the test leaves out: Domestic Preferred Stock | 6 |
| in Sharadar by SEC number, in a category the test leaves out: ADR Common Stock Primary Class | 3 |
| same ticker in Sharadar under another SEC number, another category | 1 |
| in Sharadar by SEC number, in a category the test leaves out: Canadian Common Stock Primary Class | 1 |
| same ticker in Sharadar under another SEC number, a kept category | 1 |
| in Sharadar by SEC number, in a category the test leaves out: ADR Common Stock Secondary Class | 1 |

## 3. Companies the cross-check puts apart

271 companies apart, 599 cohort pairs apart among them; 48 with more than three pairs apart.

| what Sharadar's own rows say | companies | of them, no cohort pair apart | more than three pairs apart | cohort pairs apart |
|---|---|---|---|---|
| a split or spin-off elsewhere in the common window | 91 | 38 | 23 | 246 |
| another ticker or share class on the two sides | 82 | 39 | 10 | 136 |
| a split or spin-off in Sharadar's actions within a week of the largest difference | 64 | 12 | 6 | 119 |
| no action of Sharadar's explains it | 24 | 5 | 7 | 79 |
| a dividend in Sharadar's actions within a week of the largest difference | 10 | 2 | 2 | 19 |

The causes are tried in the order of the table's first four rows as written in the script: an action on the day first, then ticker or class, then a dividend on the day, then an action elsewhere. A company is counted once, under the first that fits. "No cohort pair apart" are companies that differ only in where the years of adjustment end.

