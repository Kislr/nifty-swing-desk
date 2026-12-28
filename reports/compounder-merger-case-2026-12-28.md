# Compounder — one merger's continued series against what a holder received (2026-12-28)

**In one line:** across the purchase of Gannett Media Corp. (SEC filer 1635718) on 2019-11-19, the price series the test followed does not give a holder what the merger's terms gave: it is -32.95% of the holding away, and its step equals no adjustment: the day is read as a fall in price.

Worked by `node scripts/compounder-merger-case.mjs` (README, known limit C3) from the store on the owner's computer. This report carries the public terms and percentages only — no price and no ticker; the prices and the working to the cent are in `merger-case-detail.json` beside the store and stay out of the repository.

## The case

- **The terms** (public): each share converted into $6.25 in cash and 0.5427 of a share of the buyer, plus cash for any fraction of a share. Source: EDGAR, filer 1635718: Form 8-K of 19 Nov 2019, exhibit 99.1 (accession 0001193125-19-295996), and the merger proxy DEFM14A (accession 0001140361-19-018311).
- **Why this case:** it is the one filer the test prices through a series that continues past the purchase (`compounder/data/us/listing-ties.json`). Every other acquired holding is closed at its last traded price.
- **The two days:** the last close of the bought company, 2019-11-19, and the next close of the same series, 2019-11-20.

## The working, as shares of the holding

| per share held on the last day | return over the two closes |
|---|---:|
| what a holder received: the cash, and the buyer's shares at the next close | +2.23% |
| what the series' adjusted close says | -30.71% |
| the gap (series less holder) | -32.95% |

**The series' step equals no adjustment: the day is read as a fall in price.** It is not the terms to the cent.

## The last traded price against the offer

On its last day the bought company closed +0.12% from the value of the terms at the buyer's close that day. That is the size of what the "last traded price" convention leaves on the table, or takes, for a deal like this one on its final day.

## What it means for the test

- A holding of this filer bought at one of the cohort dates of the year before the purchase and held through it was valued -32.95% of itself away from what a holder had. It is one holding among a cohort's — over a thousand in the benchmark, over a hundred in the top decile — so its weight in a cohort is that gap divided by the number held; whether the filer was held, and in which of the two, the test's own run says and this working does not. It is recorded, and the verdict of 26 Dec is not reopened by it (README, C0).
- It is one case. It says how this series was adjusted, not how every continued series is; the test has one such filer.
- Cash paid for a fraction of a share is not in the working: it is under a cent a share.

