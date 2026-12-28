# Momentum health — a colour on each name

*Asked for by the owner on 28 Dec 2026. Written down on 28 Dec 2026, before the test below was run. The code is `healthOf` in `momentum.js`.*

## What it is

A label on every name in the momentum section: **intact** (green), **slowing** (amber) or **breaking** (red), and beside any of them a tag, **stretched**. It describes what the closing prices have done. It is not a rule: the engine's exits stay the 20% trailing stop on closes and the sale below rank 30 at a rebalance, and nothing in the engine reads the colour.

The reason for it: the trailing stop limits a loss, and says nothing until it is hit. A name that has stopped making highs, is sliding down the ranking and has closed under its averages looks the same on the list as one still climbing — until it is gone from the list.

## The measures (all on daily closes)

**Breaking (red)** — any one of:

1. Closed under its 50-session average **and** is down over the last 21 sessions.
2. 15% or more below its highest close of the last 252 sessions. A name more than 20% below it leaves the list, so this is three quarters of the way there.
3. No longer on the ranked list, or ranked within 5 places of the sell line (26 or lower, against the sale below 30).

**Slowing (amber)** — closed under its 50-session average, **or any two** of:

1. Fell 5 or more places in the ranking over 10 sessions.
2. No new closing high for 15 sessions (against the highest close of the last 63).
3. Flat or down over the last 21 sessions.
4. Closed under its 20-session average.
5. 10% or more below its highest close of the last 252 sessions.
6. Two or more heavy falls in the last 10 sessions — a day down 2% or more on at least 1.5 times its average turnover of the 50 sessions before.

**Intact (green)** — none of the above.

**Stretched** (a tag, with any colour) — closed 25% or more above its 50-session average. This is a different thing from fading: it says the price has run far ahead of its own trend, which is when a pull-back is most often talked about.

Every number above is a convention chosen before looking at what followed. None was fitted.

## The test (to be run once, on the ten-year history, with these numbers)

`node scripts/backtest-momentum-health.mjs` — the same bars, corporate actions and point-in-time NIFTY 500 membership as the momentum backtest.

**What followed each colour.** For every day and every name on the list to hold (the top 15 after the sector cap), and separately for every name ranked 30 or better: the colour that day, the return over the next 5, 10 and 21 sessions, whether the close fell 10% or more below that day's close within 21 sessions, and whether the name was still ranked 30 or better 21 sessions later.

**The engine's own trades.** For every trade of the engine as the paper book runs it: the colour on each day it was held; for each way a trade ended (trailing stop, rank, ineligible), the colour 5 and 10 sessions before the end; and for every trade that turned red (and, separately, amber) while held, the return from the close of the first such day to the close it was actually sold at — what leaving at the first warning would have saved or cost against doing nothing.

## How it will be read (written before the run)

The colour **earns the word "warning"** if all three hold for the list to hold:

1. The average return over the next 21 sessions runs green > amber > red, and green is ahead of red by 1.5 percentage points or more.
2. Green is ahead of red in at least 7 of the 10 full calendar years.
3. Of the engine's trades that ended on the trailing stop, the share that were amber or red 10 sessions before the end is at least 1.5 times the share of all held days that are amber or red.

If any fails, the colour is still an honest description of the price, and it is shown as that — with the result of this test in its explanation — and not called a warning.

Either way it stays information. Turning a colour into a sell rule would be a separate hypothesis with its own bar, written before its own run. The last line of the trades section — what leaving at the first red would have saved or cost — is the first evidence for or against that, not the test of it.

## Limits known before the run

- Days overlap: a name that is red for twenty days running is twenty observations of nearly the same thing. The averages are honest, the counts overstate how much independent evidence there is. The by-year table is the guard against that.
- The colour uses closes only. A fall that happens in one session — a result, a regulatory order — gives no warning by construction.
- A strong name wobbles. On 5 Nov 2026 every moving-average exit tried on the swing engine made it worse. The test may well show that amber is mostly noise.
