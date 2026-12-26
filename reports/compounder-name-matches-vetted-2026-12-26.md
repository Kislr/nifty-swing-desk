# The name matches, read before the run (26 Dec 2026)

The Sharadar loader ties a filer to a price series by its SEC number, and — for a filer Sharadar does not know by that number — by its EDGAR name in one series' name history. On 23 Dec the owner decided that series matched by name are used and that `name-matches.json` is read before the run. The load of 26 Dec tied 72 filers by name (35 by an exact name, 37 by a name that differs only by HOLDING(S) or GROUP). This is the reading. No backtest result existed when it was made, and none exists as this is written.

## What the reading found

| what the filer is | filers | used |
|---|---|---|
| the listed company itself, before it re-registered under a new SEC number (a move of domicile, a holding company put on top, a merger into a new parent) | 26 | yes |
| the listed company itself until a holding company took the listing over, after which it went on filing as that company's subsidiary | 2 | up to the date of the change |
| a subsidiary or operating partnership that files an annual report of its own; the listed parent is tied to the same shares by its own SEC number | 25 | no |
| a different company with a similar name, or the other side of a spin-off or acquisition | 14 | no |
| a company that later merged into a listed shell; the series before the merger is the shell's | 5 | no |

28 of 72 are what the name match was written for. The other 44 would each have put a second filer, with accounts of its own, on a series that is another company's — a subsidiary beside its parent, or one company's accounts on another's price. The dates do not show it: all but a few of the 44 were filing while "their" series traded.

The reading was made from what is publicly known of each company, not from a lookup of every filing. Three of the fourteen "different company" entries were not confirmed and are left out for that reason; leaving a right match out only puts the filer back among those without a price.

## The rule, fixed before the run

1. **The vetted list.** `compounder/data/us/name-matches-vetted.json` — SEC filer numbers and EDGAR names only, nothing of the licensed data — holds the 28 under `keep` (two with an end date, `until`) and the 44 under `drop`, each with its reason. The backtest uses a filer tied by name only if its number is under `keep`, and only up to `until` where there is one. A filer the loader ties by name that is in neither list — a later load may produce one — is left out until it has been read.
2. **One series, one company.** A filer tied by name is left out on a date on which its series is priced for a filer tied by SEC number. The 26 predecessors stop filing when the new registrant starts, but the survivor count keeps a filer active for 456 days after its last annual report, so for up to four cohorts both would have been ranked on the same shares; the registrant that took the listing over stands.

`--no-name-matches` still drops all of them. The report of the run says how many name matches were used, how many were left out, and on how many cohort dates rule 2 applied.

This is a ninth reading beside the eight of `reports/compounder-h3-backtest-built-2026-12-23.md`: like them it is settled before the real run and is not changed after it.

## Checks

Three in `scripts/test-compounder.mjs`, on the made-up store: a name-tied filer whose series is priced for a filer tied by SEC number is left out; with an empty list no name match is used; an entry with an end date is used up to it and not after. `npm test`: 453 (450 before).

## The owner's question, the same day — keeping what the data taught without keeping the data

Asked: could the changes companies went through over the ten years be kept as inferences and data-backed presumptions, so that a later test is tighter without the licensed files. Answered, not built:

- **What may be kept and published.** Results of the test, summary statistics and counts (the licence's "derived works"), and anything that is public record in its own right — SEC filer numbers, EDGAR names, the fact that a company re-registered. The vetted list is of that kind.
- **What may not.** Per-company rows taken from the files — a delisting date and reason for each series, a last price, a ticker history. A reformatted copy is still the data.
- **What would be worth keeping.** From the run's own detail file, by cohort year: how many of the benchmark's and the top decile's holdings left inside their year and how (acquired, failed, for cause, voluntary, over the counter, reason not given), the average return of each kind to the exit, and the difference between the full universe and the survivors-only universe. Those are statistics, and with them a later survivors-only run on free prices can be corrected by a measured amount instead of an assumed one.
- **Its limit.** Such a correction belongs to this universe, these years and this screen. It cannot stand in for the prices when a different rule is tested — a momentum rank picks other companies, and the ones that left behave differently under it — so the risk-adjusted momentum test should still be run on the files while they are on hand.

If the owner wants it, it is a separate script that reads `backtest-detail.json` after the run and writes one counts-only report; it touches nothing of the test.
