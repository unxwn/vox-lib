# vox-lib

Full-stack app: ASP.NET Core Web API (.NET 10, minimal APIs) + React 19 / Vite / TypeScript.
Everything runs inside the Dev Container defined in `.devcontainer/`.

## Layout

- `backend/VoxLib.slnx`: solution. **.NET 10 uses the XML `.slnx` format, not `.sln`.**
- `backend/src/VoxLib.Api/`: the API. Endpoints are minimal APIs in `Program.cs`.
- `frontend/`: Vite + React + TS, a pnpm workspace package.
- `Dockerfile`, `fly.toml`: the production image (the API and the built frontend in one container)
  and the Fly.io machine that runs it. `docs/DEPLOYMENT.md` is the owner's guide to everything
  outside the repository: the accounts, the secrets, releasing, rollback and costs.

## Commands

Run from the repo root; the package manager is **pnpm** (not npm/yarn).

```bash
pnpm dev      # API + web together
pnpm api      # dotnet watch, http://localhost:5080
pnpm web      # vite, http://localhost:5173
pnpm build    # dotnet build + vite build
pnpm lint     # oxlint
pnpm test:a11y:built  # browser suite against the built site, in about 6 minutes
```

## Conventions

- The frontend calls the API at **relative** paths (`/api/...`). Vite proxies them
  to port 5080. Do not hardcode `http://localhost:5080` in frontend code; it
  breaks the proxy and reintroduces CORS.
- API routes intended for the browser live under `/api/`. `/health` is the
  liveness probe and stays at the root.
- The frontend lints with **oxlint**, not ESLint (that is what the current Vite
  template ships). Config is `frontend/.oxlintrc.json`.
- `UseHttpsRedirection` is enabled only outside Development, because the `http`
  launch profile has no HTTPS port and would log redirect warnings.

## Gotchas

- `/home/vscode` is **overlayfs** and is erased on container rebuild. Persistent
  state must go on a named volume (see `.devcontainer/devcontainer.json`) or
  inside `/workspaces/vox-lib`. This includes `~/.config/pnpm/config.yaml`, which
  is why `post-create.sh` re-applies the pnpm `store-dir` on every create.
- **`/workspaces` itself is not persistent**, only `/workspaces/vox-lib` is. The
  repo directory is a bind mount from the host; its parent is the container's
  overlayfs and is wiped on rebuild like the rest of `/`. A path such as
  `/workspaces/.some-cache` looks persistent and is not.
- The pnpm store is at `/workspaces/vox-lib/.pnpm-store` (gitignored), on the
  same filesystem as `node_modules` so pnpm's hardlinks work. A named volume
  would be a different filesystem and would silently turn every install into a
  full copy; so would anywhere under `/workspaces` outside the repo.
- When killing dev servers with `pkill -f`, use a self-excluding pattern such as
  `pgrep -f 'Vox[L]ib'`; a plain `-f VoxLib.Api` also matches the shell running
  the command and kills it. Check that port 5080 is actually free afterwards: a
  stale `dotnet watch` answers `/health` from the previous build, so a new run
  fails to bind and every request is served by old code, which looks like the
  new endpoints simply not existing. Never kill in the same command that starts a
  new `pnpm dev`: the pattern matches that shell's own command line and kills it.
  Kill by PID first, then start.
- `dotnet ef` needs `dotnet tool restore` first, and it must run with
  `--project backend/src/VoxLib.Dal` and no `--startup-project`. The design
  package is a private asset there, so naming VoxLib.Api as the startup project
  fails; `VoxLibDbContextFactory` exists so the DAL can be its own startup.
- Mail in development goes to Mailpit at http://localhost:8025. Its service in
  `docker-compose.yml` needs `network_mode: service:db` like the app, because
  every service shares one network namespace; on a bridge network the API cannot
  reach it and the failure is a connection refused when a message is sent.
- `pnpm install` aborts with `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY` when it
  decides to purge `node_modules` and has no TTY to ask. Prefix with `CI=true`.
  Add `--no-frozen-lockfile` when a manifest changed, because `CI=true` also makes
  frozen-lockfile the default and the install then fails a second time.
- Prettier owns `CLAUDE.md` and `README.md`, table alignment included. Editing one
  cell widens the column and `pnpm format:check` fails until
  `pnpm exec prettier --write <file>` re-pads the whole table.
- Nothing in CI builds the dev container, so a `devcontainers` dependency bump is
  unverified by a green PR. Compare the feature's options across versions without
  a rebuild:

  ```bash
  TOKEN=$(curl -s "https://ghcr.io/token?scope=repository:devcontainers/features/node:pull&service=ghcr.io" | jq -r .token)
  curl -s -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.oci.image.manifest.v1+json" \
    https://ghcr.io/v2/devcontainers/features/node/manifests/2.1.0 \
    | jq -r '.annotations["dev.containers.metadata"]' | jq .options
  ```

- **axe stops checking contrast at the first `background-image`, and says so as
  `incomplete` rather than as a failure.** To find what is behind a text node it walks
  the elements covering it and stops at the first opaque one; a `background-image` is a
  stop it cannot read, so the result is downgraded from pass to incomplete. Incomplete is
  neither critical nor serious, so a suite that counts violations stays green while
  checking nothing. Since `003-visual-identity` put a decorated ground behind every page,
  any region that loses its opacity has exactly that effect and looks identical on screen.
  `frontend/tests/a11y/contrast.spec.ts` asserts zero `color-contrast` incompletes for
  this reason; if it fires, find the translucent region rather than relaxing it. A popup
  menu drawn over text does the same to the text under it (`bgOverlap`, `shortTextContent`);
  `player-layout.spec.ts` exempts exactly those nodes, by geometry and only inside the menu's
  own box, and the menu's items stay measured. Another axe rule that reads more than a
  person sees: `label-content-name-mismatch` compares the accessible name with every visible
  text node, `aria-hidden` ones included, so the sleep timer pill's changing value is
  generated content (`data-value` through `::after`) and not a text node.

- **Object storage is SeaweedFS, not MinIO, and the swap is the proof that R2 will be a
  configuration change.** MinIO's community edition was archived in February 2026 and gets no
  security patches; its images were pulled from Docker Hub and its binaries from `dl.min.io`.
  The replacement cost five configuration values and no code, because `ICoverStorage` is
  implemented once against `AWSSDK.S3`. Storage must be up before covers appear; the
  `storage-setup` sidecar owns bucket creation, and public read comes from the `anonymous`
  identity in `.devcontainer/seaweedfs-s3.json`, both deliberately outside application code
  because every provider does that part differently. S3 is on `localhost:9000` and the object
  browser is the filer on `localhost:8888`.

- **The audio bucket is private only because `.devcontainer/seaweedfs-s3.json` scopes anonymous
  reads to covers.** The `anonymous` identity holds `Read:vox-lib-covers`, not a bare `Read`.
  Widen it and every recording is public at `localhost:9000/vox-lib-audio/<key>` while every test
  still passes, because no test fetches audio without a signature. A new public bucket gets its own
  `Read:<bucket>` entry. The check is an unsigned `curl` of a recording key, which must answer
  `403`, as in `specs/005-audio-playback/quickstart.md`.

- **AWSSDK.S3 presigns an `https://` address even when the endpoint is `http://`.** Against
  SeaweedFS on `http://localhost:9000` that is an address nothing answers, and the browser reports
  only a media error. `S3Bucket` sets the request's `Protocol` from the scheme of the configured
  `ServiceUrl`, never from the environment name, and `RecordingAccessTests` asserts the issued
  address's scheme against configuration, so a regression fails in CI.

- **`frontend/site-rules.ts` is the one place the redirect and static-file rules are written.**
  They are installed as dev-server middleware by `frontend/vite/site-rules-plugin.ts`, ahead of
  React Router's own, because that middleware answers every unmatched address with the document
  and a 200 — so anything installed after it can only change a response that has already said the
  old address is fine. The production host is the API (`VoxLib.Api/Site/SiteRules.cs`), which reads
  the same table from the `site-rules.json` the build writes, and both hosts are held to
  `frontend/tests/site-rules-cases.json`, so SC-011 and SC-016 are proved on both.

- **`backend/src/VoxLib.Dal/Seed/content.md` is the human-readable source for `books.json`.**
  Adding a book means editing both, and adding a person means editing `authors.json` first: the
  synchronisation fails loudly on a credit naming somebody that file does not hold, rather than inventing
  the row. The `EmbeddedResource` glob for covers must match `Seed\covers\*.webp` only — a glob
  over `Seed\covers\**` compiles the 3.7 MB of source PNGs into the assembly as well.

- **`CatalogueSync` makes the database match `books.json` and `authors.json` on every start in
  Development and in every release, and it matches chapters by position.** People and books are
  found by slug, so a book that leaves the files is withdrawn to `Draft` and never deleted, and
  comes back as the same row with its listening positions. A chapter is updated in place so its
  position survives a retitle or a new recording, which means reordering the chapters of a book
  people are listening to moves their places, and a chapter removed takes its saved positions
  with it. Browser fixtures (`paging-fixture.ts`, `sparse-books-fixture.ts`) insert books the
  files do not list, so a development API restart while one exists withdraws it.

- **The catalogue is smaller than one page, and three things quietly depend on that.** Four books
  against `PageRequest.FixedPageSize = 20` means nothing paginates, so paging is proved only by
  `frontend/tests/a11y/paging-fixture.ts`, which seeds rows and deletes them again; its titles all
  begin with Я so that while they exist they cannot push the real books off the first page of a
  spec running in parallel. `sparse-books-fixture.ts` does the same for a book with no chapters,
  one with no description, one in another language and one unpublished, none of which the real
  catalogue has. And `frontend/src/routes/catalogue-page.tsx` had to become a `clientLoader`,
  because React Router refuses a `loader` on a route prerendering emits no document for: **when
  the catalogue passes twenty books, change it back to `loader`**, or page two stops being
  readable without scripts and FR-032 is lost silently.

- **A route's `meta` receives `loaderData`, not `data`.** React Router 8 names it `loaderData`,
  and a `meta({ data })` destructure compiles, runs, and silently receives `undefined` forever —
  so every book page emitted the title "Книжку не знайдено" and the generic description whatever
  book it was about. Nothing on screen shows it, because the page body reads its own loader data;
  only the emitted document is wrong. `useMatches()` renamed the same field for the same reason.

- **The browser suite shares one client address, and the API rate-limits it.**
  `AccountDefaults.RequestsPerClientWindow` is 100 per 15 minutes in production, and
  `appsettings.Development.json` raises `RateLimit:RequestsPerClientWindow` to 100000 so the suite
  never meets it. An API started without the Development settings is back at 100, and the account
  specs then fail with what looks like a broken flow and is actually a 429. The limiter is in
  memory: restarting the API resets it.

- **An antiforgery token is bound to the identity it was issued to, so a cached one goes stale on
  sign-in and on sign-out.** The `XSRF-TOKEN` cookie from an anonymous visit looks valid and is
  refused once the person signs in, and the other way round. `signIn`, `signOut` and
  `readSession` in the frontend renew it, and `send` in `frontend/src/api/account.ts` retries once
  on the antiforgery problem; a new state-changing call must go through `send`. The backend tests
  cannot see this, because `AccountApiFixture` fetches a fresh token for every request.

- **A child's effect runs before its provider's effect, so a provider read a child depends on
  must take its inputs explicitly.** `SavedBooksProvider` learns the signed-in address in its own
  effect, but a `SaveToggle` below it asks for a read in a child effect that runs first, when the
  provider still holds the previous address and drops the answer as stale. `read` and `press`
  therefore take the account as an argument and switch to it themselves, rather than trusting
  what the provider last saw. The same ordering applies to any provider that derives state from
  the session and has children that act on mount.

- **The API never signs in over a session: `POST /api/account/session` from a browser that already
  holds a valid one answers 409 `already-signed-in`.** With sessions kept on the server, the cookie
  handler renews the session a request arrived with in place, so signing in over it gave the old
  cookie to the new account (session fixation). `signIn` in `frontend/src/api/account.ts` signs out
  and tries once more, which starts a session under a new key and ends the old one. A spec that
  shares one stored state across tests and signs in again inside a test therefore leaves the next
  test a dead cookie; give each test its own session (`freshSession` in `session-fixture.ts`).

- **A 401 from authorization skips endpoint filters, so `no-store` on it is set in
  `OnRedirectToLogin`.** The policy refuses before any filter runs, so `NoStoreFilter` never sees
  the response, and the personal reads under `/api/account` would answer 401 with no
  `Cache-Control` and could be cached by a shared device's proxy. `Program.cs` applies the header
  in the cookie event for that prefix; a new personal read needs nothing more, but a new filter
  that must also hold on a 401 has to be repeated there.

- **Anything interactive inside a `BookCard` sits under the title link's stretched `::after`
  unless it is lifted above it.** The card is one link by design, and the link's `::after` covers
  the whole card, so a button placed in the card receives the title link's click. Give it
  `position: relative; z-index: 1` (`.continue__button` does). The card's `:focus-within` outline
  fires for such a button too and makes the card look focused, so a card with a control of its
  own draws it only for the title link (`.book-card--continue:has(.book-card__title
a:focus-visible)`).

- **Two branches that each add a migration conflict in the model snapshot, and the second to
  merge has to regenerate, not resolve.** The snapshot holds every migration's model, so a
  textual merge produces one that matches neither. After rebasing onto the `main` that holds the
  other migration, take `main`'s snapshot, delete your own `<timestamp>_<Name>.cs` and
  `.Designer.cs`, and run `dotnet ef migrations add <Name> --project backend/src/VoxLib.Dal`
  again, so your timestamp sorts last and the snapshot holds both. A development database that
  applied the old id needs it removed, or the new id creates the table twice: drop the table and
  delete the `__EFMigrationsHistory` row, as `specs/008-personal-library/quickstart.md` shows.

- **An SVG referenced as an image cannot reach the page's webfonts.** It renders in an
  isolated document, so a wordmark drawn as a `background-image`, an `<img>` or `content`
  silently comes out in a fallback family with nothing visibly wrong. That is why the
  watermark in `frontend/src/components/Ground.tsx` is inline SVG and has to stay inline
  SVG. The grain has no such constraint and is a data URI tile.

- **axe's contrast rule is meaningless under `forced-colors: active`.** Chromium forces
  `color` to a system colour but leaves `-webkit-text-fill-color` at the author's value,
  and axe reads the foreground from the second in preference to the first. Asked about the
  same heading in the same state, the browser says `rgb(0, 0, 0)` and axe says `#f0f3fc`.
  It will report a violation for every piece of text on any dark-themed site.
  `high-contrast.spec.ts` disables `color-contrast` in that mode only, and proves the
  contrast obligation under `prefers-contrast: more`, where the two agree.

- **The book hero and the expanded player's stage are the two places axe may report `color-contrast`
  incomplete.** Their text sits over a blurred cover, which axe cannot read. The allowance is
  `uncheckedContrast()` in `frontend/tests/a11y/pages.ts`, by the `.book-hero` and `.player__stage`
  selectors and nothing else, and each is replaced by a pixel spec (`hero-contrast.spec.ts`,
  `player-contrast.spec.ts`) that samples under the text over white, yellow and magenta covers. Do
  not widen the selectors; move new text out of them or measure it. Everything else in the player
  view is on an opaque surface and stays axe's.

- **axe decides what lies under text from unclipped boxes and from `z-index`, so a decorative layer
  can turn real text incomplete (`bgOverlap`) while looking fine.** A child scaled or positioned
  past an `overflow: hidden` parent "overlaps" whatever its unclipped box covers; that is why the
  blurred cover fills are a `::before` inheriting an inline `background-image` set at
  `background-size: 0 0`, since axe ignores pseudo-elements. A layer at `z-index: -1` is treated as
  on top of everything; order decoration by DOM position and `position: relative` instead.

- **axe never measures text inside an `<svg>`, and gives up on absolutely positioned panels.** SVG
  `<text>` (the skip buttons' numbers) comes back `imgNode` or `bgOverlap`;
  `skipNumbersBelowFloor` in `player-layout.spec.ts` measures it instead. The open avatar panel
  overlaps the banner and the page, so its text comes back `elmPartiallyObscuring`;
  `signed-in.spec.ts` allows that reason only and measures the panel's pairs from computed style.
  The panel is `hidden` while closed, so nothing in it is checked then.

- **The `react-router dev` server caches its `critical.css` bundle and does not invalidate
  it when a stylesheet changes.** A fresh page load keeps getting the old CSS, so a
  Playwright run reports failures for rules that are already correct on disk. Check with
  `curl -s "http://localhost:5173/@react-router/critical.css?pathname=/" | grep <a rule you
just added>`, and restart the dev server rather than hunting the CSS. Touching the file
  does not help. Unrelated but adjacent: after adding an import, Vite can answer with
  `504 (Outdated Optimize Dep)`, which leaves client-rendered routes blank while the
  prerendered ones look fine; that is also a restart.

- **After restarting `pnpm dev`, wait for the API before touching the web server.** If the web
  server is polled or a page is opened before `localhost:5080` answers, the server-side render
  fails with `fetch failed`, and Vite keeps that error and replays it as an error overlay to the
  first browser that connects. In Playwright that looks like a broken page. Wait until
  `curl -s localhost:5080/health` answers, then warm the web server with one visit, then run.
  Start `pnpm dev` from a script that detaches it (`setsid nohup ... > log 2>&1 < /dev/null &`)
  and never pipe that script: the dev servers inherit the pipe, so the command never returns.

- **Vite HMR can load a second copy of a module imported by two routes** (the same path with a
  `?t=` query). Module-level state then splits in two, and route-focus specs fail for no reason in
  the code. Restart `pnpm dev`.

- **`pnpm test:a11y:built` is the fast, stable way to run the browser suite, and its target is the
  production build.** `frontend/scripts/test-built.mjs` builds the frontend, starts its own Development
  API on localhost:5090 (never 5080) with `Site:Root` on the build, runs Playwright at 6 workers (8 and 10 are no faster and flake the timing specs)
  (`VOXLIB_WORKERS`, or `--workers`; extra arguments such as a file list pass through) and stops the API
  again. It refuses any origin but localhost or 127.0.0.1. `VOXLIB_REUSE_BUILD=1` skips the build. A spec
  tells the two targets apart with `onBuiltSite` in `support.ts`. Because the pages are fixed at build
  time, a book a fixture seeds never reaches the catalogue there, so a spec that needs it opens the book by
  address (`navigateInSite`), and `tests/prerender` ignores `-fixture-` slugs. Specs that cannot run on the
  build are skipped with their reason; the open ones are a layout shift between the search and author
  skeletons and the real page (the fallback document draws the shape before the route stylesheet applies)
  and a missing pause entry in `history-devices.spec.ts`.

- **Run a subset of Playwright specs with
  `pnpm --filter frontend exec playwright test <files>`.** The obvious
  `pnpm --filter frontend test:a11y -- <files>` runs the whole suite instead.

- **A `<dialog>` in the top layer still inherits CSS from its DOM ancestors, and React's
  `autoFocus` does nothing in a dialog opened by `showModal()` from an effect.** React focuses
  before the dialog is shown. Focus the element explicitly right after `showModal()`, as
  `PlayerSettings.tsx` does.

- **A `PlayerSheet` gives focus back to its opener as read when the sheet goes, not when it came,
  and a name built from a visually hidden span gains a space.** The notes tab's «Нотатка на 33:12»
  is a different button once the first note replaces the empty state, so an opener captured at
  mount is disconnected by the time the sheet closes. And a hidden comma in a tab's content made
  its name «Нотатки , 2», after which `label-content-name-mismatch` fired on an `aria-label` of
  «Нотатки, 2»: let the content make the name, with the count as a visible badge, and never add an
  `aria-label` that differs from what is drawn.

- **The plate is held visible by a floor in `contrast.spec.ts`** ("the decorated ground at desktop
  width": at least 1.09:1 between the 1st and 99th luminance percentile in the gutters, measured 1.135
  on the catalogue and 1.131 beside a book body). Scratches are sparse, so the 5th and 95th percentile
  both read the flat ground (1.05) and were the wrong statistic once the grain became a plate. The
  texture is `frontend/src/assets/ground-plate.svg`, drawn by `scripts/generate-ground-texture.mjs`
  in only the two band colours (`--ground-cut` and `--ground-grain-hi`), so it cannot leave the band
  whatever its strokes' opacity; make it stronger by changing the generator's counts and rerunning it,
  never by lowering the floor.

- **Without scripts, `/search` is an empty page,** because it is not prerendered
  (`frontend/scripts/catalogue-paths.mjs`). The header's «Пошук» link and the search form both go
  there. This is a known limit, not a regression.

- **The sleep timer's fade is proved only in Chromium, and its clock tests have two limits.**
  iOS and iPadOS Safari ignore writes to `HTMLMediaElement.volume` without an error, so the
  fade cannot be heard there; `PlayerProvider` reads the volume back after every step and drops
  the fade for that stop, and `player-sleep-timer.spec.ts` simulates it with an init script that
  pins `volume`. Under `page.clock`, which also fakes `performance.now()`, install it before the
  first navigation and move it in steps of at most a minute: one jump past the fifteen-minute
  life of a recording address makes it look expired and starts a recovery mid-jump.

- **Production must set `Feedback:Recipient`, or feedback is stored and never mailed.** The value is
  empty in `appsettings.json` on purpose and `feedback@vox-lib.local`, which only Mailpit receives,
  in the development file. Without it the API logs one warning at startup and one per message when
  it arrives, every message waits `Pending` with no attempt counted (the worker's passes claim
  nothing and log nothing), and the visitor still sees the confirmation, so nothing on the site
  shows the owner is hearing nothing. `FeedbackDeliveryWorker` is the API's one background
  service; it makes the retries and deletes messages after 90 days.

- **Every test fixture that is not about delivery sets `Feedback:DeliveryWorker:Enabled=false`.**
  `FeedbackApiFixture` does, and the fixtures built on it inherit it. A running timer would race a
  test that asserts a message is still `Pending`. A test of delivery drives one pass itself through
  `FeedbackDelivery.DeliverDueAsync`, and writes `next_attempt_at` into the past to make a row due.

- **The feedback rate limit is in memory, counted apart from the account one, and raised in
  development.** `RateLimit:FeedbackPerClientWindow` is 10 an hour in production and 100000 in
  `appsettings.Development.json`, because the whole browser suite shares one client address. A
  fixed window is spent for good, so `FeedbackRateLimitTests` builds one fixture per test. The
  limiter forgets on an API restart, like the account one.

- **A migration that lands on `main` while a feature branch holds its own is regenerated after the
  rebase, never merged in the snapshot.** Delete the branch's migration and its change to
  `VoxLibDbContextModelSnapshot.cs`, rebase, and run `dotnet ef migrations add` again (007 research
  R13). Check `git log main --oneline backend/src/VoxLib.Dal/Persistence/Migrations` against
  `git merge-base HEAD main` before opening the pull request.

- **The listening history's pure modules run under `node --test`, which only strips types.** Anything
  in `frontend/src/history/` that a unit test imports must
  import its siblings with the `.ts` extension, import no React, and use no syntax that emits code,
  so no parameter properties and no enums. A constructor written `constructor(private readonly x)`
  compiles under `tsc` and then fails in the unit run with a syntax error.

- **Specs that record history have to flush it, and a frozen clock disagrees with the server.** The
  delivery queue lives in `localStorage` and goes with a closed context, so a spec dispatches
  `pagehide` and waits for `voxlib.pendingHistory` and `voxlib.pendingPositions` to empty before
  closing one (`leave` in `history-devices.spec.ts`). Under `page.clock` the page's time runs ahead
  of the server's, which caps every event time at its own now, so two events can tie and then sort by
  id: assert such a pair unordered. The expanded player covers the banner, so collapse it before
  reaching the account menu. A one-character text node such as an arrow comes back from axe as
  `shortTextContent` and counts as an incomplete contrast check; draw it as generated content.

- **The player has two audio elements, and the second is the note preview's.** `PlayerProvider`
  renders one `<audio>` for the book and one for the moment editor's three-second preview, so
  previewing never touches the book's position, chapter, saves or way back. Nothing that saves or
  reports the position may listen to the second one, and a new listener added in the provider has to
  say which element it is on. Also, a live region outside a modal `<dialog>` is inert while the
  dialog is open, so a sheet that announces something needs a `role="status"` region of its own
  inside it, as `MomentEditor` has.

- **A start control opens the full player and makes the page inert, so a spec that clicks on
  afterwards must collapse it first.** «Слухати», «Продовжити» on a book page and a chapter row call
  `openFullPlayer`, and the expanded view lifts focus to its heading (every opening does, 018) and
  marks the page `inert`. The bar and its toggle are `display: none` while the view is open, so a spec
  never reads the toggle's `aria-expanded`: it reads the region's `data-expanded` or «Згорнути
  програвач» through `expandPlayer`, `collapsePlayer`, `collapseButton` and `isExpanded` in
  `frontend/tests/a11y/support.ts`, and a focus assertion straight after a press is on the heading,
  not the button. Under a paused `page.clock` clicks hang on rAF waits: focus the control and press
  Enter. A card's press does not open the view (014 FR-008). Also, `PositionSlider` holds its value
  while focused and used to clamp it to the end it had when the press happened, so a browser that
  refined the length mid-press left the total stale; the held value is now clamped at display time
  only.

- **The site writes `HTMLMediaElement.volume` in two places only, `applyVolume` and the sleep
  timer's fade, both from `chosenGain()`.** The volume control is offered only for a hovering fine
  pointer whose browser passes `probeVolume`, and everywhere else the gain is 1, so a device without
  the control is never left silent. A spec that pins the prototype's `volume` (getter 1, setter
  ignored) therefore makes the control absent from the start, and `applyVolume` skips a write that
  would change nothing, which keeps the FR-023 test's write count of 2. A native range has no
  `aria-valuenow` attribute, so a spec reads it with `toHaveValue`. The bubble's position is an
  inline `left`, because `check-design-tokens.mjs` requires every `var()` in a stylesheet to name a
  token, and a custom property set from script has none.

- **Closing the book saves and records the pause itself, because the element's events find nothing
  loaded once `unload()` has run.** `close()` in `PlayerProvider.tsx` keeps the place in
  `closedPlaces` for the rest of the visit, and `useSavedPosition`, `ContinueCard` and the card
  badge prefer it over any read until the book plays again (`switchTo`) or the listener signs out
  (`clear()`). A spec that wants it must navigate in-site (`__reactRouterDataRouter.navigate`), since
  a `goto` ends the visit and with it the closed place. The dock has six items, «Закрити» last, in
  one row where the controls' column is at least 31.25rem wide and in rows of three where it is
  not (a container query, 018 R6). The closing message is a Sonner toast (`.toast--closing`, 018 round 2), with no timer: it holds the
  sentence, «Продовжити слухати» and the close button «Сховати повідомлення», and goes when the
  listener dismisses it, follows a link, starts a book or signs out, all through the one place
  `notice` is cleared in `Player.tsx`. Sonner calls a toast's `onDismiss` for a dismissal made by
  script as well as for the ×, so `Player` marks its own (`endedByScript`), and Sonner gives focus
  back to whatever had it before the toast, on the blur itself, so every path out (the button, the ×,
  Escape) goes through `leaveToast()` before it focuses anything: a focus given while the toast still
  holds it is overridden, and a spec that enters the toast from the heading passes by coincidence, so
  enter it from the last footer link and by Alt+T. The toast is a live region, the provider no
  longer announces the closing, and a toast over the page leaves what lies beneath it incomplete for
  axe (`elmPartiallyObscured`), so while the view is open on a screen of 60em or more the stack
  stands at the top (`Notifications.tsx` watches `html[data-player-open]`), clear of the dock, the
  volume row and «Згорнути»; a spec still waits for `opacity: 1`, as a toast fades in, and a pointer
  resting over the stack holds its timer. `player-close.spec.ts` allows that one reason for the toast and measures its pair from
  computed style.

- **A sheet's initial focus follows `click.detail`, and the view's page is locked.** Enter and Space
  fire `click` with `detail` 0 and put focus on the first option (the checked chip, the note's
  field, the editor's slider); every pointer, a finger and a phone screen reader's double tap fire it
  with 1 or more and put focus on the sheet's title, with no ring: a pointer path focuses with
  `focusFor` in `PlayerSheet.tsx` (`{ focusVisible: false }` after a blur), because after a key the
  browser's own guess rings a pointer's focus too. So Playwright's `click()` on a
  dock item lands on the `h2` and `press('Enter')` lands on the first option: a spec about the
  keyboard path focuses the opener and presses Enter. `<html data-player-open>` locks the page with
  `overflow: hidden`, so never call `scrollIntoView` from inside the view (it scrolls the locked
  page; `PlayerChapterList` sets `scrollTop` instead), and never put a `transform` or `filter` on
  `.player`, or the fixed view takes the region as its containing block (the backdrop's `filter` is
  on its own frame for that reason). The lock compensates the scrollbar's width as the body's
  `padding-inline-end` and does not reserve `scrollbar-gutter`, which would leave a strip of the
  page's ground down the view's right edge.

- **A chapter is named only through `frontend/src/player/chapterNames.ts`, and a place is drawn with
  « · » and heard with «, ».** The module owns the title, the words for a chapter that has gone
  («розділ, якого вже немає») and the one-chapter rule (a book of one chapter names no chapter), so no
  text asks for a position number. `Separated` draws the pieces, with the dot `aria-hidden` and the
  comma as `.visually-hidden-inline` (`font-size: 0`, so it takes no width in any font), inside one wrapping
  `<span>`: the absolutely positioned `.visually-hidden`, an `inline-block` of zero width and a flex
  container around loose text all make a browser put a space in the accessible name («27:10 ,
  Частина 1»). A title in a `Separated` takes `lang` from the `book` passed to it. A spec reads such text with `heardText` from `support.ts`,
  never `textContent`, and reads a list of them with `heardTexts`, which takes them in one go. The book
  page's chapter rows carry `id="chapter-<position>"`; the arrival mark follows the router's hash after
  hydration, because `:target` does not follow `pushState`, and its rule is written with two classes so
  the playing row's `border-color` does not repaint it. A history entry is a stretched link with
  «Слухати звідси» lifted above it (the `BookCard` gotcha applies), so a spec clicks the details line
  by coordinates, and a pause is held back two minutes, so a spec flushes with `pagehide` before it
  looks for a segment.

- **Production serves the frontend from `Site:Root` (the image sets it), and a `.data` file must
  stay `text/x-script`.** React Router fetches `<path>.data` on every navigation inside the site,
  and without the mapping the default provider refuses the extension: every click fails while a
  full page load keeps working. `SiteHostingTests` pins it.

- **Every migration must run against the previous release's code.** The release step migrates
  while the old machine still serves, and a rollback runs the old image on the new schema. Add a
  column, backfill it, switch the code over; drop the old one a release later.

- **A `BackgroundService` on a schedule does its first pass before its first wait.** The machine
  stops when idle and the hourly wake holds it up for five minutes, so a `PeriodicTimer` whose first
  tick comes a minute after start may never fire before the next stop.

- **The image bakes the site origin, the cover addresses and `hasRecording` into the prerendered
  pages.** Changing an origin is configuration plus a rerun of Deploy, never an edit to a file,
  and a catalogue change reaches the pages only through a new image.

- **`deploy.yml` follows CI by `workflow_run`, so the ruleset's job names must not change.**
  Renaming a CI job stops satisfying `protect main`, and renaming the workflow `CI` stops Deploy
  starting at all.

- **`ReverseProxy:Mode` must be set behind any proxy, or every visitor shares one rate limit.**
  Without it the client address is the proxy's. Production refuses to start with it empty, and
  `X-Forwarded-For` is never read; see `ClientAddress`.

- **The browser suite runs with motion off, and only `motion.spec.ts` turns it on.**
  `reducedMotion: 'reduce'` is set in `playwright.config.ts`, so no other spec ever sees a
  half-faded element or waits for an exit. A spec that needs motion opts in with
  `emulateMedia({ reducedMotion: 'no-preference' })` and never uses `page.clock`, because a leaving
  element waits on real animations. `motion.spec.ts` proves that an entrance or exit runs, that
  focus, `inert` and `aria-expanded` are final at the press, and that each of the three ways of
  asking for no motion leaves nothing running.

- **A sheet or the drawer closes at once, and only its picture leaves.** `dialog.close()`, focus
  handed back, `inert` and `aria-expanded` all happen at the press; the element is kept mounted by
  `frontend/src/motion/presence.tsx` only until its own `getAnimations()` have finished (600 ms at
  most), so nothing about focus or the page ever waits for an exit. A new sheet or panel goes in a
  `<Leaving open={...}>` and its component calls `useLeaving()`, never `{open && <Sheet />}`, which
  would cut the exit off. Reopening during an exit has to call `showModal()` again. A hidden panel
  that fades out also needs `inert` beside `hidden`, or its controls stay reachable while it fades.

- **Every duration and easing is a token, and the motion-off query is written in five places.**
  `check-design-tokens.mjs` (check 7) rejects a time literal or a timing function anywhere outside
  `tokens.css`. The query `(prefers-reduced-motion: reduce), (forced-colors: active),
(prefers-contrast: more)` is in `tokens.css` (which zeroes the durations), in `catalogue.css`
  (the arrival's still bar), in `toast.css`, in `loading.css` and as `MOTION_OFF_QUERY` in
  `frontend/src/motion/motion.ts`; they have to agree. Pages do not cross-fade, on purpose: a `<ViewTransition>` was built and dropped, because Chromium
  sends no pointer input to the page for the whole of a view transition (350 to 800 ms per
  navigation, motion on or off) and a press made during it is lost. Do not add one without
  re-measuring that; `docs/BACKLOG.md` has the entry.

- **A waiting state waits 300 ms and holds 500 ms (`frontend/src/loading/waiting.ts`).** A new place
  that waits for data uses `useWaiting` and a shape from `Skeleton.tsx`, announces through
  `WaitingProvider`, and never adds a live region of its own. Nothing is drawn for a wait that ends
  within 300 ms, and a shape once drawn stays at least 500 ms, so a quick answer shows and says
  nothing. A skeleton holds no text, is `aria-hidden` and has nothing to focus.

- **Late content gets `.arrives`, and only content that is never in a prerendered document.** It is
  an animation, so 019's control transitions survive, but an animation also runs on a first paint,
  so a part that the prerendered page already holds must not carry it (`prerender.spec.ts` checks).
  The same holds for a cover: only a picture mounted after the page (`RevealImg`) waits on its plate.

- **In SPA mode only the root route's `HydrateFallback` is honoured.** A page that is not
  prerendered (the library, search, the account pages, a later catalogue page, a book or an author
  the build did not see) is served by `__spa-fallback.html`, and React Router ignores a route-level
  fallback there. `root.tsx` draws the fallback for every such route from the matched route's id
  (`PendingPage` in `loading/frames.tsx`) and returns nothing until `useHydrated()`, or the static
  document and the dev server render it as well. A new route that waits for its first read needs a
  frame there, and `useFallbackHold` keeps the same face once the read answers first.

- **A pending button is `aria-disabled`, never `disabled`, and its words are generated content.**
  Chromium drops focus from a button that becomes `disabled`. `PendingButton` keeps focus, refuses a
  second press itself and draws «Входимо…» and the like through `data-pending-label` and `::after`,
  so the name stays the label (`label-content-name-mismatch`) and the box is the one it rested in.
  The words are spoken once through the page's own status region, and a region holding only hidden
  words takes no margin (`.status:has(> .visually-hidden:only-child)`).

- **The book hero's listening area is a grid with kept places.** The first button alone on row 1,
  «Зберегти» then «Слухати з початку» on row 2 (020), so a late session answer moves nothing. A new
  control there needs a place of its own, never a wrap.

- **The session notice is derived from `refresh()`'s transition, and the session messages are toasts
  built like the closing one.** `SessionProvider` sets `notice` (`signedOut` or `expired`) when a
  read finds `signedIn` turned into `anonymous`, and `useSignOut` passes `cause: 'signOut'`, so a
  new personal read that gets a 401 only has to call `refresh()`. `SiteMessage` shows it through the
  one Sonner `Toaster` with the options of `showClosingToast` (no timer, close button, the same
  `onDismiss` marking), so a change to one is a change to both, and they never stand together:
  `Player` drops its closing notice when a session notice appears, `closeBook` dismisses the
  session one, and `useSavedBook` does not show its own «Сеанс завершився» beside it. Deleting the
  session cookie in a spec races the page's own reads, each of which may be answered with a renewed
  cookie, so repeat the deletion until it holds (`endSession` in `site-message.spec.ts`).

- **Every route sits under the pathless `routes/page.tsx`, whose `ErrorBoundary` keeps the shell.** In
  React Router 8 the root's `ErrorBoundary` replaces the root component, which is the shell, so a
  boundary that should keep the banner and the footer has to be below it; the root's own is plain
  HTML for a failure in the shell itself. A new route goes inside the `layout()` in `routes.ts`.
  `.account-primary` and `.account-secondary` live in `account.css`, which a route that does not
  import it never loads in the production build: any shared component that uses them imports it
  (`StatePanel` does).

## What this project is

**vox-lib is an audiobook library website.** It is intended to grow into a real,
production-quality product, not a scratch project. Treat every change with that
in mind: prefer designs that survive growth, write tests for behaviour, and do
not take shortcuts that would need unpicking later. When a quick hack and a
sound approach are close in cost, take the sound one.

Expect the domain to grow toward: a catalogue of books and authors, audio file
storage and streaming, chapter/track structure, playback position sync across
devices, search and browse, user accounts and libraries, and probably
recommendations. Design new code so those additions land cleanly: keep the API
resource-shaped, keep domain logic out of endpoint handlers, and put shared types
where both halves of the stack can reach them.

## Git workflow

**Branching: trunk-based / GitHub Flow.** `main` is always deployable. There is
deliberately **no long-lived `develop` branch**. For a continuously deployed
product it becomes a second `main` to keep in sync, and every change pays the
cost of being merged twice. If a staging gate is ever genuinely needed, add a
`staging` branch that deploys to an environment, rather than reviving `develop`.

Branch names (note the prefix is `feature/`, while the _commit_ type is `feat:`):

```
feature/audio-streaming      new capability
fix/playback-position-drift  bug fix
chore/bump-dotnet-10-0-5     maintenance, deps, tooling
docs/api-authentication      documentation only
```

Keep branches short-lived: a branch that lives longer than a few days is
accumulating merge risk. Rebase onto `main` rather than merging `main` into the
branch, so history stays linear.

**Every change goes through a pull request**, including your own solo work. The
PR is where CI runs and where the change becomes reviewable later; a commit
pushed straight to `main` skips both. `.github/pull_request_template.md` is
filled in automatically.

Fill in the sections that `.github/pull_request_template.md` actually has, and read
it rather than copying an older PR. They have already changed once, from
What / Why / How / Checklist to Summary / Changes / Out of scope / Test plan /
Dependencies.

**Merge by squashing.** A squash merge collapses every commit on the branch into
a single commit on `main`. It means you can commit as messily as you like while
working ("wip", "fix typo", "actually fix it") and `main` still reads as one
clean, revertable change per feature. The PR title becomes that commit's message,
so the _PR title_ must follow Conventional Commits. Revert = one `git revert`.

**Commits: Conventional Commits.** `type(scope): subject`, imperative mood,
lowercase subject, no trailing period. Types: `feat` `fix` `refactor` `perf`
`docs` `test` `build` `ci` `chore`. Scopes in use: `api`, `web`, `devcontainer`,
`deps`.

## CI checks

`.github/workflows/ci.yml` runs on every PR into `main` and must be green to
merge. Two parallel jobs:

| Job        | Steps                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------- |
| `backend`  | restore → `dotnet format --verify-no-changes` → build (Release) → `dotnet test`                   |
| `frontend` | `pnpm install --frozen-lockfile` → `format:check` → `lint` → `build` (`tsc -b` then `vite build`) |

Three more workflows sit beside it. `deploy.yml` starts by `workflow_run` when CI is green on a
push to `main`, builds the production image, deploys it to Fly.io and then checks the live site;
run by hand with a `revision` it deploys an earlier image, which is the rollback. `backup.yml`
copies the database daily and `wake.yml` starts the site hourly. The `frontend` job also builds
the image and smokes it, so a change that breaks the `Dockerfile` fails the pull request.

Run the same checks locally before pushing:

```bash
dotnet format backend/VoxLib.slnx --verify-no-changes
dotnet test backend/VoxLib.slnx
pnpm format:check && pnpm lint && pnpm build
```

**Branch protection is enforced.** The repository is public, and `main` carries a
`protect main` ruleset that requires a pull request, requires the
`backend (build + test)` and `frontend (lint + build)` checks to pass, requires
the branch to be up to date with `main` before merging, and blocks force-push and
deletion.

The job `name:` values in `ci.yml` are what GitHub matches as status-check
contexts. Renaming a job silently stops satisfying the rule, so the ruleset has to
be updated in the same change.

`required_approving_review_count` is 0 by design. GitHub does not allow approving
your own pull request, so requiring a review on a solo project would make every PR
permanently unmergeable.

Requiring the branch to be up to date has a cost worth knowing: every merge into
`main` invalidates every other open PR, which then needs a rebase and a fresh CI
run. With several dependency PRs open at once, group them into one rather than
merging them one at a time.

## Tests

`backend/tests/VoxLib.Api.Tests/` uses xunit plus `WebApplicationFactory<Program>`,
which boots the real application in-process and exercises endpoints over HTTP.
`Program.cs` ends with `public partial class Program;` purely so the test project
can name that type; do not delete it.

Prefer these end-to-end endpoint tests over mock-heavy unit tests for API
behaviour; add focused unit tests for domain logic once it is non-trivial.
