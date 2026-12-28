# Compounder — the public price store against a fresh answer (2026-12-28)

**In one line:** of the 3,152 symbols in the store, 3,086 could be compared with a fresh answer from the store's own source; 4 have a split-sized step inside the window the weekly screen reads (the last 273 sessions), 619 have only dividend-sized steps there, and 2,463 agree throughout it.

Read by `node scripts/compounder-store-check.mjs` (README, known limit C4). The store keeps adjusted closes and restates only the last ten sessions each day, so after a split or a dividend its older bars keep the old scale. A *step* is a date at which stored ÷ fresh moves by more than 0.2% and stays moved; under 5% it is dividend-sized, at or above it split-sized. This run changed nothing in the store.

Store: 2014–2026, last day 2026-12-24, read as every reader reads it: with the corrections of `prices/adjustments.json` applied to 78 symbols; the window starts after 2025-11-21. Asked for 13y of history a symbol.

## The count

| a symbol's stored history | over the whole history | inside the screen's window |
|---|---:|---:|
| agrees with the fresh answer | 2,462 (79.8%) | 2,463 (79.8%) |
| dividend-sized steps only | 620 (20.1%) | 619 (20.1%) |
| at least one split-sized step | 4 (0.1%) | 4 (0.1%) |

Not compared: 0 the source no longer answers for (a symbol that stopped trading — nothing to compare with), 66 with fewer than 30 days in common, 0 whose request failed.

## What the weekly screen reads

The two momentum figures, worked out on the stored bars and on the fresh ones for the same days:

| figure | symbols judged | differ by more than 1 point | by more than 10 points |
|---|---:|---:|---:|
| 126-session return, skipping the last 21 | 3,069 | 129 | 3 |
| % below the 252-session high | 3,086 | 95 | 3 |

This week's quality list (18 names, 18 compared): 0 with a split-sized step in the window, 4 with dividend-sized steps only, 0 whose figures differ by more than a point.

### More than 10 points apart (4 symbols)

| symbol | steps found | largest | return, stored → fresh | below high, stored → fresh | days compared, from |
|---|---:|---|---:|---:|---|
| JOB | 1 | split-sized | 2373.9% → -17.5% | 2% → 9.3% | 3,056, 2014-10-30 |
| TOVX | 1 | split-sized | 727.6% → -72.4% | 61.3% → 86.4% | 3,056, 2014-10-30 |
| LAB | 1 | split-sized | -33.3% → -33.5% | 8.1% → 66.1% | 3,031, 2014-10-30 |
| SUPN | 144 | split-sized | -36% → 3.6% | 39.6% → 0% | 3,016, 2014-12-29 |

**JOB** — stored ÷ fresh moves on: 2026-10-27 +2900%.

**TOVX** — stored ÷ fresh moves on: 2026-11-18 +2900%.

**LAB** — stored ÷ fresh moves on: 2026-11-16 +3408%.

**SUPN** — stored ÷ fresh moves on: 2022-10-28 -16%, 2023-01-03 +7.52%, 2023-02-07 -6.52%, 2023-02-16 +24%, 2023-03-01 +6.74%, 2023-06-12 -10%, 2023-06-26 -9.62%, 2023-10-23 -12%, 2023-10-31 +6.15%, 2023-11-09 +32%, 2024-01-02 -7.40%, 2024-01-23 -7.06%, 2024-02-22 -14%, 2024-03-28 +1.05%, 2024-04-25 +6.50%, 2024-05-28 -11%, 2024-07-09 +54%, 2024-07-25 -16%, 2024-08-02 -2.31%, 2024-09-05 +15%, 2024-10-10 +29%, 2025-02-04 +14%, 2025-02-26 -11%, 2025-04-24 -18%, 2025-07-22 -8.22%, 2025-07-31 -11%, 2025-10-30 -16%, 2025-11-11 +0.94%, 2025-12-19 +5.03%, 2026-01-05 -1.57%, 2026-04-30 -12%, 2026-06-03 -6.91%, 2026-08-14 +0.30%, 2026-08-18 +0.67%, 2026-08-31 +0.92%, 2026-09-22 +0.40%, 2026-10-06 +0.41%, 2026-10-08 -0.24%, 2026-10-12 -0.31%, 2026-10-14 -0.83% (the last 40 of 144).

**JOB** — its largest one-day moves of stored ÷ fresh inside the window: 2026-10-27 +2857%, 2026-10-29 +1.16%, 2026-10-28 +0.29%.

**TOVX** — its largest one-day moves of stored ÷ fresh inside the window: 2026-11-18 +2986%, 2026-11-19 -2.78%.

**LAB** — its largest one-day moves of stored ÷ fresh inside the window: 2026-11-16 +3382%, 2026-11-10 +1.37%, 2026-09-04 +1.24%, 2026-11-09 -1.23%, 2026-11-11 -1.21%, 2026-11-05 -1.03%.

**SUPN** — its largest one-day moves of stored ÷ fresh inside the window: 2026-10-21 -35%, 2026-08-03 +10%, 2026-04-30 -8.20%, 2025-12-19 +5.44%, 2026-06-03 -4.92%, 2026-07-08 +5.06%.

A symbol here with no step, or only dividend-sized ones, differs for another reason — single bars that are off without staying off, a run of days the two do not share, or several small steps that add up. It is to be read by hand.

## The split-sized steps

| | a split or spin-off on record within three weeks | none on record |
|---|---:|---:|
| inside the window | 3 | 2 |
| earlier | 0 | 123 |

A step with no split on record is a large one-off payout, a spin-off the source adjusts as a dividend, or unexplained.

### Inside the window (4 symbols)

| symbol | step on | stored ÷ fresh moves by a factor of | split on record | return, stored → fresh | below high, stored → fresh |
|---|---|---:|---|---:|---:|
| LAB | 2026-11-16 | 35.075 | 1:35 on 2026-11-30 | -33.3% → -33.5% | 8.1% → 66.1% |
| JOB | 2026-10-27 | 30 | 1:30 on 2026-11-10 | 2373.9% → -17.5% | 2% → 9.3% |
| TOVX | 2026-11-18 | 30 | 1:30 on 2026-12-02 | 727.6% → -72.4% | 61.3% → 86.4% |
| SUPN | 2026-04-30 | 1.138 | — | -36% → 3.6% | 39.6% → 0% |

## What this does not say

- It compares the store with its own source on the day of the run. Where the source is itself wrong, both are.
- Rounding: the source's closes are held to the cent, so under $5 a move is judged against what one cent is worth at that price — 5% at 20 cents — and a step smaller than that cannot be told from rounding. Days on which either close is under $0.01 are left out.
- A symbol the source no longer answers for cannot be checked; its stored history ends where it ended.
- The paper record does not read the store for its returns, and the third hypothesis's test never did. This is about the weekly v0.2 report's momentum columns and anything later built on the store.

## The choice, as made (28 Dec 2026; README, C4b)

The store is **repaired where it is read**: a split-sized step is entered in `prices/adjustments.json`, every reader applies it, and the daily job records a new one before it overwrites the bars that show it. A split-sized step counted above is one the file does not hold yet — `node scripts/compounder-prices-us.mjs --adjust-from <this report's .json>` enters it. Dividend-sized steps are a difference of definition and are left.
