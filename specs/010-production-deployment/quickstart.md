# Quickstart: Verifying Production Deployment

**Feature**: `specs/010-production-deployment/` | **Date**: 2026-12-06

What to run and what to expect, per user story and success criterion. Shapes live in
[contracts/](./contracts/), rules in [data-model.md](./data-model.md). The one-time setup of the
accounts is the [owner guide](./owner-guide.md); this file assumes it is done where a step needs the
real site.

`<site>` below is the public origin, for example `https://vox-lib.fly.dev`.

## Prerequisites

No container rebuild, no migration and no reseed. The development database is brought up to date by
the synchronisation on the next API start (FR-035), keeping development accounts.

```bash
pnpm dev                                   # API on :5080, web on :5173
until curl -sf localhost:5080/health; do sleep 1; done
curl -s localhost:5173/ > /dev/null        # warm the web server once, after the API answers
```

## The synchronisation, locally (US2, SC-004, SC-005)

```bash
dotnet test backend/VoxLib.slnx --filter "FullyQualifiedName~CatalogueSync"
```

`CatalogueSyncTests` runs every row of data-model.md section 1 against a real database holding an
account and listening positions, with sources that add, edit, shorten, withdraw and restore books,
and asserts the counts of accounts, sessions and positions before and after. A second run reports
zero changes. `CatalogueValidationTests` feeds each invalid source and asserts the named error and an
untouched database.

On the development database, restart the API and read its log:

```text
Catalogue synchronised: books 0 added, 0 updated, 0 withdrawn, 4 unchanged; people 0 added, 0 updated, 4 unchanged.
```

## The production host, locally (US1, SC-008, SC-009, SC-010)

The host code runs in the dev container without Docker: publish, build the frontend with the
production layout, and start the published API in Production mode against the development services.

```bash
pkill -f 'Vox[L]ib'; ss -ltn | grep -E ':5080|:5090' || echo free
pnpm api &                                  # the development API, for the prerender
until curl -sf localhost:5080/health; do sleep 1; done
VOXLIB_SITE_ORIGIN=http://localhost:5090 pnpm --filter frontend build
dotnet publish backend/src/VoxLib.Api -c Release -o /tmp/voxlib-prod
pkill -f 'Vox[L]ib'
set -a; . .devcontainer/local-production.env; set +a
(cd /tmp/voxlib-prod && ASPNETCORE_URLS=http://localhost:5090 Site__Root=$OLDPWD/frontend/build/client \
  dotnet VoxLib.Api.dll) &
until curl -sf localhost:5090/health; do sleep 1; done
```

`.devcontainer/local-production.env` (committed; development credentials only) points Production at the development database, SeaweedFS and Mailpit, raises
`RateLimit__RequestsPerClientWindow` as development does, and sets `ReverseProxy__Mode=None`. The
local database is already migrated by the development API, so the production start check passes.

Checks:

```bash
curl -sI localhost:5090/page/3 | grep -iE '^(HTTP|location)'        # 301, /books/page/3
curl -sI localhost:5090/covers/missing.svg | head -1                 # 404
curl -sI localhost:5090/account | grep -i x-robots-tag               # noindex
curl -sI localhost:5090/books | grep -i x-robots-tag                 # noindex while the site is closed (2026-12-11)
curl -sI localhost:5090/books | grep -i content-security-policy      # present, with the covers and audio origins
curl -sI localhost:5090/books.data | grep -i content-type             # text/x-script
curl -sI -H 'Accept-Encoding: br' localhost:5090/books | grep -i content-encoding   # br
curl -s localhost:5090/robots.txt | tail -1                          # Sitemap: http://localhost:5090/sitemap.xml
curl -s localhost:5090/health | jq .revision                         # "development"
```

The browser suite against it (SC-009):

```bash
VOXLIB_WEB_ORIGIN=http://localhost:5090 pnpm --filter frontend test:a11y
```

Every spec passes but the five below. `production-host.spec.ts` walks the landing page, the
catalogue, a book, sign-in, registration and the player with a console listener and fails on any
`securitypolicyviolation`.

Run the published API from its own directory, as the block above does:
`appsettings.json` is read from the working directory, and from the repository root the committed
settings (the Cloudflare ranges, HSTS) are silently absent. The container's `WORKDIR /app` does this
for the image. The suite also needs `.dev-recordings` at the repository root, which is gitignored; a
second checkout has none, so link it from the first.

Five specs cannot run against the production host, because they insert rows the build never saw and
then expect the site to show them, and a production host shows what the release built. They stay
development only (T034, measured 2026-12-07; 697 other specs pass against `localhost:5090`):

- `catalogue.spec.ts`, the four specs of "paging the catalogue": the paging fixture adds books to
  the database and expects page one of `/books`, which the build prerendered with four books, to
  say "Сторінка 1 з 2".
- `player-sleep-timer.spec.ts`, "keeps a timer through starting another book": it follows a link
  to a fixture book from the prerendered catalogue, which does not list it.

The prerender specs (`tests/prerender`) compare the build with the live API, so they fail when
another run's fixtures are in the database at that moment; they pass when run on their own.

Site rules on both hosts (SC-008): `pnpm --filter frontend test:unit` runs `site-rules.test.ts`
over `frontend/tests/site-rules-cases.json`; `dotnet test --filter SiteRulesParityTests` runs the
same file against the production host. Both green means both hosts agree.

Client address (SC-010): `dotnet test --filter ClientAddressTests` covers each mode of
contracts/hosting.md section 6, including a forged `Fly-Client-IP` from outside a Cloudflare range
and a forged `X-Forwarded-For`, which changes nothing in any mode.

## The image (CI)

The `frontend` job builds the image and smokes it (contracts/workflows.md). Locally, without Docker,
the previous section is the equivalent. A pull request that touches the `Dockerfile` must show that
step green.

## The live site (US1, SC-001)

After the first release:

```bash
curl -s <site>/health | jq                       # status ok, revision = the released sha
curl -sI <site>/ | grep -iE 'strict-transport|content-security|x-frame'
curl -sI http://<host>/ | head -3                # 301 to https
curl -sI <site>/account | grep -i x-robots-tag   # noindex
curl -s <site>/robots.txt | tail -1              # Sitemap: <site>/sitemap.xml
```

Cold start: wait until `fly status` shows the machine `stopped`, then
`curl -s -o /dev/null -w '%{time_total}\n' <site>/books` from a machine in or near Ukraine. Under 10
seconds; a second request under 1 second. Repeat five times over a week for SC-001.

Forged header (SC-010, the platform half): `curl -s -H 'Fly-Client-IP: 203.0.113.9' <site>/health`,
then `fly logs` shows the request under your real address, not `203.0.113.9`.

Recordings (US1 scenario 5): sign in, play «Стратегія і тактика лідерства», seek into chapter 8;
copy the audio address from the browser's network panel and fetch it after 16 minutes: `403`.

Mail (US1 scenario 4): register with a real mailbox; the message arrives within 5 minutes from the
Brevo sender, and its link opens `<site>/confirm?...`.

## Releasing (US3, SC-002, SC-003, SC-006)

- **Happy path**: merge a harmless pull request. The Deploy run starts when CI finishes on `main`;
  `verify` shows the new revision on `/health`. Time from merge to green `verify`: under 20 minutes.
- **A failed release step**: on a throwaway branch, add a credit to an unknown person in
  `books.json`, then run Deploy by hand from that branch (`workflow_dispatch`). The `deploy` job
  fails with the release step's message naming the person; `/health` still shows the previous
  revision; `fly releases` shows the failed release. Delete the branch.
- **Rollback**: Actions, Deploy, "Run workflow" with `revision` set to the previous sha (from
  `fly releases` or the GitHub history). `/health` shows it within 10 minutes. Accounts and positions
  are unchanged (`SELECT count(*)` before and after in the Neon console).

## Idling and waking (US4, SC-012)

- `fly status` an hour after the last visit: machine `stopped`.
- The Wake run at minute 17 prints the cold start time; `fly logs` shows the requests for five
  minutes.
- Scheduled work: with 007 merged, `fly logs` shows the delivery worker's first pass within a minute
  of each start. Without 007 there is no scheduled work and the check is that no `BackgroundService`
  exists on `main` (`grep -rn "BackgroundService" backend/src`).

## Backups (US3, SC-013)

Run Backup by hand once after setup. Then the restore drill, in the dev container:

```bash
# download the newest object from vox-lib-backups/daily/ in the Cloudflare dashboard, then:
createdb -h localhost -U voxlib voxlib_restore
pg_restore -h localhost -U voxlib -d voxlib_restore --no-owner voxlib-<timestamp>.dump
psql -h localhost -U voxlib -d voxlib_restore -c 'select count(*) from accounts'
dropdb -h localhost -U voxlib voxlib_restore
```

The count equals production's at the copy's time. Point-in-time restore is exercised once from the
Neon console into a new branch, which is then deleted.

## Success criteria

| SC     | How it is proved                                                                                        |
| ------ | ------------------------------------------------------------------------------------------------------- |
| SC-001 | Cold and warm timings above, five times over a week                                                     |
| SC-002 | Merge-to-verify time of the first five releases                                                         |
| SC-003 | The failed-release drill; `ReleaseCommandTests` (each exit code, nothing written on validation failure) |
| SC-004 | `CatalogueSyncTests`; counts before and after the first real catalogue change                           |
| SC-005 | `CatalogueSyncTests` second run; the release log line on a release with no catalogue change             |
| SC-006 | The rollback drill, timed                                                                               |
| SC-007 | The domain move list in contracts/configuration.md names no repository file; checked at the move        |
| SC-008 | `site-rules.test.ts` and `SiteRulesParityTests` over one case file                                      |
| SC-009 | The browser suite and `production-host.spec.ts` against the local production host                       |
| SC-010 | `ClientAddressTests`; the forged header on the live site                                                |
| SC-011 | The cost table below against the first two monthly bills                                                |
| SC-012 | Wake runs and log lines over a week, once a scheduled task exists                                       |
| SC-013 | The restore drill                                                                                       |
| SC-014 | The owner's first setup, timed, and any step they had to work out themselves fed back into the guide    |

## What it costs

Prices from the providers' pages on 2026-12-06, in US dollars. "Idle" is no visitors: only the
hourly wake. "Light" is about 20 visits a day and 30 hours of listening in the month.

| Item                                     | Free allowance                                                   | Idle month                                              | Light month       | Runs out when                                                                                                |
| ---------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------ |
| Fly.io machine, 512 MB, Frankfurt        | 5 a month on a free personal organisation, if the account has it | about 146 h, 0.86                                       | about 280 h, 1.65 | never stopped: about 4.30 a month                                                                            |
| Fly.io stopped root file system          | none                                                             | about 0.05                                              | about 0.05        |                                                                                                              |
| Fly.io egress (pages, scripts, data)     | none; 0.02 per GB in Europe                                      | 0.00                                                    | about 0.01        | heavy traffic only; audio never passes through it                                                            |
| Fly.io IPv4, certificate                 | shared IPv4 free; 10 certificates free                           | 0                                                       | 0                 | a dedicated IPv4 (not needed) is 2 a month                                                                   |
| Neon PostgreSQL                          | 100 CU-hours, 1 GB, 5 GB egress a month                          | 0 (about 37 CU-h)                                       | 0 (about 70 CU-h) | about 400 awake hours at 0.25 CU; an always-running site with per-minute work needs Launch, about 19 a month |
| Cloudflare R2 (audio, covers, backups)   | 10 GB-month, 1 M writes, 10 M reads, no egress fee               | 0                                                       | 0                 | about 25 to 30 books of recordings; then 0.015 per GB-month                                                  |
| Brevo email                              | 300 messages a day                                               | 0                                                       | 0                 | a burst of more than 300 sign-ups in a day                                                                   |
| GitHub Actions and the image registry    | free for a public repository                                     | 0                                                       | 0                 | if the repository goes private                                                                               |
| **Total, before a domain**               |                                                                  | **about 0.90**                                          | **about 1.70**    | SC-011: at most 2 and 5                                                                                      |
| Later: a domain                          |                                                                  | about 10 to 15 a year                                   |                   |                                                                                                              |
| Later: always running (after the domain) |                                                                  | about 4.30 a month on Fly, plus the database note above |                   |                                                                                                              |

Fly charges per second while a machine runs; the hours are estimates from 24 wakes a day at about 12
minutes each, plus visits and listening, which keep the machine up while position saves arrive every
15 seconds.
