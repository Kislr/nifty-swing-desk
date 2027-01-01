# Compounder screen — United States, as of 2027-01-01

Screen v0.2.0 on the EDGAR store of 2026-10-25 and prices to 2026-12-31. **Research aid, not investment advice.** Market cap = last close × cover-page shares, or × diluted FY-average shares for dual-class filers whose cover-page count is tagged per class (3104 companies priced); liquidity floor $3M average daily turnover. The cap band is $300M–$10000M.

## Funnel

| step | companies |
|---|---|
| screenable (10-K filers, non-financial) | 3151 |
| with 5+ fiscal years filed by 2027-01-01 | 2775 |
| pass all five traits | 45 |
| …and inside the cap band and liquid (the quality list) | 18 |
| pass but below the liquidity floor | 0 |
| four passes, one trait not applicable (near-miss) | 8 |

**Taken out before screening — the ticker now belongs to another filer on SEC's list (8; 1 of them screenable):** PBT (PERMIAN BASIN ROYALTY TRUST; SEC 319654 → 2142855), BN (BROOKFIELD Corp /ON/; SEC 1001085 → 2161815), SUPN (SUPERNUS PHARMACEUTICALS, INC.; SEC 1356576 → 1625297), BEP (Brookfield Renewable Partners L.P.; SEC 1533232 → 2154631), NVGS (Navigator Holdings Ltd.; SEC 1581804 → 2152859), NAVI (NAVIENT CORP; SEC 1593538 → 2152623), CDLR (Cadeler A/S; SEC 1978867 → 2063345), WQEY (WISeQey Corp.; SEC 2107968 → 1738699). Such a company has been bought, has given up its symbol, or has changed its SEC number and has not been read and entered in `compounder/data/us/renumbered.json`; until it is, the prices on file under the symbol are not taken to be its own.

**Kept — the same company under a new SEC number, read on EDGAR and entered by hand (1):** SYY (SYSCO CORP; SEC 96021 → 2134688). Its shares became the new company's one for one and trade under the same symbol, so the prices on file are its own (README, C4f).

Failed by trait (a company can fail several): cashConversion 1476, leverage 1036, roce 2030, growth 1672, grossMargin 690.
Not applicable by trait: roce 812, grossMargin 1229, growth 1133, cashConversion 386, leverage 400.

## Quality list (18)

| # | ticker | company | industry | ROCE med | GM | 5y rev CAGR | shares 5y | OCF/NI | net debt/EBITDA | cap $M | latest FY | 6m mom | off high | moving |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | [QLYS](https://stockanalysis.com/stocks/qlys/) | Qualys, Inc. | Services-Prepackaged Software | 35.4% | 82.8% | 13% | -10.7% | 1.52 | net cash | 8953 | 2025-12-31 | 69.4% | 2.2% | no |
| 2 | [PCTY](https://stockanalysis.com/stocks/pcty/) | Paylocity Holding Corporation | Services-Prepackaged Software | 20.5% | 69.2% | 22.7% | -2.7% | 1.9 | net cash | 9713 | 2026-06-30 | 59.1% | 2.9% | no |
| 3 | [IESC](https://stockanalysis.com/stocks/iesc/) | IES Holdings, Inc. | Electrical Work | 27.5% | 25.5% | 23.1% | -4.3% | 1.06 | net cash | 3336 | 2025-09-30 | -48.6% | 57.7% | 58% off its high |
| 4 | [AGX](https://stockanalysis.com/stocks/agx/) | ARGAN INC | Construction - Special Trade Contractors | 14.5% | 20.5% | 19.2% | -10.6% | 2.74 | net cash | 4956 | 2026-01-31 | -49.5% | 55.4% | 55% off its high |
| 5 | [XPEL](https://stockanalysis.com/stocks/xpel/) | XPEL, INC. | Coating, Engraving & Allied Services | 31.1% | 42.2% | 24.5% | +0.3% | 1.02 | net cash | 942 | 2025-12-31 | -29.6% | 37.9% | 38% off its high |
| 6 | [STRL](https://stockanalysis.com/stocks/strl/) | STERLING INFRASTRUCTURE, INC. | Heavy Construction Other Than Bldg Const - Contractors | 18.7% | 23% | 11.8% | +9.8% | 2.06 | net cash | 8658 | 2025-12-31 | -59.7% | 71.6% | 72% off its high |
| 7 | [YETI](https://stockanalysis.com/stocks/yeti/) | YETI Holdings, Inc. | Sporting & Athletic Goods, NEC | 25.1% | 57.4% | 11.3% | -7.1% | 1.57 | net cash | 2328 | 2026-01-03 | -37.8% | 41.3% | 41% off its high |
| 8 | [CVCO](https://stockanalysis.com/stocks/cvco/) | CAVCO INDUSTRIES, INC. | Mobile Homes | 19.8% | 23.5% | 15.2% | -14.5% | 1.29 | net cash | 4842 | 2026-03-28 | 5.2% | 11.3% | no |
| 9 | [IRMD](https://stockanalysis.com/stocks/irmd/) | IRADIMED CORPORATION | Surgical & Medical Instruments & Apparatus | 24.5% | 76.7% | 21.5% | +3.3% | 1.09 | net cash | 1107 | 2025-12-31 | -14% | 17.2% | no |
| 10 | [IBP](https://stockanalysis.com/stocks/ibp/) | Installed Building Products, Inc. | General Bldg Contractors - Residential Bldgs | 22.5% | 34% | 12.4% | -8% | 1.37 | 1.26 | 5154 | 2025-12-31 | -16.1% | 43.8% | 44% off its high |
| 11 | [MTDR](https://stockanalysis.com/stocks/mtdr/) | Matador Resources Company | Crude Petroleum & Natural Gas | 17.2% | 94.4% | 33.8% | +7.3% | 2.63 | 1.4 | 5747 | 2025-12-31 | -7.1% | 28.3% | 28% off its high |
| 12 | [AWI](https://stockanalysis.com/stocks/awi/) | ARMSTRONG WORLD INDUSTRIES, INC. | Plastics Products, NEC | 21.9% | 40.6% | 11.6% | -9% | 1.07 | 0.53 | 7382 | 2025-12-31 | 8.9% | 14.7% | no |
| 13 | [BOOT](https://stockanalysis.com/stocks/boot/) | Boot Barn Holdings, Inc. | Retail-Shoe Stores | 14.5% | 38.1% | 20.3% | +4.3% | 1.24 | net cash | 3822 | 2026-03-28 | -20.2% | 38.2% | 38% off its high |
| 14 | [HWKN](https://stockanalysis.com/stocks/hwkn/) | HAWKINS, INC. | Wholesale-Chemicals & Allied Products | 17.6% | 22.6% | 12.7% | -1.9% | 1.72 | 1.38 | 2766 | 2026-03-29 | -4.1% | 22.6% | 23% off its high |
| 15 | [DORM](https://stockanalysis.com/stocks/dorm/) | Dorman Products, Inc. | Motor Vehicle Parts & Accessories | 15% | 42.1% | 14.3% | -5% | 1.06 | 1.17 | 3834 | 2025-12-31 | -7.7% | 14% | no |
| 16 | [FELE](https://stockanalysis.com/stocks/fele/) | FRANKLIN ELECTRIC CO., INC. | Motors & Generators | 17.6% | 35.5% | 11.3% | -2.6% | 1.57 | 0.2 | 4313 | 2025-12-31 | -7% | 11.1% | no |
| 17 | [SSD](https://stockanalysis.com/stocks/ssd/) | Simpson Manufacturing Co., Inc. | Cutlery, Handtools & General Hardware | 20.3% | 45.9% | 13% | -4.5% | 1.2 | net cash | 7337 | 2025-12-31 | -11.6% | 15.4% | no |
| 18 | [KAI](https://stockanalysis.com/stocks/kai/) | KADANT INC | Special Industry Machinery (No Metalworking Machinery) | 13.8% | 45.2% | 10.6% | +2% | 1.49 | 1.22 | 3043 | 2026-01-03 | -16.2% | 25.4% | 25% off its high |

## Quality AND momentum (0)

Gate: Russell 2000 below its 200-day average (2621 vs 2824) on 2026-12-31. "Moving" = momentum-eligible (turnover ≥ $3M, within 20% of its 52-week high) and ranked in the top half of the quality list on 6-month return skipping the last month, with the gate open. This is the only list that is meant to trigger an alert.

none: the gate is closed


## Near-misses: four passes, one trait not applicable (8)

These fail the "all five" rule only because one trait cannot be computed, mostly gross margin for businesses with no cost-of-revenue line. The rule decision is open (SCREEN.md).

| ticker | company | industry | not applicable | why |
|---|---|---|---|---|
| [BKNG](https://stockanalysis.com/stocks/bkng/) | Booking Holdings Inc. | Transportation Services | grossMargin | no cost-of-revenue or gross-profit line (service business?) |
| [SAIA](https://stockanalysis.com/stocks/saia/) | Saia, Inc. | Trucking (No Local) | grossMargin | no cost-of-revenue or gross-profit line (service business?) |
| [WHD](https://stockanalysis.com/stocks/whd/) | Cactus, Inc. | Oil & Gas Field Machinery & Equipment | growth | diluted share count missing at one end of the window |
| [BYD](https://stockanalysis.com/stocks/byd/) | BOYD GAMING CORP | Hotels & Motels | grossMargin | no cost-of-revenue or gross-profit line (service business?) |
| [IMAX](https://stockanalysis.com/stocks/imax/) | IMAX Corporation | Photographic Equipment & Supplies | roce | ROCE computable in 0/5 years |
| [MCRI](https://stockanalysis.com/stocks/mcri/) | MONARCH CASINO & RESORT, INC. | Hotels & Motels | roce | ROCE computable in 0/5 years |
| [TTI](https://stockanalysis.com/stocks/tti/) | TETRA Technologies, Inc. | Crude Petroleum & Natural Gas | roce | ROCE computable in 3/5 years |
| [MGRC](https://stockanalysis.com/stocks/mgrc/) | McGRATH RENTCORP | Services-Equipment Rental & Leasing, NEC | roce | ROCE computable in 0/5 years |

## Pass all five but outside the cap band (27)

AMAT ($226972M), CMI ($61234M), MOD ($13385M), ROL ($18426M), EME ($29941M), RCMT ($216M), ADSK ($46093M), MSFT ($3395776M), WTS ($11479M), ADBE ($83003M), QCOM ($169518M), PPIH ($244M), MCK ($131383M), DRI ($27925M), RMD ($34251M), FIX ($40580M), RL ($22938M), AME ($53855M), MANH ($14298M), GRMN ($54955M), COR ($70583M), META ($1809857M), LULU ($10900M), ULTA ($25522M), FN ($11851M), UI ($50906M), PAYC ($13633M)

## Pass all five but below the liquidity floor (0)

none

## Sensitivity of the thresholds

| thresholds | pass all five | in cap band | near-miss |
|---|---|---|---|
| v0.2.0 as written | 45 | 18 | 8 |
| v0.1 strict: ROCE 15 in 4/5 floor 10, GM 2 pts, CAGR 12 | 19 | 7 | 5 |
| relaxed: ROCE 12 in 3/5 floor 8, GM 4 pts, CAGR 8 | 81 | 32 | 10 |
| ROCE only at v0.1 (15 in 4/5, floor 10) | 33 | 13 | 7 |
| CAGR only at v0.1 (12) | 30 | 13 | 6 |
| gross margin only at v0.1 (2 pts) | 40 | 15 | 8 |

Per-trait pass rates where the trait is computable: roce 13% of 2339; grossMargin 64% of 1922; growth 17% of 2018; cashConversion 47% of 2765; leverage 62% of 2751.

## How to read this

Every number is as first reported in the 10-K that covered that year (point-in-time), not as later restated. ROCE = operating income / (total assets − current liabilities); the rule is 4 of 5 years ≥ 12% and no year under 8%. Gross margin must be within 3 points of its 5-year high. Revenue CAGR ≥ 10% with diluted shares up ≤ 10%. 3-year OCF / net income ≥ 0.8. Net debt / EBITDA ≤ 2 (net cash passes). Rank = sum of the five per-trait ranks, no weights. None of this has been backtested yet; see SCREEN.md for the pass criteria it must meet.