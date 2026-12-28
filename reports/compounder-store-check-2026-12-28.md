# Compounder — the public price store against a fresh answer (2026-12-28)

**In one line:** of the 3,152 symbols in the store, 3,084 could be compared with a fresh answer from the store's own source; 2 have a split-sized step inside the window the weekly screen reads (the last 273 sessions), 619 have only dividend-sized steps there, and 2,463 agree throughout it.

Read by `node scripts/compounder-store-check.mjs` (README, known limit C4). The store keeps adjusted closes and restates only the last ten sessions each day, so after a split or a dividend its older bars keep the old scale. A *step* is a date at which stored ÷ fresh moves by more than 0.2% and stays moved; under 5% it is dividend-sized, at or above it split-sized. This run changed nothing in the store.

Store: 2014–2026, last day 2026-12-24, read as every reader reads it: with the corrections of `prices/adjustments.json` applied to 76 symbols; the window starts after 2025-11-21. Asked for 13y of history a symbol.

## The count

| a symbol's stored history | over the whole history | inside the screen's window |
|---|---:|---:|
| agrees with the fresh answer | 2,462 (79.8%) | 2,463 (79.9%) |
| dividend-sized steps only | 619 (20.1%) | 619 (20.1%) |
| at least one split-sized step | 3 (0.1%) | 2 (0.1%) |

Not compared: 0 the source no longer answers for (a symbol that stopped trading — nothing to compare with), 68 with fewer than 30 days in common, 0 whose request failed.

## What the weekly screen reads

The two momentum figures, worked out on the stored bars and on the fresh ones for the same days:

| figure | symbols judged | differ by more than 1 point | by more than 10 points |
|---|---:|---:|---:|
| 126-session return, skipping the last 21 | 3,068 | 129 | 3 |
| % below the 252-session high | 3,084 | 97 | 5 |

This week's quality list (18 names, 18 compared): 0 with a split-sized step in the window, 4 with dividend-sized steps only, 0 whose figures differ by more than a point.

### More than 10 points apart (6 symbols)

| symbol | steps found | largest | return, stored → fresh | below high, stored → fresh | days compared, from |
|---|---:|---|---:|---:|---|
| JOB | 0 | none | 2373.9% → -17.5% | 2% → 9.3% | 3,056, 2014-10-30 |
| TOVX | 0 | none | 727.6% → -72.4% | 61.3% → 86.4% | 3,056, 2014-10-30 |
| FNGR | 1 | split-sized | — → — | 0% → 98.7% | 107, 2026-07-17 |
| ACH | 1 | split-sized | — → — | 35% → 97.8% | 102, 2026-07-17 |
| LAB | 0 | none | -33.3% → -33.5% | 8.1% → 66.1% | 3,031, 2014-10-30 |
| SUPN | 19 | split-sized | -36% → 3.6% | 39.6% → 0% | 3,016, 2014-12-29 |

**FNGR** — stored ÷ fresh moves on: 2026-12-08 +9900%.

**ACH** — stored ÷ fresh moves on: 2026-12-02 +2900%.

**SUPN** — stored ÷ fresh moves on: 2017-04-28 -1.81%, 2018-01-12 -3.42%, 2018-11-26 +1.59%, 2019-05-13 -12%, 2020-01-30 -4.41%, 2020-09-18 -3.79%, 2021-11-01 +1.34%, 2024-03-28 +1.05%, 2024-08-02 -2.31%, 2025-11-11 +0.94%, 2026-01-05 -1.57%, 2026-08-14 +0.30%, 2026-08-18 +0.67%, 2026-08-31 +0.92%, 2026-09-22 +0.40%, 2026-10-06 +0.41%, 2026-10-08 -0.24%, 2026-10-12 -0.31%, 2026-10-14 -0.83%.

A symbol here with no step, or only dividend-sized ones, differs for another reason — single bars that are off without staying off, a run of days the two do not share, or several small steps that add up. It is to be read by hand.

## The split-sized steps

| | a split or spin-off on record within three weeks | none on record |
|---|---:|---:|
| inside the window | 2 | 0 |
| earlier | 0 | 1 |

A step with no split on record is a large one-off payout, a spin-off the source adjusts as a dividend, or unexplained.

### Inside the window (2 symbols)

| symbol | step on | stored ÷ fresh moves by a factor of | split on record | return, stored → fresh | below high, stored → fresh |
|---|---|---:|---|---:|---:|
| FNGR | 2026-12-08 | 100 | 1:100 on 2026-12-18 | — → — | 0% → 98.7% |
| ACH | 2026-12-02 | 30 | 1:30 on 2026-12-15 | — → — | 35% → 97.8% |

## What this does not say

- It compares the store with its own source on the day of the run. Where the source is itself wrong, both are.
- Rounding: the source's closes are held to the cent, so under $5 a move is judged against what one cent is worth at that price — 5% at 20 cents — and a step smaller than that cannot be told from rounding. Days on which either close is under $0.01 are left out.
- A symbol the source no longer answers for cannot be checked; its stored history ends where it ended.
- The paper record does not read the store for its returns, and the third hypothesis's test never did. This is about the weekly v0.2 report's momentum columns and anything later built on the store.

## The choice, as made (28 Dec 2026; README, C4b)

The store is **repaired where it is read**: a split-sized step is entered in `prices/adjustments.json`, every reader applies it, and the daily job records a new one before it overwrites the bars that show it. A split-sized step counted above is one the file does not hold yet — `node scripts/compounder-prices-us.mjs --adjust-from <this report's .json>` enters it. Dividend-sized steps are a difference of definition and are left.
