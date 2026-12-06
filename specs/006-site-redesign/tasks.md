---
description: "Task list for the site redesign"
---

# Tasks: Site Redesign

**Input**: Design documents from `specs/006-site-redesign/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: included. The constitution (VI) requires behaviour changes to ship with tests, and the
quickstart names the spec that proves each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: US1 to US5, the user stories in [spec.md](./spec.md)

## Path Conventions

Repository root is `/workspaces/vox-lib`. Backend under `backend/`, frontend under `frontend/`.
Paths below are from the repository root.

## Reading the sequence

- Every visual decision is in [contracts/ui.md](./contracts/ui.md) (section numbers cited as
  "ui §N"), every icon in [contracts/icons.md](./contracts/icons.md). Do not open the canvas to
  guess; if a contract is silent, follow the canvas stylesheet values quoted there.
- Colours only through tokens. `pnpm lint` rejects a colour literal outside `tokens.css` and any
  `outline: none`.
- After every stylesheet change, confirm the dev server serves it before running Playwright:
  `curl -s "http://localhost:5173/@react-router/critical.css?pathname=/" | grep <new rule>`;
  restart `pnpm dev` if not (CLAUDE.md). Wait for `curl -s localhost:5080/health` before warming
  the web server.
- The API rate-limits the browser suite; restart the API between full `test:a11y` runs.
- Each story ends with its own checks green and a screenshot pair (1440 px, 390 px) saved under
  `specs/006-site-redesign/screenshots/` for the pull request.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: the one contract change and the tokens every story draws with.

- [X] T001 [P] Add `bool HasRecording` as the last parameter of `backend/src/VoxLib.Api/Book/Contracts/Responses/BookSummary.cs` with a `<param>` saying it is the same rule as `BookDetail.HasRecording` and carries no location, and pass `book.HasRecording` in `BookEndpoints.ToSummary` in `backend/src/VoxLib.Api/Book/BookEndpoints.cs` (research R1, [contracts/catalogue.yaml](./contracts/catalogue.yaml))
- [X] T002 Extend `backend/tests/VoxLib.Api.Tests/Catalogue/RecordingAvailabilityTests.cs`: `GET /api/books`, `GET /api/books/search?q=Стратегія` and `GET /api/authors/dzhoko-villink` each report `hasRecording: true` for `stratehiia-i-taktyka-liderstva` and `false` for every other book; confirm `NoRecordingExposureTests` still passes unchanged. Run `dotnet test backend/VoxLib.slnx` and `dotnet format backend/VoxLib.slnx --verify-no-changes`
- [X] T003 Start the API and regenerate `frontend/src/api/schema.d.ts` with `pnpm --filter frontend gen:api-types`; confirm the only diff is `hasRecording: boolean` on `BookSummary`, and that `pnpm --filter frontend build` still compiles
- [X] T004 [P] Add the tokens of [data-model.md](./data-model.md) section 4 to `frontend/src/styles/tokens.css` (`--surface-chrome`, `--surface-sunk`, `--badge-listen`, `--badge-listen-text`, `--badge-soon`, `--track`, `--hero-scrim`), each with a comment saying what it is for and, for flattened canvas colours, the rgba it was flattened from over `--ground`; recompute the flattened hex values rather than trusting the starting values
- [X] T005 Add every pair data-model.md section 4 lists to `CONTRAST_FLOORS` in `frontend/scripts/check-design-tokens.mjs`, and record each pair's final hex value and measured ratio in the table of `specs/006-site-redesign/data-model.md` section 4; `pnpm lint` passes

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the page frame and the icon set every story uses.

**⚠️ CRITICAL**: no user story starts before this phase is done.

- [X] T006 [P] Create `frontend/src/components/icons.tsx` exporting one component per icon in [contracts/icons.md](./contracts/icons.md) (player and site tables), each an inline `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">` in `currentColor`, taking an optional `size` and, for stroke icons, `strokeWidth`; path data copied verbatim. The skip icons take `seconds` and `direction` and draw the number as `<text class="skip-icon__number">` per the contract. Add `.skip-icon__number { font-family: var(--font-text); font-weight: 600 }` to `frontend/src/styles/base.css`
- [X] T007 Make the main content a region per ui §1 in `frontend/src/root.tsx` and `frontend/src/styles/shell.css`: the element inside `<main id="main">` that holds the route gets an opaque `--ground` fill, `max-width: 1240px` (a new token, `--content-max`), centred, so the decoration shows only in the gutters and between regions; full-width routes (the book hero, T028) can opt out with a modifier class. Header and footer fill with `--surface-chrome`. Check `contrast.spec.ts` still reports zero incompletes

- [X] T007a [P] Create `frontend/src/components/CoverFrame.tsx` per research R5 and ui §4: 2:3 frame, blurred fill from the smallest source (`aria-hidden`, `alt=""`), sharp image with `srcset` and `object-fit: contain`, the existing placeholder when there is no cover or the image fails (reuse `CoverArt`'s placeholder path rather than duplicating it)

**Checkpoint**: tokens, icons, the column, the cover frame. Stories can start, in parallel if staffed.

---

## Phase 3: User Story 1 - Pick a book from a grid of covers (Priority: P1) 🎯 MVP

**Goal**: the catalogue, search results and author pages show books as one-link cards with a 2:3
cover frame, plain-text authors, running time and an availability mark; pagination at the bottom.

**Independent Test**: [quickstart.md](./quickstart.md), Story 1.

### Tests for User Story 1

- [X] T008 [P] [US1] Rewrite the card assertions in `frontend/tests/a11y/catalogue.spec.ts`: every card shows title, authors as text (no author link inside a card), running time and exactly one of «Можна слухати» / «Аудіо незабаром» (true only for `BOOK` from `pages.ts`); one tab stop per card (SC-002: count focusable elements between the header and the pagination equals the number of cards); a click on the author text navigates to the book; every `.cover-frame` in a row has the same width and height (SC-003); no filter chips and no visible count; pagination present only with `paging-fixture.ts`
- [X] T009 [P] [US1] Update `frontend/tests/a11y/search.spec.ts` and `frontend/tests/a11y/authors.spec.ts` for cards: results and an author's books render as cards with plain-text authors; author links remain on the book page, the authors index and the author page heading; credit roles still named where 004 FR-033 shows them outside cards

### Implementation for User Story 1

- [X] T011 [US1] Create `frontend/src/components/BookCard.tsx` per ui §4: heading level prop, title link with stretched `::after`, `lang={book.language}` is not available on summaries so leave the title unmarked, authors as plain text joined as `AuthorLinks` joins them (extract the join into a shared helper in `frontend/src/components/AuthorLink.tsx` rather than copying it), running time via `formatRunningTime`, the mark from `book.hasRecording` with the small play icon from `icons.tsx`
- [X] T012 [US1] Rewrite `frontend/src/components/BookList.tsx` to render a `<ul>` grid of `BookCard`, taking the heading level; update its callers `frontend/src/routes/catalogue.tsx`, `frontend/src/routes/search.tsx`, `frontend/src/routes/author.tsx` (h2 on catalogue and search, h3 on the author page if it has h2 sections above the list)
- [X] T013 [US1] In `frontend/src/routes/catalogue.tsx`, remove the visible count line but keep the same text in a visually hidden polite status region, so 004 FR-014's announcement on paging still happens; heading «Каталог аудіокниг» per canvas; breadcrumbs above it
- [X] T014 [US1] Style cards, frame, marks and the grid in `frontend/src/styles/catalogue.css` per ui §4 (grid, gaps, type, `:focus-within` outline with `--focus`, link outline made transparent rather than removed, hover tint, lift only inside `@media (prefers-reduced-motion: no-preference)`), and pagination per ui §5 in the same file using the pagination chevrons from `icons.tsx` in `frontend/src/components/Pagination.tsx`; two columns below `40em`
- [X] T015 [US1] Run `pnpm lint`, `pnpm build`, and `pnpm --filter frontend test:a11y -- catalogue.spec.ts search.spec.ts authors.spec.ts contrast.spec.ts target-size.spec.ts`; fix what breaks. Save `screenshots/us1-catalogue-1440.png` and `screenshots/us1-catalogue-390.png` and compare with the canvas artboards «Каталог (десктоп)» and «Каталог (телефон)»

**Checkpoint**: US1 is shippable alone.

---

## Phase 4: User Story 2 - See the book, and where I stopped (Priority: P2)

**Goal**: the book page hero with backdrop, facts line, listen buttons and progress; chapter list
with per-chapter progress and «Ви зупинилися тут»; details panel.

**Independent Test**: [quickstart.md](./quickstart.md), Story 2.

### Tests for User Story 2

- [X] T016 [P] [US2] Create `frontend/tests/unit/progress.test.ts` (node `--test`, same style as `timeInWords.test.ts`) covering every rule in [data-model.md](./data-model.md) section 2: none, unknown chapter, started at 0 reads 1%, a few seconds reads 1%, one second before the end reads 99%, finished reads 100% with every chapter complete and no stopped chapter, per-chapter states before, at and after the stopped chapter, offset clamped to the chapter, book with no chapters
- [X] T017 [P] [US2] Create `frontend/tests/a11y/book-progress.spec.ts` using `session-fixture.ts` and the position API: signed out shows no progress; signed in not started shows none; a saved position in chapter 2 shows «Прослухано N%» with the expected N, chapter 1 announced «прослухано», chapter 2 «прослухано N%» and «Ви зупинилися тут», chapters 3 to 8 nothing; a finished position shows 100% and no «Ви зупинилися тут»; while playing, the progress text changes without a reload (FR-017); the hero has exactly one `h1`; details panel lists author links, running time, chapters, language and no narrator row
- [X] T018 [P] [US2] Create `frontend/tests/a11y/hero-contrast.spec.ts` per research R4: route the book's cover requests to a pure white image and then to a saturated one (Playwright `page.route`), screenshot the hero, and for every text node in `.book-hero` sample the pixels inside its box excluding glyph pixels (take the brightest background sample), compute the WCAG ratio against the node's computed colour, and assert at least 4.5 (3 for text 24 px and up)
- [X] T019 [US2] In `frontend/tests/a11y/contrast.spec.ts`, keep asserting zero `color-contrast` incompletes, filtering out only nodes whose target is inside `.book-hero`, with a comment pointing at `hero-contrast.spec.ts` and research R4; any other incomplete still fails. Update `frontend/tests/a11y/book.spec.ts` for the new structure (hero, «Про книжку», «Розділи», «Деталі») without weakening its existing assertions

### Implementation for User Story 2

- [X] T020 [P] [US2] Create `frontend/src/catalogue/progress.ts` with `bookProgress(book, position)` returning the `BookProgress` union of data-model.md section 2; pure, no React; T016 passes
- [X] T021 [P] [US2] Create `frontend/src/catalogue/useSavedPosition.ts` per research R3 by moving the read logic out of `frontend/src/components/ListenControl.tsx` (`readOffer` and the `saved`/`reading` state) so it returns `{ status: 'idle' | 'loading' | 'ready', position: ListeningPosition | null }` for one book, with ListenControl's rules on when to read
- [X] T022 [US2] Change `frontend/src/components/ListenControl.tsx` to take the saved position from its parent instead of reading it, keeping every state and name it has today, and draw its play icon from `icons.tsx` (ui §6: primary 56 px pill, secondary outlined); `listening-position.spec.ts` and `player.spec.ts` pass unchanged
- [X] T023 [P] [US2] Create `frontend/src/components/BookProgress.tsx` per ui §6: visible «Прослухано N%», `aria-hidden` bar on `--track` with `--action` fill, reserved height while `loading`, nothing for `none` or `unknown`
- [X] T024 [US2] Extend `frontend/src/components/ChapterList.tsx` per ui §7: takes the `BookProgress`; per-row progress bar (`aria-hidden`), visually hidden «прослухано» / «прослухано N%», visible «Ви зупинилися тут» on the stopped chapter, row tint; keeps the play buttons, the «Зараз грає» mark and the list semantics; row grid per ui §7 with the play icon from `icons.tsx`
- [X] T025 [P] [US2] Create `frontend/src/components/BookDetailsPanel.tsx` per ui §7 (`aside` with `h2` «Деталі», `dl` of Автор with `AuthorLinks`, Тривалість, Розділів, Мова, and Озвучує only when `book.narrator` is set); the language shown by its Ukrainian name (reuse whatever the book page uses today, or add a small map in `frontend/src/catalogue/language.ts` if none exists). As built: `frontend/src/catalogue/facts.ts`, with `languageName` from `Intl.DisplayNames` and `chaptersInWords`
- [X] T026 [US2] Create `frontend/src/components/BookHero.tsx` per ui §6 and research R4: backdrop from the smallest cover source (as built, an element the hero's size whose pseudo-elements draw the image and the scrim; research R4) with `--player-backdrop` filter, solid `--hero-scrim` layer, breadcrumbs, `CoverFrame` at 280 px, «Аудіокнига» label, `h1` with the existing ref, `tabIndex={-1}` and `lang`, authors via `AuthorLinks`, the facts line with `aria-hidden` separators, `ListenControl`, `BookProgress`; no backdrop image when there is no cover
- [X] T027 [US2] Rebuild the component tree of `frontend/src/routes/book.tsx`: `useSavedPosition`, `bookProgress` fed by the saved position or, when `player.state.book?.slug === book.slug`, the player's chapter and `useProgress().elapsed` (FR-017); `BookHero`, then the two-column body (description section «Про книжку», `ChapterList`, `BookDetailsPanel`); keep `loader`, `clientLoader`, `handle`, `meta({ loaderData })` and the focus effect exactly as they are; remove the «Повернутися до каталогу» link only if the breadcrumbs now cover it (they do)
- [X] T028 [US2] Make the book route full width in the frame from T007 (opt-out modifier) and style hero, progress, two-column body, chapter rows and details panel in `frontend/src/styles/catalogue.css` per ui §6 and §7, stacking below `40em`
- [X] T029 [US2] Run `pnpm --filter frontend test:unit`, `pnpm lint`, `pnpm build`, and `pnpm --filter frontend test:a11y -- book.spec.ts book-progress.spec.ts hero-contrast.spec.ts contrast.spec.ts listening-position.spec.ts player.spec.ts high-contrast.spec.ts`; save `screenshots/us2-book-1440.png` and `screenshots/us2-book-390.png` (signed in, partway) and compare with «Сторінка книжки (десктоп)»

**Checkpoint**: US1 and US2 both work independently.

---

## Phase 5: User Story 3 - Choose how far the skip buttons jump (Priority: P3)

**Goal**: icon-exact player, style A skip buttons with the chosen numbers, rising confirmation, and
the settings sheet with two interval groups remembered on the device.

**Independent Test**: [quickstart.md](./quickstart.md), Story 3.

### Tests for User Story 3

- [X] T030 [P] [US3] Create `frontend/tests/unit/skipIntervals.test.ts`: defaults 10/10, each of 5/10/15/30 round-trips, an invalid number, bad JSON, a missing side and a throwing `localStorage` each fall back per side
- [X] T031 [P] [US3] Create `frontend/tests/a11y/player-settings.spec.ts`: the settings button sits after the speed control in the expanded view with `aria-haspopup="dialog"`; opening it moves focus to the checked «назад» choice; two fieldsets with legends «Крок перемотки назад» / «Крок перемотки вперед», four radios each, no speed control inside; choosing 15 and 30 renames the buttons «Назад на 15 секунд» / «Вперед на 30 секунд» and their visible numbers read 15 and 30; Escape closes and returns focus; six keystrokes suffice (SC-007); a press moves `currentTime` by 15 / 30; a reload keeps 15 / 30; the media session `seekbackward` / `seekforward` handlers move by 15 / 30 even when called with a different `seekOffset`; the confirmation «−15» appears on press and is `aria-hidden`; under `reducedMotion: 'reduce'` it never appears; axe has no violations with the sheet open
- [X] T032 [P] [US3] Update `frontend/tests/a11y/player-controls.spec.ts`, `player-layout.spec.ts` and `player-media-session.spec.ts` for the new icons and the settings button; names at the default stay «Назад на 10 секунд» / «Вперед на 10 секунд»; assert no element named for a sleep timer, saving, «Ще дії» or «Меню» exists (FR-032)

### Implementation for User Story 3

- [X] T033 [P] [US3] Create `frontend/src/player/skipIntervals.ts` mirroring `frontend/src/player/playbackRate.ts`: `SKIP_CHOICES = [5, 10, 15, 30]`, `readSkipIntervals()`, `writeSkipIntervals()`, key `voxlib.skipIntervals`, per [data-model.md](./data-model.md) section 3; T030 passes
- [X] T034 [US3] In `frontend/src/player/PlayerProvider.tsx`, replace `SKIP_SECONDS` with state initialised from `readSkipIntervals()`, expose `skipIntervals` and `setSkipIntervals` (which writes) on the context type, and make `skipBack` / `skipForward` use them; update their doc comments; chapter-edge rules unchanged
- [X] T035 [US3] In `frontend/src/player/mediaSession.ts`, remove its `SKIP_SECONDS`, take the intervals from the handlers (or a getter) and ignore `details.seekOffset` for `seekbackward` / `seekforward` (research R7), with a comment saying why
- [X] T036 [P] [US3] Create `frontend/src/player/SkipButton.tsx` per ui §9 and research R9: the button with the style A icon from `icons.tsx` at the given size and stroke, the name from the interval, and the keyed `aria-hidden` confirmation rendered only when `prefers-reduced-motion` is not `reduce` (read through `matchMedia` with a subscription, as `useShortViewport` in `Player.tsx` does)
- [X] T037 [P] [US3] Create `frontend/src/player/PlayerSettings.tsx` per ui §10 and research R8: the settings button and a `<dialog>` opened with `showModal()`, two fieldsets of native radios, `autofocus` on the checked back choice, immediate apply through `setSkipIntervals`, close button, native `cancel` for Escape, focus returned to the button on `close`, `aria-expanded` kept in step
- [X] T038 [US3] In `frontend/src/player/Player.tsx`, delete the private icon functions and use `icons.tsx`; use `SkipButton` in the bar (24 px, stroke 2) and the expanded view (30 px, stroke 1.8); put `PlayerSettings` immediately after `SpeedControl` in the expanded view only; keep `SpeedControl` a native select with the gauge icon; nothing for timer, save or «Ще дії»
- [X] T039 [US3] Style the skip confirmation (rise about 12 px and fade over 600 ms, no animation rule outside `prefers-reduced-motion: no-preference`), the settings button, and the bottom sheet per ui §10 (`::backdrop` dimmed with a token, sheet fixed to the bottom, choices as pills with `--focus` ring on the focused radio's pill) in `frontend/src/styles/player.css`; forced colours keep the checked choice distinguishable (border, not only fill)
- [X] T040 [US3] Run `pnpm --filter frontend test:unit`, `pnpm lint`, `pnpm build`, and `pnpm --filter frontend test:a11y -- player-settings.spec.ts player-controls.spec.ts player-layout.spec.ts player-media-session.spec.ts player.spec.ts player-recovery.spec.ts target-size.spec.ts high-contrast.spec.ts`; save `screenshots/us3-player-1440.png` and `screenshots/us3-settings-390.png` and compare every icon with [contracts/icons.md](./contracts/icons.md) and the artboards «Розгорнутий програвач (десктоп)» and «Перемотка: вибір кроку», option 3

**Checkpoint**: US3 works with or without US1 and US2.

---

## Phase 6: User Story 4 - Search and the account from the header (Priority: P4)

**Goal**: header per canvas with an icon-only search field (collapsible on phones), the avatar
account disclosure, and the footer.

**Independent Test**: [quickstart.md](./quickstart.md), Story 4.

### Tests for User Story 4

- [X] T041 [P] [US4] Update `frontend/tests/a11y/header-search.spec.ts` and `frontend/tests/a11y/shell.spec.ts`: no submit button in the header; Enter searches; the magnifier is not announced; the label stays; still one search landmark per page; at 390 px the nav links are visible and search is a «Пошук» link that reveals and focuses the field, Escape hides it and refocuses «Пошук»; with `javaScriptEnabled: false`, «Пошук» navigates to `/search` where the field is visible; footer holds the sentence, «Про проєкт» and the font licence link. Grep `frontend/tests/a11y` for any other spec that presses the header's submit button (by role or by «Шукати») and change it to press Enter in the field
- [X] T042 [P] [US4] Update the sign-out helpers in `frontend/tests/a11y/session-fixture.ts` / `frontend/tests/a11y/account-support.ts` to open the avatar before activating «Вийти», and extend `frontend/tests/a11y/signed-in.spec.ts` and `account-sign-out.spec.ts`: the avatar shows the first letter, its name contains the address, `aria-expanded` toggles, the panel shows the address, Escape and an outside click close it and return focus; signing out still saves the position and clears the player. Grep `frontend/tests/a11y` for every spec that activates «Вийти» or reads the address from the header directly (player, listening-position, signed-in, account specs) and route them through the updated helper

### Implementation for User Story 4

- [X] T043 [P] [US4] Rework `frontend/src/components/HeaderSearch.tsx` per research R12 and ui §2: remove the submit button, add the magnifier from `icons.tsx` inside the field, add the phone «Пошук» `<a href="/search">` that, with scripts, prevents navigation, reveals and focuses the field and collapses it on Escape or empty blur; revealed from the first render on `/search`; everything 004 required of the field (label, rotating placeholder rules, suggestions, focus return after submit) unchanged
- [X] T044 [P] [US4] Rework `frontend/src/components/SessionMenu.tsx` per research R13 and ui §3: signed in renders the avatar disclosure and panel with the address and the existing «Вийти» flow; signed out and loading unchanged; landmark unchanged; Escape and outside click close and refocus
- [X] T045 [US4] Update `frontend/src/components/SiteHeader.tsx` and `frontend/src/components/SiteFooter.tsx` to the canvas order and text (footer sentence «{SITE_NAME}, бібліотека українських аудіокниг», no dash), and style header, nav current state, search field, avatar, panel and footer in `frontend/src/styles/shell.css` per ui §2, §3 and §11, with the phone layout below `40em`
- [X] T046 [US4] Run `pnpm lint`, `pnpm build`, and `pnpm --filter frontend test:a11y -- shell.spec.ts header-search.spec.ts signed-in.spec.ts account-sign-out.spec.ts account-sign-in.spec.ts search.spec.ts target-size.spec.ts contrast.spec.ts high-contrast.spec.ts`; save `screenshots/us4-header-1440.png` and `screenshots/us4-header-390.png`

**Checkpoint**: US4 works independently.

---

## Phase 7: User Story 5 - See the library's texture behind the pages (Priority: P5)

**Goal**: the grain and the «AUDIO library» watermark visible in the gutters, never behind text,
gone under increased contrast.

**Independent Test**: [quickstart.md](./quickstart.md), Story 5.

- [X] T047 [US5] Take `screenshots/us5-before-1440.png` of `/books`. Then, per research R10, widen `--ground-grain-lo` / `--ground-grain-hi` in `frontend/src/styles/tokens.css`, raise the grain tile's opacity and the watermark fill in `frontend/src/styles/ground.css` until both are plainly visible at 100% zoom in the gutters on an ordinary display, keeping the watermark smaller than any heading; update the band floor and the "on ground" rows in `frontend/scripts/check-design-tokens.mjs` with a comment recording the new measured values and why they moved (006 FR-044)
- [X] T048 [US5] Add to `frontend/tests/a11y/contrast.spec.ts` (or a new `ground.spec.ts`) a visibility check: in the gutter of `/books` at 1440 px, the sampled pixel luminance has a spread above a floor that the old values fail, so the grain cannot silently fade again; keep the existing band sampling; confirm `high-contrast.spec.ts` still sees a plain ground
- [X] T049 [US5] Run `pnpm lint` and `pnpm --filter frontend test:a11y -- contrast.spec.ts high-contrast.spec.ts typography.spec.ts`; take `screenshots/us5-after-1440.png` and `screenshots/us5-after-390.png`

**Checkpoint**: all five stories done.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T050 [P] Apply the new frame, tokens and breadcrumbs styling to the pages the canvas does not draw (landing, authors index, author page heading, search, about, account screens, not found) in `frontend/src/styles/*.css` only, without layout changes (FR-043); `addresses.spec.ts`, `landing.spec.ts`, the account specs and `typography.spec.ts` pass
- [X] T051 [P] Record in `CLAUDE.md` (then `pnpm exec prettier --write CLAUDE.md`) the gotchas this feature found that are not already there, at minimum the hero's axe allowance and its replacement spec, and the grain visibility floor
- [X] T052 [P] Update `docs/ARCHITECTURE.md` where it describes the catalogue list shape or the player's fixed skip interval
- [X] T053 Run the full CI parity set from [quickstart.md](./quickstart.md) ("Whole suite and CI parity"), with an API restart before the full `test:a11y` run, and fix anything red
- [X] T054 Walk [quickstart.md](./quickstart.md) top to bottom by hand at 1440 and 390 px, with the keyboard only for Stories 1, 3 and 4, and compare every screen with its canvas artboard (SC-001); mark any deviation in the pull request

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: T001 → T002, T001 → T003 (needs the API). T004 → T005. T001 and T004 in
  parallel.
- **Foundational (Phase 2)**: T006 needs nothing but T004's tokens for colour; T007 needs T004.
  Blocks every story.
- **Stories (Phases 3 to 7)**: each depends only on Phases 1 and 2.
  - US1 needs T003 (types with `hasRecording`).
  - `CoverFrame` (T007a) is foundational, so US2 does not wait for US1.
  - US3, US4 and US5 share no files with US1 or US2 apart from `contrast.spec.ts` (US2 T019 and
    US5 T048 both edit it: do them in sequence).
- **Polish (Phase 8)**: after the stories it touches.

### Within each story

Tests first and failing, then pure modules, then components, then the route, then CSS, then the
story's check task.

### Parallel opportunities

- Phase 1: T001 ∥ T004.
- Phase 2: T006 ∥ T007.
- Across stories: US3 (player files only) ∥ US4 (header files only) ∥ US5 (ground files only) ∥ US1.
- Inside US2: T016 ∥ T017 ∥ T018, then T020 ∥ T021 ∥ T023 ∥ T025.
- Inside US3: T030 ∥ T031 ∥ T032, then T033 ∥ T036 ∥ T037.

## Parallel Example: User Story 3

```text
T030 skipIntervals.test.ts   ∥   T031 player-settings.spec.ts   ∥   T032 existing player specs
T033 skipIntervals.ts        ∥   T036 SkipButton.tsx            ∥   T037 PlayerSettings.tsx
then T034 PlayerProvider → T035 mediaSession → T038 Player.tsx → T039 player.css → T040 checks
```

## Implementation Strategy

### MVP first

Phases 1 and 2, then US1. Stop and validate: the catalogue alone is the visible proof of the new
design and can ship.

### Incremental delivery

US1 → US2 → US3 → US4 → US5, each checked and committed on its own, then Polish. One pull request
for the feature, squash merged.

### Notes

- Commit after each story's check task, Conventional Commits with scope `web` (or `api` for T001
  to T003).
- Do not touch `.Model`, `.Dal`, `.Orchestrator` or `.Platform`.
- New UI copy is Ukrainian and has no em dashes.

## Phase 9: Convergence

- [X] T055 Say on the book page of a book without a recording that its audio is coming soon, matching the card's «Аудіо незабаром», in `frontend/src/components/ListenControl.tsx` and the specs that assert the old sentence (`frontend/tests/a11y/book.spec.ts`, `frontend/tests/a11y/player.spec.ts`) per US2/AC6 (partial)
