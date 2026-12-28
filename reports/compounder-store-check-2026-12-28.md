# Compounder — the public price store against a fresh answer (2026-12-28)

**In one line:** of the 3,152 symbols in the store, 3,083 could be compared with a fresh answer from the store's own source; 0 have a split-sized step inside the window the weekly screen reads (the last 273 sessions), 622 have only dividend-sized steps there, and 2,461 agree throughout it.

Read by `node scripts/compounder-store-check.mjs` (README, known limit C4). The store keeps adjusted closes and restates only the last ten sessions each day, so after a split or a dividend its older bars keep the old scale. A *step* is a date at which stored ÷ fresh moves by more than 0.2% and stays moved; under 5% it is dividend-sized, at or above it split-sized. This run changed nothing in the store.

Store: 2014–2026, last day 2026-12-24, read as every reader reads it: with the corrections of `prices/adjustments.json` applied to 76 symbols; the window starts after 2025-11-21. Asked for 13y of history a symbol.

## The count

| a symbol's stored history | over the whole history | inside the screen's window |
|---|---:|---:|
| agrees with the fresh answer | 2,460 (79.8%) | 2,461 (79.8%) |
| dividend-sized steps only | 623 (20.2%) | 622 (20.2%) |
| at least one split-sized step | 0 (0.0%) | 0 (0.0%) |

Not compared: 0 the source no longer answers for (a symbol that stopped trading — nothing to compare with), 69 with fewer than 30 days in common, 0 whose request failed.

## What the weekly screen reads

The two momentum figures, worked out on the stored bars and on the fresh ones for the same days:

| figure | symbols judged | differ by more than 1 point | by more than 10 points |
|---|---:|---:|---:|
| 126-session return, skipping the last 21 | 3,068 | 129 | 3 |
| % below the 252-session high | 3,083 | 96 | 5 |

This week's quality list (18 names, 18 compared): 0 with a split-sized step in the window, 4 with dividend-sized steps only, 0 whose figures differ by more than a point.

## The split-sized steps

| | a split or spin-off on record within three weeks | none on record |
|---|---:|---:|
| inside the window | 0 | 0 |
| earlier | 0 | 0 |

A step with no split on record is a large one-off payout, a spin-off the source adjusts as a dividend, or unexplained.

## What this does not say

- It compares the store with its own source on the day of the run. Where the source is itself wrong, both are.
- Days on which either close is under $0.25 are left out: at four decimals their ratio is rounding.
- A symbol the source no longer answers for cannot be checked; its stored history ends where it ended.
- The paper record does not read the store for its returns, and the third hypothesis's test never did. This is about the weekly v0.2 report's momentum columns and anything later built on the store.

## The choice (owner)

**Reload** the symbols with a split-sized step (their whole history written afresh — a one-off growth of the repository by about the size of those series), **or leave** them and say so on the weekly report. Dividend-sized steps are a difference of definition and can be left either way.
