# Feature Specification: Site Redesign 2 and Book Notes

**Feature Branch**: `feature/site-redesign-2`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "Bring the public site to the «Редизайн 2» page of the design canvas.
The owner reviewed the shipped 006 and 009 site and asked for: a scratched-iron ground with the
site name stamped into it instead of the even grain; the availability mark moved onto the cover;
one consistent row of player actions with one shape of sheet for speed, sleep timer and skip step,
and no speeds above 2×; a menu button and side drawer for navigation on phones; «Моя бібліотека» in
the desktop navigation; a themed scrollbar; a quieter book hero. And a new capability: personal
notes on a book, written while listening, each tied to the moment in the recording where it was
written."

## Design source

The design canvas «vox-lib redesign» (https://claude.ai/artifact/5GiF14qCeeQ8ehqKRc8P13), page
«Редизайн 2», is the visual reference for every screen this feature changes. Page «006: як на
сайті зараз» records what is shipped today and is kept for comparison.

| Artboard (page «Редизайн 2»)            | What it fixes                                                  |
| --------------------------------------- | -------------------------------------------------------------- |
| Каталог (десктоп)                       | Desktop header and navigation, cover labels, the ground        |
| Сторінка книжки з нотатками (десктоп)   | Book hero without the eyebrow, «Мої нотатки» beside the body   |
| Розгорнутий програвач (десктоп)         | The dock of actions, the chapter panel with its tab bar        |
| Листи програвача і нотатки              | The sheets (speed, timer, skip step, note), notes tab, editing |
| Тло, скролбар і мітки                   | The ground up close, the scrollbar, the two cover labels       |
| Каталог (телефон), Меню (телефон)       | The phone header and the navigation drawer                     |
| Програвач (телефон), Нова нотатка       | The phone player, the dock on a phone, a bottom sheet          |

Where this document and the canvas disagree, this document holds; each such place is named.

## Clarifications

### Session 2026-12-08

The owner asked for autonomous delivery and reviews at the end, so these are defaults chosen by
the author, not answers from the owner. Each can be overturned in review.

- Q: Is this one feature or two? → A: One. The redesign and the notes share the player's row of
  actions and its panel, and repository permissions made a second branch impractical. Notes are
  their own user story and can be reviewed apart.
- Q: Where does «Моя бібліотека» go in the desktop navigation? → A: Last, after «Про проєкт». The
  canvas draws it third, but the session is known only after the page loads, and a link appearing
  in the middle would push «Про проєкт» sideways under a reader's pointer (004 FR-008). At the end
  it moves nothing.
- Q: Does choosing a speed or a timer close its sheet? → A: Yes, one choice applies and closes,
  and focus returns to the dock button, as the 009 timer menu does today. The skip-step sheet holds
  two choices that are set together, so it stays open until closed.
- Q: Does playback pause while a note is written? → A: Yes. Opening the note sheet pauses
  playback if it was playing and remembers the moment; closing it (saved or not) resumes playback
  if it was playing before. Writing while the voice goes on loses the thought being written down.
- Q: In what order are notes listed? → A: By position in the book (chapter, then moment within
  it), not by date, so the list reads in the order of the book and matches the chapter list.
- Q: How is a note deleted? → A: The delete control asks once, in place («Видалити нотатку?»
  with «Видалити» and «Скасувати»); confirming removes it and says so politely. No undo.
- Q: Does the book page show «Мої нотатки» with no notes? → A: No. It appears for a signed-in
  person who has at least one note on that book. The empty state belongs to the player's notes
  tab, where a note can be written.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Player actions that look and work alike (Priority: P1)

A listener opens the expanded player and finds one row of actions under the play controls: Speed,
Sleep timer, Save and Skip step, each the same size, an icon above a short word that also tells
the current state («1,25×», «23:41», «Збережено», «Перемотка»). Speed, timer and skip step each
open a sheet of one shape: a title, a close button and a set of round choices. On a wide screen the
sheet stands above the row; on a phone it rises from the bottom. Speeds run from 0.5× to 2×.

**Why this priority**: The owner's sharpest complaint. Today the speed is a native select, the
settings a bare gear, the timer and save pills of different heights; on a phone the row wraps onto
two lines.

**Independent Test**: Start a book, expand the player, open each sheet with a pointer and with the
keyboard, choose a value, and see the dock label and the playback change; repeat at phone width.

**Acceptance Scenarios**:

1. **Given** the expanded player at any width from 320 px up, **When** it is shown, **Then** the
   actions sit in one row of equal-sized items, none wraps, and each shows an icon above its state.
2. **Given** the dock, **When** the listener activates Speed, **Then** a sheet titled «Швидкість»
   opens with seven choices (0,5× … 2×), the current one is selected and has focus; choosing one
   applies it, closes the sheet, returns focus to Speed, and Speed now shows the new rate.
3. **Given** a rate of 2,5× remembered on the device from before, **When** the player starts,
   **Then** it plays at 2× and shows «2×».
4. **Given** no timer, **When** the listener opens Sleep timer, **Then** the sheet offers 15 хв,
   30 хв, 45 хв, 1 год and «До кінця розділу»; choosing one starts it, closes the sheet, and the
   dock shows the remaining time.
5. **Given** a running timer, **When** the listener opens its sheet, **Then** it shows «Зупиниться
   через» with the remaining time and a «Вимкнути» action; «Вимкнути» stops the timer and the dock
   shows «Таймер» again.
6. **Given** the dock, **When** the listener opens Skip step, **Then** the sheet offers «Назад» and
   «Вперед» groups of 5, 10, 15 and 30 с, both changeable before closing, and the skip buttons'
   drawings and names follow at once.
7. **Given** any open sheet, **When** Escape, the close button or a press outside it is used,
   **Then** it closes and focus returns to the dock item that opened it.
8. **Given** the bottom bar on a wide screen, **When** the listener activates its speed control,
   **Then** the same speed sheet opens above it.

---

### User Story 2 - Notes while listening (Priority: P2)

A signed-in listener hears something worth keeping and presses «Нотатка» in the dock. Playback
pauses, a sheet opens showing the moment («33:12, Частина 1, розділ 1») and a text field. They
write and save; playback resumes. Later, in the player's «Нотатки» tab or on the book page under
«Мої нотатки», they see their notes in book order, each with its moment; pressing the moment plays
the book from there. They can change a note's text or delete it.

**Why this priority**: The one new capability. It turns listening into something a person can
come back to, and is a reason to sign in.

**Independent Test**: Sign in, play a book, add two notes at different moments, reload, open the
book page and the player tab, play from a note, edit one, delete the other.

**Acceptance Scenarios**:

1. **Given** a signed-in listener with a book playing, **When** they activate «Нотатка», **Then**
   playback pauses, a sheet titled «Нотатка» opens showing the current moment and chapter, and the
   text field has focus.
2. **Given** the note sheet with text, **When** they save, **Then** the note is kept against the
   chapter and moment shown, the sheet closes, playback resumes if it was playing, focus returns to
   «Нотатка», and «Нотатку збережено» is announced politely.
3. **Given** the note sheet, **When** they cancel or close it, **Then** nothing is kept and
   playback resumes if it was playing before.
4. **Given** an empty or whitespace-only text, **When** they try to save, **Then** nothing is
   kept and the field says, in words, that the note is empty.
5. **Given** notes on a book, **When** the listener opens the player's «Нотатки» tab, **Then** the
   notes are listed in book order, each with its moment, its chapter and its text, and the tab
   shows the count.
6. **Given** a note in any list, **When** its moment is activated, **Then** the book plays from
   that chapter and moment.
7. **Given** a note, **When** «Змінити» is used, **Then** its text becomes editable in place with
   «Зберегти» and «Скасувати»; the moment does not change.
8. **Given** a note, **When** «Видалити» is used and confirmed, **Then** the note is removed from
   every list and «Нотатку видалено» is announced politely.
9. **Given** a signed-in person with notes on a book, **When** they open its page, **Then** «Мої
   нотатки» lists them beside the book body; with no notes, the section is absent.
10. **Given** a person who is not signed in, **When** they view a book page, **Then** no notes and
    no notes controls appear anywhere.
11. **Given** two accounts, **When** each writes notes on the same book, **Then** neither ever
    sees the other's.

---

### User Story 3 - Navigation on phones and the library link (Priority: P3)

On a phone the header holds the site name, a search button and a menu button. The menu opens a
drawer from the side with the site's sections, the secondary links and, at the bottom, the
account. On a wide screen a signed-in person finds «Моя бібліотека» in the main navigation.

**Why this priority**: The owner rejected the current phone header (three links on a line of their
own, the account on a third line). Navigation is used on every visit.

**Independent Test**: At 390 px, open the menu with a pointer and with the keyboard, move through
it, follow a link, close it by each means; check signed in and signed out. At 1280 px, sign in and
find «Моя бібліотека» marked as current on the library page.

**Acceptance Scenarios**:

1. **Given** a page narrower than the phone breakpoint, **When** it loads, **Then** the header is
   one line: the site name, then «Пошук» and «Меню» buttons, and no navigation links are shown in
   it.
2. **Given** that header, **When** «Меню» is activated, **Then** a drawer opens over the page with
   «Каталог», «Автори», «Моя бібліотека» (signed in only) and «Про проєкт», then «Написати нам» and
   «Повідомити про помилку», then the account block; the page behind cannot be reached; focus moves
   into the drawer.
3. **Given** the open drawer, **When** Escape, the close button or a press on the dimmed page is
   used, **Then** it closes and focus returns to «Меню».
4. **Given** the open drawer, **When** a link is followed, **Then** the drawer closes and the new
   page receives focus as any navigation does.
5. **Given** the drawer and a signed-in person, **Then** the account block shows the address and
   «Вийти»; signed out, it shows «Увійти» and «Створити обліковий запис».
6. **Given** the current page is one of the sections, **Then** its link in the drawer is marked
   current visually and to assistive technology.
7. **Given** a wide screen and a signed-in person, **Then** the main navigation ends with «Моя
   бібліотека», marked current on the library page; signed out it is absent, and its appearance
   moves no other link.
8. **Given** the phone search button, **When** activated, **Then** the search field opens as it
   does today (006 FR-041), now on its own line below the header.

---

### User Story 4 - A calmer catalogue and a ground with character (Priority: P4)

Every book card shows its availability as a small label in the top-left corner of the cover;
under the title only the author and the running time remain. Behind the pages, the gutters look
like a scratched iron plate with the site name stamped into it. Scrollbars are thin and match the
site. The book hero loses its «Аудіокнига» label.

**Why this priority**: Visual polish the owner asked for; no flow changes.

**Independent Test**: Open the catalogue at 1440 px and 390 px and compare label positions across
cards; look at the gutters; scroll a long chapter list; open a book page.

**Acceptance Scenarios**:

1. **Given** the catalogue, search results, an author page or the library, **When** cards are
   shown, **Then** every card has exactly one label, «Можна слухати» or «Аудіо незабаром», at the
   same place on its cover, and no availability text under the title.
2. **Given** any page at desktop width, **When** the gutters are looked at, **Then** fine
   scratches, pits and the stamped site name are visible there and nowhere under text.
3. **Given** increased contrast or forced colours, **Then** the decoration is gone and the plain
   ground remains, as today.
4. **Given** a page or panel that scrolls, **Then** its scrollbar is thin, its thumb visible
   against the ground, lighter on hover.
5. **Given** a book page, **Then** the hero shows no «Аудіокнига» label and its facts read as one
   sentence joined by commas.

### Edge Cases

- A remembered speed that is no longer offered (2,25× to 3×) plays at 2×; any other unknown value
  plays at 1× as today.
- The note sheet is opened while the recording is still loading or after it has failed: the moment
  shown is the last known position; saving still works.
- A note's moment lies beyond a chapter's end after the recording was replaced: playing from it
  starts at the chapter's end as any out-of-range position does today.
- The session expires while the note sheet is open: saving fails with the existing "sign in again"
  message and the text stays in the field.
- Saving a note fails for any other reason: the sheet stays open with the text and says, in words,
  that the note was not saved; nothing is announced as saved.
- A note text at the length limit is accepted; one over it cannot be typed or saved.
- The sleep timer stops playback while the note sheet is open: the sheet stays, and closing it
  does not resume playback.
- The drawer is open when the window widens past the phone breakpoint: it closes and focus goes
  to the first navigation link.
- With scripts unavailable, the phone menu button links to a page that lists the same
  destinations (the site map role the footer plays today), so nothing becomes unreachable.
- A very long account address in the drawer wraps rather than clipping.
- A book with no cover still shows its label in the same corner of the placeholder.

## Requirements *(mandatory)*

### Functional Requirements

**Player actions (US1)**

- **FR-001**: The expanded player MUST present its secondary actions as one row («dock») of
  equal-width items under the transport controls, in this order: Speed, Sleep timer, Note (US2),
  Save, Skip step. Each item MUST show an icon above a visible state word and MUST NOT wrap at any
  width from 320 px.
- **FR-002**: Each dock item's accessible name MUST state the control and its current state
  («Швидкість: 1,25×», «Таймер сну: вимкнено» or the remaining time in words, «Зберегти в мою
  бібліотеку» / «Збережено в моїй бібліотеці», «Крок перемотки: назад 10 секунд, вперед 30
  секунд»), and MUST stay in step with what it shows.
- **FR-003**: An item in a non-default state (speed other than 1×, a running timer, a saved book)
  MUST look distinct from one in the default state by more than colour alone (its icon or word
  changes as well).
- **FR-004**: Speed, Sleep timer and Skip step MUST each open a sheet with a visible title, a
  close control and its choices as single-select options operable with arrow keys, Enter and
  Space. On wide screens the sheet MUST appear anchored above the control that opened it; below the
  phone breakpoint it MUST rise from the bottom of the screen. While open, the rest of the player
  MUST NOT be reachable, and the sheet MUST close on Escape, its close control or a press outside.
  On close, focus MUST return to the control that opened it.
- **FR-005**: The speed choices MUST be 0,5×, 0,75×, 1×, 1,25×, 1,5×, 1,75× and 2×. A remembered
  rate above 2× MUST be treated as 2×. Choosing a rate MUST apply it, remember it on the device as
  today, and close the sheet.
- **FR-006**: The timer sheet MUST offer the five durations 009 offers; with a timer running it
  MUST show the remaining time and a «Вимкнути» action. Choosing a duration MUST start it and
  close the sheet. Every other 009 behaviour (counting only while playing, the fade, the
  announcement) MUST be unchanged.
- **FR-007**: The skip-step sheet MUST hold the two groups 006 put in the player settings, with the
  same choices, defaults and memory; it replaces that settings dialog and its gear button.
- **FR-008**: The bottom bar's speed control MUST open the same speed sheet instead of a native
  list.
- **FR-009**: The chapter panel of the expanded player MUST carry a tab bar «Розділи» / «Нотатки»
  for a signed-in listener (US2), with «Розділи» selected on opening.

**Notes (US2)**

- **FR-010**: A signed-in listener MUST be able to create a note on the book that is playing. A
  note holds its text, the chapter and the moment within it where it was started, and when it was
  written and last changed.
- **FR-011**: Opening the note sheet MUST capture the current chapter and moment and pause
  playback if it was playing; closing it MUST resume playback only if it was playing when the
  sheet opened and nothing else stopped it meanwhile.
- **FR-012**: A note's text MUST be 1 to 2000 characters after surrounding whitespace is removed.
  The field MUST show how many characters remain once fewer than 200 remain.
- **FR-013**: Notes MUST be private to the account that wrote them: never shown to, counted for or
  reachable by anyone else, and never stored in any shared cache.
- **FR-014**: The player's «Нотатки» tab and the book page's «Мої нотатки» MUST list the
  listener's notes on that book in book order, each showing its moment, its chapter title and its
  text, with «Змінити» and «Видалити» controls whose names identify the note by its moment.
- **FR-015**: Activating a note's moment MUST start playback of that book at that chapter and
  moment, through the same path as any other start (position sync, media session, announcements).
- **FR-016**: Editing MUST change only the text, with the same limits as creating. Deleting MUST
  ask once in place and remove the note on confirmation.
- **FR-017**: Saving, editing and deleting MUST be announced politely («Нотатку збережено»,
  «Нотатку змінено», «Нотатку видалено»); a failure MUST be said in words next to the note or
  field and MUST NOT be announced as success.
- **FR-018**: The notes tab MUST show the number of notes, and when there are none an empty state
  that explains what a note is and offers to write one at the current moment.
- **FR-019**: An account MAY hold at most 500 notes per book; at the limit, saving MUST be refused
  with a message saying so.
- **FR-020**: Removing an account MUST remove its notes.
- **FR-021**: Notes MUST NOT appear, nor any control for them, for a person who is not signed in.

**Navigation (US3)**

- **FR-022**: Below the phone breakpoint the header MUST hold the site name, a «Пошук» button and
  a «Меню» button on one line, and MUST NOT show the navigation links or the account control. This
  replaces 004's and 006 FR-041's "navigation visible on phones", by the owner's decision.
- **FR-023**: «Меню» MUST open a modal drawer holding, in this order: the section links («Каталог»,
  «Автори», «Моя бібліотека» when signed in, «Про проєкт»), the secondary links («Написати нам»,
  «Повідомити про помилку»), and the account block. Focus MUST move into it on opening, stay in it
  while open, and return to «Меню» on close by Escape, the close control or a press outside.
- **FR-024**: The drawer's account block MUST show the address and «Вийти» for a signed-in
  person, behaving as signing out does today, and «Увійти» and «Створити обліковий запис» for
  anyone else.
- **FR-025**: «Меню» MUST say whether the drawer is open. Without scripts, «Меню» MUST still lead
  to every destination the drawer holds.
- **FR-026**: On wide screens, the main navigation MUST end with «Моя бібліотека» for a signed-in
  person, marked current on the library page like the other links; its appearing MUST NOT move any
  other link.

**Catalogue, ground, scrollbar, hero (US4)**

- **FR-027**: Every book card, wherever cards are listed, MUST show its availability as one
  opaque label at the top-left corner of its cover, reading «Можна слухати» or «Аудіо незабаром»,
  and MUST NOT repeat it under the title. The label MUST meet the text contrast floor against its
  own fill and MUST be part of the card's accessible content exactly once.
- **FR-028**: The ground's decoration MUST be a scratched metal texture (fine scratches with a
  dominant diagonal, pits and dust, a few faint horizontal lines) with the site name repeated on
  the existing diagonal as if stamped into it. It MUST stay inside the existing ground luminance
  band, stay hidden from assistive technology and from selection, show only outside the opaque
  regions, and disappear under increased contrast and forced colours.
  _Amended 2026-12-08 (constitution 1.2.0, Decoration):_ the band binds the ground only where text
  or a control sits on it. Outside the opaque regions the decoration may leave it.
- **FR-029**: The decoration's texture MUST add no more than 120 KB to a first page load and MUST
  NOT repaint on scroll.
- **FR-030**: Page and panel scrollbars MUST be thin and themed, with a thumb that stands out from
  its track by at least 3:1 and lightens on hover; where a browser cannot style scrollbars, its own
  remains.
- **FR-031**: The book hero MUST NOT show the «Аудіокнига» label, and its facts MUST read as one
  line joined by commas («12 год 18 хв, 8 розділів, українська»).

**Throughout**

- **FR-032**: Every new control MUST meet the constitution: a native control, an accessible name
  that matches its visible text, a 44 px target, a visible focus ring, operation by keyboard and
  screen reader, and no information by colour alone.
- **FR-033**: Every existing browser and API test MUST keep passing or be updated to the new
  design where it asserted the old one; nothing is dropped without a replacement.

### Key Entities

- **Note**: one account's written thought on one book. Text (1 to 2000 characters), the chapter
  it belongs to, the moment within that chapter in seconds, when it was created and last changed.
  Belongs to exactly one account and one book; removed with the account.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At 320, 390, 768 and 1440 px the expanded player's actions occupy exactly one row,
  and every action is the same height.
- **SC-002**: Changing speed, starting a timer and changing a skip step each take at most two
  activations from the expanded player (open, choose).
- **SC-003**: A listener can write and save a note in under 20 seconds from pressing «Нотатка»,
  and playback resumes at the moment it paused.
- **SC-004**: Notes survive a reload and a sign-out and sign-in, on the same and on another
  device, and are never visible to a second account (verified with two accounts).
- **SC-005**: On a phone, every destination reachable from the header today stays reachable in at
  most two activations (open the menu, follow the link).
- **SC-006**: The availability label's top-left corner is at the same offset from the cover's
  corner on every card at every width.
- **SC-007**: The automated accessibility checks report zero violations and zero contrast
  incompletes on every page and state they cover, including the open drawer, each open sheet and
  the notes lists.
- **SC-008**: The decoration stays visible: in the desktop gutters the lightest and darkest few
  per cent of pixels differ measurably from the flat ground, while every pixel stays inside the
  ground band. _Amended 2026-12-08:_ the band part holds under text and controls only (FR-028).
- **SC-009**: The decoration adds at most 120 KB to the first page load.

## Assumptions

- The canvas's illustrative note texts are examples, not content to ship.
- The phone breakpoint is the one the site already uses for its phone header (40em).
- The player and its notes are reachable only for signed-in people, because listening already
  requires an account (005).
- Note requests sit outside the account rate limit, as the personal library's do (008): they need
  a session, are cheap, and the per-book cap bounds what one account can store.
- Notes are not exported, shared, searched or shown in the personal library page in this
  feature.
- The final brand name is not switched; the stamped watermark reads «AUDIO library».
