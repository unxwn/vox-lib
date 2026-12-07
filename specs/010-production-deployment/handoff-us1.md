# Handoff: User Story 1 code (T001 to T034)

Written 2026-12-07 for whoever takes User Story 2 or the owner's setup next.

## Done

Phases 1 and 2 and the code of phase 3 of `tasks.md`, T001 to T034 including T029a, all ticked. Not
done, deliberately: T035, T036 (the owner's) and T037 (the live walk), still unticked.

- The image: `Dockerfile`, `.dockerignore`, `fly.toml` (app name is still the placeholder
  `REPLACE-WITH-THE-APP-NAME`), a `docker` entry in `dependabot.yml`, workstation GC in the csproj.
- The binary: `Hosting/` (`ProductionSettings`, `StartupChecks`, `StartupRefused`, `ClientAddress`,
  `SecurityHeaders`, `RequestLog`), `Site/` (`SiteOptions`, `SiteRules`, `SiteHosting`), `Commands/ReleaseCommand`,
  `RecordingCheck` in the DAL, `Program.cs` restructured around `PrepareAsync`, `/health` with `revision`.
- The frontend: `write-site-rules.mjs`, the absolute `Sitemap:` line, `site-rules-cases.json` and
  `site-rules.test.ts`, `production-host.spec.ts`.
- Workflows: `deploy.yml` (manual only, `build image` and `deploy` jobs), and the image build and smoke
  steps in the `frontend (lint + build)` job of `ci.yml`.
- Tests: backend 395 pass, frontend unit 149 pass. Browser suite against the local production host:
  697 pass, five specs cannot run there (listed in `quickstart.md`, "The production host, locally").

**The Dockerfile and the workflows were never run.** The dev container has no Docker. The first proof is
CI on the pull request (the image build and smoke steps), then the first manual Deploy run. Check
`docker build --network host` on the runner first: research R2 has the fallback.

## Deviations from the tasks, and why

1. **`CoverSeeder.SeedAsync` gained a `failOnStorageError` parameter now, not in T045.** T030 requires
   exit 5 when cover storage refuses a write, and the existing seeder swallows that failure. The release
   passes `true`; development start-up still swallows it.
2. **`App:BaseAddress` and `Smtp:FromAddress` were removed from `appsettings.json`.** Their committed
   defaults (localhost, an `.example` address) are non-empty, so `ProductionSettings` could never have
   noticed a production that forgot them, and it would have mailed localhost links. Development has
   both in `appsettings.Development.json`, and `Program.cs` falls back for the base address.
3. **`AllowedHosts=*` counts as not set** in `ProductionSettings`, for the same reason: it is the
   committed default.
4. **`media-src` is `'none'` when `Audio:ServiceUrl` is empty** instead of being omitted (omitting it falls
   back to `default-src 'self'`, which would allow site-origin media).
5. **`Program.cs` verbs: only `release` exists, and any other bare word exits 1** ("Unknown command"). A typo
   in the platform's release command must not start a server. `upload-recordings` (T046) must add itself to
   `PrepareAsync`.
6. **`DOTNET_gcServer=0` is not set in the image**, although `contracts/configuration.md` lists it: the csproj
   already writes `System.GC.Server=false` into `runtimeconfig.json`.
7. **`AccountHeaderTests.The_catalogue_is_still_indexable` was inverted.** It asserted `/api/books` has no
   `X-Robots-Tag`, which is exactly what widening the rule to all of `/api/` (T017, research R9) changes.
8. **`SaveToggle.tsx` strips a trailing slash** from the `returnTo` it builds. The prerender renders a
   book page at `/books/x/`, hydration does not repair a differing attribute, so the live link said
   `returnTo=/books/x/`. Found by `save-toggle.spec.ts` against the production host. `Player.tsx` builds
   the same kind of link but is not prerendered, so it is unaffected.
9. **`sharing.spec.ts` accepts an absolute `Sitemap:` line** (the development server serves the committed
   relative one, the production host the built absolute one).
10. **Logging**: `AddSimpleConsole(SingleLine = true)` applies in every environment, not only production.

## Surprises

- `UseHttpsRedirection` could not have looped forever as the plan says: with no https port known it only
  logs "Failed to determine the https port" and passes the request on. `ClientAddress` is still needed
  (HSTS, the antiforgery cookie's `Secure`, the rate limit). The "no redirect" test therefore asserts the
  status, not a loop.
- **`dotnet VoxLib.Api.dll` reads `appsettings.json` from the working directory.** Started from the
  repository root it silently misses the committed settings. The image's `WORKDIR /app` is right; the
  quickstart's local run now `cd`s into the publish directory.
- `ExceptionHandler` clears the response, so `SecurityHeaders` writes in `OnStarting`, as the `noindex`
  middleware already did.
- `WebApplicationFactory` over a `Program` that returns early does not hang: the factory throws, and
  `ProductionHost.StartAsync` reads the exit code from the critical log line
  (`Refusing to start, exit code N`).
- `.gitignore` has `.dev-recordings/`, which does not match a symlink. In this worktree
  `.dev-recordings` is a symlink to the main checkout's (the browser suite needs it) and shows as
  untracked. Do not commit it.
- Browser specs that insert books and expect to see them cannot run against a prerendered host; see the
  quickstart. The `tests/prerender` specs compare the build with the live API and fail when another run's
  fixtures are in the database at that moment, in development as well.
- The shared development database is used by the 5090 host and by the other agent's servers, so
  fixtures from either run can appear in the other's results.

## Starting the local production host (no Docker, without touching 5080 or 5173)

The quickstart's `pkill -f 'Vox[L]ib'` would kill other people's development servers. Do this instead:

```bash
# from the repository root, with an API answering on :5080 for the prerender (read only)
VOXLIB_SITE_ORIGIN=http://localhost:5090 pnpm --filter frontend build
dotnet publish backend/src/VoxLib.Api -c Release -o /tmp/voxlib-prod
set -a; . .devcontainer/local-production.env; set +a
ROOT=$PWD
(cd /tmp/voxlib-prod && ASPNETCORE_URLS=http://localhost:5090 Site__Root=$ROOT/frontend/build/client \
  setsid nohup dotnet VoxLib.Api.dll > /tmp/voxlib-prod.log 2>&1 < /dev/null & echo $! > /tmp/voxlib-prod.pid)
until curl -sf localhost:5090/health; do sleep 1; done
VOXLIB_WEB_ORIGIN=http://localhost:5090 pnpm --filter frontend test:a11y
kill $(cat /tmp/voxlib-prod.pid)
```

The browser suite needs `.dev-recordings` at the repository root and Mailpit, SeaweedFS and PostgreSQL
running. Rebuild the frontend after any change to it: the host serves the files, not the source.

## Deviations in the second pass (phases 4 to 7)

Written by the agent that did T038 to T051, T054, T055, T059 and T063 to T070. Nothing above is renamed.

### Phase 4 (catalogue synchronisation, covers, recordings tool)

1. **`CatalogueSource` carries the books and the people only.** The cover resource names are read by
   `CatalogueSource.EmbeddedCovers()`, a static method, because a cover list on the record would have no
   reader other than `CoverSeeder`, which reads the assembly anyway.
2. **`ReleaseCommand.RunAsync` gained an optional `CatalogueSource? source` parameter** (before the
   cancellation token) so T051 can hand it a source the committed files could never be. Release output now
   reads `release: Catalogue synchronised: ...` and `release: covers stored: N, unchanged: M`; the old
   `catalogue ready` and `covers stored` lines are gone. Exit 4 prints every problem, one line each.
3. **`CoverSeeder.SeedAsync` returns a `Result(Stored, Unchanged)`** so the release can print its line.
4. **The recording keys of a book the source no longer lists are nulled when another chapter claims the
   key.** The task names only chapters being swapped or removed; a withdrawn book keeps its chapters, so a
   key moving from it to a new book would have hit the unique index. `CatalogueSyncTests` covers it.
5. **`upload-recordings` writes every key back into `books.json` even when an upload failed** (it then
   exits 1). A rerun finds the object missing under that key and uploads it again, instead of minting a second
   key. It takes `--replace` last: the host's command-line configuration provider would otherwise read the
   next word as the switch's value.
6. **T052 not done** (it restarts the development API on 5080, owned by another agent). Proved instead by the
   backend tests, and by starting the API once on port 5090 against the shared development database in
   Development mode, which logged `books 0 added, 0 updated, 0 withdrawn, 4 unchanged; people 0 added, 0
   updated, 4 unchanged` and re-stored the covers with their digest (checked with `curl -I` on the
   development bucket: `Cache-Control: public, max-age=86400` and `X-Amz-Meta-sha256` present). Nothing in
   the database changed. The process was stopped by its pid.
7. **No test of the `Cache-Control` header on a cover.** The in-memory `ICoverStorage` cannot see it, and
   the backend CI job has no object storage. The 5090 run above is the only proof so far.

### Phases 5 to 7

8. **The previous pass's `ReleaseCommandTests.cs` was never committed.** `.gitignore` has `[Rr]elease/`
   (build output), which also matched the test directory `backend/tests/VoxLib.Api.Tests/Release/`, so
   `git status` never showed it. CI would have run without those tests. A negation for that one path is
   now in `.gitignore` and the directory is committed.
9. **`deploy.yml` computes the image name in the `deploy` job as well as in `build`**, from the same
   `REVISION`, because a rollback runs `deploy` with no `build` before it. The `build` job's `image` output
   is gone. `verify` compares `/health` with `REVISION`.
10. **`backup.yml` and `wake.yml` run on `ubuntu-latest`.** The dump and the readability check run in
    `postgres:18` through `docker run`, and the upload uses the runner's AWS CLI with the two settings R2
    needs (`AWS_REQUEST_CHECKSUM_CALCULATION` and `AWS_RESPONSE_CHECKSUM_VALIDATION` set to
    `when_required`). A job `container:` would have needed the CLI installed on every run. Neither
    workflow, nor `deploy.yml`, has run: only a runner can prove them.
11. **T060, T061, T062, T071 and the drills T056 to T058 are not done**, as the caller scoped. T067's
    `manual-verification.md` has a section for each, and states that this branch has no
    `BackgroundService`.
12. **`docs/DEPLOYMENT.md` differs from `owner-guide.md`** in: the placeholder app name in `fly.toml` is
    replaced in a pull request in step 8, which now also starts Deploy by itself on merge; the upload tool's
    closing line and flags; all fifteen settings required with `AllowedHosts=*` counting as empty; a table
    of the release's exit codes; the cost table. The guide in `specs/` is left as it was.
