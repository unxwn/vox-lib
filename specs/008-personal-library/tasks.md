---
description: 'Task list for the personal library'
---

# Tasks: Personal Library

**Input**: Design documents from `specs/008-personal-library/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: included. The constitution (VI) requires behaviour changes to ship with tests, and the
quickstart's table names the test that proves each success criterion.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: US1 to US3, the user stories in [spec.md](./spec.md)

## Path Conventions

Repository root is `/workspaces/vox-lib`. Backend under `backend/`, frontend under `frontend/`.
Paths below are from the repository root.

## Reading the sequence

- Every interface decision is in [contracts/ui.md](./contracts/ui.md) (cited as "ui §N"), every
  wire shape in [contracts/library.yaml](./contracts/library.yaml), every rule in
  [data-model.md](./data-model.md). Research entries are cited as R1 to R13.
- Colours only through tokens; no new token is needed (ui.md). `pnpm lint` rejects a colour literal
  outside `tokens.css` and any `outline: none`.
- After every stylesheet change, confirm the dev server serves it before running Playwright, and
  restart `pnpm dev` if not (CLAUDE.md). Wait for `curl -s localhost:5080/health` before warming the
  web server.
- Every new browser spec signs in through the rate-limited account screens. Restart the API between
  full `test:a11y` runs (CLAUDE.md).
- Every state-changing call goes through `send` in `frontend/src/api/account.ts` (R5, CLAUDE.md).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: a known-good starting point, so every later failure belongs to this feature.

- [x] T001 Run the CI parity set from [quickstart.md](./quickstart.md) ("Whole suite and CI parity") on the untouched branch and note any failure that predates this feature (for example the flaky `header-search.spec.ts` case in `docs/BACKLOG.md`), so it is not mistaken for a regression later

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: both resources end to end, the regenerated types, the client's API module, the shared
saved-state store, the bookmark icon and the card of a book in progress. Every story uses some of
these, and no story starts before they are done.

### Tests for the foundation (write first, see them fail)

- [x] T002 [P] Create `backend/tests/VoxLib.Api.Tests/Library/SavedBooks.cs`, a helper in the shape of `backend/tests/VoxLib.Api.Tests/Listening/Positions.cs`: `PathFor(slug)`, `PutAsync` and `DeleteAsync` (with the antiforgery header, and an overload that sends a given token or none), `ReadAsync` (item, null on 404), `ListAsync` (collection), `StoredForAccountAsync` (rows read from the table), `SetPublicationAsync(bookId, state)`, and `OwnBookAsync(recorded)` reusing `Positions`' own-book builder
- [x] T003 [P] Create `backend/tests/VoxLib.Api.Tests/Library/SavedBookTests.cs` in the account collection, per research R13: anonymous `401` on all four operations; save then read the item and the collection; saving twice keeps `savedAt`; remove, then the item is `404`; removing a book that is not saved, and an unknown slug, is `204`; a book without a recording can be saved; an unknown slug and a draft book (`SampleCatalogue.DraftSlug` or an own book set to draft) are `404` on `PUT` and store nothing; two accounts never see each other's saves; `PUT` and `DELETE` without a token, and with a token issued to another identity, are `400` with the antiforgery problem title; `Cache-Control: no-store` and `X-Robots-Tag: noindex` on every answer, `401` included
- [x] T004 [P] Create `backend/tests/VoxLib.Api.Tests/Library/SavedBookLifecycleTests.cs`: the collection is newest first, ties by slug; a saved own book whose chapters lose their recording keys stays in the collection with `hasRecording: false` (FR-027); setting a saved book to draft removes it from the item and the collection while `StoredForAccountAsync` still counts it, and setting it back returns it with the same `savedAt` (SC-008); deleting the book removes the row; deleting the account row removes its saves (FR-028)
- [x] T005 [P] Create `backend/tests/VoxLib.Api.Tests/Listening/ListeningPositionListTests.cs`: anonymous `401`; with three own recorded books (one finished), `finished=false` returns the two unfinished and absent `finished` returns all three; order by `updatedAt` newest first; `limit=1` returns the newest; `limit=0`, `limit=101` and `limit=abc` are `400`; a draft book, a book whose chapters lose their recording keys, and a position whose chapter was deleted are left out, and do not take a place under `limit`; two accounts are isolated; each item's `book` carries `chapters` with `position`, `title` and `runningTimeSeconds` and `hasRecording: true`, and its `position` equals what `GET /api/account/listening-positions/{bookSlug}` returns for that book; `no-store` and `noindex` headers
- [x] T006 [P] Extend `backend/tests/VoxLib.Api.Tests/Account/NoAudioExposureTests.cs` with a signed-in case that saves `SeededCatalogue.RecordedSlug`, reports a position in it, and asserts `GET /api/account/saved-books` and `GET /api/account/listening-positions` contain no forbidden word and no `recordings/` key

### Implementation for the foundation

- [x] T007 [P] In `backend/src/VoxLib.Model/`: add `CanBeSavedBy(Listener)` to `Book/Book.cs` beside `IsAudioAudibleBy`, with a doc comment saying it has no recording requirement and why; create `Library/SavedBook.cs` (`AccountId`, `BookId`, `SavedAt`, and `For(book, listener, now)` throwing unless `CanBeSavedBy`) and `Library/ISavedBookStore.cs` (`FindAsync`, `ListAsync`, `AddAsync`, `RemoveAsync`) per [data-model.md](./data-model.md)
- [x] T008 [P] In `backend/src/VoxLib.Model/`: add `FindByIdsAsync(IReadOnlyCollection<Guid>, CancellationToken)` to `Book/IBookRepository.cs` and `ListAsync(Guid accountId, CancellationToken)` to `Listening/IListeningPositionStore.cs`, with the doc comments data-model.md gives
- [x] T009 Create `backend/src/VoxLib.Dal/Library/SavedBookDao.cs` and map it in `backend/src/VoxLib.Dal/Persistence/VoxLibDbContext.cs`: `DbSet<SavedBookDao> SavedBooks`, table `saved_books`, key `(account_id, book_id)`, columns `account_id`, `book_id`, `saved_at`, foreign keys to `AccountDao` and `BookDao` with `DeleteBehavior.Cascade`, with a comment saying the cascades are the whole of account deletion's obligation (R1)
- [x] T010 Create `backend/src/VoxLib.Dal/Library/SavedBookStore.cs` implementing `ISavedBookStore`: `AddAsync` as one `ExecuteSqlInterpolatedAsync` of `INSERT ... ON CONFLICT (account_id, book_id) DO NOTHING` with `saved_at` converted to UTC (R1); `RemoveAsync` with `ExecuteDeleteAsync`; `FindAsync`; `ListAsync` ordered by `saved_at` descending then `book_id`
- [x] T011 [P] Implement `FindByIdsAsync` in `backend/src/VoxLib.Dal/Book/BookRepository.cs` with the same includes and published-only filter as `FindBySlugAsync`, and `ListAsync` in `backend/src/VoxLib.Dal/Listening/ListeningPositionStore.cs` ordered by `updated_at` descending
- [x] T012 Generate the migration with `dotnet tool restore && dotnet ef migrations add SavedBooks --project backend/src/VoxLib.Dal` (no `--startup-project`, CLAUDE.md) and check its `Up` creates only `saved_books`, its primary key and its two cascading foreign keys, and its `Down` drops only that table
- [x] T013 Create `backend/src/VoxLib.Orchestrator/Library/PersonalLibrary.cs` with `FindAsync`, `ListAsync`, `SaveAsync` and `RemoveAsync` and their outcome records, per the operations table in [data-model.md](./data-model.md): slugs resolved through `IBookRepository.FindBySlugAsync`, the collection through `FindByIdsAsync`, the save built by `SavedBook.For`, `TimeProvider` for the time, the account always from the listener; the collection sorted here by `SavedAt` descending then slug, whatever order the store returns
- [x] T014 Add `ListAsync(Listener, bool? finished, int? limit, CancellationToken)` and the `BookInProgress` record to `backend/src/VoxLib.Orchestrator/Listening/ListeningProgress.cs`, applying the six steps in data-model.md in that order, so hidden positions never count against `limit`
- [x] T015 Create `backend/src/VoxLib.Api/Library/Contracts/Responses/SavedBook.cs` and `SavedBooks.cs` and `backend/src/VoxLib.Api/Library/LibraryEndpoints.cs` per [contracts/library.yaml](./contracts/library.yaml): group `/api/account/saved-books`, `SignedInPolicy` and `NoStoreFilter` on all four, `AntiforgeryGuard` on `PUT` and `DELETE`, no rate limiting, `BookEndpoints.ToSummary` for the book, `WithName` and `Produces` metadata so the generated types are right. Authorization refuses before any endpoint filter runs, so a `401` would carry no `no-store`: the cookie scheme's `OnRedirectToLogin` applies `NoStoreFilter.Apply` for paths under `/api/account`. Register `ISavedBookStore`, `PersonalLibrary` and `MapLibraryEndpoints()` in `backend/src/VoxLib.Api/Program.cs`
- [x] T016 Make `ToDetail` public in `backend/src/VoxLib.Api/Book/BookEndpoints.cs` with a doc comment naming both callers, create `backend/src/VoxLib.Api/Listening/Contracts/Responses/ListeningPositionEntry.cs` and `ListeningPositionList.cs`, and map `GET /api/account/listening-positions` in `backend/src/VoxLib.Api/Listening/ListeningEndpoints.cs` with `finished` and `limit` query parameters, a `400` validation problem keyed `limit` outside 1 to 100, `SignedInPolicy` and `NoStoreFilter`; the position is mapped exactly as the per-book `GET` maps it
- [x] T017 Run `dotnet test backend/VoxLib.slnx` and `dotnet format backend/VoxLib.slnx --verify-no-changes`; T003 to T006 pass and nothing else changed
- [x] T018 Start the API and regenerate `frontend/src/api/schema.d.ts` with `pnpm --filter frontend gen:api-types`; confirm the diff adds only the five operations and `SavedBook`, `SavedBooks`, `ListeningPositionEntry`, `ListeningPositionList`; `pnpm --filter frontend build` still compiles
- [x] T019 [P] Create `frontend/src/api/library.ts`: `readSavedBooks()`, `readSavedBook(slug)` (a `404` is "not saved"), `saveBook(slug)` and `removeSavedBook(slug)` through `send` (`PUT`, `DELETE`), returning `'done' | 'gone' | 'signedOut' | 'failed'` (`'done'` because a removal is not "saved") so the store can choose ui §3's sentence, and `readListeningPositions({ finished: false, limit })`; relative paths only, `credentials: 'same-origin'` on reads, types from `schema.d.ts`
- [x] T020 [P] Create `frontend/tests/unit/savedIntent.test.ts` (node `--test`, same style as `progress.test.ts`) covering every transition in [data-model.md](./data-model.md) "Saved states": one press sends; a press while sending sends nothing more until the answer; three presses before the first answer end with one follow-up request carrying the third press's state; a failure reverts `intended` to `confirmed` and asks for the failure sentence; success asks for «додано» or «прибрано» only when `intended` equals what was confirmed; a press while the state is unknown means "save"; an answer tagged with a previous identity is ignored; a read's answer arriving while a write is in flight, or after a press not yet confirmed, is dropped (data-model "Saved states")
- [x] T021 Create `frontend/src/library/savedIntent.ts`: pure transition functions over `{ status, confirmed, intended, sending }` returning the next entry, the request to send (if any) and the message to announce (if any), with no React and no imports, so Node's type stripping runs T020 directly
- [x] T022 Create `frontend/src/library/SavedBooksProvider.tsx` and `frontend/src/library/useSavedBook.ts` per research R7 and R8: the map per signed-in account, cleared when the session's email changes or the session ends (FR-030); one request in flight per slug, driven by `savedIntent.ts`; a read per slug per book page visit; `useSavedBook(slug, { refresh })` returning `{ status, saved, press(account), message }` (the caller passes the address it has just learned, because a child's effect runs before the provider's, and `refresh` is true for the hero's toggle, which reads on every visit), where `message` belongs to the instance that pressed; a `401` answer refreshes the session through `useSession().refresh`. Mount the provider in `frontend/src/root.tsx` inside `SessionProvider`, enclosing `PlayerProvider`'s children, so the routes and the player share it
- [x] T023 [P] Add `BookmarkIcon` with a `filled` prop to `frontend/src/components/icons.tsx`, path verbatim from ui §1
- [x] T024 [P] Add an optional `children` prop to `frontend/src/components/BookCard.tsx`, rendered last inside the `<li>`, with a doc comment saying anything interactive placed there must sit above the stretched title link (ui §4); export `nameWithBook` from `frontend/src/components/ListenControl.tsx` for reuse, unchanged
- [x] T025 Create `frontend/src/library/ContinueCard.tsx` and `frontend/src/library/ContinueListening.tsx` per ui §4: the card renders `BookCard` (heading level 3) with `BookProgress` fed by `bookProgress` or, while that book is loaded, by the player as `useBookProgress` does, «Ви зупинилися: …» with the title in the book's language, and the «Продовжити» button with the names and actions in ui §4's table (`unlock()` then `resume` in the same turn, `toggle()` for the loaded book); the list renders a `ul.book-grid` of cards. Style `.continue`, `.continue__stopped` and `.continue__button` (relative, `z-index: 1`, 44 px, `--action`, its own 3 px `--focus` ring) in `frontend/src/styles/catalogue.css`, and limit the 006 whole-card `:focus-within` outline on `.book-card--continue` to the title link having focus (ui §4)

**Checkpoint**: the API answers both resources, the client can read and write them, two toggles can
share a state, and a card can resume a book. Stories can start, in parallel if staffed.

---

## Phase 3: User Story 1 - Save a book for later (Priority: P1) 🎯 MVP

**Goal**: the «Зберегти» toggle in the book page's hero and in the expanded player, with its
pressed state, its spoken confirmations and failures, and the disclosure for visitors.

**Independent Test**: [quickstart.md](./quickstart.md), Story 1.

### Tests for User Story 1

- [x] T026 [P] [US1] Create `frontend/tests/a11y/save-toggle.spec.ts` with `session-fixture.ts`: on `BOOK` the hero has one button named «Зберегти в мою бібліотеку» with visible text «Зберегти» right after the listen controls, `aria-pressed="false"`; Enter makes it `true`, keeps focus, fills the icon (`path[fill="currentColor"]`) and puts «Додано до моєї бібліотеки» in its status region; reload keeps it pressed; Enter again says «Прибрано з моєї бібліотеки»; a book without a recording (`COMPILED_BOOK`) has the toggle too; with the book playing and the player expanded, the toggle is the last control in the row of actions with the same state, and a change there shows in the hero after collapsing, with only the pressed instance's status region speaking; three quick presses end in the third press's state on the server (read through the API); signed out, the toggle has `aria-expanded`, no `aria-pressed`, opens an explanation directly after it with «Увійти» (`returnTo` the book) and «Створити обліковий запис», and nothing is stored; signing in through that «Увійти» returns to the book with the toggle not pressed (nothing saved on the person's behalf, FR-009), and pressing at once, with no reload, saves (the antiforgery renewal, R5); signing out and in as another account in the same tab shows the toggle not pressed for that book (FR-030); `page.route` failing the `PUT` reverts the state and announces the failure sentence, and answering it `404` announces the "no longer in the catalogue" sentence; axe has no serious or critical violation and no contrast incomplete outside `.book-hero` in both states, hero and player
- [x] T027 [P] [US1] In `frontend/tests/a11y/player-controls.spec.ts`, remove `/збере/i` and `/бібліотек/i` from the 006 FR-032 list of controls that must not exist (009 already took the timer out; «Ще дії» and «Меню» stay), and assert the expanded view's row of actions holds «Зберегти в мою бібліотеку» after «Налаштування програвача»; in `frontend/tests/a11y/player-layout.spec.ts`, assert the row wraps without horizontal scrolling at 320 px and the toggle keeps a 44 px target; confirm `target-size.spec.ts` and `high-contrast.spec.ts` reach the hero toggle

### Implementation for User Story 1

- [x] T028 [US1] Create `frontend/src/library/SaveToggle.tsx` per ui §2 and §3 and research R6 and R8: one `<button>` in every state with the constant name and visible text, `aria-pressed` only when signed in and known, the disclosure with `aria-expanded` and `aria-controls` and the explanation directly after it for a visitor or an unknown session, a press before the session or the state is known waiting and then saving or opening, never `disabled`, a `StatusRegion` with tone `status` holding `useSavedBook`'s message for this instance, focus never moved; props `slug`, `variant: 'hero' | 'player'`
- [x] T029 [US1] In `frontend/src/components/BookHero.tsx`, render `<SaveToggle variant="hero">` directly after `ListenControl` and before `BookProgress`, on every book, and let the listen buttons and the toggle share one wrapping row without changing `ListenControl`'s own markup or the top alignment of 006 ui §6
- [x] T030 [US1] In `frontend/src/player/Player.tsx`, render `<SaveToggle variant="player">` for `book.slug` as the last child of `.player__actions`, after `PlayerSettings` and `SleepTimerControl`, reusing the row's `.player__pill`, and update the comment above the row: saving is now built, «Ще дії» is still not (spec FR-002)
- [x] T031 [US1] Style the toggle per ui §2: the hero variant on `.listen__secondary`'s measurements in `frontend/src/styles/catalogue.css`, the player variant as a 44 px pill in `frontend/src/styles/player.css`; pressed with `--badge-listen` and `--badge-listen-text`; a 3 px `Highlight` border when pressed under `forced-colors: active`; no transition at all; the explanation styled as `.listen__explanation`
- [x] T032 [US1] Run `pnpm --filter frontend test:unit`, `pnpm lint`, `pnpm build`, and `pnpm --filter frontend test:a11y -- save-toggle.spec.ts player-controls.spec.ts player-layout.spec.ts player.spec.ts listening-position.spec.ts book.spec.ts target-size.spec.ts high-contrast.spec.ts contrast.spec.ts hero-contrast.spec.ts`; compare the expanded player's row at 1440 and 390 px with the canvas's «Зберегти» and note any difference in the pull request

**Checkpoint**: US1 is shippable alone: a person can save and unsave from two places.

---

## Phase 4: User Story 2 - My library (Priority: P2)

**Goal**: `/library` with «Продовжити слухати» and «Збережені», its empty, signed-out, loading and
error states, reached from the avatar menu.

**Independent Test**: [quickstart.md](./quickstart.md), Story 2.

### Tests for User Story 2

- [x] T033 [P] [US2] Create `frontend/tests/a11y/library.spec.ts`, each case on its own fresh account because the catalogue has one recorded book: signed out, `/library` shows the h1, the explanation, «Увійти» with `returnTo=/library` and no book; a fresh account shows both empty sentences with «Перейти до каталогу»; with a seeded position in chapter 2 of `BOOK` (through the position API) and two saved books, «Продовжити слухати» comes first with one card whose «Прослухано N%» equals the figure on `BOOK`'s own page (SC-003) and «Ви зупинилися: …» names chapter 2, and «Збережені» lists both saved books, the later first; a book reported `finished: true` is not in «Продовжити слухати»; a book both saved and started is in both; «Продовжити» starts playback within 30 seconds of the seeded offset without leaving the page and becomes «Пауза «…»»; the card's progress follows the player; the trail is «Головна › Моя бібліотека»; arriving through the avatar link focuses the h1; signing out on the page removes every book and shows the signed-out state; a `page.route` failure of either read shows the error state, and its retry recovers; no live region changes when the lists arrive (FR-033); at 320 px wide and at 400% zoom the cards and «Продовжити» buttons fit with no horizontal scrolling (FR-031); axe has no serious or critical violation and no contrast incomplete in each state; the document's robots meta is `noindex, nofollow`
- [x] T034 [P] [US2] Extend `frontend/tests/a11y/signed-in.spec.ts`: the header's main navigation holds the same three links signed in as signed out (FR-011); the open avatar panel holds «Моя бібліотека» between the address and «Вийти», `aria-current="page"` on `/library`, following it closes the panel, and the link joins the pairs measured from computed style (ui §7); add the signed-out `/library` to `frontend/tests/a11y/pages.ts` so the identity, contrast and typography specs walk it
- [x] T035 [P] [US2] Add `'library'` to `accountRoutes` in `frontend/tests/prerender/prerender.spec.ts`, so the build is asserted to emit no document for it (FR-021)

### Implementation for User Story 2

- [x] T036 [P] [US2] Add `library: 'Моя бібліотека'` to `TOP_LEVEL` in `frontend/src/catalogue/breadcrumbs.ts`, with a sentence in its comment saying why the library has a trail and sign-in does not (ui §8)
- [x] T037 [US2] Add `route('library', 'routes/library.tsx')` to `frontend/src/routes.ts` beside the account screens, with a comment that it is personal and not prerendered, and create `frontend/src/routes/library.tsx` per ui §5: `meta` with the title and `noindex, nofollow`; the states table (session unknown, signed out, reading, failed with retry, read); the two reads in parallel once signed in; `ContinueListening` for «Продовжити слухати» and `BookList` (heading level 3) for «Збережені»; the empty sentences; the h1 focused on `PUSH` only, as `catalogue.tsx` does; everything dropped when the session's identity changes
- [x] T038 [US2] In `frontend/src/components/SessionMenu.tsx`, add the «Моя бібліотека» `NavLink` between the address and the sign-out form, and close the panel when the address changes; style `.session-menu__link` in `frontend/src/styles/shell.css` as a 44 px target per ui §7
- [x] T039 [US2] Style the library page in `frontend/src/styles/catalogue.css`: the two sections on the existing `.catalogue` column and `.book-grid`, section headings as the book page's `h2`s, empty sentences as `.state--empty`
- [x] T040 [US2] Run `pnpm lint`, `pnpm build`, `pnpm --filter frontend exec playwright test prerender/prerender.spec.ts`, and `pnpm --filter frontend test:a11y -- library.spec.ts signed-in.spec.ts account-sign-out.spec.ts contrast.spec.ts high-contrast.spec.ts typography.spec.ts target-size.spec.ts`

**Checkpoint**: US1 and US2 both work on their own.

---

## Phase 5: User Story 3 - Continue listening from the home page (Priority: P3)

**Goal**: a «Продовжити слухати» section at the end of the home page for a signed-in person with
books in progress, and nothing different for anyone else.

**Independent Test**: [quickstart.md](./quickstart.md), Story 3.

### Tests for User Story 3

- [x] T041 [P] [US3] Create `frontend/tests/a11y/home-continue.spec.ts`: signed out, `/` has no «Продовжити слухати» and no `.landing__continue`, and the tab stops inside `main` are exactly the ones `landing.spec.ts` already expects («Переглянути каталог», «Про проєкт»); signed in on a fresh account, no section and no empty text; signed in with a seeded position in `BOOK` (through the position API), the section follows the «Про проєкт» paragraph with one card and «Уся моя бібліотека» to `/library`, and the request it made carries `finished=false&limit=4`; the bounding boxes of the h1, the lead and «Переглянути каталог» are the same before and after the section arrives; focus stays where it was and no live region changes when it arrives; «Продовжити» resumes within 30 seconds of the seeded offset without leaving `/` (SC-002); at 320 px the section fits with no horizontal scrolling; axe clean. The catalogue has one recorded book, so "four of six" is proved by `ListeningPositionListTests` (`limit`) plus this request assertion, not by seeding five more recorded books, which would put «Можна слухати» on extra cards on the catalogue's first page while `catalogue.spec.ts` runs in parallel (CLAUDE.md, the catalogue is smaller than one page)
- [x] T042 [US3] Extend `frontend/tests/prerender/prerender.spec.ts` (after T035, same file): the emitted landing document (`build/client/index.html`) does not contain «Продовжити слухати» or «Уся моя бібліотека» (SC-006)

### Implementation for User Story 3

- [x] T043 [US3] In `frontend/src/routes/landing.tsx`, append `<HomeContinue />` after the «Про проєкт» paragraph, created in `frontend/src/library/HomeContinue.tsx`: it renders nothing until the session is signed in and `readListeningPositions({ finished: false, limit: 4 })` returns at least one item, then the section of ui §6 with its `h2`, `ContinueListening` and the «Уся моя бібліотека» link; renders nothing on a failed read; never moves focus or announces. Style `.landing__continue` in `frontend/src/styles/catalogue.css`
- [x] T044 [US3] Run `pnpm lint`, `pnpm build`, `pnpm --filter frontend exec playwright test prerender/prerender.spec.ts`, and `pnpm --filter frontend test:a11y -- home-continue.spec.ts landing.spec.ts contrast.spec.ts`

**Checkpoint**: all three stories done.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [x] T045 [P] Update `docs/ARCHITECTURE.md` section 9: the `Library/` feature folder in the layout list, and one paragraph on `saved_books` (rule on `Book`, cascades as the account deletion answer) and on the positions collection carrying `BookDetail`
- [x] T046 [P] Update `docs/BACKLOG.md`: strike the "Personal library" item, add "Library paging: when a person's lists can exceed one page, page them as the catalogue is (008 spec clarification)" and "Remove a book from the library page itself (008 out of scope)", add "The static host sends `X-Robots-Tag: noindex` for app routes (`/library` and the account screens), configured from `frontend/site-rules.ts` with the redirects (Constitution IV; 008 plan)", and add a row for 008 to the deferred manual screen reader passes (the scenarios in [quickstart.md](./quickstart.md) "Manual pass")
- [x] T047 [P] Record in `CLAUDE.md` the gotchas this feature found that are not already there, at minimum: anything interactive inside a `BookCard` sits under the title link's stretched `::after` unless lifted above it; and the migration regeneration steps for parallel branches (R12). Then `pnpm exec prettier --write CLAUDE.md`
- [x] T048 Run the full CI parity set from [quickstart.md](./quickstart.md), with an API restart before the full `test:a11y` run, and fix anything red that T001 did not record as pre-existing
- [ ] T049 Walk [quickstart.md](./quickstart.md) top to bottom by hand at 1440 and 390 px, keyboard only for all three stories
- [x] T050 Immediately before opening the pull request, check whether 007 (or any other branch with a migration) has merged into `main`; if so, rebase and regenerate the `SavedBooks` migration as [quickstart.md](./quickstart.md) "If 007 merged first" says, clear the development database's old id, and rerun `dotnet test backend/VoxLib.slnx`. If 009 merged first, keep its timer before «Зберегти» in `.player__actions` and in the T027 assertions (R12) *Checked 2026-12-06: `origin/main` is at 916cd5a and holds neither 007's migration (007 is on the unmerged `feature/feedback-form`) nor any other; nothing to regenerate yet. Repeat the check when the pull request is opened.*

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: T001 first.
- **Foundational (Phase 2)**: tests T002 to T006 in parallel (T003 to T005 use T002's helper; write
  it first or together). T007 ∥ T008, then T009 → T010, T011, then T012 (needs the mapping), T013
  and T014 (need the store and repository methods), then T015 and T016, then T017, then T018 (needs
  the running API). Client: T019 after T018; T020 ∥ T023 ∥ T024; T021 after T020; T022 after T019
  and T021; T025 after T024. Blocks every story.
- **Stories (Phases 3 to 5)**: each depends only on Phase 2.
  - US1 needs T022 (store) and T023 (icon).
  - US2 needs T019, T022 (identity clearing) and T025 (card).
  - US3 needs T019 and T025.
  - Shared files: `prerender.spec.ts` (T035 in US2, T042 in US3: do them in sequence) and
    `catalogue.css` (T025, T031, T039, T043: different blocks, merge with care).
- **Polish (Phase 6)**: after the stories. T050 last.

### User story dependencies

- **US1 (P1)**: none beyond Phase 2.
- **US2 (P2)**: none beyond Phase 2. Its «Збережені» is only interesting once US1 exists, but its
  tests seed saves through the API, so it does not wait for US1.
- **US3 (P3)**: none beyond Phase 2.

### Within each story

Tests first and failing, then components, then the route or the placement, then CSS, then the
story's check task.

### Parallel opportunities

- Phase 2: T002 to T006 together; T007 ∥ T008; T011 ∥ T009/T010; T020 ∥ T023 ∥ T024.
- Across stories, once Phase 2 is done: US1 (hero, player) ∥ US2 (route, avatar) ∥ US3 (landing).
- Inside US1: T026 ∥ T027. Inside US2: T033 ∥ T034 ∥ T035 ∥ T036.

## Parallel Example: Phase 2

```text
T002 SavedBooks.cs helper ∥ T003 SavedBookTests ∥ T004 SavedBookLifecycleTests
  ∥ T005 ListeningPositionListTests ∥ T006 NoAudioExposureTests
T007 Model: SavedBook, ISavedBookStore, Book rule ∥ T008 Model: repository and store reads
then T009 → T010 → T012 migration, T011, T013, T014, T015, T016, T017, T018
T020 savedIntent.test.ts ∥ T023 BookmarkIcon ∥ T024 BookCard slot
then T019, T021, T022, T025
```

## Implementation Strategy

### MVP first

Phases 1 and 2, then US1. Stop and validate: saving from the book page and the player is useful on
its own, and the saves wait on the account for the library page.

### Incremental delivery

US1 → US2 → US3, each checked and committed on its own, then Polish. One pull request for the
feature, squash merged, titled `feat(web): add a personal library` or similar.

### Notes

- Commit after Phase 2 and after each story's check task, Conventional Commits with scope `api`
  for the backend part of Phase 2 and `web` for the rest.
- 009 has merged: its timer is already in `.player__actions` and out of the FR-032 assertion, and
  «Зберегти» goes after it. 007 is on a parallel branch and also adds a migration (T050).
- New UI copy is Ukrainian, uses ’, and has no em dashes.
