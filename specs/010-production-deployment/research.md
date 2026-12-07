# Phase 0 Research: Production Deployment

**Feature**: `specs/010-production-deployment/` | **Date**: 2026-12-06

Every unknown in the plan's Technical Context is resolved below. Provider facts were checked against
the providers' own pages on 2026-12-06 and are dated, because they change; the guide repeats the
ones the owner will meet. Seven findings come from reading this repository rather than any
documentation, and they shape the design more than the provider choices do:

- **The production branch of `Program.cs` would redirect forever behind the platform's proxy.**
  `UseHttpsRedirection` runs outside Development. The proxy terminates TLS and forwards plain HTTP,
  so without forwarded-header handling every request looks like HTTP and is redirected to HTTPS,
  which the proxy again forwards as HTTP (R6).
- **Every visitor would share one rate limit budget.** The limiter partitions by
  `Connection.RemoteIpAddress`, which behind a proxy is the proxy. 007's research records the same
  caveat and leaves it to "the first production deployment", which is this one (R6).
- **The build bakes origins into the pages.** `og:url` and the sitemap come from
  `VOXLIB_SITE_ORIGIN`, and every cover address in a prerendered page comes from the build API's
  `Covers:PublicBaseUrl`. A production image is therefore built with production origins, and a
  domain move is a configuration change followed by a rebuild (R3).
- **The build bakes `hasRecording` into the pages too.** The catalogue cards say «Можна слухати»
  from the build database. If production's database disagreed (a recording declared but not
  uploaded), the generated pages would advertise audio the book page cannot play. That decides the
  recording rule in R13.
- **`robots.txt` advertises a relative sitemap.** `Sitemap: /sitemap.xml` is not a valid sitemap
  line; crawlers expect an absolute address. The build writes it from the configured origin (R4).
- **The static host must know `.data`.** React Router fetches `<path>.data` on every client
  navigation and answers it as `text/x-script` (`single-fetch.js` in `react-router` 8.5.3).
  ASP.NET Core's static file server refuses unknown extensions with `404`, which would break every
  in-site navigation to a catalogue page while full page loads kept working (R4).
- **Seed changes never reach an existing database, by design.** `CatalogueSeeder` returns early when
  any book exists. Production needs the opposite, and development benefits from the same change:
  005's one-time reseed and its startup warning become unnecessary (R11).

## R1. Platform shape: one machine in Frankfurt, stopped when idle

**Decision**: One Fly Machine, `shared-cpu-1x` with 512 MB, in `fra` (Frankfurt). `[http_service]`
with `auto_stop_machines = "stop"`, `auto_start_machines = true`, `min_machines_running = 0`,
`force_https = true`, and one HTTP check on `/health`. Workstation garbage collection.

**Rationale**:

- **Region.** The owner named Frankfurt or Warsaw. The platform's region list (docs.fly.io,
  checked 2026-12-06) has 17 regions; the European ones are `ams`, `arn`, `cdg`, `fra` and `lhr`.
  Warsaw is not among them. By distance Stockholm is about as close to Kyiv as Frankfurt, but
  Frankfurt is where Ukrainian networks interconnect with the rest of Europe (DE-CIX), and it is the
  only one of the five where the database provider has a region (`aws-eu-central-1`). Every API
  request makes at least one round trip to the database, so putting the application and the
  database in one city matters more than a few hundred kilometres to the visitor.
- **512 MB, not 256.** ASP.NET Core with EF Core, the S3 SDK and MailKit loaded sits around 120 to
  180 MB resident after start; 256 MB leaves no room for a burst of image requests or a catalogue
  sync in the release machine. 512 MB costs about 70% more per running hour, which at the hours this
  site runs is cents (R20). Workstation GC (`<ServerGarbageCollector>false</ServerGarbageCollector>`)
  keeps the heap small on one shared CPU, where server GC brings nothing.
- **`stop`, not `suspend`.** Suspend resumes faster, but a resumed process does not start again, so
  nothing that runs on start (the scheduled work's first pass, R18) would run on a wake; and it has
  platform caveats (memory size, no swap) that stop does not. A stopped machine boots the image
  again, and a few seconds of cold start is what the owner accepted.
- **Health checks do not keep it awake.** The platform runs them "against the service on the
  Machine over the app's private network", not through the proxy whose traffic decides idleness.

**Alternatives considered**: Two machines for zero-downtime releases (out of scope, and the
in-memory rate limiter would split). `suspend` (above). A larger machine (no need).

## R2. The image: three stages, chiseled runtime

**Decision**: A multi-stage `Dockerfile` at the repository root with a `.dockerignore`:

1. **`api-build`** on `mcr.microsoft.com/dotnet/sdk:10.0`: restore and `dotnet publish
   backend/src/VoxLib.Api -c Release -o /out`.
2. **`web-build`** on `node:24`: `corepack` pnpm at the version `package.json` pins,
   `pnpm install --frozen-lockfile`, then `pnpm --filter frontend build`, which prerenders by
   reading the API at `VOXLIB_API_ORIGIN` (R3). Build arguments: `VOXLIB_API_ORIGIN`,
   `VOXLIB_SITE_ORIGIN`.
3. **`runtime`** on `mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled-extra`: copies `/out` to
   `/app` and `frontend/build/client` to `/app/site`, sets `Site__Root=/app/site` and
   `SOURCE_REVISION` from a build argument, runs as the image's non-root user on port 8080,
   `ENTRYPOINT ["dotnet", "VoxLib.Api.dll"]`.

**Rationale**: The chiseled images are distroless (no shell, no package manager, non-root by
default), which is most of the attack surface removed for free. The `-extra` variant is required,
not optional: it carries ICU and tzdata. The plain chiseled image runs in invariant globalization
mode, which would change culture-sensitive string handling in a Ukrainian-language application, and
007 already notes that a Kyiv time needs the time zone database. With no shell, the release step is
the same `dotnet VoxLib.Api.dll` with a verb (R10): the platform's `release_command` "replaces
`CMD` in the temporary Machine" and "`ENTRYPOINT` always runs", so `release_command = "release"`
runs `dotnet VoxLib.Api.dll release`.

The revision is a build argument rather than something the application discovers, because the
image has no `.git` and should not.

**The prerender needs a running API during `docker build`.** The `web-build` stage reaches it
through the host network (`docker build --network host`), where the deployment workflow has
started PostgreSQL and the API exactly as the CI `frontend` job does today. The first task proves
this on a GitHub runner. **Fallback, if it does not work there**: build the frontend on the runner
and have the `runtime` stage `COPY` it from the build context, dropping the `web-build` stage. The
image is identical either way; only where the frontend is built moves.

**Alternatives considered**: A stage that installs PostgreSQL and starts its own API so that
`docker build` needs nothing running (self-contained, but a database server inside an image build
duplicates what CI already does and doubles the ways the prerender can differ). The platform's
remote builder (cannot reach an API on the runner). Alpine runtime (musl and ICU packaging add risk
for no gain over chiseled).

## R3. Prerendering against an ephemeral database, with production origins

**Decision**: The deployment workflow runs the same pattern the CI `frontend` job already runs: a
`postgres:18` service container, the API started from source with `ASPNETCORE_ENVIRONMENT=
Development` so it migrates and synchronises the repository catalogue on start, then the build. The
differences are environment only:

| Value                   | CI `frontend` job (pull requests)                              | Deployment workflow                     |
| ----------------------- | -------------------------------------------------------------- | --------------------------------------- |
| `VOXLIB_SITE_ORIGIN`    | unset (`http://localhost:5173`)                                | repository variable `SITE_ORIGIN`       |
| `Covers__PublicBaseUrl` | the development value (`http://localhost:9000/vox-lib-covers`) | repository variable `COVERS_PUBLIC_URL` |
| Where the build lands   | discarded                                                      | the image                               |

**Rationale**: FR-026 asks that the pages come from the repository at the revision being built,
never from production data, and that a revision always produce the same pages. A database seeded
from the embedded catalogue does exactly that, and it is already proven: the CI job has built the
catalogue this way since 001. The build API needs no storage credentials, because a cover address is
pure composition from `PublicBaseUrl` (`ICoverStorage.PublicUrl`), and `hasRecording` comes from the
catalogue file, which R13 makes agree with storage.

**The pages are environment-specific.** Three things in the output depend on where the site lives:
`og:url`, the sitemap (and its line in `robots.txt`, R4) and cover addresses. So an image is built
for one environment. Staging, when it exists, builds its own; the domain move rebuilds. That is
consistent with FR-005, which asks for no repository change, not for no rebuild.

**Alternatives considered**: Building against production's API (rejected by FR-026: the build would
depend on production being up, would publish whatever production holds rather than the revision,
and a release that adds a book would prerender before the release step had added it). Rewriting
origins at serve time (a response-rewriting proxy for what one build argument does).

## R4. Serving the frontend from ASP.NET Core

**Decision**: A `Site` feature folder in `VoxLib.Api` holding `SiteOptions` (`Site:Root`), the site
rules (R5) and one middleware, installed only when `Site:Root` is set, which is never in
Development. For a `GET` or `HEAD` that is not under `/api/` and is not `/health`, in this order:

1. **Redirect** if the site rules give a destination: `301` with the query string carried over.
2. **File**: if `Root + path` is a file, serve it.
3. **Document**: if `Root + path + "/index.html"` (or `Root + "/index.html"` for `/`) exists, serve
   it. A trailing slash is accepted and served the same document (no redirect; the canonical address
   is in `og:url`, and a trailing-slash redirect would be a new rule outside the table).
4. **File-shaped and missing**: `404 text/plain`, as the development plugin answers.
5. **Fallback**: serve `Root + "/__spa-fallback.html"` with `200` and `X-Robots-Tag: noindex`.

Content types extend the defaults with `.data` → `text/x-script` and `.webmanifest` →
`application/manifest+json` (for the PWA work to come). Caching and compression follow the hosting
contract: `/assets/*` immutable for a year; documents, `.data`, the fallback, `sitemap.xml` and
`robots.txt` `no-cache` with an `ETag`; fonts and the favicon a day. Compression (Brotli, then gzip)
is applied to these static responses only.

`write-sitemap.mjs` also rewrites the `Sitemap:` line of `build/client/robots.txt` to the absolute
`VOXLIB_SITE_ORIGIN + /sitemap.xml`, so the committed `public/robots.txt` stays as it is and the
emitted one is valid.

**Rationale**:

- **One origin** is the owner's decision B and Principle V's whole point: the cookie session and the
  antiforgery cookie are `SameSite=Strict` and stay first-party, and nothing needs CORS.
- **The order matches the development plugin**: redirects first, then the file-shaped rule, then the
  application. That is the order `vite/site-rules-plugin.ts` documents as essential, because the
  fallback answers `200` to everything.
- **Compressing only static responses** avoids the class of attack (BREACH) where a compressed
  response mixes a secret with attacker-controlled input. API responses carry antiforgery tokens and
  are left uncompressed; they are small. When the CDN arrives with the domain, it compresses too.
- **Cache lifetimes**: Vite names assets by content hash, so a year with `immutable` is safe and
  saves the revalidation request on every page load. Documents must show a release on the next load
  (FR-009), and `no-cache` with an `ETag` costs one `304` at most.

**Unknown catalogue addresses stay soft.** `/books/no-such-book` is not a generated document, so it
receives the fallback with `200` and the client renders the not-found page, as the static build has
always implied. Its `noindex` header keeps it out of indexes (FR-008). Answering `404` would need the
host to know which addresses are routes, which is the application's job; recorded, not solved.

**Alternatives considered**: `MapStaticAssets` (build-time compression and fingerprinting, but it
maps files only by their exact path, so `/books/x` to `books/x/index.html` and the fallback would
still need this middleware, and its default `no-cache` for files it did not fingerprint would have
to be overridden for Vite's own hashed assets). `UseDefaultFiles` (answers `/books` with a redirect
to `/books/`, which would change every catalogue address). A separate static host such as Cloudflare
Pages (two origins, or a proxy rule to join them, against decision B).

## R5. Site rules: one table, two hosts, one list of cases

**Decision**: `frontend/site-rules.ts` stays the one place the rules are written. A build step,
`frontend/scripts/write-site-rules.mjs`, imports it (Node 24 runs TypeScript with types stripped, as
`test:unit` already relies on) and writes `build/client/site-rules.json`:

```json
{ "redirects": [{ "from": "^\\/page\\/1\\/?$", "to": "/books" }, …] }
```

`SiteRules` in `VoxLib.Api/Site/` loads it from `Site:Root` at start, compiles each `from` with
`RegexOptions.ECMAScript | RegexOptions.CultureInvariant`, and applies `to` with the same `$1`
substitution. `looksLikeAFile` is logic rather than data, so it is written twice, in TypeScript and
in C#, and both are held to one list: `frontend/tests/site-rules-cases.json`, a list of
`{ path, status, location }` read by a Node unit test against the TypeScript functions and by an
xunit test against the production host. The file is served by the host like any other file, which is
harmless: every rule in it is already observable from outside.

**Rationale**: FR-004 asks for the same table and identical answers. Generating the JSON from the
TypeScript keeps "written once" literally true, as CLAUDE.md states it. ECMAScript mode makes .NET
interpret `\d`, character classes and anchors as JavaScript does, which is the only dialect gap the
current two patterns could fall into. The shared case list is what makes the claim checkable rather
than asserted, and it is how 004 SC-011 and SC-016 become proved in production.

In production the `.data` exception the development plugin needs does not arise: the build writes
route data to disk, so a real `.data` request is a file (R4 step 2) and a missing one is a correct
`404`.

**Alternatives considered**: Moving the table to a JSON file both sides import (changes the source
of truth CLAUDE.md names and loses the regex literals' type checking). Hand-copying the patterns
into C# (the drift the table exists to prevent).

## R6. The client address and the scheme behind the proxies

**Decision**: A small middleware, `ClientAddress`, first in the pipeline when
`ReverseProxy:Mode` is not `None` (unset means `None` in Development and the test host; Production
requires an explicit value, so forgetting it fails the start rather than sharing one budget):

- **`Fly`**: `Connection.RemoteIpAddress` is set from `Fly-Client-IP`, and `Request.Scheme` from
  `X-Forwarded-Proto`. Nothing else is read.
- **`FlyBehindCloudflare`** (the domain move): as above, then, only if the `Fly-Client-IP` address
  is inside one of the ranges in `ReverseProxy:CloudflareRanges`, the address is replaced by
  `CF-Connecting-IP`. A request whose immediate peer is not Cloudflare keeps its peer's address.

`X-Forwarded-For` is never read.

**Rationale**:

- **Why not `X-Forwarded-For`.** It is a list that clients can start themselves, and the
  platform's documentation describes it as needing care "to prevent spoofing". `Fly-Client-IP` is
  "the IP address of the client from the perspective of Fly Proxy": one value, set by the proxy.
  The machine has no public address and is reachable only through that proxy, so the header is
  trustworthy exactly as long as that holds, and the quickstart checks it with a forged header.
- **Why not `UseForwardedHeaders` as is.** Its trust is expressed as known proxy addresses, and the
  address the platform's proxy connects from is not documented. A middleware of a few lines with a
  test per mode is clearer than a configured component whose trust boundary is a guess.
- **Cloudflare later.** With the CDN in front, `Fly-Client-IP` becomes a Cloudflare edge address
  ("If another reverse proxy sits in front of Fly.io, this header holds that proxy's IP instead").
  Trusting `CF-Connecting-IP` only from Cloudflare's published ranges means a visitor who reaches
  `<app>.fly.dev` directly cannot claim another address. The ranges are committed in
  `appsettings.json` (they change rarely, and are not domain-specific); switching the mode is a
  platform setting, so the domain move stays configuration.
- **The scheme** fixes the redirect loop found above and makes `UseHsts` (which only writes the
  header on HTTPS requests) and the antiforgery cookie's `Secure` flag correct.

Both the rate limiter and the request log read `RemoteIpAddress`, so both are fixed by one change
(FR-011). The limiter keys on the whole address; IPv6 visitors who rotate addresses within their
prefix get more budget, which is recorded, not solved.

**Alternatives considered**: Trusting `X-Forwarded-For` with `ForwardLimit = 1` (still depends on
knowing the proxy's own address). Reading `CF-Connecting-IP` unconditionally (spoofable by anyone
who bypasses the CDN).

## R7. HTTPS and HSTS

**Decision**: The platform redirects HTTP to HTTPS (`force_https`). The application adds
`Strict-Transport-Security: max-age=31536000` through `UseHsts` in production, without
`includeSubDomains` or `preload` on `fly.dev`. With the domain, the guide starts at
`max-age=86400` with `includeSubDomains`, raised to a year after a week without problems.
`UseHttpsRedirection` stays, and is correct once the scheme is known (R6).

**Rationale**: `.dev` is on the browsers' HSTS preload list as a whole top-level domain, so
`<app>.fly.dev` is HTTPS-only in browsers already; the header is for the domain to come, and for
completeness. `includeSubDomains` on a host we do not own the parent of is meaningless, and on our
own domain it is the setting that protects the cover and staging subdomains, so it is introduced
carefully. The values are configuration (`Hsts:MaxAgeSeconds`, `Hsts:IncludeSubDomains`).

## R8. Security headers and the content policy

**Decision**: Every response carries:

| Header                       | Value                                                          |
| ---------------------------- | -------------------------------------------------------------- |
| `X-Content-Type-Options`     | `nosniff`                                                      |
| `Referrer-Policy`            | `strict-origin-when-cross-origin`                              |
| `X-Frame-Options`            | `DENY`                                                         |
| `Permissions-Policy`         | `camera=(), microphone=(), geolocation=(), payment=(), usb=()` |
| `Cross-Origin-Opener-Policy` | `same-origin`                                                  |
| `Content-Security-Policy`    | built from configuration, below                                |

```
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';
img-src 'self' data: <covers origin>; media-src <audio origin>; font-src 'self';
connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self';
object-src 'none'; upgrade-insecure-requests
```

`upgrade-insecure-requests` is sent only when `App:BaseAddress` is HTTPS. On the local production
run (`http://localhost:5090`, storage on `http://localhost:9000`) it would rewrite every cover and
recording request to an HTTPS address nothing answers, which is 005 R2's scheme trap again.

The covers origin is the origin of `Covers:PublicBaseUrl`; the audio origin is the origin of an
address the SDK signs for `Audio:ServiceUrl` (`StorageOrigin`), which with `ForcePathStyle=false`, as in
production, carries the bucket in the host (`https://vox-lib-audio.<account>.r2.cloudflarestorage.com`). In Development no content policy is sent (Vite's client injects scripts and
styles a policy would fight), which is why SC-009 runs the browser suite against the production host.

**Rationale**:

- **`'unsafe-inline'` for scripts is deliberate and limited.** React Router writes inline scripts
  into every prerendered document (the hydration context and the module loader), different per
  page and per build. Hashes would have to be computed per document at build time and sent per
  response; a nonce needs a server render, which `ssr: false` does not have. The policy still does
  the work that matters here: scripts only from this origin, no framing, no plugins, no foreign
  `<base>`, and images, media and connections pinned to the three origins the site uses, which
  limits what an injected script could exfiltrate to. A hash-based policy is backlog.
- **`style-src 'unsafe-inline'`**: React `style` attributes (the player's progress widths) are
  inline styles.
- **`media-src` names the audio origin and not `'self'`**: no audio ever comes from the site
  (Principle III), and the policy now says so.
- **`Referrer-Policy`**: a presigned audio request never sends the page's full address to storage.

**Alternatives considered**: Report-only first (useful with a report endpoint, which this feature
does not add; the browser suite with a console listener is the gate instead, SC-009).

## R9. Indexing headers

**Decision**: `X-Robots-Tag: noindex` on every response under `/api/` (generalising today's
`/api/account` middleware, set at response start as today so error responses carry it too), and on
the fallback document (R4). Not on generated documents, `sitemap.xml`, `robots.txt`, or assets.

**Rationale**: Principle IV: "App routes carry `X-Robots-Tag: noindex`." Every screen that is not
generated (account screens, search, sign-in, the not-found page) is served as the fallback, so one
rule on the fallback covers all of them, including screens added later. Their `robots` meta tags
stay as a second statement. The catalogue's JSON is not a page anyone should find in an index;
the pages built from it are. 007's plan noted exactly this gap ("an `X-Robots-Tag` header on that
document belongs with the production host's configuration"), and this closes it.

## R10. Schema changes: a release step, not startup

**Decision**: `dotnet VoxLib.Api.dll release`, run by the platform's `release_command` in a
temporary machine with the new image and the app's secrets, before any traffic moves:

1. Validate production configuration (R14); exit `2` naming missing settings.
2. `Database.MigrateAsync()`; exit `3` on failure.
3. Validate the catalogue synchronisation (R11); exit `4` on validation failure, nothing written.
4. Store new or changed covers (R12); exit `5` if storage refuses.
5. Check every declared recording exists (R13); exit `6` naming the missing ones.
6. Apply the catalogue synchronisation (R11); exit `4` if the write fails. Last, so a release refused
   at 3 to 5 has not changed what readers see.

Any non-zero exit stops the deployment ("A non-zero exit status from this command will stop the
deployment"), and the old machines keep serving. `release_command_timeout` is set to 10 minutes.

In **Production** the serving application does not migrate or synchronise on start. It asks
`GetPendingMigrationsAsync()` once at start and, if any are pending, logs a critical message and
exits, so it can never serve against a schema older than it expects (FR-019). If the database
cannot be reached for that check, it logs a warning and starts anyway: `/health` stays up, and data
requests fail as an unavailable service, which is the right shape for a sleeping or briefly
unreachable database. In **Development** and the test host, start-up keeps migrating and now
synchronises (R11), so nothing about local work changes.

**Every migration is compatible with the previous release** (FR-020), written into CLAUDE.md:
additive changes in one release; a removal or rename as add, backfill and switch in one release,
then drop in a later one. That is what lets a rollback be an image change with no database restore.

**Rationale**: `Program.cs` itself says startup migration "is normally replaced by an explicit
deployment step once more than one [instance] runs, and that is worth revisiting before the first
real deployment". One instance runs, but every release also starts a release machine and, during a
rolling replacement, briefly a second serving machine, so startup migration would race even here.
The release command is the platform's own answer: it runs once, before the swap, with the new image
and the real secrets, and a failure aborts cleanly. EF Core takes a database-level lock while
migrating, so even an accidental second runner waits rather than interleaving. Each migration runs
in its own transaction on PostgreSQL, so a failure leaves the schema at the last whole migration.

**Connection**: the database provider's direct endpoint, not its pooled one. The pooler runs in
transaction mode, where session-level locks (the migration lock) and prepared statements do not
hold; one instance with Npgsql's own pool needs no second pool.

**Alternatives considered**: Startup migration with a lock (works with one instance, but a failed
migration then takes the site down instead of abandoning a release). An EF migration bundle run
from the workflow (needs the production connection string in GitHub, and runs outside the image
that will serve). A separate migrator image (a second artefact to version for no gain).

## R11. The catalogue synchronisation

**Decision**: `CatalogueSeeder` becomes `CatalogueSync` in `VoxLib.Dal/Seed/`, run on every start in
Development and in step 3 of the release in Production. It reads a `CatalogueSource` (the embedded
`books.json`, `authors.json` and cover list; tests pass their own) and, in one transaction:

1. **Validates** the whole source before writing: everything the seeder checks today (unknown
   credited person, slug not matching the name, two people with one slug, one recording key on two
   chapters) plus two books with one slug and two chapters with one position. Any failure throws a
   `CatalogueInvalid` error naming every problem; nothing is written.
2. **People** by slug: insert new ones; update `Name` and `SortName` where they differ. None is
   deleted.
3. **Books** by slug: insert new ones with `AddedToCatalogue = now`; for existing ones update title,
   description, cover key, narrator, language and publication state where they differ, never the id
   or `AddedToCatalogue`; replace the credit set where it differs.
4. **Chapters** by `(book, position)`: update title, running time and recording key in place where
   they differ (the id stays, so listening positions stay); insert positions the source adds; delete
   positions beyond the source's count (their listening positions go with them by the existing
   cascade, which is 005's "chapter that no longer exists" case).
5. **Withdraws** every book whose slug the source does not list by setting it to `Draft`. Nothing is
   deleted. A withdrawn book that returns in a later source is found by slug and updated back.
6. **Reports** books and people added, updated, withdrawn and unchanged, and logs one line.

Recording keys are unique, and a chapter may take a key another chapter is giving up in the same
run. So keys that change are first set to null and flushed, then written; the unique index never
sees two owners at once.

`WarnAboutMissingRecordingsAsync` and `StaleCatalogueWarningTests` go: the condition they warn
about now repairs itself. CLAUDE.md's "seed changes never reach an existing development database"
gotcha and 005's one-time reseed are retired.

**Rationale**:

- **Never delete** (FR-028): deleting a book cascades to listening positions, and with 008 to
  library entries. Withdrawal is the existing "not listed" state, which every read path already
  respects (`Book.IsListed`), so no new state, column or migration is needed, and an unpublished
  book's positions are already "not offered" by 005.
- **Match chapters by position**: it is the only identity the source has; chapters carry no slug.
  Updating in place is what keeps positions through title, duration and recording changes, which are
  the common edits. A reorder is the one edit this reads wrongly; the guide says so.
- **Compare before writing** gives idempotence (FR-034) and an honest report, and means a release
  with no catalogue change writes nothing.
- **Development runs the same code** (FR-035), so every development start exercises what production
  runs, and the backend tests already start the application against a fresh database.

**Fixture rows.** Browser fixtures (`paging-fixture.ts`, `sparse-books-fixture.ts`) insert books the
source does not list. A development API restart while one exists would withdraw it; the fixtures
delete their rows anyway, and the backend test fixtures add theirs after start-up, so neither is
affected in practice. Recorded in CLAUDE.md beside the existing fixture notes.

**Alternatives considered**: Deleting books absent from the source (destroys people's data).
A `managed_by_seed` column so only seeded rows are withdrawn (a migration for a development-only
nuisance). Matching chapters by title (titles are what gets corrected). Running the sync from the
workflow instead of the release machine (needs the production connection string in GitHub).

## R12. Covers in production

**Decision**: The covers bucket on R2 with public access through its `r2.dev` development address
for now; `Covers:PublicBaseUrl` is that address. The release step stores each embedded cover whose
content differs from the stored object, compared by a SHA-256 kept in the object's metadata
(`x-amz-meta-sha256`), and sets `Cache-Control: public, max-age=86400`. `ICoverStorage.ExistsAsync`
becomes `StoredDigestAsync(objectKey)`, returning the stored digest or null. With the domain move the
bucket gets a custom domain (`covers.<domain>`) behind the CDN and `PublicBaseUrl` changes.

**Rationale**: Without a domain of our own, `r2.dev` is the only public address R2 offers. The
provider rate limits it and describes it as meant for development; this site's cover traffic (a few
dozen small images per visit, cached by browsers for a day) is far below where that bites, and the
domain move retires it. Comparing digests rather than existence (the seeder's rule today) is what
makes a changed cover reach production (FR-031); a metadata digest is provider-independent where an
`ETag` is not (multipart uploads change its meaning). A day of caching bounds how long a replaced
cover can look stale.

**Alternatives considered**: Serving covers from the application origin out of the embedded
resources (moves bytes through the API and away from the owner's decision that covers live on R2).
Content-hashed cover keys (correct and cache-forever, but a change to the stored key format, the
seed data and every test that names a cover, for a rare edit).

## R13. Recordings: uploaded by the owner, checked by the release

**Decision**:

- **Upload tool**: `dotnet run --project backend/src/VoxLib.Api -- upload-recordings <book-slug>
  <directory>` from the dev container, with audio write credentials in the owner's environment
  (`Audio__ServiceUrl`, `Audio__AccessKey`, `Audio__SecretKey`, from a gitignored
  `.env.production-audio` the guide creates). It takes the directory's `.mp3` files in name order as
  chapters 1 to N, refuses if N differs from the book's chapter count, reads each file's duration
  with `ffprobe` (installed in the dev container since 005) and prints it beside the declared running
  time with a warning beyond 1%, gives every chapter without a recording key a new
  `recordings/<uuid>.mp3`, uploads through `IAudioStorage.PutAsync` (so `Content-Type: audio/mpeg`
  and `Cache-Control: no-store` match development exactly), refuses to replace an object already
  stored under a key unless `--replace` is given, and finally rewrites the book's chapters in
  `books.json` with their keys and prints a reminder to mirror `content.md`.
- **Release check** (step 5): `IAudioStorage.StoredAtAsync` for every declared key; any null fails
  the release with the list.

**Rationale**: The rule "the release fails if a declared recording is missing" (clarification) is
what keeps the build's prerendered «Можна слухати» and production's `hasRecording` the same fact.
The order of work that follows is natural: upload, commit the keys the tool wrote, merge. Reusing the
adapter rather than a generic S3 client means a production object has exactly the metadata a
development object has, and the scheme rule (005 R2) applies. The existing book's keys are already
in `books.json` from 005, so for «Стратегія і тактика лідерства» the owner uploads the real
recording under those keys before the first release (the guide's step), or the first release fails
and says so.

`--replace` exists because replacing a recording under the same key is legitimate (a better
master) and also the one way to lose a good one by mistake.

**Credentials**: the running site's audio token is R2 "Object Read" on the audio bucket only, which
is enough to presign (presigning is local computation, 005 R2) and to `HEAD` for the release check.
The write token exists only on the owner's machine.

**Alternatives considered**: Storing a key only when its object exists (the database would then
disagree with the build's pages). `aws s3 cp` in a script (a second client with its own defaults for
content type and caching, and a CLI to install). Uploading from the deployment workflow
(recordings are hundreds of megabytes and do not belong in the repository or its artefacts).

## R14. Production configuration

**Decision**: Production settings are platform secrets (all of them, including the non-secret
ones that change with the domain, so the domain move touches no committed file); the full list,
with which change on the domain move, is [contracts/configuration.md](./contracts/configuration.md).
A `ProductionSettings` check in `VoxLib.Api` lists every required setting that is empty and is run
by the release step (step 1) and at start in Production (FR-013).

Points the list settles:

- **Database**: `VOXLIB_DB_CONNECTION` in Npgsql form, the provider's direct endpoint,
  `SSL Mode=VerifyFull` (the provider's certificate is publicly trusted and the chiseled image
  carries the CA bundle). The provider's region `aws-eu-central-1` (Frankfurt). The newest
  PostgreSQL major it offers; CI stays on 18.
- **Covers credentials in the running site.** Platform secrets are app-wide, so the serving machine
  holds the covers write token the release step needs. Covers are public images, so the most that
  token could do in the wrong hands is replace one; the audio token, which matters, can only read.
- **Storage**: `Covers__*` and `Audio__*` with `ServiceUrl = https://<account-id>.r2.cloudflarestorage.com`,
  `ForcePathStyle=false`, separate tokens per bucket (R12, R13). Both buckets with location hint
  Eastern Europe.
- **Mail**: `Smtp__Host=smtp-relay.brevo.com`, `Port=587`, `UseStartTls=true`, the Brevo login and
  SMTP key, `FromAddress` the verified sender (R15).
- **Site**: `App__BaseAddress` and `AllowedHosts` set to the public host; `ReverseProxy__Mode=Fly`.
- **Data protection**: nothing new. Keys are already in the database
  (`PersistKeysToDbContext`, application name pinned), which is precisely what lets a machine that
  stops twenty times a day keep everyone signed in (FR-015). They are stored unencrypted, as today;
  the database provider encrypts at rest. Protecting the key ring with a certificate is backlog.

**Rationale**: One store for runtime values (the platform's) and one for build values (GitHub
repository variables and environment secrets) keeps the "where is this set" question to two
answers, both in the guide.

## R15. Email: Brevo

**Decision**: Brevo's free plan over SMTP relay (`smtp-relay.brevo.com:587`, STARTTLS, SMTP key).
Until the domain exists, the sender is an address the owner verifies in Brevo; Brevo replaces a
free-mail sender (for example a Gmail address) with one on its own authenticated domain
(`@<id>.brevosend.com`) so that the message passes the large mailbox providers' sender rules. With
the domain, the guide authenticates it in Brevo (its code, DKIM and DMARC records in Cloudflare
DNS) and the sender moves to `no-reply@<domain>`.

**Rationale**: 002 requires a confirmed address before the first sign-in, so mail must work on day
one, before any domain. Brevo's free plan sends 300 messages a day to any recipient over standard
SMTP, which the existing MailKit sender speaks unchanged. Resend's free plan (100 a day) requires a
verified domain before it sends to anyone but the account holder, so it cannot serve this phase.
Gmail's own SMTP would tie the site to a personal account and its terms. 300 a day is far beyond a
new site's confirmation and recovery traffic; the edge case of exhausting it behaves as 002's mail
outage.

## R16. Continuous deployment

**Decision**: A new workflow, `.github/workflows/deploy.yml`:

- **Trigger**: `workflow_run` of `CI`, `types: [completed]`, `branches: [main]`, proceeding only
  when `conclusion == 'success'` and the event was a push. It checks out
  `github.event.workflow_run.head_sha`, so the revision released is the revision that was checked.
  Also `workflow_dispatch` with an optional `revision` input, for rollback (R17).
- **Concurrency**: group `deploy-production`, `cancel-in-progress: false`: releases queue in order
  and never cancel each other halfway (FR-023).
- **Environment**: GitHub environment `production`, holding `FLY_API_TOKEN` (a deploy token for
  this app only, `fly tokens create deploy`).
- **Build job**: PostgreSQL service and API from source (R3), `docker build --network host` with
  `VOXLIB_API_ORIGIN`, `VOXLIB_SITE_ORIGIN`, `SOURCE_REVISION`, then push to
  `ghcr.io/<owner>/vox-lib:<sha>` with the workflow's own `GITHUB_TOKEN` (`packages: write`).
- **Deploy job**: `flyctl deploy --image ghcr.io/<owner>/vox-lib:<sha>`; the platform runs the
  release step, then replaces the machine.
- **Verify job**: polls `https://<host>/health` until its `revision` equals the sha (5 minutes at
  most), then requests `/`, `/books`, one book page from the sitemap and `/api/books?page=1`,
  expecting `200` and, for the documents, the generated content. Failure fails the workflow, and
  GitHub emails the owner.

**Rationale**:

- **`workflow_run` rather than a job in `ci.yml`.** The required checks are matched by job name, and
  CI runs on pull requests where nothing must deploy. A separate workflow that starts only from a
  successful CI run on `main` gives "after CI is green" exactly, without touching the ruleset.
- **GHCR as the image store.** The repository is public, packages for public repositories are free,
  and images stay until deleted, which is what "any of the last ten releases" needs (FR-025). The
  package is public: the image holds the application and the generated catalogue, both already
  public, and no secret (FR-012). The platform pulls a public image with no credentials.
- **The image is built once.** The same tag is deployed and, later, rolled back to.
- **Three merges in quick succession.** GitHub keeps one run in progress and one pending per
  concurrency group; a third run replaces the pending second. The second revision is then never
  released on its own, but the third contains it, because `main` is linear. Nothing is interrupted
  halfway and nothing is released out of order, which is what FR-023 asks.

**CI gains one step** in the existing `frontend` job, after the build: `docker build` of the image
with the API already running, then a short run of the container against the job's PostgreSQL in
Production mode with placeholder settings, checking a redirect, a file-shaped `404`, the fallback's
`noindex` and the security headers with `curl`. A change that breaks the image then fails a pull
request rather than the release after merging it. No job is renamed, so the ruleset is unchanged
(CLAUDE.md).

**Alternatives considered**: `fly deploy` with the platform's remote builder (cannot reach the
build API). Deploying on every push without the CI gate (FR-022). The platform's own registry
(retention of old images is not documented, and rollback depends on it).

## R17. Rollback and restore

**Decision**:

- **Rollback**: run the deployment workflow by hand with `revision` set to an earlier sha; it skips
  the build and deploys that image. The release step runs as always, so the catalogue returns to
  that revision's content (books it lacks are withdrawn; positions stay). The schema stays where it
  is, which the previous release can run on (R10). From a terminal, `fly deploy --image
  ghcr.io/<owner>/vox-lib:<sha>` does the same. `fly releases` lists what ran.
- **Point-in-time restore**: the database provider restores a branch to any moment in the last 6
  hours (free plan, checked 2026-12-06), from its console.
- **Daily copy**: `.github/workflows/backup.yml`, scheduled daily at 02:30 UTC and runnable by
  hand, runs `pg_dump --format=custom` from a `postgres:<server major>` container (read from the server first) with a read-only role
  (`voxlib_backup`, granted `pg_read_all_data`), and uploads to a private R2 bucket
  `vox-lib-backups` whose lifecycle rule deletes objects after 30 days. Credentials are environment
  secrets: the backup connection string and an R2 token with write access to that bucket only.
- **Restore drill**: the quickstart restores the latest copy into a scratch database in the dev
  container and compares counts (SC-013).

**Rationale**: The free plan's 6-hour window is enough to undo a bad release noticed the same
evening, and not enough for anything noticed the next day; accounts and positions are the one thing
in this system nobody can recreate. A dump of a database this size is seconds and a few megabytes,
and R2's free allowance holds thirty of them many times over. The read-only role keeps the one
production credential GitHub holds unable to change anything.

**Alternatives considered**: A database branch before each release via the provider's API (one more
secret in GitHub, and the 6-hour window already covers the time in which a bad release is noticed).
The provider's paid plans with longer history (the copy costs nothing).

## R18. Idling, waking and scheduled work

**Decision**:

- **Wake**: `.github/workflows/wake.yml`, `schedule: cron '17 * * * *'` and `workflow_dispatch`. It
  requests `/health` until it answers (up to 60 seconds for a cold start), then once a minute for
  five more minutes, then stops. Minute 17 avoids the top of the hour, when GitHub's scheduler is
  busiest and starts jobs late.
- **Scheduled work runs on start** (FR-038). The rule, written into CLAUDE.md: a `BackgroundService`
  that runs on a schedule does its first pass before it waits for its first period. 007's
  `FeedbackDeliveryWorker` (on its own branch) uses a one-minute `PeriodicTimer`, whose first tick
  comes after one minute; whichever of 007 and 010 merges second moves its first pass ahead of the
  first wait. Today `main` has no `BackgroundService`, so this feature has nothing to change and a
  task that checks.

**Rationale**: The platform stops a machine after "several minutes" without traffic, evaluated
"every few minutes", with no documented minimum. Holding the site with a request a minute for five
minutes, plus the several idle minutes before the platform acts, gives any one-minute task its start
pass and at least four ticks per wake, whatever the platform's exact timing. So a task due while the
site slept runs within the next wake: at most an hour plus the scheduler's lateness, hence 75
minutes in SC-012.

GitHub's schedule is best effort and, in a public repository, is disabled after 60 days without
activity in the repository; the guide shows where to see the last run. Even without it, every
visit starts the site and every start runs scheduled work.

The database provider suspends its compute after 5 minutes without activity, independently. A task
that queries the database every minute keeps it awake while the site is up, which is what the cost
table counts (R20).

**Alternatives considered**: Platform scheduled machines (`fly machine run --schedule hourly`):
they start a separate machine, not the serving one, so the serving app's workers would not run.
An external uptime monitor (would keep the site up permanently; warned against in the guide).
`suspend` (R1).

## R19. Logs and health

**Decision**: Console logging, single line per entry, to standard output, which the platform
collects: live with `fly logs`, and searchable for 7 days in its log search (platform docs,
2026-12-06; longer retention needs a log shipper, out of scope). Request logging records method,
path without the query string, status, duration and the client address from R6. `/health` keeps its
shape and gains `revision` (the image's `SOURCE_REVISION`, `"development"` when unset). It still
touches no database.

**Rationale**: Paths without query strings because confirmation and recovery links carry their
tokens in the query, and those addresses are served by this host now (the fallback). Signed audio
addresses never pass through the API (Principle III), and 005 already forbids logging the grant.
`revision` on `/health` is what lets the deployment workflow prove the new release is the one
answering (FR-021, FR-024) and lets the owner see what is live from a browser.

## R20. Cost

**Decision**: The table in [quickstart.md](./quickstart.md) ("What it costs"), from these figures
(provider pages, 2026-12-06):

- **Fly.io**: billed per second while running; a stopped machine pays only for its root file system,
  0.15 US dollars per GB-month. Frankfurt prices are above the cheapest regions; a 512 MB shared
  machine costs about 4.3 dollars a month if it never stopped, about 0.6 cents per running hour.
  Shared IPv4 is free; the first 10 single-host certificates are free; egress in Europe is
  2 cents per GB. A personal organisation on the free plan gets 5 dollars of usage a month, which
  covers both rows below if the owner's account has it.
- **Neon free**: 100 compute-unit-hours per project per month, 1 GB storage per project, 5 GB
  egress, 6 hours of history, suspend after 5 minutes. At 0.25 CU, 100 CU-hours is 400 awake hours.
- **R2 free**: 10 GB-month storage, 1 million writes and 10 million reads a month, no egress fees.
- **Brevo free**: 300 messages a day. **GitHub Actions**: free for public repositories.

Idle month: 24 wakes a day at about 12 running minutes each (5 held, the rest until the platform
stops it) is about 146 hours: under a dollar on Fly, about 37 CU-hours on Neon. Light month (about
20 visits a day and 30 hours of listening): about 280 hours, under 2 dollars on Fly, about 70
CU-hours on Neon. Both well under SC-011.

**The ceiling to know about**: the database's compute allowance, not the hosting bill. A machine
that never stops, with a task that queries the database every minute, keeps the database awake
about 730 hours a month, 182 CU-hours, which is past the free 100. So the later switch to an
always-running machine (decision C) needs either a paid database plan (Launch, pay as you go at
0.106 dollars per CU-hour, about 19 dollars a month at 0.25 CU always on) or scheduled work that
lets the database sleep. The guide says so at that step, and an external uptime monitor triggers
the same ceiling early.

**Spending limits**: the database's free plan cannot overspend (it suspends). R2 bills only beyond
its allowance; Cloudflare's billing notifications are set in the guide. Fly has no hard cap; the
guide sets its billing notification and the table shows the worst case of one machine always on.

## R21. What does not change

- `pnpm dev`, the Vite proxy, CORS in Development, the test harnesses and every development port.
- No interface, copy or accessibility change. The production host serves exactly what the build
  produced; SC-009 runs the existing browser suite against it.
- No migration. Withdrawal reuses `PublicationState.Draft`; cover digests live in object metadata.
- `IAudioStorage` gains nothing: the upload tool uses `PutAsync`, the release check `StoredAtAsync`.

## R22. Noticed and left

- `/api/weatherforecast`, the template endpoint, will be public in production. Harmless, unrelated
  to this feature, and listed for removal rather than removed here.
- Unknown catalogue addresses answer `200` with the not-found page and `noindex` (R4).
- The content policy allows inline scripts (R8); a hash-based policy is backlog.
- IPv6 rate limit partitioning by whole address (R6).
