# Research: Home Page as a Showcase

All of the spec's open points were settled in its Clarifications; nothing here was marked NEEDS
CLARIFICATION. Each entry is a design decision with what it rejected.

## R1. Where the owner marks a book

**Decision**: an optional integer `recommendedPlace` on the book's own entry in
`backend/src/VoxLib.Dal/Seed/books.json`, absent (or `null`) when the book is not recommended, and
a line `Радимо: N` under the book in `content.md`, the file's human-readable source. `SeedBook`
gains `int? RecommendedPlace` as its last positional parameter with a default of `null`, so every
existing construction (`Sources.Entry`, the sample catalogue) compiles unchanged.

**Rationale**: the owner already describes each book in one entry; the mark is a fact about that
book and moves with it. FR-003 asks for "beside the book's other details". SC-005 asks for one edit
in one place.

**Alternatives considered**:

- A separate `showcase.json` listing slugs in order. Rejected: a second file to keep in step, and a
  renamed slug would drop out of the shelf silently instead of failing.
- A boolean `recommended` ordered by title. Rejected by the spec's third clarification: a hand-made
  selection is ordered by hand.

## R2. How the mark is stored and read

**Decision**: a nullable column `books.recommended_place` (`integer NULL`), mapped as
`BookDao.RecommendedPlace`, written by `CatalogueSync` (`NewBook`, `Update`, and compared in
`Differs`). The API reads it from the database like every other catalogue fact. No unique index:
`CatalogueSync.Validate` refuses duplicates before anything is written (FR-005), and a unique index
that is not deferrable would make a swap of two places in one `SaveChanges` fail mid-batch.

**Rationale**: the database is what the API serves; reading the embedded source at request time
would give the showcase a second source of truth, and the administration panel in the backlog will
edit the row, not the file.

**Migration**: one, additive (`dotnet ef migrations add AddRecommendedPlace --project
backend/src/VoxLib.Dal`). It runs against the previous release's code: the old code never reads
the column, and a rollback's old `CatalogueSync` leaves it untouched. If `main` gains another
migration before this merges, delete this one and its snapshot change, rebase and regenerate
(CLAUDE.md, Backend gotchas).

**Alternatives considered**: reading `CatalogueSource.Embedded()` inside the orchestrator (no
migration). Rejected above. A separate `recommendations` table. Rejected: one optional number per
book is a column, and a table would need its own sync and cascade for no gain (Principle VII).

## R3. What "most recently added" reads

**Decision**: the existing `books.added_to_catalogue_at`. `CatalogueSync.NewBook` sets it once and
`Update` never touches it, so a book withdrawn to `Draft` and restored keeps its first date
(FR-007, acceptance scenario 2.4). Order: `added_to_catalogue_at` descending, then `title` (the
column's Ukrainian collation), then `slug`, so the order is total and books added in one sync run,
as today's four were, follow the catalogue's own order (clarification 5).

**Known limit** (spec Assumptions): a book that joins as `Draft` and is published later counts from
when it joined. Today every entry in `books.json` is `Published` when added. Recording a
publication time would be a second column and a backfill for a difference nobody can see yet.

**No index**: hundreds of rows sort in memory in well under a millisecond. When the catalogue
reaches thousands, add `(publication_state, added_to_catalogue_at DESC)`.

**Development note**: browser fixtures (`paging-fixture.ts`, `sparse-books-fixture.ts`,
`single-chapter-fixture.ts`) insert books with `added_to_catalogue_at = now()`, so while one exists
it is the newest book. See R7.

## R4. Where the rules live

**Decision**: `VoxLib.Orchestrator/Book/Showcase.cs` implements `IShowcase` (in `.Model`), with
`public const int RecommendedLimit = 8` and `public const int NewArrivalsLimit = 4`. It reads the
recommended books first (`ListRecommendedAsync(RecommendedLimit)`), then the newest books excluding
exactly those ids (`ListNewestAsync(NewArrivalsLimit, excluding)`), and returns
`ShowcaseShelves(Recommended, NewArrivals)`. Both repository reads filter to published books in the
query, as every read in `BookRepository` does, and load credits and chapters as `ReadPageAsync`
does (the summary needs the running time and `hasRecording`).

Only the books shown on «Радимо послухати» are excluded from «Нові надходження». A ninth marked
book is not on the first shelf and may appear on the second; no book is shown twice (FR-008).

**Rationale**: the endpoint handler shapes and nothing else (Principle II); the limits are in one
place, which the spec's first clarification promised ("one setting each").

## R5. The API shape

**Decision**: one resource, `GET /api/showcase`, anonymous, no parameters, answering `200` with
`{ "recommended": BookSummary[], "newArrivals": BookSummary[] }` (contracts/showcase.yaml). Each
item is built by the existing `BookEndpoints.ToSummary`, so a card on a shelf is the card in the
catalogue (FR-010). Empty lists are `[]`, never absent. There is no error of its own; an
unreachable database is the same `500` as for `/api/books`.

**Alternatives considered**: `/api/books?sort=added&limit=4` and `/api/books?recommended=true`.
Rejected: two reads for one page, the no-repeat rule would move into the frontend, and a `sort`
parameter would pre-empt the backlog's «Catalogue sorting, filters, layout and page size choice»,
which is to be designed as a whole.

## R6. Prerender and the failure rule

**Decision**: `routes/landing.tsx` exports `loader` (never `clientLoader`, which prerendering
ignores; see `catalogue/page.ts`), calling `loadShowcase()` in a new `frontend/src/catalogue/showcase.ts`:

- an answer: `{ status: 'ok', showcase }`;
- a failure in development (`import.meta.env.DEV`): `{ status: 'unavailable' }`, and the page
  draws no shelf and no message (FR-019, first half);
- a failure in a production build: `throw`, so the prerender of `/` fails and `react-router build`
  stops (FR-019, second half). `scripts/catalogue-paths.mjs` already refuses to build without the
  API; this covers the case where the API answers and the showcase does not.

Because the loader runs at build time, its answer is in `build/client/index.html` and in the
`.data` file a client-side navigation to `/` reads, and both are fixed for the life of the image
(FR-012, FR-013; CLAUDE.md: "a catalogue change needs a new image").

**To verify while implementing** (quickstart step 5): that a thrown loader error fails the build
rather than emitting an error document. If React Router emits the document instead, the fallback is
the same check in `catalogue-paths.mjs` (`readJson('/api/showcase')`), which throws at the start of
the build.

## R7. Browser tests and the fixture books

**Decision**: a new `frontend/tests/a11y/home-showcase.spec.ts`. On the built site (`onBuiltSite`)
it asserts the exact books (the two marked, then the other two by title), because fixture books
never reach a built page. Against `pnpm dev` it asserts the rules instead: the two headings in
order, at most eight and four cards, no slug twice, the recommended shelf's titles in the order of
`/api/showcase`, because a parallel spec's fixture book may be the newest book at that moment.

Scripts-off checks use `test.use({ javaScriptEnabled: false })` as `header-search.spec.ts` does.
`frontend/tests/prerender/prerender.spec.ts` gains a test that `index.html` holds both headings and
the card titles, and that no shelf carries `arrives` (020 FR-019 is already checked page-wide).

The page-wide specs that iterate `PAGES_IN_SCOPE` in `pages.ts` (`contrast.spec.ts`,
`high-contrast.spec.ts`, `target-size.spec.ts`, `typography.spec.ts`, `page-column.spec.ts`,
`signed-in.spec.ts` and others) already include `/` ("the landing page"), and `landing.spec.ts`
runs axe on it, so the zero-incomplete contrast rule, forced colours and target sizes cover the
shelves with no edit.

`home-continue.spec.ts` asserts today that the section's previous sibling contains «Про проєкт»;
that becomes the last shelf, and the "moves nothing" measure adds both shelves' boxes (SC-006).

## R8. Look and markup

**Decision**: no new visual language (FR-017). The shelf reuses, by joining selectors rather than
copying rules:

- `.landing__continue` (top margin) → `.landing__continue, .landing__shelf`;
- `.landing__continue-head` (heading row, link at its end, wraps on a phone) →
  `.landing__continue-head, .landing__shelf-head`;
- `.landing__continue h2` (display face, 1.5rem) → `.landing__continue h2, .landing__shelf h2`;
- `.pill-link` with `PaginationNextIcon` for «Увесь каталог», as «Уся моя бібліотека» is drawn;
- `BookList` with `headingLevel={3}` and its `.book-grid` (two columns under 40em).

Markup: `<section className="landing__shelf" aria-labelledby={id}>` holding
`<div className="landing__shelf-head"><h2 id={id}>…</h2>{link}</div>` and the `BookList`. The `id`
comes from `useId()`. No `.arrives`, no live region, no focus management.

**Alternatives considered**: a sideways-scrolling row (spec Out of Scope; also a scroll container
needs its own keyboard handling). Different card sizes per shelf (new visual language).

## R9. Documentation

- `docs/BACKLOG.md`: strike «Home page as a showcase» with "Done in 024" (FR-020).
- `CLAUDE.md`, Backend gotchas, the seed bullet: one sentence that `recommendedPlace` in
  `books.json` (and `Радимо:` in `content.md`) orders «Радимо послухати», with places unique from 1.
- `frontend/CLAUDE.md`, Browser suite: one sentence that a fixture book is the newest book while it
  exists, so on the dev server it shows on the home page's «Нові надходження».

## R10. The marks shipped today

**Decision**: `stratehiia-i-taktyka-liderstva` place 1 (the one book with recordings, so the first
card can be heard) and `shchodennyk-sotnyka-ustyma-yak-kozaky-kavkaz-voiuvaly` place 2. «Нові
надходження» then holds `yevhen-konovalets-oda-vozhdyzmu` and
`liudyna-na-perekhresti-rozdumy-pro-ekzystentsiinyi-intelekt`, in that (title) order, and every
book is on the page once (SC-001). A placeholder for the owner to change (spec Assumptions).
