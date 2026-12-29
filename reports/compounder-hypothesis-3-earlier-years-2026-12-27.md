# The third hypothesis on the years before 2015 — a draft for the owner, written before any fundamentals file is bought

**Draft of 27 Dec 2026. Nothing here is final and nothing is bought.** The items marked *(owner)* are his to settle; the file becomes final by a dated addendum when he has, and only then is any data paid for. It is the roadmap's third path (README, 26 Dec), which the owner said he would want.

## What this is, and what it changes

The third hypothesis was tested on 44 cohorts of 2015–2025 and failed (`compounder/SCREEN.md`, 26 Dec 2026): the top decile fell less in all four falls and returned a little more, but its largest fall was 0.8001 of the benchmark's against a bar of 0.80 on the row as written, and the result did not hold under the ±20% shifts. The decision rule of 23 Nov then says: closed for good, no fourth hypothesis on this store.

**This file amends that rule, after its result was seen.** That is the owner's to do and is recorded here as exactly that. What it allows is narrow: not a new hypothesis and not a new screen — the **same** screen (v0.3, frozen), the **same** benchmark, the **same** three conditions and bars, the same two rows, the same costs and delisting convention, run **once** on years the screen has never been run on. More runs on 2015–2025 are not allowed by it: a variant kept because it reads better on those years is fitted to them.

Why there is no way round buying data: the SEC's machine-readable statements begin in 2009–2011, the screen needs five fiscal years on file, and so the repository's own store cannot form a cohort before 2015. Statements for earlier years, as first reported and dated by filing, for companies that have since left, are what Sharadar's Fundamentals plan sells (from January 1998). The session knows of no free source with those three properties; it has not surveyed vendors.

## The window *(owner)*

- **Proposed: 44 quarterly cohorts, 2 Jan 2003 → 1 Oct 2013, each held twelve months (last exit 1 Oct 2014).** The first is the first January by which a company whose first statement in the file is fiscal 1997 has five annual reports on file with most of a year to spare; the last is the latest cohort whose year ends before the first holding of the 2015–2025 run begins, so the two samples share no day.
- It holds the fall of 2007–09 and whatever else the benchmark's curve shows at 15% or more; it holds none of 2000–02. The episodes are not chosen: they are read off the curve, as before.
- Both dates are fixed here and not moved after the file is loaded, whatever the coverage of the early years turns out to be. Coverage is reported.

## What is identical to the run of 26 Dec

The claim; the benchmark (every screenable company in the band, equal weight); condition 1 (largest fall no more than 80% of the benchmark's), condition 2 (falls less in three of every four falls of 15% or more, counted as the test already counts them), condition 3 (Sharpe above the benchmark's and return no more than a point a year below); row 1 and row 2; row 3 (each enabled threshold ±20%, one at a time); the readings that count against a pass (one episode, one sector, the convention, the control); 25 basis points a side; the delisting convention and its haircuts; a holding's proceeds earning the benchmark's return; twelve-month holds; the top decile.

## What has to differ, and how each is settled

1. **The statements.** Sharadar's annual statements *as first reported*, each visible to the screen from the day its filing reached the SEC and not before. Restated figures are never read. A company is active on a date if an annual report was filed in the previous 456 days, as now.
2. **The fields.** The screen's inputs are taken from the fields of the same name in Sharadar's list — revenue, gross profit, EBIT, EBITDA, net income, operating cash flow, total assets, current liabilities, debt, cash, diluted shares, shares outstanding — by a table written into this file before the load, one line a field, with every place the two definitions are known to differ.
3. **The universe.** Every company in the fundamentals file that the load's own rules keep: common stock, the one class a company is known by, domestic or foreign-domiciled, outside SIC 6000–6799, depositary receipts whose ratio is not one left out. Statements and prices are Sharadar's on both sides, tied by its own identifier — no SEC numbers, no name matches, no ties. A screenable company without a price on a cohort date is counted and reported; it is expected to be rare, and if it is more than 2% of the active companies the run is not made until it is explained.
4. **The band and the floor** *(owner)*. $300M–$10,000M and $3M a day were set for 2015–2025; the same dollars in 2003 mark out relatively larger and more traded companies. **Proposed: unchanged, in the dollars of the day — frozen means frozen — on the rows that decide.** Beside the rows and deciding nothing: the band and floor scaled by the level of the Russell 2000 on the cohort date against its level on 2 Jan 2015.

## A check before any return is computed

On 2015–2025 both stores have statements. Before the earlier years are run, the screen is computed from Sharadar's statements on those 44 cohort dates and compared with the screen from the repository's own store: the share of companies on which each gate agrees, the rank correlation of the ordering, and the overlap of the two top deciles. **No return is computed from Sharadar's statements on 2015–2025** — that would be a second roll on years already used.

*(owner)* **Proposed reading:** if the two top deciles share at least 70% of their members on average, the earlier-years run is a run of the same screen. If they share less, it is still made, and is reported as a run of a neighbouring screen, which a pass cannot carry as far.

## The decision rule *(owner)*

**The earlier years alone decide; the two windows are not pooled into one verdict.** The 2015–2025 result stands as written whatever happens here.

- **Pass** (all three conditions on rows 1 and 2, holding under the ±20% shifts, no reading against it, and the check above at 70% or more): one clear pass on unseen years beside one fail by a hair on the years that suggested the idea. That is support, not proof. **Proposed consequence:** the weekly screen publishes its top decile as a paper list for twelve months, beside the equal-weight band, read by a rule written before it starts. No money on it before that reading. The dashboard is built then, as a research view with both results stated.
- **Fail:** the screen is closed for good, and this time nothing further is bought or run for it. The India compounder is not started on the strength of it.
- **Either way:** rows 1 and 2 on all 88 cohorts of 2003–2025 are reported beside the verdict, deciding nothing.

## What it costs, and the licence

The Fundamentals plan at full history is $39 a month or $399 a year (the Bundle $69 or $499), as read on Sharadar's public pages on 26 Dec. One month is enough to download the file and make the run. As the terms were read on 26 Dec — from a summary, to be read in full before paying — copies are deleted within 30 days of cancelling unless a full year has been paid; statistics and reports made from the data may be kept. As with the prices: a bulk download on the owner's computer, no key or connection into the session, the files and the store out of the repository, and reports of counts and portfolio returns only.

## What can be built before the file is bought

1. The field table of item 2, from Sharadar's public documentation.
2. The loader for the fundamentals bulk file and the adapter that hands the screen its inputs, with checks on made-up files in the documented shape.
3. The check of the two stores on 2015–2025, and the backtest's switch to the Sharadar universe and the earlier window, each with checks on made-up files.
4. From the roadmap, whatever the path: the filers with no usable price sorted by a field of a file; one merger's continued series checked against what a holder received; which price store is stale for the 64 reverse splits of 2026.

## Still open — the owner's, to be closed here by dated addendum before anything is paid for

1. That the rule of 23 Nov is amended at all.
2. The window: 2 Jan 2003 → 1 Oct 2013.
3. The band and floor: unchanged, with the scaled band beside the rows.
4. The 70% reading of the check.
5. The consequence of a pass, and that the earlier years alone decide.
6. A month or a year.

## Addendum 1 — 27 Dec 2026: the owner's answers. The file is final, but for the field table

Given the same day, after the session's opinion on each was asked for and given. Three things were said to the owner before he answered and belong on the record: the earlier years are unseen by this screen but not by the research that suggested it, so a pass there counts for less than a pass on new years would; the verdict will rest largely on one fall, 2007–09; and a second fail is the likelier outcome, the first run having sat on the bar.

1. **The rule of 23 Nov is amended** as this file says, and no further.
2. **The window stands:** 2 Jan 2003 → 1 Oct 2013, 44 cohorts.
3. **The band and floor — changed from the proposal: the scaled band decides.** On each cohort date the band is $300M–$10,000M and the floor $3M a day, each multiplied by the Russell 2000's close on that date over its close on 2 Jan 2015, the index read from the public source the repository's price store already copies it from. The same dollars in 2003 would mark out relatively much larger companies than the ones the screen is for. The unchanged dollars are run beside the rows and decide nothing. Settled before any file is seen.
4. **The check of the two stores — one step added.** 70% or more of the top deciles shared on average: the same screen. 50% to 70%: a neighbouring screen — the run is made, and a pass is support for the idea, not for the weekly list. **Below 50%: the run is not made** until the cause is found in the definitions and the field table corrected, before any return is computed, and the correction is written here.
5. **The decision rule stands, with two changes.** The earlier years alone decide; a fail closes the screen with nothing further bought. **The paper record starts now, not on a pass** (the owner, to gather forward evidence sooner): by a rule file of its own, written before its first entry; it stops if the earlier-years run fails. **And it is not read at twelve months if the benchmark has had no fall of 15% or more by then:** it runs on until one has, since nothing can be read on the claim before that.
6. **A month, bought last** — after everything that can be built without the file is built, and after the three known limits of the roadmap are closed, so that the size of what remains to be filled is known before anything is paid for.

Still to be written before the load: the field table (item 2 above), from Sharadar's public documentation.

## Addendum 2 — 27 Dec 2026, later the same day: which share count, decided before anything is bought

**Found on 27 Dec, after addendum 1, while the compounder's page was built:** a market value is the close × the share count of the latest annual report, and after a split dated later than that report the count is stale by the split's ratio. The test of 26 Dec has this arithmetic and its verdict stands (README, known limit C1). The question for this run is which arithmetic it uses. **The owner's decisions, 27 Dec 2026:**

1. **The corrected count decides** — the report's count brought up to the cohort's date by every split on file after the report. The test's own, uncorrected arithmetic is run as well and reported beside it. A fault known before a run is not run on purpose.
2. **The owner's question: could the test's own arithmetic be the more accurate of the two?** Overall, no: after a split the uncorrected value is wrong by the split's ratio. In single cases, yes — a split dated after the report whose shares the report's count already includes, or a split record that is itself wrong, would make the correction count twice. So the choice is not left to belief:
   - **Before any return is computed**, for every company-cohort where the two arithmetics give a different market value, each is compared with an independent one — the file's own market-value field if it is dated on or near the cohort's date (settled when the field table is written), otherwise the share count of the first report filed after the cohort's date. Later information is used here to audit a figure, never to choose a holding.
   - **The arithmetic that is closer in more of those cases decides the run; the other is reported beside it.** The count is written into the report before the returns are.
   - If no independent value can be had, item 1 stands as it is.
3. **What a count of a known limit leads to (README, C0):** the verdict of 26 Dec stands whatever is found. If a limit touches more than 1% of the benchmark's holdings, one corrected run of the 2015–2025 test is reported beside that verdict, as the disputed-prices row was. It does not replace it.

Nothing else in this file changes.

## Addendum 3 — 28 Dec 2026: a series' end date closes a holding, decided before the run

**Found on 28 Dec, by working one merger to the cent** (`reports/compounder-merger-case-2026-12-28.md`; README, C3): where a bought company's price series carries on as its buyer's, the series is not adjusted for the purchase — the old company's last price is simply joined to the buyer's next. The test of 26 Dec followed one such holding past its purchase. That test's verdict stands and it is not run again (README, C0). **The owner's decision, 28 Dec 2026, for this run:**

1. **A series that is a company's only up to a date ends a holding on that date.** A holding still open then is closed there at its last traded price — the convention for every other acquisition — and what it leaves earns the benchmark's return for the rest of its year, as any closed holding's does. It does not follow the series into another company's prices. A closing event dated on or before the end date comes first, as it always did.
2. **How it is built.** `scripts/compounder-h3.mjs`, behind `--close-at-end`: off unless asked for, never asked for by the test of 26 Dec, and on for this run. The report counts the holdings closed this way, benchmark and top decile, and says so in its method. Checks on a made-up tie (`npm test`).
3. **Which end dates.** Those of a tie and of a vetted name match. Not a depositary receipt's: there the share goes on being the same share and only price × shares stops being its market value, so a holding is followed as before. *The vetted names are the session's reading of the decision, which spoke of ties; the owner's to overrule.*
4. **What the rule reaches in this run — said plainly.** Item 3 of "What has to differ" ties statements to prices by Sharadar's own identifier: no SEC numbers, no name matches, no ties. So in this run's universe **no end date exists until one is entered**. The rule is the mechanism; the list is empty. A series that carries on after its company was bought, as the merger case's did, is not found by the rule — it has to be found first, and nothing in this file yet says how.
5. **Proposed (owner), to be settled before the load, README D0d:** the merger case had a signature the load can count without any return being computed — two series filed under one SEC number, one stopping on a day the other carries on. At the load, every such pair is listed beside the store and counted in the report; each is read against EDGAR, and where the surviving series was the bought company's, an end date is entered by SEC number, with its public source, before any return is computed. Whether this is done, and whether a count above some size stops the run until it is read, is the owner's.

Nothing else in this file changes.

## Addendum 4 — 29 Dec 2026: the series that carry on past a purchase are looked for (item 5 of addendum 3, agreed)

**The owner's decision, 29 Dec 2026**, after the session's suggestion was asked for and given:

1. **It is done, and before anything is bought.** The count needs only the Tickers table — each series' SEC number and its first and last price day — so it computes no return and needs no fundamentals file. It is run from home on the file already downloaded.
2. **What is listed and read.** Every pair of series filed under one SEC number in which one stops between 2 Jan 2003 and 1 Oct 2014 — the first purchase and the last exit of this run — while the other carries on past that day. Each pair is read against EDGAR. Where the surviving series was the bought company's, an end date is entered by SEC number, with its public source, before any return is computed; addendum 3 then closes a holding there.
3. **No number cancels the run.** If the list is longer than about a hundred pairs, the owner and the session talk before it is read.
4. **What it will not catch.** A bought company whose continued series is filed under an SEC number other than its buyer's own leaves no such pair. No cheap signature for that case is known; the report of the run says so beside its results.

Nothing else in this file changes.

## Addendum 5 — 29 Dec 2026: the nine pairs read, and what calls for an end date

**The count** (`reports/compounder-series-pairs-2026-12-28.md`, the owner's home run): nine pairs under nine SEC numbers in the window, six of them hand-overs; the merger case the signature was drawn from is found by the same rule. **The reading**, each against EDGAR, is in `compounder/data/us/series-ends.json` with its filings:

1. **Seven are one company's old and new shares after a Chapter 11 plan** — the old stock cancelled or wound down, the new stock issued under the plan. Nobody was bought. The surviving series is the new stock from its first trade; no end date. For six of these the reading is of the filing index only — a plan confirmed and, days later, the report of its taking effect; the seventh was read in the company's own annual report.
2. **Two are mergers in which the surviving series' holders received one share for one** (the companies now named Alpha Natural Resources and Merck). The series that stops is the other party's, and ends with its conversion like any acquisition. The surviving series is exactly what its holders went on holding.
3. **So no end date is entered for any of the nine.**

**The rule, made exact — the session's reading, the owner's to overrule.** Addendum 4 said an end date is entered "where the surviving series was the bought company's". Read to the letter, that covers the two mergers of item 2: in law the old Merck and the old Alpha were the companies absorbed. But the fault the merger case showed is a series that does not carry what a holder received — there, cash and 0.5427 of a share. Where a holder received one share for one, the series carries it exactly, and closing the holding would put a convention in place of a true price. So: **an end date is entered where the holders of the surviving series received anything other than one share of the continuing company for each share; not otherwise.** If the owner prefers the letter of addendum 4, the two holdings are closed on 31 Jul 2009 and 3 Nov 2009 at their last traded price; the difference is confined to those two companies in the cohorts open on those days.

**What the count did not catch** stands as addendum 4 says: a bought company whose continued series is filed under an SEC number other than its buyer's own.

Nothing else in this file changes.

## Addendum 6 — 29 Dec 2026: the owner's decision on addendum 5

Asked whether the two mergers should be closed, the session said no and gave its reasons; **the owner agreed: they stay open.** The rule stands as addendum 5 made it exact — an end date is entered where the holders of the surviving series received anything other than one share of the continuing company for each share; not otherwise. No end date is entered for any of the nine pairs. The series that stops in each merger is closed at its last traded price, like any acquisition.

Nothing else in this file changes.

## Addendum 7 — 29 Dec 2026: the share-count measure of addendum 2, built, and the readings it takes

Addendum 2 says how the choice between the two share counts is made: measured, company-cohort by company-cohort, before any return. It is now built (`scripts/compounder-h3.mjs --share-count measured --actions FILE`; the arithmetic is `countCheck` in `scripts/compounder-splitcount.mjs`; README, D0b), with checks on a made-up store. The count is written into the run's report ahead of the verdict and the returns, and rows 1 and 2 with the other count are reported beside the rows, deciding nothing. Addendum 2 left six details open, and a seventh thing was found while it was built. **Each is the session's reading, written here before any file is bought, and the owner's to overrule before the run — not after:**

1. **Which company-cohorts.** Every company the screen could have held on a cohort's date — screenable, active, priced — that has a split on file dated after its latest annual report and on or before the date. Not only the companies inside the band: a wrong count is what puts a company in or out of it. The cases inside the band under either count are counted beside.
2. **The unit that decides is the company-cohort**, as addendum 2 wrote it. A company whose count is stale through four cohorts counts four times — it is held, or left out, four times. One judgment per company and report is counted beside.
3. **The yardstick.** The share count of the first annual report filed after the cohort's date that gives a count of the same kind — the cover-page count against the cover-page count, the year's average against the year's average.
4. **Another split before that report.** Where a further split is on file between the cohort's date and the next report, the case is **not judged**: the yardstick would have to be brought back by the same split file that is on trial. Such cases are counted, judged beside with the count brought back, and decide nothing.
5. **Level, or nothing to judge by:** the corrected count stands, as item 1 of addendum 2 decided.
6. **The file's own market value** is not used yet. The measure takes one where it is given; whether Sharadar's field is dated near enough to a cohort's date, and owes nothing to either arithmetic, is settled with the field table (README, D1) and written here before it is switched on.
7. **What would empty the measure, and what is done about it.** The measure audits a share count *as the annual report gave it*. If the fundamentals file's counts have already been brought up for later splits by its vendor, the two arithmetics cannot be told apart from the file: the "corrected" count would agree with the next report's by construction, and the count above would look like a measurement without being one. Whether Sharadar's cover-page count is as reported or adjusted is not yet read at source — one third-party copy of the definitions, read 29 Dec, describes it as adjusted for splits. So it is **measured at the load, before any return**: on 2015–2025 the repository's own store has the count each report gave, and for the companies with a split after a report the file's count is set against it. If the file's counts are adjusted, the run's report says that the choice of share count was the vendor's and could not be audited here, in place of the table.

**What is known about the yardstick, from the count of 28 Dec on 2015–2025** (`reports/compounder-h3-splitcount-2026-12-28.md`; README, C1 and C1c): once per company and report, the corrected count was the closer 238 times and the report's own 32. The misses sat in the large splits, where a reverse split often comes with heavy issuance and the next report's count can lie nearer the old figure even when the correction was right on the day. So the measure can be wrong in single cases; it is used because nothing better is on file, and because it is fixed before the run.

Nothing else in this file changes.

## Addendum 8 — 29 Dec 2026: the field table, read at Sharadar's own documentation

**Read on 29 Dec 2026 in the owner's browser, not signed in and with no key:** `sharadar.com/docs/fundamentals` (the table's dimensions, its time-indexing and the description of each of its 112 indicators), `sharadar.com/docs/daily`, and the database's page on Nasdaq Data Link. What follows paraphrases; the file itself is the check — at the load every column named here is to be looked for by name, and a missing one stops the load. This replaces item 2 of "What has to differ", which said the fields would be taken "by the same name": for one of them that would have been wrong.

**The rows used.** The annual as-reported dimension (ARY): restatements left out, each row indexed to the day its form 10 filing reached the SEC. A fiscal year is visible to the screen from that day, as in the repository's own store. More than one filing can give more than one row for a period: the row first filed is kept. A company that catches up on several late reports in one day shows only the latest of them, so a year can be missing from its history; the missing years are counted at the load and reported.

| the screen's figure | Sharadar's field | where the two are known to differ, and what the adapter does |
|---|---|---|
| fiscal year end | report period | — |
| filed | the date key (the SEC filing date in this dimension) | — |
| revenue | revenue | given as 0 where the statements have no such line; the screen already treats a revenue of 0 as not usable |
| cost of revenue, gross profit | cost of revenue, gross profit | the cost is given as 0 where the statements have no such line, which would make gross profit equal revenue. **Where the cost is 0 both are handed over as not given**, as in the store, where such a company has neither. The gross-margin trait is off in v0.3; this matters for the control, which ranks on gross profit ÷ assets |
| operating profit (the store's `ebit`, EDGAR's `OperatingIncomeLoss`) | **operating income — not the field Sharadar calls EBIT** | Sharadar's EBIT is net income with interest and tax added back, so it takes in non-operating items. Its operating income is computed — gross profit less operating expenses — where the store has the company's own reported line; a company that reports no such line has none in the store and has one here |
| net income | net income (to the parent, before preferred dividends) | the store falls back to consolidated profit where the parent's is not tagged |
| operating cash flow | net cash flow from operations | — |
| depreciation and amortisation | depreciation, amortisation and accretion | 0 where not reported; the screen already reads a missing figure as 0 here |
| total assets | total assets | — |
| current liabilities | current liabilities | blank for a company without a classified balance sheet (about a fifth of the file, mostly financial firms): ROCE is then not computable, as in the store |
| cash | cash and equivalents | 0 where the statements have no such line, where the store has nothing and the leverage trait is not applicable. Left as Sharadar gives it; expected to be rare outside the excluded financial codes |
| debt | **total debt only** | the current and non-current parts are given as 0 for a company without a classified balance sheet even when it has debt, and the screen adds the two parts before it looks at the total — so only the total is handed over. Sharadar's debt includes capital-lease and, by its description, operating-lease obligations, which US companies have carried on the balance sheet only since 2019: from then on it is more than the store's debt tags hold. In 2003–2013 operating leases were not on balance sheets |
| diluted share count (the year's weighted average) | weighted average diluted shares; the weighted average basic count where it is missing | the store has the same fallback. Whether these are adjusted for later splits is **not stated** — measured, below |
| share count for market value | the cover-page count × the share factor | **stated to be "after adjustment for stock splits"** — see below. The share factor is 1 except for a depositary receipt of other than one share and for a share class with a different share of earnings; the first kind is left out of the universe already |

**Currency.** A company that does not report in dollars has its statements in its own currency. Every trait of the screen is a ratio within one set of statements, and market value is the dollar price times a share count, so nothing is converted.

**The share count (addendum 2; addendum 7).** Sharadar's cover-page count is described as adjusted for stock splits; its price is adjusted for splits and not for dividends; its market value is the product of the two and the share factor, struck on the filing day in the fundamentals table and on each trading day in the daily table. So:

1. **The file's own market value is not used as the yardstick of addendum 2** (item 6 of addendum 7, settled): in the fundamentals table it is dated on the filing day, up to fifteen months before a cohort; in the daily table it is the vendor's own adjusted count times its price — the corrected arithmetic itself, not an independent check on it.
2. **Item 7 of addendum 7 said too much, and is withdrawn.** It said that if the vendor had already adjusted the counts, the measure would be empty. It is not. The adapter hands the screen each report's count brought back to the report's own day by the splits on file; the corrected count at a cohort's date is then the vendor's adjusted figure, and the yardstick is the vendor's adjusted figure of the next report. If the vendor adjusted a report whose count already held the split, its figure for that report is wrong by the split's ratio and stands apart from the next report's — and the measure says the report's own count is the closer. What the measure audits here is the vendor's adjustment of one report against the next. What it cannot see is an error the two reports share.
3. **The check at the load stays** (README, D2): on 2015–2025 the repository's own store has the cover-page count each report gave. The file's count, brought back by the splits on file, is set against it for the companies with a split after a report. It says whether "adjusted" means what it is taken to mean here, before anything rests on it. The same is done for the weighted counts, which the documentation leaves unsaid.

**What the check of the two stores (addendum 1, item 4) should be expected to show, said before it is run:** the two stores are not two copies of one thing. Operating profit is the company's own line in one and a computed one in the other; debt includes lease obligations in one and not the other from 2019; a company with no operating-income line, or reporting in another currency, is screenable in one and not the other. The check reports, gate by gate, how often the two agree, so that a shortfall can be laid to its cause. Its bars are unchanged.

**Each choice in the table is the session's reading and the owner's to overrule before the load.** With this addendum the file is final.

Nothing else in this file changes.

## Addendum 9 — 29 Dec 2026: what building the adapter and the second price store left to say

Addendum 8 called this file final. Building the adapter (`scripts/compounder-sharadar-adapter.mjs`; README, D3) and the price store of the window (`scripts/compounder-sharadar-early.mjs`; README, D2b) left five small rules to write down, each before any file is bought. **Each is the session's reading and the owner's to overrule before the load.**

1. **How the load's share-count tally is read** (addendum 8, item 3). For each kind of count — the cover-page count and the weighted count — the load counts, among the reports with a split since, how many give the report's own figure and how many the report's own times the splits since. **The majority is the reading:** a count read as adjusted is brought back to the report's day by the splits on file; one read as the report's own is used as it stands. With nothing measured, the documentation's reading stands: the cover-page count adjusted, the weighted count the report's own. Where the majority is under nine in ten, the run's report says the reading is mixed, with the share; the measure of addendum 2 then audits it company-cohort by company-cohort, as it would anyway.
2. **Which way a split's value runs** is read twice — from the prices, as in the count of 28 Dec, and from the same tally (times against divided). Where the two disagree, the run stops and says so.
3. **A company is known by Sharadar's permanent number**, which stands where the SEC number stood, and is tied to its prices by Sharadar's ticker. A company with no such number, or a second company under a number already taken, is left out and counted.
4. **A depositary receipt of other than one share** is a foreign-domiciled company whose share factor is other than 1 in any year on file: left out, counted. A domestic company with a share factor other than 1 — a share class with a different share of earnings — is kept, and its count for market value is the cover-page count times the factor, as the field table says.
5. **The price store of the window is open:** every series of common stock, the plain or the primary class, domestic or foreign-domiciled, SIC outside 6000–6799 — the rule the fundamentals store keeps its companies by, on the same tickers table — with a price day from 1 Jul 2002 (half a year before the first cohort, for the turnover floor) to 31 Dec 2014 (the last holding ends 1 Oct 2014). It does not ask whose a series is. A company the fundamentals store keeps that has no series there cannot be in a cohort; how many there are is counted at the load and said before any return.

Nothing else in this file changes.
