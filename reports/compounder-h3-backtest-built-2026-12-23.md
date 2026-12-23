# The third hypothesis's backtest — built and tried on made-up files, 23 Dec 2026

**Session B of the 10 Dec order, twenty-fourth session. Nothing is bought, no Sharadar file has been read, and no result exists.** This file says what was built, what it was tried on, and the eight details of the arithmetic the hypothesis file leaves open — each was the owner's to change before the real run, and he has answered: all eight as written (23 Dec). What is tested is `reports/compounder-hypothesis-3-2026-11-23.md`, final since 10 Dec; nothing in it is touched.

Research aid, not investment advice.

## What was built

- **`scripts/compounder-h3.mjs`** — the test. Run as `node scripts/compounder-backtest-us.mjs --h3` (`npm run backtest:compounder:h3`). The backtest script hands over to it on `--h3` and is otherwise as it ran on 5 Nov, so the two reports of that day are produced by the code that produced them.
- It reads the loader's store (`compounder/data/us/sharadar/store/`: `prices/`, `filers.json`, `departures.json`) and the EDGAR side (`universe.json` with its `departed` list, `facts/`). No key, no network.
- Per cohort: the screen point-in-time as before; a filer priced through its series; market cap from the unadjusted close `u`; the ranked universe held equal-weight as **the benchmark**; the v0.3 **top decile** under test; the bottom decile, the quality list and the **control** (top decile on gross profit ÷ total assets) for information.
- **25 basis points a side**; the **delisting convention** from `departures.json` — acquired at the last traded price, everything else less the haircut, and on the pessimistic row a total loss — with what is left **earning the benchmark's return** to the end of the year.
- The **rolling portfolio** marked at month ends, and on it the **three conditions**; **row 1** and **row 2**; **row 3**, every enabled v0.3 threshold ±20% on row 1; **survivors only**; the four readings that count against a pass (one episode, one sector, the convention, the control).
- It writes `reports/compounder-backtest-us-h3-<date>.md` and `.json` — returns of portfolios and counts, no ticker, no name, no price — and `backtest-detail.json` beside the store (git-ignored): each cohort's members and how every departed holding was closed.
- **A run on a store that is not the loader's is labelled.** Unless the store's `meta.json` says it was written from Sharadar's bulk files, the report is named `…-made-up`, and says at its head that it is a trial and not a result.

## What it was tried on

**The tests** (`scripts/test-compounder.mjs`, 25 new checks; `npm test` 444, 419 before): one holding under each row of the convention; the benchmark's parked money and another portfolio's; costs; the rolling marks; the episodes; each condition at its bar; and the script end to end on a made-up store of sixteen companies, four of them departed in four different ways.

**Full size, on made-up prices.** A store in the loader's shape was built from the repository's own filer lists and EDGAR facts — 4,715 series (3,082 store companies and 1,633 departed filers), 14.7 million company-days, 2013 to December 2026, random prices, every departed series ended by a closing event drawn at random. On it:

| | |
|---|---|
| cohorts | 44, January 2015 → October 2025 |
| the benchmark | 1,201 companies a cohort on average, 26% of them departed filers (43% in the first cohort) |
| the top decile | 121 |
| holdings closed inside their year | 2,614 of 52,842 company-cohorts in the benchmark (4.9%) |
| the whole run, with the ±20% shifts | about 80 seconds; row 1 alone 14 |
| memory at its highest | 2.8 GB |

The figures that run printed are arithmetic on invented prices and are not written down here.

**Checked by another route.** Six cohorts' twelve-month returns — benchmark, top decile, bottom decile and control, on both rows, 48 figures — were recomputed from the store's files by a separate script that shares no code with the test: each holding in closed form, and the benchmark's parked money by iterating its definition to a fixed point instead of stepping through the days. All 48 agree to fourteen decimal places.

## The eight readings — the owner's to change before the real run

**Owner, 23 Dec 2026, the same session: all eight stand as written.** Series matched by name are used, and `name-matches.json` is read before the run. From here on nothing in this list is changed — not before the real run without a dated line here, and not after it at all.

The hypothesis file fixes the claim, the benchmark, the bars, the rows and the convention. These are details it does not spell out. Each is taken the same way for the top decile and the benchmark, and each is printed again at the foot of every report the script writes.

1. **Costs on a holding that is closed early.** 25 basis points when bought and 25 on what it is closed at — an acquisition too. What is left then earns the benchmark's return at no further cost. *The alternative: charge a purchase and a sale for the parked money as well, which costs every portfolio a further half point on about 5% of its holdings.*
2. **"Earns the benchmark's return"** is the return of the same cohort's benchmark from the closing day to the exit. For the benchmark's own closed holdings that works out as the return of what the benchmark still holds.
3. **An episode** runs from a high of the benchmark's monthly curve to its lowest mark before that high is regained, and counts at 15% or more; a fall still open at the end of the window counts. A long fall with a partial recovery in the middle is therefore one episode, not two. A window with no such fall would leave condition 2 not testable — not a pass.
4. **The rolling portfolio** is a quarter of capital in each of the last four cohorts, brought back to a quarter each at every month end at no cost, as on 5 Nov; a quarter not yet bought earns nothing, so the first three quarters and the last year are part cash. A cohort is sold no later than the day the same quarter's next cohort is bought. *One thing differs from the 5 Nov code, and is a correction: there a cohort's first month — from its purchase to the month end — was left out of the curve. Here it counts.*
5. **Which series a filer is priced through**: the first — tied by CIK before tied by name, the oldest first — with a close in the ten sessions to the date, still trading on or after it, and with no closing event on or before it. **A share that has already moved over the counter is not bought.**
6. **When a holding is closed**: at the first closing event dated after the purchase and on or before the exit; and when a series stops more than ten sessions before the exit with no such event, at its last close, as "reason not given".
7. **The control** ranks on gross profit ÷ total assets from the latest 10-K filed by the date; a company with no gross-profit line cannot be in its top decile.
8. **Survivors only** takes the departed filers out of the universe and keeps the price source, so only the universe differs. *The alternative is the Yahoo store, which would mix a second difference in; the cross-check answers that one.*

Also the owner's, as already written in addendum 3: **series matched by name** are used (`--no-name-matches` leaves them out), and `name-matches.json` is read before the run.

## Not built

- **The same test for the risk-adjusted momentum rule** (the hypothesis file's last section). It needs its own short file first — universe, rebalance calendar, costs — and that file is not written.
- Nothing of the site: the US dashboard is conditional on a pass.

## The home run, when the subscription is in hand

In this order, each step read before the next: `node scripts/compounder-sharadar-us.mjs --check` and its vocabulary against addendum 3; the load, and its report's counts; `name-matches.json`; `node scripts/compounder-sharadar-crosscheck.mjs`; then `node scripts/compounder-backtest-us.mjs --h3`. Pushed: the load report, the cross-check report and `reports/compounder-backtest-us-h3-<date>.md` and `.json`. Nothing else leaves the computer, and the Sharadar files are deleted within thirty days of cancelling.
