# Official closes — what the daily job saved, what NSE's close was, and what moves — 2026-12-10

Written in the twenty-first session, 10 Dec 2026, on the owner's decision of the same morning: the bars the daily job saves are brought to NSE's official close, as a dated change, with two conditions — everything that moves is listed first (this file), and there is a rule for a trade the digest reported that the official close does not bear out (below). Nothing here was run against NSE: every figure is from the snapshots and the history in the repository at commit 4610c1c (the evening of 9 Dec).

Research aid, not investment advice.

## What was found

NSE's market-watch row carries `lastPrice`, the last trade of the day, and that is what the job has stored as the day's close since its first evening, 16 Oct 2026. The official close is another figure — the engine's own comment on the history-gap check has said so since 19 Nov ("NSE's close is a half-hour average, the bars carry the last price") — and it arrives one session later, as `previousClose` in the next evening's row. It was treated as noise in that check and never sized.

Sized, from the 36 snapshots on file:

- Over the 35 pairs of consecutive snapshots, **9,940 of 17,498 stock-days differ** — about 276 names of 500 every evening. Over all stock-days the gap is 0.04% at the median, 0.5% or more on about one in ten, over 1% on 447.
- It is the same names day after day: over the last eleven evenings 215 always agree (the largest names are among them) and 226 never do. Why NSE's row holds the close for one group and the last trade for the other is not known from the repository.
- It is not the hour of the run: the count is the same on the evening the job ran at 18:28 IST and the night it ran at 03:56.
- It leans neither way to speak of (mean −0.04%).
- The home backfill reads NSE's archive, which has the official close, and a home top-up does not replace a bar already on file. So the history was official closes to 15 Oct 2026 and, for those names, last trades on every day since — while the ten-year backtests, and the index funds the paper books are read against, are on official closes.

## The repair

`engine.officialCloses`, called by the daily job before anything is computed: for each snapshot on file whose day directly follows a bar-day in the history, that earlier day's close is set to the snapshot's previous close where the two differ. Yesterday's comes from today's row; on its first run after the merge, every earlier day's comes from the snapshots kept since 16 Oct. **No extra call to NSE and no home run.** Open, high, low and volume are not touched; the snapshots themselves stay as saved — they are the record of what NSE's table said that evening.

- **An ex-date needs no exception.** NSE quotes the day's change on the adjusted base and leaves the previous close raw (TECHM, 30 Nov 2026: change +4.8% on an open of 911, previous close 1,813.90, which is 27 Nov's close), and the history files are raw.
- **Left alone:** a day followed by a session the history lacks (the gap check's own test: more than 40% of at least fifty names more than 0.5% off); a name whose bar is more than 5% from NSE's figure, which is no rounding of a close — reported in the run's log, and in the digest when it is yesterday's; a name with no bar that day.
- **Today's bar is still the last traded price** until tomorrow's run. That is the one day the books are read on a price the backtest does not use, and it is what the rule below is for.
- Running it again changes nothing.

## Before and after — the history

**9,445 closes on 34 days, 16 Oct → 8 Dec 2026**, between 272 and 285 a day. Of those that move, the gap is 0.19% at the median, 0.58% at the ninetieth percentile, over 1% on 241; eight are over 3%, the largest TTML on 23 Oct (39.49 → 37.68, 4.8%). One bar is left as saved: **INDIACEM, 22 Oct — 353.45 on file against NSE's 331.75, 6.5% apart**; its 21 Oct bar was 3.3% off and is set. That one is for a look from home.

Checked by replaying the evening of 9 Dec offline against a stand-in for NSE, on the repository as it stood before that evening's run (c005ebd) with this code: the history it writes differs from the committed one in those 9,445 closes and in nothing else, and equals the repair made directly on the files; a second run sets nothing.

## Before and after — the twenty-one paper books

Replayed to the close of 9 Dec on the history as committed and as repaired. **No book has closed a trade on either** (none has reached a stop or its first rebalance). **Three books open with one other name**: on their first day the fifteenth place in the ranking falls to another stock at the official closes.

| book | started | value, last prices | value, official closes | gap to the fund, before (pts) | after (pts) | holdings |
|---|---|---|---|---|---|---|
| 1 | 2026-11-13 | ₹5,21,466 | ₹5,21,133 | +2.89 | +2.82 | the same fifteen |
| 2 | 2026-11-16 | ₹5,25,850 | ₹5,25,483 | +2.17 | +2.10 | the same fifteen |
| 3 | 2026-11-17 | ₹5,24,977 | ₹5,25,397 | +2.00 | +2.08 | **BALRAMCHIN** where the last prices had **WELCORP** |
| 4 | 2026-11-18 | ₹5,26,196 | ₹5,24,138 | +1.09 | +0.68 | **CARTRADE** where the last prices had **COFORGE** |
| 5 | 2026-11-19 | ₹5,22,243 | ₹5,22,317 | +1.25 | +1.26 | the same fifteen |
| 6 | 2026-11-20 | ₹5,21,124 | ₹5,20,867 | +0.67 | +0.62 | the same fifteen |
| 7 | 2026-11-23 | ₹5,18,200 | ₹5,18,075 | -0.44 | -0.46 | the same fifteen |
| 8 | 2026-11-25 | ₹5,16,025 | ₹5,15,585 | -1.40 | -1.49 | **PVRINOX** where the last prices had **GABRIEL** |
| 9 | 2026-11-26 | ₹5,16,104 | ₹5,15,508 | +0.05 | -0.07 | the same fifteen |
| 10 | 2026-11-27 | ₹5,11,058 | ₹5,11,112 | -0.31 | -0.30 | the same fifteen |
| 11 | 2026-11-30 | ₹5,08,455 | ₹5,08,614 | +1.21 | +1.24 | the same fifteen |
| 12 | 2026-12-01 | ₹5,09,747 | ₹5,09,646 | +1.09 | +1.07 | the same fifteen |
| 13 | 2026-12-02 | ₹5,07,029 | ₹5,06,978 | +0.29 | +0.28 | the same fifteen |
| 14 | 2026-12-03 | ₹5,06,938 | ₹5,06,904 | +0.82 | +0.81 | the same fifteen |
| 15 | 2026-12-04 | ₹5,06,139 | ₹5,06,099 | +0.27 | +0.26 | the same fifteen |
| 16 | 2026-12-07 | ₹5,02,785 | ₹5,02,644 | +0.14 | +0.11 | the same fifteen |
| 17 | 2026-12-08 | ₹5,01,115 | ₹5,01,128 | +0.36 | +0.36 | the same fifteen |
| 18 | 2026-12-09 | ₹4,99,650 | ₹4,99,650 | -0.07 | -0.07 | the same fifteen |

Across the eighteen: median return +2.71% → +2.66%; **G**, the median gap to NIFTY500 MOMENTUM 50, +0.52 → +0.49 points; **A**, books ahead, 14 → 13 of 18 (book 9 goes from +0.05 to −0.07); **D** +0.55 → +0.61 points; **L** 17 → 17. Book 1, the paper book: ₹5,21,466 → ₹5,21,133, the same fifteen names; nine of its trailing stops move by a few rupees, because a stop is 20% under the highest close.

The start days do not move — a book starts on its session whatever the close — so the line to freeze on 15 Dec (A21) is the same line.

## Before and after — Results drift

`npm run backtest:pead` on both histories, to the close of 9 Dec. The rule's parameters, the freeze date and the events file are untouched; every trade that moves has its results day before the freeze of 21 Nov, and there is still no forward trade.

| | last prices | official closes |
|---|---|---|
| ten-year list | 1,922 trades, +0.156R, PASS, largest year 35% | 1,920 trades, +0.156R, PASS, largest year 35% |
| mean excess over the NIFTY 50 | +0.19% | +0.20% |
| Sep-quarter 2026 season | 62 trades, +0.436R, 11 ★, 4 open | 60 trades, +0.472R, 12 ★, 4 open |

Thirty-six trades differ, all with a results day from 21 Oct on. Three leave the list and one joins it — a reaction day's return is measured close to close, so the ranking moves at its edge — one trade's exit moves by two sessions, and the rest change a stop, an exit or a mark by a fraction of a rupee and their R with it:

| stock | results day | what moves | |
|---|---|---|---|
| LTTS | 2026-10-21 | stop 3635.04 → 3636.64; exit 4047.72 → 4029.95; +0.244R → +0.191R | |
| IGIL | 2026-10-22 | stop 335.63 → 335.5; exit 420.87 → 421.57; +2.891R → +2.906R | |
| CYIENT | 2026-10-23 | exit day 2026-11-04 → 2026-11-06; stop 1109.93 → 1109.32; exit 1108.27 → 1107.65 | |
| ONESOURCE | 2026-10-27 | stop 1493.63 → 1493.77; exit 1541.68 → 1543.48; -0.627R → -0.614R | |
| KPRMILL | 2026-10-28 | stop 1015.81 → 1015.94; exit 1211.08 → 1215.47; +1.275R → +1.328R | |
| PPLPHARMA | 2026-10-28 | stop 214.45 → 214.3; exit 231.14 → 230.65; -0.053R → -0.08R | |
| SYNGENE | 2026-10-28 | stop 376.33 → 376.01; exit 447.53 → 447.18; +0.909R → +0.892R | |
| BSOFT | 2026-10-29 | stop 301.49 → 301.68; exit 301.04 → 301.23 | |
| CUB | 2026-10-29 | stop 207.2 → 207.32; exit 206.89 → 207.01 | |
| ZENSARTECH | 2026-10-29 | stop 492.99 → 492.88; exit 522.22 → 522.27; -0.348R → -0.346R | |
| VEDPOWER | 2026-10-30 | stop 29.34 → 29.33; exit 34.87 → 34.78; +0.489R → +0.465R | |
| VOGL | 2026-10-30 | stop 27.18 → 27.21; exit 29.56 → 29.53; -0.247R → -0.259R | |
| AFFLE | 2026-11-02 | stop 1388.24 → 1388.18; exit 1633.55 → 1625.46; +1.079R → +1.01R | |
| ENGINERSIN | 2026-11-02 | stop 259.43 → 259.49; exit 305.34 → 305.79; +0.663R → +0.681R | |
| INTELLECT | 2026-11-02 | on the list at the last prices only | entry 2026-11-03 at 531.85, +0.379R |
| MSUMI | 2026-11-02 | stop 36.14 → 36.26; exit 40.65 → 40.63; +0.658R → +0.68R | |
| NH | 2026-11-02 | stop 1751 → 1751.94; exit 1977.03 → 1978.63; +1.101R → +1.126R | |
| RKFORGE | 2026-11-02 | stop 640.01 → 640.04; exit 801.85 → 802.39; +1.41R → +1.419R | |
| SJVN | 2026-11-02 | stop 51.72 → 51.64; exit 54.12 → 54.13; -0.561R → -0.551R | |
| WELSPUNLIV | 2026-11-02 | stop 220.76 → 220.68; exit 288.47 → 288.32; +1.751R → +1.739R | |
| ZENTEC | 2026-11-02 | stop 1518.31 → 1516.69; exit 1931.1 → 1932.4; +1.677R → +1.668R | |
| TRIDENT | 2026-11-03 | stop 22.5 → 22.51; exit 24.15 → 24.13; -0.042R → -0.054R | |
| EMCURE | 2026-11-04 | stop 2024.25 → 2026.17; exit 2209.68 → 2207.28; +0.173R → +0.16R | |
| FRACTAL | 2026-11-04 | stop 752.08 → 755.01; exit 818.97 → 821.32; -0.224R → -0.203R | |
| JYOTICNC | 2026-11-04 | stop 958.59 → 956.83; exit 1117.92 → 1117.62; +0.562R → +0.55R | |
| LINDEINDIA | 2026-11-04 | stop 6028.45 → 6029.38; exit 6582.61 → 6578.62; +0.299R → +0.29R | |
| MEDANTA | 2026-11-04 | on the list at the last prices only | entry 2026-11-05 at 1435.15, +0.302R |
| REDINGTON | 2026-11-04 | stop 336.08 → 336.13; exit 335.58 → 335.62 | |
| BALKRISIND | 2026-11-05 | stop 2257.4 → 2259.9; exit 2254.01 → 2256.51; -1.023R → -1.024R | |
| SUNDARMFIN | 2026-11-05 | on the list at the last prices only | entry 2026-11-06 at 4186.27, -0.31R |
| SAILIFE | 2026-11-06 | stop 1660.86 → 1659.46; exit 2005.99 → 2004.69; +1.763R → +1.733R | |
| FINCABLES | 2026-11-08 | stop 1175.94 → 1175.51; exit 1174.18 → 1173.75 | |
| CUPID | 2026-11-12 | stop 363.37 → 362.46; exit 362.82 → 361.92; -1.021R → -1.02R | |
| BELRISE | 2026-11-16 | stop 219.77 → 220.05; -0.113R → -0.115R | |
| DEEPAKFERT | 2026-11-16 | stop 1268.31 → 1268.18; +1.071R → +1.07R | |
| DELHIVERY | 2026-11-02 | on the list at the official closes only | entry 2026-11-03 at 409.86, +1.74R |

The site's card follows by itself: the evening job re-runs the list for the card after the snapshot is saved. **The first reading (A1, on or after 17 Dec) is made on the repaired history**, as it is made on the one-trade-per-stock list of 8 Dec.

## Before and after — the ten-year backtests

On the history to 9 Dec, with that day's members, adjusted:

| | last prices on the 36 days | official closes |
|---|---|---|
| momentum, reinvested | 637 trades, +312.4%, 16.2% a year, 31.0% largest fall, Sharpe 0.96 | 638 trades, +312.0%, 16.2%, 31.0%, 0.96 |
| momentum, fixed slots | 638 trades, +186.8%, 11.8% a year | 638 trades, +187.4%, 11.9% |
| swing rules, all setups | 894 trades, −0.03R, profit factor 0.94 | 896 trades, −0.03R, 0.93 |
| swing, pullbacks | 377 trades, −0.03R | 382 trades, −0.03R |

No verdict moves. A report on file that ends on or after 16 Oct was made on the last prices for its final days and will not reproduce to the last field with `--to` on the repaired history; it does from the commit it was made on. None is re-issued.

## The digest of 9 Dec, replayed

What the evening of 9 Dec would have printed with this code on its first run — the same momentum list, the same 221 signals, and:

- a DATA NOTICES block, once, naming the three books: `OFFICIAL CLOSE: book 3 holds BALRAMCHIN where the last traded prices had WELCORP — the replay at NSE's close is the record`, and the same for book 4 (CARTRADE for COFORGE) and book 8 (PVRINOX for GABRIEL);
- the paper book at ₹5,21,133 (+4.2%), the 21 BOOKS line "13 of 18, median gap +0.5 pts", stops and a few swing levels a rupee or less away;
- one message, 3,891 characters, with ALERTS and WATCH given over to the site that evening to make room for the block.

Run a second time the same evening it sets nothing and prints no block.

## The rule for a trade the official close does not bear out

**The replay at NSE's close is the record.** The books are not a ledger: every evening they are replayed from the bars, so once yesterday's close is the official one, yesterday's decisions are made again on it. Each evening the job replays the books twice — on the closes as they stood before the day's repair, which is what yesterday's digest went by, and after it — and a book that now holds other names, or has closed a different number of trades, is named in that evening's digest, once. A book that only changed in value, the same names marked at other closes, is not named. Nothing is asked of the owner and nothing is undone by hand.

**How often to expect it:** three of the eighteen first days had it. A book ranks on one day in twenty-one, and with twenty-one books that is about one ranking a day, so a line of this kind most weeks is the expectation, not the exception. It is the price of reading the books on the price the backtest uses; the alternative was to go on not seeing it.

## What this does not settle

- Why NSE's row is the close for some names and the last trade for others.
- INDIACEM's bar of 22 Oct.
- Whether a home top-up should replace a bar already on file. It does not, and with this repair it has no need to for a close.
