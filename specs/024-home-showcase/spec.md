# Feature Specification: Home Page as a Showcase

**Feature Branch**: `feature/home-showcase`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: the owner's choice from `docs/BACKLOG.md` (2026-12-22, in Ukrainian
originally), «Добірка + нові». The home page becomes a showcase. It keeps what it has (the heading,
the greeting, the two buttons «Переглянути каталог» and «Про проєкт», and «Продовжити слухати» for a
signed-in listener) and gains two shelves of books: «Радимо послухати», books the owner marks by hand
in the catalogue source, and «Нові надходження», the most recently added books, chosen
automatically. Both shelves are part of the page every visitor receives, without signing in and
with scripts off. They reuse the existing book card, and need sensible limits, ordering, behaviour
when a shelf would be empty, with today's four books and with hundreds, and a way to the full
catalogue. The page stays accessible to the project's standard and keeps the existing visual
identity, with no new visual language. The backlog item «Home page as a showcase» is struck as part
of the work.

## Why

The home page says what the library is and offers two ways on, the catalogue and the about page.
It shows no book at all to a visitor, so the first thing the site asks of somebody who arrived to
listen is another click, to a list sorted by title that says nothing about what is worth hearing or
what has just arrived. A listener who comes back sees the same page every time, whatever was added
since.

A showcase answers both: the owner says which books to start with, and the site says what is new,
with no work for the owner. Both are useful to the people this library is for only if they are
reached as easily as the rest of the page: by keyboard, by screen reader, in forced colours and on
a phone, and before any script has run.

## Clarifications

### Session 2026-12-22

Answered by the specifying agent on the owner's behalf, each with the recommended option (the owner
was not available).

- Q: How many books does each shelf hold? → A: «Радимо послухати» at most eight, «Нові надходження»
  at most four. Reason: four is what «Продовжити слухати» already shows on this page and one row of
  cards on a wide screen; the owner's own choice may run to two rows, and a longer list is the
  catalogue's job. Both limits are one setting each and can change without a redesign.
- Q: May one book appear on both shelves? → A: No. «Нові надходження» leaves out the books already on
  «Радимо послухати» and takes the next newest instead. Reason: with today's four books, a shelf of
  the four newest would repeat every recommended book and the page would show the same covers twice;
  with hundreds, a new book the owner also recommends is already on the page, higher up.
- Q: In what order does the owner's shelf run, and how does the owner say it? → A: In an order the
  owner gives: each marked book carries its place on the shelf (1, 2, 3 and so on) beside its other
  details in the catalogue source. Two books with the same place, or a place that is not a whole
  number from 1 up, stop the release with a message naming the books, as other mistakes in the
  source already do. Reason: a hand-made selection is ordered by hand; an order the site invents
  (by title, by date) would say nothing the owner meant.
- Q: Where does «Продовжити слухати» go now that the page has shelves? → A: It stays the last thing
  on the page, after both shelves. Reason: it appears only after the page has asked who the visitor
  is, and anything placed above the shelves would push them down under the pointer of somebody
  already choosing a book (the site's rule since 008 and 020 is that a late answer moves nothing
  already shown). The banner's «Моя бібліотека» remains the direct way there.
- Q: What does "the most recently added" mean when several books were added at the same moment, as
  today's four were? → A: Newest addition first; books added at the same moment follow the
  catalogue's own order, by title. Reason: the order is then always the same for the same catalogue,
  and it is the order a visitor already knows from the catalogue.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Books the owner recommends (Priority: P1)

A visitor opens the home page and, below the greeting and the two buttons, finds «Радимо
послухати»: the books the owner chose to start with, in the owner's order, each shown as the same
card the catalogue uses. One press on a card opens that book. The owner chooses the books by marking
them, with a place for each, in the catalogue source, where every book is already described, and the
shelf follows at the next release.

**Why this priority**: it is what makes the page a showcase rather than a front door: the library
saying, in its own voice, where to begin. It is the only part of the feature the site cannot work
out for itself.

**Independent Test**: mark two published books with places 2 and 1, release, and open `/` without
signing in and with scripts off: the shelf «Радимо послухати» holds those two cards, the second
marked first, and each card's title leads to its book.

**Acceptance Scenarios**:

1. **Given** the owner has marked three published books with places 1, 2 and 3, **When** anybody
   opens the home page, **Then** «Радимо послухати» shows those three cards in that order, after the
   two buttons.
2. **Given** ten books are marked, **When** the page is shown, **Then** the shelf holds the eight with
   the lowest places.
3. **Given** a marked book is not published, **When** the page is shown, **Then** it is not on the
   shelf and the shelf closes the gap.
4. **Given** no published book is marked, **When** the page is shown, **Then** there is no «Радимо
   послухати» heading, no empty shelf and no message about it.
5. **Given** two books in the catalogue source carry the same place, **When** a release is attempted,
   **Then** it stops before anything changes, with a message naming both books.
6. **Given** a keyboard user has passed «Про проєкт», **When** they press Tab, **Then** focus lands on
   the first recommended book's card, which a screen reader announces by the book's title, under the
   shelf's heading.

---

### User Story 2 - What has just arrived (Priority: P2)

Below the recommendations, «Нові надходження» shows the books most recently added to the catalogue,
newest first, chosen by the site with no work for the owner. Its heading carries a link, «Увесь
каталог», to the whole catalogue. No book shown on the owner's shelf is shown again here.

**Why this priority**: it keeps the page alive for a returning listener and costs the owner nothing,
but it follows the owner's shelf in importance and in place.

**Independent Test**: with no book marked, open `/`: «Нові надходження» holds the four newest
published books, newest first, and «Увесь каталог» opens the catalogue's first page.

**Acceptance Scenarios**:

1. **Given** a catalogue of hundreds of books, **When** the page is shown, **Then** «Нові
   надходження» holds the four most recently added published books that are not on «Радимо
   послухати», newest first.
2. **Given** today's catalogue, four books added at the same moment with two of them recommended,
   **When** the page is shown, **Then** «Нові надходження» holds the other two, in title order, and
   each of the four books is on the page exactly once.
3. **Given** every published book is already on «Радимо послухати», **When** the page is shown,
   **Then** there is no «Нові надходження» shelf, and «Увесь каталог» sits with the heading of
   «Радимо послухати» instead.
4. **Given** a book was withdrawn and later restored, **When** the page is shown, **Then** it counts
   as added when it first joined the catalogue, not when it came back.
5. **Given** a new book is added in a release, **When** the page is shown after that release, **Then**
   it is the first card of «Нові надходження» unless the owner has also recommended it.

---

### User Story 3 - The page still does everything it did (Priority: P3)

The greeting, the example text and both buttons stay at the top, as they are. A signed-in listener
with books in progress still gets «Продовжити слухати», now after both shelves, and its arrival moves
nothing above it. A visitor whose browser runs no scripts, a crawler, and a phone that has not
finished loading all receive the shelves in the page itself.

**Why this priority**: it protects what already works; nothing in it is new to a visitor, but each
part is easy to break while adding the shelves.

**Independent Test**: sign in as a listener with a book in progress, open `/` and hold back the read
of their books: the heading, the buttons and both shelves are drawn, and when the section arrives
after the last shelf none of them has moved.

**Acceptance Scenarios**:

1. **Given** a signed-in listener with a book in progress, **When** «Продовжити слухати» appears,
   **Then** it is the last section of the page, after both shelves, and nothing above it moves, takes
   focus or is announced.
2. **Given** scripts are off, **When** the home page is opened, **Then** both shelves, their cards and
   «Увесь каталог» are present and every link in them works.
3. **Given** any visitor, signed in or not, **When** the page is shown, **Then** the shelves hold the
   same books for both.
4. **Given** forced colours, more contrast or reduced motion is asked for, **When** the page is shown,
   **Then** the shelves follow those settings exactly as the catalogue's cards do.

### Edge Cases

- **An empty catalogue**: neither shelf is shown, and the page is exactly what it was before this
  feature.
- **One published book**: it appears once, on whichever shelf claims it first («Радимо послухати» if
  marked, otherwise «Нові надходження»).
- **A recommended book with no recording yet**: shown, with the card's own «Аудіо незабаром» label,
  as the catalogue shows it. The owner chose it.
- **A book added while hidden from the catalogue and published later**: it counts as added when it
  first joined the catalogue, so it may enter «Нові надходження» lower than its publication suggests.
  Recorded as an assumption; today every book in the source is published when it is added.
- **The books for the shelves cannot be read while the page is being prepared**: the published site
  is never released without its shelves for that reason. In a developer's own run the page shows its
  greeting and buttons with no shelf and no error message, because the shelves are an addition to the
  page and not its purpose.
- **A very long title or many authors**: the card wraps as it does in the catalogue; a shelf never
  scrolls sideways.
- **A book on a shelf that is also in «Продовжити слухати»**: it may appear in both, because the
  second is personal and comes later; the shelves never depend on who is looking.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The home page MUST keep its heading, its greeting, its example text and its two
  buttons, «Переглянути каталог» and «Про проєкт», at the top, in their present order and wording.
- **FR-002**: The home page MUST show a shelf headed «Радимо послухати» holding the published books
  the owner has marked, in the owner's order, at most eight.
- **FR-003**: The owner MUST be able to mark a book as recommended, with its place on the shelf, in
  the catalogue source beside the book's other details, and to unmark it there. The marks take effect
  with the next release, as every other change to the source does.
- **FR-004**: A mark on a book that is not published MUST have no visible effect.
- **FR-005**: A release MUST stop, changing nothing, when two books in the catalogue source share a
  place or a place is not a whole number from 1 up, with a message naming the books concerned.
- **FR-006**: The home page MUST show a shelf headed «Нові надходження» holding the most recently
  added published books that are not on «Радимо послухати», newest first, at most four. Books added
  at the same moment MUST follow the catalogue's order by title.
- **FR-007**: A book's addition time MUST be the moment it first joined the catalogue, kept when it is
  withdrawn and restored.
- **FR-008**: No book MUST appear on both shelves.
- **FR-009**: A shelf with no books MUST be absent entirely: no heading, no empty message and no
  reserved space.
- **FR-010**: Every book on a shelf MUST be shown with the same card the catalogue uses, with the
  same content, the same single link named by the title and the same behaviour.
- **FR-011**: The heading of «Нові надходження» MUST carry a link «Увесь каталог» to the catalogue's
  first page; when that shelf is absent and «Радимо послухати» is shown, the link MUST be with the
  heading of «Радимо послухати» instead. When neither shelf is shown, the link is absent (the button
  «Переглянути каталог» remains).
- **FR-012**: Both shelves MUST be part of the page as it is first delivered: present for a visitor
  who is not signed in, for a browser running no scripts, and for a crawler, and identical for every
  visitor.
- **FR-013**: The shelves MUST reflect the catalogue as of the latest release, as the catalogue's
  other pages do.
- **FR-014**: The page MUST be ordered: greeting and buttons, «Радимо послухати», «Нові
  надходження», then «Продовжити слухати» for a signed-in listener with books in progress. The
  arrival of «Продовжити слухати» MUST move nothing above it, take no focus and announce nothing.
- **FR-015**: Each shelf MUST be a region of the page named by its heading, at the level below the
  page's own heading, with its books' titles one level below that, so a screen reader user can move
  shelf by shelf and book by book.
- **FR-016**: Keyboard order MUST follow the order on screen: the two buttons, then each shelf's link
  where it has one and its cards in order. Nothing on a shelf may take focus or be announced on its
  own.
- **FR-017**: The shelves MUST use only the site's existing visual language: the heading and link of
  «Продовжити слухати», the catalogue's grid and cards, and the page's existing surface. On a phone
  they MUST lay out as the catalogue's grid does, two cards to a row, with no sideways scrolling at
  any width.
- **FR-018**: The shelves MUST meet the site's accessibility standard on every check the rest of the
  site meets: no critical or serious automated accessibility violation, no text whose contrast the
  automated check cannot establish, and correct appearance in forced colours, with more contrast and
  with reduced motion.
- **FR-019**: If the books for the shelves cannot be read while the page is being prepared, the page
  MUST still show its greeting and both buttons, with no shelf and no error message, and a release
  MUST NOT go out in that state.
- **FR-020**: The «Home page as a showcase» item in the project's backlog MUST be struck as done, in
  the same change.

### Key Entities

- **Recommendation mark**: the owner's statement that a book belongs on «Радимо послухати», with its
  place on the shelf (a whole number from 1). At most one per book; places unique across the source.
- **Shelf**: a titled, ordered, limited selection of published books on the home page. Two exist:
  «Радимо послухати» (by the owner's marks) and «Нові надходження» (by addition time).
- **Addition time**: when a book first joined the catalogue. Already recorded for every book; this
  feature is the first to show its effect.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With today's catalogue and two books marked, every published book appears on the home
  page exactly once, with scripts off as well as on.
- **SC-002**: With a catalogue of several hundred books, the home page shows at most twelve cards on
  its shelves, and it reaches a visitor no later than the catalogue's first page does.
- **SC-003**: The home page with both shelves has zero critical or serious automated accessibility
  violations and zero contrast checks left undecided, at 1440, 1024 and 390 pixels wide, and in
  forced colours and with more contrast.
- **SC-004**: With both shelves shown, one press of Tab from «Про проєкт» reaches the first
  recommended book, and a screen reader user can reach each shelf by its heading in one step.
- **SC-005**: Recommending or unrecommending a book takes the owner one edit, in one place in the
  catalogue source, and no other step before the next release.
- **SC-006**: When «Продовжити слухати» arrives for a signed-in listener, no element above it moves by
  even one pixel.
- **SC-007**: At 1440, 1024 and 390 pixels wide, the page shows no overlap, clipped text or sideways
  scrolling, checked on screenshots of each.

## Assumptions

- The owner's marks for today's four books are a placeholder for the owner to change: two of the
  four are marked, so that both shelves can be seen with today's catalogue.
- Addition time is the moment a book first joined the catalogue, which the site already records. A
  book that joined hidden and was published later counts from when it joined; today every book in
  the source is published when it is added, so the difference cannot be seen yet.
- The shelves change only with a release, as every catalogue page does; there is no change between
  releases to show.
- A visitor's own history (what they saved, what they listened to) does not shape the shelves.
  Personal recommendations are a later feature (`docs/ARCHITECTURE.md` section 6, V4).

## Out of Scope

- Personal recommendations, or any shelf that differs between visitors.
- A page of all new arrivals, or sorting the catalogue by addition time (the backlog's «Catalogue
  sorting, filters, layout and page size choice» covers it).
- Marking books through an administration screen (the backlog's administration panel).
- Sideways-scrolling carousels or any other new way of laying out books.
- Rewriting the greeting or the example text, which still wait for the owner's real copy.
