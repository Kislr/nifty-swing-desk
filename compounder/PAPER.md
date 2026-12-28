# The compounder's paper record — its rules

**Written 27 Dec 2026 (twenty-sixth session), before the first entry and before any return on it exists. The owner asked for it on 27 Dec: "let's start on the paper record so we can accumulate more data."** The rules are fixed from the day this file is merged. The code that carries them out is `scripts/compounder-paper.mjs`; where the two differ, this file is right and the code is a fault.

Research aid, not investment advice. Nothing is bought. **The screen this record follows failed its test on 26 Dec 2026** (`reports/compounder-backtest-us-h3-2026-12-26.md`), and this record does not reopen that verdict.

## Why keep a record of a screen that failed

The test covered 2015 to 2025 and missed the first of its three bars by a hair on one row and cleared all three on the other. The only evidence that can add to that is evidence the screen has not seen: earlier years (`reports/compounder-hypothesis-3-earlier-years-2026-12-27.md`) and years that have not happened yet. This file is the second. It costs nothing, and it cannot be started later with back-dated entries — so it starts now.

## What is followed

Exactly what was tested, and nothing else:

- **The definition:** `compounder/screen-v0.3.json`, frozen since 5 Nov 2026. No threshold changes while the record runs.
- **Two portfolios:** the top decile of the band, and the equal-weight band it is drawn from (the benchmark). The Russell 2000 is shown beside them.
- **The band:** every screenable company whose latest annual report was filed within 456 days, priced on the date, market value $300M to $10,000M, average daily turnover of $3M or more.
- **Cohorts:** one on the first trading day of each quarter, equal weight, held twelve months (365 days), nothing changed inside the year.
- **The rolling portfolio:** the last four cohorts, a quarter of capital each, marked at each month's last trading day. A quarter not yet bought earns nothing.
- **Costs:** 25 basis points a side, on both portfolios.
- **The arithmetic** is the test's own, imported from `scripts/compounder-h3.mjs`, not written again.

## When it starts

**The first cohort is the first trading day of January 2027.** No cohort is dated before that. None is back-dated, ever: a cohort for a past quarter would hold only companies still listed today, which is the fault the test spent a month removing.

## How a cohort is opened

1. The weekly job opens it at its first run after the cohort's date **once the EDGAR store has been refreshed on or after that date**, so every annual report filed by the date is in the store. The store is refreshed on the 6th of January, April, July and October — moved from the 15th on 27 Dec 2026, the owner's decision, before the first entry — so a cohort is normally opened within about ten days of its date. The 6th is after the latest first trading day a quarter can have.
2. Only reports filed on or before the date are read, and the price is the close of the date. The job has no choice to make.
3. Each company's return series is asked of the price source at the opening. A company the source has no series for is left out and counted — in practice one whose shares stopped trading in the days between the date and the opening. Each is named in the log and in the cohort file, with what the source still showed.
4. The members are written to `compounder/data/us/paper/cohort-DATE.json` once. The file is never rewritten; the code refuses to.
5. **A cohort not opened within 28 days of its date is recorded as missed and is not filled in later.**

## How it is valued

- **Public data only:** annual reports from EDGAR, closes from Yahoo. No Sharadar file is used, and none can be: the job runs on GitHub, where they are not.
- **Returns are total returns.** Each weekly run asks the price source afresh for every holding of an open cohort and takes the ratio of two adjusted closes from one answer. The price store's own older bars are not used for returns: they are not re-adjusted after a split or a dividend.
- **A holding is followed by its SEC number.** If the company's ticker changes, the new one is asked for. The weekly run reads SEC's ticker list as it stands that day (the store's own list, a quarter old at worst, if SEC's cannot be read).
- **A ticker that changes hands** *(added 28 Dec 2026, before the first cohort; the merger case in `reports/compounder-merger-case-2026-12-28.md` showed a bought company's ticker and its price series carrying on as the buyer's)*. Two guards. A holding whose SEC number has no ticker on SEC's list, while the ticker it was followed under now belongs to another filer, **has ended**: it is closed at the last close the record saw, like any ended series, and the answer under that ticker is not read. And an answer that no longer gives, for the last day already marked, the ratio the record holds for it — more than 2% apart; for one and the same share that ratio does not change, whatever splits or dividends follow — **is not used that week**: the holding keeps its last value and the run's log names it, for a person to read.
- **The same company under a new SEC number.** A re-registration or a new holding company looks, on SEC's list, exactly like a purchase: the old number has no ticker and the ticker belongs to another filer. The prices cannot tell the two apart, so the record closes the holding either way — closing is the smaller error — and a person reads EDGAR. If it is the same company, it is entered in `departures.json` as `{ cik, kind: "renumbered", to: <the new SEC number>, source }`; from the next run it is followed under the new number and its values are again the source's, as if it had never been closed.
- **A holding whose series has ended** — the source no longer knows it, or answers with only its last day or days, or its last bar is more than ten trading days old — is closed at the last close the record saw, at the next mark:
  - in full, if it was acquired;
  - less the test's haircut (30% NYSE, 55% otherwise) for anything else, and for an ending nobody has classified yet;
  - at nothing on the pessimistic row.
  The money earns the benchmark's return from there, as in the test.
- **Classifying an ending** is done by hand from EDGAR (Form 25, 8-K, Form 15) into `compounder/data/us/paper/departures.json`, by SEC number, with the filing named. Until it is, the page lists the holding as awaiting a reading.
- **Found by the rehearsal of 27 Dec 2026, before the first entry:** once a share stops trading, the source keeps answering for its symbol but with its last day only. The second form of ending above was added for it; without it such a holding would have been carried week after week as unanswered and never closed.
- **A week in which more than 2% of the price requests fail writes nothing.** The next run tries again.

## What is read, and when

- **Nothing is read before the first cohort has run its twelve months** (January 2028).
- **And not then, unless the benchmark has had a fall of 15% or more on the record.** The claim is about falls; a record with no fall in it cannot speak to it. It runs on until it has one.
- **When it may be read, the bars are the test's three**, on both rows: largest fall no more than 80% of the benchmark's; a smaller fall in at least three of every four falls of 15% or more; Sharpe above the benchmark's and annual return no more than one point below.
- The page shows the running values every week. They are labelled as not a reading, and they change no rule.
- **A reading is a measurement, not a verdict.** A year or two on paper cannot overturn eleven years of test. What a reading leads to is the owner's decision, made then.

## When it stops

- **If the earlier-years run fails, the record stops:** no new cohort is opened; open ones run to their exits and are shown. The stop is one date in `compounder/paper.json`.
- The owner can stop it at any time, the same way.

## Where this differs from the test — known, and stated

| | the test | this record |
|---|---|---|
| prices | Sharadar | Yahoo |
| who is in the band | every filer of the day, departed ones included | every company on SEC's ticker list when the store is refreshed after the date |
| a company that leaves in the few days between the date and the store's refresh on the 6th | held | **missing** — it is no longer on the list. A handful a cohort at most; they cannot be counted |
| a move over the counter | closed at the move, less the haircut | held at the prices the source still gives, until its series ends |
| the day a close-out's money is parked | the day | the next mark |
| the last close of an ended series | the last traded | the last the weekly run saw — up to a week earlier |
| market value after a split | close × the share count of the latest annual report, as it stood | **the count brought up to the date** by every split on file after the report |

**The last row is a correction, made before the first entry.** On 27 Dec 2026, while the page was built, the first name on the list was a company worth about $120,000M, in the band at $4,846M: it had split 25-for-1 since its annual report. A reverse split errs the other way and puts a very small company in the band. The record corrects it from the price store's own record of splits (a spin-off's price adjustment, which the source files as a split, is left out: no share changes hands in one). The test of 26 Dec has the uncorrected arithmetic; its verdict stands, and how many of its holdings were affected is not known.

The second and third rows lean the record slightly in the screen's favour or against it by an unknown, small amount. The quarterly EDGAR refresh was moved from the 15th to the 6th for this reason (27 Dec 2026, the owner's decision): the gap is two to five days, not two weeks.

## What this record is not

It is not a second test with the bar lowered, and it is not a list to buy from. The page that shows it says the screen failed, first and in plain words.
