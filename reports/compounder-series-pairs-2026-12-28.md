# Compounder — series that carry on past the day another series of the same registrant stops (2026-12-28)

**In one line:** between 2003-01-02 and 2014-10-01, 9 pairs of series under 9 SEC numbers — one series stops while another of the same registrant has prices before that day and after it. Each is to be read against EDGAR before any return is computed.

Counted by `node scripts/compounder-series-pairs.mjs` (README, D0d; `reports/compounder-hypothesis-3-earlier-years-2026-12-27.md`, addendum 4). It reads Sharadar's Tickers table alone — a series' SEC number, category and first and last price day — and computes no return. Counts only are published; the pairs themselves are beside the store and stay out of the repository.

## What was looked at

| | series |
|---|---:|
| price series in the Tickers table | 21,107 |
| not common stock | 1,247 |
| a secondary share class | 1,518 |
| no price days, or no SEC number | 86 |
| **looked at** | **18,256** under 18,025 SEC numbers, 229 of which have more than one |

## The count

| in the window | pairs | SEC numbers |
|---|---:|---:|
| one stops, the other has prices before and after: **to be read** | **9** | 9 |
| — of those, the other began less than 30 days before (a hand-over; a holding could span it only if bought in those days) | 6 | |
| the other begins only after the first stops (a new series for the same registrant: nothing is held across; not on the list) | 73 | |

By the year the series stopped: 2004 2, 2007 1, 2008 2, 2009 4.

## Is the signature sound?

The one case worked by hand (`compounder/merger-cases.json`: a purchase completed on 2019-11-19) **is found** by the same rule with no window: the buyer's own series stops that day and the bought company's carries on under the buyer's SEC number.

## What this does not say

- Which of the two series was the bought company's. That is the reading: each pair against EDGAR, and where the surviving series was the bought company's, an end date by SEC number with its public source.
- Anything about a bought company whose continued series is filed under an SEC number other than its buyer's own: it leaves no such pair, and no cheap signature for it is known.
- Anything about returns. None is computed here, and none is computed for the earlier years until the list is read.

