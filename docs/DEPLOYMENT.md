# Deploying vox-lib

Written for the owner (requirement FR-044 of `specs/010-production-deployment/`, which holds the
reasoning behind every choice here).

This is the one-time setup, then the recurring tasks, written to be followed in order by someone
doing it for the first time. Each step says how long it usually takes and how to check it worked.
Dashboards change their wording from time to time; when a button is named differently, look for the
same idea nearby.

**Total**: about 3 hours, plus the time to upload the recordings.

## Before you start (10 minutes)

You need:

- Admin rights on the GitHub repository.
- A payment card. Fly.io and Cloudflare R2 ask for one even when usage stays within free
  allowances. Neon and Brevo do not.
- A password manager. Create one entry called **vox-lib production** now and paste every value
  this guide asks you to keep into it, labelled exactly as the guide names it. You will need most of
  them twice.
- The dev container open, with a terminal.

Choose the **app name**. It becomes the address `https://<app name>.fly.dev` and must be free on
Fly.io. Short and lowercase, for example `vox-lib`. Keep it as `FLY_APP`; step 8 puts it into `fly.toml`. Everywhere below,
`<app>` means this name and `<site>` means `https://<app>.fly.dev`.

## 1. Fly.io: the machine (20 minutes)

1. Sign up at fly.io and add your card under **Billing**. While there, look for a billing or usage
   notification setting and set it to email you; Fly.io has no hard spending cap, so this is your
   early warning.
2. The dev container installs the command-line tool on every rebuild (`.devcontainer/post-create.sh`).
   Check with `fly version`; only if that fails, install it by hand:

   ```bash
   curl -L https://fly.io/install.sh | sh && export PATH="$HOME/.fly/bin:$PATH"
   ```

3. Sign in (a browser window opens): `fly auth login`.
4. Create the app without deploying anything: `fly apps create <app>`.

**Check**: `fly apps list` shows `<app>`. Opening `<site>` shows an error page from Fly.io, because
nothing is deployed yet; that is expected.

## 2. Neon: the database (25 minutes)

1. Sign up at neon.tech (no card needed). Create a project named `vox-lib`:
   - **Region**: AWS Europe Central 1 (Frankfurt), next to the machine.
   - **PostgreSQL version**: the newest offered.
   - **Database name**: `voxlib`.
2. In the project's compute settings, set the size to a fixed 0.25 CU (minimum and maximum both
   0.25) and leave scale to zero on. This keeps the free 100 compute hours lasting about 400 awake
   hours a month.
3. Open **Connect**, choose the `voxlib` database, and **turn connection pooling off** (the site
   needs the direct address, research R10). Copy the connection string. It looks like
   `postgresql://<user>:<password>@ep-<name>.eu-central-1.aws.neon.tech/voxlib?sslmode=require`.
   If Neon shows two strings, the one whose host contains `-pooler` is the pooled one: take the
   other. The host may hold one more part, such as `ep-<name>.c-9.eu-central-1...`; copy it whole.
   Neon may show the string inside double quotes, and may end it with `&channel_binding=require`:
   the quotes are not part of it. Leave them out of every value below; a stray quote in a secret is
   refused only later, as a format error from the first release or from `psql`.
4. Rewrite it into the form the site reads, and keep it as `VOXLIB_DB_CONNECTION`:

   ```text
   Host=ep-<name>.eu-central-1.aws.neon.tech;Database=voxlib;Username=<user>;Password=<password>;SSL Mode=VerifyFull
   ```

5. Open the **SQL Editor** and create the read-only role the daily copy uses. Pick a long random
   password and keep it as `BACKUP_PASSWORD`:

   ```sql
   CREATE ROLE voxlib_backup LOGIN PASSWORD '<BACKUP_PASSWORD>';
   GRANT pg_read_all_data TO voxlib_backup;
   ```

   Keep `postgresql://voxlib_backup:<BACKUP_PASSWORD>@ep-<name>.eu-central-1.aws.neon.tech/voxlib?sslmode=require&channel_binding=require`
   as `BACKUP_DATABASE_URL`: the host as in step 3, the role and password from this step, and the
   `postgresql://` form, because the backup runs `psql`, which does not read the `Host=...` one. Do not
   write `sslmode=verify-full` here: `psql` then looks for a certificate file the backup does not have.

6. Still in the SQL Editor, check the Ukrainian collation the catalogue needs exists:

   ```sql
   SELECT collname FROM pg_collation WHERE collname = 'uk-UA-x-icu';
   ```

**Check**: the last query returns one row. From the dev container,
`psql "<the original postgresql:// string>" -c 'select 1'` answers `1`. `psql` reads only the
`postgresql://` form; the `Host=...` one is for the site. The dev container image carries the
PostgreSQL 18 client, matching Neon's server, which the restore drill needs.

If the `GRANT` in step 5 is refused, note the error and use the project's own role for
`BACKUP_DATABASE_URL` instead; the backup still works, with more privilege than it needs. Tell the
developer, so the guide can be corrected.

## 3. Cloudflare R2: audio, covers and backups (35 minutes)

1. Sign up at cloudflare.com. In the dashboard open **R2 Object Storage** and enable it (this is
   where the card is asked for). Copy your **Account ID** from the R2 overview and keep it as
   `R2_ACCOUNT_ID`. The storage address is `https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com`; keep
   it as `R2_ENDPOINT`.
2. Create three buckets, each with location hint **Eastern Europe (EEUR)**:
   - `vox-lib-covers`
   - `vox-lib-audio`
   - `vox-lib-backups`
3. Open `vox-lib-covers`, **Settings**, **Public Development URL**, and enable it. Copy the address
   (`https://pub-<id>.r2.dev`) and keep it as `COVERS_PUBLIC_URL`. Do **not** do this for the
   other two buckets: audio must stay private (constitution III), and so must backups.
4. Open `vox-lib-backups`, **Settings**, **Object lifecycle rules**, and add a rule: delete objects
   30 days after creation, for the whole bucket.
5. Open **Manage API tokens** (on the R2 overview) and create four **Account API tokens**. For each,
   choose the permission and apply it to the one bucket named. Each token shows an **Access Key ID**
   and a **Secret Access Key** once only; keep both under the label given:

   | Label            | Permission          | Bucket            | Used by                                 |
   | ---------------- | ------------------- | ----------------- | --------------------------------------- |
   | `R2 covers`      | Object Read & Write | `vox-lib-covers`  | the site, to store covers on release    |
   | `R2 audio read`  | Object Read only    | `vox-lib-audio`   | the site, to sign listening addresses   |
   | `R2 audio write` | Object Read & Write | `vox-lib-audio`   | only your upload tool, on your computer |
   | `R2 backups`     | Object Read & Write | `vox-lib-backups` | the daily copy workflow                 |

6. Under **Manage Account**, **Notifications**, add a billing notification for R2 usage.

**Check**: `curl -sI <COVERS_PUBLIC_URL>/covers/nothing.webp | head -1` answers `404` (the bucket is
public and empty), and `curl -sI <R2_ENDPOINT>/vox-lib-audio/anything | head -1` answers `400` or
`403` (private, as it must be).

## 4. Brevo: email (20 minutes)

1. Sign up at brevo.com on the free plan.
2. Open **Senders, Domains & Dedicated IPs**, **Senders**, and add the address mail should come
   from (your own address is fine for now). Confirm it from the message Brevo sends. Brevo will send
   on its behalf from an address on its own authenticated domain, because a personal mailbox domain
   cannot be authenticated by anyone else; that is expected until the site has its own domain. Keep
   the address as `SMTP_FROM`.
3. Open **SMTP & API**, the **SMTP** tab. Keep the **Login** shown there as `SMTP_USER`, then
   **Generate a new SMTP key** and keep it as `SMTP_PASSWORD`.

**Check**: the Senders page shows your address as verified. The real check is registering on the
site in step 8.

## 5. The real recordings (15 minutes, plus upload time)

«Стратегія і тактика лідерства» already has its chapters and recording references in the
repository, from development. Production needs the real files under those references before the
first release, or the release refuses and lists them.

1. Put the eight chapter files (MP3) in one folder, named so that sorting by name gives chapter
   order, for example `01.mp3` to `08.mp3`.
2. Create `.env.production-audio` in the repository root (it is ignored by git; never commit it):

   ```bash
   Audio__ServiceUrl=<R2_ENDPOINT>
   Audio__AccessKey=<R2 audio write: Access Key ID>
   Audio__SecretKey=<R2 audio write: Secret Access Key>
   ```

3. Run the upload tool:

   ```bash
   set -a; . ./.env.production-audio; set +a
   dotnet run --project backend/src/VoxLib.Api -- upload-recordings stratehiia-i-taktyka-liderstva <folder>
   ```

   Read its table first: each file's duration beside the chapter's. A `WARNING` means the file is
   more than 1% longer or shorter than the catalogue says; stop and check you have the right file.
   Durations read `unknown` when `ffprobe` is not installed (the dev container has it).

   The tool takes the `.mp3` files in name order (numbers by value, so `2` comes before `10`) as chapters 1 to N and stops, uploading nothing,
   if their number is not the book's chapter count. It never replaces an object that is already
   stored unless you add `--replace` at the end, and it never deletes one. If it is interrupted,
   run it again: it skips what is stored.

**Check**: the tool ends with `uploaded 8, replaced 0, skipped 0, failed 0.` and the reminder about
`content.md`, and `git status` shows `books.json` unchanged (the references already existed). In the
R2 dashboard, `vox-lib-audio` holds eight objects under `recordings/`.

## 6. Fly.io secrets (15 minutes)

Set everything the site reads, in one command. `--stage` stores them without starting anything,
since there is nothing to start yet. Replace each `<…>` with the value you kept:

```bash
fly secrets set --stage --app <app> \
  VOXLIB_DB_CONNECTION='<VOXLIB_DB_CONNECTION>' \
  App__BaseAddress='<site>' \
  AllowedHosts='<app>.fly.dev' \
  ReverseProxy__Mode='Fly' \
  Covers__ServiceUrl='<R2_ENDPOINT>' \
  Covers__PublicBaseUrl='<COVERS_PUBLIC_URL>' \
  Covers__AccessKey='<R2 covers: Access Key ID>' \
  Covers__SecretKey='<R2 covers: Secret Access Key>' \
  Audio__ServiceUrl='<R2_ENDPOINT>' \
  Audio__AccessKey='<R2 audio read: Access Key ID>' \
  Audio__SecretKey='<R2 audio read: Secret Access Key>' \
  Smtp__Host='smtp-relay.brevo.com' \
  Smtp__User='<SMTP_USER>' \
  Smtp__Password='<SMTP_PASSWORD>' \
  Smtp__FromAddress='<SMTP_FROM>' \
  Feedback__Recipient='<your own address>'
```

Single quotes matter: the connection string contains `;`, which the shell would otherwise split on.
Paste each value with nothing around it: no double quotes, no space or line break at the end. A
secret that is wrong only by such a character looks set, and fails only when it is used: a mail
secret, for example, as `535 Authentication failed` in `fly logs` while the site says the message was
sent. Setting it again with the clean value fixes it.

The first fifteen are required, and none has a fallback in production. A release that finds one empty
stops before touching anything (exit code 2) and names it. `AllowedHosts` must be the site's host:
the value `*`, which is what the committed settings carry, counts as not set.

`Feedback__Recipient` is where messages from the feedback form are mailed. It is optional: without
it the site still starts and the visitor still sees the confirmation, but every message is stored
and never mailed, and the only sign is a warning in the log.

**Check**: `fly secrets list --app <app>` shows the fifteen names (values are never shown back).

## 7. GitHub (20 minutes)

1. Create a deploy token that can deploy this one app and nothing else, valid for a year. Put a
   reminder in your calendar for eleven months from now to replace it:

   ```bash
   fly tokens create deploy --app <app> --expiry 8760h
   ```

2. In the repository, **Settings**, **Environments**, **New environment**: `production`. Add these
   **environment secrets**:

   | Name                   | Value                         |
   | ---------------------- | ----------------------------- |
   | `FLY_API_TOKEN`        | the token from step 1, whole  |
   | `BACKUP_DATABASE_URL`  | `BACKUP_DATABASE_URL`         |
   | `BACKUP_R2_ACCESS_KEY` | R2 backups: Access Key ID     |
   | `BACKUP_R2_SECRET_KEY` | R2 backups: Secret Access Key |

3. **Settings**, **Secrets and variables**, **Actions**, **Variables** tab. Add these **repository
   variables**:

   | Name                | Value               |
   | ------------------- | ------------------- |
   | `FLY_APP`           | `<app>`             |
   | `SITE_ORIGIN`       | `<site>`            |
   | `COVERS_PUBLIC_URL` | `COVERS_PUBLIC_URL` |
   | `R2_ACCOUNT_ID`     | `R2_ACCOUNT_ID`     |

4. In your own GitHub settings, **Notifications**, **Actions**: keep email notifications for failed
   workflows on. That is how a failed release reaches you.

**Check**: the environment shows four secrets and the Variables tab four variables.

## 8. The first release (25 minutes)

1. In a pull request, replace the placeholder `app = 'REPLACE-WITH-THE-APP-NAME'` in `fly.toml` with
   `app = '<app>'`. It is the one committed value that contains your site's address, and it does not
   change when you move to your own domain. Merge it once CI is green.
2. Merging into `main` starts **Deploy** by itself when CI finishes (**Actions**, **Deploy**). If it
   did not start, use **Run workflow** on `main` with `revision` empty. The `build` job pushes the
   image to GitHub's registry.
3. If the `deploy` job fails, read its log before anything else. When the image is private, it fails
   to pull it: open the repository's **Packages**, `vox-lib`, **Package settings**, **Change
   visibility**, **Public**. The image holds only what the public repository and the public site
   already show, and no secret. In a public repository the package may be public already; then the
   failure is elsewhere, most often a secret, and the log names it after `release:` (for example
   `migrating failed ... Format of the initialization string`, which is `VOXLIB_DB_CONNECTION`). Fix it
   with `fly secrets set --stage --app <app> NAME='value'`.
4. Back on the run, **Re-run failed jobs**. `deploy` runs the release step (database tables, the
   covers, the recordings check, then the catalogue) and starts the machine; `verify` waits for the
   new revision on `/health`, then requests the pages. The job's log shows the release step's own
   lines only when it fails; after a success, look for them in
   `fly logs --app <app> --no-tail | grep 'release:'`.
5. **Actions**, **Backup**, **Run workflow**. Then **Actions**, **Wake**, **Run workflow**.

**Check**: all three workflows are green. `<site>/health` shows `"revision"` equal to the commit you
released. Open `<site>` on your phone; register with a real mailbox; the confirmation arrives
within a few minutes; confirm, sign in and play the book. The R2 dashboard shows one object in
`vox-lib-backups/daily/`.

From now on every merge into `main` releases itself.

## 9. Check everything once (20 minutes)

Walk "The live site" in [quickstart.md](../specs/010-production-deployment/quickstart.md): headers, the HTTP redirect, the cold
start time, the forged header. Then the restore drill in "Backups". Write the cold start time and
the date in the password manager entry, so you notice if it gets worse.

---

## Recurring tasks

### Add or change a book (30 minutes, plus upload)

1. Add the book to `backend/src/VoxLib.Dal/Seed/books.json` (and anyone new to `authors.json`),
   mirror it in `content.md`, and add its two cover widths under `Seed/covers/`, as CLAUDE.md
   describes.
2. If it has recordings: upload them first with the tool (step 5 of the setup, with the new slug).
   The tool writes the new references into `books.json`; mirror them in `content.md`.
3. Open a pull request. CI checks the catalogue is valid; merging releases it. The release makes the
   database match the files: a new book is added, an edited one is updated in place, a changed cover
   is stored again. It never deletes anything, and accounts and listening positions are not touched.
   The release refuses (exit code 6) if a recording `books.json` names is not in storage.

Avoid reordering the chapters of a book people are listening to: chapters are matched by position,
so a reorder moves everyone's place.

### Take a book down

Remove it from `books.json` (or set its `publicationState` to `Draft`) and merge. It disappears from
the site; people's places in it are kept, and come back if the book does. To rename a book's
address, the old one is taken down and a new one added: add a permanent redirect from the old
address to `frontend/site-rules.ts` in the same pull request.

### Roll back (10 minutes)

1. Find the revision to go back to: `fly releases --app <app>` (the image column ends in the sha), or
   the commit list on GitHub.
2. **Actions**, **Deploy**, **Run workflow**, with `revision` set to that full sha. It skips the
   build and deploys the image already stored under that sha, and `verify` checks it as for any
   release.
3. Check `<site>/health` shows it.

The catalogue goes back to that revision's content too. Accounts and listening positions are not
touched, and the database does not need restoring, because every schema change is compatible with
the release before it.

### The version listeners see

The footer of every page shows the newest release in `frontend/src/changelog/releases.ts` and
links to «Що нового» (`/whats-new`). A merge that adds no release deploys the same version. A
rollback shows the older version and page, because both are in the image. The build's own identity
is the commit sha that `/health` answers with as `revision`.

### If a release fails

The `deploy` job's log ends with the release step's own lines, each starting `release:`, and a
failed release leaves the running site as it was: the catalogue is written last, after every check that can refuse. The exit code says which step stopped it:

| Code | Step       | Usual cause                                                                 |
| ---- | ---------- | --------------------------------------------------------------------------- |
| `1`  | command    | the platform's release command is not `release` (any other word is refused) |
| `2`  | settings   | one of the fifteen secrets is empty; the message names it                   |
| `3`  | migrations | a migration failed; the message names it                                    |
| `4`  | catalogue  | `books.json` or `authors.json` breaks a rule; every problem is listed       |
| `5`  | covers     | the covers bucket refused a write (token, bucket name)                      |
| `6`  | recordings | a recording `books.json` names is not in the audio bucket; each is listed   |

Fix the cause and run Deploy again; nothing needs undoing. The only commands the application takes
are `release` and `upload-recordings`.

### Restore data

- **Something went wrong in the last 6 hours**: in Neon, **Branches**, the main branch, **Restore**,
  choose a time before the problem. Neon keeps a backup of the state it replaced.
- **Older**: download the right daily copy from `vox-lib-backups/daily/` and restore it as the
  quickstart's restore drill does, then decide with the developer what to copy back. The nightly
  Backup reads the server's PostgreSQL major version each run and dumps with the matching tools, so
  a major upgrade at Neon needs nothing changed here.

### See what the site is doing

- Live: `fly logs --app <app>`.
- The last 7 days: the app's page on fly.io, **Search logs** (opens Grafana).
- Is it running or stopped: `fly status --app <app>`.
- Database use against the free allowance: Neon, the project's **Monitoring** and **Billing** pages.

### Replace a secret

`fly secrets set --app <app> NAME='new value'` restarts the site with it. For an R2 token, create the
new token first, set it, check the site, then delete the old token. For the deploy token, create a
new one, replace `FLY_API_TOKEN` in the GitHub environment, run Deploy once, then revoke the old one
(`fly tokens list`, `fly tokens revoke`).

### If the hourly wake stopped

GitHub turns scheduled workflows off in a public repository after 60 days without any activity in it.
**Actions**, **Wake**: if it says it is disabled, **Enable workflow**. The site still starts on every
visit in the meantime.

Do not add an uptime monitor that requests the site every minute or two. It would keep the machine
running all month and use up the database's free compute in about two weeks.

### Later: move to a custom domain (about 2 hours, when the brand is final)

1. Buy the domain (Cloudflare Registrar sells at cost) or move its DNS to Cloudflare.
2. `fly certs add <domain> --app <app>`, and create the DNS records it prints in Cloudflare. While
   the certificate is issued, keep the record **DNS only** (grey cloud); then switch it to
   **Proxied** and set SSL/TLS mode to **Full (strict)**.
3. In Cloudflare, a cache rule that bypasses the cache for `/api/*` and `/health`; static assets are
   cached by default and their headers say for how long.
4. R2: `vox-lib-covers`, **Settings**, **Custom Domains**, add `covers.<domain>`; then disable its
   public development URL.
5. Brevo: authenticate the domain (it gives a code, a DKIM and a DMARC record to add in Cloudflare),
   then add `no-reply@<domain>` as a sender.
6. Fly secrets: `App__BaseAddress=https://<domain>`, `AllowedHosts='<domain>;<app>.fly.dev'`,
   `Covers__PublicBaseUrl=https://covers.<domain>`, `Smtp__FromAddress=no-reply@<domain>`,
   `ReverseProxy__Mode=FlyBehindCloudflare`, `Hsts__IncludeSubDomains=true`.
7. GitHub variables: `SITE_ORIGIN=https://<domain>`, `COVERS_PUBLIC_URL=https://covers.<domain>`.
8. **Actions**, **Deploy**, **Run workflow** on `main`: the pages are rebuilt with the new addresses.

No file in the repository changes for the move itself, and the app name in `fly.toml` stays.

### Later: keep the machine always running

In `fly.toml`, set `min_machines_running = 1` and `auto_stop_machines = "off"` in a pull request.
Before merging, read the database line of the cost table: an always-running site with work that
queries the database every minute keeps the database awake all month, which is past the free plan.
Either move Neon to its Launch plan (about 19 dollars a month at 0.25 CU) or agree with the
developer to make that work less frequent. The Wake workflow can then be disabled.

---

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
