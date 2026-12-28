# Compounder — the public price store against a fresh answer (2026-12-28)

**In one line:** of the 3,152 symbols in the store, 3,085 could be compared with a fresh answer from the store's own source; 74 have a split-sized step inside the window the weekly screen reads (the last 273 sessions), 620 have only dividend-sized steps there, and 2,391 agree throughout it.

Read by `node scripts/compounder-store-check.mjs` (README, known limit C4). The store keeps adjusted closes and restates only the last ten sessions each day, so after a split or a dividend its older bars keep the old scale. A *step* is a date at which stored ÷ fresh moves by more than 0.2% and stays moved; under 5% it is dividend-sized, at or above it split-sized. This run changed nothing in the store.

Store: 2014–2026, last day 2026-12-24; the window starts after 2025-11-21. Asked for 13y of history a symbol.

## The count

| a symbol's stored history | over the whole history | inside the screen's window |
|---|---:|---:|
| agrees with the fresh answer | 2,389 (77.4%) | 2,391 (77.5%) |
| dividend-sized steps only | 620 (20.1%) | 620 (20.1%) |
| at least one split-sized step | 76 (2.5%) | 74 (2.4%) |

Not compared: 0 the source no longer answers for (a symbol that stopped trading — nothing to compare with), 67 with fewer than 30 days in common, 0 whose request failed.

## What the weekly screen reads

The two momentum figures, worked out on the stored bars and on the fresh ones for the same days:

| figure | symbols judged | differ by more than 1 point | by more than 10 points |
|---|---:|---:|---:|
| 126-session return, skipping the last 21 | 3,069 | 180 | 44 |
| % below the 252-session high | 3,085 | 158 | 45 |

This week's quality list (18 names, 18 compared): 0 with a split-sized step in the window, 4 with dividend-sized steps only, 0 whose figures differ by more than a point.

## The split-sized steps

| | a split or spin-off on record within three weeks | none on record |
|---|---:|---:|
| inside the window | 67 | 12 |
| earlier | 2 | 3 |

A step with no split on record is a large one-off payout, a spin-off the source adjusts as a dividend, or unexplained.

### Inside the window (74 symbols)

| symbol | step on | stored ÷ fresh moves by a factor of | split on record | return, stored → fresh | below high, stored → fresh |
|---|---|---:|---|---:|---:|
| VWAV | 2026-11-23 | 200.001 | 1:200 on 2026-12-07 | -75.6% → -99.9% | 99.6% → 100% |
| PARA | 2026-11-18 | 100 | 1:100 on 2026-11-23 | -53.4% → -100% | 94.1% → 100% |
| CDT | 2026-12-08 | 80 | 1:80 on 2026-12-21 | -99.9% → -100% | 100% → 100% |
| XXII | 2026-10-23 | 58 | 1:58 on 2026-11-05 | -94.6% → -99.9% | 99.5% → 100% |
| QNME | 2026-12-08 | 50 | 1:50 on 2026-12-21 | -48.5% → -48.5% | 50.3% → 95.7% |
| ARAI | 2026-10-30 | 48 | 1:48 on 2026-11-12 | 32.4% → -97.2% | 68.9% → 99.4% |
| ARAY | 2026-10-27 | 40 | 1:40 on 2026-11-09 | 360% → -88.5% | 0% → 84.8% |
| ATYR | 2026-10-21 | 40 | 1:40 on 2026-10-29 | 694.6% → -80.1% | 25.7% → 86.6% |
| ITP | 2026-11-10 | 40 | 1:40 on 2026-11-23 | 428.9% → -86.8% | 26.1% → 90.9% |
| IPDN | 2026-09-14 | 39.667 | 1:30 on 2026-09-14 | -3.6% → -97.6% | 87.6% → 98.9% |
| SNTI | 2026-11-11 | 33 | 1:33 on 2026-11-19 | 44.3% → -95.6% | 77.2% → 98.5% |
| BLNK | 2026-11-27 | 30.021 | 1:30 on 2026-12-11 | -60.7% → -60.7% | 26% → 77.9% |
| ADGM | 2026-10-27 | 30 | 1:30 on 2026-11-09 | -7.9% → -96.9% | 67.8% → 97.9% |
| ASBP | 2026-05-11 | 30 | 1:30 on 2026-05-11 | 66.6% → 66.6% | 16.3% → 95.5% |
| CYAB | 2026-11-10 | 30 | 1:30 on 2026-11-23 | -7.6% → -96.9% | 67.4% → 98.8% |
| JSPR | 2026-10-27 | 30 | 1:30 on 2026-11-06 | 1374.5% → -50.8% | 12.8% → 76.1% |
| KALA | 2026-11-17 | 30 | 1:30 on 2026-11-16 | -67.3% → -98.9% | 97.8% → 99.9% |
| OPTT | 2026-01-02 | 30 | — | -96.1% → -96.1% | 98.8% → 99.8% |
| CENN | 2026-12-02 | 25 | 1:25 on 2026-12-14 | -48.8% → -48.8% | 87.3% → 99.5% |
| CODX | 2026-11-11 | 25 | 1:25 on 2026-11-24 | -46% → -97.8% | 95.4% → 99.8% |
| JAGX | 2026-11-11 | 25 | 1:25 on 2026-11-24 | -73.2% → -98.9% | 99.2% → 100% |
| OLB | 2026-12-08 | 25 | 1:25 on 2026-12-21 | -14.6% → -14.6% | 58.8% → 93.8% |
| GOVX | 2026-10-29 | 24 | 1:24 on 2026-11-11 | 24.1% → -94.8% | 70% → 98.8% |
| SLXN | 2026-10-29 | 24 | 1:24 on 2026-11-11 | -76.9% → -99% | 95.6% → 99.8% |
| TRNR | 2026-12-08 | 22 | 1:22 on 2026-12-21 | -87.1% → -87.1% | 98.8% → 99.9% |
| NIXX | 2026-11-09 | 20 | 1:20 on 2026-11-20 | 235.4% → -83.2% | 46.6% → 93.5% |
| VIVS | 2026-11-23 | 20 | 1:20 on 2026-12-07 | 252.9% → -82.4% | 44.4% → 93.5% |
| PMCB | 2026-11-03 | 19 | 1:19 on 2026-11-13 | 484.2% → -69.3% | 45.4% → 77.6% |
| LSTA | 2026-11-10 | 15 | 1:15 on 2026-11-23 | 293.9% → -73.7% | 26.9% → 81.4% |
| VIVK | 2026-11-16 | 15 | 1:15 on 2026-12-01 | -99.4% → -100% | 100% → 100% |
| AUUD | 2026-11-10 | 14.084 | 71:1000 on 2026-11-23 | 69.3% → -88% | 93.8% → 99.6% |
| CRIS | 2026-11-18 | 12 | 1:12 on 2026-12-01 | -61.5% → -96.8% | 96.7% → 99.7% |
| OFAL | 2026-10-27 | 10.003 | 1:10 on 2026-11-10 | -27.7% → -92.8% | 82.3% → 98.2% |
| BFRG | 2026-11-16 | 10 | 1:10 on 2026-11-30 | 448.3% → -45.2% | 60.3% → 88.5% |
| CYPH | 2026-11-27 | 10 | 1:10 on 2026-12-11 | 46.7% → 46.7% | 33.7% → 67% |
| ENHA | 2026-10-19 | 10 | 1:10 on 2026-10-29 | 119.5% → -78.1% | 50.9% → 93.5% |
| IGC | 2026-12-02 | 10 | 1:10 on 2026-12-15 | -26.5% → -26.5% | 2.1% → 35.6% |
| INM | 2026-10-22 | 10 | 1:10 on 2026-11-05 | — → — | 26.3% → 26.3% |
| KAPA | 2026-12-08 | 10 | 1:10 on 2026-12-21 | -87.9% → -87.9% | 74.2% → 97.4% |
| ONCO | 2026-10-23 | 10 | 1:10 on 2026-11-06 | 157.3% → -74.3% | 99% → 99.9% |
| RIME | 2026-11-10 | 10 | 1:10 on 2026-11-23 | -54.8% → -95.5% | 92.8% → 99.3% |
| SGLY | 2026-11-13 | 10 | 1:10 on 2026-11-27 | -34.2% → -93.4% | 61.7% → 96.2% |
| RLYB | 2026-11-23 | 9.853 | 1:2 on 2026-11-23 | — → — | 60.6% → 10.2% |
| APVO | 2026-12-08 | 9 | 1:9 on 2026-12-21 | -92.7% → -92.7% | 87.8% → 98.6% |
| NUWE | 2026-10-27 | 9 | 1:9 on 2026-10-27 | -90% → -98.9% | 96.4% → 99.6% |
| PCSA | 2026-12-02 | 9 | 1:9 on 2026-12-14 | -40.2% → -40.2% | 17.1% → 51.8% |
| PFSA | 2026-11-13 | 8 | 1:8 on 2026-11-27 | -94% → -99.3% | 99.8% → 100% |
| SNDK | 2026-11-06 | 8 | 8:1 on 2026-11-20 | -95.1% → -60.8% | 96.3% → 70% |
| APRE | 2026-11-23 | 7.99 | 1:8 on 2026-12-08 | 133% → -70.9% | 36.2% → 79.3% |
| SXTP | 2026-11-19 | 7 | 1:7 on 2026-12-02 | 66.8% → -76.2% | 88.8% → 98.4% |
| MOBX | 2026-11-03 | 6.994 | 1:7 on 2026-11-17 | -37.8% → -91.1% | 88.8% → 98.4% |
| OGEN | 2026-11-23 | 6.536 | 153:1000 on 2026-12-07 | 72% → -73.7% | 19.7% → 87% |
| CETX | 2026-11-27 | 6.002 | 1:6 on 2026-12-11 | -95.7% → -95.7% | 94.3% → 99% |
| ISPC | 2026-11-11 | 6 | 1:6 on 2026-11-24 | -13.4% → -85.6% | 91.2% → 98.5% |
| EDBL | 2026-11-03 | 5.003 | 1:5 on 2026-11-17 | -84.6% → -96.9% | 99.7% → 99.9% |
| NXTS | 2026-10-27 | 5 | 1:5 on 2026-11-09 | -65.3% → -93.1% | 87.3% → 97.5% |
| SENEA | 2026-11-03 | 5 | 5:1 on 2026-11-17 | -76.8% → 16.1% | 82.7% → 13.7% |
| SMTK | 2026-11-10 | 5 | 1:5 on 2026-11-23 | -92.1% → -98.4% | 98.8% → 99.8% |
| TOPP | 2026-11-10 | 5 | 1:5 on 2026-11-23 | -58.2% → -91.6% | 82.8% → 96.6% |
| TRUG | 2026-11-16 | 4.998 | 1:5 on 2026-12-01 | -91.4% → -98.3% | 99.5% → 99.9% |
| VBIO | 2026-11-16 | 4 | 1:4 on 2026-11-30 | -91.6% → -97.9% | 96.4% → 99.1% |
| BJDX | 2026-10-20 | 3.997 | 1:4 on 2026-11-03 | -17.1% → -79.3% | 71.9% → 93% |
| SITM | 2026-11-23 | 3 | 3:1 on 2026-12-07 | -82.6% → -47.9% | 82.4% → 47.3% |
| MYSZ | 2026-11-27 | 2.649 | 377:1000 on 2026-12-11 | -81.3% → -81.2% | 82.7% → 93.5% |
| VGAS | 2026-12-08 | 1.495 | — | -43.1% → -43.1% | 77.8% → 66.8% |
| VISN | 2026-10-27 | 1.375 | — | -44.7% → -23.9% | 37.5% → 14% |
| PXED | 2026-11-10 | 1.136 | — | -37% → -27.5% | 39.7% → 30.7% |
| IEP | 2026-11-03 | 1.118 | — | -61.2% → -56.7% | 64.5% → 60.3% |
| TPVG | 2026-12-03 | 1.087 | — | -29.9% → -29.9% | 43.8% → 38.9% |
| VOC | 2026-10-19 | 1.061 | — | 2.9% → 9.2% | 20.6% → 18.9% |
| OFS | 2026-12-08 | 1.053 | — | 9.2% → 9.2% | 31.4% → 27.7% |
| OXSQ | 2026-12-07 | 1.053 | — | -45.9% → -43.3% | 66.4% → 62.8% |
| GECC | 2026-12-03 | 1.052 | — | -11.1% → -11.1% | 21.7% → 17.6% |
| RWAY | 2026-11-06 | 1.052 | — | 0.1% → 5.3% | 24.4% → 20.4% |

## What this does not say

- It compares the store with its own source on the day of the run. Where the source is itself wrong, both are.
- Days on which either close is under $0.25 are left out: at four decimals their ratio is rounding.
- A symbol the source no longer answers for cannot be checked; its stored history ends where it ended.
- The paper record does not read the store for its returns, and the third hypothesis's test never did. This is about the weekly v0.2 report's momentum columns and anything later built on the store.

## The choice (owner)

**Reload** the symbols with a split-sized step (their whole history written afresh — a one-off growth of the repository by about the size of those series), **or leave** them and say so on the weekly report. Dividend-sized steps are a difference of definition and can be left either way.
