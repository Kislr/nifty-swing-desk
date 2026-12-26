# The Sharadar load — 2026-12-26

Counts from Sharadar's three bulk files (tickers 74,986 rows, actions 736,047 rows, stocks 45,832,344 rows to 2026-12-24), read where they lie on the owner's computer. No row of any of them is in this report or in the repository, and may not be (sharadar.com/terms); the price store, the filer map and the closing events are in the git-ignored folder. The convention is addendum 3 of `reports/compounder-hypothesis-3-2026-11-23.md`.

## The series kept

| | series |
|---|---|
| price series in the Tickers table | 21,107 |
| not domestic common stock | 3,973 |
| a secondary share class | 1,349 |
| last price before 2013-01-01 | 7,081 |
| no price dates | 0 |
| no CIK in the row | 12 |
| a filer the repository does not know (a financial, or never an annual filer in the window) | 2,775 |
| **kept** | **5,925** (2,860 delisted) |

## Filers tied to a series

3,099 store companies and 2,837 departed filers have a price series: 5,864 by CIK, 35 by an exact name in one series' name history and 37 by a name that differs only by HOLDING(S) or GROUP (3,524 departed filers without a CIK match were tried; 2 had more than one candidate and were left out). The name matches are listed in `name-matches.json` beside the store, to be read before they are used.

## How the series that ended, ended

2,861 of the kept series have stopped. By the last event of each:

| what happened | series | share |
|---|---|---|
| acquired or merged (`acquisitionby`, `mergerto`) | 1,791 | 62.6% |
| bankrupt or liquidated (`bankruptcyliquidation`) | 701 | 24.5% |
| delisted by the exchange (`regulatorydelisting`) | 297 | 10.4% |
| voluntary delisting (`voluntarydelisting`) | 42 | 1.5% |
| moved over the counter, no delisting code (`exchangeto`) | 26 | 0.9% |
| reason not given (`delisted`, or no code at all) | 4 | 0.1% |

Of the 1,791 acquisitions, 1,781 carry the cash or stock paid (99.4%). Of the 1,070 that were not acquisitions, by the last exchange the share was listed on: NYSE or NYSE American (30%) 296, Nasdaq (55%) 771, another exchange (55%) 3. 1 stopped with no code within 7 days of the last price day. 436 series have a closing event more than thirty days before their last price day — a share that went on being priced after it left its exchange.

Action codes in the file that the documentation of 10 Dec 2026 does not list: none.

## The prices

12,042,062 rows kept of 45,832,344, 2013–2026, for 5,925 of the 5,925 series (0 have no row from 2013-01-01 on in this download — on a five- or ten-year plan that is the plan's depth, not a gap). Last price day in the file: 2026-12-24. Series whose last row is not the Tickers table's last price day: 0.

## What this says and does not say

- It says what the store holds and how each departed share is closed. It ranks nothing and tests nothing.
- A haircut is applied by the backtest, not here; the pessimistic row needs none (everything but an acquisition is a total loss).
- The cash and stock paid in an acquisition are recorded and not used: the last traded price stands, as the convention was written (owner, 10 Dec 2026).
