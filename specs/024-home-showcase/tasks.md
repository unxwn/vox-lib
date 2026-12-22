# Tasks: Home Page as a Showcase

**Input**: spec.md (with the clarifications of 2026-12-22), plan.md, research.md (R1 to R10),
data-model.md, contracts/showcase.yaml, contracts/ui.md, quickstart.md.

**Format**: `- [ ] T### [P?] [Story] Description with file path`. [P] means it can run in parallel
with the other [P] tasks of its phase (different files, no unfinished dependency). Tests are written
before the code they test and must be seen to fail first.

**Order**: Phase 1, Phase 2 (blocks every story), US1, US2, US3, Polish. US2 builds on US1's
endpoint and component; US3 builds on both shelves.

**Where to work**: the worktree `/workspaces/vox-lib/.worktrees/feature-home-showcase`, branch
`feature/home-showcase`, slot 2: API on `localhost:5082`, web on `localhost:5175`, database
`voxlib_wt2`. Run every command from the worktree root. Every port in `CLAUDE.md` is slot 0's; read
5080 as 5082 and 5173 as 5175. Never touch `/workspaces/vox-lib` itself or another worktree.

**Rules for every task**: read `CLAUDE.md` and `frontend/CLAUDE.md` before touching a Playwright
spec, the seed or a stylesheet. No colour literal, size or duration outside
`frontend/src/styles/tokens.css`; every `var()` names a token (`frontend/scripts/check-design-tokens.mjs`).
No new `transition`, `animation` or keyframe. No em dashes or double hyphens in prose or comments.
Comments say why and cite the spec as `024 FR-0xx` and research as `024 R<n>`. Backend tests are
xunit over `WebApplicationFactory<Program>` (`ApiFixture` subclasses) or `SyncDatabase`, never mocks.
Run a subset of browser specs against the dev servers with
`pnpm --filter frontend exec playwright test <files>` (never `test:a11y -- <files>`), and the whole
browser suite against the production build with `pnpm test:a11y:built` (about 6 minutes; it builds,
starts its own API on 5090 and stops it; `VOXLIB_REUSE_BUILD=1` skips the build, extra arguments are
a file list). After a stylesheet change, restart `pnpm dev` before a Playwright run against it (the
`critical.css` cache): kill by PID (`pgrep -f 'Vox[L]ib'`), check 5082 and 5175 are free, start
detached (`setsid nohup pnpm dev > /tmp/dev-wt2.log 2>&1 < /dev/null &`), wait for
`curl -s localhost:5082/health`, then one visit to `http://localhost:5175/`.

## Phase 1: Setup

- [x] T001 Read `CLAUDE.md`, `frontend/CLAUDE.md`, `.specify/memory/constitution.md`, and in
  `specs/024-home-showcase/`: spec.md, plan.md, research.md, data-model.md, contracts/showcase.yaml,
  contracts/ui.md, quickstart.md. Read whole: `frontend/src/routes/landing.tsx`,
  `frontend/src/library/HomeContinue.tsx`, `frontend/src/components/BookList.tsx`,
  `frontend/src/catalogue/page.ts`, `frontend/src/api/catalogue.ts`, `frontend/src/api/client.ts`,
  `backend/src/VoxLib.Dal/Book/BookRepository.cs`, `backend/src/VoxLib.Dal/Seed/CatalogueSync.cs`,
  `backend/src/VoxLib.Dal/Seed/CatalogueSource.cs`, `backend/src/VoxLib.Api/Book/BookEndpoints.cs`,
  `backend/src/VoxLib.Orchestrator/Book/BookCatalogue.cs`,
  `backend/tests/VoxLib.Api.Tests/Infrastructure/SyncDatabase.cs`,
  `backend/tests/VoxLib.Api.Tests/Catalogue/CatalogueSyncTests.cs`,
  `backend/tests/VoxLib.Api.Tests/Catalogue/CatalogueValidationTests.cs`,
  `frontend/tests/a11y/home-continue.spec.ts`, `frontend/tests/a11y/landing.spec.ts`,
  `frontend/tests/prerender/prerender.spec.ts`.
- [x] T002 Confirm the baseline is green before any change: `dotnet tool restore`,
  `dotnet test backend/VoxLib.slnx`, `pnpm lint`, `pnpm format:check`. Note any failure that exists
  before this feature so it is not mistaken for one of yours.

## Phase 2: Foundational (blocks every story)

- [x] T003 Add `public int? RecommendedPlace { get; set; }` to
  `backend/src/VoxLib.Dal/Book/BookDao.cs` (comment: the book's place on «Радимо послухати», null
  when not recommended, 024 R2) and map it in `backend/src/VoxLib.Dal/Persistence/VoxLibDbContext.cs`
  beside `AddedToCatalogue`: `book.Property(b => b.RecommendedPlace).HasColumnName("recommended_place");`.
  No index and no constraint (024 R2).
- [x] T004 Generate the migration from the worktree root:
  `dotnet ef migrations add AddRecommendedPlace --project backend/src/VoxLib.Dal` (no
  `--startup-project`). Check the generated `Up` adds one nullable `integer` column
  `recommended_place` to `books` and nothing else, and `Down` drops it. Files:
  `backend/src/VoxLib.Dal/Persistence/Migrations/<timestamp>_AddRecommendedPlace.cs`, its
  `.Designer.cs`, and `VoxLibDbContextModelSnapshot.cs`.
- [x] T005 Create `backend/tests/VoxLib.Api.Tests/Infrastructure/ShowcaseApiFixture.cs`
  (`sealed class ShowcaseApiFixture : ApiFixture`) whose `PrepareAsync` deletes every book and
  author (as `EmptyCatalogueApiFixture` does) and inserts one author and the catalogue below
  directly as `BookDao` rows, each with that author credited as `Author`, one chapter of 600
  seconds with no recording key, `Language = "uk"`, and `AddedToCatalogue = 2026-01-01T00:00Z plus
  the given days`. Expose the expected answers as `public static readonly string[]
  ExpectedRecommended` and `ExpectedNewArrivals`. And
  `backend/tests/VoxLib.Api.Tests/Infrastructure/ShowcaseCollection.cs` (`[CollectionDefinition(Name)]`,
  `Name = "showcase"`), modelled on `SampleCatalogueCollection.cs`.

  | slug           | title      | state     | place | day |
  | -------------- | ---------- | --------- | ----- | --- |
  | `rec-third`    | Третя      | Published | 3     | 1   |
  | `rec-first`    | Перша      | Published | 1     | 2   |
  | `rec-second`   | Друга      | Published | 2     | 3   |
  | `rec-04`       | Четверта   | Published | 4     | 4   |
  | `rec-05`       | П'ята      | Published | 5     | 4   |
  | `rec-06`       | Шоста      | Published | 6     | 4   |
  | `rec-07`       | Сьома      | Published | 7     | 4   |
  | `rec-08`       | Восьма     | Published | 8     | 4   |
  | `rec-ninth`    | Дев'ята    | Published | 9     | 30  |
  | `draft-marked` | Чернетка   | Draft     | 10    | 40  |
  | `new-a`        | Вишня      | Published | none  | 20  |
  | `new-b`        | Абрикос    | Published | none  | 20  |
  | `new-c`        | Груша      | Published | none  | 10  |
  | `old-d`        | Яблуко     | Published | none  | 5   |

  Expected recommended: `rec-first, rec-second, rec-third, rec-04, rec-05, rec-06, rec-07, rec-08`
  (eight, by place; `rec-ninth` is past the limit). Expected new arrivals:
  `rec-ninth, new-b, new-a, new-c` (newest first; `new-b` before `new-a` because Абрикос sorts
  before Вишня on the same day; `old-d` is past the limit; `draft-marked` is nowhere).

**Checkpoint**: `dotnet build backend/VoxLib.slnx` passes and `pnpm api` starts and applies the
migration to `voxlib_wt2`.

## Phase 3: User Story 1, books the owner recommends (Priority: P1) 🎯 MVP

**Goal**: the owner marks books with a place in the catalogue source; `/` shows «Радимо
послухати» with those books in that order, in the prerendered document.

**Independent Test**: with the shipped marks, `curl localhost:5082/api/showcase` lists the two
marked books in `recommended`, and `/` shows them as cards under «Радимо послухати» after the two
buttons, with scripts off as well.

### Tests for User Story 1 (write first, see them fail)

- [x] T006 [P] [US1] In `backend/tests/VoxLib.Api.Tests/Infrastructure/SyncDatabase.cs`, give
  `Sources.Entry` a last optional parameter `int? recommendedPlace = null` passed to the new
  `SeedBook` parameter (T011). In `backend/tests/VoxLib.Api.Tests/Catalogue/CatalogueValidationTests.cs`
  add, through the existing `RefusedAsync` helper: `Two_books_sharing_a_recommended_place_are_refused`
  (two entries with place 1; message exactly `The books 'a' and 'b' share the recommended place 1.`
  with the slugs in source order) and `A_recommended_place_below_one_is_refused` (place 0; message
  exactly `The book 'a' has the recommended place 0; a place is a whole number from 1.`), and one
  passing case `A_place_on_a_draft_book_is_allowed` (Draft entry with place 1 synchronises).
- [x] T007 [P] [US1] In `backend/tests/VoxLib.Api.Tests/Catalogue/CatalogueSyncTests.cs` add
  `A_recommended_place_is_copied_changed_and_cleared_by_the_source`: sync an entry with place 2 and
  assert the stored `RecommendedPlace` is 2; sync the same entry with place 1 and assert one book
  updated and the value 1; sync it with no place and assert one book updated and null; sync again
  unchanged and assert no update (proves `Differs` compares it).
- [x] T008 [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Catalogue/ShowcaseEndpointTests.cs`
  (`[Collection(ShowcaseCollection.Name)]`, over `ShowcaseApiFixture`), reading
  `GET /api/showcase` as JSON into a local record `(List<BookSummaryJson> Recommended,
  List<BookSummaryJson> NewArrivals)` (reuse the response records in
  `Infrastructure/CatalogueResponses.cs` if they fit). Facts for US1:
  `Recommended_books_come_in_the_owners_order_up_to_eight` (slugs equal
  `ShowcaseApiFixture.ExpectedRecommended`), `A_marked_draft_is_on_no_shelf`,
  `The_showcase_is_read_without_signing_in` (a fresh client with no cookie gets 200),
  `A_shelf_book_carries_the_catalogue_summary` (the `rec-first` item's title, authors,
  `chapterCount` 1, `totalRunningTimeSeconds` 600, `hasRecording` false equal what
  `GET /api/books` returns for the same slug).
- [ ] T009 [P] [US1] Create `frontend/tests/a11y/home-showcase.spec.ts` with a `describe('the home
  page showcase')` holding, for US1: «Радимо послухати» is an `h2` inside `main`, its `section`
  has the accessible name «Радимо послухати» (`getByRole('region', { name })`), and it follows
  `.landing__actions` in the DOM; its card titles are `h3` links and, on the built site
  (`onBuiltSite` from `./support`), read exactly «Стратегія і тактика лідерства», «Щоденник сотника
  Устима. Як козаки Кавказ воювали»; against `pnpm dev`, the titles equal those of
  `request.get('/api/showcase')`'s `recommended` in order. A scripts-off block
  (`test.describe` with `test.use({ javaScriptEnabled: false })`) asserts the same heading and two
  card links, and that the first link's `href` is its book's address.

- [ ] T010 [P] [US1] Create `frontend/tests/unit/landingShelves.test.ts` (`node --test`, as
  `tests/unit/progress.test.ts` is written; import `../../src/catalogue/landingShelves.ts` with the
  extension) for `landingShelves(showcase)` (T018): both lists filled gives two shelves, «Радимо
  послухати» then «Нові надходження», the link on the second only; only recommended gives one shelf,
  «Радимо послухати», with the link; only new arrivals gives one shelf, «Нові надходження», with the
  link; both empty gives `[]` (024 FR-009, FR-011, acceptance 1.4 and 2.3). The books in each shelf
  are the lists given, in order.

### Implementation for User Story 1

- [x] T011 [US1] Add `int? RecommendedPlace = null` as the last parameter of `SeedBook` in
  `backend/src/VoxLib.Dal/Seed/CatalogueSource.cs` (JSON property `recommendedPlace`, camelCase by
  the existing options). In `backend/src/VoxLib.Dal/Seed/CatalogueSync.cs`: set
  `RecommendedPlace = seed.RecommendedPlace` in `NewBook` and in `Update`; add
  `|| book.RecommendedPlace != seed.RecommendedPlace` to the first condition of `Differs`; in
  `Validate`, add both rules of data-model.md section 1 with their exact messages, collected with the
  other problems (a place below 1 per book; for duplicates, group the source's books by place and
  name the first two slugs of each group in source order). T006 and T007 pass.
- [x] T012 [US1] Mark the shipped books (024 R10): in `backend/src/VoxLib.Dal/Seed/books.json` add
  `"recommendedPlace": 1` to `stratehiia-i-taktyka-liderstva` and `"recommendedPlace": 2` to
  `shchodennyk-sotnyka-ustyma-yak-kozaky-kavkaz-voiuvaly`, after `publicationState`; in
  `backend/src/VoxLib.Dal/Seed/content.md` add the line `    Радимо: 1` and `    Радимо: 2` under the
  author line of the same two books (four spaces, as the other detail lines).
- [x] T013 [P] [US1] Declare the reads in `.Model`: in
  `backend/src/VoxLib.Model/Book/IBookRepository.cs` add `ListRecommendedAsync(int limit,
  CancellationToken)` and `ListNewestAsync(int limit, IReadOnlyCollection<Guid> excluding,
  CancellationToken)`, both `Task<IReadOnlyList<Book>>`, documented as in data-model.md section 3;
  create `backend/src/VoxLib.Model/Book/ShowcaseShelves.cs`
  (`public sealed record ShowcaseShelves(IReadOnlyList<Book> Recommended, IReadOnlyList<Book> NewArrivals)`)
  and `backend/src/VoxLib.Model/Book/IShowcase.cs` (`Task<ShowcaseShelves> ReadAsync(CancellationToken)`).
- [x] T014 [US1] Implement `ListRecommendedAsync` in `backend/src/VoxLib.Dal/Book/BookRepository.cs`:
  `Published().Where(book => book.RecommendedPlace != null).OrderBy(book => book.RecommendedPlace)
  .ThenBy(book => book.Slug).Take(limit)` with the same `Include`s and `AsNoTracking()` as
  `ReadPageAsync`, mapped with `ToDomain()`; return `[]` without a query when `limit <= 0`. Add
  `ListNewestAsync` as a stub returning `[]` (US2 fills it, T022).
- [x] T015 [US1] Create `backend/src/VoxLib.Orchestrator/Book/Showcase.cs`
  (`public sealed class Showcase(IBookRepository books) : IShowcase`) with
  `public const int RecommendedLimit = 8;` and `public const int NewArrivalsLimit = 4;` (comment:
  024 clarification 1), reading `ListRecommendedAsync(RecommendedLimit)` then
  `ListNewestAsync(NewArrivalsLimit, recommended ids)`, returning `ShowcaseShelves`. Register
  `builder.Services.AddScoped<IShowcase, Showcase>();` beside `IBookCatalogue` in
  `backend/src/VoxLib.Api/Program.cs`.
- [x] T016 [US1] Create `backend/src/VoxLib.Api/Showcase/Contracts/Responses/Showcase.cs`
  (`public sealed record Showcase(IReadOnlyList<BookSummary> Recommended, IReadOnlyList<BookSummary> NewArrivals)`,
  doc comment per contracts/showcase.yaml) and
  `backend/src/VoxLib.Api/Showcase/ShowcaseEndpoints.cs` with `MapShowcaseEndpoints()` mapping
  `GET /api/showcase` (`IShowcase`, `ICoverStorage`), shaping each book with
  `BookEndpoints.ToSummary`, `.WithName("GetShowcase")`, a summary, `.Produces<Showcase>()`. Map it
  after `app.MapAuthorEndpoints();` in `Program.cs`. T008 passes; run
  `dotnet test backend/VoxLib.slnx --filter "FullyQualifiedName~Catalogue"`.
- [ ] T017 [US1] Regenerate the frontend's API types against the slot's API (the script names port
  5080, slot 2 is 5082): with `pnpm api` running, from `frontend/` run
  `pnpm exec openapi-typescript http://localhost:5082/openapi/v1.json -o src/api/schema.d.ts && pnpm exec prettier --ignore-path /dev/null --write src/api/schema.d.ts`.
  The diff in `frontend/src/api/schema.d.ts` adds the `/api/showcase` path and the `Showcase`
  schema and changes nothing else. In `frontend/src/api/catalogue.ts` add
  `export type Showcase = components['schemas']['Showcase']` and
  `export function fetchShowcase(): Promise<ApiResult<Showcase>>` reading `/api/showcase` with
  `apiGet`.
- [ ] T018 [US1] Create `frontend/src/catalogue/showcase.ts` with
  `export type ShowcaseState = { status: 'ok'; showcase: Showcase } | { status: 'unavailable' }` and
  `export async function loadShowcase(): Promise<ShowcaseState>`: on success `ok`; on failure, when
  `import.meta.env.DEV` return `unavailable`, otherwise `throw new Error(...)` naming the address
  and saying the build needs the showcase (024 FR-019, R6). Create the pure module
  `frontend/src/catalogue/landingShelves.ts` exporting
  `type LandingShelf = { title: string; books: readonly BookSummary[]; withCatalogueLink: boolean }`
  and `landingShelves(showcase: Showcase): LandingShelf[]`: «Радимо послухати» with `recommended`,
  then «Нові надходження» with `newArrivals`, leaving out a shelf whose list is empty (FR-009), with
  `withCatalogueLink` true on the last shelf returned and false on the other (FR-011). It must stay
  loadable by `node --test` (frontend/CLAUDE.md): no React, only `import type` imports, no enums.
  T010 passes with `pnpm --filter frontend test:unit`. Create `frontend/src/components/Shelf.tsx`
  per contracts/ui.md section 2: props `title`, `books`, `withCatalogueLink` (a `LandingShelf`);
  `useId()` for the heading id; the head is
  `<div className="landing__shelf-head"><h2 id>…</h2>{link}</div>` where the link is
  `<Link className="pill-link" to="/books">Увесь каталог<PaginationNextIcon size={16} className="pill-link__icon" /></Link>`
  exactly as `HomeContinue.tsx` draws «Уся моя бібліотека»; then `<BookList books headingLevel={3} />`.
  No `.arrives`, no live region, no focus code. In `frontend/src/routes/landing.tsx` add
  `export async function loader() { return loadShowcase() }`, take `{ loaderData }: { loaderData: ShowcaseState }`
  in the component, and render, between `.landing__actions` and `<HomeContinue />`,
  `landingShelves(loaderData.showcase).map((shelf) => <Shelf key={shelf.title} {...shelf} />)` when
  the state is `ok`, and nothing when it is `unavailable`. Update the route's doc comment for 024.
- [ ] T019 [US1] In `frontend/src/styles/catalogue.css` join the shelf to the continue section's
  three rules as contracts/ui.md section 3 lists (`.landing__continue, .landing__shelf`;
  `.landing__continue-head, .landing__shelf-head`; `.landing__continue h2, .landing__shelf h2`) and
  extend the comment above the first to say both. Nothing else. Restart `pnpm dev`, then run
  `pnpm --filter frontend exec playwright test tests/a11y/home-showcase.spec.ts tests/a11y/landing.spec.ts`;
  T009 passes.

**Checkpoint**: US1 is usable alone: the owner's shelf is on `/` for every visitor.

## Phase 4: User Story 2, what has just arrived (Priority: P2)

**Goal**: «Нові надходження» shows the four newest published books not on the first shelf, with
«Увесь каталог» on the last shelf shown.

**Independent Test**: `curl localhost:5082/api/showcase` lists the two unmarked books in
`newArrivals` in title order; `/` shows them under «Нові надходження» with «Увесь каталог» leading
to `/books`.

### Tests for User Story 2 (write first, see them fail)

- [x] T020 [P] [US2] In `backend/tests/VoxLib.Api.Tests/Catalogue/ShowcaseEndpointTests.cs` add:
  `New_arrivals_are_the_newest_books_not_on_the_first_shelf` (slugs equal
  `ShowcaseApiFixture.ExpectedNewArrivals`), `No_book_is_on_both_shelves` (the two slug sets do not
  intersect), `Books_added_on_the_same_day_follow_title_order` (`new-b` immediately before
  `new-a`). Create `backend/tests/VoxLib.Api.Tests/Catalogue/ShowcaseEmptyCatalogueTests.cs` with
  `[Collection(EmptyCatalogueCollection.Name)]` over `EmptyCatalogueApiFixture`: both lists are
  present and empty. Create
  `backend/tests/VoxLib.Api.Tests/Catalogue/ShowcaseSeedTests.cs` over `CatalogueApiFixture` (the
  shipped seed): `recommended` is `stratehiia-i-taktyka-liderstva`,
  `shchodennyk-sotnyka-ustyma-yak-kozaky-kavkaz-voiuvaly`; `newArrivals` is
  `yevhen-konovalets-oda-vozhdyzmu`,
  `liudyna-na-perekhresti-rozdumy-pro-ekzystentsiinyi-intelekt`; together they are exactly
  `SeededCatalogue.SlugsInOrder` as a set (SC-001).
- [ ] T021 [P] [US2] In `backend/tests/VoxLib.Api.Tests/Catalogue/CatalogueSyncTests.cs`, in
  `A_book_the_source_dropped_is_withdrawn_keeps_its_positions_and_returns_as_the_same_book`, record
  the book's `AddedToCatalogue` before the withdrawal and assert the returned book has the same
  value (024 FR-007). In `frontend/tests/a11y/home-showcase.spec.ts` add: «Нові надходження» is the
  next `h2` region after «Радимо послухати»; on the built site its titles are exactly «Євген
  Коновалець. Ода вождизму», «Людина на перехресті. Роздуми про екзистенційний інтелект»; against
  `pnpm dev` it holds at most four cards and the titles of `/api/showcase`'s `newArrivals` (a
  fixture book may be the newest, 024 R7); no book slug appears twice across the two shelves;
  «Увесь каталог» is a link inside the «Нові надходження» region with `href="/books"` and none is in
  «Радимо послухати»; following it shows the catalogue's `h1`. Keyboard (SC-004, here rather than
  in US1 because until this story the first shelf is the only one and carries the link): focus «Про
  проєкт», press Tab, and the focused element is the first recommended card's title link.

### Implementation for User Story 2

- [ ] T022 [US2] Implement `ListNewestAsync` in `backend/src/VoxLib.Dal/Book/BookRepository.cs`:
  `Published().Where(book => !excluding.Contains(book.Id)).OrderByDescending(book => book.AddedToCatalogue)
  .ThenBy(book => book.Title).ThenBy(book => book.Slug).Take(limit)` with the same `Include`s and
  `AsNoTracking()`, `[]` without a query when `limit <= 0`. T020 passes:
  `dotnet test backend/VoxLib.slnx --filter "FullyQualifiedName~Showcase|FullyQualifiedName~CatalogueSync"`.
- [ ] T023 [US2] With `ListNewestAsync` filled, `landing.tsx` already renders «Нові надходження»
  through `landingShelves` (T018) and moves «Увесь каталог» to it; change nothing there unless a
  test says so. Restart `pnpm api` and `pnpm dev`, then run
  `pnpm --filter frontend exec playwright test tests/a11y/home-showcase.spec.ts`; T021's browser
  tests pass.

**Checkpoint**: both shelves on `/`, every book once, the link on the last shelf.

## Phase 5: User Story 3, the page still does everything it did (Priority: P3)

**Goal**: the greeting and buttons are unchanged, «Продовжити слухати» follows the shelves and moves
nothing, the shelves are in the prerendered document, and the build refuses a missing showcase.

**Independent Test**: signed in with a book in progress, the continue section arrives after the
second shelf and no box above it moves; `build/client/index.html` holds both shelves.

### Tests for User Story 3 (write first, see them fail where they can)

- [ ] T024 [P] [US3] In `frontend/tests/a11y/home-continue.spec.ts`, test «a book in progress adds
  the section after «Про проєкт», and moves nothing»: rename it to say «after the shelves»; add both
  shelves' `h2` headings (by `getByRole('heading', { level: 2, name })`) and their first card to the
  `boxes()` list measured before and after `release()` (SC-006); replace the assertion that the
  previous sibling contains «Про проєкт» with one that the previous sibling is the
  `section.landing__shelf` holding «Нові надходження». Keep `.landing > :last-child` as the continue
  section.
- [ ] T025 [P] [US3] In `frontend/tests/prerender/prerender.spec.ts` add, in «the documents the
  build emits for readers», a test that `index.html` contains «Радимо послухати», «Нові
  надходження», «Увесь каталог», each of the four seed titles, exactly two
  `class="landing__shelf"` sections and four `<li class="book-card` openings (count markup,
  not the titles: the hydration data repeats them), and
  `href="/books/stratehiia-i-taktyka-liderstva"`; and that the markup between the first
  `landing__shelf` and the end of `main` holds no `arrives` class (020 FR-019). Keep the existing check that the landing page holds nothing of
  `landing__continue`.
- [ ] T026 [P] [US3] In `frontend/tests/a11y/home-showcase.spec.ts` add: the `h1`, `.landing__lead`
  and both buttons are present with their present text and in their present order before the
  shelves (FR-001); signed in through `session-fixture.ts`'s stored state, the shelves hold the same
  titles as signed out (FR-012, acceptance 3.3); at 390px wide (`page.setViewportSize`) the page's
  `scrollWidth` is not greater than its `clientWidth` and each shelf's `.book-grid` has two
  columns (`getComputedStyle(...).gridTemplateColumns` splits into two tracks) (FR-017). Also (FR-016, SC-003): after the page has hydrated, neither shelf contains a `[role="status"]`,
  `[role="alert"]` or `[aria-live]` element, and focus is still on `body` (nothing on a shelf took
  it); and at each of 1440, 1024 and 390 pixels wide, `new AxeBuilder({ page }).analyze()` on `/`
  reports no critical or serious violation and no `color-contrast` incomplete inside
  `.landing__shelf` (call `showWholePage(page, width)` from `./pages` first, as `landing.spec.ts`
  does).

### Implementation for User Story 3

- [ ] T027 [US3] Make T024 to T026 pass. Nothing in `HomeContinue.tsx` should need to change; if
  the continue section is not last or something above it moves, fix the order in
  `frontend/src/routes/landing.tsx` rather than the test. Run
  `pnpm --filter frontend exec playwright test tests/a11y/home-continue.spec.ts tests/a11y/home-showcase.spec.ts tests/a11y/landing.spec.ts tests/a11y/contrast.spec.ts tests/a11y/high-contrast.spec.ts tests/a11y/signed-in.spec.ts`.
- [ ] T028 [US3] Verify FR-019 by hand, as quickstart.md step 5 says: make the `GET /api/showcase`
  handler throw, run `pnpm --filter frontend build` with the API on 5082
  (`VOXLIB_API_ORIGIN=http://localhost:5082`), and confirm the build fails while prerendering `/`.
  Revert the handler. If the build does not fail, apply research R6's fallback: in
  `frontend/scripts/catalogue-paths.mjs` call `await readJson('/api/showcase')` at the start of
  `cataloguePaths()` with a comment citing 024 FR-019. Record the outcome in one sentence in the
  pull request's test plan.

**Checkpoint**: every story done; nothing the page did before has changed.

## Phase 6: Polish and cross-cutting

- [ ] T029 [P] Strike the item in `docs/BACKLOG.md`, section «Product: next features»: wrap
  «**Home page as a showcase**: ... what it already offers.» in `~~` and append ` Done in 024:
  «Радимо послухати» (marked in books.json) and «Нові надходження».` (FR-020).
- [ ] T030 [P] Add one sentence to `CLAUDE.md`, Backend gotchas, at the end of the bullet «The
  catalogue is seeded from `VoxLib.Dal/Seed/`»: `recommendedPlace` in `books.json` (and `Радимо: N`
  in `content.md`) puts a book on the home page's «Радимо послухати» in that order; places are
  unique and start at 1, or sync refuses the source. Add one bullet to `frontend/CLAUDE.md`,
  Browser suite: a fixture book is the newest book while it exists, so against `pnpm dev` it shows
  on the home page's «Нові надходження»; assert exact shelf contents only `onBuiltSite`
  (`home-showcase.spec.ts`). Run `pnpm exec prettier --write CLAUDE.md frontend/CLAUDE.md`.
- [ ] T031 Run the checks CI runs, from the worktree root, and fix what fails:
  `pnpm lint:cs && dotnet test backend/VoxLib.slnx && pnpm format:check && pnpm lint && pnpm --filter frontend test:unit`,
  then `pnpm test:a11y:built` (the whole browser suite against the production build, about 6
  minutes). A failure listed in `docs/BACKLOG.md` as flaky is rerun alone before it is treated as
  yours.
- [ ] T032 Look at the page (SC-007): with `pnpm dev` running, screenshot `http://localhost:5175/`
  full page at 1440, 1024 and 390 pixels wide, signed out, and at 1440 and 390 signed in with a
  book in progress (Playwright `page.screenshot({ fullPage: true })` into
  `/tmp/claude-1000/024-screens/`). Open each and check: the shelves sit under the buttons in the
  page's panel, headings and «Увесь каталог» on one row at 1440 and 1024 and wrapped under the
  heading at 390, cards as on `/books`, two to a row at 390, no overlap, no clipped text, no
  sideways scroll, «Продовжити слухати» last. Fix anything wrong, rerun T027's specs, and say in the
  report which screenshots were looked at.

## Dependencies

- Phase 1 then Phase 2 (T003 → T004; T005 needs T003).
- US1: T006, T007, T008, T009, T010 in parallel; T011 after T006 and T007; T012 after T011; T013 → T014 →
  T015 → T016 → T017 → T018 → T019.
- US2 after US1: T020, T021 in parallel; T022 after T020; T023 after T021 and T022.
- US3 after US2: T024, T025, T026 in parallel; T027 after them; T028 after T027.
- Polish after US3: T029, T030 in parallel; T031 → T032.

## Parallel examples

- US1 tests: T006 (`CatalogueValidationTests.cs`), T007 (`CatalogueSyncTests.cs`), T008
  (`ShowcaseEndpointTests.cs`), T009 (`home-showcase.spec.ts`), T010 (`landingShelves.test.ts`).
- US3 tests: T024 (`home-continue.spec.ts`), T025 (`prerender.spec.ts`), T026
  (`home-showcase.spec.ts`).

## Implementation strategy

One implementer, in order. MVP is US1 (the owner's shelf); US2 and US3 complete the feature.
Commit after each phase's checkpoint with Conventional Commits (`feat(api): ...` for the backend
phases, `feat(web): ...` for the frontend, `test(web): ...` for spec-only changes,
`docs: ...` for T029 and T030). The `--number 24` spec lives on this branch alone; before opening the
pull request check `git log main --oneline backend/src/VoxLib.Dal/Persistence/Migrations` against
`git merge-base HEAD main`, and if `main` gained a migration, regenerate T004's after the rebase
(CLAUDE.md, Backend gotchas).
