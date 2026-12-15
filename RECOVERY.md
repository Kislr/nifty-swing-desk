# If the online repository is lost or damaged — putting it back from the copy on your computer

Written 15 Dec 2026, on the owner's question. Short answer: **yes — the folder on your computer is a complete copy of everything in the repository, with its whole history, as of your last pull.** Putting it back online is one push and about ten minutes of settings. This page says what that copy holds, what it does not, how to keep it fresh, and the steps.

## What the local copy holds

Everything that is committed: the code, every snapshot and history file under `data/`, the compounder's store under `compounder/data/`, every report, the workflows, this README and its checklist — and the full history of every commit. The project has no dependencies to install: a restored copy needs only Node 20 or later (`npm test` should say 404 checks or more).

## What it does not hold — five things, all small

1. **Whatever was committed after your last pull.** The daily job commits every evening, so a copy pulled a week ago is a week behind. See "Catching up", below.
2. **GitHub's own settings**, which live on GitHub and not in the files:
   - two secrets — `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` (Settings → Secrets and variables → Actions);
   - one variable — `EDGAR_USER_AGENT` (same page, Variables tab; the name and e-mail SEC asks for);
   - workflow permissions set to "Read and write" (Settings → Actions → General);
   - Pages set to deploy from `main`, folder `/` (Settings → Pages).
3. **Pull-request conversations and the Actions run logs.** They are not recoverable from a local copy. Nothing depends on them: the README's "Where things stand" records what each one found.
4. **The journal and your settings on the site.** They are in your browser, not in the repository — an online loss does not touch them, and a lost browser profile does. The journal card's **Backup** button downloads them as one file.
5. **Files the repository deliberately ignores**: the Sharadar downloads and anything under `compounder/data/us/sharadar/`. They are only ever on your computer.

## Keeping the copy fresh — two habits

- **Pull once a week**, and after every working session: in GitHub Desktop, *Fetch origin* and then *Pull origin* (fetching alone does not update the files). From a terminal: `git pull`.
- **Once a month, a second copy somewhere else** (another drive, a cloud folder). One command in the project folder writes the whole repository, history included, into a single file:

  ```
  git bundle create nifty-swing-desk-backup.bundle --all
  ```

  Put the journal's Backup file beside it. To open a bundle later: `git clone nifty-swing-desk-backup.bundle nifty-swing-desk`.

Also worth keeping in a password manager: the Telegram bot token and your chat id. (If the token is lost, @BotFather → `/token` issues a new one; the chat id is what @userinfobot tells you.)

## The steps, by what went wrong

### A. One bad commit — the site or the job broke, the repository is otherwise fine

Nothing needs restoring. In GitHub Desktop: *History* → right-click the commit → *Revert changes in commit* → *Push origin*. That adds a new commit undoing it; nothing is erased.

### B. `main` online is damaged — files missing or overwritten — but the repository still exists

1. **Do not pull.** A pull would bring the damage into your good copy.
2. Check that your copy is good: `npm test`, and open `index.html` through `npm run serve`.
3. Push your copy over the online one:

   ```
   git push --force origin main
   ```

   This replaces what is online with what you have. Anything committed online after your last pull is gone with it — see "Catching up".

### C. The repository is deleted, or you have to start again under another account

1. **First try GitHub's own undo:** Settings (your account) → Repositories → *Deleted repositories* → Restore. It works for 90 days and brings the repository back as it was. If it does, check that the two secrets, the variable and Pages are still there (step 4), run the daily job once (step 5), and stop here.
2. Otherwise create a **new, empty** repository named `nifty-swing-desk` — public, and without a README, licence or .gitignore (it must be empty).
3. In the project folder on your computer:

   ```
   git remote set-url origin https://github.com/YOUR-USER/nifty-swing-desk.git
   git push -u origin main
   ```

   (The first line is only needed if the account name changed.)
4. Put GitHub's settings back — README, "Setup", steps 2, 3 and 4: workflow permissions, Pages, the two Telegram secrets. Then add the `EDGAR_USER_AGENT` variable (Settings → Secrets and variables → Actions → Variables), for example `nifty-swing-desk you@example.com`.
5. **Actions → Daily NSE snapshot → Run workflow**, once, and watch it: a digest in Telegram and a new `data: snapshot` commit mean the job, the secrets and the permissions are all back.
6. Open the site. Under a new account its address changes to `https://YOUR-USER.github.io/nifty-swing-desk/`; in the browser where your journal lives, use **Backup** on the old address if it still opens, and **Restore** on the new one — the journal belongs to the address.
7. If you had set up the outside clock for the digest (README, "When the digest is late"), point it at the new address and give it a new token.

## Catching up — the days between your last pull and the loss

The price history can be rebuilt from NSE for any day; the evening snapshots cannot (NSE serves only the current table), and nothing that matters depends on them — the site, the books and every backtest read the history bars.

From home, in the project folder, with the dates of the gap:

```
node scripts/backfill.mjs --from 2026-12-08 --to 2026-12-15 --members
node scripts/corporate-actions.mjs
git add data && git commit -m "data: history refilled after the restore" && git push
```

Then let the evening job run. It tops up the results list by itself (it asks NSE for everything filed since its last saved window), replays the paper books on the refilled bars, and sets the official closes going forward. Two things a session should then look at rather than leave to chance: the index funds' closes for the missed days (`data/benchmarks/live.json`), and `node scripts/history-holes.mjs` for any member-day still without a bar. BACKFILL.md has each of these runs in full.

## What a restore cannot bring back

Only the three items above that live outside any copy: pull-request conversations, run logs, and — if the browser profile is lost too and no Backup file was kept — the journal. Everything else is in the folder.
