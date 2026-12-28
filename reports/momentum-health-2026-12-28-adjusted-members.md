# Momentum health — what followed each colour (2026-12-28)

**In one line:** the conditions written before the run do not all hold — the colour is a description of the price, not a warning: over the next 21 sessions a name on the list to hold returned +2.28% on average from an *intact* day, +1.72% from a *slowing* day and +1.57% from a *breaking* day.

Run by `node scripts/backtest-momentum-health.mjs` on 2017-06-12 → 2026-12-28 (2,366 sessions), corporate actions applied, point-in-time NIFTY 500 membership. The measures and the three conditions are in `MOMENTUM-HEALTH.md` and were committed before this run. Nothing here changes a rule.

## 1. What followed each colour

Averages over name-days: one name on one day. A name that keeps a colour for twenty days is twenty lines of nearly the same thing, so the counts overstate the evidence; the by-year table is the guard.

### The list to hold (the top 15 after the sector cap)

| colour that day | name-days | next 5 sessions | next 10 | next 21 | down after 21 | fell 10%+ within 21 | out of the top 30 after 21 |
|---|---:|---:|---:|---:|---:|---:|---:|
| **intact** (47% of days) | 16,571 | +0.63% | +1.32% | +2.28% | 47% | 29% | 18% |
| **slowing** (25% of days) | 8,739 | +0.26% | +0.54% | +1.72% | 47% | 29% | 35% |
| **breaking** (28% of days) | 10,015 | +0.18% | +0.41% | +1.57% | 48% | 28% | 56% |
| any colour | 35,325 | +0.41% | +0.87% | +1.94% | 47% | 29% | 33% |
| tagged *stretched* | 2,659 | +1.21% | +2.51% | +4.34% | 49% | 39% | 17% |
| not stretched | 32,666 | +0.35% | +0.73% | +1.74% | 47% | 28% | 34% |

### Every name ranked 30 or better

| colour that day | name-days | next 5 sessions | next 10 | next 21 | down after 21 | fell 10%+ within 21 | out of the top 30 after 21 |
|---|---:|---:|---:|---:|---:|---:|---:|
| **intact** (39% of days) | 27,376 | +0.49% | +1.06% | +1.99% | 47% | 27% | 22% |
| **slowing** (21% of days) | 14,848 | +0.33% | +0.65% | +1.72% | 47% | 27% | 43% |
| **breaking** (40% of days) | 28,350 | +0.33% | +0.69% | +1.67% | 47% | 24% | 63% |
| any colour | 70,574 | +0.39% | +0.82% | +1.80% | 47% | 26% | 43% |
| tagged *stretched* | 3,945 | +0.96% | +1.90% | +3.49% | 48% | 39% | 18% |
| not stretched | 66,629 | +0.36% | +0.76% | +1.70% | 47% | 25% | 45% |

### Year by year — the list to hold, average return over the next 21 sessions

| year | from an intact day | from a breaking day | intact ahead? |
|---|---:|---:|---|
| 2017 | +4.90% (952) | +5.30% (416) | no |
| 2018 | -2.30% (1,377) | -0.81% (1,375) | no |
| 2019 | +1.69% (1,808) | +3.73% (985) | no |
| 2020 | +5.02% (1,986) | +4.39% (879) | yes |
| 2021 | +6.81% (1,901) | +2.20% (812) | yes |
| 2022 | -1.53% (1,574) | +3.32% (1,149) | no |
| 2023 | +6.77% (1,851) | +1.75% (920) | yes |
| 2024 | +0.57% (1,819) | +0.49% (1,002) | yes |
| 2025 | -1.94% (1,463) | -1.33% (1,383) | no |
| 2026 | +0.94% (1,598) | +1.08% (1,058) | no |

## 2. The engine's own trades

624 closed trades of the engine as the paper book runs it. Over all the days a share was held: intact 39%, slowing 20%, breaking 41%.

| how the trade ended | trades | colour 5 sessions before: intact / slowing / breaking | colour 10 sessions before: intact / slowing / breaking |
|---|---:|---|---|
| below rank 30 | 274 | 13% / 4% / 83% (of 273) | 13% / 13% / 75% (of 264) |
| trailing stop | 234 | 20% / 22% / 58% (of 234) | 33% / 28% / 39% (of 221) |
| ineligible | 116 | 5% / 3% / 93% (of 107) | 4% / 10% / 86% (of 100) |

### From the first warning to the sale the engine made

For each trade that showed the colour on a day it was held: the return from that day's close to the close the engine sold at. Below zero, the share went on to be sold lower — leaving at the warning would have kept that much; above zero, leaving would have given it up. What the freed money would have done next is not counted.

| from | trades that showed it | sessions to the sale, average | average return to the sale | median | sold lower than the warning close | of which ended on the trailing stop: average |
|---|---:|---:|---:|---:|---:|---:|
| the first *breaking* close | 614 | 35 | +2.31% | -2.46% | 57% | -3.36% (227) |
| the first *slowing or breaking* close | 623 | 42 | +3.70% | -2.26% | 56% | +0.30% (233) |

## 3. The reading (conditions written before the run)

1. **Green > amber > red over 21 sessions, green ahead of red by 1.5 points or more** — +2.28% / +1.72% / +1.57%; the order holds, the gap is 0.72 points → **not met**.
2. **Green ahead of red in at least 7 of the years** — ahead in 4 of 10 → **not met**.
3. **Trades that ended on the trailing stop: amber or red 10 sessions before at 1.5 times the usual rate** — 67% of them, against 61% of all held days: 1.09 times → **not met**.

**Not all three hold: the colour is shown as a description of the price, with this result in its explanation, and is not called a warning.**

## What this does not say

- It is not a test of a sell rule. Section 2's last table is the first evidence about one; a rule would need its own hypothesis, bar and portfolio run.
- A fall inside one session gives no warning: the colour reads closes.
- The measures were not tuned. Other numbers would give other tables; trying them until one looks good would make the result worthless.
