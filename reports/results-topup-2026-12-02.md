# The "buy if you can" tag kept current: the daily results top-up — 2 Dec 2026

**The owner's call (1 Dec):** the tag on the site's Results drift card is only as new as the trade list, and the list was only as new as the last home run. The daily job is to run the results-dates top-up and the drift re-run after the snapshot.

**Not shown here, and it cannot be from a cloud session:** whether NSE's filings lists answer a GitHub runner. The market-watch call does. Everything below was run against a stand-in for NSE; the first live evenings are the test, and the fallback if NSE refuses is at the end.

## What was built

**`scripts/results-dates.mjs --tail`.** Each of the three lists (financial results, integrated filing, board meetings) is asked once, from the last day any saved window of that list reaches, that day again, to today. The day is asked again because the run before ended in the evening and results go on arriving until midnight. The answers are saved under `data/results/raw/tail/`, verbatim, as the home run saves its own. Then `events.json` is rebuilt from every saved answer, exactly as `--reparse` does. It asks twice at most and waits 15 seconds at most for an answer, so a refusal costs about a minute. If NSE does not answer, nothing is rewritten, the log carries one warning line, and the script ends without an error. It writes no report.

**`scripts/backtest-pead.mjs --card`.** The same study on the same files; only `data/results/drift.json` is written. The job commits `data/`, not `reports/`, so the file goes on naming the last report on file (`report`) and now the close that report was written at (`reportAsOf`). It also says how far the results list reaches (`events.to`).

**The workflow.** One step after the snapshot is pushed, only in the run that saved the day's closing snapshot (`fetch.mjs` says so through a step output), with a four-minute limit and allowed to fail. The slots after that run still do not call NSE at all (A19). `data/results` goes up as a second commit, `data: results drift <date>`.

**The card** (`drift.js`). It shows "results read to" beside "data to". When the results list is two or more sessions behind the last close, it says so and says what to run from home: a list that has not been read is not the same as a list with no new result on it. One session behind is the ordinary minute between the evening's two commits and is not flagged.

**A home pull afterwards** removes the tail files its own windows now cover and reads any that reach further.

## The replays

All against a stand-in that answers NSE's three lists from the answers the home pulls saved, as they would have stood at a given hour: only the rows NSE had published by then, in NSE's order.

**1. A week of evenings, 11–18 Nov, the height of the Sep-quarter season.** The last windows on file were cut back to 10 Nov, as a home pull on the morning of the 11th would have left them (made by the script's own full pull against the stand-in, so that path was exercised too). Then the top-up was run for the evenings of 11, 12, 13, 16, 17 and 18 Nov at the hours the digest went out, and once more on the morning of the 19th.

| evening | events on file | of November |
|---|---|---|
| start (to 10 Nov) | 95,394 | — |
| 11 Nov 18:30 | 95,444 | 1,015 |
| 12 Nov 18:45 | 95,634 | 1,205 |
| 13 Nov 19:10 | 95,877 | 1,448 |
| 16 Nov 18:30 | 96,067 | 1,638 |
| 17 Nov 19:44 | 96,067 | 1,638 |
| 18 Nov 18:28 | 96,070 | 1,641 |
| 19 Nov 09:00 | 96,071 | 1,642 |

The file at the end holds **the same events for every one of the 2,826 symbols as the file the home pull of 19 Nov made** (the committed `events.json`), date, time, period and source, and the same coverage table. The order of 71 symbol keys differs. The PEAD run on it is the committed run to the last field (1,928 trades, the desk row, the drift reading) but for the order of one list of names in its coverage paragraph. The 21 tail files of the week are 3.3 MB.

**2. NSE refuses (HTTP 403 on the filings lists, and on the first visit).** One warning line naming the list, the window and NSE's answer; `events.json` byte for byte as it was; exit 0. The card's file is re-run on the events on file.

**3. A home pull after the week.** 18 tail files removed as covered, the 3 that reach a day further read with the windows; the events again the same as the committed file.

**4. The whole evening of 1 Dec as the workflow runs it.** The job saved the snapshot and told the workflow so; the top-up asked the three lists for 18 Nov → 1 Dec; the card's file was rebuilt on data to 1 Dec. A second run the same evening called nothing. The two new steps took under nine seconds. In this replay the stand-in has nothing after 18 Nov, so "results read to 1 Dec" is the stand-in's answer and not NSE's: what was really filed from 19 Nov to 1 Dec is read on the first live evening, or from home.

## What changes on the site from the first evening

The card's figures are the same run on each day's bars, so they move with the open trades. On 1 Dec's bars: +0.157R a trade over 1,928 trades (the report on file, written at the close of 20 Nov, says +0.154R), 25 trades still open (44), largest year 34% of the R (35%), the desk row +0.096R (+0.095R). The verdict reads as before. The card says which close its figures are from and which close the report was written at. The readings of 17 Dec and 12 Apr are made from a full run and a committed report, as before.

## Found on the way — and changed the same day (see the addendum)

**Two filings of one symbol on one day.** `buildEvents` keeps one event per symbol and day, and its sort does not order two filings of the same day (the comparison answers "first" both ways round), so which filing gives the event its time is left to the sort. On the file on record: 34,340 symbol-days carry two or more filing times; the event has the earliest in 34,152 of them, the latest in 183 and another in 5. It matters when the times straddle 15:30, which decides the reaction day: 537 symbol-days, 246 of them on names that were ever members, and there the earlier time was kept in 244 and the later in 2. (Counted on raw tickers, without the rename chain, so approximate.) The rule is frozen and the events file feeds it, so at first nothing was changed; the top-up reads its files in the order that reproduced the home pull above.

## If NSE does not answer the runner

The warning appears in the run's log every evening and the card says how far the list has been read. Then the top-up stays a home run every few days through a results season (BACKFILL.md, "Results dates — the top-up"), and the step can be left as it is: it costs a minute and the re-run of the card on each day's bars is still worth having.

## Addendum, the same day — the earliest filing of the day gives the time

**Owner's instruction, 2 Dec:** make the change if it makes `events.json` more foolproof. It does: with the order stated, the events do not depend on the order the rows arrive in, so a home pull, a `--reparse` and the daily top-up make the same file by construction, not by the order they happen to read in.

**The change.** In `buildEvents`, two rows of one symbol and one day are ordered: a filing before a board-meeting date (as before), then the earlier time, then the period label. The first is kept, so the event carries the hour the result first went out.

**On the record** (`data/results/events.json` rebuilt from the saved answers; `reports/results-dates-2026-12-02.md`): the same 96,071 events on 2,826 symbols, the same dates and sources. 188 take another time and 170 another period label. Seven change sides of 15:30, which decides the reaction day:

| symbol | results day | time before | time now | ever a member |
|---|---|---|---|---|
| BAJAJHLDNG | 2018-08-03 | 19:54 | 12:02 | yes |
| IRCON | 2019-08-09 | 19:53 | 12:55 | yes |
| INDOWIND | 2019-08-07 | 15:30 | 15:12 | no |
| EIMCOELECO | 2020-06-26 | 16:38 | 12:30 | no |
| EMAMIREAL | 2021-09-29 | 22:50 | 14:10 | no |
| MAHAPEXLTD | 2023-11-11 | 22:41 | 13:46 | no |
| AIFL | 2025-10-27 | 17:18 | 12:45 | no |

**The PEAD run on the rebuilt file, beside the run on the file as it was, on the same bars (to 1 Dec):** two reactions are measured on the same day instead of the next (5,792 for 5,790). The primary row — 1,928 trades, +0.157R — the desk row, the verdict and the Results drift reading are the same to the last field, every trade. Two comparison rows move by one trade: the top decile without the volume screen, 2,415 trades and +360.6R for 2,416 and +360.3R; the base rate, 9,294 and +421.0R for 9,293 and +422.1R. Their expectancies read as before (+0.149R, +0.045R).

**The six trades counted twice** (found 1 Dec) are a different thing — two filings on different days mapping to one reaction day — and are not touched.

## A switch to try it on any day

*Run workflow* on the daily job has a **Results top-up only** box (`topup`). Ticked, the run skips the snapshot and the digest and does the top-up step by itself: the three lists asked from the runner, `events.json` and the card's list rebuilt and pushed if NSE answers, the one warning line if it does not. It is the way to learn whether NSE answers a GitHub runner without waiting for an evening.

## The first live run — 2 Dec, after the merge

PR #63 was merged at 12:05 IST. Run #196 of the daily workflow was started by hand at 12:06 IST (06:36 UTC) with *Results top-up only* ticked, and finished green in 42 seconds; the top-up step took 13.

**NSE answers a GitHub runner.** From the step's log: `NSE answered on https://www.nseindia.in; the API calls go there`, then, for 18 Nov → 2 Dec:

| list | rows NSE gave | rows read as results events |
|---|---|---|
| financial results | 0 (the list has been all but empty since April 2025) | 0 |
| integrated filing | 41, from 18 Nov 12:26 to 1 Dec 18:12 | 23 — the other 18 carry no broadcast time, and a row without one is not an event, as in a home pull |
| board meetings | 139, meeting dates 18 Nov to 2 Dec | 17 with results as their purpose |

`reparsed 119 saved windows and 3 from the daily top-up → 222600 rows`; **96,088 events on 2,830 symbols, reaching 2026-12-02** (96,071 on 2,826 before). The 18 events dated 19 Nov or later are small companies but one: ENRIN, 25 Nov 22:53, the only name among them that was ever in the NIFTY 500. SETCO filed twice on 30 Nov, at 12:41 and 12:43, and the event has 12:41: the addendum's rule on its first live day.

The card's list, re-run by the same step: `data to 2026-12-01, results list to 2026-12-02; 63 trades shown, 25 open, newest entry 2026-11-17; 0 forward`. Nothing filed since 18 Nov opened a trade under the rule, so there is no tag to show. The run pushed `data: results drift 2026-12-02` (676f647): `drift.json`, `events.json` and three files under `data/results/raw/tail/` (133 KB). No snapshot was taken and no digest sent.

**Rows without a broadcast time, looked at because the tail's share of them is high (18 of 41):** they do not get one later. Of the seven rows of 18 Nov that are in both the home pull of 19 Nov and this run, the four that had no broadcast time then have none now; over the saved windows since April 2025 the share is 6% to 16%. They are late filings and revisions, and the top-up loses nothing by reading them once.

**The card on the live site**, once Pages had rebuilt: *paper reading, no orders · rule frozen 2026-11-21 · data to 2026-12-01 · results read to 2026-12-02 · no forward trade yet*; the ten-year line with the figures of 1 Dec and, after the report's name, *written at the close of 2026-11-20; the figures here are the same run at the close of 2026-12-01, rebuilt by the daily job*; no console errors. The browser showed the old `drift.js` from its cache until a hard reload — Pages lets a file be cached for ten minutes, so on the evening of a change to the page the card can lag by that much.

**Not yet seen live: the evening path** — the top-up as the step after a scheduled run's own snapshot (the step output from `fetch.mjs`, the second commit). It was replayed offline for 1 Dec; the first scheduled evening is its test.

## Tests

`scripts/test.mjs`, section 20: eleven checks (one of them for the addendum) — the windows read from file names, the order the tail is read in, what a full pull makes redundant, the card's staleness rule, the top-up end to end over three evenings against a stand-in (results arriving, a later filing of the same day, a refusal), and the card-only run (what it writes, twice the same, refused for a windowed run). `npm test`: 332 checks (314 before: seven for the reminders, eleven here).
