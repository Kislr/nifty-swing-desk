# Results drift — where each stock stands today (written 15 Dec 2026, before it was built or checked)

Owner's request, 15 Dec 2026 (twenty-second session): the Results drift card should say, for every stock on it, whether it still makes sense to buy for a short-term gain — given when the results came out and where the stock sits today — or whether "the train has left the station". Four labels, in his words: **buy ASAP** if the results have just come out; **still buyable** if the rally continues and agrees with the desk's momentum data, so that a larger drift is at play; a yellow **maybe** if the move is visibly slowing in the daily data; a red **don't buy** if it is gone. "★ promise" does not say any of this — it describes how the rule's own trade has done — so the label is a second mark beside it, and the star stays as it is.

This file fixes what the four labels mean before the code exists and before they are tried on the ten-year list. Section 2 is the check, added afterwards with nothing above it changed.

## What the label is, and what it is not

- It is **the owner's marker**, like the "buy if you can" tag of 1 Dec, which it replaces. It is worked out at each close from the desk's own data and nothing else.
- It is **not the frozen rule and not a tested rule**. The ten-year test bought at the open after the results day and held 20 sessions; it never bought on a later day. `RULE`, the freeze date, the star and the readings of 17 Dec and 12 Apr are untouched, and the labels are not counted in any of them. The verdict on the rule stays *watched, not traded*.
- It is not advice. It sorts the list by four fixed sentences; whether to act is the owner's.

## The measures — all from data the daily job already has

For a trade on the list (stock, results day `R`, the rule's entry at the next open, its stop, the 20-session hold):

- **Sessions since the entry** `k` — the entry day is 0, so the rule sells at the close of session 20. **Left** = 20 − k, the sessions of the measured window still to come.
- **Over the entry** — the last close against the rule's entry price, in per cent.
- **Sessions since the highest close** since the entry (0 = today's close is the high).
- **The last five sessions** — the last close against the close five sessions before it.
- **Slowing** = no new closing high for **three sessions or more**, *or* the last five sessions are flat or down. **Rallying** = not slowing.
- **Momentum rank** — the momentum engine's rank of the stock today, on the membership list (`M.rankAt`, the list the Momentum card shows). The rank is the 126-session return that *ends 21 sessions ago*: for most of a 20-session hold it measures the trend the stock was in **before** the results. A stock inside rank 30 — the engine's own line for keeping a holding — was already one of the strongest in the index when the results came; that is what "a larger drift at play" is taken to mean here. A stock the engine does not rank (thin turnover, or more than 20% off its high) has no rank.
- **Days since the results** — calendar days from `R` to today, shown beside the results day and in the label's hover text, with the sessions.

## The four labels — the first line that applies, top to bottom

Three facts about the stock at the last close — **above** the rule's entry or not, **rallying** or **slowing**, **on the momentum list** (rank 30 or better) or not — and the clock.

1. **Don't buy — under the stop.** The last close is at or under the rule's stop.
2. **Buy ASAP.** The first five sessions (k = 0 … 4), no low since the entry at the stop, and a last close no more than 3% over the rule's entry — the rule's own limit for a gap. *This is the 1 Dec "buy if you can" tag, unchanged.*
3. **Don't buy — given back.** The last close is at or under the rule's entry **and** the stock is slowing: the results-day move is being handed back.
4. **Still buyable.** Above the entry, rallying, **and** on the momentum list — however long ago the results were. Past the 20 sessions the label says so: what carries the stock then is the larger drift, not the results.
5. **Maybe — slowing.** Above the entry and on the momentum list, but slowing.
6. **Don't buy — window over.** None of the above, and the 20 sessions have ended: without the momentum list behind it, what the test measured is spent.
7. **Don't buy — late and slowing.** None of the above, fewer than five sessions left, and slowing.
8. **Maybe** — everything else, with its reason: *slowing* (above the entry, time left, no new high for three sessions or the last five down); *under the entry* (rallying, but from below it); *late* (rallying with fewer than five sessions left); *no momentum behind it* (rallying above the entry with time left, but not on the momentum list — also where a stock that ran more than 3% in its first sessions lands).

So a stock the momentum list carries is judged on its rally alone, at any age; every other stock is also on the results clock. A stop touched weeks ago does not by itself make a stock red: the label is about where the stock stands today, and the stop was the rule's device for its own trade — but a close under it does.

A label needs a close on every session since the entry; with one missing the stock gets no label and the card says so. The numbers — five sessions, 3%, three sessions without a high, five sessions left, rank 30 — are conventions taken from rules the desk already has (the 1 Dec tag, the engine's `holdRank`), not fitted to anything.

*How this section came to read as it does, for the record.* The first draft, an hour earlier the same morning, had two lines ahead of everything else — "stopped out" and "window over" — which made every stock past its 20 sessions red. Tried on the 60 trades of the Sep-quarter season at the close of 14 Dec, all 60 were red, among them the momentum list's #2 at a new closing high: not what the owner's sentence says ("still buyable if the rally continues and it also coincides with our momentum data"). The section was rewritten to the eight lines above before the check in section 2 was written or run; no outcome had been looked at.

## Where it is computed and shown

`drift.js` holds the rule (`standing`), so the page and the tests read one definition. `scripts/backtest-pead.mjs` applies it to every trade on the card at the last close — in the daily job's `--card` run and in a full run — and writes the result into `data/results/drift.json` as each trade's `now`. The card shows a **Today** column, a line at the top naming the stocks under each label, and a day count beside each results day. Nothing reaches the engine, the queue or the digest.

## What would count against the labels (written before the check)

The check takes every trade on the ten-year list and every close from its entry day to 40 sessions after it, works out the label at that close as the card would have, and asks what a purchase at the **next open** made over the **next ten sessions** (sold at the tenth close), after the same 30 bps, and against the NIFTY 50 from the label's close to that close. One horizon for every label, inside the window and past it, and not the rule's own exit, so the labels are compared like for like. A trade contributes up to 41 label-days and they overlap, so the table gives means and counts, no t-statistics.

Expectation, written first: *buy ASAP* should be close to what the rule's first ten sessions made; *still buyable* should be above the average of all label-days and above *maybe*; the *don't buy* rows should be the lowest. If *still buyable* is not ahead of *maybe*, or *don't buy* is not the lowest, the labels are an ordering by story, not by outcome — the card will say so in plain words, and the labels stay as a description of where the stock stands, nothing more.

## 2. The check on the ten-year list (run 15 Dec 2026, after everything above was written; nothing above was changed afterwards)

`node scripts/drift-standing-check.mjs` — the list of `scripts/backtest-pead.mjs` on the history at NSE's official closes, that day's NIFTY 500 members, corporate actions applied; the momentum rank is the engine's rank of that evening on the membership list.

**The expectation was wrong, and by the rule written above the labels are an ordering by story, not by outcome.** *Still buyable* is the lowest of the four, not the highest: +0.16% over the next ten sessions and −0.17% against the NIFTY 50, against +0.41% and +0.01% for every label-day. *Maybe* is the highest (+0.46%, +0.08%). *Don't buy* is the average (+0.40%, +0.01%), not the lowest. *Buy ASAP* is the average too (+0.44%, −0.07%). No label is more than a quarter of a point from the mean on a ten-session return whose spread from one trade to the next is several points, and the label-days overlap.

History 2016-11-07 → 2026-12-14, 1920 trades on the list, 77491 label-days (entry day to 40 sessions after it; bought at the next open, sold at the close 10 sessions after the label, 30 bps).

| label | label-days | trades | mean 10-session return | mean excess vs NIFTY 50 | up | ahead of the index |
|---|---|---|---|---|---|---|
| **all label-days** | 77491 | 1920 | +0.41% | +0.01% | 50% | 46% |
| buy ASAP | 6557 | 1749 | +0.44% | -0.07% | 50% | 46% |
| still buyable | 1919 | 295 | +0.16% | -0.17% | 46% | 44% |
| maybe | 18095 | 1625 | +0.46% | +0.08% | 50% | 46% |
| don’t buy | 50920 | 1881 | +0.40% | +0.01% | 50% | 47% |

By reason:

| label | label-days | trades | mean 10-session return | mean excess vs NIFTY 50 | up | ahead of the index |
|---|---|---|---|---|---|---|
| buy ASAP — results just out | 6557 | 1749 | +0.44% | -0.07% | 50% | 46% |
| still buyable — on momentum, past the 20 sessions | 1170 | 225 | +0.32% | +0.15% | 47% | 46% |
| still buyable — rally with momentum | 749 | 166 | -0.10% | -0.68% | 46% | 42% |
| maybe — late | 1628 | 632 | -0.15% | -0.77% | 45% | 40% |
| maybe — no momentum behind it | 7408 | 1321 | +0.24% | -0.22% | 49% | 44% |
| maybe — slowing | 8079 | 1227 | +0.77% | +0.51% | 52% | 49% |
| maybe — under the entry | 980 | 404 | +0.55% | +0.16% | 49% | 48% |
| don’t buy — given back | 17631 | 1451 | +0.54% | +0.25% | 51% | 48% |
| don’t buy — late and slowing | 2221 | 847 | +0.01% | -0.14% | 49% | 47% |
| don’t buy — under the stop | 12459 | 863 | +0.29% | +0.01% | 52% | 48% |
| don’t buy — window over | 18609 | 1338 | +0.38% | -0.20% | 50% | 45% |

Inside the rule's 20 sessions (k < 20) and past them:

| label | label-days | trades | mean 10-session return | mean excess vs NIFTY 50 | up | ahead of the index |
|---|---|---|---|---|---|---|
| buy ASAP, inside | 6557 | 1749 | +0.44% | -0.07% | 50% | 46% |
| buy ASAP, past | 0 | 0 | — | — | — | — |
| still buyable, inside | 749 | 166 | -0.10% | -0.68% | 46% | 42% |
| still buyable, past | 1170 | 225 | +0.32% | +0.15% | 47% | 46% |
| maybe, inside | 15535 | 1611 | +0.42% | 0.00% | 50% | 46% |
| maybe, past | 2560 | 320 | +0.68% | +0.55% | 52% | 49% |
| don’t buy, inside | 15455 | 1769 | +0.27% | +0.26% | 50% | 48% |
| don’t buy, past | 35465 | 1836 | +0.45% | -0.10% | 51% | 46% |
| all, inside | 38296 | 1920 | +0.35% | +0.08% | 50% | 47% |
| all, past | 39195 | 1889 | +0.46% | -0.05% | 51% | 46% |

By year — still buyable against all label-days (mean excess vs NIFTY 50):

| year | still buyable: label-days | mean excess | all label-days | mean excess | maybe | don’t buy |
|---|---|---|---|---|---|---|
| 2016 | 0 | — | 10 | -3.69% | — | -2.30% |
| 2017 | 115 | +1.62% | 8256 | +0.50% | -0.09% | +0.73% |
| 2018 | 219 | -3.31% | 9198 | -1.50% | -1.39% | -1.52% |
| 2019 | 289 | -0.30% | 8615 | -0.24% | +0.05% | -0.42% |
| 2020 | 189 | +0.83% | 8051 | +0.06% | +0.68% | -0.33% |
| 2021 | 145 | -1.98% | 7027 | +0.33% | +0.32% | +0.40% |
| 2022 | 188 | +0.17% | 7216 | +0.68% | +0.84% | +0.84% |
| 2023 | 215 | +1.22% | 7156 | +0.47% | +0.74% | +0.18% |
| 2024 | 176 | -0.87% | 7153 | +0.04% | -0.29% | +0.22% |
| 2025 | 167 | +1.64% | 8020 | -0.08% | -0.29% | -0.06% |
| 2026 | 216 | +0.07% | 6789 | +0.33% | +0.23% | +0.58% |

What the tables say beyond the headline:

- **Inside the 20 sessions, "rally with momentum" was the worst row on the page** (−0.10%, −0.68% against the index, 749 label-days on 166 trades) and "slowing" among the best (+0.77%, +0.51%). Over ten sessions a stock that has just made a new high after its results gave some of it back more often than it went on, and one that had paused went on more often than it faded: the short horizon rewards the pause, not the rally. That is the short-term reversal the desk tested and closed on 13 Nov, seen from the other side.
- **Past the 20 sessions the momentum list's names were about average** (+0.32%, +0.15%): nothing there that the Momentum card does not already say.
- **"Given back" and "under the stop" were not followed by further falls** (+0.54% and +0.29%): a stock that has handed back its results move is not, on this record, a worse ten-session purchase than any other on the list.
- **By year** *still buyable* is ahead of the year's label-days in four years of ten (2017, 2020, 2023, 2025) and behind in six, by as much as two points either way: no pattern beyond the year's weather.
- Small numbers where it matters: *still buyable* has 1,919 label-days on 295 trades, about seven days a trade and heavily overlapping. The table cannot tell −0.17% from zero. It can say there is no sign of the +, which is what was asked of it.

**What follows, as written before the check:** the labels stay on the card as a description of where each stock stands — how long since the results, above or below the rule's entry, still making highs or not, on the momentum list or not — and the card says in plain words that on ten years they did not sort what came next. They are not a reason to buy or to hold off, the rule stays watched and not traded, and nothing is tuned: changing the numbers now until *still buyable* comes out on top would be fitting five thresholds to one table. If the owner wants a label that has earned its colour, the next step is a hypothesis written first — for instance "a results stock that has paused for three sessions above its entry" as a setup of its own, with the +0.1R-over-300-trades bar every other swing entry has had to meet.
