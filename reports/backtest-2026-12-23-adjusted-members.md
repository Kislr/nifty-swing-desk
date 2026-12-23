# Backtest — 2026-12-23-adjusted-members

History 2017-02-01 → 2026-12-22 (2511 days, 895 symbols). Parameters: {"minRR":2,"capital":500000,"riskPct":1,"maxPos":25,"maxPositions":4,"maxHold":15,"minScore":50,"costBps":30,"warmup":60,"exit":"time","sectorBump":15,"volumeBump":10,"gate":0,"fill":"next","universe":"all","members":true}. Setups: all.

## Overall

| slice | trades | win rate | expectancy | profit factor | total | max DD | avg bars | P&L (fixed ₹5,00,000) |
|---|---|---|---|---|---|---|---|---|
| all | 897 | 42% | -0.03R | 0.92 | -30.8R | 50.4R | 10.7 | ₹-1,06,218 |

## By setup

| slice | trades | win rate | expectancy | profit factor | total | max DD | avg bars | P&L (fixed ₹5,00,000) |
|---|---|---|---|---|---|---|---|---|
| Pullback buy | 382 | 43% | -0.03R | 0.93 | -12.7R | 30.5R | 10.8 | ₹-23,008 |
| 52W breakout | 515 | 41% | -0.04R | 0.92 | -18.1R | 30.7R | 10.6 | ₹-83,210 |

## By score band

| slice | trades | win rate | expectancy | profit factor | total | max DD | avg bars | P&L (fixed ₹5,00,000) |
|---|---|---|---|---|---|---|---|---|
| 50-59 | 7 | 71% | 0.43R | 3.14 | 3.0R | 1.0R | 11.6 | ₹12,905 |
| 60-69 | 57 | 46% | -0.00R | 0.99 | -0.2R | 3.6R | 11.1 | ₹-12,518 |
| 70+ | 833 | 41% | -0.04R | 0.91 | -33.7R | 50.9R | 10.7 | ₹-1,06,605 |

## By year

| slice | trades | win rate | expectancy | profit factor | total | max DD | avg bars | P&L (fixed ₹5,00,000) |
|---|---|---|---|---|---|---|---|---|
| 2017 | 74 | 49% | 0.02R | 1.06 | 1.6R | 11.4R | 11.8 | ₹-6,898 |
| 2018 | 94 | 40% | -0.08R | 0.83 | -7.9R | 18.1R | 10.1 | ₹-21,672 |
| 2019 | 86 | 33% | -0.15R | 0.67 | -13.2R | 18.6R | 11.3 | ₹-32,287 |
| 2020 | 84 | 45% | 0.11R | 1.28 | 9.7R | 9.8R | 11.2 | ₹54,670 |
| 2021 | 101 | 43% | -0.00R | 1.00 | -0.2R | 15.1R | 9.7 | ₹-13,788 |
| 2022 | 94 | 34% | -0.19R | 0.62 | -18.2R | 20.3R | 10.4 | ₹-55,452 |
| 2023 | 93 | 43% | 0.04R | 1.10 | 3.9R | 11.2R | 10.4 | ₹3,024 |
| 2024 | 93 | 55% | 0.17R | 1.45 | 16.0R | 9.0R | 10.7 | ₹48,791 |
| 2025 | 85 | 42% | -0.07R | 0.85 | -6.3R | 16.9R | 11.4 | ₹-33,628 |
| 2026 | 93 | 35% | -0.18R | 0.66 | -16.3R | 19.5R | 10.3 | ₹-48,978 |

## Exit reasons

- breakeven stop: 27
- time stop: 438
- stop: 287
- target: 104
- gap through stop: 34
- gap above target: 7

## Universe: point-in-time NIFTY 500 membership

Each day's analysis and the momentum ranking saw only that day's members (`data/membership/members.json`: 74 events, 2017-01-23 → 2026-11-12). 895 names were members at some point; 894 have bars, 1 do not yet (left the index before the history was loaded; the owner's past-members price load fills them in); 1 symbols with bars were never members and were never seen. Until the past members have bars this removes the future members only.

## How to read this

Expectancy is the average R (multiple of the initial risk) per trade after costs; above +0.2R with a profit factor above 1.3 over 100+ trades is a system worth trading small. Max DD is the deepest peak-to-trough fall in cumulative R: with 1% risk per trade, 10R of drawdown ≈ 10% of capital. The P&L column uses fixed-fraction sizing at the configured capital with no compounding. Fewer than ~60 trades in a slice is noise.

Known simplifications: fills assume the stop order is working at the open; no partial exits; survivorship bias if the universe list is today's constituents (names that left the index are absent); corporate actions (splits, bonuses) are not adjusted in bhavcopy data and can produce false stop-outs on ex-dates.