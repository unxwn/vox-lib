# Implementation Plan: Production Deployment

**Branch**: `feature/production-deployment` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/010-production-deployment/spec.md`

## Summary

Put vox-lib on the internet as one container: the ASP.NET Core API, now also serving the built
frontend, on one Fly.io machine in Frankfurt that stops when idle; PostgreSQL on Neon's free plan;
covers and recordings on Cloudflare R2 through the adapters that already exist; mail through Brevo.
A multi-stage `Dockerfile` builds the API and the frontend, whose catalogue pages are prerendered
against an ephemeral database seeded from the repository, into a chiseled runtime image. A new
`Deploy` workflow runs after CI is green on `main`, pushes the image to GitHub's registry and
deploys it; the platform runs a `release` verb of the same binary first, which checks configuration,
applies migrations, synchronises the catalogue from the repository, stores changed covers and
verifies every declared recording, and abandons the release on any failure. `Wake` starts the site
hourly and holds it for five minutes; `Backup` copies the database to private R2 daily. The owner
does the one-time setup from a step-by-step guide.

Six things found in Phase 0 shape the plan more than the requirement list does.

**Today's production branch would redirect forever.** `UseHttpsRedirection` runs outside
Development, and behind a TLS-terminating proxy every request arrives as HTTP. With no forwarded
scheme the site would answer every request with a redirect to itself. The same blindness puts every
visitor in one rate limit budget. One small middleware (`ClientAddress`) fixes both, trusting the
platform's `Fly-Client-IP` and, after the domain move, Cloudflare's header only from Cloudflare's
own ranges (research R6).

**The build bakes production facts into the pages.** Site origin, cover addresses and
`hasRecording` are all in the prerendered HTML. So the image is built per environment, the domain
move is configuration plus a rebuild (FR-005 asks for no file change, not no rebuild), and the
release must refuse to go live when the repository declares a recording storage lacks, or the pages
would say «Можна слухати» for a book that cannot play (R3, R13).

**React Router's route data would 404 on the production host.** Every in-site navigation fetches
`<path>.data`, served as `text/x-script`; ASP.NET Core refuses unknown extensions. Full page loads
would work and every click inside the site would fail (R4).

**The seeder's guard is exactly backwards for production.** It writes only into an empty catalogue.
`CatalogueSync` replaces it everywhere: books and people matched by slug, chapters by position and
updated in place so listening positions survive, absent books withdrawn rather than deleted, all in
one transaction after validating the whole source. Development gets it on every start, which
retires 005's one-time reseed (R11).

**Background work and an idle machine.** The platform stops the machine after several idle minutes
and its health checks do not count as traffic. The wake holds the site for five minutes, and a
`BackgroundService` must do its first pass before its first wait. 007's worker, on its own branch,
waits a minute first; whichever of the two features merges second changes that (R18).

**The real ceiling is the database's free compute, not the hosting bill.** Idle and light months
cost one or two dollars. But an always-running machine with per-minute database work would use 182
of the free plan's 100 compute hours, so the later "always on" step needs a paid database plan or
less frequent work (R20). The guide says so where the owner will make that change.

Decisions the owner may want to look at before tasks:

- Brevo, because it is the only free candidate that mails arbitrary recipients before the site owns
  a domain (R15).
- Covers from R2's rate-limited development address until the domain exists (R12).
- No CDN until the domain exists, because a CDN cannot front `fly.dev` (spec clarifications).
- A book removed from the repository is withdrawn, never deleted (R11).
- The release refuses to go live when a declared recording is missing (R13).
- The content policy allows inline scripts, because React Router writes them into every
  prerendered page; everything else in it is strict (R8).
- Images on GitHub's registry, public, so rollback never depends on the platform keeping old images
  (R16).

## Technical Context

**Language/Version**: C# on .NET 10 for `backend/`; TypeScript 7.0 on Node 24 for `frontend/`;
YAML for workflows; a `Dockerfile` and `fly.toml`.

**Primary Dependencies**: No new package on either side. ASP.NET Core's own response compression,
HSTS and static file serving; EF Core 10 migrations; `AWSSDK.S3` through the existing adapters;
MailKit unchanged. Images: `mcr.microsoft.com/dotnet/sdk:10.0`, `node:24`,
`mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-extra`. Tools: `flyctl` (in the workflow and
on the owner's machine), `ffprobe` (in the dev container since 005), `pg_dump` 18 (in the backup
workflow's container).

**Storage**: No migration. Withdrawal reuses `PublicationState.Draft`. Cover objects gain a
`sha256` metadata entry and a one-day cache lifetime. Production database on Neon (Frankfurt,
direct endpoint); buckets `vox-lib-covers` (public through its development address),
`vox-lib-audio` (private), `vox-lib-backups` (private, 30-day lifecycle) on R2; images on
`ghcr.io`.

**Testing**: xunit with `WebApplicationFactory<Program>` and real PostgreSQL for the synchronisation,
its validation, the release verb's exit codes, the production host (resolution, headers, caching,
compression, indexing), site rules parity over the shared case file, client address modes, the
production start checks, the request log, the upload tool and `/health`'s revision. Node's test runner for `site-rules.test.ts` over
the same case file. Playwright: the whole existing suite plus `production-host.spec.ts` against the
published API in Production mode, run locally. CI builds and smokes the image. Manual: the first
release, cold start timings, the forged header on the live site, the rollback and restore drills.

**Target Platform**: One Fly.io machine, `shared-cpu-1x`, 512 MB, region `fra`, Linux x64, behind
the platform's proxy (TLS termination, auto stop and start). Later, behind Cloudflare.

**Project Type**: Web application, `backend/` and `frontend/`, now with deployment files at the root
and in `.github/workflows/`.

**Performance Goals**: First page from a stopped machine within 10 s (SC-001): machine boot plus
.NET start plus one pending-migrations query on a database that may itself be resuming. Warm
catalogue pages within 1 s; they are files. Release under 20 minutes from merge (SC-002), of which
the image build is most.

**Constraints**: No secret in the repository or the image (FR-012). No audio byte through the API
and no change to signing (Principle III). Every app route `noindex` by header (Principle IV). One
origin, relative `/api/` paths, nothing hardcoded (Principle V). Every schema change compatible with
the previous release (FR-020). No new interface, copy or visual change. Free tiers at idle and light
use (SC-011).

**Scale/Scope**: One instance, one region, a handful of listeners at first. In the repository: one
`Dockerfile`, `.dockerignore`, `fly.toml`, three new workflows and one changed, about eight new C#
files in `VoxLib.Api` (`Site/`, `Hosting/`, `Commands/`), the seeder rewritten as a synchronisation
with a source abstraction, one storage interface method changed, two frontend scripts, one case
file, twelve new backend test classes and one browser spec. Documentation: `docs/DEPLOYMENT.md`
from the owner guide, `docs/ARCHITECTURE.md`, `CLAUDE.md`, `docs/BACKLOG.md`.

No unresolved unknowns remain. Phase 0 is recorded in [research.md](./research.md).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluated against the six gates in `.specify/memory/constitution.md`.

**1. Accessibility.** PASS. No screen, control or copy changes. The risk this feature brings is
indirect: a host that serves the build differently from the development server (a content policy
that blocks hydration, a missing content type that breaks in-site navigation, a fallback that
answers with the wrong document) would break every screen for everyone, screen reader users
included. SC-009 answers it by running the existing accessibility suite, unchanged, against the
production host, plus a walk that fails on any content policy violation.

**2. Dependency rule.** PASS. `VoxLib.Model` gains nothing but one changed method on
`ICoverStorage` (`ExistsAsync` becomes `StoredDigestAsync`). `CatalogueSync` and
`CatalogueSource` stay in `VoxLib.Dal/Seed/`, where the seeder is; the cover digest logic is in
`VoxLib.Platform`. The host, the security headers, the client address and the command verbs are
hosting concerns and live in `VoxLib.Api` under `Site/`, `Hosting/` and `Commands/`; the verbs name
`.Dal` and `.Platform` types only through `Program.cs`, which remains the composition root. No
endpoint handler gains logic.

**3. Audio and access.** PASS. Nothing moves audio bytes through the API: the host serves the
frontend's files only, and `media-src` in the content policy names the storage origin and not the
site's own (R8). Signed addresses keep their 15-minute life. The running site's audio token can
only read (R13); the only write path is the owner's upload tool, on the owner's machine. The audio
bucket has no public address. No service worker is added. Request logs drop query strings, and
audio addresses never pass through the API to be logged.

**4. HTTP.** PASS. No new resource. `/health` stays at the root and gains a `revision` field.
Every `/api/` response now carries `noindex`, which generalises today's `/api/account` rule. The
frontend still calls relative paths; in production they reach the same origin directly, as the
Vite proxy simulates in development.

**5. Tests.** PASS. Every requirement names its proof in [quickstart.md](./quickstart.md)'s table,
and the test list under Project Structure. The parts that cannot run in CI (the platform, the real
providers) have drills in the quickstart and are named in the tasks as manual.

**6. Abstractions.** PASS. Nothing from Principle VII's deferred list. `CatalogueSource` exists so
tests can feed the synchronisation a catalogue other than the embedded one; it has one production
implementation and is the seam the tests need, not a pattern. Command verbs are a `switch` at the
top of `Program.cs`, not a framework.

### Post-design re-check

All six gates still pass. Four places where the design reads a requirement rather than satisfying
its words literally, recorded so `/speckit-analyze` and the reviewer meet them as decisions:

**FR-005 "configuration only" and the rebuild.** The pages carry the site origin and cover
addresses, so a domain move is configuration followed by a re-run of Deploy. No file changes, which
is what SC-007 measures.

**FR-007 and `'unsafe-inline'`.** The policy restricts every origin but allows inline scripts,
because the static build has no way to issue a nonce and its inline scripts differ per page (R8). A
hash-based policy is backlog.

**FR-037 "several minutes".** The platform does not document its idle threshold. The wake holds five
minutes and the measurement is the platform's, recorded in the quickstart.

**FR-016 before a domain.** Mail is delivered, but from Brevo's authenticated sender domain on the
owner's behalf rather than from a site address, until the domain is authenticated (R15).

## Project Structure

### Documentation (this feature)

```text
specs/010-production-deployment/
├── spec.md
├── plan.md                    # this file
├── research.md                # R1 to R22
├── data-model.md              # sync mapping, cover objects, site rules file, release identity, backups
├── quickstart.md              # local production host, live checks, drills, SC table, cost table
├── owner-guide.md             # the one-time setup and recurring tasks, for docs/DEPLOYMENT.md
├── contracts/
│   ├── hosting.md             # resolution order, headers, caching, indexing, client address, health
│   ├── commands.md            # release and upload-recordings verbs, startup per environment
│   ├── configuration.md       # every setting, where it lives, what the domain move changes
│   └── workflows.md           # ci, deploy, wake, backup
├── checklists/requirements.md
└── tasks.md                   # /speckit-tasks
```

### Source Code (repository root)

```text
Dockerfile                                        # new: api-build, web-build, runtime
.dockerignore                                     # new
fly.toml                                          # new
.devcontainer/local-production.env                # new: Production against the dev services
.github/
├── workflows/ci.yml                              # + image build and smoke in the frontend job
├── workflows/deploy.yml                          # new
├── workflows/wake.yml                            # new
├── workflows/backup.yml                          # new
└── dependabot.yml                                # + docker ecosystem

backend/src/
├── VoxLib.Model/Storage/ICoverStorage.cs         # ExistsAsync becomes StoredDigestAsync
├── VoxLib.Platform/Storage/
│   ├── S3Bucket.cs                               # + metadata read and write
│   └── S3CoverStorage.cs                         # digest, one-day Cache-Control
├── VoxLib.Dal/Seed/
│   ├── CatalogueSource.cs                        # new: books, people, covers; Embedded()
│   ├── CatalogueSync.cs                          # replaces CatalogueSeeder.cs
│   ├── CatalogueInvalid.cs                       # new: every validation problem at once
│   ├── SyncReport.cs                             # new
│   ├── CoverSeeder.cs                            # digest comparison
│   └── RecordingCheck.cs                         # new: every declared key present
└── VoxLib.Api/
    ├── Program.cs                                # verbs, environment-specific startup, pipeline
    ├── Commands/
    │   ├── ReleaseCommand.cs                     # new
    │   └── UploadRecordingsCommand.cs            # new
    ├── Hosting/
    │   ├── ClientAddress.cs                      # new: Fly-Client-IP, Cloudflare ranges
    │   ├── SecurityHeaders.cs                    # new: headers and the content policy
    │   ├── ProductionSettings.cs                 # new: required settings
    │   └── StartupChecks.cs                      # new: pending migrations in Production
    ├── Site/
    │   ├── SiteOptions.cs                        # new
    │   ├── SiteRules.cs                          # new: loads site-rules.json, looksLikeAFile
    │   └── SiteHosting.cs                        # new: the resolution order, caching, compression
    ├── appsettings.json                          # + ReverseProxy, Hsts
    └── VoxLib.Api.csproj                         # ServerGarbageCollector false

backend/tests/VoxLib.Api.Tests/
├── Catalogue/CatalogueSyncTests.cs               # new; replaces StaleCatalogueWarningTests.cs
├── Catalogue/CatalogueValidationTests.cs         # new
├── Catalogue/CatalogueSeedTests.cs               # through the sync
├── Catalogue/CoverSyncTests.cs                   # new: digest, unchanged, changed
├── Release/ReleaseCommandTests.cs                # new: exit codes 0, 2, 4, 5, 6
├── Release/UploadRecordingsCommandTests.cs       # new: count check, new keys, no silent replace
├── Hosting/SiteHostingTests.cs                   # new: contracts/hosting.md sections 2, 3
├── Hosting/SiteRulesParityTests.cs               # new: the shared case file
├── Hosting/SecurityHeaderTests.cs                # new: section 4, Production and Development
├── Hosting/IndexingTests.cs                      # new: section 5
├── Hosting/ClientAddressTests.cs                 # new: section 6
├── Hosting/ProductionStartupTests.cs             # new: section 8
├── Hosting/RequestLogTests.cs                    # new: no query strings or secrets in the log
├── HealthEndpointTests.cs                        # + revision
└── Infrastructure/TestSite/                      # new: a minimal build output for the host tests

frontend/
├── scripts/write-site-rules.mjs                  # new
├── scripts/write-sitemap.mjs                     # + absolute Sitemap line in robots.txt
├── package.json                                  # build runs write-site-rules
├── tests/site-rules-cases.json                   # new
├── tests/unit/site-rules.test.ts                 # new
└── tests/a11y/production-host.spec.ts            # new

docs/DEPLOYMENT.md                                # new, from owner-guide.md
docs/ARCHITECTURE.md                              # host, site rules in production, deployment section
docs/BACKLOG.md                                   # deferred items
CLAUDE.md                                         # gotchas and rules this feature creates
```

**Structure Decision**: The existing five-project backend and the existing frontend, unchanged in
shape. Everything about serving and protecting HTTP is in `VoxLib.Api`, split by concern into
`Site/` (what the frontend build is and how it is served), `Hosting/` (what every response and
every start must satisfy in production) and `Commands/` (the two verbs). The synchronisation stays
in `VoxLib.Dal/Seed/`, beside the data it reads. Deployment files sit at the repository root, where
`docker build .` and `fly deploy` expect them.

## Risks

- **`docker build --network host` on GitHub's runners.** Proved by the first task; the fallback
  (build the frontend on the runner, copy it in) produces the same image (R2).
- **`pg_read_all_data` on Neon.** If the grant is refused, the backup uses the project role, with
  more privilege than it needs; the guide says so.
- **The platform's idle threshold** is undocumented; measured, not assumed (FR-037).
- **The scheduled wake** can be late, and stops after 60 days without repository activity (R18).
- **r2.dev rate limits** are unpublished; light cover traffic only until the domain move (R12).
- **Mail before the domain** goes out under Brevo's sender domain and may land in spam more often;
  the guide's first check is a real registration (R15).
- **007 and 010 both touch `Program.cs`** and the `BackgroundService` start rule; whichever merges
  second rebases and applies FR-038 to 007's worker (T060).
- **The first release needs the real recordings uploaded** under the existing keys, or it refuses
  (R13); the guide orders it before the release.

## Complexity Tracking

No constitution violations. Two items recorded for visibility:

| Item                                     | Why it is needed                                                                                                                                                                         | Simpler alternative rejected because                                                                                            |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `CatalogueSource`, a seam over seed data | the synchronisation's rules can only be tested by feeding it catalogues that differ from the embedded one                                                                                | editing the embedded files per test is impossible; a second seeding path for tests would test something else                    |
| `ClientAddress`, a custom middleware     | the trust rule (one platform header, Cloudflare's header only from Cloudflare's ranges) is not expressible as `ForwardedHeadersOptions` without knowing the platform proxy's own address | trusting `X-Forwarded-For` is spoofable; reading `CF-Connecting-IP` unconditionally is spoofable by anyone who bypasses the CDN |
