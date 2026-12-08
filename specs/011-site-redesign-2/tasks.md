# Tasks: Site Redesign 2 and Book Notes

**Input**: spec.md, plan.md, research.md (R1 to R13), data-model.md, contracts/notes.md,
contracts/ui.md. Design source: canvas page «Редизайн 2».

**Format**: `- [ ] T### [P?] [Story] Description with file path`. [P] = can run in parallel with
the other [P] tasks of its phase (different files). Tests are written before the code they test,
and must fail first.

**Order**: Phase 1 → 2 → US1 → US4 → US3 → US2 → Polish (plan.md "Order and agents"). Agent A
does T001 to T046, agent B does T047 to T079, then both finish with their own full checks.

## Phase 1: Setup

- [x] T001 Read CLAUDE.md (repo) Gotchas in full, spec.md, plan.md, research.md, contracts/ui.md.
  Confirm `curl -s localhost:5080/health` answers and port 5173 serves; if not, start `pnpm dev`
  as CLAUDE.md describes (detached, wait for the API first)
- [x] T002 Add the three tokens from data-model.md to `frontend/src/styles/tokens.css`, each with
  a comment in the file's style saying what it is for and what it measures against; add the
  constrained pairs (`--scroll-thumb` on `--ground` and on `--surface` ≥ 3:1) to
  `frontend/scripts/check-design-tokens.mjs`; `pnpm lint` passes

## Phase 2: Foundational (blocks US1 and US2)

- [x] T003 [P] Unit test for the speed list and clamp (R13) in
  `frontend/tests/unit/playbackRate.test.ts`: seven rates 0.5 to 2; a stored 2.5 or 3 reads as 2;
  a stored 0.3, "abc" or nothing reads as 1. Run it: it fails
- [x] T004 Change `PLAYBACK_RATES` and `readPlaybackRate()` in
  `frontend/src/player/playbackRate.ts` to pass T003; update the doc comment
- [x] T005 Create `frontend/src/player/PlayerSheet.tsx` (R4): `<dialog>` + `showModal()`; props
  `title`, `titleId`, `opener` (ref of the element that opened it), `onClose`, `initialFocus`
  (ref), `children`; heading `<h2>` labels the dialog; close button «Закрити»; Escape closes and
  is stopped there (as `PlayerSettings` does today); a press on the backdrop closes; on close,
  focus returns to `opener`. Placement: at `(min-width: 40em)` fixed above the opener's rect,
  centred on it and clamped inside the viewport with `--space-4` margins, recomputed on resize;
  below 40em a bottom sheet with a decorative grabber
- [x] T006 Add the sheet, chip and grabber styles to `frontend/src/styles/player.css` from the
  canvas («Листи програвача і нотатки»): opaque `--surface` fill, `--border-structural` border,
  radius 20px (22px top corners on phones), `--shadow-region`, padding `--space-5`; chips are
  native radios in labels (R5): 44px tall, radius 22px, `--border-control` border, `--surface-sunk`
  fill, checked = `--action` fill and `--on-action` text plus a check glyph so the state is not
  colour alone; focus ring on the chip from the input's `:focus-visible`; `::backdrop` uses
  `--sheet-backdrop`. Tokens only, no literals

## Phase 3: User Story 1, player actions (P1)

**Goal**: one dock, one sheet shape, speeds to 2× (spec US1). **Independent test**: spec US1.

- [x] T007 [US1] Write `frontend/tests/a11y/player-sheets.spec.ts` (reuse the signed-in state the
  player specs use): for each of Speed, Timer, Skip step: opens from the dock with Enter, focus on
  the checked radio, arrows change the value, Enter closes (speed, timer) and focus is back on the
  dock item, Escape and a backdrop press close, axe has no violations with the sheet open, at
  1440px the sheet's bottom edge is above the dock item's top edge, at 390px the sheet touches the
  viewport bottom. The bar's speed button opens the speed sheet. Run it: it fails
- [x] T008 [US1] Extend `frontend/tests/a11y/player-layout.spec.ts`: at 320, 390, 768 and 1440 px
  the dock's items share one `offsetTop` and one height (SC-001), none overflows its box
- [x] T009 [US1] Create `frontend/src/player/SpeedSheet.tsx`: fieldset of seven radios (labels via
  `rateLabel`), applies on change through the existing rate setter, closes on pointer activation or
  Enter (R5), hint «Запам'ятовується на цьому пристрої.»
- [x] T010 [US1] Turn `frontend/src/player/SleepTimerControl.tsx` into the dock item plus the timer
  sheet content: remove the menu, keep every timing behaviour and the accessible name wording of
  009; running state shows «Зупиниться через», the remaining time (mm:ss) and «Вимкнути»; radios
  for the five durations; choosing closes (R5)
- [x] T011 [US1] Turn `frontend/src/player/PlayerSettings.tsx` into the skip-step sheet content in
  `PlayerSheet` (title «Крок перемотки», fieldsets «Назад» and «Вперед»), remove the gear button;
  keep storage and defaults
- [x] T012 [US1] Add `variant="dock"` to `frontend/src/library/SaveToggle.tsx`: same behaviour and
  names, drawn as a dock item (icon above «Зберегти» / «Збережено», filled bookmark when saved)
- [x] T013 [US1] In `frontend/src/player/Player.tsx` replace `.player__actions` with the dock
  (R6): Speed (opens `SpeedSheet`), timer, Save (dock variant), Skip step (opens the skip sheet);
  `role="group"` named «Дії програвача»; items per contracts/ui.md with `aria-haspopup="dialog"`
  and `aria-expanded`. Remove the old `SpeedControl` select and the «Ще дії» comment
- [x] T014 [US1] The bar's speed control in `Player.tsx` becomes a button «1,25×» named
  «Швидкість: 1,25×» opening the same `SpeedSheet` anchored to it (wide screens only, as today)
- [x] T015 [US1] Dock styles in `frontend/src/styles/player.css` (R6, canvas artboards
  «Розгорнутий програвач» and «Програвач (телефон)»): grid of equal columns, 62px items, icon
  above a 12px semibold word, `--surface-sunk` fill, on-state `--badge-listen` /
  `--badge-listen-text`, max 480px wide on wide screens, full width less `--space-2` per side on
  phones, never wraps
- [x] T016 [US1] Update `frontend/tests/a11y/player-settings.spec.ts`,
  `player-sleep-timer.spec.ts` and `player-controls.spec.ts` (drop «2,25×» to «3×» expectations,
  the select, the gear and the timer menu; assert the sheet equivalents). Every scenario they
  covered stays covered
- [x] T017 [US1] Run the player specs (`pnpm --filter frontend exec playwright test
  tests/a11y/player*.spec.ts`) and T003; fix until green

**Checkpoint**: US1 complete and demonstrable on its own.

## Phase 4: User Story 4, catalogue, ground, scrollbar, hero (P4, done second: same stylesheets)

**Goal**: spec US4. **Independent test**: spec US4.

- [x] T018 [P] [US4] Write `frontend/scripts/generate-ground-texture.mjs` (R1): seeded generator,
  768 tile, elements and budget as R1, two colours read from `tokens.css` (`--ground-cut`,
  `--ground-grain-hi`) by parsing the file, wrap copies only where they intersect the tile,
  one-decimal coordinates; writes `frontend/src/assets/ground-plate.svg`. Run it; check the file is
  under 120 KB raw (FR-029) and commit-ready
- [x] T019 [US4] `frontend/src/styles/ground.css`: `.ground__grain` becomes `.ground__plate` using
  the SVG (imported URL so Vite fingerprints it), 768px tile, no opacity; the watermark classes
  for cut, lip and face (R2). Rewrite the comments that described the old grain so they describe
  the plate and the stamp, keeping the band reasoning
- [x] T020 [US4] `frontend/src/components/Ground.tsx`: three text layers per placement, tile 460 by
  220, stagger 230 and twin at -230 (R2); keep and update the long comment's arithmetic for «ZALIZNA
  biblioteka» at weight 700
- [x] T021 [US4] `frontend/tests/a11y/contrast.spec.ts`: keep the band test; change «the decorated
  ground at desktop width» to the 1st/99th percentile spread (R3); measure it on the catalogue and
  beside a book body, set the floor below the measurement with a margin, and write the measured
  values in the comment. Update the CLAUDE.md gotcha «The grain is held visible by a floor» to the
  new statistic and numbers
- [x] T022 [US4] Cover label (R9) in `frontend/src/components/BookCard.tsx` and
  `frontend/src/styles/catalogue.css`: label after the meta line in the DOM, positioned over the
  cover's top-left at `--space-2`, opaque fills per R9, glyph `aria-hidden`; meta keeps only the
  running time. Works with the no-cover placeholder
- [x] T023 [US4] Update the specs that read availability from the meta line
  (`catalogue.spec.ts`, `library.spec.ts`, `search.spec.ts`, `authors.spec.ts`, any other found
  with `grep -rn "Можна слухати\|Аудіо незабаром" frontend/tests`) and add an assertion that every
  card's label has the same offset from its cover's corner at 1440 and 390 px (SC-006)
- [x] T024 [US4] Scrollbars (R10) in `frontend/src/styles/base.css` and the panel classes in
  `player.css` and `shell.css`; `--scroll-thumb`, hover `--border-control`
- [x] T025 [US4] `frontend/src/components/BookHero.tsx`: remove the «Аудіокнига» eyebrow, facts as
  one comma-joined line («12 год 18 хв, 8 розділів, українська», the language lowercased in the
  middle of a sentence); update `book.spec.ts` / `hero-contrast.spec.ts` if they assert either
- [x] T026 [US4] Run `contrast.spec.ts`, `high-contrast.spec.ts`, `catalogue.spec.ts`,
  `book.spec.ts`, `hero-contrast.spec.ts`; fix until green

**Checkpoint**: US1 and US4 complete.

## Phase 5: User Story 3, navigation (P3)

**Goal**: spec US3. **Independent test**: spec US3.

- [x] T027 [US3] Write `frontend/tests/a11y/nav-drawer.spec.ts`: at 390px the header has the
  wordmark, «Пошук» and «Меню» on one line and no nav links visible; «Меню» opens the drawer with
  `aria-expanded="true"`; Tab cycles inside; Escape, «Закрити меню» and a backdrop press close and
  return focus to «Меню»; following «Автори» closes it and lands on the authors page; signed out
  shows «Увійти» and «Створити обліковий запис», signed in shows the address, «Моя бібліотека» and
  «Вийти» (and «Вийти» signs out); the current section is `aria-current="page"`; widening to
  1280px closes it; axe with the drawer open; with JavaScript disabled «Меню» is a link to
  `#site-map` and that target holds every section link. Run it: it fails
- [x] T028 [US3] Create `frontend/src/components/NavDrawer.tsx` (R7) and its styles in
  `frontend/src/styles/shell.css` (canvas «Меню (телефон)»): `<dialog>` from the inline end, 320px
  at most 85vw, opaque `--surface-chrome`, links 52px with icons (icons from `icons.tsx`, add any
  missing ones there), current link with `--badge-listen` fill and an inline-start bar, account
  block at the bottom on `--surface`
- [x] T029 [US3] `frontend/src/components/SiteHeader.tsx` and `shell.css`: phone header one line
  (wordmark, search toggle, «Меню»), nav and session menu hidden below 40em; «Меню» is a link to
  `#site-map` until hydrated, then a button opening `NavDrawer`; the search field, when revealed,
  takes its own line under the header row
- [x] T030 [US3] `frontend/src/components/SiteFooter.tsx`: the footer nav gets `id="site-map"` and
  gains «Каталог», «Автори» (and «Моя бібліотека» when signed in) before its current links
- [x] T031 [US3] Desktop: «Моя бібліотека» as the last `NavLink` in `SiteHeader.tsx` for a
  signed-in person (R8); assert in `shell.spec.ts` that its arrival moves no other link (compare
  the other links' boxes before and after the session resolves)
- [x] T032 [US3] Update `shell.spec.ts`, `header-search.spec.ts`, `signed-in.spec.ts`,
  `target-size.spec.ts`, `landing.spec.ts` and any other spec that asserts the old phone header or
  the visible phone nav (`grep -rn "Основна навігація\|site-nav" frontend/tests`)
- [x] T033 [US3] Run the navigation and shell specs; fix until green

**Checkpoint**: US1, US4, US3 complete. Agent A: run the full checks (T046) and hand over.

## Phase 6: User Story 2, notes (P2)

**Goal**: spec US2. **Independent test**: spec US2.

### Server (tests first)

- [x] T047 [US2] Write `backend/tests/VoxLib.Api.Tests/Notes/NotesApiTests.cs` following
  `Library/` tests and their fixture: create (201, Location, body shape), list ordering
  (chapter, offset, created), update text (200, updatedAt moves, moment unchanged), delete (204,
  idempotent), validation (empty, whitespace, 2001 chars, negative offset, missing fields → 400
  with field errors), unknown book and unknown chapter position → 404, the 501st note on a book →
  409 (insert 500 through the store, not the API, for speed), another account's note: list
  excludes it, PUT and DELETE answer 404 and 204 and leave it intact, signed out → 401 with
  `Cache-Control: no-store`, every 200 carries `no-store`, writes without the antiforgery header
  → 400. Run: fails
- [x] T048 [US2] `backend/src/VoxLib.Model/Notes/`: `BookNote`, `INoteStore`, `NoteLimits` (R11)
- [x] T049 [US2] `backend/src/VoxLib.Orchestrator/Notes/BookNotes.cs` with outcome enums; register
  it where `PersonalLibrary` is registered
- [x] T050 [US2] `backend/src/VoxLib.Dal/Notes/BookNoteDao.cs`, `BookNoteStore.cs`, the entity
  configuration in the DbContext (table, FKs with cascade, index), registration
- [x] T051 [US2] Migration: `dotnet tool restore`, then `dotnet ef migrations add BookNotes
  --project backend/src/VoxLib.Dal`; check the generated SQL matches data-model.md; apply it to
  the development database
- [x] T052 [US2] `backend/src/VoxLib.Api/Notes/NotesEndpoints.cs` and contracts per
  contracts/notes.md; map it in `Program.cs` next to the library; OpenAPI names and summaries like
  the library's
- [x] T053 [US2] `dotnet test backend/VoxLib.slnx` green; `dotnet format backend/VoxLib.slnx`

### Client

- [x] T054 [US2] Restart the API so 5080 serves the new endpoints (CLAUDE.md: kill by PID, check
  the port is free, start detached, wait for /health); `pnpm --filter frontend gen:api-types`
- [x] T055 [US2] Write `frontend/tests/a11y/notes.spec.ts` (sign in once per file, store state as
  the player specs do): add two notes at different moments from the dock (playback pauses while
  the sheet is open and resumes after save), empty text refused with words, reload keeps them,
  the «Нотатки» tab lists them in book order with the count, playing from a note moves the
  position to its moment, edit in place, delete with confirm, polite announcements, «Мої нотатки»
  on the book page lists them and is absent with none, signed out: no notes UI on the book page,
  a second account sees none, axe with the composer open, with the tab selected, and on the book
  page. Run: fails
- [x] T056 [US2] `frontend/src/api/notes.ts` (R12), writes through `send`
- [x] T057 [US2] `frontend/src/notes/NotesProvider.tsx` (per-slug cache, account passed into reads,
  cleared on sign-out), mounted beside `SavedBooksProvider`
- [x] T058 [US2] `PlayerProvider.tsx`: `pauseForNote()` / `resumeAfterNote(token)` and the current
  moment (R12); unit-level behaviour covered by T055
- [x] T059 [US2] `frontend/src/notes/NoteSheet.tsx` on `PlayerSheet`: moment and chapter, textarea
  with remaining-characters hint under 200 left, max 2000, empty refusal, save and cancel, error in
  words, announcements
- [x] T060 [US2] Dock item «Нотатка» in `Player.tsx` between timer and save (contracts/ui.md)
- [x] T061 [US2] `frontend/src/notes/NoteList.tsx` (moment button, chapter, text, edit in place,
  delete with confirm) and `NotesTab.tsx` (tablist «Розділи» / «Нотатки N» over the chapter panel
  in `Player.tsx`, APG tabs, empty state); styles in `player.css` from the canvas
- [x] T062 [US2] `frontend/src/notes/BookNotes.tsx` in the book page's side column after «Деталі»
  (signed in, at least one note); styles in `catalogue.css` or the book page's stylesheet
- [x] T063 [US2] Run `notes.spec.ts` and the player specs; fix until green

## Phase 7: Polish (each agent for its own part)

- [x] T046 [Agent A] Full checks (CLAUDE.md CI section plus `pnpm --filter frontend test:unit` and
  the whole `test:a11y` once); restart the dev server first if styles look stale (critical.css
  gotcha); report what changed, test counts, and anything left
- [x] T077 [US2] Docs: add a CLAUDE.md gotcha only if implementation found a new trap; mention notes
  in `docs/ARCHITECTURE.md` where the personal library is described
- [x] T078 [US2] Canvas parity check: compare the shipped notes UI with the canvas artboards and
  list any difference in the hand-over report
- [x] T079 [Agent B] Full checks as T046, including `dotnet format --verify-no-changes` and
  `dotnet test`; report

## Dependencies

- T002 before any task using the new tokens. T004 before T009. T005 and T006 before T009 to T014
  and before T059. US1 before US2 (the dock and the sheet). US4's T019/T020 before T021.
- Backend T047 to T053 before T054; T054 before T056.

## Parallel opportunities

T003 with T005; T018 with T022 and T024; inside US2, T048 to T050 are separate projects but share
the DbContext, so run them in order. Agents A and B never run at the same time (shared dev
servers and rate limiter).
