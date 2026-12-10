# Feature Specification: Chapters Named by Their Titles

**Feature Branch**: `feature/chapter-titles`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: the owner's report (2026-12-10, in Ukrainian originally). "Chapters in
the data are recordings, numbered by position 1 to N. Some books have titles that carry numbers of
their own: «Стратегія і тактика лідерства» has «Вступ», «Частина 1, розділ 1» to «Частина 1, розділ
3» and «Частина 2, розділ 1» to «Частина 2, розділ 4». Others have one recording titled «Повний
запис», and future books will have titles that are names, not numbers. The site refers to chapters
by position number in many places, so «розділ 3» on screen means «Частина 1, розділ 2». Confusing."
With it, the decisions taken with the owner the same day: name a chapter by its title wherever text
names it; leave the chapter out for a book of one chapter; the counter under the slider becomes «2 з
8»; the number columns go; long titles wrap; and the whole history entry becomes a way to the
chapter it is about on the book's page.

## Why

The site counts chapters by their place in the book, and the books count them their own way. In
«Стратегія і тактика лідерства» the third recording is «Частина 1, розділ 2», so a history entry
«Слухали: розділ 3, 0:32 → 5:54», a way back «Повернутися до 27:10, розділ 4» and a counter «Розділ
2 з 8» all say a number that the book itself uses for something else. The listener has to translate
every time, and gets it wrong. Where the book has one recording, «розділ 1» names nothing a
listener chose; where titles are names («Пролог», «Лист до сина»), the number says nothing at all.

Listeners think in the book's own chapters, so the title is what identifies one. The numbers beside
the titles in the two chapter lists repeat the same clash in a column of their own.

The owner also wants a history entry to lead somewhere: today it can only be played from. Seeing
which chapter an entry was about, in the book's list of chapters, is the natural next step once the
entry names the chapter by its title.

## Clarifications

### Session 2026-12-10

Answered by the planning agent on the owner's behalf (advance consent, 2026-12-10), after the
owner's decisions that are written into the requirements directly.

- Q: An entry with two places (a segment across chapters, a jump, a continuation) is about two
  chapters; which one does following it lead to? → A: The chapter of the place «Слухати звідси»
  plays today (a segment's end, the place a jump left, where a continuation went, a new chapter's
  start, and the one place of the rest).
  Reason: the link and the button on the same card then agree on one place, so the row the
  listener lands on is the one the button would play (FR-016).
- Q: What does an entry say for a chapter the book no longer has, now that it can fall back on no
  number? → A: «розділ, якого вже немає» in place of the title («Пауза: розділ, якого вже немає ·
  5:54»; «Почався: розділ, якого вже немає»), in a book of one chapter as well. Reason: it is true
  without inventing a name, it uses the words the notes already use for the same case («Цього
  розділу вже немає в книжці»), and the old fallback, the position the chapter once had, is exactly
  the number this feature removes (FR-007).
- Q: Does leaving the chapter out of a one-chapter book reach the texts that already name the chapter
  by title with a time (the «Продовжити» buttons, the «Ви зупинилися» line on a «Продовжити
  слухати» card, the closing message)? → A: Yes: «Продовжити: 12 хвилин 34 секунди», no «Ви
  зупинилися» line, «Книжку закрито. Місце збережено: 12:05.» Texts that name a chapter with no
  time (the player's heading, «Розділ: <title>», «Слухати розділ <title>») stay. Reason: the owner's
  rule is that a one-chapter book omits the chapter altogether, and «Продовжити: Повний запис, …»
  names nothing the listener chose; a heading still needs its words, so the rule is about places
  (FR-003, FR-009, FR-010).
- Q: What does a screen reader hear for the counter «3 з 8»? → A: Nothing, as today: the line of
  times under the slider stays hidden from assistive technology, counter included. Reason: «3 з 8»
  heard alone has no noun, and with one it becomes «розділ 3 з 8», the clash the owner removed; a
  screen reader already has the chapter's title in the heading and the count and the current item
  in the «Розділи» list, which says «8 items» and marks the playing one (FR-008).
- Q: On arriving at the chapter, what takes focus: the row, its listen button, or the chapter's
  title? → A: The row itself, made focusable for this. Reason: a screen reader then reads the whole
  row (title, «Зараз грає» or «Ви зупинилися тут», progress, length) and the next Tab reaches its
  listen button; the button alone would not exist for a book without a recording, and focusing it
  would invite starting playback by accident with the Enter that followed the link (FR-018).

The owner's rejected alternatives, recorded: a «№» sign («розділ №3» still clashes with «розділ 2»
inside a title), and renaming positions to «аудіофайл», «етап» or «доріжка» (technical words;
listeners think in the book's own chapters).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Every place names its chapter by title (Priority: P1)

A listener of «Стратегія і тактика лідерства» opens the history and reads «Слухали: Частина 1,
розділ 2 · 0:32 → 5:54». After playing from a note in another chapter the player offers
«Повернутися до 27:10 · Частина 1, розділ 2», and a screen reader says «Можна повернутися до 27:10,
Частина 1, розділ 2.» Nowhere does a chapter appear as «розділ 3» for the book's third recording.
Under the slider of the expanded player the counter reads «3 з 8». In a book of one recording the
chapter is not named at all: «Слухали: 0:32 → 5:54», «Повернутися до 27:10».

**Why this priority**: it is the confusion the owner reported, in every text that names a place in
a book.

**Independent Test**: with the eight-chapter book, produce each kind of history entry, a way back
to another chapter and the announcement after a jump, and confirm each names the chapter by the
title in the book's own list; with a one-chapter book, confirm none names a chapter.

**Acceptance Scenarios**:

1. **Given** the listener played the third recording from 0:32 to 5:54, **When** they read the
   history, **Then** the entry reads «Слухали: Частина 1, розділ 2 · 0:32 → 5:54», and a screen
   reader hears «Слухали: Частина 1, розділ 2, 0:32 до 5:54».
2. **Given** listening ran from the third recording at 40:10 into the fourth at 2:05, **When** they
   read the history, **Then** the entry reads «Слухали: Частина 1, розділ 2 · 40:10 → Частина 1,
   розділ 3 · 2:05».
3. **Given** the fourth recording started by itself after the third ended, **When** they read the
   history, **Then** the entry reads «Почався: Частина 1, розділ 3».
4. **Given** a pause, a jump, a stop by the sleep timer and a continuation from another device,
   **When** they read the history, **Then** each names its places the same way («Пауза: Частина 1,
   розділ 2 · 5:54», «Перехід з нотатки: Вступ · 2:10 → Частина 1, розділ 2 · 0:20»).
5. **Given** a jump from «Частина 1, розділ 2» at 27:10 to another chapter, **When** the way back is
   offered, **Then** it reads «Повернутися до 27:10 · Частина 1, розділ 2», is named «Повернутися до
   27:10, Частина 1, розділ 2», and a screen reader is told once «Можна повернутися до 27:10,
   Частина 1, розділ 2.»
6. **Given** an entry's «Слухати звідси», **When** a screen reader reaches it, **Then** it is named
   «Слухати звідси: Частина 1, розділ 2, 5:54».
7. **Given** the expanded player on the third of eight recordings, **When** the listener looks under
   the slider, **Then** between the two times it says «3 з 8», with no word for chapter.
8. **Given** a book of exactly one recording, **When** the listener reads its history, its way back
   or its announcements, **Then** no chapter is named: «Слухали: 0:32 → 5:54», «Повернутися до
   27:10», «Можна повернутися до 27:10.», and the counter under the slider is not shown.
9. **Given** an entry whose chapter the book no longer has, **When** the listener reads it, **Then**
   it names the chapter «розділ, якого вже немає» («Пауза: розділ, якого вже немає · 5:54»;
   clarification 2), and it offers no «Слухати звідси».

---

### User Story 2 - Chapter lists without a number column (Priority: P2)

On the book page and in the player's «Розділи», each chapter is its title and its length, with no
number in a column before it. The chapter that is playing keeps the highlight it has today. A long
title wraps onto further lines rather than being cut.

**Why this priority**: the same clash as US1, shown as a column; smaller, because the title is
there beside it.

**Independent Test**: open the book page and the player's chapter list at 1440, 1024 and 390 pixels
wide; confirm no row shows its number, the playing row is highlighted as before, and a long title is
whole.

**Acceptance Scenarios**:

1. **Given** the book page of the eight-chapter book, **When** the listener looks at «Розділи»,
   **Then** every row shows the title and the length, and none shows a number of its own.
2. **Given** the expanded player, **When** they open «Розділи», **Then** every chapter button shows
   the title and the length and nothing before the title, and the playing chapter is marked as
   today.
3. **Given** a chapter title longer than its row, **When** the list is drawn at any width, **Then**
   the title wraps and every word of it is visible.
4. **Given** a screen reader in either list, **When** it moves through the chapters, **Then** it
   hears what it hears today, the list still saying how many items it has.

---

### User Story 3 - A history entry leads to its chapter (Priority: P2)

A listener reading the history in the player presses an entry (anywhere on it but «Слухати
звідси»). The full player folds down to its bar, the book's page opens at its list of chapters, and
the chapter the entry is about is highlighted and is where the keyboard and the screen reader are.
On the book page's own «Історія прослуховування» the same press moves up the page to the chapter.
«Слухати звідси» still plays from the entry's place, and does not leave the page.

**Why this priority**: it makes the history something to find one's way with; it depends on US1,
because the entry and the destination must name the same chapter.

**Independent Test**: from the player's «Історія» on another page, from the same tab on the book
page, and from the book page's own section, press an entry by pointer and by keyboard; confirm the
player is folded, the page shows the chapter list with the right chapter highlighted and focused,
and «Слухати звідси» still plays without navigating.

**Acceptance Scenarios**:

1. **Given** the full player open on the home page with «Історія» selected, **When** the listener
   presses an entry about «Частина 1, розділ 2», **Then** the player folds to its bar, the book's
   page opens scrolled to that chapter's row, the row is highlighted, and focus is on the row.
2. **Given** the book page with its history section, **When** the listener presses an entry,
   **Then** the page moves to the chapter's row without reloading, and the row is highlighted and
   focused.
3. **Given** an entry focused by keyboard, **When** the listener presses Enter, **Then** the same
   happens as for a pointer press.
4. **Given** an entry, **When** the listener presses its «Слухати звідси», **Then** playback moves to
   the entry's place as today, and the page and the player's state do not change otherwise.
5. **Given** an entry about a chapter the book no longer has, **When** it is pressed, **Then** the
   page shows the book's list of chapters with no chapter highlighted, and focus is on the list's
   heading.
6. **Given** the address the entry led to, **When** it is opened again later, or opened without
   scripts, **Then** the page opens at the same chapter.
7. **Given** a listener who prefers reduced motion, **When** an entry is pressed, **Then** the
   highlight appears with no animation and the page does not glide.
8. **Given** forced colours, **When** the chapter is highlighted, **Then** the highlight is still
   visible and still distinct from the playing chapter's.

---

### Edge Cases

- **The entry's chapter is the one playing.** The row carries both marks: highlighted as the
  destination and marked as playing; neither hides the other.
- **Another entry pressed after the first.** Only the newest destination is highlighted; the
  earlier row is plain again.
- **The listener moves on.** The highlight stays while the page stays at that address, and goes with
  any other navigation; it never blinks or repeats.
- **The same title twice in one book.** Each place still names the title as the book gives it; the
  list's order and the highlight tell the two apart.
- **A title that is a number** («1», «2»). It is shown as the book gives it; the site adds no number
  of its own.
- **A book whose chapters change after an entry was made.** An entry names its chapter by the title
  the book has now; a chapter that is gone is named as gone.
- **A book that grows from one recording to several.** Its entries and its way back start naming
  chapters from then on, including the earlier entries.
- **The session ended while the history is shown.** The entries already drawn still lead to the book
  page, which anyone may open.
- **A very short window** where the full player does not cover the page. The player still folds
  when an entry is pressed, so the destination is not under it.
- **A long title in the bar.** The bar is one row high on every page, so its chapter line stays one
  line and ends in an ellipsis, as today; the whole title is still heard there, and shown whole in
  the expanded player and in both lists.
- **Opening an entry in a new tab or window** (a middle click, a modifier key). The destination
  opens there at the chapter, and the player in the original page is left as it was.

## Requirements *(mandatory)*

### Functional Requirements

**Naming places (US1)**

- **FR-001**: Wherever text names a chapter, it MUST name it by its title as the book gives it, and
  MUST NOT name it by a word and its position in the book («розділ 3»). This covers the history's
  entries, the name of «Слухати звідси», the way back, and the announcement after a jump and after
  continuing from another device. The counter under the slider is the one place a position is
  shown, as a bare count (FR-008).
- **FR-002**: A place (a chapter and a time in it) MUST be shown as the title, a centred dot, and the
  time («Частина 1, розділ 2 · 5:54»), and MUST be heard as the title, a comma and the time
  («Частина 1, розділ 2, 5:54»), because titles hold commas of their own.
- **FR-003**: In a book of exactly one chapter, a place MUST be its time alone, wherever it is shown
  or heard (clarification 3).
- **FR-004**: The history's sentences MUST be, with `<place>` as FR-002 and FR-003 give it and
  `<time>` a clock time:
  - a listening segment within one chapter: «Слухали: <place> → <time>»;
  - a listening segment across chapters: «Слухали: <place> → <place>»;
  - a pause: «Пауза: <place>»;
  - a jump: «<cause>: <place> → <place>», the causes as today («Перехід з нотатки», «Вибір
    розділу», «Перехід повзунком», «Перехід з історії», «Повернення назад», «Повернення вперед»);
  - the next chapter starting by itself: «Почався: <title>»;
  - a stop by the sleep timer: «Таймер сну зупинив: <place>»;
  - a continuation from another device: «Продовжили з іншого пристрою: <place>», or «… <place> →
    <place>» when it has a place it came from.
  The arrow MUST be heard as « до ».
- **FR-005**: The way back MUST read «Повернутися до <time> · <title>» when its place is in another
  chapter, «Повернутися до <time>» when it is in the chapter playing or the book has one chapter,
  and MUST be named as it reads with the comma of FR-002. Its announcement MUST be «Можна
  повернутися до <time>, <title>.» or «Можна повернутися до <time>.», and after continuing from
  another device «Продовжено з іншого пристрою. » before it, as today.
- **FR-006**: «Слухати звідси» MUST keep its visible text and MUST be named «Слухати звідси: <place>»
  with the place heard as FR-002 and FR-003 give it.
- **FR-007**: A place in an entry whose chapter the book no longer has MUST name the chapter
  «розділ, якого вже немає» in place of a title, in a book of one chapter too (clarification 2),
  and the entry MUST offer no «Слухати звідси» when the place it plays is in that chapter, as
  today.
- **FR-008**: The counter under the slider of the expanded player MUST read «<n> з <count>», where
  `<n>` is the chapter's place in the book's list and `<count>` the number of chapters, with no word
  for chapter; it MUST NOT be shown for a book of one chapter; and it MUST say nothing to a screen
  reader (clarification 4).
- **FR-009**: The texts that already name the chapter of a place by title («Продовжити: <title>,
  <time in words>» on the book page, the same on a «Продовжити слухати» card, «Ви зупинилися:
  <title>» on that card, and «Книжку закрито. Місце збережено: <title>, <time>.») MUST follow FR-003
  for a book of one chapter: «Продовжити: <time in words>», no «Ви зупинилися» line, and «Книжку
  закрито. Місце збережено: <time>.» (clarification 3). Otherwise they stay as they are.
- **FR-010**: Texts that name a chapter alone, with no time (the expanded player's heading, the bar's
  chapter line, «Розділ: <title>» when a chapter starts, «Слухати розділ <title>», the previous and
  next chapter buttons), MUST stay as they are.

**Chapter lists (US2)**

- **FR-011**: The book page's chapter list and the player's chapter list MUST NOT show a number for
  each chapter. Each row MUST keep its title, its length, its listen control where it has one, its
  progress, and its marks («Зараз грає», «Ви зупинилися тут»), and the playing chapter MUST keep
  today's highlight.
- **FR-012**: A chapter title MUST wrap onto as many lines as it needs in both lists and in the
  expanded player's heading, and MUST NOT be truncated there. The bar's one line under the book's
  title stays one line, as today (see Edge Cases).
- **FR-013**: Both lists MUST remain lists to assistive technology, with the number of items said
  on entry, and MUST say nothing more or less for each chapter than they do today.

**From an entry to its chapter (US3)**

- **FR-014**: Every history entry, in the player's «Історія» and in the book page's «Історія
  прослуховування», MUST be a link whose name is the entry's sentence as heard (FR-004), and whose
  whole area (the sentence and the line of details) MUST follow it when pressed, except
  «Слухати звідси».
- **FR-015**: «Слухати звідси» MUST stay a separate button in the entry, MUST keep its behaviour,
  and pressing it MUST NOT follow the link.
- **FR-016**: The link MUST lead to the book's page at the chapter of the place «Слухати звідси»
  plays (clarification 1), and the page's address MUST name that chapter, so that the same address
  opened later, in another tab, or without scripts, opens the page at that chapter.
- **FR-017**: Following an entry from the full player MUST fold the player to its bar first, so the
  destination is not covered and the page is reachable; following it from a page where the player
  is folded MUST leave the player as it is.
- **FR-018**: On arrival the chapter's row MUST be scrolled into view, clear of the player's bar,
  MUST be highlighted, and MUST receive focus, so that a screen reader says the chapter and the next
  Tab reaches its listen control (clarification 5). Without scripts the page MUST still open at the
  row and start the keyboard there; the highlight is drawn once scripts run.
- **FR-019**: The highlight MUST be visible but calm: no flashing, no repetition, a mark that is not
  colour alone, distinct from the playing chapter's and from «Ви зупинилися тут», and still visible
  under forced colours. With scripts running it MUST stay while the address names the chapter and go
  when the address changes. Only one row MUST be highlighted at a time.
- **FR-020**: With reduced motion asked for, the arrival MUST involve no animation and no gliding
  scroll.
- **FR-021**: An entry whose chapter is gone MUST lead to the book's list of chapters with no row
  highlighted, and focus MUST go to the list's heading.
- **FR-022**: Following a link from the book page's own history MUST NOT reload the page, MUST NOT
  change what is playing, and MUST NOT collapse or reset the history section.

**Throughout**

- **FR-023**: Every changed control and text MUST meet the site's accessibility bar (Constitution I):
  44 by 44 pixel targets for «Слухати звідси» and the entry link, contrast inside the existing colour
  roles in every state (resting, hovered, focused, highlighted), focus visible on the entry and on
  the destination row, and no change in what axe reports on the pages concerned.

### Key Entities

- **Place**: a chapter of a book and a time in it, as the history, the way back and the saved
  position already hold it. Named by the chapter's title and the time, or by the time alone in a
  book of one chapter.
- **Chapter destination**: the book page at one of its chapters, named by the page's address; what an
  entry leads to.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In the eight-chapter book, no text on any page, in the player, or said to a screen
  reader names a chapter as «розділ <n>» for its position: 0 occurrences across every kind of
  history entry, the way back, its announcements and the counter.
- **SC-002**: In a book of one chapter, 0 places name the chapter.
- **SC-003**: Neither chapter list shows a number of its own at 1440, 1024 and 390 pixels wide, and
  every word of every title is visible at those widths.
- **SC-004**: From any history entry, the chapter it is about is reached in one press (pointer or
  Enter), and in 100 percent of attempts it is in view, highlighted and focused, with the full
  player folded.
- **SC-005**: «Слухати звідси» behaves exactly as before in 100 percent of attempts, and never
  navigates.
- **SC-006**: No accessibility check (names, focus, target size, contrast, forced colours, reduced
  motion) changes result for the worse on the book page, the player and the history, at 1440, 1024
  and 390 pixels wide.

## Assumptions

- The chapter titles a book has are already part of what the site knows about the book wherever a
  place is named; no new information about books is needed.
- A history entry's chapter is identified by the chapter's position in the book, as the history
  already stores it; only the words change.
- «Почався» agrees with the implied word «розділ», whatever the title's own gender; the colon keeps
  the title apart from it.
- The counter «3 з 8» counts recordings in the book's list order, which is the order the listener
  sees in both lists.
- The highlight belongs to the address, so it is part of a shared or bookmarked address as well as
  of an entry followed in the site.

## Out of Scope

- The book page's «Зберегти» placement, the language line and the hero backdrop (feature 017).
- Any change to what is stored about books, chapters, history or positions.
- Renaming positions to «аудіофайл», «етап» or «доріжка», or writing them with «№» (both rejected
  by the owner; research records why).
- Chapter references inside notes, which already name chapters by title.
- Linking other things (notes, «Продовжити слухати») to a chapter on the book page.
