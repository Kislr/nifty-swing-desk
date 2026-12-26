# Compounder screen — the definition, before any data

> **Status: closed for good, 26 Dec 2026.** The third hypothesis — the only reopening the shelving allowed — was tested on a survivor-complete store and failed (the section near the end of this file; `reports/compounder-backtest-us-h3-2026-12-26.md`). By the decision rule written on 23 Nov there is no fourth hypothesis on this store. What follows is the record.
>
> **Shelved, 5 Nov 2026.** Both backtest attempts the rule below allows failed on the comparison that counts (top decile over bottom decile in 57% and 50% of 44 cohorts, against a 70% bar). The write-up is `reports/compounder-shelved-2026-11-05.md`: what was tested, why it failed, what would reopen it. The store and the weekly report keep running; the output is a research list, not a signal.

This file and `screen.json` are step 1 of the compounder project: write the screen down before touching data, so the backtest tests a hypothesis rather than fits one. Every threshold in `screen.json` is an opinion. The backtest (step 6) is what turns it into a finding or throws it out, and the pass criteria for that backtest are written in `screen.json` now, so the result cannot move the goalposts later.

The screen is a separate engine from the swing rules, the momentum engine and the pairs monitor, as ROADMAP.md asks: its own module, its own store, its own backtest. It borrows the momentum engine unchanged for its timing layer and the daily NSE pull for Indian prices.

**This is a research aid built on fixed rules, not investment advice.** Nothing it prints is a recommendation to buy or sell.

## The five traits

**Return on capital employed.** EBIT over (total assets minus current liabilities). The bar is 12% in at least four of the last five fiscal years, with no year below 8% (v0.2; the v0.1 draft said 15% and 10%, which the first US run showed passes only 9% of companies and left seven names in the cap band). The original draft said all five years; that is too strict for a universe that includes US small caps and would leave too few names to rank, and one bad year is exactly what a good business is supposed to survive. The floor of 10% stops a company that had one catastrophic year from passing on the other four. Ranked on the five-year median.

**Gross margin holding or widening.** Latest fiscal-year gross margin within three points of its five-year high (v0.2; two in the draft). This is pricing power as it appears in a filing. Ranked on the five-year change in margin.

**Growth without dilution.** Revenue CAGR of at least 10% over five years (v0.2; 12% in the draft) with the diluted share count up no more than 10% over the same period. A share count that falls by more than 60% in five years is treated as a filing unit change, not a buyback, and the trait as not applicable; the first run caught one such case. The second half is the part that matters: growth bought with shares is a story, not a business. Ranked on revenue CAGR minus share-count CAGR.

**Cash conversion.** Operating cash flow over net income, computed as a ratio of three-year sums rather than an average of yearly ratios, so a year with near-zero net income cannot produce a meaningless number. At least 0.8, and the three-year net income sum must be positive. Ranked on the ratio, capped at 3 for ranking so one odd year does not dominate.

**Little debt.** Net debt over EBITDA at or below 2 in the latest fiscal year; net cash passes outright. Ranked ascending, net cash first.

## What is excluded and why

Banks, insurers, brokers, REITs and holding companies have no gross margin and their ROCE is not comparable to an operating company's. Version 0.1 excludes them (US by SIC code 6000–6799, India by sector name) rather than giving them their own rules. If the screen earns its keep, a financials variant on return on equity and book-value growth is a later step.

Any company with fewer than five fiscal years of filed data is excluded, six for the growth trait. This means recent IPOs never appear, which is intended: the screen is looking for businesses that have already been unusual for years.

## The composite

A company must pass all five rules to be on the quality list. Among passers, each trait produces a rank, and the five ranks are summed; lowest sum is best. There are no weights because any weight would be fitted to the past. Each failure is recorded by trait, so the dashboard can say "fails on debt" rather than showing a number.

## Market bands

| | US | India |
|---|---|---|
| Market cap | $300m – $10bn | ₹500 cr – ₹25,000 cr |
| Liquidity floor | $3m average daily dollar volume, 20 days | ₹5 cr average daily turnover, 20 days (same floor as the momentum engine) |
| Momentum gate index | Russell 2000 | NIFTY 50 for now; NIFTY MIDCAP 150 once the history carries it |
| Fundamentals source | SEC EDGAR XBRL, free | Pending: Screener.in Premium (manual quarterly download) or EODHD (API); decided after a one-week trial |
| Point-in-time | Yes, from each fact's EDGAR filing date | No, data is restated; approximated as year end + 60 days and labelled as such |

The market cap band is computed as of the screening date in the backtest (price × shares at that date), never from today's cap, otherwise the screen quietly picks today's survivors.

## The timing layer

The momentum engine's `rankAt()` is run on the quality list with the desk's own parameters (six-month return skipping the last month, not more than 20% off the 52-week high, index above its 200-day average). The dashboard shows two lists per market: the quality list, and the intersection with momentum, which is the only thing that triggers an alert.

## The backtest, specified in advance

Quarterly rebalance, twelve-month holding, overlapping cohorts. Four portfolios per market: top decile, bottom decile, all passers, and the quality-and-momentum intersection. Benchmarks are the Russell 2000 and the NIFTY 500. The report shows mean and median excess return per cohort, the share of cohorts in which the top decile beat the bottom, the dispersion of individual stock returns inside each cohort, drawdown, and a robustness table where each threshold is moved by ±20% one at a time.

The screen passes if the top decile beats the bottom decile in at least 70% of cohorts, its mean and median excess return are both positive, and no single ±20% threshold shift flips the first condition. If it fails, the thresholds change and the backtest is re-run; if it fails twice, the screen is shelved and the reasons written up in `reports/`, the way the pairs engine was.

**Built 5 Nov 2026** as `scripts/compounder-backtest-us.mjs` (`npm run backtest:compounder`, about 75 s). It follows the 29 Oct decisions: every screenable company that is priced, inside the cap band on the date and above the liquidity floor is ranked on a whole-universe composite — per trait, companies that pass the rule rank first by the trait's value, then those that fail it by value, and a trait that cannot be computed sits at the midpoint; the five ranks are summed — and the top and bottom deciles are cut from that (~85 names each). A failed trait therefore scores, the thresholds still matter (which is what makes the ±20% test meaningful), and the quality list clusters at the top without being pinned there; the share of it inside the top decile is reported as the sanity check. Survivor gap per cohort and cap bucket is reported with each missing name tagged from the EDGAR store; names that left EDGAR before the universe was built are stated as absent and uncounted. The quality-and-momentum portfolio uses the live overlay with the gate as of the date.

**First run, 5 Nov 2026 — FAIL** (`reports/compounder-backtest-us-2026-11-05.md`, 44 cohorts Jan 2015 → Oct 2025). Top decile beat bottom decile in 57% of cohorts (bar: 70%). Top decile mean excess +7.3%, median +5.7% — formally a pass, but the bottom decile's mean excess is +10.7% and the quality list's +8.0%: the store holds today's filers, so every cohort is survivors of 2026 while the Russell 2000 of the day carried the failures, and "beats the index" is survivorship, not evidence. No single ±20% shift of any threshold gets top-over-bottom above 61% (64% with a value-only composite); ranking every priced filer without the cap floor makes the bottom decile's excess +91% — surviving micro-caps — so the $300M floor stays and the result is not a band artefact. Measured survivor gap: 2.0% of active filers have no price on the cohort date (5.3% in the <$300M bucket, under 1.5% above it); the unmeasured delisted population is the larger part and needs the EDGAR full-index, which only the GitHub job's network can reach. This is attempt one of two. A second attempt needs a different screen, not a tweak; the alternative is to shelve it as the rule says.

## Version history

v0.1 (2026-10-25): the draft above with ROCE 15% / floor 10%, gross margin within 2 points, CAGR 12%. First US run: 19 companies pass, 7 in the cap band; the 12 outside the band were Microsoft, Meta, Adobe, Autodesk, ResMed, Ulta, Paycom, Manhattan Associates, Comfort Systems, EMCOR, Fabrinet and RCM — the right kind of company, too few of them.

v0.2 (2026-10-25): the midpoint between v0.1 and a relaxed set (ROCE 12% in 3 of 5, CAGR 8%, 4 points), chosen by the owner after seeing both: ROCE 12% in 4 of 5 with an 8% floor, gross margin within 3 points, CAGR 10%. Same run: 45 pass, 21 in band. Every report carries a sensitivity table showing all three so the backtest can judge them side by side.

Hand-check of the first priced screen (2026-10-30, prices to 2026-10-29). Market caps: six names checked against stockanalysis.com quote pages by implied share count (quote-page cap ÷ quote-page price vs our cover-page count) — QLYS 34.6M vs 35.7M (cover page is from February; buybacks since), IRMD 12.7M vs 12.8M, XPEL 27.6M vs 27.6M, CVCO 7.70M vs 7.7M, MTDR 124M vs 124M, UI 60.5M vs 60.5M. All within 3%. Russell 2000 gate: our ^RUT closes match Yahoo to the cent (2026-10-22 2784.03, 10-23 2775.90); the 200-day average recomputed independently from the store is 2804.36, as the report says. The gate opened only on 2026-10-27 (2819 vs 2802) after the index spent the previous days below the average, so the quality-and-momentum list is a one-week-old signal and 2% is a thin margin. Liquidity floor: it is live — 1,079 of 3,152 priced names average under $3M/day — but removes none of the 18 in-band passers; the two passers below it (RCMT $2.5M/day, PPIH $1.8M/day) are already below the $300M cap floor, and the report counts them there, which is why its "below the liquidity floor" line reads 0. Thinnest names on the list: XPEL $7.6M/day, IRMD $9.1M/day. Cap-band list vs the 21 names under the float estimate: UI left ($2.3B float → $36.7B; the founder holds most of it), STRL left ($6.8B → $11.5B); nobody joined. Two defects found and fixed in the same PR: (a) 416 of 3,123 companies with facts (13%) have no cover-page share count because dual-class filers tag it per class with a dimension, which the companyfacts API drops, so they were silently still on the 10-K float even though the header said "3,152 companies priced" — 181 of them with a float inside the band. The screen now uses price × the latest fiscal year's diluted weighted-average shares for them, labelled, and falls back to float only when neither count exists. First consequence: WTS was in the band at its $6.7B float and is a $11.8B company (quote page: $11.98B), so it leaves; the quality list is 18 and the quality-and-momentum list 9. RL moves from $11.9B to $25.0B, META from $1.60T to $1.61T, both still out of band. (b) The sensitivity table ran without prices, so its "in cap band" column reported float-based counts (21 for v0.2 while the list above it said 19); it now uses the same prices as the main run.

## v0.3 — the hypothesis for attempt two (written 2026-11-05, before the run)

The first backtest failed on the comparison that counts (top decile over bottom decile in 57% of cohorts against a 70% bar) and the ±20% table showed that no single threshold move gets near the bar, so the second and last attempt the rule allows changes what the screen measures rather than where it draws its lines. The definition is `compounder/screen-v0.3.json`; the live weekly screen stays on v0.2 until a version passes.

**The claim.** Among companies that are not diluting, convert earnings to cash and carry little debt, the more profitable ones outperform the less profitable over the following twelve months. Profitability is measured as a level — the three-year average of EBIT over (total assets minus current liabilities) — and is the rank. The other three traits are pass/fail gates with their v0.2 thresholds. Gross margin is dropped: it was "not applicable" more often than any other trait, and its rank rewarded a five-year margin shift that can be a one-off mix effect.

**Why this and not another tweak.** The justification is external to this data. The level of a business's profitability is the quality measure with the strongest replicated record — gross profitability (Novy-Marx, 2013) and the profitability leg of quality-minus-junk (Asness, Frazzini and Pedersen, 2019) — and it holds in small caps, where this screen lives. Stability of profitability, which v0.2 tested with its four-of-five-years rule and five-year-median rank, has a weaker record. Inside the first report there is also a hint pointing the same way: ranking on trait values alone, ignoring the pass/fail gates, separated better (64%) than the gated composite (57%).

**The composite.** Every screenable company inside the cap band is ordered by the number of gates it passes (three down to none), then by ROCE level within each tier; deciles are cut from that order. The quality list is the companies that pass all three gates and have a three-year average ROCE of at least 12%. No weights.

**Pass criteria: unchanged** from `screen.json` — top decile beats bottom decile in at least 70% of cohorts, top decile mean and median excess return both positive, and no single ±20% shift of any threshold (ROCE level, revenue CAGR, share-count growth, OCF/NI, net debt/EBITDA) flips the first condition. Same 44 cohorts, same store, same benchmark.

**What a result will and will not mean.** The store holds today's survivors, and survivorship inflates the bottom decile more than the top (junk that is still listed is junk that recovered), so this test is biased *against* top-beats-bottom. A pass on this store is therefore strong evidence. A fail is ambiguous — the rule still shelves the screen on a second fail, and it should, but the write-up must say the test was tilted, and the EDGAR full-index survivor count (open decision 4) is what would settle it.

**Result, 5 Nov 2026 — FAIL, and the screen is shelved** (`reports/compounder-backtest-us-v0.3-2026-11-05.md`). Top decile beat bottom decile in 50% of 44 cohorts, below v0.2's 57%; mean excess +4.9%, median +7.2%; best ±20% shift 57%. The quality list grew to 35 names a cohort and all of it sits in the top decile, as the construction intends. What v0.3 did change is the shape, not the separation: the top decile's returns vary half as much across cohorts as the bottom decile's (21% against 38%), its rolling drawdown is 23% against the index's 34%, and it wins the down and flat years (2018, 2021, 2022) and loses every cohort of 2020. A defensive factor on a test built for a return spread, on a store tilted against it. The reasons and the conditions for reopening are in `reports/compounder-shelved-2026-11-05.md`.

## The third hypothesis — tested 26 Dec 2026: FAIL, and the screen is closed for good

The claim, the benchmark, the three conditions, the rows and the decision rule are `reports/compounder-hypothesis-3-2026-11-23.md`, final before any price of a departed company was loaded. The run is `reports/compounder-backtest-us-h3-2026-12-26.md` (and `.json`): screen v0.3, 44 quarterly cohorts from 2 Jan 2015 to 1 Oct 2025, each held twelve months, 1,146 companies a cohort on average in the $300M–$10,000M band and 115 in the top decile, 25 basis points a side, on Sharadar's survivor-complete prices. What had a price was settled before the run and is recorded in `reports/compounder-listing-ties-2026-12-26.md`; nothing was changed after it.

| condition | row 1 — the convention as written | row 2 — every delisting that is not an acquisition a total loss |
|---|---|---|
| 1. The top decile's largest fall is no more than 80% of the benchmark's | 27.99% against 34.98%: ratio **0.8001 — no** | 27.99% against 35.01%: ratio 0.7995 — yes |
| 2. It falls less in three of every four falls of the benchmark of 15% or more | 4 of 4 | 4 of 4 |
| 3. Sharpe above the benchmark's, return no more than a point a year below | 0.60 against 0.54; +9.9% a year against +9.3% | 0.60 against 0.54; +9.9% against +9.3% |
| all three | **no** | yes |

**Why it is a fail and not a near miss.** Row 1 misses the first bar by one part in ten thousand, and a pass needs both rows. But the third row was written for exactly this: of the ten ±20% shifts of a threshold, four do not pass on row 1 and two do not pass on either row (cash conversion tightened: ratio 0.803; debt loosened: 0.822, and three episodes of four). The drawdown ratio lies between 0.79 and 0.82 whichever way a threshold is nudged. The screen sits on the bar; it does not clear it.

**What it measured, which is not nothing.** The top decile fell less than the benchmark in all four falls (−8.8% against −15.6%; −27.4% against −35.0%; −18.2% against −24.7%; −19.8% against −20.1%), returned 0.6 of a point a year more, and had the higher Sharpe on both rows. The hypothesis file's own words apply: a result that misses a bar but moves the right way is a measurement, not a pass.

**Beside the rows.**
- *Without the prices the two sources dispute* (24 companies; 140 of the benchmark's 50,406 company-cohorts and 12 of the top decile's 5,062): row 1 0.8002, row 2 0.7996. The verdict does not lean on them.
- *The control* — the top decile on gross profit over assets alone — is worse than the benchmark on every count (ratio 1.16, two falls of four, Sharpe 0.39, 2.9 points a year behind). Whatever the screen has, it is not profitability by itself.
- *One episode*: the largest single advantage is 36% of all the advantage there is; the last fall (2024–25) was won by 0.2 of a point.
- *Survivors only* fails too (0.804) and earns about 1.1 points a year more on both sides: the departed companies cost the top decile and the benchmark alike. 28.9% of the benchmark's company-cohorts are filers that have since left.
- *Who left* (`reports/compounder-h3-attrition-2026-12-26.md`): 5.5% of the benchmark's holdings left inside their year against 2.7% of the top decile's; 94% of those were acquisitions, at +27.7% on average; the 147 that failed or moved over the counter lost 78–89%. Three of the top decile's 5,062 holdings went bankrupt.

**What the store could not price.** On a cohort date 9–15% of the active filers have no usable price (12% on average): about 200 a cohort because their share had already left its exchange, which the test leaves out by rule, and about 100 with no series or none on that day — over-the-counter and never-listed filers for the most part, read by name on 26 Dec and not by any field of a file. 40 filers are priced through a tie to the series filed under another SEC number (512 of the benchmark's company-cohorts) and 28 by a vetted name match (188).

**By the decision rule:** the screen is closed for good. No fourth hypothesis on this store. The EDGAR and price stores keep running only while they cost nothing. The India compounder is not started on the strength of this one. The weekly report remains what it has been since 5 Nov: a research list, not a signal.

## Decisions still open

1. ~~Thresholds are v0.2 until the backtest says otherwise.~~ ~~A v0.3 that changes the screen materially, or shelve.~~ v0.3 (profitability level) was the second attempt and failed too; the screen is shelved (5 Nov 2026). Reopening needs all three of: a survivor-complete universe (decision 4), a test written to fit the claim actually being made (if it is "loses less", test drawdown and down-year excess, not a twelve-month win rate), and a new pre-registered hypothesis — not a third set of thresholds on the same traits. **The second and third are written, 23 Nov 2026: `reports/compounder-hypothesis-3-2026-11-23.md`** — v0.3 frozen, the claim "loses less, and not merely by holding less risk", three conditions against the equal-weight band, a delisting convention with a pessimistic row; three items in it stay open until the survivor count and the Sharadar schema are in. The first is the Sharadar pull, which that file has to precede.
4. The survivor gap is measured only inside the store. Counting the filers that left EDGAR before Oct 2026, per cohort and cap bucket, needs the quarterly full-index (`form.idx`) and their last 10-K float from `data.sec.gov`; both are reachable from the GitHub job, not from a cloud session. That count decides whether the measured 2% understates the bias by a little or a lot. It is the first thing any reopening needs, and it is worth doing on its own: it says how much the whole store can be trusted for any fundamentals test. **Built and run 23 Nov 2026 — the answer: a lot.** In the $300M–$10B band **34.6% of company-cohorts are departed filers** (41% at $300M–1B, 36% at $1–2B, 27.5% at $2–10B; 14.9% above $10B), 50.9% for the 2015 cohorts falling to 14.8% for 2025; 96% of them left a Form 25. 1,675 departed companies were in the band on at least one cohort date. The rule of 29 Oct — raise the floor to the lowest bucket under about 5% — has no answer, since no bucket is under 5%: the floor stays at $300M and the cure is the survivor-complete universe, not a higher floor (`reports/compounder-survivors-us-2026-11-23.md`; addendum 1 of `reports/compounder-hypothesis-3-2026-11-23.md`). `scripts/compounder-survivors-us.mjs` (workflow *Compounder US survivor count*, run by hand). A filer counts as departed when it filed a 10-K in the 456 days before a cohort date and is not in `universe.json`; as a company the screen could have seen when it is non-financial and had reported a public float above zero by the date; the float is its size bucket, and a Form 25 on file is the stricter sign that it was on an exchange. The report's limits are in its last section: float is not market cap, a Form 25 is not always the shares, over-the-counter companies report a float too.
5. Whether to keep the daily price job (`compounder-prices.yml`) committing while the screen is shelved. It keeps the store current for a reopening and costs nothing but repository size (about 15 MB a year uncompressed, gzipped on disk); the weekly screen report is cheap either way. Owner's call; the write-up assumes they stay.
2. India fundamentals source: Screener.in Premium (₹4,999/yr, manual quarterly CSV) or EODHD (US $599.90/yr, API, NSE depth unverified).
3. Whether to extend the US universe to foreign filers (20-F) later; v0.1 is 10-K filers only.
