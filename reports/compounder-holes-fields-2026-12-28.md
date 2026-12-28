# Compounder — the departed filers with no price series, by a field of a file (2026-12-28)

**In one line:** of the 97 departed filers in the band with no price series (652 company-cohorts), 1 show a field that puts a class of theirs on a national exchange while they were in the band (9 company-cohorts), 5 had left their exchange before, 8 were registered for an exchange at some time with no Form 25 on file, 77 are over the counter or never registered for an exchange by their own filings, and 6 no field places.

Sorted by `node scripts/compounder-holes-fields.mjs` (README, known limit C2) from each filer's EDGAR record and the repository's filing dates. Counts only: no ticker, no name, no SEC number. The per-company list is `holes-fields-detail.json` beside the store and stays out of the repository. A filer is put in the first class that fits, in the order of the table. This sorts; it decides nothing.

| what the files say | filers | company-cohorts | share of these company-cohorts |
|---|---:|---:|---:|
| a Form 25 after its first cohort in the band: a class of its securities was on an exchange while it was in the band | 1 | 9 | 1.4% |
| a Form 25 before its first cohort in the band only: it had left its exchange | 5 | 12 | 1.8% |
| registered under section 12(b), no Form 25 on file: a class on a national exchange at some time | 8 | 22 | 3.4% |
| over the counter by EDGAR's exchange field | 23 | 195 | 29.9% |
| registered under section 12(g) only: a class of shares, not on a national exchange | 47 | 283 | 43.4% |
| reported under section 15(d) only: no registered class of shares | 7 | 53 | 8.1% |
| no field says | 6 | 78 | 12.0% |

## How to read it

- **A Form 25 is filed for any listed class** — a bond, a warrant or a preferred share as well as common stock. A filer in the first two rows had something on an exchange; whether it was its common stock the form does not say.
- **Section 12(b)** registers a class on a national exchange; **12(g)** registers a class that is not on one; **15(d)** is a duty to report that follows a registered offering, with no registered class. A filer whose only trace is 12(g) or 15(d) was not exchange-listed by its own filings.
- **The exchange field** is today's, and is empty for most filers that have stopped filing.
- **A company-cohort** is a cohort date on which the filer was in the band by its reported float; some fall after its share stopped trading, so the counts are upper bounds on what could have been bought.
- The size of the whole — every departed filer in the band, with a series or without — is in `reports/compounder-holes-2026-12-26.md`.

