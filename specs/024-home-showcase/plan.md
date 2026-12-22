# Implementation Plan: Home Page as a Showcase

**Branch**: `feature/home-showcase` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/024-home-showcase/spec.md`

## Summary

One small read resource, one nullable column, and two shelves drawn by the landing route at build
time.

- **Data** (R1, R2, R3): `books.json` gains an optional `recommendedPlace` per book, with a matching
  `Радимо: N` line in `content.md`. `CatalogueSync` copies it to a new nullable column
  `books.recommended_place` and refuses a source with a duplicate place or one below 1. The
  addition time is the existing `added_to_catalogue_at`, which sync already keeps across a
  withdrawal. One migration, additive, safe against the previous release.
- **Rules** (R4): `Showcase` in `VoxLib.Orchestrator` holds the two limits (8 and 4) and the
  no-repeat rule; `IBookRepository` gains two reads, `ListRecommendedAsync` (published, marked, by
  place) and `ListNewestAsync` (published, not in an excluded set, newest first then by title and
  slug).
- **API** (R5): `GET /api/showcase` answers `{ recommended: BookSummary[], newArrivals:
  BookSummary[] }`, anonymous and with no query parameters, like `/api/books`.
- **Frontend** (R6, R7, R8): `routes/landing.tsx` gains a `loader` (not `clientLoader`), so both
  shelves are in the prerendered `index.html` and in its `.data` file. A pure
  `landingShelves(showcase)` decides which shelves show and which carries the link (unit-tested,
  because no browser test can empty a built page's shelves). A new `Shelf` component
  draws a named `<section>` with the heading row of «Продовжити слухати», the existing `BookList`
  and, on the last shelf shown, the pill link «Увесь каталог». `HomeContinue` stays last. In
  development a failed read draws no shelf; in the production build it fails the build.
- **Tests**: xunit endpoint and sync tests over a dedicated fixture; a new browser spec
  `home-showcase.spec.ts`; additions to `prerender.spec.ts` and `home-continue.spec.ts`; the
  existing page-wide axe, contrast and high-contrast specs already visit `/`.

## Technical Context

**Language/Version**: C# on .NET 10, ASP.NET Core minimal APIs, EF Core with PostgreSQL (backend);
TypeScript with React 19, React Router 8 in framework mode, Vite (frontend).

**Primary Dependencies**: none new.

**Storage**: PostgreSQL. One migration: `books.recommended_place integer NULL`. No index (R3).

**Testing**: xunit with `WebApplicationFactory<Program>` over a real PostgreSQL (`ApiFixture`
subclasses); `SyncDatabase` for the synchronisation and validation tests; Playwright with axe
(`frontend/tests/a11y`, `frontend/tests/prerender`), run whole with `pnpm test:a11y:built`.

**Target Platform**: evergreen browsers, scripts on or off; VoiceOver, TalkBack, NVDA.

**Project Type**: web application (backend + frontend).

**Performance Goals**: `/api/showcase` answers in one request with two book queries (each with
its includes), whatever the catalogue's size; the home page is a static document, so it reaches a
visitor exactly as the catalogue's first page does (SC-002).

**Constraints**: no new visual language (the heading row, `.pill-link`, `.book-grid` and
`BookCard` exist); every colour and size from `tokens.css` (`check-design-tokens.mjs`); nothing in
the prerendered document carries `.arrives` (020); `HomeContinue` stays the last child of
`.landing` and its arrival moves nothing (008 FR-024, 020); the migration must run against the
previous release's code.

**Scale/Scope**: 4 published books today, designed for hundreds. 1 migration, 1 endpoint, 2
repository reads, 1 orchestrator class, 1 component, 1 route loader, 1 new browser spec, 3 new
backend test classes, 2 seed files edited.

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| #   | Question                                                                    | Answer                                                                                                                                                                                                                                                                                                       |
| --- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Accessibility: every UI story operable by screen reader and keyboard?       | Yes. Each shelf is a `<section>` named by its `h2` (`aria-labelledby`), cards are the catalogue's own (`h3` title link, one stop), the pill link has visible text as its name, nothing announces or takes focus. No playback is added. No decoration is added. Proved by `home-showcase.spec.ts` and the page-wide axe, contrast and high-contrast specs. |
| 2   | Dependency rule: `.Model` free of outward references, rules out of handlers? | Yes. `IShowcase` and the repository reads are declared in `.Model`, implemented in `.Orchestrator` and `.Dal`; the limits and the no-repeat rule live in `Showcase`, not in the handler, which only shapes.                                                                                             |
| 3   | Audio and access: audio through the API, long-lived URL, anonymous audio?   | No. The response is `BookSummary`, which carries `hasRecording` and covers only, as `/api/books` does.                                                                                                                                                                                                      |
| 4   | HTTP: new routes are resources under `/api/`, called by relative path?      | Yes. `GET /api/showcase`, read by the landing loader through `apiGet`, which uses the relative path in the browser and the configured origin at build time as every catalogue read does.                                                                                                              |
| 5   | Tests: does every behaviour change name the endpoint test that proves it?   | Yes. `ShowcaseEndpointTests` (shelves, order, limits, no repeat, drafts), `ShowcaseEmptyCatalogueTests`, `ShowcaseSeedTests` (the shipped marks), `CatalogueValidationTests` and `CatalogueSyncTests` (the new field).                                                                                     |
| 6   | Abstractions: any deferred Principle VII item adopted?                       | No. Two repository methods and one small service, the same shape as `BookCatalogue`.                                                                                                                                                                                                                       |

Re-checked after Phase 1 design: unchanged, all six pass. No Complexity Tracking entry.

## Project Structure

### Documentation (this feature)

```text
specs/024-home-showcase/
├── plan.md              # This file
├── research.md          # Phase 0: R1 to R10
├── data-model.md        # Phase 1: the column, the seed field, the validation rules, the shelves
├── quickstart.md        # Phase 1: how to see and check it
├── contracts/
│   ├── showcase.yaml    # GET /api/showcase
│   └── ui.md            # the page's order, the shelf's markup and styles
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
backend/src/
├── VoxLib.Model/Book/
│   ├── IBookRepository.cs          # + ListRecommendedAsync, ListNewestAsync
│   ├── IShowcase.cs                # new: the showcase as the endpoint sees it
│   └── ShowcaseShelves.cs          # new: record (Recommended, NewArrivals)
├── VoxLib.Orchestrator/Book/
│   └── Showcase.cs                 # new: limits 8 and 4, no repeat
├── VoxLib.Dal/
│   ├── Book/BookDao.cs             # + RecommendedPlace
│   ├── Book/BookRepository.cs      # + the two reads
│   ├── Persistence/VoxLibDbContext.cs                  # + column mapping
│   ├── Persistence/Migrations/<ts>_AddRecommendedPlace.cs  # generated
│   └── Seed/
│       ├── CatalogueSource.cs      # SeedBook + RecommendedPlace (last, defaulted)
│       ├── CatalogueSync.cs        # copy, compare, validate
│       ├── books.json              # two books marked
│       └── content.md              # «Радимо: N» lines
└── VoxLib.Api/
    ├── Program.cs                  # register IShowcase, MapShowcaseEndpoints()
    └── Showcase/
        ├── ShowcaseEndpoints.cs    # new
        └── Contracts/Responses/Showcase.cs  # new

backend/tests/VoxLib.Api.Tests/
├── Infrastructure/ShowcaseApiFixture.cs      # new: a tailored catalogue
├── Infrastructure/ShowcaseCollection.cs      # new
├── Infrastructure/SyncDatabase.cs            # Sources.Entry gains recommendedPlace
└── Catalogue/
    ├── ShowcaseEndpointTests.cs              # new
    ├── ShowcaseEmptyCatalogueTests.cs        # new
    ├── ShowcaseSeedTests.cs                  # new
    ├── CatalogueSyncTests.cs                 # + the place is copied, changed, cleared
    └── CatalogueValidationTests.cs           # + duplicate place, place below 1

frontend/
├── src/
│   ├── api/catalogue.ts            # + Showcase type, fetchShowcase()
│   ├── api/schema.d.ts             # regenerated
│   ├── catalogue/showcase.ts       # new: loadShowcase(), the state type
│   ├── catalogue/landingShelves.ts # new: pure, which shelves show and which carries the link
│   ├── components/Shelf.tsx        # new
│   ├── routes/landing.tsx          # + loader, the two shelves before HomeContinue
│   └── styles/catalogue.css        # shelf selectors join the continue section's rules
└── tests/
    ├── a11y/home-showcase.spec.ts  # new
    ├── a11y/home-continue.spec.ts  # the section now follows the last shelf
    ├── unit/landingShelves.test.ts # new: FR-009 and FR-011 under node --test
    └── prerender/prerender.spec.ts # + the shelves are in index.html

docs/BACKLOG.md                     # strike «Home page as a showcase»
CLAUDE.md, frontend/CLAUDE.md       # one line each (R9)
```

**Structure Decision**: the existing web application layout. The endpoint gets its own area folder
`VoxLib.Api/Showcase/`, as every resource does; the domain pieces sit in the `Book` folders because
a showcase is a view of the catalogue's books.

## Complexity Tracking

None.
