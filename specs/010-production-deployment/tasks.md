---
description: 'Task list for 010-production-deployment'
---

# Tasks: Production Deployment

**Input**: Design documents from `/specs/010-production-deployment/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md),
[owner-guide.md](./owner-guide.md)

**Tests**: Included, and not optional here. The constitution's fifth gate requires every
requirement to name what proves it, and [quickstart.md](./quickstart.md) maps every success
criterion to a named test, spec or drill. Every test task below is one the quickstart or the plan's
test list names.

**Organization**: Grouped by user story in the spec's priority order (P1 the live site, P2 the
catalogue follows the repository, P3 every merge releases itself and can be undone, P4 idle cheaply
and still do the chores), so each story can be built, verified and stopped at on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: Which user story the task serves (US1 to US4)
- **[Owner]** in a description: done by the owner by hand, following [owner-guide.md](./owner-guide.md); no code
- Every other task names the exact file it touches

## Path Conventions

Web app, as `plan.md` fixes it: `backend/src/VoxLib.{Model,Dal,Platform,Api}/`,
`backend/tests/VoxLib.Api.Tests/`, `frontend/`, and deployment files at the repository root and in
`.github/`. Run every command from the repository root; the package manager is pnpm.

## Reading the sequence

Two splits are deliberate:

- **The release step is built twice.** US1 needs a release that works on an empty production
  database, which the existing `CatalogueSeeder` already does (it seeds an empty catalogue) and the
  existing `CoverSeeder` already does (it stores missing covers). So US1's `release` verb calls those
  two unchanged. US2 replaces both with the synchronisation and the digest comparison, which is what
  makes the second release, and every one after, correct.
- **The deployment workflow is built twice.** US1 needs a way to run the first release, and the
  owner has no Docker in the dev container, so `deploy.yml` is created in US1 with a manual trigger
  only. US3 adds the trigger on green CI, the queue, the post-release check and rollback by revision.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: The repository can build a production image and describe the machine it runs on.

- [x] T001 [P] Create `.dockerignore` at the repository root excluding `.git`, `**/node_modules`, `**/bin`, `**/obj`, `.pnpm-store`, `.dev-recordings`, `frontend/build`, `.react-router`, `TestResults`, `specs`, `.env*` and `*.local*`
- [x] T002 Create `Dockerfile` at the repository root with the three stages of research R2: `api-build` (`dotnet publish backend/src/VoxLib.Api -c Release -o /out`), `web-build` (`node:24`, corepack pnpm at the `packageManager` version, `pnpm install --frozen-lockfile`, `pnpm --filter frontend build` with build arguments `VOXLIB_API_ORIGIN` and `VOXLIB_SITE_ORIGIN`), `runtime` (`mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-extra`, `/out` to `/app`, `frontend/build/client` to `/app/site`, `ENV Site__Root=/app/site`, `ENV ASPNETCORE_HTTP_PORTS=8080`, `ARG`/`ENV SOURCE_REVISION`, `EXPOSE 8080`, `ENTRYPOINT ["dotnet", "VoxLib.Api.dll"]`, the image's non-root user). Comment why `-extra` (ICU, tzdata) and why the build needs `--network host`
- [x] T003 [P] Set `<ServerGarbageCollector>false</ServerGarbageCollector>` in `backend/src/VoxLib.Api/VoxLib.Api.csproj` with a one-line reason (research R1)
- [x] T004 [P] Create `fly.toml` at the repository root with every committed value in [contracts/configuration.md](./contracts/configuration.md) ("Committed in `fly.toml`"), the app name as a placeholder the owner replaces in setup, and a comment pointing at `docs/DEPLOYMENT.md`
- [x] T005 [P] Add a `docker` ecosystem entry for directory `/` to `.github/dependabot.yml`, grouped and scheduled like the existing entries, so the three base images in `Dockerfile` are kept current
- [x] T006 [P] Create `.devcontainer/local-production.env` with `ASPNETCORE_ENVIRONMENT=Production`, the development database, SeaweedFS and Mailpit settings from `appsettings.Development.json`, `App__BaseAddress=http://localhost:5090`, `AllowedHosts=localhost`, `RateLimit__RequestsPerClientWindow=100000`, `ReverseProxy__Mode=None`, and placeholder values for every other required setting the development services ignore (`Smtp__User`, `Smtp__Password`), with a header comment saying it holds development credentials only (quickstart, "The production host, locally")

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The binary knows which environment it is in, what it needs there, which revision it
is, and can run a verb instead of serving.

**CRITICAL**: No user story work can begin until this phase is complete.

- [x] T007 Add `revision` to the `/health` response in `backend/src/VoxLib.Api/Program.cs`, read once from `SOURCE_REVISION` and `"development"` when unset, still with no database access (contracts/hosting.md section 7, FR-021, FR-041)
- [x] T008 [P] Assert `revision` is `"development"` in the test host, and that `/health` carries no `X-Robots-Tag`, in `backend/tests/VoxLib.Api.Tests/HealthEndpointTests.cs`
- [x] T009 [P] Create `backend/src/VoxLib.Api/Hosting/ProductionSettings.cs`: the required settings of [contracts/configuration.md](./contracts/configuration.md) marked "Required", and `Missing(IConfiguration)` returning every empty one by name (FR-013)
- [x] T010 [P] Create `backend/src/VoxLib.Api/Hosting/StartupChecks.cs`: in Production, refuse with exit code `2` naming every missing setting, and with `3` naming every pending migration from `GetPendingMigrationsAsync()`; if the database cannot be reached for that check, log a warning and continue (contracts/hosting.md section 8, FR-019). Refusal is a `StartupRefused(int exitCode, string reason)` exception that `Program.cs` turns into the exit code
- [x] T011 Restructure `backend/src/VoxLib.Api/Program.cs`: (1) after `builder.Build()`, dispatch a verb from `args` (`release`, `upload-recordings`) to its command and return its exit code without starting the server; (2) with no verb, in Development and the test host keep today's start-up (migrate, seed, covers, development recordings), and in Production run only `StartupChecks`; (3) catch `StartupRefused` at the top level, log it as critical, and exit with its code. Replace the comment about revisiting start-up migration with one pointing at research R10
- [x] T012 Create `backend/tests/VoxLib.Api.Tests/Hosting/ProductionStartupTests.cs`: a host in Production with a required setting empty refuses with code `2` naming it; with every setting present and a database one migration behind (create it by migrating to the previous migration) refuses with code `3`; with an unreachable database host starts and `/health` answers (contracts/hosting.md section 8)

**Checkpoint**: The binary refuses to run misconfigured in production, never migrates there on
start, reports its revision, and can run verbs.

---

## Phase 3: User Story 1 - Anyone can use vox-lib on the internet (Priority: P1) 🎯 MVP

**Goal**: The production image serves the whole site from one origin with the site rules, the
security and indexing headers and the real client address; a `release` verb prepares an empty
production database; the owner completes the one-time setup and the first release goes live.

**Independent Test**: Walk "The production host, locally" in the quickstart with the whole browser
suite green; then, after the owner's setup and the first release, walk "The live site": the
catalogue on a phone with a screen reader, registration with a real mailbox, playback with a seek,
the headers, the redirect from HTTP and the cold start time.

### The production host

- [x] T013 [P] [US1] Create `backend/src/VoxLib.Api/Site/SiteOptions.cs` (`Site:Root`) and `backend/src/VoxLib.Api/Site/SiteRules.cs`: load `site-rules.json` from the root at start (missing or malformed is `StartupRefused` code `2`), compile each `from` with `RegexOptions.ECMAScript | RegexOptions.CultureInvariant`, `RedirectFor(path)` with `$n` substitution as `redirectFor` in `frontend/site-rules.ts`, and `LooksLikeAFile(path)` as `looksLikeAFile` there (data-model.md section 4, research R5)
- [x] T014 [US1] Create `backend/src/VoxLib.Api/Site/SiteHosting.cs`, the middleware of contracts/hosting.md section 2 for `GET` and `HEAD` outside `/api/` and `/health`: redirect with the query carried over, file, `index.html` document (trailing slash ignored), file-shaped `404 text/plain`, otherwise `__spa-fallback.html` with `X-Robots-Tag: noindex`; `405` for other methods; `400` for `..` or a backslash. Content types, `Cache-Control`, `ETag` and Brotli or gzip compression for these responses only, as section 3 tabulates, with `.data` as `text/x-script` and `.webmanifest` as `application/manifest+json` (research R4)
- [x] T015 [P] [US1] Create `backend/src/VoxLib.Api/Hosting/ClientAddress.cs`, the middleware of contracts/hosting.md section 6 for `ReverseProxy:Mode` `None` (or unset outside Production), `Fly` and `FlyBehindCloudflare`, reading `Fly-Client-IP`, `X-Forwarded-Proto` and, only from an address inside `ReverseProxy:CloudflareRanges`, `CF-Connecting-IP`; never `X-Forwarded-For` (research R6, FR-011)
- [x] T016 [P] [US1] Create `backend/src/VoxLib.Api/Hosting/SecurityHeaders.cs`: the headers and the content policy of contracts/hosting.md section 4, the policy built once at start from the origins of `Covers:PublicBaseUrl` and `Audio:ServiceUrl`, omitting an empty one, with `upgrade-insecure-requests` only when `App:BaseAddress` is HTTPS; no content policy in Development (research R8, FR-007)
- [x] T017 [US1] Assemble the pipeline in `backend/src/VoxLib.Api/Program.cs` in the order of contracts/hosting.md section 1: `ClientAddress` first when configured; `UseHsts` in Production with `Hsts:MaxAgeSeconds` and `Hsts:IncludeSubDomains`; `SecurityHeaders`; request logging of method, path without query, status, duration and `RemoteIpAddress`; single-line console logging; the existing `noindex` middleware widened from `/api/account` to `/api/` (research R9, R19); `SiteHosting` when `Site:Root` is set
- [x] T018 [P] [US1] Add `ReverseProxy:CloudflareRanges` (Cloudflare's published IPv4 and IPv6 ranges, with the date they were copied and where from) and `Hsts:MaxAgeSeconds = 31536000` to `backend/src/VoxLib.Api/appsettings.json`

### The frontend build output

- [x] T019 [P] [US1] Create `frontend/scripts/write-site-rules.mjs`, importing `../site-rules.ts` and writing `build/client/site-rules.json` as data-model.md section 4 shows, and run it from the `build` script in `frontend/package.json` after `react-router build` (research R5)
- [x] T020 [P] [US1] In `frontend/scripts/write-sitemap.mjs`, rewrite the `Sitemap:` line of `build/client/robots.txt` to `VOXLIB_SITE_ORIGIN + "/sitemap.xml"`, leaving `frontend/public/robots.txt` as it is (research R4, FR-005)
- [x] T021 [P] [US1] Create `frontend/tests/site-rules-cases.json` with the cases of data-model.md section 4 plus one per redirect rule and one per file-shaped example in `frontend/site-rules.ts`'s comments, and `frontend/tests/unit/site-rules.test.ts` asserting each case against `redirectFor` and `looksLikeAFile`, and asserting that the committed `backend/tests/VoxLib.Api.Tests/Infrastructure/TestSite/site-rules.json` (T024) equals what `write-site-rules.mjs` produces now, so the backend's copy cannot drift from the table (FR-004, SC-008)

### The release verb, first version

- [x] T022 [P] [US1] Create `backend/src/VoxLib.Dal/Seed/RecordingCheck.cs`: for every recording key in the embedded `books.json`, `IAudioStorage.StoredAtAsync`; returns the missing keys with their book and chapter (research R13, FR-032)
- [x] T023 [US1] Create `backend/src/VoxLib.Api/Commands/ReleaseCommand.cs` with the steps and exit codes of contracts/commands.md (`release`), step 3 calling the existing `CatalogueSeeder.SeedAsync()` and step 4 the existing `CoverSeeder.SeedAsync()` for now (US2 replaces both), each step logging its line; wire it into the verb dispatch in `backend/src/VoxLib.Api/Program.cs`

### Tests for the host and the release

- [x] T024 [US1] Create `backend/tests/VoxLib.Api.Tests/Infrastructure/TestSite/` with a minimal build output (`index.html`, `__spa-fallback.html`, `books/index.html`, `books/a-book/index.html`, `books.data`, `assets/app-abc123.js`, `fonts/x.woff2`, `robots.txt`, and a `site-rules.json` generated from `frontend/site-rules.ts` by T019's script and committed), copied to the test output, and a `SiteFixture` that sets `Site:Root` to it
- [x] T025 [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Hosting/SiteHostingTests.cs`: every row of contracts/hosting.md sections 2 and 3, including `/books` and `/books/` served the same document, `.data` as `text/x-script`, `immutable` on `/assets/*`, `no-cache` with `ETag` on documents, `304` on a matching `If-None-Match`, `br` for `Accept-Encoding: br` on a document and none on `/api/books`, `405` for `POST /books`, `400` for `/..%2fappsettings.json`, and `/api/books` still answered by the API
- [x] T026 [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Hosting/SiteRulesParityTests.cs`, reading `frontend/tests/site-rules-cases.json` and requesting every case from the test site, comparing status and `Location` (SC-008)
- [x] T027 [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Hosting/SecurityHeaderTests.cs`: in Production every header of contracts/hosting.md section 4 on a document, an asset, an API response and an error, the content policy naming the configured covers and audio origins in `img-src` and `media-src`, and carrying `upgrade-insecure-requests` with an HTTPS base address and not with an HTTP one; in Development no content policy and no HSTS
- [x] T028 [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Hosting/IndexingTests.cs`: `noindex` on `/api/books`, on a `404` and a `400` under `/api/`, on the fallback for `/account` and `/search`; absent on `/`, `/books`, `/books/a-book`, `/robots.txt`, an asset and `/health` (contracts/hosting.md section 5, FR-008)
- [x] T029 [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Hosting/ClientAddressTests.cs`: for each mode of contracts/hosting.md section 6, the address the account rate limiter partitions by (two `Fly-Client-IP` values get separate budgets with `TightRateLimitFixture`'s limit), `X-Forwarded-For` ignored in every mode, `CF-Connecting-IP` honoured only when `Fly-Client-IP` is inside a configured range, the scheme from `X-Forwarded-Proto` producing HSTS, no redirect loop, and a `Secure` antiforgery cookie in Production; and Production refusing to start with the setting unset (SC-010)
- [x] T029a [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Hosting/RequestLogTests.cs` with a capturing logger provider: a request to `/confirm?token=secret-value` logs its method, `/confirm`, status, duration and the client address from `Fly-Client-IP`, and no log line of the request contains `secret-value`, the session cookie or the connection string (FR-042)
- [x] T030 [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Release/ReleaseCommandTests.cs`, running the verb in-process against a fresh database with an in-memory `IAudioStorage` and `ICoverStorage` (as `RecordingEmailSender` stands in for mail): `0` with every recording present and the catalogue seeded; `2` with a required setting empty; `5` when the cover storage double refuses a write; `6` naming the missing keys when one recording is absent, with the database migrated but the release reported failed. Exit `3` (a failing migration) is not produced in-process, because that needs a broken migration; `ProductionStartupTests` covers the pending-migration refusal instead (SC-003)
- [x] T031 [P] [US1] Create `frontend/tests/a11y/production-host.spec.ts`: walk `/`, `/books`, a book, `/sign-in`, `/register` and, signed in, start the recorded book, failing on any `securitypolicyviolation` event and any console error; follow an in-site link to a catalogue page and assert it renders (the `.data` path); load `/page/2` and assert the final address is `/books/page/2`. It runs against any origin and is meaningful against the production host (SC-009)

### Delivery to the platform

- [x] T032 [US1] Create `.github/workflows/deploy.yml` with `workflow_dispatch` only, and the `build` and `deploy` jobs of contracts/workflows.md (PostgreSQL service, API from source with `Covers__PublicBaseUrl=${{ vars.COVERS_PUBLIC_URL }}`, `docker build --network host`, push to `ghcr.io`, `flyctl deploy --image` in environment `production`). If `--network host` fails on the runner, apply research R2's fallback in `Dockerfile` and here, and record it in research R2
- [x] T033 [US1] Add the image build and smoke steps of contracts/workflows.md ("`ci.yml` (changed)") to the `frontend (lint + build)` job in `.github/workflows/ci.yml`, without renaming any job

### Verification

- [x] T034 [US1] Run "The production host, locally" from [quickstart.md](./quickstart.md): every `curl` check, then `VOXLIB_WEB_ORIGIN=http://localhost:5090 pnpm --filter frontend test:a11y` in full on a freshly restarted API, and fix whatever the production host breaks. Record any spec that genuinely cannot run against it, with the reason, in the quickstart (SC-009)
- [ ] T035 [US1] [Owner] Complete owner-guide steps 1 to 7: Fly.io, Neon, R2 with its four tokens, Brevo, the real recordings of «Стратегія і тактика лідерства» under their existing keys (T046 must be merged first, or upload with any S3 client using `Content-Type: audio/mpeg` and `Cache-Control: no-store`), the platform secrets and the GitHub environment and variables. Replace the placeholder app name in `fly.toml` in a pull request. Record the time each step took and every point where the guide was unclear or wrong in `specs/010-production-deployment/manual-verification.md`, and fold the corrections into the guide (SC-014)
- [ ] T036 [US1] [Owner] Owner-guide step 8, the first release, including making the image package public
- [ ] T037 [US1] Walk "The live site" in [quickstart.md](./quickstart.md) with the owner: headers, HTTP redirect, `robots.txt`, cold start under 10 seconds, the forged `Fly-Client-IP`, registration with a real mailbox through Brevo, playback with a seek into chapter 8 and the expired address refused (US1 scenarios 1 to 10, SC-001)

**Checkpoint**: vox-lib is on the internet, released by hand from the Deploy workflow. This is the
MVP. The second release is not safe until US2 (the seeder would not apply catalogue changes).

---

## Phase 4: User Story 2 - A catalogue change in the repository appears on the live site (Priority: P2)

**Goal**: Every start in development and every release in production brings the catalogue to the
repository's, without deleting anything people have; changed covers are stored; the owner uploads
recordings with a tool.

**Independent Test**: `dotnet test --filter "CatalogueSync|CatalogueValidation|CoverSync|UploadRecordings|ReleaseCommand"` green; restart the development API twice and read
`0 added, 0 updated, 0 withdrawn` the second time; then a real catalogue change merged and released,
with the counts of accounts and positions equal before and after.

### The synchronisation

- [x] T038 [P] [US2] Create `backend/src/VoxLib.Dal/Seed/CatalogueSource.cs`: the books, the people and the cover resource names as plain records (moving `SeedBook`, `SeedAuthor`, `SeedCredit` and `SeedChapter` out of the seeder), with `Embedded()` reading the assembly's resources as the seeder does today and a constructor tests can call directly
- [x] T039 [P] [US2] Create `backend/src/VoxLib.Dal/Seed/CatalogueInvalid.cs` (an exception carrying every problem found, one line each) and `backend/src/VoxLib.Dal/Seed/SyncReport.cs` (added, updated, withdrawn, unchanged for books and for people, and the log line of data-model.md section 1)
- [x] T040 [US2] Create `backend/src/VoxLib.Dal/Seed/CatalogueSync.cs` implementing data-model.md section 1 in one transaction: validation of every rule in its table before any write, people by slug, books by slug with owned fields compared before writing, credits replaced where they differ, chapters by position updated in place, inserted or deleted, recording keys that change nulled and flushed before being written, absent books set to `Draft`, and the report. Delete `backend/src/VoxLib.Dal/Seed/CatalogueSeeder.cs`, keeping its existing validation messages word for word (research R11)
- [x] T041 [US2] Switch `backend/src/VoxLib.Api/Program.cs` (Development start-up and DI registration) and step 3 of `backend/src/VoxLib.Api/Commands/ReleaseCommand.cs` to `CatalogueSync.SyncAsync(CatalogueSource.Embedded())`, exit code `4` on `CatalogueInvalid` (contracts/commands.md)
- [x] T042 [P] [US2] Delete `backend/tests/VoxLib.Api.Tests/Catalogue/StaleCatalogueWarningTests.cs`, whose warning the synchronisation makes unnecessary, and update `backend/tests/VoxLib.Api.Tests/Catalogue/CatalogueSeedTests.cs` and `backend/tests/VoxLib.Api.Tests/Infrastructure/EmptyCatalogueApiFixture.cs`'s comment so they describe the synchronisation rather than "seeds only when empty"

### Covers

- [x] T043 [P] [US2] Replace `ExistsAsync` with `Task<string?> StoredDigestAsync(string objectKey, CancellationToken)` in `backend/src/VoxLib.Model/Storage/ICoverStorage.cs`, and add a `sha256` metadata argument to `PutAsync`, with summaries saying both are for the release step and never for a read path
- [x] T044 [US2] Implement metadata read (`GetObjectMetadata`, null on `404`) and write in `backend/src/VoxLib.Platform/Storage/S3Bucket.cs`, and the digest and `Cache-Control: public, max-age=86400` in `backend/src/VoxLib.Platform/Storage/S3CoverStorage.cs` (data-model.md section 2, research R12)
- [x] T045 [US2] Change `backend/src/VoxLib.Dal/Seed/CoverSeeder.cs` to store a cover when its stored digest is null or differs from the embedded file's SHA-256, reporting stored and unchanged counts; in the release (step 4) a storage failure is exit `5`, while at development start-up it stays logged and swallowed as today

### Recordings upload tool

- [x] T046 [US2] Create `backend/src/VoxLib.Api/Commands/UploadRecordingsCommand.cs` as contracts/commands.md (`upload-recordings`) specifies: working-tree `books.json`, ordered `.mp3` files, count check, `ffprobe` durations with a 1% warning (`unknown` when `ffprobe` is absent), new `recordings/<uuid>.mp3` keys only where missing, `IAudioStorage.PutAsync` with `audio/mpeg`, no replacement without `--replace`, keys written back preserving the file's formatting, the closing reminder about `content.md`; wire it into the verb dispatch in `backend/src/VoxLib.Api/Program.cs` (FR-036, research R13)

### Tests for User Story 2

- [x] T047 [P] [US2] Create `backend/tests/VoxLib.Api.Tests/Catalogue/CatalogueSyncTests.cs` over a fresh database holding an account, a session and listening positions, with sources built through `CatalogueSource`'s constructor: every row of data-model.md section 1's operations table, including a position surviving a chapter retitle and a recording change, a position removed with its removed chapter, a withdrawn book keeping its positions and returning as the same id, keys swapped between two chapters in one run, `added_to_catalogue_at` unchanged on update, the counts of accounts, sessions and positions before and after, and a second identical run reporting zero changes (SC-004, SC-005)
- [x] T048 [P] [US2] Create `backend/tests/VoxLib.Api.Tests/Catalogue/CatalogueValidationTests.cs`: one source per rule of data-model.md section 1's validation table, plus one with three problems at once; each throws `CatalogueInvalid` naming every problem and leaves the database unchanged
- [x] T049 [P] [US2] Create `backend/tests/VoxLib.Api.Tests/Catalogue/CoverSyncTests.cs` with an in-memory `ICoverStorage`: missing cover stored with its digest and one-day `Cache-Control`; same digest not stored again; changed content stored again; nothing ever removed
- [x] T050 [P] [US2] Create `backend/tests/VoxLib.Api.Tests/Release/UploadRecordingsCommandTests.cs` over a temporary copy of `books.json` and an in-memory `IAudioStorage`: a count mismatch exits `1`; keys are created only for chapters without one and written back; an existing object is skipped without `--replace` and replaced with it; content type `audio/mpeg`
- [x] T051 [US2] Add the exit `4` case to `backend/tests/VoxLib.Api.Tests/Release/ReleaseCommandTests.cs`: an invalid embedded source is not available in tests, so run `ReleaseCommand` with a `CatalogueSource` override that names an unknown person and assert `4`, the message, and an unchanged database

### Verification

- [ ] T052 [US2] Restart the development API twice and confirm the log reads as in the quickstart ("The synchronisation, locally"), with development accounts and positions intact; the reseed gotcha in `CLAUDE.md` is retired by T068
- [ ] T053 [US2] [Owner] The first real catalogue change through a pull request (a book added or edited, with its cover), released, with `SELECT count(*)` of `accounts` and `listening_positions` before and after equal (US2 scenarios 1 to 3, SC-004)

**Checkpoint**: Content reaches production safely; the repository is the catalogue.

---

## Phase 5: User Story 3 - Every merge releases itself, and a bad release can be undone (Priority: P3)

**Goal**: Green `main` deploys itself in order, the live site is checked after each release,
rollback is one action, and a daily copy of the database exists.

**Independent Test**: Merge a harmless change and see `verify` confirm its revision; run the failed
release drill, the rollback drill and the restore drill from the quickstart.

- [x] T054 [US3] Extend `.github/workflows/deploy.yml` to the full contract: the `workflow_run` trigger on CI with the `success` and `push` conditions and checkout of `head_sha`; `concurrency: deploy-production` without cancelling; the `revision` input that skips `build` and deploys `ghcr.io/…:<revision>`; the `verify` job (FR-022 to FR-025)
- [x] T055 [P] [US3] Create `.github/workflows/backup.yml` per contracts/workflows.md: daily at 02:30 UTC and by hand, `postgres:18` container, `pg_dump --format=custom`, `pg_restore --list` as a readability check, upload to `vox-lib-backups/daily/` with the backup token (FR-043)
- [ ] T056 [US3] [Owner] Run Backup by hand once, then the restore drill in [quickstart.md](./quickstart.md) ("Backups"), and one point-in-time restore into a new Neon branch that is then deleted (SC-013)
- [ ] T057 [US3] Run the failed release drill and the rollback drill in [quickstart.md](./quickstart.md) ("Releasing") with the owner, timing the rollback (SC-003, SC-006)
- [ ] T058 [US3] Record the merge-to-`verify` time of the first five automatic releases in `specs/010-production-deployment/manual-verification.md` (SC-002)

**Checkpoint**: Releasing is routine, and recoverable.

---

## Phase 6: User Story 4 - The site costs almost nothing while nobody is using it, and still does its chores (Priority: P4)

**Goal**: The hourly wake runs, scheduled work runs a pass on every start, and the costs match the
table.

**Independent Test**: An hour without visits leaves the machine stopped; the next Wake run starts
it, holds it five minutes and prints the cold start; any `BackgroundService` logs its first pass
within a minute of each start.

- [x] T059 [P] [US4] Create `.github/workflows/wake.yml` per contracts/workflows.md: `cron: '17 * * * *'` and by hand, `/health` until it answers (60 seconds at most), then once a minute five times, printing the revision and the cold start seconds (FR-039)
- [x] T060 [US4] Apply FR-038 to whatever scheduled work exists on `main` when this task runs: `grep -rn "BackgroundService" backend/src`. If 007's `FeedbackDeliveryWorker` is there, move its first `DeliverDueAsync` and `ForgetExpiredAsync` pass ahead of the first `PeriodicTimer` wait in `backend/src/VoxLib.Api/Feedback/FeedbackDeliveryWorker.cs`, and add a test to its worker tests that a pass happens at start without advancing time. If nothing is there, record that in `specs/010-production-deployment/manual-verification.md` and rely on the `CLAUDE.md` rule (T068) for 007
- [ ] T061 [US4] Over the first week: confirm with `fly status` that the machine stops after idle, that each Wake run's log shows its requests for five minutes, and (once scheduled work exists) its first pass in `fly logs` within a minute of each start; record in `specs/010-production-deployment/manual-verification.md` (US4 scenarios 1 to 4, SC-012)
- [ ] T062 [US4] [Owner] After the first full month, compare the Fly.io, Neon and Cloudflare bills and usage pages with the cost table in [quickstart.md](./quickstart.md) and correct the table in `docs/DEPLOYMENT.md` where reality differs (SC-011)

**Checkpoint**: All four stories work independently and together.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [x] T063 [P] Copy [owner-guide.md](./owner-guide.md) to `docs/DEPLOYMENT.md`, with the cost table from [quickstart.md](./quickstart.md) and the domain move list from [contracts/configuration.md](./contracts/configuration.md), correcting anything the implementation changed (command names, exit codes, the fallback if T032 took it); drop the "when the feature is implemented" paragraph; then `pnpm exec prettier --write docs/DEPLOYMENT.md`
- [x] T064 [P] Update `docs/ARCHITECTURE.md`: in "Two rules the application cannot enforce", say the production host is the API and applies the rules from `site-rules.json`, proved by one case list on both hosts; add a "Deployment" section (one container on Fly.io in Frankfurt serving API and frontend, Neon, R2 with covers on the development address until the domain, Brevo, the release step, synchronisation from the repository, why no CDN before the domain); in section 4, note R2 is now live. Then `pnpm exec prettier --write docs/ARCHITECTURE.md`
- [x] T065 [P] Add a comment to `frontend/vite/site-rules-plugin.ts` and to `frontend/site-rules.ts` replacing "Production hosting does not exist yet" with where the production host applies the same table (`VoxLib.Api/Site/SiteRules.cs`) and the shared case file
- [x] T066 [P] Update `README.md` with a short "Production" paragraph linking `docs/DEPLOYMENT.md`, then `pnpm exec prettier --write README.md`
- [x] T067 [P] Write `specs/010-production-deployment/manual-verification.md` in the form `005-audio-playback` used, with sections for the first release (T037), the drills (T056, T057), the release times (T058), the idle and wake week (T061), the scheduled work check (T060) and the month's costs (T062)
- [x] T068 Update `CLAUDE.md`: retire the gotchas that say `CatalogueSeeder` seeds an empty catalogue only and that an existing database must be reseeded; rewrite the `frontend/site-rules.ts` gotcha's last sentence, since the production host now applies the table and SC-011 and SC-016 are proved there; add, as gotchas, that production serves the frontend from `Site:Root` and `.data` must stay `text/x-script`; that every migration must run against the previous release's code (add, backfill, switch; drop a release later); that a `BackgroundService` on a schedule does its first pass before its first wait, because the machine stops when idle; that the image bakes the site origin, cover addresses and `hasRecording`, so origins change by configuration plus a rerun of Deploy; that chapters are matched by position, so reordering moves listeners' places; that a development API restart withdraws fixture books that exist at that moment; that `deploy.yml` follows CI by `workflow_run` and the ruleset's job names must not change; that `ReverseProxy:Mode` must be set behind any proxy or every visitor shares one rate limit. Add `Dockerfile`, `fly.toml` and the three workflows to the layout and CI sections. Then `pnpm exec prettier --write CLAUDE.md`
- [x] T069 Strike out in `docs/BACKLOG.md` anything this feature finished, then `pnpm exec prettier --write docs/BACKLOG.md`
- [x] T070 Run the CI parity set from the repository root: `dotnet format backend/VoxLib.slnx --verify-no-changes`, `dotnet test backend/VoxLib.slnx`, `pnpm --filter frontend test:unit`, `pnpm format:check && pnpm lint && pnpm build`; and `git grep -n "fly\.dev" -- ':!docs' ':!specs' ':!CLAUDE.md' ':!README.md'` returns nothing, so no committed file outside documentation names the site's host (SC-007)
- [x] T071 Run `pnpm --filter frontend test:a11y` in full against the development server on a freshly restarted API, confirming the synchronisation and the widened `noindex` changed nothing a spec sees

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: None. T002 is needed by T032 and T033
- **Foundational (Phase 2)**: Setup. **Blocks** every story: T011's verb dispatch and environment split are what T023, T041 and T046 plug into
- **US1 (Phase 3)**: Foundational. The MVP. T035 and T036 are the owner's, and T036 needs T032
- **US2 (Phase 4)**: Foundational and T023 (it replaces two steps of the release verb). Must be merged before the **second** production release, which is why the checkpoint of US1 says so
- **US3 (Phase 5)**: US1 (T032 is extended, not replaced). Independent of US2 in code; in practice released after it
- **US4 (Phase 6)**: US1 (a live site to wake). T060 depends on what is on `main`
- **Polish (Phase 7)**: Everything above it

### Within Each User Story

- Backend: options and rules, then middleware, then `Program.cs`, then tests
- Frontend scripts before the backend test site that commits their output (T019 before T024)
- Workflows after the image they build exists (T002 before T032, T033)
- Owner tasks after the code they need is merged

### Parallel Opportunities

- **Setup**: T001, T003, T004, T005 and T006 together, T002 alongside
- **Foundational**: T008, T009 and T010 together after T007
- **US1**: T013, T015, T016, T018, T019, T020, T021 and T022 together; after T017 and T024, T025 to T031 together
- **US2**: T038, T039 and T043 together; after T040 to T046, T047 to T050 together
- **US3**: T055 alongside T054
- **US4**: T059 alongside T060
- **Polish**: T063 to T067 together
- With US1 merged, US2 (backend) and the workflow half of US3 and US4 (YAML) can proceed side by side

---

## Parallel Example: User Story 1

```bash
# The independent host pieces, together:
Task: "Create backend/src/VoxLib.Api/Site/SiteOptions.cs and SiteRules.cs"
Task: "Create backend/src/VoxLib.Api/Hosting/ClientAddress.cs"
Task: "Create backend/src/VoxLib.Api/Hosting/SecurityHeaders.cs"
Task: "Add ReverseProxy and Hsts to backend/src/VoxLib.Api/appsettings.json"
Task: "Create frontend/scripts/write-site-rules.mjs"
Task: "Absolute Sitemap line in frontend/scripts/write-sitemap.mjs"
Task: "Create frontend/tests/site-rules-cases.json and site-rules.test.ts"
Task: "Create backend/src/VoxLib.Dal/Seed/RecordingCheck.cs"

# Once the pipeline and the test site exist, the test classes, together:
Task: "SiteHostingTests.cs"
Task: "SiteRulesParityTests.cs"
Task: "SecurityHeaderTests.cs"
Task: "IndexingTests.cs"
Task: "ClientAddressTests.cs"
Task: "ReleaseCommandTests.cs"
Task: "production-host.spec.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phases 1 and 2
2. Phase 3: US1, through T034 (everything that can be proved without accounts)
3. **Stop and validate**: CI green with the image built and smoked; the whole browser suite green
   against the local production host
4. The owner's setup (T035), the first release (T036), the live walk (T037)

### Incremental Delivery

1. US1 puts the site online. Do not release a second time before US2
2. US2 makes every later content change safe
3. US3 removes the owner from routine releases and adds the safety net
4. US4 is measured over weeks; its code is one workflow and possibly one line in 007's worker

### Where to push back

- If `docker build --network host` fails on GitHub's runners (T032), take the fallback; do not add
  a database server to the image build.
- If Neon refuses `pg_read_all_data` (T035), use the project role for backups and say so in
  `docs/DEPLOYMENT.md`; do not give GitHub the application's own credentials instead.
- If the production host breaks a browser spec (T034), fix the host, not the spec: the spec passes
  against the development server, so the host is what differs.

---

## Notes

- `[P]` means a different file and no dependency on an unfinished task
- Commit after each task or logical group; the branch is squashed on merge
- No migration in this feature. If one seems needed, the design has drifted from data-model.md
- Never commit a real secret, token, connection string or the `.env.production-audio` file; the
  only committed env file is `.devcontainer/local-production.env`, with development values
- 007 and 008 add migrations and touch `Program.cs`; whichever merges after this feature rebases onto
  its restructured start-up (T011) and its widened `noindex` middleware (T017)

## Phase 8: Convergence

- [x] T072 Set `Feedback__Recipient` in production now that 007 is on `main`: add it to the `fly secrets set` command in `docs/DEPLOYMENT.md` step 6 (with a line saying it is optional, and that without it feedback is stored and never mailed), add `Feedback__Recipient=feedback@vox-lib.local` to `.devcontainer/local-production.env` so the local production run mails feedback to Mailpit, and remove "(only once 007 is merged)" from the `Feedback__Recipient` row of [contracts/configuration.md](./contracts/configuration.md) per FR-016, FR-044 (partial)
- [x] T073 Correct `docs/ARCHITECTURE.md` "Feedback": `FeedbackDeliveryWorker` makes its first pass at start and then once a minute (T060) per FR-038 (partial)
