# PEAD backtest — 2026-12-18-adjusted-members

History 2016-11-07 → 2026-12-17 (2508 days, 895 symbols, corporate actions applied). Events: `data/results/events.json` built 2026-12-17, sources raw + tail. Rule: {"volx":2,"decile":0.9,"window":90,"minWindow":30,"hold":20,"atrMult":2,"stopFloor":0.02,"gapSkip":0.03,"costBps":30,"maxPositions":4}. Universe: that day's NIFTY 500 members. Hypothesis, pass mark and decision rule were written before the data existed: `reports/pead-hypotheses-2026-11-13.md`.

## Verdict: **PASS** — 0.156R over 1920 trades; excess positive in 7 of 10 years; largest year 35% of total R

Per the decision rule a pass means a paper season for "Results drift" before any talk of orders; swingMode stays watch. Owner, 21 Nov 2026: the season is taken as a frozen re-run — nothing built into the engine, the rule fixed, each results season read off this trade list afterwards (section "Results drift" below).

## Rows

| row | trades | expectancy | PF | win | mean return | mean excess vs Nifty | t | max DD | avg bars | years +excess (of ≥20) | largest year share of R |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **primary**: top decile, volx ≥ 2, 20-bar hold | 1920 | +0.156R | 1.33 | 46% | +1.05% | +0.20% | 4.91 | 55.3R | 15 | 7/10 | 35% |
| top decile, no volume screen | 2405 | +0.149R | 1.32 | 46% | +1.06% | +0.14% | 5.23 | 67.0R | 15 | 6/10 | 31% |
| bottom decile, volx ≥ 2 (direction control) | 1484 | -0.134R | 0.74 | 37% | -1.12% | -1.87% | -4.73 | 231.9R | 15 | 2/10 | — |
| every event with volx ≥ 2 (base rate) | 9249 | +0.043R | 1.09 | 42% | +0.23% | -0.58% | 3.16 | 460.5R | 15 | 3/10 | 102% |
| desk: primary with ≤ 4 open, one per sector | 340 | +0.093R | 1.19 | 46% | +0.75% | -0.16% | 1.31 | 20.6R | 14 | 4/10 | 69% |

Expectancy is in R (risk = entry − stop, stop = 2 × ATR(14) below the entry, floor 2%), after 30 bps round trip, so it reads like every other swing report. "Mean excess vs Nifty" is the trade's return minus the NIFTY 50's from the reaction day's close to the exit day's close. t is the mean R over its standard error. The desk row shows what four slots, one per sector, would have captured — results come in seasons, so it is a fraction of the primary row.

## Information only (not for the verdict)

| row | trades | expectancy | PF | win | mean return | mean excess vs Nifty | t | max DD | avg bars | years +excess (of ≥20) | largest year share of R |
|---|---|---|---|---|---|---|---|---|---|---|---|
| primary rule, 10-bar hold | 1920 | +0.078R | 1.21 | 49% | +0.53% | -0.11% | 3.22 | 37.7R | 8 | 3/10 | 59% |
| primary rule, 30-bar hold | 1920 | +0.205R | 1.38 | 43% | +1.35% | +0.24% | 5.54 | 83.8R | 20 | 6/10 | 37% |
| top quintile instead of decile, volx ≥ 2, 20 bars | 3167 | +0.185R | 1.39 | 47% | +1.21% | +0.35% | 7.22 | 82.9R | 15 | 7/10 | 37% |

## Primary row by year

| year | trades | total R | mean return | mean excess vs Nifty | base rate (all ≥2× vol) |
|---|---|---|---|---|---|
| 2016 | 1 | -1.02 | -7.07% | -4.23% | -1.46% on 6 |
| 2017 | 210 | +19.1 | +0.63% | +0.03% | -0.28% on 746 |
| 2018 | 222 | -31.63 | -1.27% | -2.26% | -2.7% on 897 |
| 2019 | 208 | +19.14 | +0.78% | +0.29% | -0.84% on 931 |
| 2020 | 196 | +104.25 | +4.16% | +1.79% | +0.89% on 826 |
| 2021 | 170 | +71.59 | +2.83% | +1.56% | +0.18% on 788 |
| 2022 | 178 | -11.69 | -0.63% | +0.03% | -0.88% on 880 |
| 2023 | 172 | +103.28 | +3.91% | +2.51% | +1.61% on 899 |
| 2024 | 175 | +20.39 | +0.64% | +0.38% | -0.88% on 934 |
| 2025 | 196 | -9.28 | -0.37% | -0.42% | -1.35% on 1134 |
| 2026 | 192 | +15.53 | +0.63% | -1.11% | -0.94% on 1208 |

## Results drift — the paper reading (rule frozen 21 Nov 2026)

Owner's decision, 21 Nov 2026: the pass by the letter is taken as the paper season the 13 Nov rule prescribes, run as a **frozen re-run** — no setup in the engine, no orders; the rule is fixed and each results season is read off this trade list after it has happened (`reports/pead-results-drift-reading-2026-11-21.md`, written before any forward trade existed). A trade is **forward** when its reaction day is after 2026-11-21; earlier ones had been seen when the rule was frozen and are context, not evidence. **★ = showing promise**: at least +1R and ahead of the NIFTY 50 over the same bars, as of 2026-12-17 — listed first, in bold. The mark describes, it does not select: 23.6% of closed trades on the ten-year record carry it, and an open trade can lose it before it closes.

**No forward trade yet** — the first results season after the freeze is the Dec-quarter one (reaction days in January and February 2027); it is read after 12 Apr 2027, once the results dates have been topped up from home.

### Sep-quarter 2026 results (reaction days Oct–Dec 2026)

60 trades (0 forward, 60 seen before the freeze; 0 still open): +0.461R a trade, mean excess -6.13%; **11 ★** (18%); desk row took 7.

| | symbol | reaction day | reaction | volume × | entry | stop | status | return | R | vs Nifty | desk | forward |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ★ | **PNB** | 2026-10-19 | +4.8% | 5.6 | 2026-10-21 @ 122.68 | 115.28 | time 2026-11-18 | **+21.7%** | **+3.60R** | **+11.5%** | yes |  |
| ★ | **TATACONSUM** | 2026-10-27 | +6.8% | 5.4 | 2026-10-28 @ 998.45 | 950.37 | time 2026-11-26 | **+16.4%** | **+3.41R** | **+2.6%** |  |  |
| ★ | **IGIL** | 2026-10-22 | +10.0% | 14.7 | 2026-10-23 @ 357.54 | 335.5 | time 2026-11-20 | **+17.9%** | **+2.91R** | **+4.2%** | yes |  |
| ★ | **MAHABANK** | 2026-10-27 | +5.1% | 3.0 | 2026-10-28 @ 79.07 | 73.33 | time 2026-11-26 | **+19.0%** | **+2.61R** | **+5.2%** |  |  |
| ★ | **KFINTECH** | 2026-10-27 | +4.9% | 5.5 | 2026-10-28 @ 870.3 | 810.45 | time 2026-11-26 | **+14.2%** | **+2.06R** | **+0.4%** |  |  |
| ★ | **DELHIVERY** | 2026-11-02 | +5.9% | 8.4 | 2026-11-03 @ 409.86 | 382.14 | time 2026-12-02 | **+11.8%** | **+1.74R** | **+2.3%** |  |  |
| ★ | **WELSPUNLIV** | 2026-11-02 | +10.6% | 11.6 | 2026-11-03 @ 245.37 | 220.68 | time 2026-12-02 | **+17.5%** | **+1.74R** | **+8.0%** |  |  |
| ★ | **SAILIFE** | 2026-11-06 | +10.9% | 27.5 | 2026-11-08 @ 1785.77 | 1659.46 | time 2026-12-08 | **+12.3%** | **+1.73R** | **+8.6%** |  |  |
| ★ | **ZENTEC** | 2026-11-02 | +8.3% | 17.8 | 2026-11-03 @ 1672.51 | 1516.69 | time 2026-12-02 | **+15.5%** | **+1.67R** | **+6.0%** |  |  |
| ★ | **ATHERENERG** | 2026-10-26 | +14.1% | 3.1 | 2026-10-27 @ 1609.41 | 1451.01 | time 2026-11-25 | **+16.1%** | **+1.64R** | **+2.7%** | yes |  |
| ★ | **RKFORGE** | 2026-11-02 | +7.6% | 11.1 | 2026-11-03 @ 707.16 | 640.04 | time 2026-12-02 | **+13.5%** | **+1.42R** | **+4.0%** |  |  |
|  | HCLTECH | 2026-10-13 | +8.4% | 7.8 | 2026-10-14 @ 1321.98 | 1246.85 | time 2026-11-12 | +4.3% | +0.76R | -7.0% | yes |  |
|  | BHEL | 2026-10-14 | +4.9% | 4.0 | 2026-10-15 @ 451.18 | 421.6 | stop 2026-10-21 | -6.7% | -1.02R | -7.5% | yes |  |
|  | TARIL | 2026-10-14 | +15.0% | 13.8 | 2026-10-15 @ 351.08 | 319.43 | stop 2026-10-21 | -9.2% | -1.01R | -10.0% |  |  |
|  | TATAELXSI | 2026-10-14 | +5.7% | 11.2 | 2026-10-15 @ 3654.47 | 3419.79 | time 2026-11-13 | +4.8% | +0.74R | -6.4% |  |  |
|  | TECHM | 2026-10-16 | +8.5% | 8.1 | 2026-10-19 @ 881.32 | 825.77 | time 2026-11-17 | -0.2% | -0.03R | -9.9% |  |  |
|  | WIPRO | 2026-10-16 | +6.0% | 3.3 | 2026-10-19 @ 184.28 | 174.07 | time 2026-11-17 | +2.9% | +0.52R | -6.8% |  |  |
|  | LTTS | 2026-10-21 | +10.7% | 108.5 | 2026-10-22 @ 3966.84 | 3636.64 | time 2026-11-19 | +1.6% | +0.19R | -10.3% |  |  |
|  | CYIENT | 2026-10-23 | +7.8% | 25.3 | 2026-10-26 @ 1222.33 | 1109.32 | stop 2026-11-06 | -9.4% | -1.01R | -20.1% |  |  |
|  | COFORGE | 2026-10-26 | +4.9% | 2.1 | 2026-10-27 @ 1981.97 | 1842.28 | time 2026-11-25 | +3.8% | +0.54R | -9.7% |  |  |
|  | DRREDDY | 2026-10-26 | +6.6% | 4.6 | 2026-10-27 @ 1310.96 | 1245.02 | time 2026-11-25 | +6.5% | +1.29R | -7.0% |  |  |
|  | APLAPOLLO | 2026-10-27 | +6.5% | 3.8 | 2026-10-28 @ 2222.33 | 2090.19 | stop 2026-11-20 | -6.1% | -1.02R | -19.5% |  |  |
|  | MANKIND | 2026-10-27 | +8.2% | 4.7 | 2026-10-28 @ 2500.34 | 2330.09 | time 2026-11-26 | +7.2% | +1.06R | -6.6% |  |  |
|  | ONESOURCE | 2026-10-27 | +13.8% | 36.1 | 2026-10-28 @ 1622.43 | 1493.77 | time 2026-11-26 | -4.9% | -0.61R | -18.6% |  |  |
|  | SONACOMS | 2026-10-27 | +8.9% | 8.1 | 2026-10-28 @ 855.33 | 797.82 | time 2026-11-26 | +2.9% | +0.43R | -10.9% |  |  |
|  | KPRMILL | 2026-10-28 | +5.0% | 11.3 | 2026-10-29 @ 1101.65 | 1015.94 | time 2026-11-27 | +10.3% | +1.33R | -2.5% |  |  |
|  | PGEL | 2026-10-28 | +7.2% | 8.9 | 2026-10-29 @ 534.8 | 494.65 | time 2026-11-27 | +6.6% | +0.88R | -6.2% |  |  |
|  | PPLPHARMA | 2026-10-28 | +17.1% | 50.8 | 2026-10-29 @ 232.08 | 214.3 | time 2026-11-27 | -0.6% | -0.08R | -13.4% |  |  |
|  | SYNGENE | 2026-10-28 | +12.2% | 43.5 | 2026-10-29 @ 413.62 | 376.01 | time 2026-11-27 | +8.1% | +0.89R | -4.7% |  |  |
|  | ADANIPORTS | 2026-10-29 | +6.3% | 2.5 | 2026-10-30 @ 1873.81 | 1773.99 | time 2026-11-30 | -1.2% | -0.23R | -15.2% |  |  |
|  | BSOFT | 2026-10-29 | +11.9% | 21.1 | 2026-10-30 @ 336.1 | 301.68 | stop 2026-11-18 | -10.4% | -1.01R | -20.4% |  |  |
|  | CUB | 2026-10-29 | +5.5% | 3.1 | 2026-10-30 @ 226.35 | 207.32 | stop 2026-11-02 | -8.5% | -1.02R | -10.7% |  |  |
|  | JSWENERGY | 2026-10-29 | +5.6% | 7.0 | 2026-10-30 @ 510.76 | 476.66 | time 2026-11-30 | -6.5% | -0.98R | -20.5% |  |  |
|  | ZENSARTECH | 2026-10-29 | +8.1% | 5.5 | 2026-10-30 @ 537.81 | 492.88 | time 2026-11-30 | -2.9% | -0.35R | -16.9% |  |  |
|  | LAURUSLABS | 2026-10-30 | +7.2% | 4.8 | 2026-11-02 @ 2409.61 | 2261.18 | stop 2026-11-03 | -6.3% | -1.02R | -9.6% |  |  |
|  | TRENT | 2026-10-30 | +5.4% | 3.9 | 2026-11-02 @ 3038.95 | 2860.65 | time 2026-12-01 | +9.3% | +1.58R | -3.1% |  |  |
|  | VEDPOWER | 2026-10-30 | +14.7% | 11.3 | 2026-11-02 @ 33.05 | 29.33 | time 2026-12-01 | +5.2% | +0.47R | -7.1% |  |  |
|  | VOGL | 2026-10-30 | +8.5% | 13.1 | 2026-11-02 @ 30.34 | 27.21 | time 2026-12-01 | -2.7% | -0.26R | -15.0% |  |  |
|  | AFFLE | 2026-11-02 | +12.3% | 31.1 | 2026-11-03 @ 1506.26 | 1388.18 | time 2026-12-02 | +7.9% | +1.01R | -1.6% |  |  |
|  | DIXON | 2026-11-02 | +12.0% | 6.0 | 2026-11-03 @ 12360.51 | 11428.66 | time 2026-12-02 | +6.5% | +0.87R | -3.0% |  |  |
|  | ENGINERSIN | 2026-11-02 | +15.0% | 8.9 | 2026-11-03 @ 287.03 | 259.49 | time 2026-12-02 | +6.5% | +0.68R | -3.0% |  |  |
|  | MSUMI | 2026-11-02 | +10.4% | 18.2 | 2026-11-03 @ 38.86 | 36.26 | time 2026-12-02 | +4.6% | +0.68R | -5.0% |  |  |
|  | NH | 2026-11-02 | +6.6% | 5.1 | 2026-11-03 @ 1858.58 | 1751.94 | time 2026-12-02 | +6.5% | +1.13R | -3.0% |  |  |
|  | RELIANCE | 2026-11-02 | +11.6% | 5.8 | 2026-11-03 @ 1289.83 | 1216.45 | time 2026-12-02 | +4.4% | +0.78R | -5.1% |  |  |
|  | SJVN | 2026-11-02 | +5.8% | 7.8 | 2026-11-03 @ 57.19 | 51.64 | time 2026-12-02 | -5.3% | -0.55R | -14.9% |  |  |
|  | MARICO | 2026-11-03 | +10.0% | 8.2 | 2026-11-04 @ 873.31 | 829.16 | time 2026-12-03 | +7.4% | +1.46R | -0.3% |  |  |
|  | TRIDENT | 2026-11-03 | +7.1% | 76.6 | 2026-11-04 @ 24.23 | 22.51 | time 2026-12-03 | -0.4% | -0.05R | -8.1% |  |  |
|  | EMCURE | 2026-11-04 | +9.3% | 8.1 | 2026-11-05 @ 2182.27 | 2026.17 | time 2026-12-04 | +1.1% | +0.16R | -6.1% |  |  |
|  | FRACTAL | 2026-11-04 | +14.0% | 17.3 | 2026-11-05 @ 838.26 | 755.01 | time 2026-12-04 | -2.0% | -0.20R | -9.3% |  |  |
|  | JYOTICNC | 2026-11-04 | +7.0% | 4.1 | 2026-11-05 @ 1060.59 | 956.83 | time 2026-12-04 | +5.4% | +0.55R | -1.9% |  |  |
|  | LINDEINDIA | 2026-11-04 | +9.3% | 13.9 | 2026-11-05 @ 6455.17 | 6029.38 | time 2026-12-04 | +1.9% | +0.29R | -5.3% |  |  |
|  | REDINGTON | 2026-11-04 | +9.4% | 5.1 | 2026-11-05 @ 375.56 | 336.13 | stop 2026-11-06 | -10.6% | -1.01R | -15.1% |  |  |
|  | BALKRISIND | 2026-11-05 | +7.0% | 4.8 | 2026-11-06 @ 2403.6 | 2259.9 | stop 2026-11-13 | -6.1% | -1.02R | -8.6% |  |  |
|  | FINCABLES | 2026-11-08 | +19.2% | 8.2 | 2026-11-09 @ 1324.98 | 1175.51 | stop 2026-11-19 | -11.4% | -1.01R | -13.5% |  |  |
|  | KALYANKJIL | 2026-11-11 | +8.6% | 11.0 | 2026-11-12 @ 676.01 | 622.83 | stop 2026-11-20 | -8.0% | -1.02R | -10.2% |  |  |
|  | CUPID | 2026-11-12 | +8.7% | 4.2 | 2026-11-13 @ 389.48 | 362.46 | stop 2026-11-16 | -7.1% | -1.02R | -7.0% | yes |  |
|  | AMBER | 2026-11-13 | +9.1% | 13.9 | 2026-11-16 @ 6700.03 | 6104.82 | time 2026-12-15 | +0.9% | +0.11R | -2.1% |  |  |
|  | POWERINDIA | 2026-11-13 | +10.7% | 5.9 | 2026-11-16 @ 31942.84 | 29217.84 | time 2026-12-15 | -3.9% | -0.46R | -6.9% |  |  |
|  | BELRISE | 2026-11-16 | +9.2% | 32.5 | 2026-11-17 @ 236.6 | 220.05 | time 2026-12-16 | +3.2% | +0.46R | +1.7% |  |  |
|  | DEEPAKFERT | 2026-11-16 | +7.2% | 13.4 | 2026-11-17 @ 1369.45 | 1268.18 | time 2026-12-16 | +2.0% | +0.28R | +0.6% | yes |  |

## Coverage

96101 events in the file; 59170 on 1945 symbols with no bars (AMJLAND, ANDHRSUGAR, ANTGRAPHIC, ATULAUTO, BAFNAPHARM, BALKRISHNA, BSLIMITED, DSKULKARNI, DWARKESH, INSPIRISYS, JAYAGROGN, KARUNACAB, MAZDA, MUNJALAU, PAISALO, PALREDTEC, PDMJEPAPER, PENINLAND, ROHLTD, RUSHIL, …); 0 outside the bars or the --from/--to window; 1037 without the 21 bars a reaction needs; 10570 not in the NIFTY 500 on the reaction day; **25324 reactions measured**, 25298 of them with a trailing-90-day decile (the first quarter of coverage has none). Reaction-day mapping: 5792 same day (timestamp before 15:30), 14535 next trading day (at or after 15:30, weekend or holiday), 4997 next trading day because the source had no time (board meetings). Primary-row skips: {"gap":63,"duplicate":6}; desk-row skips: {"full":1628,"gap":15,"duplicate":6}.

## Exit reasons (primary)

- stop: 742
- time: 1127
- stop (gap): 51

## How to read this

Drift is the claim that the reaction-day move continues; the base-rate row is what every heavy-volume results day did on average and the primary row has to beat it, not zero. The bottom-decile row is the symmetry check: if it is as positive as the top decile, the market rose and nothing drifted. Membership is point-in-time and the history holds the past members, so there is no survivorship correction left to make; the remaining biases are the ones the hypothesis names (late-night filings reported next morning cannot be told from pre-open filings; the 2× screen is looser in recent years).