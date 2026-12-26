# Confirmed closes — CGCL of 22 Dec and INDIACEM of 22 Oct (26 Dec 2026)

Owner, 26 Dec 2026: "let's fix the CGCL and INDIACEM discrepancy". A dated change to the data and one line more in the official-closes rule; no rule of the books was changed.

## What was wrong

The daily job saves NSE's last traded price and sets the official close one session later, from the next row's previous close (reports/official-closes-2026-12-10.md). A bar more than 5% from that figure is never written — it is reported, "left as saved, check it from home". Two bars had been left that way:

| stock | day | bar on file | NSE's previous close, next session | apart |
|---|---|---|---|---|
| INDIACEM | 22 Oct 2026 | 353.45 | 331.75 | 6.5% |
| CGCL | 22 Dec 2026 | 210.00 | 199.04 | 5.5% |

## The look

NSE's security-wise archive (Historical data → Security-wise archives, price, volume and deliverable position, all series), read on 26 Dec 2026 in the owner's browser:

| stock | day | open | high | low | last traded | closing price | average price | shares |
|---|---|---|---|---|---|---|---|---|
| INDIACEM | 22 Oct 2026 | 322.35 | 358.80 | 316.25 | 353.45 | **331.75** | 341.85 | 55,810,842 |
| CGCL | 22 Dec 2026 | 235.10 | 235.10 | 190.68 | 210.00 | **199.04** | 211.56 | 31,543,188 |

Both bars on file are the last traded price to the paisa, and NSE's closing price is the figure its next row gave as the previous close. Neither is a corporate action: the days around each carry ordinary previous closes (INDIACEM 329.80 → 331.75 → 315.80; CGCL 238.33 → 199.04 → 225.76). On both days the last half-hour's average simply ended far from the last trade.

## The change

`config.json` → `closes.confirmed`: a list of closes a person has read on NSE's archive — `{date, sym, close, read, source}`. `engine.officialCloses` takes it as `opts.confirmed`: a bar more than 5% from NSE's figure is set after all when the list names that day and stock **and** the listed figure is the row's previous close to the paisa. Its fix carries `confirmed: true`, and the job's log says so in a line of its own. A listed figure that is not NSE's sets nothing and the bar is still reported. Without an entry the rule is the rule of 10 Dec: reported, never written.

The job writes the two bars itself on its first run after the merge (the snapshots of 23 Oct and 23 Dec are on file; `keepDays` is 400). No home run, and no file of `data/` is in this change.

To add one later: read the day on NSE's security-wise archive, and add a line to `closes.confirmed` with the closing price as NSE prints it. An entry that has been applied can stay; a second run changes nothing.

## What moves — replayed offline before the merge

On the files of 24 Dec, with and without the list:

- `officialCloses`: two fixes with the list (INDIACEM 2026-10-22 353.45 → 331.75, CGCL 2026-12-22 210 → 199.04), none without; nothing left "far".
- The twenty-one paper books: the same books to the last field. No flip, so no line in the digest.
- The live momentum list: the first thirty the same, in the same order; neither stock is ranked.
- The Results drift card (`backtest-pead.mjs --card`): `data/results/drift.json` byte for byte the same; neither stock has a trade on it.
- The ten-year swing run and the momentum run (`--members`) on a copy with the two closes set by hand: the same output as on the copy without, report and trade list.

So the two closes are right from here on and no figure on record changes.

## Checks

Two in `scripts/test.mjs`: a bar more than 5% off is set when the list names it with NSE's figure, a listed figure that is not NSE's sets nothing, a listed name whose bar is already right is untouched; a second run changes nothing and an entry without a date, a stock or a figure is passed over. `npm test`: 450 (448 before).

## To read on the first evening after the merge

The log of the run that does the work should carry two lines — `official closes: INDIACEM 2026-10-22 353.45 → 331.75 — more than 5% apart, set because the figure was read on NSE's archive` and CGCL's — no `left as saved` line for either, and `the 21 book(s) hold the same names and have closed the same trades on either close`. `data/history/2026.json` then has 331.75 and 199.04.
