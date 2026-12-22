---
description: 'Task list for 025, the site version and «Що нового»'
---

# Tasks: Site Version and «Що нового»

**Input**: `specs/025-changelog/` (spec.md, plan.md, research.md, data-model.md, contracts/,
quickstart.md)

**Worktree**: `/workspaces/vox-lib/.worktrees/feature-changelog`, branch `feature/changelog`, slot 3
(API 5083, web 5176, database `voxlib_wt3`). Run every command from that directory.

**Tests**: requested by the spec (FR-015, FR-018, SC-002 to SC-005). Write each spec before or with
the code it proves, and run it.

**Read first**: `CLAUDE.md`, `frontend/CLAUDE.md` (pure modules under `node --test`, accessible
names, the browser suite), `contracts/releases.md`, `contracts/ui.md`.

**Commits**: one per phase, Conventional Commits with scope `web` (for example
`feat(web): add the what's new page (025)`).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 the page, US2 the footer version, US3 keeping the list true

---

## Phase 1: Foundational (blocks every story)

**Purpose**: the one source both the page and the footer read.

- [x] T001 Create `frontend/src/changelog/releases.ts` exactly as `contracts/releases.md` "Exports"
      describes: the `Release` type, `RELEASES` (the seed of `contracts/releases.md`, copied word for
      word, newest first: `1.2` 2026-12-15, `1.1` 2026-12-11, `1.0` 2026-12-10), `CURRENT_VERSION =
      RELEASES[0].version`, and `releaseDateInWords(date)`, which splits `YYYY-MM-DD` and returns
      `${Number(day)} ${MONTHS_GENITIVE[Number(month) - 1]} ${year}` («15 грудня 2026»), importing
      `MONTHS_GENITIVE` from `'../history/messages.ts'` (with the `.ts` extension). No React, no
      `Date`, no enums, no parameter properties. Write the header comment that states the rules for
      adding a release (`contracts/releases.md`, the paragraph after "Exports"). Run
      `pnpm --filter frontend exec tsc -b` and expect no error

**Checkpoint**: the module type-checks and holds three releases.

---

## Phase 2: User Story 1, read what has changed (Priority: P1) MVP

**Goal**: a page headed «Що нового» at `/whats-new` lists every release newest first, each with its
version heading, its date in words and its changes, prerendered and readable with scripts off.

**Independent Test**: open `/whats-new` with scripts on and off; three releases in order, each with
`h2`, date and list; the `PAGES_IN_SCOPE` walks pass for it.

- [x] T002 [P] [US1] Add `whatsNewMeta()` to `frontend/src/catalogue/meta.ts`, beside `aboutMeta()`
      and written like it: title `` `Що нового · ${SITE_NAME}` `` and description «Що змінилося на
      сайті для слухачів, від найновішого.»
- [x] T003 [P] [US1] Add `'whats-new': 'Що нового'` to `TOP_LEVEL` in
      `frontend/src/catalogue/breadcrumbs.ts`, so the trail is «Головна › Що нового»
- [x] T004 [US1] Create `frontend/src/routes/whats-new.tsx` to the structure of `contracts/ui.md`
      section 1: `meta()` returns `whatsNewMeta()`; the default export renders
      `div.catalogue.whats-new`, `h1.catalogue__heading` «Що нового», `p.whats-new__lead` with the
      lead sentence of the contract, then for each release in `RELEASES` a
      `section.whats-new__release` (key = version, no `aria-label`) holding `<h2>Версія {version}</h2>`,
      `p.whats-new__date` with `<time dateTime={date}>{releaseDateInWords(date)}</time>`, and
      `ul.whats-new__changes` with one `li` per change. Import `'../styles/catalogue.css'` as
      `about.tsx` does. No `loader`, no `clientLoader`, no `.arrives` (the content is in the
      prerendered document)
- [x] T005 [US1] Register the route in `frontend/src/routes.ts` inside the `layout()`, directly after
      `route('about', 'routes/about.tsx')`: `route('whats-new', 'routes/whats-new.tsx')`, with a one-line
      comment naming 025
- [x] T006 [US1] Add the page's styles to `frontend/src/styles/catalogue.css` after the `.about__*`
      rules, as listed in `contracts/ui.md` section 1 (`.whats-new__lead`, `.whats-new__release`,
      `.whats-new__release h2`, `.whats-new__date`, `.whats-new__changes` and its `li + li`), tokens
      only; then run `pnpm lint` (it includes `check-design-tokens.mjs`)
- [x] T007 [US1] Add `'/whats-new'` after `'/about'` in the fixed list in
      `frontend/scripts/catalogue-paths.mjs`, and add `/whats-new` to the function's doc comment list
      ("The landing page, the about page, …"). This makes the build emit
      `build/client/whats-new/index.html` and list the page in the sitemap
- [x] T008 [P] [US1] In `frontend/tests/a11y/pages.ts` add
      `{ name: "what's new", path: '/whats-new', settled: 'h1' }` to `PAGES_IN_SCOPE` after `about`.
      In `frontend/tests/a11y/shell.spec.ts` add `{ path: '/whats-new', trail: ['Головна', 'Що нового'] }`
      to `TRAILS` after `/about`
- [x] T009 [P] [US1] In `frontend/tests/prerender/prerender.spec.ts`, in "the landing page, the
      catalogue and the about page are real documents", add `['the what\'s new page',
      'whats-new/index.html']` and assert its text (`textOf`) contains «Що нового», `Версія
      ${RELEASES[0].version}` and `releaseDateInWords(RELEASES[0].date)` (import from
      `../../src/changelog/releases.ts`). Add a test «every emitted document carries the footer's version link» that walks every
      `index.html` under `build/client` (recursively, skipping `__spa-fallback.html`) and asserts each
      contains `href="/whats-new"` and `Версія ${RELEASES[0].version}` (SC-002, FR-013). In
      `frontend/tests/prerender/sharing.spec.ts`, add
      `'/whats-new'` after `'/about'` in the sitemap's `expected` list
- [x] T010 [US1] Create `frontend/tests/a11y/whats-new.spec.ts`, describe «the what's new page»,
      importing `RELEASES` and `releaseDateInWords` from `../../src/changelog/releases.ts`:
      (a) the headings, read with `page.getByRole('heading')`, are exactly «Що нового» (level 1)
      then `Версія ${version}` (level 2) for each release in `RELEASES` order;
      (b) each `section.whats-new__release` holds one `time` whose `datetime` is the release's date
      and whose text is `releaseDateInWords(date)`, and a list whose items equal the release's
      `changes` in order;
      (c) the trail reads «Головна», «Що нового»;
      (d) no critical or serious axe violations after `showWholePage(page)` (the pattern of
      `landing.spec.ts`), at each of 390, 1024 and 1440 pixels wide (`page.setViewportSize`, SC-004);
      (e) in a `test.describe` with `test.use({ javaScriptEnabled: false })`, `/whats-new` shows
      every release heading and every change.
      Run it against `pnpm dev` in this worktree (`pnpm --filter frontend exec playwright test
      tests/a11y/whats-new.spec.ts tests/a11y/shell.spec.ts`; start `pnpm dev` detached and wait for
      the API first, `CLAUDE.md` "Environment gotchas")

**Checkpoint**: US1 works alone; commit.

---

## Phase 3: User Story 2, see the site's version on every page (Priority: P1)

**Goal**: every page's footer shows «Версія 1.2 · Що нового» as a link to `/whats-new`, heard as
«Версія 1.2, Що нового», from the same module as the page.

**Independent Test**: on `/`, `/books`, a book page, `/sign-in` and a not-found address the footer
has that one link, by keyboard it opens «Що нового», and with scripts off it is still there.

- [x] T011 [US2] In `frontend/src/components/SiteFooter.tsx` wrap the existing
      `<p className="site-footer__about">` in `<div className="site-footer__identity">` and add after
      it `<p className="site-footer__version"><Link to="/whats-new"><Separated pieces={[`Версія
      ${CURRENT_VERSION}`, 'Що нового']} /></Link></p>` (`contracts/ui.md` section 2), importing
      `CURRENT_VERSION` from `'../changelog/releases'` and `Separated` from `'./Separated'`. No
      `aria-label`. Keep it outside `nav#site-map`. Add one sentence to the component's doc comment
      saying the version links to «Що нового» and comes from `releases.ts` (025)
- [x] T012 [US2] In `frontend/src/styles/shell.css` add `.site-footer__identity` (flex column,
      `gap: var(--space-1)`) and `.site-footer__version { margin: 0; }`, and add
      `.site-footer__version a` to the selector of `.site-footer__links a` and
      `.site-footer__version a:hover, .site-footer__version a:focus-visible` to the selector of the
      hover rule below it, so the link has the same target size, colour and states. Run `pnpm lint`
- [x] T013 [US2] In `frontend/tests/a11y/shell.spec.ts`, "the footer" test: change
      `footer.locator('p')` to `footer.locator('.site-footer__about')` (there are two paragraphs now),
      and add an assertion that `footer.getByRole('link', { name: `Версія ${CURRENT_VERSION}, Що
      нового` })` has `href` `/whats-new` (import `CURRENT_VERSION` from
      `../../src/changelog/releases.ts`)
- [x] T014 [US2] Add to `frontend/tests/a11y/whats-new.spec.ts` a describe «the footer's version»:
      (a) for each of `/`, `/books`, `` `/books/${BOOK}` ``, `/sign-in` and `/no-such-page-exists`
      (`BOOK` from `./pages`), the `contentinfo` holds exactly one link named
      `Версія ${RELEASES[0].version}, Що нового`, its `href` is `/whats-new`, and `heardText` (from
      `./support`) of it equals that name (FR-012, SC-002);
      (b) after `waitForHydration`, focusing that link and pressing Enter lands on `/whats-new` with
      the `h1` «Що нового» (SC-001);
      (c) its bounding box is at least 44 by 44 CSS pixels (FR-019);
      (d) with `javaScriptEnabled: false`, the link is present on `/` and `/whats-new` (FR-013).
      Run `pnpm --filter frontend exec playwright test tests/a11y/whats-new.spec.ts
      tests/a11y/shell.spec.ts tests/a11y/nav-drawer.spec.ts tests/a11y/site-message.spec.ts
      tests/a11y/player-close.spec.ts tests/a11y/header-search.spec.ts` (the last four read the
      footer and must still pass)

**Checkpoint**: US1 and US2 work together; commit.

---

## Phase 4: User Story 3, add an entry with each change a listener notices (Priority: P2)

**Goal**: the list cannot merge out of order or malformed, and every contributor is told when and
how to add a release.

**Independent Test**: the unit run fails on a list with `1.1` above `1.2`, a gap, a bad date or an
empty release, and passes on the seed; the four documents carry the rule.

- [x] T015 [P] [US3] Create `frontend/tests/unit/releases.test.ts` (`node:test`, `node:assert/strict`,
      importing `../../src/changelog/releases.ts`) with the seven checks of research R6, each
      assertion message naming the release's version: non-empty and oldest is `1.0`; version format
      `^(0|[1-9]\d*)\.(0|[1-9]\d*)$`; each step down is the same major with minor one lower, or major
      one lower when the release above has minor 0; dates `YYYY-MM-DD`, real (round-trip through
      `Date.UTC`), not later than the release above; at least one change, each trimmed non-empty, at
      most 240 characters and at most two sentence ends (`/[.!?](\s|$)/g`); no change matches
      `/[A-Za-z]/` or contains «реліз», «деплой», «коміт», «тест», «баг» or «сервер» (case-insensitive);
      `CURRENT_VERSION === RELEASES[0].version`. Put the rules in exported-free local functions that
      take a list, and add one negative test per rule that feeds a small bad list and asserts it is
      refused, so the checks are proved to bite. Add a test for `releaseDateInWords('2026-12-15')`
      equal to «15 грудня 2026» and `('2027-01-01')` equal to «1 січня 2027». Run
      `pnpm --filter frontend test:unit`
- [x] T016 [P] [US3] In `CLAUDE.md`, "Git workflow", add one bullet: «A change a listener notices
      adds a release at the top of `frontend/src/changelog/releases.ts` in the same PR: the next
      minor version (major only when the owner says so, then minor 0), the merge day's date
      (corrected on the last rebase if it slips), one or two plain Ukrainian sentences per change
      for listeners, no technology. Tooling, tests, docs and dependency bumps add nothing and keep
      the version. The footer shows the newest; `tests/unit/releases.test.ts` checks the list.»
      Run `pnpm exec prettier --write CLAUDE.md`
- [x] T017 [P] [US3] In `.github/pull_request_template.md`, "Test plan", add after the "Tests added
      or updated" line: `- [ ] A listener notices this: a release is added at the top of
      frontend/src/changelog/releases.ts (or nothing a listener notices changed)`, with the path in
      backticks
- [x] T018 [P] [US3] In `.specify/templates/tasks-template.md`, "Phase N: Polish & Cross-Cutting
      Concerns", add a task line before "Run quickstart.md validation": `- [ ] TXXX If a listener
      notices this feature, add a release at the top of frontend/src/changelog/releases.ts (next
      minor version, merge day's date, plain Ukrainian for listeners)`, with the path in backticks
- [x] T019 [P] [US3] In `docs/DEPLOYMENT.md`, "Recurring tasks", add a section `### The version
      listeners see` after "Roll back": the footer of every page shows the newest release in
      `frontend/src/changelog/releases.ts` and links to «Що нового» (`/whats-new`); a merge that
      adds no release deploys the same version; a rollback shows the older version and page,
      because both are in the image; the build's own identity is the commit sha that `/health`
      answers with as `revision`. Run `pnpm exec prettier --write docs/DEPLOYMENT.md`

**Checkpoint**: all three stories done; commit.

---

## Phase 5: Polish & Cross-Cutting Concerns

- [x] T020 In `docs/BACKLOG.md`, strike the item «**Site version and changelog**» in the product
      list the way the neighbouring «Feedback button» is struck: `~~…~~` around the original text,
      then «Done in 025: «Версія X.Y · Що нового» in the footer of every page, the page at
      `/whats-new`, entries in `frontend/src/changelog/releases.ts`.» Run
      `pnpm exec prettier --write docs/BACKLOG.md`
- [x] T021 Releases merged meanwhile: `git fetch origin` and run
      `git log --oneline 39ae87f..origin/main`. For every merge a listener notices (022 player sheet,
      023 library remove or 024 home showcase, if they merged before 025), add a release at the top
      of `RELEASES` with the next minor number, its merge date and plain sentences in the seed's
      style (read its PR summary with `gh pr view <n>`). The specs read `RELEASES`, so no test needs
      editing. If none merged, change nothing
- [ ] T022 Local checks, all from the worktree root: `pnpm format:check && pnpm lint &&
      pnpm --filter frontend test:unit`, then `pnpm build` with this slot's API running (the
      prerender needs it; `.env.worktree` gives `VOXLIB_API_ORIGIN`), and confirm
      `frontend/build/client/whats-new/index.html` exists and `frontend/build/client/sitemap.xml`
      lists `/whats-new`
- [ ] T023 The whole browser suite, once, against the production build: `pnpm test:a11y:built`
      (about six minutes; it starts its own API). Every spec that walks `PAGES_IN_SCOPE`
      (`contrast.spec.ts`, `target-size.spec.ts`, `typography.spec.ts`, `high-contrast.spec.ts`,
      `shell.spec.ts`) now covers `/whats-new`, and the prerender specs read the emitted document.
      Fix every failure this feature caused; a failure listed as flaky in `docs/BACKLOG.md` that
      passes when its file runs alone is not this feature's
- [ ] T024 Screenshots, and look at each one (the owner wants every page looked at). With motion
      off, take full-page screenshots at 1440, 1024 and 390 pixels wide of `/whats-new`, and of the
      footer (scrolled to the bottom) on `/`, `/books`, a book page and `/sign-in`; also `/whats-new`
      at 390 with scripts off, and at 1440 under `forced-colors: active`. Check the column's edges,
      the headings' rhythm against `/about`, the date's colour, the list's markers and wrapping, the
      footer's two ends (the sentence with the version under it, the links) at each width, the
      version link's underline and focus ring, overlaps, and that nothing scrolls sideways at 390.
      Fix every difference, then take them again. Keep the images out of the repository (use the
      scratchpad)
- [ ] T025 Walk `specs/025-changelog/quickstart.md` steps 1 and 4 (the check bites on a reordered
      list; a new release moves the footer), undo the scratch edits, and confirm `git status` shows
      no stray change

---

## Dependencies & Execution Order

- **Phase 1 (T001)** blocks everything: the page, the footer and the unit test all import the module.
- **US1 (T002 to T010)** and **US2 (T011 to T014)** both depend only on T001. US2's spec (T014) adds
  to the file T010 creates, so do T010 first or create the file in whichever comes first.
- **US3 (T015 to T019)** depends only on T001; its tasks are independent of each other.
- **Polish**: T020 any time; T021 before T022; T022 before T023; T023 before T024; T025 last.

### Parallel opportunities

- After T001: T002, T003, T008, T009, T015, T016, T017, T018, T019 touch different files.
- Within US1: T002 and T003 together, then T004, T005, T006 and T007 in order (one route), then T008
  and T009 together, then T010.

## Implementation Strategy

1. T001, then US1 (the page) as the MVP: the page alone is useful and testable.
2. US2 (the footer link) makes it reachable and puts the version on every page.
3. US3 makes it stay true after this feature.
4. Polish: backlog, the catch-up of releases merged meanwhile, the full checks, the suite once, the
   screenshots.
