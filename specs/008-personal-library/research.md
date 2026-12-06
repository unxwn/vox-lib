# Research: Personal Library

Phase 0 of [plan.md](plan.md). Each entry is a decision the plan rests on, with the reason and what
was rejected. Product decisions taken in clarify are in [spec.md](spec.md); these are the decisions
about how.

## R1. Storing a saved book: one row per account and book, inserted if absent

**Decision**: A `saved_books` table with `account_id`, `book_id` and `saved_at`, primary key
`(account_id, book_id)`, foreign keys to `accounts` and `books` with `ON DELETE CASCADE`. Saving is
one statement, `INSERT ... ON CONFLICT (account_id, book_id) DO NOTHING`, with `saved_at` taken from
the server's clock. Removing is one `DELETE`. No further index: every read filters by account,
which the primary key's leading column serves, and sorts at most one account's rows.

**Rationale**:

- The key makes "at most one save per person and book" a property of the data, and the conflict
  clause makes saving idempotent without a read first. Two tabs saving the same book at once would
  otherwise race into a key violation, exactly the race 005 research R7 closed for positions.
- `DO NOTHING` keeps the first `saved_at` (FR-029); removing and saving again gives a new one, which
  moves the book to the top of «Збережені», as a person would expect.
- Server time, not client time: nothing is replayed from an offline queue (spec assumption), so
  there is no reason to trust a device clock, which 005 had to cap.
- Cascades match `listening_positions` (005 data model): a save cannot outlive its person or its
  book (FR-028). That is also the whole answer to account deletion, which 002 never built: whatever
  removes an account later removes its saves without knowing they exist.
- No soft delete and no history: a removed save is gone, which is what the person asked for.

**Alternatives considered**: a boolean column on `listening_positions` (a saved book need not be
started, and a started book need not be saved); a surrogate id (nothing refers to a save by id);
a client timestamp (no queue to order); an index on `(account_id, saved_at)` (premature at the
catalogue's size; add it when a library can exceed a page, with paging).

## R2. The saved-books resource

**Decision**:

| Method and path                               | Answer                                                        |
| --------------------------------------------- | ------------------------------------------------------------- |
| `GET /api/account/saved-books`                | `200 { items: SavedBook[] }`, newest first                    |
| `GET /api/account/saved-books/{bookSlug}`     | `200 SavedBook`, or `404` when not saved or not listed        |
| `PUT /api/account/saved-books/{bookSlug}`     | `204`; `404` when no listed book has the slug                 |
| `DELETE /api/account/saved-books/{bookSlug}`  | `204`, whether or not it was saved, and for any slug          |

`SavedBook` is `{ book: BookSummary, savedAt }`, the same shape in the collection and as the item.
All four require `SignedInPolicy`; `PUT` and `DELETE` carry `AntiforgeryGuard`. Contract in
[contracts/library.yaml](contracts/library.yaml).

**Rationale**:

- A save is a thing the account has, addressed by the book it is about, so `PUT` creates it and
  `DELETE` removes it, both idempotent, which is what lets the client's sender repeat a request
  after a failure without thinking (R7). A `POST` to the collection would need a body and would not
  be idempotent.
- The slug, not the book id, in the path: the client only knows slugs, as for positions.
- `DELETE` answers `204` for a slug it cannot resolve. A book that has been unpublished cannot be
  resolved, and the person cannot see it anyway; its save is kept and returns with the book
  (R4). Answering `404` would make the toggle report a failure for something that did not fail.
- The item read is how a book page learns the toggle's state: one small request for one book,
  rather than the whole collection on every book page.
- `BookSummary` in the item is mapped by `BookEndpoints.ToSummary`, the mapping the catalogue
  uses, so a card in «Збережені» and a card in the catalogue cannot differ.

**Alternatives considered**: `POST /api/account/saved-books` with a slug in the body (not
idempotent, two shapes for one thing); a toggle endpoint (an RPC, and a retried toggle undoes
itself); including `isSaved` in the public `BookDetail` (public responses are prerendered and must
not depend on who asks).

## R3. Started books: a collection read over 005's positions, carrying the whole book

**Decision**: `GET /api/account/listening-positions?finished=false&limit=4` returns
`{ items: [{ book: BookDetail, position: ListeningPosition }] }`, the caller's positions in listed
books with a recording, most recently updated first, ties broken by slug. `finished` is an optional
filter (absent means both); `limit` is optional, 1 to 100, absent means all. The library page omits
`limit`; the home page passes `4`. `book` is mapped by `BookEndpoints.ToDetail`, made public for it;
`position` is 005's `ListeningPosition` contract unchanged.

**Rationale**:

- 005's plan put the account's positions at `/api/account/listening-positions/{bookSlug}` and named
  that path as "where a future collection lands". A collection over the same resource, filtered,
  is the resource-shaped answer (Constitution V); a new resource named for one screen
  ("books-in-progress", "continue-listening") would be a view, not a thing.
- **`BookDetail`, not `BookSummary`**: resuming calls `player.resume(book, chapter, offset)`, which
  needs the chapters, titles, language and cover. With only a summary, the press would have to
  fetch the book first, between the gesture and playback, and iOS refuses to start audio that is
  not started in the gesture's own turn (005 research R5). The detail also carries what 006's
  `bookProgress` needs (chapter positions and running times), so the percentage on a card is
  computed by the same function as on the book page and cannot differ (SC-003). The description
  makes each item a little larger; a person's list is bounded by the catalogue.
- The rules are 005's, unchanged: a position in an unpublished book, in a book with no recording, or
  naming a chapter the book no longer has is not returned (`ListeningProgress.ReadAsync` already
  hides all three for one book). Filtering and the limit are applied after those rules, so a hidden
  book never takes one of the four places on the home page.
- Most recently updated first is "most recently listened" (FR-013), because `updated_at` is when the
  client reached the position. Ties are broken by slug so the order is total.

**Alternatives considered**: a server-computed percentage in the item (two implementations of 006's
rounding, which 006 research R2 already rejected); fetching each book's detail from the client
(one request per card, and the iOS problem above); a dedicated `/api/account/library` returning
both lists in one response (one screen's view as a resource, and the home page would pay for the
saved list it does not show).

## R4. Rules, and where they live

**Decision**:

- `Book.CanBeSavedBy(Listener listener) => IsListed && listener.IsSignedIn`, beside
  `IsAudioAudibleBy`. No recording requirement (spec clarification).
- `SavedBook.For(Book book, Listener listener, DateTimeOffset now)` builds a save only when
  `book.CanBeSavedBy(listener)`, and throws otherwise, as `ListeningPosition.Record` refuses a
  negative offset.
- `PersonalLibrary` in `VoxLib.Orchestrator/Library/` resolves slugs through
  `IBookRepository.FindBySlugAsync` (listed books only), lists through the new
  `IBookRepository.FindByIdsAsync` (listed books only), and orders.
- An unpublished book's save is hidden, not deleted, as 005 hides positions (FR-026). A book whose
  recording is withdrawn stays saved and leaves the started list (FR-027), because the started list
  inherits 005's "no recording, nothing to continue" rule.

**Rationale**: Constitution VII's own example is the access rule on `Book`. "Who may save what"
is the same kind of rule; written in the orchestrator, the next caller (an import, an admin tool)
could skip it. Reading through the repository, which only ever returns listed books, is what makes
"unpublished means invisible" hold for every list without a filter in each.

**Alternatives considered**: deleting saves when a book is unpublished (republishing would lose
them, and unpublishing is often temporary); a join query in the store that returns books (it would
duplicate the repository's published-only filter and its includes).

## R5. Headers, rate limits and antiforgery on the new endpoints

**Decision**: All five endpoints carry `NoStoreFilter` (`Cache-Control: no-store`,
`X-Robots-Tag: noindex`), require `SignedInPolicy`, and are not attached to the
`account-by-client` rate limit policy. `PUT` and `DELETE` carry `AntiforgeryGuard`. On the client,
both writes go through `send` in `frontend/src/api/account.ts`.

**Rationale**:

- A personal list must not be kept by any cache: on a shared device, a back button or a proxy
  replaying another person's library is the failure FR-030 exists to prevent. `noindex` already
  comes from the `/api/account` middleware in `Program.cs`; the filter sets it too, as for 005.
- The limiter allows 100 requests per 15 minutes per client address and exists to slow down
  guessing credentials, which none of these accept (005 research R9). Two people behind one home
  router saving books would otherwise lock each other out of signing in.
- **The antiforgery token is bound to the identity it was issued to** (CLAUDE.md). A token issued
  while anonymous is refused once the person signs in, and the toggle is exactly the control a
  visitor meets anonymously, signs in from, and presses again. `send` retries once with a fresh
  token on the antiforgery problem, and `signIn` and `signOut` renew it; going through `send` is
  the whole defence, and `save-toggle.spec.ts` proves it by pressing the toggle right after signing
  in from its own explanation, without a reload. The backend tests cannot see this, because
  `AccountApiFixture` fetches a fresh token for every request.

## R6. The toggle's semantics

**Decision**: One `<button type="button">` holding the bookmark icon and the visible text
«Зберегти», with `aria-label="Зберегти в мою бібліотеку"`.

- **Signed in, state known**: `aria-pressed="true"` or `"false"`. The name and the visible text
  never change; the icon is filled when pressed and outlined when not.
- **Signed in, state not yet known**: no `aria-pressed`; a press waits for the state and saves.
- **Not signed in, or session unknown**: a disclosure, `aria-expanded` and `aria-controls` pointing
  at an explanation rendered directly after it, as 005's listen control (005 FR-008). No
  `aria-pressed`. While the session is unknown, a press waits for it, then saves or opens.
- **Announcements**: a `StatusRegion` (polite) beside the toggle says «Додано до моєї бібліотеки»
  or «Прибрано з моєї бібліотеки» when the final intended state is stored, or a failure sentence
  when it is not (contracts/ui.md section 3). Only the instance that was pressed speaks.
- Focus never moves.

**Rationale**:

- `aria-pressed` is the canvas's markup and the right pattern for a state of the thing named: the
  name says what is being toggled, not the next action. 005 research R14 rejected it for play/pause
  for the opposite reason, and the two decisions are consistent.
- A constant name is required with `aria-pressed`: changing the name to «Збережено» as well would
  announce two changes for one, and the visible text has to stay inside the name for voice control
  (WCAG 2.5.3), so the visible text stays «Зберегти» too. The filled bookmark carries the state
  visually, by shape, which survives forced colours (`currentColor` fill).
- Screen readers differ on announcing a pressed state that changes under focus; VoiceOver on iOS is
  the unreliable one, and it is the primary audience's. The request also settles after the press.
  So the status message is the guarantee; `aria-pressed` is the state a person can query.
- The name does not carry the book's title, unlike 005's «Слухати «…»». It is the owner's canvas
  name, and the context is never ambiguous: a book page has one book, and the player's region,
  heading and byline name the book it acts on. A title in the name would also make the name long
  and different on every page for a control whose meaning never changes. If the manual pass finds
  it unclear, `aria-describedby` pointing at the title adds the book without changing the name.
- Not announcing the anonymous disclosure's explanation follows 005: the expanded state is what is
  announced, and the explanation is the next thing in reading order.
- Switching one element between disclosure and toggle when the session resolves, rather than
  rendering two buttons, keeps focus on it, as 005's listen control does for the same reason.

**Alternatives considered**: a checkbox (wrong role for an action that is sent to a server, and it
would read as a form field); changing the name with the state (ambiguous with `aria-pressed`);
announcing through the player's live region (005 keeps that region to five kinds of message, and
the toggle also lives on the book page); `aria-disabled` while loading (the owner ruled out a
disabled control, and 005 FR-008 explains why).

## R7. One store for saved states, latest intent wins

**Decision**: `SavedBooksProvider` in `frontend/src/library/`, mounted in `root.tsx` inside
`SessionProvider` and around `PlayerProvider`'s children, holds a map from slug to entry for the
signed-in account. `useSavedBook(slug)` reads an entry, asks the API for it once per book page
visit when needed, and returns `{ status, saved, press }`. Every toggle for a slug shares the entry,
so the hero and the player agree at once (FR-006).

Each entry is `{ confirmed, intended, sending }`. A press flips `intended` and renders it. If nothing
is being sent, the store sends `intended` (`PUT` for saved, `DELETE` for not saved). When a request
settles:

- success: `confirmed` becomes what was sent; if `intended` still differs, send again; otherwise
  announce `intended`;
- failure: `intended` falls back to `confirmed`, and the failure is announced.

The transitions are a pure function in `savedIntent.ts`, unit-tested with Node's runner.

The map is cleared whenever the session's identity changes: sign-out, a different person signing
in, or a refresh that finds the session gone (FR-030). Requests in flight for the previous identity
are ignored when they settle.

**Rationale**:

- One request at a time per book, always carrying the latest intent, is the smallest rule that
  makes rapid presses converge on the last one (FR-007) without depending on the order responses
  arrive in. Idempotent `PUT` and `DELETE` (R2) make a resend harmless.
- A provider, like the session and the player, because the two toggles sit in different subtrees
  (the hero under the route, the toggle in the player above it).
- Optimistic, so `aria-pressed` is already the new value when the screen reader speaks the
  activation (plan, post-design re-check).
- No `localStorage`: a save is one press the person can repeat, and a queue would need the same
  per-account bookkeeping 005 built for positions for very little gain (spec assumption).

**Alternatives considered**: a module-level store (outlives the session in tests and is invisible
to React's tree); reading the whole saved list once per page load to know every state (the home
and catalogue pages would pay for it with no toggle on screen); pessimistic updates (the pressed
state would change after the screen reader has already spoken the old one).

## R8. Pressing before anything is known

**Decision**: The book page's toggle can be pressed before the session is known (the prerendered
document is anonymous) or before the saved state is read. Both follow 005's listen control: the
press waits for what it needs, then acts on the answer. An unknown session that turns out
anonymous opens the explanation; one that turns out signed in reads the saved state; an unknown
saved state means the press saves, and a book already saved stays saved. Nothing is removed by a
press whose state was not shown (FR-010).

**Rationale**: «Зберегти» is what the button says before the state is shown, so a save is what a
person pressing it means. Removing on such a press would undo something the person never saw.

## R9. The card for a book in progress

**Decision**: `ContinueCard` renders 006's `BookCard` with a new optional `children` slot after the
meta line, holding:

- 006's `BookProgress` («Прослухано N%», `aria-hidden` bar), fed by `bookProgress(book, position)`
  or, while the book is loaded in the player, by the player's chapter and elapsed time, exactly as
  `useBookProgress` does for the book page;
- «Ви зупинилися: {chapter title}», in the book's language for the title;
- a `<button>` with visible text «Продовжити» and the name
  `Продовжити «{book}»: {chapter}, {elapsed in words}`; while the book is loaded in the player,
  «Пауза» or «Відтворити» or «Слухати знову з початку», followed by «{book}», as 005's listen
  control names them (its `nameWithBook` helper is exported and reused).

The button is `position: relative` with a `z-index` above the title link's stretched `::after`, so
it receives its own clicks; it is its own tab stop. Pressing it calls `player.unlock()` and then
`player.resume(book, chapterPosition, offsetSeconds)` in the same turn, or `player.toggle()` for the
loaded book.

**Rationale**:

- Reusing the card keeps «Продовжити слухати» looking and reading like every other list of books
  (006 FR-009), and reusing `bookProgress` is what makes SC-003 true by construction.
- Two tab stops per card: the title opens the book page (as on every card) and the button resumes
  (spec clarification). Folding both into one link would make the link start playback, which a
  link must not do.
- The resume uses the position read with the list. 005's book page has the same window between
  reading and pressing; a press that resumes from a slightly stale point then saves the newer
  listening over it, which is the behaviour 005 accepted.
- `unlock()` first, inside the gesture, is 005 research R5.

**Alternatives considered**: a second, smaller card component (would drift from 006's); making the
whole card a button (the title would stop being a link to the book, and the card would be a button
named by all its text).

## R10. The library page and the home section are drawn in the browser only

**Decision**:

- `/library` is a route in `routes.ts`, absent from `scripts/catalogue-paths.mjs`, so the build emits
  no document for it and the single-page fallback serves it, like the account screens. Its `meta`
  returns the title «Моя бібліотека · {SITE_NAME}» and `robots: noindex, nofollow`.
- The page waits for the session. Anonymous: the explanation and links. Signed in: it reads the
  saved collection and the unfinished positions in parallel, shows the site's `LoadingState` until
  both answer and `ErrorState` with a retry if either fails, then the two sections (contracts/ui.md
  section 5).
- The breadcrumbs gain `library: 'Моя бібліотека'` in `TOP_LEVEL`: the library is a place, not a
  task, so it has a trail, unlike sign-in.
- `ContinueListening` on the landing page renders nothing until the session is signed in and the
  read (limit 4) has returned at least one book; then a headed section is appended after the
  landing page's last element. Prerendered `/` therefore stays byte-for-byte what it was (SC-006),
  and `prerender.spec.ts` asserts the landing document does not contain «Продовжити слухати».
- Both read once per mount; neither re-reads while open (spec assumption). On sign-out the
  provider clears, the page re-renders as anonymous and the section disappears (FR-030).

**Rationale**: Constitution IV and 002: personal pages are never prerendered and never indexed.
Appending rather than inserting is FR-025. Reading in parallel keeps the page's wait to the slower
of two small reads.

**Alternatives considered**: a `clientLoader` for `/library` (it would run before
`SessionProvider` has read the session, so it would need a second session read of its own, and it
would hold the whole page, header included, until both lists answered; a server `loader` is not an
option at all, because React Router refuses one on a route prerendering emits no document for, as
004 found); reserving space for the home section (would change the signed-out page).

## R11. How a person reaches the library

**Decision**: The avatar panel (006 research R13) gains a «Моя бібліотека» link between the address
and «Вийти». Following it closes the panel. The home section ends with «Уся моя бібліотека». The
header's main navigation is unchanged.

**Rationale**: 004 FR-008 keeps every tab stop before the account slot identical whatever the
session, so nothing moves when the session arrives; a fourth navigation link for signed-in people
would break that on every page. The avatar panel is already the signed-in person's own place, and
it stays a disclosure of links and one button, so no `menu` role is needed. The panel today closes
on Escape, outside clicks and tabbing out; following a link inside it is a navigation that leaves
the panel open over the new page unless it closes on the address changing, which is added.

## R12. The migration, and the parallel branches

**Decision**: One migration, `SavedBooks`, generated with `dotnet tool restore && dotnet ef
migrations add SavedBooks --project backend/src/VoxLib.Dal` (no `--startup-project`, CLAUDE.md). Its
`Up` creates only `saved_books`, its key and its two foreign keys.

Feature 007 (feedback form) also adds a migration on a parallel branch, and both change
`VoxLibDbContextModelSnapshot.cs`. Whichever branch merges second:

1. rebases onto `main`, taking `main`'s snapshot when the snapshot conflicts;
2. deletes its own migration and designer files;
3. runs `dotnet ef migrations add` again, so its migration's timestamp sorts after the other's and
   its snapshot holds both;
4. on a development database that applied the old id, runs
   `DROP TABLE saved_books; DELETE FROM "__EFMigrationsHistory" WHERE "MigrationId" LIKE '%_SavedBooks';`
   (or 007's equivalent) before restarting the API, which migrates at startup.

Feature 009 (sleep timer) adds its control to the same `.player__actions` row in `Player.tsx`, and
both features edit the FR-032 assertion in `player-controls.spec.ts` that lists the canvas controls
that must not exist. The second to merge keeps both controls (timer before «Зберегти», spec
clarification) and removes both names from that list.

**Rationale**: An EF snapshot is generated, not merged; resolving its conflict by hand produces a
model that matches neither migration. Regenerating is mechanical and is what the tool expects. The
development database is shared by every worktree in the container, so a migration applied by one
branch is visible to the others: harmless while ids differ, a failure when the same table is
created twice under a new id.

## R13. How each behaviour is proved

**Decision**:

- **Endpoint tests** (xunit, `WebApplicationFactory<Program>`, real PostgreSQL), in the account
  collection, with a `SavedBooks` helper beside `Listening/Positions.cs`:
  - `SavedBookTests`: anonymous `401` on all four; save then read the item and the collection;
    saving twice keeps `savedAt`; removing, then `404` on the item; removing what is not saved is
    `204`; a book without a recording can be saved; an unknown or draft slug is `404` on `PUT`;
    two accounts never see each other's saves; `PUT` and `DELETE` without a token, or with one
    issued to another identity, are `400`; `no-store` and `noindex` on every answer.
  - `SavedBookLifecycleTests`: newest first; unpublishing hides the book from the collection and
    the item while keeping the row, and republishing returns it with its `savedAt`; deleting the
    book or the account removes the row.
  - `ListeningPositionListTests`: anonymous `401`; `finished=false` leaves finished books out and
    absent `finished` includes them; order by `updatedAt`, newest first; `limit` caps after hiding;
    `limit` of 0 or 101 is `400`; unpublished books, books without a recording and positions in a
    missing chapter are left out; isolation; each item carries the book's chapters and 005's
    position fields.
  - `NoAudioExposureTests` (account side) sweeps the two new reads for recording keys and
    addresses.
- **Unit test**: `savedIntent.test.ts` for every transition in R7, including three presses before
  the first answer, a failure after a second press, and an answer for a previous identity.
- **Browser tests** (Playwright with axe), with the signed-in fixture and the existing position
  API to seed positions:
  - `save-toggle.spec.ts`: hero and player states, names, `aria-pressed`, filled icon, status
    messages, agreement between the two, reload, anonymous disclosure and links, pressing right
    after signing in from the explanation (the antiforgery case), a failure (`page.route` answering
    the `PUT` with a network error) reverting the state, axe in both states.
  - `library.spec.ts`: avatar link; signed out; empty; with started, finished and saved books;
    order; progress figure equal to the book page's; «Продовжити» resumes at the saved point;
    the loaded book's card follows the player; sign-out clears; axe and contrast in each state.
  - `home-continue.spec.ts`: no section signed out (the tab stops in `main` are the landing
    page's own) or with nothing started; the read asks for `limit=4`; link to the library; resume
    from the home page; nothing moves. Seeding more recorded books to show four of six would change
    the catalogue's first page under `catalogue.spec.ts` running in parallel, so the cap itself is
    proved by the endpoint test.
  - `prerender.spec.ts`: no `library` document; the landing document has no «Продовжити слухати».
- **Manual**: the VoiceOver and TalkBack passes for this feature's three stories join the deferred
  passes in `docs/BACKLOG.md` (SC-005).
