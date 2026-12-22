# vox-lib

An audiobook library website, built to become a production product: prefer designs that survive
growth, test behaviour, and take the sound approach when a hack costs about the same.
ASP.NET Core minimal APIs (.NET 10) + React 19 on React Router 8 (framework mode, Vite).
Everything runs inside the Dev Container in `.devcontainer/`.

## Layout

- `backend/VoxLib.slnx`: the solution, in the XML `.slnx` format (not `.sln`).
- `backend/src/`: `VoxLib.Model` (domain types and interfaces, references nothing),
  `VoxLib.Orchestrator` (use cases), `VoxLib.Dal` (EF Core, migrations, `Seed/`),
  `VoxLib.Platform` (mail and S3 adapters), `VoxLib.Api` (host). Each area's endpoints live in its
  folder in `VoxLib.Api` and are mapped from `Program.cs` by `Map<Area>Endpoints()`; keep domain
  logic out of the handlers.
- `backend/tests/VoxLib.Api.Tests/`: xunit + `WebApplicationFactory<Program>` over HTTP. Prefer
  these to mock-heavy unit tests. `public partial class Program;` at the end of `Program.cs` exists
  for them; do not delete it.
- `frontend/`: the site, a pnpm workspace package. **Its gotchas are in `frontend/CLAUDE.md`.**
- `specs/NNN-*/`: spec-kit features; `.specify/memory/constitution.md` holds the principles.
  `docs/ARCHITECTURE.md` records stack decisions, `docs/BACKLOG.md` deferred work.
- `Dockerfile`, `fly.toml`: one production image (API + built frontend) on Fly.io.
  `docs/DEPLOYMENT.md` covers accounts, secrets, releasing, rollback and costs.

## Commands

From the repo root, with **pnpm**:

```bash
pnpm dev              # API (:5080, dotnet watch) + web (:5173); or pnpm api / pnpm web
pnpm build            # dotnet build + frontend build; the prerender needs the API up on :5080
pnpm lint             # oxlint + design-token check
pnpm lint:cs          # dotnet format --verify-no-changes
pnpm format           # prettier --write .
dotnet test backend/VoxLib.slnx
pnpm --filter frontend test:unit                      # node --test, pure modules
pnpm test:a11y:built                                  # whole browser suite on the built site, ~6 min
pnpm --filter frontend exec playwright test <files>   # a subset against pnpm dev
pnpm --filter frontend gen:api-types                  # src/api/schema.d.ts from the running API
scripts/worktree.sh <branch> <slot 1-9>               # a worktree that runs beside this one
```

`pnpm --filter frontend test:a11y -- <files>` runs the whole suite, not the files.

## Parallel work

Several sessions and agents can work at once, each in its own worktree.

- **A new line of work starts with `scripts/worktree.sh <branch> <slot 1-9>`.** It creates
  `.worktrees/<branch>` from a fresh `origin/main` (local `main` is often behind), with no upstream,
  installs dependencies and writes a gitignored `.env.worktree`: slot n serves the API on 508n,
  the web on 5173+n, and uses the database `voxlib_wt<n>`, which the API creates and migrates on
  its first start, with a confirmed account to sign in to (`DevAccount` in
  `appsettings.Development.json`). The main checkout is slot 0: 5080, 5173, `voxlib`. Every port in this file is
  slot 0's; in a worktree read them as its own. `grep -H SLOT .worktrees/*/.env.worktree` shows
  who holds which slot, and the script refuses a taken one.
- **Worktrees live in `.worktrees/` and nowhere else.** `/workspaces` and `/home/vscode` are wiped
  on a rebuild, taking uncommitted work with them.
- **An agent that works in a worktree is given its path and runs every command from it.** Do not
  use the Agent tool's `isolation: "worktree"` for work that starts servers or runs the browser
  suite: that worktree has no slot, no `.env.worktree` and no `node_modules`, so its `pnpm dev`
  fails to bind or, worse, its specs reach slot 0's servers and test another branch's code.
- **A new spec takes its number from every branch, not from its own checkout.** spec-kit counts
  `specs/` in the current tree, so a worktree from `main` reuses a number an unmerged branch already
  holds. Find the highest with
  `git log --all --name-only --format= -- specs | grep -o '^specs/[0-9]\{3\}' | sort -u | tail -1`
  and pass the next one to `create-new-feature.sh --number`.
- **Separate databases keep branches apart; the rest is shared.** A migration, or `CatalogueSync`
  withdrawing another run's fixture books, stays in its own slot. Object storage, Mailpit and the
  pnpm store are shared, and backend tests make their own `voxlib_test_*` databases. Two migrations
  on two branches still meet in the model snapshot at merge time (see Backend gotchas).
- **Remove a worktree** with `git worktree remove .worktrees/<name>` and
  `psql postgresql://voxlib:voxlib@localhost:5432/postgres -c 'DROP DATABASE voxlib_wt<n>'`.

## Conventions

- The frontend calls the API at relative `/api/...` paths, proxied by Vite; never hardcode
  `http://localhost:5080`. Browser routes live under `/api/`; `/health` stays at the root.
- The frontend lints with oxlint (`frontend/.oxlintrc.json`), not ESLint.

## Environment gotchas

- **Only `/workspaces/vox-lib` and the named volumes survive a container rebuild.** `/home/vscode`
  and `/workspaces` itself are overlayfs. That is why `post-create.sh` re-applies the pnpm
  `store-dir`, and why the store is `/workspaces/vox-lib/.pnpm-store`: it must share a filesystem
  with `node_modules` for hardlinks, so neither a volume nor `/workspaces/<x>` will do.
- **Killing dev servers:** use a self-excluding pattern (`pgrep -f 'Vox[L]ib'`), kill by PID, and
  never in the same command that starts `pnpm dev` (the pattern matches that shell). Then check
  port 5080 is free: a stale `dotnet watch` keeps answering `/health` with old code, which looks
  like new endpoints missing.
- **Starting `pnpm dev` for a browser run:** detach it (`setsid nohup ... > log 2>&1 < /dev/null &`)
  and never pipe that script, or the command never returns. Wait for `curl -s localhost:5080/health`
  before touching :5173: a render that hits a down API is replayed by Vite as an error overlay to
  the first browser. Then warm the web server with one visit.
- **`dotnet ef`** needs `dotnet tool restore`, and runs with `--project backend/src/VoxLib.Dal` and
  no `--startup-project` (`VoxLibDbContextFactory` makes the DAL its own startup).
- **`pnpm install` without a TTY** can abort with `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`.
  Prefix `CI=true`, plus `--no-frozen-lockfile` when a manifest changed.
- **Prettier owns every `.md`, tables included.** After editing a table cell, run
  `pnpm exec prettier --write <file>` or `format:check` fails.
- **Dev services share one network namespace** (`network_mode: service:db` in
  `.devcontainer/docker-compose.yml`); a new service needs the same or the API cannot reach it.
  Mailpit: http://localhost:8025. SeaweedFS (S3-compatible; MinIO's community edition is
  archived): S3 on :9000, filer browser on :8888, buckets made by the `storage-setup` sidecar.
- **Nothing in CI builds the dev container**, so check a `devcontainers` feature bump by comparing
  its options across versions:

  ```bash
  TOKEN=$(curl -s "https://ghcr.io/token?scope=repository:devcontainers/features/node:pull&service=ghcr.io" | jq -r .token)
  curl -s -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.oci.image.manifest.v1+json" \
    https://ghcr.io/v2/devcontainers/features/node/manifests/2.1.0 \
    | jq -r '.annotations["dev.containers.metadata"]' | jq .options
  ```

## Backend gotchas

- **The audio bucket is private only because `.devcontainer/seaweedfs-s3.json` gives `anonymous`
  `Read:vox-lib-covers`, not a bare `Read`.** Widening it makes every recording public and no test
  notices. A new public bucket gets its own `Read:<bucket>`. Check: an unsigned `curl` of a
  recording key answers 403.
- **AWSSDK.S3 presigns `https://` even for an `http://` endpoint.** `S3Bucket` sets `Protocol`
  from the configured `ServiceUrl`'s scheme; `RecordingAccessTests` pins it.
- **The catalogue is seeded from `VoxLib.Dal/Seed/`.** `content.md` is the readable source of
  `books.json` (edit both); a new person goes in `authors.json` first, or sync fails. The cover
  `EmbeddedResource` glob must stay `Seed\covers\*.webp`, or the source PNGs ship in the assembly.
  `recommendedPlace` in `books.json` (and `Радимо: N` in `content.md`) puts a book on the home
  page's «Радимо послухати» in that order; places are unique and start at 1, or sync refuses the
  source.
- **`CatalogueSync` makes the database match the seed files on every Development start and every
  release.** Books and people match by slug: a book removed from the files goes to `Draft`, never
  deleted. Chapters match by position: reordering moves listeners' saved places, removing one
  deletes them. Browser fixtures insert books the files lack, so an API restart withdraws them.
- **The catalogue (4 books) is smaller than one page (`PageRequest.FixedPageSize = 20`).** Paging
  is proved only by `paging-fixture.ts`. **When it passes twenty books, change
  `frontend/src/routes/catalogue-page.tsx` from `clientLoader` back to `loader`**, or page two
  silently stops working without scripts. `frontend/tests/unit/catalogue-paging.test.ts` fails when
  that happens.
- **Migrations.** Each must run against the previous release's code (the release migrates while
  the old machine serves; a rollback runs old code on the new schema): add, backfill, switch, drop
  a release later. When `main` gains a migration while your branch has one, never merge the
  snapshot: delete your migration and its snapshot change, rebase, rerun `dotnet ef migrations add`.
  A dev database that applied the old id needs the table dropped and its `__EFMigrationsHistory`
  row deleted (`specs/008-personal-library/quickstart.md`).
- **Rate limits are in memory, per client address, and raised in development.**
  `RateLimit:RequestsPerClientWindow` (accounts, 100 / 15 min) and
  `RateLimit:FeedbackPerClientWindow` (10 / hour) are 100000 in `appsettings.Development.json`
  because the browser suite is one client. An API without those settings fails specs with a 429
  that looks like a broken flow. A restart resets them. `FeedbackRateLimitTests` needs one fixture
  per test.
- **`ReverseProxy:Mode` must be set behind any proxy**, or every visitor shares the proxy's rate
  limit. Production refuses to start without it; `X-Forwarded-For` is never read (`ClientAddress`).
- **`POST /api/account/session` over a valid session answers 409 `already-signed-in`** (prevents
  session fixation). The frontend signs out and retries.
- **A 401 from authorization skips endpoint filters**, so `no-store` for `/api/account` 401s is set
  in `OnRedirectToLogin` in `Program.cs`. A new filter that must hold on a 401 goes there too.
- **Production must set `Feedback:Recipient`**, or messages wait `Pending` forever while the visitor
  sees a confirmation (one startup warning is the only sign). `FeedbackDeliveryWorker` retries and
  deletes after 90 days. Test fixtures not about delivery set
  `Feedback:DeliveryWorker:Enabled=false`; delivery tests drive `FeedbackDelivery.DeliverDueAsync`.
- **A scheduled `BackgroundService` does its first pass before its first wait.** The machine stops
  when idle and the hourly wake keeps it up five minutes, so a late first tick may never fire.
- **Production serves the frontend from `Site:Root`, and `.data` must stay `text/x-script`**, or
  every in-site navigation fails while full loads work (`SiteHostingTests`).
- **`frontend/site-rules.ts` is the one table of redirect and static-file rules.** The dev server
  installs it ahead of React Router's middleware (`frontend/vite/site-rules-plugin.ts`); production
  reads the built `site-rules.json` in `VoxLib.Api/Site/SiteRules.cs`. Both are tested against
  `frontend/tests/site-rules-cases.json`.
- **The image bakes the site origin, cover addresses and `hasRecording` into prerendered pages.**
  An origin change is configuration plus a Deploy rerun; a catalogue change needs a new image.

## Git workflow

- Trunk-based: `main` is always deployable, no `develop`. Short-lived branches `feature/`, `fix/`,
  `chore/`, `docs/`; rebase onto `main`, never merge it in.
- Every change goes through a PR, squash-merged, so the **PR title** must be a Conventional Commit.
  Fill in the sections `.github/pull_request_template.md` has now; do not copy an older PR.
- Conventional Commits: `type(scope): subject`, imperative, lowercase, no period. Types `feat` `fix`
  `refactor` `perf` `docs` `test` `build` `ci` `chore`; scopes `api`, `web`, `devcontainer`, `deps`.
- A change a listener notices adds a release at the top of `frontend/src/changelog/releases.ts` in
  the same PR: the next minor version (major only when the owner says so, then minor 0), the merge
  day's date (on the last rebase, correct the date if the merge slipped and renumber if another
  release reached `main` first), one or two plain Ukrainian sentences per
  change for listeners, no technology. Tooling, tests, docs and dependency bumps add nothing and
  keep the version. The footer shows the newest; `tests/unit/releases.test.ts` checks the list.

## CI and deploy

`.github/workflows/ci.yml` must be green to merge:

| Job                       | Steps                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `backend (build + test)`  | restore → `dotnet format --verify-no-changes` → build (Release) → `dotnet test`                                    |
| `frontend (lint + build)` | install → `format:check` → `lint` → `test:unit` → start API → `build` (prerenders from it) → build and smoke image |

- The `protect main` ruleset requires both jobs **by name** and an up-to-date branch. Renaming a
  job silently stops satisfying it; renaming the workflow `CI` also stops `deploy.yml`, which follows
  it by `workflow_run`. Every merge invalidates other open PRs, so group dependency PRs into one.
- `deploy.yml` builds, deploys to Fly.io and checks the live site; run by hand with a `revision`
  it is the rollback. `backup.yml` copies the database daily, `wake.yml` starts the site hourly.
- Local equivalent: `pnpm lint:cs && dotnet test backend/VoxLib.slnx && pnpm format:check && pnpm lint && pnpm build`.
