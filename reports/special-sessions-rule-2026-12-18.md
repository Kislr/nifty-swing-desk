# Special sessions — the pull rules (18 Dec 2026)

Owner, 18 Dec 2026: *add NSE pull rules for the special days in a year where trading happens at odd timings, or even on bank holidays or weekends, like Muhurat trading, so we do not miss capturing that data like we did while building this dashboard.*

No rule of the books or of the engine is changed by this. It is about when the daily job asks NSE, and when it takes the table NSE shows as the close of a session.

## 1. What was missed, and why

The Muhurat session of **Sunday 8 Nov 2026** (14:20–15:30 IST, by NSE's circular of 19 Oct 2026 as the press reported it) never reached the desk: on Monday 9 Nov the previous close on file differed from NSE's for 350 of 500 names (audit A18). The bars were put back from home on 21 Nov, with nine other weekend sessions of the ten years. A18 left the live job alone on purpose — *"the daily job stays Monday to Friday: a weekend slot could save a Muhurat session half-way through"*. That sentence names the second fault below; this file is the fix for both, and for a third.

The pull as it stood had three ways to lose a special session. Each was replayed against a stand-in for NSE on `main`'s code (section 5):

1. **No run on Saturday or Sunday.** The workflow's fourteen slots are `* * 1-5`. Monday's early slots could in principle still see Sunday's table (NSE shows it until Monday's pre-open), but the scheduler starts them ten to sixteen hours late.
2. **An evening session would be saved half-way through, and kept.** The job read any table stamped 14:30 or later as a close. A run at 18:32 during an 18:15–19:15 session saved the 18:31 table as the day's bar and sent the digest — and every later slot then said *"snapshot 18:31 is the latest NSE can have published — nothing to fetch"*, because `sessionDone` asks only for a stamp of 16:00 or later.
3. **A session over before 14:30 never reached the history.** A table stamped 12:45 (a disaster-recovery drill ends at 12:30) is "intraday" at any hour of the evening: snapshot written, no bar appended, no digest.

## 2. The sessions NSE holds outside the regular day

On file since the home run of 21 Nov (the dates are the run's own list; the hours are from memory except where said, and were not checked against the circulars):

| date | day | what | hours (IST) |
|---|---|---|---|
| 2019-10-27 | Sun | Muhurat | evening, about 18:15–19:15 |
| 2020-02-01 | Sat | Budget day | regular, 09:15–15:30 |
| 2020-11-14 | Sat | Muhurat | evening, about 18:15–19:15 |
| 2023-11-12 | Sun | Muhurat | evening, about 18:15–19:15 |
| 2024-01-20 | Sat | special full session | regular |
| 2024-03-02 | Sat | disaster-recovery drill | two short sessions, over by 12:30 |
| 2024-05-18 | Sat | disaster-recovery drill | two short sessions, over by 12:30 |
| 2025-02-01 | Sat | Budget day | regular |
| 2026-02-01 | Sun | Budget day | regular |
| 2026-11-08 | Sun | Muhurat | 14:20–15:30 (NSE circular of 19 Oct 2026, as reported) |

And on weekdays that are trading holidays: the Muhurat hour of Diwali — in the evening in most years (2024: Friday 1 Nov, from memory), in the afternoon in 2025 (Tuesday 21 Oct) and again in 2026. So the cases are: **a weekend at regular hours, a weekend or a holiday in the afternoon, a weekend or a holiday in the evening, and a Saturday morning.** The next Diwali Laxmi Pujan is expected on Friday 29 Oct 2027 (third-party calendars; NSE had not published its 2027 list when this was written), a weekday, at an hour NSE names about three weeks ahead.

## 3. The rules

**(a) The job runs on every day of the week** (`.github/workflows/daily.yml`). The fourteen weekday slots are as they were. Added: two late slots on every day (15:32 and 17:32 UTC — 21:02 and 23:02 IST when started on time), because an evening session ends after the ladder's last slot; and three more on Saturday and Sunday (02:32, 08:32, 13:02 UTC). The 18:00 IST gate is unchanged and applies on every day. NSE's table keeps showing a weekend session until Monday's pre-open, so any slot that starts after the close saves it, however late the scheduler is.

**(b) Before NSE is called — `E.pullPlan(latest, now, special)`.** `done`: the snapshot on file is the last session NSE can have published; NSE is not called (as since 21 Nov). `pull`: a weekday, or a date listed in `config.json → sessions.special`, lies between the snapshot on file and now — an ordinary run. `probe`: only unlisted Saturdays and Sundays do. A probe asks NSE for the table (two tries instead of four); if the table is the one on file it stops there, one call; **if NSE refuses, that is a warning in the run's log and not a Telegram alert** — nothing is known to be missing, the other weekend slots ask again, and a session that slips through all of them is the `HISTORY GAP` line of the next digest, as before. The moment a probe sees a new date on NSE's table it is an ordinary run.

**(c) Is this the closing table? — `E.sessionState(stamp, now, special)`.** From the stamp on NSE's rows, the clock and the list. The first line that applies:

| rule | when | final when |
|---|---|---|
| `listed` | the date is listed with hours other than 09:15–15:30 | the stamp is 30 minutes old **and** at or after the listed close — or, if the list has the hours wrong, once the clock is past 18:00 IST and an hour past the listed close |
| `evening` | the stamp is after 16:10 (later than a regular table ever carries) | the stamp is 30 minutes old — during a session it is seconds old |
| `short` | the stamp is before 14:30 | the stamp is 30 minutes old **and** it is past 18:00 IST on that date; before that it is intraday, as it always was |
| `regular` | the stamp is from 14:30 to 16:10 | always, as before |

Nothing is assumed about the calendar: a session nobody listed is recognised by its stamp. A wrong entry in the list can delay a session by a slot; it cannot lose one.

**(d) What is saved.** A scheduled run that finds a table that is not final **saves nothing** and leaves it to a later slot. (A manual run still writes an intraday snapshot, as before — marked, see below.) A final table is saved like any evening's: snapshot, bar in the history, digest, the results top-up. The session's record travels with the snapshot when the day was not an ordinary one — `session: { final, rule, kind, name?, hours? }` in the snapshot and `latestSession` in `data/index.json` — so that the site reads the snapshot as the job did (`E.analyzeLatest`: a 12:45 closing table is not "intraday"; an 18:31 table saved by hand while the session was open is), and so that:

**(e) `E.sessionDone` reads the record.** A table saved while its session was open is never the last word: the next slot asks NSE again, and if the stamp is the same but now final, saves it again as the close. A listed session's closing table ends the evening whatever its stamp. An unlisted short session does not: the later slots ask NSE again that evening and read "unchanged" — deliberately, in case NSE's table at 18:05 was a stale one.

**(f) The digest says so, once.** `DATA NOTICES` → `• SPECIAL SESSION: Muhurat trading, Friday (listed 18:15–19:15) — NSE's table closed at 19:27. Saved as a session like any other, as the ten-year history has them`. The bar is a bar: the ten-year history and every backtest count these sessions (A18), so the paper books and the rankings count them too. The site's status pill adds the session's name.

**(g) The list is optional.** `config.json → sessions.special`: `[{ "date": "2027-10-29", "name": "Muhurat trading", "open": "18:15", "close": "19:15" }]`, hours in IST. It makes the close exact, turns a weekend probe into an ordinary pull (four tries, an alert if NSE refuses), and puts the name in the digest. It is empty today — no special session is announced. A yearly reminder (1 Oct) asks whether NSE's circular is out.

## 4. What does not change

An ordinary evening. Replayed on `main` and on this branch from the same files (Friday 18 Dec, table stamped 16:00, run at 18:05 IST): the snapshot, the history file, the index funds' file and the adjustments are the same to the byte, the run logs are the same line for line, and `data/index.json` and `data/latest.json` differ by one added field each, `latestSession: null` and `session: null`. A manual run at 11:00 and the evening after it: the same four files byte for byte. The 14:30 rule for a stamp without a record is as it was; so are `npm test`'s 404 earlier checks.

One reorder, on every day: "snapshot unchanged" is now found straight after the first call, before the NIFTY 50 row and the index funds are asked for — a holiday evening costs NSE one call a slot, not two.

## 5. The replay

`scripts/fetch.mjs` run unchanged against a stand-in for NSE and for the clock (a preloaded module that answers NSE's addresses from a saved snapshot with a chosen stamp, and fixes `Date.now`), on a copy of the repository's data, Friday 18 Dec on file. Not NSE itself: a cloud session cannot reach it.

| case | run (IST) | NSE's table | result |
|---|---|---|---|
| Saturday, no session | 08:02 | Fri 16:00 | done, NSE not called |
| | 18:32 | Fri 16:00 | probe: one call, "snapshot unchanged", nothing written |
| | 21:02 | refuses (403) | probe: two tries, warning, exit 0, no alert, nothing written |
| the same refusal on Monday evening | 18:05 | refuses | four tries, run fails, alert — as before |
| Sunday evening session, not listed | 18:32 | Sun 18:31, open | not final (1 min old): nothing saved |
| | 19:32 | Sun 19:27 | not final (5 min old): nothing saved |
| | 21:02 | Sun 19:27 | **saved**: snapshot, bar, digest with the SPECIAL SESSION line (4,044 characters, one message) |
| | 23:02, and Mon 02:00 | — | done, NSE not called |
| Monday after it | 18:05 | Mon 16:00 | saved; no HISTORY GAP; Sunday's bar is in the history before Monday's |
| the same, listed 18:15–19:15 | 18:32, 19:32, 21:02 | as above | not final, not final, saved by the `listed` rule |
| the list has the hours wrong (listed evening, held in the afternoon, stamp 15:45) | 18:32 | Sun 15:45 | not final: before the listed close |
| | 21:02 | Sun 15:45 | saved: "the day is over — the list has the hours wrong" |
| Saturday drill listed 09:15–12:30, stamp 12:45 | 18:32 | Sat 12:45 | saved; 21:02: done, NSE not called |
| the same drill, not listed | 18:32 | Sat 12:45 | saved by the `short` rule; 21:02: asks NSE, "unchanged" |
| a manual run with the Sunday table three minutes old | 19:30 | Sun 19:27 | intraday snapshot, marked not final, no bar, no digest |
| the 21:02 slot after it, same stamp | 21:02 | Sun 19:27 | saved again as the close: bar, digest |
| `main`'s code, Sunday evening | 18:32 | Sun 18:31, open | saved as the close, digest sent; 21:02: "nothing to fetch" — fault 2 |
| `main`'s code, stamp 12:45 | 18:32 | Sat 12:45 | "(intraday)", no bar — fault 3 |

`npm test`: 419 checks (404 before) — the rule line by line, the plan, the record through `sessionDone` and the analysis, the digest's line, the yearly reminder, the workflow's slots, the job's order of steps.

## 6. What this does not do, and what is not known

- **NSE's table on a special day has not been seen by this job.** That it carries the session's date and a stamp that stops moving after the close is taken from how it behaves every evening. The first live case is the next special session NSE announces; its run log says `session: … closing table (…)` and is the thing to read the morning after.
- **The scheduler.** If GitHub starts none of a weekend's slots between a session's close and the next pre-open, the session is missed as before: `HISTORY GAP` in the next digest, `node scripts/backfill.mjs --from <date> --members` from home (BACKFILL.md). Two sessions on one weekend (Saturday and Sunday) each need a slot of their own day.
- **A weekend probe that NSE refuses every time** is silent until the next digest's `HISTORY GAP` — by design, so that an idle weekend cannot send alerts. Listing the session removes the silence.
- **Weekday holidays** are not known to the job, as before: on a holiday each slot asks NSE once and reads "unchanged".
- **A manual run inside market hours** between a drill's two sessions, or during a trading halt, reads an early stamp as intraday, as it always has; the evening's slot saves the day.
- **The outside clock** (README, "When the digest is late"), if it is ever set up, needs no weekend entry: the cron slots are the weekend's backstop.
