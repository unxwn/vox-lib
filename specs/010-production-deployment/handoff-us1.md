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
