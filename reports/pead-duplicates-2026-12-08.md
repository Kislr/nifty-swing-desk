# Results drift — one trade per stock and reaction day (a dated change, 8 Dec 2026)

Written 8 Dec 2026 (twentieth session), on the owner's yes of the same day. Found 1 Dec 2026 and listed for a reading; made now, nine days before the first reading, so that the reading of 17 Dec is made on the corrected list. **No forward trade exists yet** — nothing filed since the freeze of 21 Nov has opened a trade — so the change is made on trades that had all been seen when the rule was frozen, and before any evidence the paper season is meant to collect.

## What was wrong

NSE lists some quarterly results twice: the same result filed again minutes later, or the next morning. When the first filing is after the close and the second is before 15:30 on the next trading day, both land on the same reaction day, and `scripts/backtest-pead.mjs` took a trade for each — the same stock, the same entry, the same exit, counted twice.

| stock | the two filings | reaction day | the trade counted twice | R |
|---|---|---|---|---|
| NILKAMAL | 6 Aug 2019 17:54 · 7 Aug 2019 10:28 | 2019-08-07 | in 8 Aug at 1,001.60, out 11 Sep 2019 (time) | +0.440 |
| ARE&M | 2 Feb 2020 11:56 · 3 Feb 2020 14:42 | 2020-02-03 | in 4 Feb at 785.88, out 24 Feb 2020 (stop) | −1.022 |
| JSWSTEEL | 23 May 2020 13:34 · 26 May 2020 13:18 | 2020-05-26 | in 27 May at 176.31, out 24 Jun 2020 (time) | +0.968 |
| APOLLOHOSP | 12 Nov 2020 19:18 · 13 Nov 2020 12:34 | 2020-11-13 | in 14 Nov at 2,278.41, out 15 Dec 2020 (time) | +0.384 |
| METROBRAND | 23 May 2023 19:48 · 24 May 2023 12:10 | 2023-05-24 | in 25 May at 936.40, out 22 Jun 2023 (time) | +0.865 |
| AMBER | 12 Nov 2026 23:54 · 13 Nov 2026 00:19 | 2026-11-13 | in 16 Nov at 6,700.03, open on 7 Dec | +0.208 |

Six trades, +1.84R together. Each stays in the list once.

## The change

In every row of the study a stock is traded at most once on a reaction day: the first filing is taken and a later one on the same day is passed over (counted in the row's `skipped.duplicate`). **Nothing else is touched.** The rule's parameters (`RULE`), the freeze date, the mark and the events file are as they were, and the ranking still counts every filing in the trailing-90-day distribution, so the percentile of every other reaction — and with it every other trade — is what it was. `--keep-duplicates` gives the list as it stood: run on the same data it writes the same report and the same trade file as the script before the change, byte for byte.

## What moves

On the history to 7 Dec 2026 (2,500 days; events file of 7 Dec, 96,092 events):

| row | before | after |
|---|---|---|
| **primary** | 1,928 trades, +0.156R, 301.2R, t 4.93 | **1,922 trades, +0.156R, 299.3R**, t 4.90 |
| top decile, no volume screen | 2,415, +0.149R | 2,407, +0.149R |
| bottom decile | 1,488, −0.136R | 1,483, −0.136R |
| base rate | 9,295, +0.044R | 9,249, +0.043R |
| desk (≤ 4 open, one per sector) | 340, +0.096R | 340, +0.096R — the same trades |

- **The verdict does not move**: pass by the letter; excess over the NIFTY 50 positive in 7 of 10 years; largest year 35% of the R, 2020 (104.58R of 301.2R before, 104.25R of 299.3R after).
- The primary row loses the six trades above and gains none. By year: 2019 −1 trade, 2020 −3, 2023 −1, 2026 −1.
- The desk row never held a stock twice — its one-per-sector rule already refused the second — so it is unchanged.
- The Sep-quarter 2026 season on the card: 63 trades → 62, 6 open → 5, 11 starred as before; AMBER is shown once.
- The mark's share on the record: 452 of 1,922 closed trades (23.5%) → 452 of 1,917 (23.6%). The figure fixed on 21 Nov, 23.6%, stands.

## What was not done

A stricter reading would also drop the second filing from the ranking: 110 reactions in the file are a stock's second filing on one reaction day, and each is counted twice in the distribution the decile is cut from. Tried, not kept: it removes the same six trades and, by shifting percentiles at the edge of the decile, seven others, and adds two (1,917 trades, +0.157R, the verdict the same). That changes which trades the rule selects, which is what the freeze is there to prevent; removing a trade counted twice does not.

Checked by `scripts/test.mjs`: a result filed twice is one trade; with `keepDuplicates` it is two; no other trade moves.
