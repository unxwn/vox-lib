# Implementation Plan: Personal Library

**Branch**: `feature/personal-library` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/008-personal-library/spec.md`

## Summary

Give a signed-in person a library of their own. A «Зберегти» toggle, in the book page's hero and in
the expanded player, saves a book to the account; a «Моя бібліотека» page at `/library` lists the
books they are partway through and the books they saved; and the home page gains a «Продовжити
слухати» section with the four most recently listened. The server gains one table, `saved_books`,
behind a resource at `/api/account/saved-books`, and one collection read over 005's positions,
`GET /api/account/listening-positions`, whose items carry the book so the client can resume it and
derive its progress with 006's `bookProgress` without a second request. The client gains one shared
store for saved states, one toggle component used in two places, one card that extends 006's book
card with progress and a «Продовжити» button, one route and one home page section. Nothing is
prerendered that was not before, and the landing document a signed-out visitor receives does not
change.

Five things found in Phase 0 shape the plan more than the requirement list does.

**The toggle wants `aria-pressed`, and 005 rejected it for play/pause.** 005 research R14 named
play/pause by its action instead, because «Відтворити, натиснуто» is ambiguous. Saving is the case
`aria-pressed` exists for: the name «Зберегти в мою бібліотеку» describes the thing, not the next
action, so "pressed" reads as "saved". The canvas asks for it too. What `aria-pressed` cannot do is
guarantee that the change is spoken: VoiceOver on iOS does not reliably announce a pressed state
that changes under focus, and the stored change arrives after the press anyway. So a polite status
message confirms each stored change, and reports each failure (research R6).

**Two toggles for one book, on one screen.** The hero and the expanded player can both show the
book that is playing. Their states must agree at once (FR-006) and rapid presses must end where the
last one left them (FR-007), so the saved state lives in one store above the routes, beside the
session and the player, with one sender per book that always sends the latest intent and never two
requests at once. The rule is a small pure function with unit tests (research R7).

**The 006 book card covers itself with its title link.** Its `::after` is stretched over the whole
card, which is what makes the card one tab stop. A «Продовжити» button inside it would sit under
that layer and never receive a click. The button is lifted above it, and it stays a separate tab
stop, because resuming and opening the book are different things (research R9).

**Resuming from a list needs the whole book, and must not wait for it.** `player.resume` takes a
`BookDetail`; fetching one after the press would put a request between the gesture and playback,
which iOS punishes (005 research R5). The collection's items therefore carry `BookDetail`, mapped
by the same `BookEndpoints.ToDetail` the book resource uses, and the press unlocks and resumes in
the same turn (research R3).

**Feature 007 adds a migration on a parallel branch.** Both migrations touch
`VoxLibDbContextModelSnapshot.cs`, which git cannot merge meaningfully, and a development database
that has applied this branch's migration under one id will fail to apply a regenerated one. The
branch that merges second regenerates its migration on top of the first; the steps, and the one
statement that clears a development database, are in research R12 and the quickstart.

Decisions the owner may want to look at before tasks:

- Started books are read through `GET /api/account/listening-positions?finished=false`, a
  collection over 005's resource, rather than a new resource named for the library (R3).
- The library page's lists are read once when it opens and do not change while it is open, except
  for the card of the book in the player (spec assumption, R10).
- `/library` is linked from the avatar menu only, not from the header navigation (R11).
- Saved states are not queued offline (spec assumption, R7).

## Technical Context

**Language/Version**: C# on .NET 10 for `backend/`; TypeScript 7 with React 19.3 and React Router 8
for `frontend/`.

**Primary Dependencies**: No new package on either side. EF Core with Npgsql as today; the client
uses the existing `send` helper for writes, `StatusRegion` for announcements, `BookCard`,
`BookProgress`, `bookProgress`, `elapsedInWords` and `usePlayer`.

**Storage**: PostgreSQL, one migration, `SavedBooks`: a `saved_books` table keyed by account and
book, cascading from both. No change to `listening_positions`. No device storage: saved states live
on the server and in memory for the page view.

**Testing**: xunit with `WebApplicationFactory<Program>` and real PostgreSQL for both resources,
isolation, ordering, limits, publication, cascades, headers and antiforgery. Node's built-in runner
for the toggle's intent rule. Playwright with `@axe-core/playwright` for the toggle in both places,
the library page in every state, the home section, and the prerender assertions. Manual screen
reader pass deferred with the others (`docs/BACKLOG.md`).

**Target Platform**: Evergreen browsers on desktop and phones; VoiceOver on iOS and TalkBack on
Android decide whether this is done.

**Project Type**: Web application, `backend/` and `frontend/`.

**Performance Goals**: One request per book page for the saved state, made once the session is
known; two for the library page, in parallel; one for the home section. Each reads one account's
rows, bounded by the size of the catalogue. Resuming from a card makes no request before playback
starts other than 005's grant.

**Constraints**: Constitution II (rules on `Book`, contracts in `.Api`, persistence in `.Dal`, each
boundary mapped once); V (resources under `/api/`, relative paths); 004 FR-008 (nothing before the
account slot changes with the session); 005 FR-006 (no playback without a press) and its listen
control's disclosure pattern; 006's card, progress rounding and canvas icons. Personal responses
are `no-store` and `noindex`. Every write goes through `send`, which renews a stale antiforgery
token once (CLAUDE.md). Ukrainian copy, no em dashes.

**Scale/Scope**: One table, one migration, five endpoints (four on saved books, one collection on
positions). One new orchestrator service and one extended. Nine new frontend modules: the provider
and its hook, one pure rule, the toggle, the card, the list of cards, the home section, the route
and the API module, plus one icon. Changes to the hero, the player's row of actions, the avatar
panel, the landing page, the routes and the breadcrumbs. Three new browser specs and five extended
(`player-controls`, `player-layout`, `signed-in`, `pages.ts`, `prerender`), one unit test file,
three new backend test classes and one extended.

No unresolved unknowns remain. Phase 0 is recorded in [research.md](./research.md).

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

Evaluated against the six gates in `.specify/memory/constitution.md`.

**1. Accessibility.** PASS. Every interactive element is native: the toggle a `<button>` with
`aria-pressed`, the anonymous disclosure a `<button>` with `aria-expanded` and `aria-controls`, the
«Продовжити» control a `<button>`, the library entry a link. Names start with their visible text
(«Зберегти в мою бібліотеку», «Продовжити «…»: …»). The toggle's stored changes and failures are
announced politely through `StatusRegion`; nothing else announces itself, and nothing moves focus.
Lists are lists, books are headings, sections are headed. The saved state shows as a filled
bookmark, not a colour. Playback is reached only through the existing player, so 005's media
session obligations are untouched. Details in [contracts/ui.md](./contracts/ui.md).

**2. Dependency rule.** PASS. `VoxLib.Model` gains `Library/SavedBook.cs`,
`Library/ISavedBookStore.cs`, `Book.CanBeSavedBy(listener)`, `IBookRepository.FindByIdsAsync` and
`IListeningPositionStore.ListAsync`, and references nothing. Who may save what is the entity's rule;
`PersonalLibrary` and `ListeningProgress` in `.Orchestrator` own ordering, filtering and limits;
`.Dal` holds the DAO, the store and the migration; `.Api` maps domain to contract once, reusing
`BookEndpoints.ToSummary` and `ToDetail`, and names `.Dal` only in `Program.cs`. Handlers parse, call
one service and shape the answer.

**3. Audio and access.** PASS. No path moves audio, issues an address or caches anything. The new
collection returns `BookDetail`, which carries no recording key; the signed-in exposure sweep is
extended to it.

**4. HTTP.** PASS. `GET /api/account/saved-books`, `GET`, `PUT` and `DELETE
/api/account/saved-books/{bookSlug}`, and `GET /api/account/listening-positions` are resources and
a collection under the account, called by relative path through the Vite proxy.

**5. Tests.** PASS. Every behaviour names its proof in the quickstart's table and in the test list
under Project Structure, including the absences: another account's books, an unpublished book, a
visitor's request, the landing document.

**6. Abstractions.** PASS. Nothing from Principle VII's deferred list. The client store is a React
context like `SessionProvider` and `PlayerProvider`; the one raw SQL statement (insert if absent)
exists because a read followed by a write would race between two tabs, as 005's upsert did.

### Post-design re-check

All six gates still pass. Four places where the design reads a requirement rather than satisfying
its words literally, recorded so `/speckit-analyze` and the reviewer meet them as decisions:

**FR-004 "change its shown state at once".** The toggle is optimistic: `aria-pressed` flips in the
press's own render, before the request, so a screen reader that speaks the new state on activation
speaks the right one. A failure flips it back and says so (FR-005). The confirmation is spoken only
for the final stored state (FR-007), which is the request that settles last.

**FR-010 for the hero while the saved state loads.** Until the saved state is known, the button has
no `aria-pressed` at all and reads as a plain «Зберегти в мою бібліотеку» button; a press then waits
and saves. Showing "not pressed" while not knowing would be a claim the page cannot make.

**FR-025 "nothing already on screen moves".** The section is appended after the landing page's last
element; on a short landing page and a tall window that is visible without scrolling, and nothing
above it changes position. It reserves no space, because signed-out visitors must get the page
unchanged (FR-024).

**FR-008 and FR-010 for the prerendered book page.** The hero's toggle is prerendered in its anonymous form
(an unknown session is treated as anonymous until it resolves, as 005's listen control does), so
the element exists before the session is known and only its attributes change; focus on it is
never lost.

**Principle IV's `X-Robots-Tag` for an app route.** Every API answer this feature adds carries the
header. The `/library` document itself is served by the single-page fallback, which sends no
header for any app route today; like the account screens, it is kept out of indexes by never being
prerendered and by its robots meta. Making the eventual static host send the header for app routes
is a host configuration item, recorded in the backlog (T046) beside the redirects `site-rules.ts`
already asks the host for.

## Project Structure

### Documentation (this feature)

```text
specs/008-personal-library/
├── spec.md
├── plan.md                 # this file
├── research.md             # R1 to R13
├── data-model.md           # saved_books, the new reads, the client store
├── quickstart.md           # setup, migration notes, SC table, manual pass
├── contracts/
│   ├── library.yaml        # saved books and the positions collection (OpenAPI 3.1)
│   └── ui.md               # toggle, card, library page, home section, avatar link, icon
├── checklists/requirements.md
└── tasks.md                # /speckit-tasks
```

### Source Code (repository root)

```text
backend/src/
├── VoxLib.Model/
│   ├── Book/Book.cs                                  # + CanBeSavedBy(listener)
│   ├── Book/IBookRepository.cs                       # + FindByIdsAsync
│   ├── Listening/IListeningPositionStore.cs          # + ListAsync(accountId)
│   └── Library/                                      # new
│       ├── SavedBook.cs                              # For(book, listener, now)
│       └── ISavedBookStore.cs
├── VoxLib.Orchestrator/
│   ├── Library/PersonalLibrary.cs                    # new: find, list, save, remove
│   └── Listening/ListeningProgress.cs                # + ListAsync(listener, finished, limit)
├── VoxLib.Dal/
│   ├── Book/BookRepository.cs                        # + FindByIdsAsync
│   ├── Listening/ListeningPositionStore.cs           # + ListAsync
│   ├── Library/SavedBookDao.cs                       # new
│   ├── Library/SavedBookStore.cs                     # new, insert if absent
│   └── Persistence/
│       ├── VoxLibDbContext.cs                        # + SavedBooks mapping
│       └── Migrations/*_SavedBooks.cs                # new
└── VoxLib.Api/
    ├── Book/BookEndpoints.cs                         # ToDetail made public
    ├── Library/                                      # new
    │   ├── LibraryEndpoints.cs                       # saved-books GET, GET, PUT, DELETE
    │   └── Contracts/Responses/{SavedBook,SavedBooks}.cs
    ├── Listening/ListeningEndpoints.cs               # + GET listening-positions collection
    ├── Listening/Contracts/Responses/{ListeningPositionEntry,ListeningPositionList}.cs
    └── Program.cs                                    # registrations, MapLibraryEndpoints

backend/tests/VoxLib.Api.Tests/
├── Library/SavedBookTests.cs                         # 401, round trip, idempotence, isolation,
│                                                     # 404s, antiforgery, headers
├── Library/SavedBookLifecycleTests.cs                # order, unpublish and republish, cascades
├── Library/SavedBooks.cs                             # helper, as Listening/Positions.cs
├── Listening/ListeningPositionListTests.cs           # filter, order, limit, hidden books, isolation
└── Account/NoAudioExposureTests.cs                   # + the two new signed-in reads

frontend/
├── src/api/library.ts                                # new: saved books, books in progress
├── src/api/schema.d.ts                               # regenerated
├── src/library/                                      # new
│   ├── SavedBooksProvider.tsx                        # the shared store, per account
│   ├── useSavedBook.ts
│   ├── savedIntent.ts                                # pure: latest intent wins
│   ├── SaveToggle.tsx                                # toggle, disclosure, status
│   ├── ContinueCard.tsx                              # BookCard + progress + «Продовжити»
│   ├── ContinueListening.tsx                         # the list of ContinueCards, home and library
│   └── HomeContinue.tsx                              # the home page section, or nothing
├── src/components/icons.tsx                          # + BookmarkIcon
├── src/components/BookCard.tsx                       # + children slot below the meta line
├── src/components/BookHero.tsx                       # + SaveToggle beside ListenControl
├── src/components/SessionMenu.tsx                    # + «Моя бібліотека», close on navigation
├── src/components/ListenControl.tsx                  # nameWithBook exported for reuse
├── src/player/Player.tsx                             # + SaveToggle in the row of actions
├── src/routes/library.tsx                            # new
├── src/routes/landing.tsx                            # + HomeContinue at the end
├── src/routes.ts                                     # + library
├── src/catalogue/breadcrumbs.ts                      # + library: «Моя бібліотека»
├── src/root.tsx                                      # SavedBooksProvider
├── src/styles/catalogue.css, player.css, shell.css
└── tests/
    ├── unit/savedIntent.test.ts                      # new
    ├── a11y/save-toggle.spec.ts                      # new: hero, player, anonymous, failures
    ├── a11y/library.spec.ts                          # new: every page state, resume
    ├── a11y/home-continue.spec.ts                    # new: section, limit, unchanged signed out
    ├── a11y/signed-in.spec.ts                        # + avatar panel link
    ├── a11y/player-controls.spec.ts                  # FR-032 list loses «Зберегти»
    ├── a11y/pages.ts                                 # + /library in scope
    └── prerender/prerender.spec.ts                   # no /library document; landing unchanged

docs/ARCHITECTURE.md                                  # Library/ folder in section 9
docs/BACKLOG.md                                       # personal library done; library paging
CLAUDE.md                                             # gotchas found while building
```

**Structure Decision**: The existing five-project backend and the existing frontend, unchanged in
shape. Saving is a new feature folder, `Library/`, in `.Model`, `.Orchestrator`, `.Dal` and `.Api`,
beside `Listening/`, because a saved book is about a person and a book together and is not
listening. The started-books read stays in `Listening/`, because it is a read of positions. On the
frontend, everything about saved states and the library's lists is in `src/library/`, mounted once
in `root.tsx` above the routes, as `src/player/` is.

## Sequencing notes for tasks

- **Foundation first**: the entity rule, the table and migration, both resources with their
  endpoint tests, regenerated types, the API module, the shared store and its pure rule, the
  bookmark icon, and the card. Every story uses some of these.
- **Stories are independent after that**: US1 touches the hero and the player; US2 the route, the
  breadcrumbs and the avatar panel; US3 the landing page only.
- **Existing specs break on purpose** in US1 (`player-controls.spec.ts` asserts no «Зберегти»
  exists, 006 FR-032) and US2 (the avatar panel gains a link). Each story updates what it breaks.
- **Migration last-minute check**: before opening the pull request, if 007 has merged, regenerate
  this branch's migration on top of it (research R12).

## Complexity Tracking

No constitution violations. Nothing to justify.
