# Feature Specification: Site Redesign

**Feature Branch**: `feature/site-redesign`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Redesign the public site to the approved design canvas
(https://claude.ai/artifact/5GiF14qCeeQ8ehqKRc8P13: catalogue, book page, expanded player, phone
artboards; read its comments first). Catalogue: a grid of book cards, cover on top in a fixed 2:3
frame with a blurred fill for covers of other proportions; the whole card is one link (title link
stretched over the card); authors as plain text on cards (this replaces 004's one-link-per-author-name
rule on cards; author pages and the book page keep author links); total duration; a clear "can listen
now" or "audio coming soon" mark; pagination at the bottom, no filter chips. Book page: a full-width
hero with the cover over a blurred backdrop, large title, author, facts in one line (duration,
chapters, language), the listen buttons beside the cover, and listening progress for a signed-in
person who has started the book. Below: description, chapter list with per-chapter progress and "you
stopped here", and a details panel. Header: search with an icon and no separate button; account as an
avatar menu. Footer per canvas. Player polish: every player icon matches the canvas exactly. Skip
buttons use style A (circular arrow with the interval number inside, drawn as real text in the site
font, not shapes) and show a short rising "-N"/"+N" confirmation on press (none under reduced motion).
The speed control stays a single pill that opens its list of speeds. A "player settings" button next
to it opens a bottom sheet with two choice groups, "skip back" and "skip forward" (5, 10, 15 or 30
seconds), as on the canvas artboard «Перемотка: вибір кроку», option 3, remembered on the device; the
skip buttons and their accessible names show the chosen intervals. Speed is not repeated in the sheet.
Decide in clarify: whether the background watermark stays (the canvas has none); whether the final
brand name replaces "AUDIO library" in this feature. Out of scope: narrator data (show nothing until
it exists), sleep timer, save to library, feedback form (feature 007)."

## Design source

The approved design is the canvas «vox-lib redesign». It is the visual reference for every screen
this feature changes, and the reference that "matches the canvas" means throughout this document.
These artboards apply:

| Artboard                                   | What it settles                                            |
| ------------------------------------------ | ---------------------------------------------------------- |
| Каталог (десктоп)                          | Header, card grid, card anatomy, pagination, footer, bar   |
| Сторінка книжки (десктоп)                  | Hero, listen buttons, progress, chapter list, details      |
| Розгорнутий програвач (десктоп)            | Expanded player layout and its icons                       |
| Нижня панель програвача, variant B         | The player bar at the foot of every page                   |
| Каталог (телефон), Програвач (телефон)     | Phone layouts of the catalogue and the expanded player     |
| Перемотка: стилі іконок, style A           | The skip button drawing                                    |
| Перемотка: вибір кроку, option 3           | The player settings sheet                                  |

Two review comments on the canvas are already resolved and are part of the design: the catalogue
has no filter chips and no book count above the grid, with pagination at the bottom instead; and
the phone player's plain speed selector became an icon control in a row of player actions.

Elements the canvas draws that this feature does **not** build, because they belong to later
features: the sleep timer («Таймер»), saving to a personal library («Зберегти»), the «Ще дії»
overflow menu (it has nothing to hold until those exist), and the narrator row in the details panel
(see FR-028). Where the canvas shows one of these, the screen is built without it and the rest of
the row closes up.

## Clarifications

### Session 2026-12-06

- Q: Does the decorated ground from 003 (the repeated wordmark watermark and the grain) stay, given
  the canvas draws a plain ground? → A: Both stay, and this feature makes them actually visible.
  Today the grain sits at an opacity nobody can see and the watermark is held so close to the
  ground colour that it barely registers; the owner intended both and has never seen either. They
  remain decorative, unannounced and outside every contrast calculation that matters, and still
  give way entirely under increased contrast and forced colours. The watermark text is the site
  name, «AUDIO library».
- Q: Does the final brand name replace «AUDIO library» in this feature? → A: No. «AUDIO library»
  stays everywhere the name is read, including the watermark.
- Q: On phone widths, does the header hide the navigation behind a «Меню» button as the canvas
  shows, or keep 004's visible bar? → A: The three navigation links stay visible, as 004 requires;
  only the search field collapses behind a magnifier button that reveals it. No hidden menu.
- Q: The canvas sets catalogue cards and book page text straight on the ground, while 003 FR-004
  puts running text on regions that subdue the decoration. Which holds now that the decoration
  becomes visible? → A: 003 holds (default chosen, not asked). The page's content column is a
  region that subdues the grain and the watermark behind its text, styled so it reads as the
  canvas's ground; the decoration shows clearly around and between regions, and behind the hero
  it is covered by the blurred backdrop.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pick a book from a grid of covers (Priority: P1)

A visitor opens the catalogue and sees the books as a grid of cards. Every card has the cover on
top, all covers in frames of one size whatever their real proportions, then the title, the author,
how long the book is, and whether it can be listened to now or its audio is still coming. The whole
card is one target: clicking or tapping anywhere on it, or pressing Enter on it, opens the book. A
keyboard user reaches each card with one Tab, and a screen reader user hears the title as the
link's name and the rest of the card as plain text after it. When the catalogue has more than one
page, the pages are offered at the bottom.

**Why this priority**: The catalogue is the first screen most visitors see and the one every
listening session starts from. It is also the least changed screen from the old design, so it is
where the new look proves itself first.

**Independent Test**: Open the catalogue at desktop and phone widths, with a mouse, a keyboard and
a screen reader, and confirm every card shows the elements above, opens its book from any point on
it, costs exactly one tab stop, and that covers of different proportions sit in identical frames.

**Acceptance Scenarios**:

1. **Given** the catalogue holds books with and without recordings, **When** a visitor opens it,
   **Then** every card shows the cover, the title, the author names, the total running time and
   exactly one of «Можна слухати» or «Аудіо незабаром».
2. **Given** a cover that is wider or squarer than 2:3, **When** its card renders, **Then** the
   whole cover is visible inside a 2:3 frame the same size as every other card's, and the space
   it does not fill shows a blurred, darkened copy of the same cover rather than an empty band.
3. **Given** a keyboard user tabbing through the catalogue, **When** they move from one card to
   the next, **Then** each card is one tab stop, the focus indicator surrounds the whole card, and
   Enter opens that book.
4. **Given** a screen reader user on a card, **When** they move through it, **Then** the title is
   announced as a link, and the authors, running time and availability are read as text, with no
   author name announced as a separate link.
5. **Given** a pointer anywhere on a card, including over the author names, the running time or
   the cover, **When** the visitor clicks, **Then** the book page opens.
6. **Given** the catalogue fits on one page, **When** it renders, **Then** no pagination is shown;
   **Given** it spans several pages, **Then** pagination with previous, numbered pages and next sits
   below the grid, and there are no filter chips and no book count above it.

---

### User Story 2 - See the book, and where I stopped, at a glance (Priority: P2)

A visitor opens a book. The top of the page is a full-width hero: the cover, standing over a
blurred and darkened enlargement of itself, and beside it a large title, the author as a link,
one line of facts (total running time, number of chapters, language), and the listen buttons. A
signed-in person who has started the book also sees how much of it they have heard. Below the
hero come the description, the chapter list, and a details panel. In the chapter list, chapters
already heard show as complete, the chapter they stopped in shows how far they got and says «Ви
зупинилися тут», and the rest show nothing.

**Why this priority**: The book page is where listening starts and resumes. Showing progress
where the person decides what to do next is the most useful thing the redesign adds that the
current site does not have.

**Independent Test**: Open the same book signed out, signed in without having started it, signed
in partway through it, and signed in having finished it, and confirm the hero, progress, chapter
marks and details panel in each state.

**Acceptance Scenarios**:

1. **Given** any visitor, **When** a book page renders, **Then** the hero shows the cover over a
   blurred backdrop made from the same cover, the title as the page's only top-level heading, the
   authors as links to their pages, and one line holding the total running time, the chapter
   count and the language.
2. **Given** a signed-in person partway through a book with a recording, **When** they open it,
   **Then** the hero offers «Продовжити: <chapter>, <time>» and «Слухати з початку» beside the
   cover, a progress bar with «Прослухано N%», and the chapter list marks earlier chapters as
   complete, the stopped chapter as partly heard with «Ви зупинилися тут», and later chapters as
   not started.
3. **Given** a signed-in person who has not started a book, **When** they open it, **Then** the
   hero offers the listen button and shows no progress bar, and no chapter carries a progress mark.
4. **Given** a signed-in person who has finished a book, **When** they open it, **Then** the
   progress reads complete, every chapter shows as complete, no chapter says «Ви зупинилися тут»,
   and the listen control offers to start again from the beginning, as 005 already does.
5. **Given** a visitor who is not signed in, **When** they open a book with a recording, **Then**
   the hero holds the account message and link that 005 put on the book page, in the place of the
   listen buttons, and no progress is shown.
6. **Given** a book without a recording, **When** its page renders, **Then** the hero says the
   audio is coming soon in place of the listen buttons, and the chapter list has no play buttons.
7. **Given** any book, **When** the details panel renders, **Then** it lists the authors as links,
   the running time, the chapter count and the language, and has no narrator row unless the book
   records a narrator.
8. **Given** the book currently loaded in the player, **When** its page is open, **Then** the
   progress bar and the chapter marks follow the playing position, so the page never contradicts
   the player.

---

### User Story 3 - Choose how far the skip buttons jump (Priority: P3)

A listener finds 10 seconds too short to skip an intro or too long to catch a missed word. In the
expanded player, beside the speed control, a «Налаштування програвача» button opens a sheet from
the bottom with two groups of choices, «Крок перемотки назад» and «Крок перемотки вперед», each
offering 5, 10, 15 or 30 seconds. Choosing applies at once: the skip buttons redraw with the new
numbers, their accessible names say the new intervals, and the device remembers the choice. Every
time a skip button is pressed, a small «−N» or «+N» rises from it and fades, confirming what
happened.

**Why this priority**: It is the one new capability in the player, and it builds on controls
listeners already use. The rest of the player work is visual polish.

**Independent Test**: Open the player settings, pick 15 back and 30 forward, close the sheet,
press each skip button, reload the page, and confirm the buttons, their names, the jumps, the lock
screen controls and the remembered choice all reflect 15 and 30.

**Acceptance Scenarios**:

1. **Given** the expanded player, **When** the listener activates «Налаштування програвача»,
   **Then** a sheet opens with two labelled groups of four choices each, the current intervals
   selected, focus moves into the sheet, and the sheet contains nothing about speed.
2. **Given** the sheet is open, **When** the listener chooses 15 seconds back and 30 forward,
   **Then** without any confirm step the skip buttons show 15 and 30, and are named «Назад на 15
   секунд» and «Вперед на 30 секунд».
3. **Given** the sheet is open, **When** the listener presses Escape or activates the close
   button, **Then** the sheet closes and focus returns to the settings button.
4. **Given** chosen intervals, **When** the listener presses a skip button, **Then** playback
   moves by that interval, under the same rules 005 set at chapter edges, and «−15» or «+30» rises
   briefly from the button and fades.
5. **Given** the device asks for reduced motion, **When** a skip button is pressed, **Then** no
   confirmation is shown at all.
6. **Given** chosen intervals, **When** the listener uses the lock screen or headphone skip
   controls, **Then** they jump by the same intervals as the page.
7. **Given** chosen intervals, **When** the listener reloads, or comes back another day on the
   same device, **Then** the same intervals are in force; **Given** a different device, **Then**
   the defaults apply there.

---

### User Story 4 - Search and the account from the header, on every page (Priority: P4)

A visitor on any page finds the search field in the header, with a magnifier icon inside it and no
separate button; typing and pressing Enter runs the search. A signed-in person sees a round avatar
with their initial at the end of the header, which opens a small menu holding their address and
the way to sign out. The footer at the bottom of every page says what the library is and links the
about page and the font licence, as the canvas shows.

**Why this priority**: The header and footer already work after 004; this story changes how they
look and removes a button, so it carries the least new value, though it touches every page.

**Independent Test**: On several pages, at desktop and phone widths, run a search with the
keyboard alone, open and close the account menu with keyboard and screen reader, and confirm the
footer content.

**Acceptance Scenarios**:

1. **Given** any page, **When** a visitor types in the header search and presses Enter, **Then**
   the search runs exactly as it does today, and there is no submit button in the header.
2. **Given** a screen reader on the search field, **When** it is reached, **Then** it is announced
   with its label and as a search field, and the magnifier is not announced.
3. **Given** a signed-in person, **When** the header renders, **Then** the account slot shows an
   avatar with the first letter of their address, whose accessible name includes the full address,
   so a person on a shared device can tell who is signed in without opening anything.
4. **Given** the avatar, **When** it is activated by click, Enter or Space, **Then** a menu opens
   showing the address and «Вийти»; Escape or a click elsewhere closes it and returns focus to the
   avatar.
5. **Given** a visitor who is not signed in, **When** the header renders, **Then** the account
   slot offers the single way in it offers today, and no avatar.
6. **Given** any page, **When** the footer renders, **Then** it holds one line saying what the
   library is, a link to the about page and a link to the font licence.
7. **Given** a phone-width screen, **When** the header renders, **Then** the library name and
   the three navigation links are visible, and search is a «Пошук» button; **When** it is
   activated, **Then** the field appears with focus in it, and Escape hides it again and returns
   focus to the button.

---

### User Story 5 - See the library's texture behind the pages (Priority: P5)

A sighted visitor notices that the deep blue ground is not flat: a fine grain runs across it, and
on a closer look the name «AUDIO library» repeats diagonally across it as a watermark. Neither
ever gets between them and what they are reading, and a screen reader user never hears about
either.

**Why this priority**: The decoration exists in code since 003 but cannot be seen. It is identity,
not function, so it comes last, but it should finally be real.

**Independent Test**: Open the catalogue and a book page at 100% zoom on an ordinary screen, and
confirm the grain and the watermark are visible in the margins around the content, absent behind
running text, absent under increased contrast, and that the contrast checks still pass.

**Acceptance Scenarios**:

1. **Given** a desktop-width page, **When** a sighted reviewer looks at the ground beside the
   content column, **Then** they see the grain without being told it is there, and can read
   «AUDIO library» in the watermark on a closer look.
2. **Given** any block of running text, **When** it renders, **Then** neither the grain nor the
   watermark is perceptible directly behind it.
3. **Given** increased contrast or forced colours, **When** any page renders, **Then** the
   ground is plain, with no grain and no watermark.

---

### Edge Cases

- **A cover far from 2:3**, such as a square or a landscape image: the frame stays 2:3 and the
  same size; the whole cover is visible, centred, and the blurred fill takes the rest. Nothing is
  cropped.
- **A book with no cover**: the card and the hero show the placeholder cover the site already
  uses, in the same frame, and the hero backdrop falls back to the plain ground instead of a blur.
- **A bright or white cover behind the hero text**: the backdrop is darkened enough that every
  piece of hero text still meets the contrast the rest of the site meets. The cover's colours never
  decide whether the title is readable.
- **A very long title or author list on a card**: it wraps rather than being cut off, and the
  card grows; the covers in a row stay aligned at the top.
- **Many authors on a card**: all names are shown as plain text, separated as the book page
  separates them.
- **A book whose saved position is in a chapter the book no longer has**: no chapter is marked
  «Ви зупинилися тут», and the progress is not shown, rather than showing a wrong figure; this is
  the same situation 005 already handles for the offer to continue.
- **Progress rounding**: a person who has heard a few seconds sees at least 1%, and only a finished
  book reads 100%.
- **The book page while the position is still being fetched**: the progress area reserves its
  space and appears without shifting the listen buttons, matching how the account slot already
  avoids moving content on load.
- **Pressing a skip button rapidly**: the confirmation restarts on each press rather than
  stacking several numbers on top of one another.
- **A skip that cannot go the full interval**, near the start of the first chapter or the end of
  the last: the confirmation still shows the interval pressed, and the move follows 005's rules.
- **Storage on the device unavailable or cleared**: the skip intervals fall back to the defaults
  without an error, as the remembered speed already does.
- **Skip number at large text sizes or high zoom**: the number stays inside the arrow and legible;
  two-digit numbers fit as well as «5» does.
- **Forced colours and high contrast modes**: cards, the hero, the avatar, the settings sheet and
  every player icon stay visible and distinguishable, as 003 requires of every other element.
- **Narrow phones (320 px)**: the catalogue keeps two columns of cards; the hero stacks the cover
  above the text; the settings sheet's four choices per group stay on one row and remain at least
  44 px tall.

## Requirements *(mandatory)*

### Functional Requirements

**Catalogue (P1)**

- **FR-001**: The catalogue MUST present books as a grid of cards that fills the available width,
  with two columns on the narrowest phones.
- **FR-002**: Each card MUST show, in this order, the cover, the title, the credited names, the
  book's total running time, and its availability mark.
- **FR-003**: Every cover on a card MUST sit in a frame of the same size and a 2:3 proportion,
  showing the whole cover without cropping, with any space it leaves filled by a blurred and
  darkened copy of the same cover.
- **FR-004**: Each card MUST be a single link to the book page, reached with one tab stop and
  activated from any point on the card. The link's accessible name MUST be the book title.
- **FR-005**: Credited names on a card MUST be plain text, not links. This replaces 004's FR-033
  for cards only: on the book page, the author pages and the authors index, every credited name
  stays a link.
- **FR-006**: The availability mark MUST read «Можна слухати» when the book has a recording and
  «Аудіо незабаром» when it does not, MUST be visible text rather than colour or icon alone, and
  MUST be shown at every width, including the phone layout where the canvas leaves it out.
- **FR-007**: The catalogue MUST show no filter chips and no book count above the grid. Pagination
  MUST sit below the grid and MUST NOT render when there is only one page.
- **FR-008**: The keyboard focus indicator on a card MUST outline the whole card, and any hover
  movement of the card MUST be absent under reduced motion.
- **FR-009**: The same card MUST be used wherever the site lists books: the catalogue, search
  results and an author's page.

**Book page (P2)**

- **FR-010**: The book page MUST open with a full-width hero holding the cover over a blurred,
  darkened backdrop made from the same cover, the title as the page's only top-level heading, the
  credited names as links, and one line of facts: total running time, chapter count, language.
- **FR-011**: The listen control from 005 MUST sit in the hero beside the cover, with every state
  005 defined (continue, start, start again, play/pause for the loaded book, the account message
  for signed-out visitors, and the not-available message for books without a recording).
- **FR-012**: For a signed-in person with a saved position in the book, the hero MUST show a
  progress bar and «Прослухано N%», where N is the share of the book's total running time before
  the saved position, rounded so that any progress reads at least 1% and only a finished book
  reads 100%. The bar MUST be described in words to assistive technology, not only drawn.
- **FR-013**: No progress MUST be shown to a visitor who is signed out or who has not started the
  book.
- **FR-014**: Below the hero the page MUST show the description, the chapter list, and a details
  panel, in that reading order.
- **FR-015**: For a signed-in person with a saved position, each chapter in the list MUST show its
  own progress: complete for chapters before the saved chapter, the fraction heard for the saved
  chapter together with «Ви зупинилися тут», and nothing for later chapters. A finished book shows
  every chapter complete and no «Ви зупинилися тут».
- **FR-016**: Each chapter's progress MUST be available to a screen reader as part of that row,
  for example «прослухано», «прослухано 18%», and MUST NOT rely on the drawn bar alone.
- **FR-017**: While the book is loaded in the player, the hero progress and the chapter marks MUST
  follow the player's position rather than the last saved one.
- **FR-018**: The details panel MUST list the credited names as links, the running time, the
  chapter count and the language, and MUST include a narrator row only when the book records a
  narrator.
- **FR-019**: All text in the hero MUST meet the site's contrast requirements whatever the
  colours of the cover behind it.

**Player (P3)**

- **FR-020**: Every icon in the player bar and the expanded player MUST match the canvas: play,
  pause, previous and next chapter, skip back and forward, expand and collapse, speed, player
  settings, the chapter list, and close.
- **FR-021**: The skip buttons MUST be drawn as style A from the canvas: a circular arrow with the
  interval number inside it. The number MUST be real text set in the site's typeface, not drawn
  shapes, and MUST stay inside the arrow for 5, 10, 15 and 30.
- **FR-022**: Pressing a skip button by any means on the page (pointer, touch, keyboard) MUST show
  a short «−N» or «+N» that rises from the button and fades, where N is the interval used. A new
  press MUST restart it rather than add a second one. Under reduced motion it MUST NOT appear at
  all.
- **FR-023**: The confirmation MUST be decorative and MUST NOT be announced; the button's name
  already says what it does.
- **FR-024**: The speed control MUST remain one control, shown as a pill with the current speed,
  that opens the list of speeds 005 defined. Its behaviour and remembered value are unchanged.
- **FR-025**: The expanded player MUST offer a «Налаштування програвача» button next to the speed
  control, which opens a sheet from the bottom of the player titled «Налаштування програвача».
- **FR-026**: The sheet MUST hold exactly two labelled groups, «Крок перемотки назад» and «Крок
  перемотки вперед», each a single choice among 5, 10, 15 and 30 seconds, with the current
  intervals selected. It MUST NOT repeat the speed control.
- **FR-027**: A choice in the sheet MUST take effect immediately, with no confirm step. The sheet
  MUST move focus into itself when opened, keep focus inside while open, close on Escape and on
  its close button, and return focus to the settings button when closed.
- **FR-028**: The skip buttons MUST show the chosen intervals, and their accessible names MUST say
  them: «Назад на N секунд» and «Вперед на N секунд».
- **FR-029**: Skip back and skip forward MUST move playback by the chosen intervals, everywhere
  005 offers a skip: the player bar, the expanded player, and the operating system's media
  controls and headphone gestures. The rules at chapter edges are those of 005.
- **FR-030**: The chosen intervals MUST be remembered on the device across reloads and visits,
  independently of the account, and MUST default to 10 seconds back and 10 seconds forward where
  nothing is remembered or storage is unavailable.
- **FR-031**: The player bar MUST keep the layout of the canvas's variant B: a thin progress line
  along its top edge, cover, book and chapter, skip back, play/pause, skip forward, elapsed and
  total time, speed, and expand.
- **FR-032**: Elements the canvas shows for later features (sleep timer, save to library, the
  «Ще дії» overflow menu) MUST NOT appear in any form, including disabled.

**Header and footer (P4)**

- **FR-033**: The header search MUST show a magnifier icon inside the field and MUST have no
  separate submit button. Pressing Enter in the field MUST run the search with the same address
  and results as today.
- **FR-034**: The search field MUST keep a label that names it, and the magnifier MUST NOT be
  announced. Everything else 004 required of the field (one search field per page, the field
  carrying the current term on the search page, its examples and suggestions) MUST continue to
  hold.
- **FR-035**: For a signed-in person, the account slot MUST show an avatar with the first letter
  of their address. Its accessible name MUST include the full address, and it MUST say it opens a
  menu.
- **FR-036**: The avatar MUST open a menu holding the address as text and «Вийти», operable by
  pointer and keyboard, closing on Escape, on «Вийти», or on a click outside it, and returning
  focus to the avatar when it closes without signing out.
- **FR-037**: Signing out from the menu MUST behave exactly as signing out does today, including
  saving the listening position first and clearing the player.
- **FR-038**: For a visitor who is not signed in, the account slot MUST keep its current single
  way in. The slot MUST keep 004's rules: last in the header, the same size before and after the
  session is known, and nothing focusable while it is unknown.
- **FR-039**: The footer on every page MUST hold one line saying what the library is, a link to
  the about page and a link to the font licence, laid out as on the canvas.
- **FR-040**: The header MUST keep the library name as a link home and the main navigation
  (Каталог, Автори, Про проєкт), with the current section marked visually and to assistive
  technology.
- **FR-041**: On phone widths the header MUST keep the library name and the three navigation
  links visible, wrapping at 320 px as 004 requires, with no hidden menu. The search field MUST
  collapse behind a magnifier button named «Пошук», which reveals the field and moves focus into
  it; Escape or leaving the empty field collapses it again and returns focus to the button. On the
  search page, where the field carries the current term, it MUST start revealed.

**Site-wide**

- **FR-042**: Every page that already shows breadcrumbs MUST keep them, styled as on the canvas.
- **FR-043**: Pages the canvas does not draw (landing, authors index, author page, search, about,
  account screens, not found) MUST take the new header, footer, colours, type and, where they list
  books, the new card, without other layout changes.
- **FR-044**: The ground behind every page MUST keep 003's grain and repeated diagonal wordmark,
  reading «AUDIO library», and MUST make both plainly visible to a sighted visitor at normal
  zoom wherever the ground shows: the grain as a fine, even texture, the wordmark legible as a
  name on close look while still reading as texture (003 FR-003). Both MUST stay hidden from
  assistive technology, out of selection, motionless, and absent under increased contrast and
  forced colours (003 FR-008, FR-009).
- **FR-044a**: Running text MUST sit on regions that subdue the decoration behind it (003
  FR-004), styled so the page still matches the canvas; the decoration shows around and between
  them. Every contrast obligation of 003 FR-006 MUST hold against the lightest point the newly
  visible decoration produces, not against the flat ground colour.
- **FR-045**: Every screen this feature changes MUST keep the accessibility the site already has:
  no new contrast, keyboard or screen reader failures in the existing automated checks, in forced
  colours, or under increased contrast.
- **FR-046**: The library's name as a person reads it MUST stay «AUDIO library» in this feature,
  wherever it appears: header, footer, document titles, shared links, messages and the
  watermark. Where the canvas shows «vox-lib», the site shows «AUDIO library».

### Key Entities

- **Book card**: one book as the catalogue, search results and author pages show it: cover, title,
  credited names, total running time, and whether a recording exists. Whether a recording exists
  is new to the lists; until now only the book page knew it.
- **Book progress**: for one signed-in person and one book, how much of the book lies before their
  saved position, as a share of the book's running time, plus the chapter they stopped in and how
  far into it. Derived from the listening position 005 already stores and the chapter running
  times; nothing new is stored.
- **Skip intervals**: the listener's chosen skip back and skip forward, each one of 5, 10, 15 or
  30 seconds, kept on the device beside the remembered speed, not on the account.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Side by side with the canvas at 1440 px and 390 px, the catalogue, the book page, the
  player bar and the expanded player show the same elements in the same arrangement, apart from
  the later-feature elements this document excludes. A reviewer finds no player icon that differs
  from the canvas.
- **SC-002**: On the catalogue, the number of tab stops between the header and the pagination
  equals the number of books on the page.
- **SC-003**: For every book in the development catalogue, its cover frame on a card has the same
  width and height as every other card's in the same row, whatever the cover's proportions.
- **SC-004**: A signed-in person partway through a book sees, on its book page, a percentage
  within one point of the true share of the running time heard, and the stopped chapter marked,
  without opening the player.
- **SC-005**: A screen reader user can, without sight, learn from the catalogue which books can
  be listened to now, and from a book page how much they have heard and where they stopped.
- **SC-006**: After choosing 15 back and 30 forward, a listener's next skip from the page, from
  the lock screen and from headphones moves 15 and 30 seconds respectively, and the choice survives
  a reload.
- **SC-007**: Opening the player settings, changing both intervals and closing the sheet takes no
  more than six keystrokes from the settings button, and focus ends where it started.
- **SC-008**: The existing automated accessibility suite passes on every changed page with zero
  serious or critical violations and zero colour contrast results left undecided, including hero
  text over the lightest cover in the catalogue.
- **SC-009**: Under reduced motion, pressing a skip button and hovering a card produce no movement
  on screen.
- **SC-010**: In a screenshot at 100% zoom, the grain and the watermark are visible to a reviewer
  who has not been told about them, while the contrast checks of SC-008 still pass against the
  lightest point the decoration produces.

## Assumptions

- The canvas is the visual authority for the screens it draws. Where it conflicts with an earlier
  feature's rule, this document says so explicitly (FR-005, FR-033, FR-035, FR-044a);
  everything else 003, 004 and 005 require continues to hold.
- 004 chose a named account landmark showing the address over "an avatar in a corner", so that a
  person on a shared device can tell who is signed in. The avatar keeps that guarantee by carrying
  the full address in its accessible name and showing it in the open menu; the visible initial is
  the change.
- 004 kept a submit button "for anyone who expects one". The requester has removed it; Enter in a
  labelled search field is the way to search, as on most sites, and the field already announces
  itself as a search.
- Per-chapter progress is derived from the one saved position per book that 005 stores: chapters
  before it count as heard, chapters after it as not. A person who skipped around is shown that
  simplification. Real listening history is out of scope, as 005 recorded.
- Default skip intervals stay 10 seconds back and 10 forward, the values 005 shipped, so nobody's
  player changes until they choose to change it. Speeds are unchanged.
- The settings sheet rises from the bottom of the expanded player at every width; on wide screens
  it need not span the full width. On the player bar there is no settings button, since the bar
  is the compact form and the sheet belongs with the full player.
- The canvas phone catalogue leaves out the availability mark; it is kept at every width
  (FR-006), because a listener on a phone needs it at least as much and leaving it out would hide
  information from the platform most of the target audience uses.
- The rising confirmation follows the requester rather than the canvas note: under reduced motion
  it is not shown at all, rather than shown in place without movement.
- The hero badge «Аудіокнига» that the canvas shows is decoration of the design and is kept; it
  carries no information, since every book in the library is an audiobook.
- Narrator data does not exist yet. The details panel shows a narrator row only for a book that
  records one, so it appears without further work once that data arrives.
- Whether a book has a recording becomes part of what the catalogue lists carry; it is public
  catalogue metadata, already public on the book page, so this does not change who may see what.
- No new pages, routes or addresses are introduced, and no existing address changes.

## Out of Scope

- Narrator data, and any narrator display until it exists.
- Sleep timer, saving to a personal library, the «Ще дії» overflow menu.
- The feedback form (feature 007).
- Filters, sorting, and choosing the catalogue's layout or page size; the canvas comment places
  those beside sorting and filters when those are built.
- Synchronising skip intervals or speed across devices.
- A light theme; the deep blue ground stays the only theme, as 003 settled.
