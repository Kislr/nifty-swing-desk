# The three holes, read company by company, and what was built to close them — 2026-12-26

Before the third hypothesis is run. Nothing here is a result of the test, and nothing of its arithmetic is changed: the claim, the benchmark, the three conditions, both rows and the ±20% shifts stand as written. What changes is which filers have a price, and that is settled before the run, not after.

Sources: `reports/compounder-holes-2026-12-26.md` (the counts), the per-company list the holes script writes beside the store (read by the session with the owner's leave, not in the repository), and one lookup of Sharadar's Tickers table on the owner's computer — the SEC number each series is filed under and its first and last price day. No row of Sharadar's is in this file. The lists added to the repository hold SEC filer numbers and the names EDGAR gives them.

## Hole 1 — 144 departed filers in the band with no price series (1,458 of 24,186 company-cohorts, 6.0%)

Read one by one, by what each filer is:

| what it is | filers | company-cohorts | what is done |
|---|---|---|---|
| the listed company itself, before it re-registered — a new holding company, a new domicile, or a merger that kept the listing. Sharadar files the whole price history under the successor's SEC number | 37 | 708 | **tied** (`compounder/data/us/listing-ties.json`) |
| foreign-domiciled, in Sharadar under its own SEC number, in a category the load left out | 8 | 78 | **kept** by the category rule below |
| same kind as the first row, but the lookup found no series by the name expected | 2 | 20 | open: a second lookup, by ticker (Paramount Global, SEC number 813828; Gannett Media Corp., 1635718) |
| already a subsidiary, or off its exchange, on every one of its cohort dates | 11 | 111 | out: not a share that could be bought |
| never listed on a US exchange — over the counter, employee-owned, or listed abroad only | 86 | 541 | out by rule: the test's universe is exchange-listed |

So 786 of the 1,458 are priced by this change (the tie prices a filer only on the days the series has a price; the holes script, run again after the load, gives the count), 20 wait on one more lookup, and 652 were never in an exchange-listed universe. The split of the last two rows is the session's reading of each filer's name and filing history, not a field of any file.

The "left a Form 25" flag did not mark the real hole, as the session had said it would: most of those 32 are in the first row.

## Hole 2 — 53 store companies with no series in the Sharadar store

| what it is | companies | what is done |
|---|---|---|
| foreign-domiciled (Sharadar's Canadian and ADR categories) | 31 | 25 **kept** by the category rule; 6 left out as depositary receipts |
| no listed common stock at all: debt-only utility subsidiaries, preferred-only issuers, royalty trusts, a municipal fund, lending funds | 21 | out — and they should not be in the weekly screen's universe either (noted below) |
| its ticker is filed under another SEC number | 1 | **tied** |

Sharadar's "ADR" category is where it files foreign-domiciled companies, not only depositary receipts: most of the 31 trade as ordinary shares on a US exchange.

## Hole 3 — 271 companies the two price sources put apart

Unchanged by this pull request. Read from the list: 64 of the 271 have their largest gap in 2026 with end values a whole number apart — the mark of a 2026 reverse split that one store has carried back through its history and the other has not; it is not read as an error of Sharadar's. 24 have no action of Sharadar's to explain them (79 of the 98,549 cohort returns); 7 of the 24 have more than three returns apart.

## The owner's decisions (26 Dec), and the one the session changed with his leave

1. **Foreign listings — changed.** Was: Canadian in, ADRs out. Is: the load keeps common stock in all three of Sharadar's domiciles, for filers the repository already knows, and leaves out by SEC number the depositary receipts whose ratio is not one (7 listed, one of them only from the date its ratio changed) — price times shares outstanding is not their market value. The load also prints any foreign series it kept that carries a change of depositary ratio since 2013, to be read against the list.
2. **Never listed in the US:** out by rule. No code; the holes report says how many.
3. **The filers with a listing and no price — changed.** Was: a row counting each as a total loss. Is: the ties. What is left after them is two filers, so no bounding row is built; if the second lookup finds no series for them, they are said in the result as two unpriced filers and 20 company-cohorts.
4. **The 24 unexplained:** rows 1 and 2 are run again without their holdings, reported beside the rows, deciding nothing.
5. **The twelve to read** are in the tables above.

## What was built

- `compounder/data/us/listing-ties.json` — 38 ties and 7 depositary receipts.
- `scripts/compounder-sharadar-us.mjs` — the category rule; the list; a tie written into `filers.json` as `how: "tie"`. A series a tie reaches is kept though the repository does not know its filer, and gives that SEC number no entry. The pool for matches by name is unchanged, so no name match moves.
- `scripts/compounder-h3.mjs` — a tie is used as it stands, up to its end date where it has one (one tie has). **One series, one company**, as on 26 Dec, and now also between two filers neither of which is tied by CIK: the one whose annual report is the newer stands. So a predecessor carries the series until its successor is itself in the cohort, and no date had to be supplied from memory for the hand-over. And the row beside the rows for decision 4, run only when the holes list is beside the store.
- `scripts/compounder-holes.mjs` — follows the load's category rule, counts a tie as priced, names a depositary receipt as that.
- Seven checks on made-up files; `npm test` 467 (460 before).

## What is not known

- Each tie was checked for two things only: the SEC number Sharadar files the series under, and that its prices start before the re-registration. That the series is continuous across the re-registration, in Sharadar's own adjustment, is taken from Sharadar.
- The depositary list is the session's knowledge of seven listings, not a field of any file; the load's printout of ratio changes is the check on it.
- Between a re-registration and the successor's first annual report, the predecessor's last figures stand beside the successor's price — the same staleness every company has between annual reports, at most 456 days.
- Whether the weekly screen is wrong for the 21 companies with no common stock, and for the depositary receipts, has not been looked at. It is the same question and is not part of this test.

## Next, from home, in this order

Merge and pull; `node scripts/compounder-sharadar-us.mjs` (the load again); `node scripts/compounder-sharadar-crosscheck.mjs`; `node scripts/compounder-holes.mjs`; the session reads the three outputs. Only then the backtest.

## Addendum, the same day — the first real load, and what its check found

The load after the change: 5,986 series kept (5,925 before), 59 of them foreign-domiciled; all 38 ties found their series; 6,023 filers with a series (5,936 before).

**A fault in the first version.** The load was to print any foreign series it kept whose depositary ratio changed inside the window. It printed nothing and could not have: the loader keeps only the closing codes for each series, and the check read that list. Corrected the same day; the line is now printed whether or not there is anything to name.

**What the check then named: five series.** Read against Sharadar's own dates:

| | what the actions table shows | what is done |
|---|---|---|
| one already on the list from a date | a change of ratio on that very date | stands |
| two | a change in 2014 and one in 2015, before either company has an annual report in the repository's files | kept |
| TC BioPharm (Holdings) plc | three changes from 15 Dec 2023; its only annual report is of April 2024 | **added**, from that date |
| SPI Energy Co., Ltd. | a depositary share from January 2016, a change in September 2017 | **added**, left out throughout: when it stopped being a depositary share is in no file here, and the date was not supplied from memory |

So the list is 9, not 7, and two of the nine came from the files, not from the session's knowledge. Both additions were later delisted; leaving them out lifts the benchmark a little, which is against the hypothesis, not for it. The load now also counts, for the series the list leaves out, how many show a change of ratio in the actions table at any time — what the files can say for an entry made from knowledge.

**The two filers left open — a second lookup, by ticker and SEC number.**

- Gannett Media Corp. (1635718): Sharadar files two series under the SEC number of the company that bought it in November 2019 and took its name — the buyer's own, which ends on the day of the purchase, and one that starts at Gannett's spin-off in June 2015 and runs to today. The tie takes the second only (`seriesFrom`), up to the last price day of the first (`until`). A holding bought before the purchase and held through it follows that series as Sharadar adjusts it; whether that is the cash and shares a holder received has not been checked.
- Paramount Global (813828): Sharadar files its other share class under the SEC number of the registrant that took the listing in August 2025, which is a store company with a series of its own. The tie is to that SEC number. Which series it reaches, and how far back its prices run, was not seen in the lookup.

40 ties. Because a tie is by SEC number and the lookups were by name, the load now writes `ties.json` beside the store — each tie and every series it reached — and the session reads all 40 after the load, before the backtest.
