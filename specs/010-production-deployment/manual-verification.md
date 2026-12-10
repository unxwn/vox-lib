# Manual verification: Production Deployment

**Feature**: `specs/010-production-deployment/` | **Date**: 2026-12-07

What no suite decides, because it needs the real accounts, the real site or elapsed time. Everything
else in this feature is checked by `dotnet test`, `pnpm --filter frontend test:unit`, the image smoke
step in CI and the browser suite against the local production host. Each section below names the
task that fills it in and the success criterion it proves. They are in [quickstart.md](./quickstart.md)
and, for setup, in [docs/DEPLOYMENT.md](../../docs/DEPLOYMENT.md).

**What to do.** Fill each **Result** cell: what happened, in a sentence, and the date. Leave a cell
empty rather than guessing. Where a table asks for a time, write the measured value.

## 1. Owner setup (T035, T036, SC-014)

The owner follows `docs/DEPLOYMENT.md` steps 1 to 8 for the first time, timing each step and writing
down every point where the guide was unclear or wrong. The corrections go into the guide in the same
pull request.

| Step                          | Guide estimate | Took | Unclear or wrong |
| ----------------------------- | -------------- | ---- | ---------------- |
| 1 Fly.io                      | 20 minutes     |      |                  |
| 2 Neon                        | 25 minutes     |      | Neon wraps the string in double quotes; they reached `VOXLIB_DB_CONNECTION` and the first release failed parsing it. The guide now says to drop them |
| 3 Cloudflare R2               | 35 minutes     |      |                  |
| 4 Brevo                       | 20 minutes     |      |                  |
| 5 Recordings                  | 15 minutes     |      |                  |
| 6 Fly.io secrets              | 15 minutes     |      | An SMTP secret set with a stray character gave `535 Authentication failed`; setting the same values again fixed it. The guide now warns about pasted characters |
| 7 GitHub                      | 20 minutes     |      | `BACKUP_DATABASE_URL` first held the quoted `Host=...` form, which `psql` refused. The guide now spells out the `postgresql://` form, with Neon's `require&channel_binding=require` instead of `verify-full` |
| 8 The first release           | 25 minutes     |      | The package was public from the start (public repository), so the predicted pull failure never came; the real failure was the quoted connection string. `fly.toml` named the app in #99. Release output on success is only in `fly logs`. Guide corrected |
| 9 Check everything once       | 20 minutes     |      |                  |
| Whether Neon granted the role |                |      | Accepted; the backup runs as `voxlib_backup` |

The row about the role records whether `GRANT pg_read_all_data` was accepted; if not, the guide says
which role the backup used instead.

## 2. The first release and the live site (T037, SC-001, SC-010)

Walk "The live site" in the quickstart with the owner.

| Check                                                                       | Result |
| --------------------------------------------------------------------------- | ------ |
| `/health` shows the released sha                                            | 2026-12-10: `73f2cfb` (#99), then `879b3dd` released by itself after two Dependabot merges |
| HSTS, content policy and framing headers on `/`                             | 2026-12-10: HSTS, CSP, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy and Permissions-Policy present |
| `http://` answers `301` to `https://`                                       | 2026-12-10: `301` to `https://vox-lib.fly.dev/` |
| `/account` is `noindex`; `robots.txt` ends with the absolute `Sitemap:` line | 2026-12-10: both as stated |
| Cold start, five times over a week (seconds, then the warm request)         | 2026-12-10: 8.1 s, then 0.12 s (1 of 5) |
| Forged `Fly-Client-IP`: the log shows the real address                      | 2026-12-10: logged under the real address, not `203.0.113.9` |
| Registration with a real mailbox through Brevo, within 5 minutes            | 2026-12-10: arrived in the inbox, not spam, once the SMTP secrets were set again; confirmed |
| Playback, a seek into chapter 8, and the address refused after 16 minutes   | 2026-12-10: the owner played the book and saw the address refused after its 15 minutes |

## 3. The drills (T056, T057, SC-003, SC-006, SC-013)

| Drill                                                                                       | Result |
| ------------------------------------------------------------------------------------------- | ------ |
| Backup run by hand: green, one object in `vox-lib-backups/daily/`                           | 2026-12-10: green once `BACKUP_DATABASE_URL` was corrected |
| Restore drill: `count(*)` of `accounts` equals production's at the copy's time              |        |
| Point-in-time restore into a new Neon branch, then the branch deleted                       |        |
| Failed release (unknown credit on a throwaway branch): `deploy` fails naming the person; `/health` unchanged |        |
| Rollback to the previous sha: time from the run to `/health` showing it (limit 10 minutes)  |        |
| Accounts and positions before and after the rollback                                        |        |

## 4. Release times (T058, SC-002)

Merge to green `verify` for the first five automatic releases, limit 20 minutes.

| Release (sha) | Merged | `verify` green | Minutes |
| ------------- | ------ | -------------- | ------- |
| 1             |        |                |         |
| 2             |        |                |         |
| 3             |        |                |         |
| 4             |        |                |         |
| 5             |        |                |         |

## 5. Scheduled work (T060, FR-038)

State when this was checked: on `feature/production-deployment` there is no `BackgroundService`
(`grep -rn "BackgroundService" backend/src` finds nothing). 007's `FeedbackDeliveryWorker` arrives on
its own branch. Whichever of 007 and 010 merges second moves the worker's first
`DeliverDueAsync` and `ForgetExpiredAsync` pass ahead of its first `PeriodicTimer` wait, and adds a
test that a pass happens at start without advancing time.

| Check                                                                                  | Result |
| -------------------------------------------------------------------------------------- | ------ |
| `grep -rn "BackgroundService" backend/src` on `main`: what it found, and the date      | `FeedbackDeliveryWorker` (007), 2026-12-07 |
| The worker's first pass moved ahead of its first wait, with its test (or "not needed") | Done; `A_pass_happens_at_start_without_the_clock_advancing` covers it |

## 6. Idle and wake week (T061, SC-012)

| Check                                                                           | Result |
| ------------------------------------------------------------------------------- | ------ |
| `fly status` an hour after the last visit: machine `stopped`                    |        |
| A Wake run's log: the cold start seconds, and the revision                       |        |
| `fly logs` for the same run shows a request a minute for five minutes           |        |
| Once scheduled work exists: its first pass in `fly logs` within a minute of a start |        |
| Wake last ran (Actions, Wake): it has not been disabled for inactivity          |        |

## 7. The first month's costs (T062, SC-011)

Compare each bill with the cost table in `docs/DEPLOYMENT.md`, and correct the table where reality
differs.

| Item                           | Table says (idle / light) | Bill or usage page says |
| ------------------------------ | ------------------------- | ----------------------- |
| Fly.io machine and file system | about 0.91 / 1.70         |                         |
| Neon compute hours             | about 37 / 70 CU-hours    |                         |
| Cloudflare R2                  | 0 / 0                     |                         |
| Total                          | about 0.90 / 1.70         |                         |
