# The digest's reminders, printed once — 2 Dec 2026

**What was wrong.** The 30 Nov digest was 5,081 characters and the 1 Dec digest 5,321; Telegram takes 4,096, so both went out as two messages. A reminder was printed on its date and on every day of the week after it. On 30 Nov the reminder of 25 Nov (470 characters) was in its fourth digest and on 1 Dec in its fifth, beside the month-end and monthly ones; with the TECHM notice of 30 Nov no rung of the trimming ladder brought either day under the cap.

**The owner's choice (2 Dec, at the start of the session):** an overdue reminder is printed once. The other option, the reminders joining the trimming ladder, was not taken.

**The rule as built** (`E.remindersDue`, fourth argument; `scripts/fetch.mjs` passes it). A reminder without `days` is printed in the first digest on or after its date and in no later one. The job tells "first" from the date of the digest before this one, which is the last snapshot on file from an earlier day: the job saves a snapshot every day it runs, and a home backfill writes bars, not snapshots. So:

- a reminder dated on a weekend or a holiday is in the next session's digest, once;
- after an evening without a digest, the reminders it would have carried come in the next one, together;
- a reminder whose date is more than a week back with no digest since has lapsed, as before;
- a note with `days` (the two-day notes of 23 Nov and 15 Dec) keeps its days: it was asked for that many;
- a second run the same evening (Run workflow, force) prints the same block again.

Nothing else in the digest is changed, and no rung was added to the ladder.

## The two evenings replayed

The job of each evening was replayed offline against a stand-in for NSE: the payload rebuilt from the snapshot on file, the repository as it stood before that evening's commit. On the code of that evening the replay writes `latest.json` identical to the one committed, digest included, for both days, so the stand-in is a fair copy. With the rule:

| evening | as sent | with the rule | reminders printed | everything else in `latest.json` |
|---|---|---|---|---|
| 30 Nov | 5,081, two messages | **3,883, one message** (lists at level 3) | the month-end one (it carried two) | identical |
| 1 Dec | 5,321, two messages | **3,913, one message** (lists at level 3) | the monthly one (it carried three) | identical |

## What the rule does not do

Both days fit only at the last rung of the ladder, with 213 and 183 characters to spare. Without its reminders the 1 Dec digest is about 3,700 characters at that rung: the momentum list 932, the paper book 1,034, six momentum pullbacks 909, none of which is ever trimmed. So a day like 1 Dec has room for one reminder of about 400 characters and no more:

- 8 Dec (309 characters) and 17 Dec (345) fit on such a day by tens of characters, and not on a day with a data notice or a line of trades;
- 5 Feb (621) and 14 Jun 2027 (1,088) do not fit on any day like it, and will go out as two messages on their one day.

That is one evening each, not a week of them, which is what the choice was about. Making those days one message is a separate decision: shorter reminder texts, or the other option after all. Listed in the README, not built.

## Tests

`scripts/test.mjs`, section 19: seven checks (the cases above, and that without the previous digest's date the week applies as before). `npm test`: 331 checks.
