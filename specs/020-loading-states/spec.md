# Feature Specification: Loading Without Jumps

**Feature Branch**: `feature/loading-states`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: the owner's request (2026-12-11, in Ukrainian originally). "Why is the
styling still poor while something is loading? Some elements do not load at once and appear only
after a while. Make it perfect." Agreed scope, "loading without jumps": shapes that look like the
content where a page or a part of it waits for data, instead of a bare line of text; a cover that
waits on a plate and then fades in; every control that depends on who is signed in holding its
place from the first paint; a thin bar at the top while a page inside the site is on its way; a
pending state inside a form's button; nothing shown at all for a wait that is over quickly, and
nothing that flashes; no movement for people who ask for less of it; an audit of everything that
arrives late or moves, each item either fixed here or named as out of scope; success measured.

## Why

The pages are drawn in two steps. The first paint is the same for everyone: the prerendered page,
or the frame of a page that has to be read in the browser. Then, a moment later, the site learns
who is looking and what they have done, and adds it: the account control, «Моя бібліотека» in the
navigation, «Продовжити: …» instead of «Слухати», «Слухати з початку», the play buttons in front of
every chapter, «Ви зупинилися тут», the books in progress on the home page, the notes and the
history beside a book. Some of these push what is already on screen aside or down, so the button a
person was reaching for moves under their finger, and the line they were reading jumps. Others
appear with no warning in a place that was empty. Where the site waits for a list (the library,
the player's history and notes) it shows one grey sentence and then replaces it with something of a
completely different size. A cover is an empty box and then, suddenly, a picture. A form button
does nothing visible when pressed, and a line of text appears and disappears under the form.

The owner reads all of this as unfinished. For the people this library is for it is worse than
untidy: a screen magnifier user, or someone with a tremor, aims at a control and the page moves it;
a person who reads slowly loses their line. A screen reader user hears «Завантажуємо…» for a list
that arrived in a tenth of a second.

A page that knows the shape of what is coming can draw that shape first. Nothing then has to move
when the content lands: it takes the place that was kept for it. Where the site truly does not know
the shape yet, it waits quietly, and shows that it is waiting only if the wait is long enough to be
noticed.

## Clarifications

### Session 2026-12-11

Answered by the specification agent on the owner's behalf (the owner was not available), from the
agreed scope and the code as it stands after 018 and 019.

- Q: Moving between pages inside the site, does the next page appear at once as a skeleton, or does
  the current page stay until the next one is ready, with the bar at the top? → A: The current page
  stays, still and usable, and the bar at the top shows that the next one is coming; the next page
  appears whole. Skeletons are for a page opened directly whose data is read in the browser, and
  for a part of a page that waits for its own data. Reason: every catalogue, book and author page
  arrives already prepared, usually in a few tens of milliseconds, so a skeleton there would flash
  more often than it helped, and a page that stays still keeps its focus and scroll until the next
  one replaces it (FR-022, FR-023).
- Q: A visitor who is not signed in has no play buttons in front of the chapters; does the column
  stay empty for them so that it does not appear for a listener? → A: The column is there for
  everyone on a book that can be heard, and for anyone who cannot play from it, a visitor included,
  it holds the chapter's number. Reason: an empty column looks like a mistake, a number is what the
  earlier book page design put there, and it is the same width for everyone, so the list never
  reflows when the session answer lands (FR-008).
- Q: The «Продовжити слухати» section at the end of the home page cannot be reserved for every
  visitor (most have nothing in progress). Does it reserve its place, show a skeleton, or simply
  appear? → A: It appears, fading in, at the end of the page, and moves nothing that is on screen,
  because the first screen of every page now ends before the footer (FR-005, FR-011). No skeleton:
  a skeleton that then vanishes for a listener with nothing in progress would announce something
  that never comes. Reason: the owner's goal is that nothing moves; a reserved empty band would be
  a visible hole for everyone else.
- Q: How long does a wait last before its waiting state is shown, and how long does that state stay once shown? → A: Nothing is
  shown for the first 300 milliseconds of a wait; once shown, a waiting state stays for at least
  500 milliseconds, and the content that arrives during that time waits for the rest of it. A wait
  that ends within 300 milliseconds shows nothing and announces nothing (FR-015 to FR-017).
- Q: Pressing a form's button: what does it show, and does the button stay focusable? → A: The
  button keeps its size and its place; after the same 300 milliseconds a small turning mark and the
  words of the action in progress («Входимо…») take the place of its label inside it; it stays
  focused and in the tab order, refuses a second press, and the words are announced politely once.
  The separate line of text under the form is no longer drawn; its announcement stays (FR-026 to
  FR-029).
- Q: When a waiting state is held for its minimum, are the content's announcement and any focus its
  arrival moves held with it? → A: Yes: the content, its announcement and any focus its arrival
  moves are released together at the end of the minimum, so what is heard always matches what is
  seen. A press is never held back, and the top bar never holds a page (019 FR-002 governs motion;
  this is a wait for data, not motion) (FR-016).
- Q: To keep the book page's buttons in place, may their arrangement and order change from today's
  one wrapping row («Слухати», «Слухати з початку», «Зберегти»)? → A: Yes. The first listening
  button has the first line to itself, at every width; the second line starts with «Зберегти», and
  «Слухати з початку» appears after it when offered. The first button can then grow and the second
  choice can appear without moving anything, whichever offer the answer brings; in today's row every
  longer offer pushed «Зберегти» along or onto a new line. The tab order follows what is seen: the
  first button, «Зберегти», «Слухати з початку». This replaces 005 FR-025's "right after the offer"
  and 017's «Зберегти» beside «Слухати» for the book page's hero only. On a phone the first button
  spans the line and keeps room for two lines of words (FR-007).
- Q: 019 allows only one motion that repeats by itself (the catalogue's playing indicator); is the
  skeleton's shimmer a second one? → A: Yes. The shimmer, the bar's movement and the pending
  button's turning mark are three further exceptions, all decoration, all still where 019 turns
  motion off, and none faster than one pass a second, so none can flash (FR-017, FR-025, FR-029).

Decided from the agreed scope without a question, recorded so the plan does not reopen them: the
shimmer of a skeleton is decoration and stands still under reduced motion, more contrast and forced
colours, as all of 019's motion does; a skeleton never appears in a page prepared ahead (only in
the browser, and only for data the browser is reading); the book's own colour is not known to the
site, so a cover waits on a neutral plate, and on its own blurred copy once that small image has
arrived; nothing in this feature changes what a page says once it has loaded.

### Session 2026-12-11, alignment with 018 and 019 round 2

The specification was written against `feature/motion` before the owner's round 2 of 018 and 019
went under it (`76a3ddd`). Checked against that code; no requirement changes, and three premises
are recorded so the plan does not reopen them:

- What a press of «Зберегти» says and what closing a book says are toasts now (Sonner, in
  `<Notifications />` outside everything the expanded player makes inert), not lines on the page.
  «Зберегти» therefore has no status line under it, and the hero's listening area keeps a place for
  the explanations only (FR-007 unchanged). A toast is an overlay and moves nothing (FR-001). A
  waiting state is not a toast: it keeps its one announcement from the waiting announcer (FR-018).
- The banner's navigation links are pills (44 pixels tall, a fill on hover and on the current one).
  The kept place for «Моя бібліотека» takes the pill's measurements (FR-006 unchanged).
- The expanded player is one centred cluster from 60em; its «Історія» and «Нотатки» tabs and their
  panel are unchanged, so their skeletons are as planned (FR-013 unchanged).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Nothing moves when the site learns who is looking (Priority: P1)

A listener opens a book they have started. The page appears with the title, the credits, the
listening button and «Зберегти» in their places, and the chapter list with a column in front of the
titles. A moment later «Слухати» becomes «Продовжити: Частина 1, розділ 2, 27 хвилин», «Слухати з
початку» appears beside «Зберегти», «Прослухано 18%» fills its line, the chapter where they stopped
is tinted and says «Ви зупинилися тут», and play buttons fill the column. Nothing that was already
on the screen has moved by a single pixel. The same holds for the banner (the account control and
«Моя бібліотека»), the home page, the catalogue's cards, and a visitor who turns out not to be
signed in.

**Why this priority**: it is the owner's complaint in its sharpest form, and the one that costs
people with low vision or a tremor a mis-aimed press.

**Independent Test**: with the account and position answers held back for two seconds, open the
book page, the home page, the catalogue and an author's page as a listener and as a visitor, at
1440, 1024 and 390 pixels wide; record every layout shift while the answers land; there are none.

**Acceptance Scenarios**:

1. **Given** a listener with a saved position in a book, **When** the book page is opened and the
   position arrives two seconds later, **Then** the title, the credits, the facts, the first
   listening button's start edge, «Зберегти», the progress line and every chapter row keep their
   position and size, and the new words appear in place.
2. **Given** any page, **When** the account answer arrives, **Then** the banner's height, the
   navigation's links, the search field and the account control keep their positions, at every
   width; «Моя бібліотека» appears in a place that was already kept for it.
3. **Given** a book that can be heard, **When** its page is opened by a visitor or before the
   account answer, **Then** the chapter list already has its first column, holding each chapter's
   number; **When** a listener's answer arrives, **Then** play buttons take the numbers' place and
   no title moves or rewraps.
4. **Given** the chapter where a listener stopped, **When** the position arrives, **Then** «Ви
   зупинилися тут» and the progress bar appear inside the row without making it taller.
5. **Given** a listener with books in progress, **When** the home page's «Продовжити слухати»
   section arrives, **Then** it fades in at the end of the page and nothing on the first screen
   moves.
6. **Given** a book page, **When** the listener's notes and history beside the details arrive,
   **Then** they fade in below the details and nothing above or beside them moves.
7. **Given** reduced motion, more contrast or forced colours asked for, **When** any of this
   arrives, **Then** it appears at once, in the same place.

---

### User Story 2 - A part that waits shows the shape of what is coming (Priority: P1)

A listener opens «Моя бібліотека» on a slow connection. Under the heading, after a moment, the page
shows two sections drawn as soft blocks: a heading's bar, then cards with a cover-shaped block and
two lines each, laid out exactly as the real cards will be. A screen reader says «Завантажуємо вашу
бібліотеку…» once. When the books arrive they take the blocks' places. The same happens in the
player's «Історія» and «Нотатки», on a search results page opened from a link, on a later catalogue
page opened directly, and on a book or author page that was not prepared ahead. On a fast connection
none of this is seen: the content is simply there.

**Why this priority**: it replaces the bare text line the owner named, and it is the visible half of
"loading without jumps".

**Independent Test**: hold each read back for two seconds and open each of those places at 1440
and 390 pixels; the skeleton appears after about 300 milliseconds, has the content's layout, is
announced once, and the content replaces it without moving the heading or anything around it.
Then answer each read within 100 milliseconds: no skeleton is ever drawn and nothing is announced.

**Acceptance Scenarios**:

1. **Given** the library with its lists held back, **When** 300 milliseconds have passed, **Then**
   skeletons for «Продовжити слухати» and «Збережені» are drawn under the heading in the card grid's
   layout, and «Завантажуємо вашу бібліотеку…» is announced politely, once.
2. **Given** a skeleton shown, **When** the lists arrive, **Then** the skeleton gives way to them no
   earlier than 500 milliseconds after it appeared, the heading does not move, and nothing new is
   announced (the arrival is not news, as 008 decided).
3. **Given** the lists arrive within 300 milliseconds, **When** the page is watched, **Then** no
   skeleton is drawn and nothing is announced.
4. **Given** the player's «Історія» or «Нотатки» tab opened for the first time with its read held
   back, **When** 300 milliseconds have passed, **Then** three skeleton rows in the shape of its
   entries are drawn in the tab, with «Завантажуємо історію…» or «Завантажуємо нотатки…» announced
   once.
5. **Given** a search results address opened directly with the search held back, **When** the page
   appears, **Then** the banner, the footer and the heading «Пошук аудіокниг» are drawn at once, the
   results' skeleton (the count line and a grid of cards) after 300 milliseconds, and the results
   replace it.
6. **Given** a read that fails after its skeleton was shown, **When** the failure arrives, **Then**
   the error state with «Спробувати ще раз» replaces the skeleton, as it does today.
7. **Given** reduced motion, more contrast or forced colours, **When** a skeleton is shown, **Then**
   its blocks stand still (no shimmer) and are still visible as shapes.

---

### User Story 3 - Covers wait on a plate and then fade in (Priority: P2)

On the catalogue opened from a link, each cover's frame shows a calm plate in the place of the
cover, then the blurred colour fill of that cover, then the cover itself fading in over a fifth of a
second. No frame is ever an empty box, nothing moves when the picture arrives, and a cover that
cannot be fetched becomes the designed placeholder that a book without a cover has.

**Why this priority**: covers are on almost every page; a box that is blank and then suddenly full
is the most frequent "something appears after a while".

**Independent Test**: slow the cover images down, follow a link to the catalogue, an author's page
and a book page, and in the player; watch each frame go from plate to cover; make one cover fail and
see the placeholder.

**Acceptance Scenarios**:

1. **Given** a page reached inside the site, **When** a cover is still loading, **Then** its frame
   shows the plate, with no broken image mark and no empty box.
2. **Given** the cover arrives, **When** it is shown, **Then** it fades in over about 200
   milliseconds and nothing around the frame moves.
3. **Given** a cover that fails, **When** the failure is known, **Then** the frame shows the
   no-cover placeholder in its place, at once.
4. **Given** a page opened directly or reloaded, **When** covers arrive, **Then** they appear as
   they arrive, without a fade, and the page reads correctly without scripts.
5. **Given** reduced motion, more contrast or forced colours, **When** a cover arrives, **Then** it
   appears at once.

---

### User Story 4 - A thin bar shows that the next page is on its way (Priority: P2)

A listener follows «Сторінка 2» in the catalogue on a slow connection. The catalogue stays exactly
as it is, without the grey line that today pushes the books down, and after a moment a thin bar
runs along the top edge of the window. When the next page is ready, the bar fills to the end and
fades, and the page changes as 019 has it.

**Why this priority**: it removes a jump that exists today (the loading line above the grid) and
tells a person who clicked that the click registered.

**Independent Test**: hold page data back for two seconds and follow links between the catalogue,
its pages, a book, an author, the search; the bar appears after about 300 milliseconds and the
current page does not move; with fast answers the bar never appears.

**Acceptance Scenarios**:

1. **Given** an in-site link whose page takes longer than 300 milliseconds, **When** it is
   followed, **Then** a thin bar appears along the top of the window, above the banner, and grows
   while the page is awaited.
2. **Given** the bar shown, **When** the next page is ready, **Then** the bar completes and fades,
   having been visible for at least 500 milliseconds, and the new page is not held back by it.
3. **Given** the bar shown for more than 300 milliseconds, **When** a screen reader is running,
   **Then** «Завантажуємо сторінку…» is announced politely once; nothing is announced for a faster
   page.
4. **Given** the catalogue, **When** «Сторінка 2» is followed, **Then** the current grid does not
   move and no line of text is added above it.
5. **Given** a second link followed before the first page arrives, **When** the second page is
   ready, **Then** there is one bar throughout, and it completes once.
6. **Given** Back or Forward to a page the browser still holds, **When** it shows at once, **Then**
   no bar appears.
7. **Given** reduced motion, more contrast or forced colours, **When** the bar is shown, **Then** it
   does not move or pulse: it is a still line that is visible in forced colours.

---

### User Story 5 - A form's button shows that it is working (Priority: P2)

A person signs in on a slow connection. They press «Увійти». The button keeps its size and stays
under their finger; after a moment a small turning mark and «Входимо…» take the place of «Увійти»
inside it, and a second press does nothing. The line «Входимо…» under the form is gone; a screen
reader still hears it once. The same holds for registering, the password forms, the feedback form,
the confirmation e-mail's resend, and the player's actions that wait for the site: saving a note,
saving a change to a note, deleting a note, clearing the history.

**Why this priority**: every form today shows its progress in a line that appears and disappears
under it, which is the same jump in a smaller place.

**Independent Test**: hold each submission back for two seconds, press its button by pointer and by
keyboard, at 1440 and 390 pixels; measure the button before and during; confirm focus, the single
announcement, the refused second press, and that with a fast answer nothing changes on the button.

**Acceptance Scenarios**:

1. **Given** a form submitted with its answer held back, **When** 300 milliseconds have passed,
   **Then** the button shows the turning mark and the words of the action in progress inside its
   unchanged box.
2. **Given** the button pending, **When** it is pressed again or Enter is pressed in a field,
   **Then** nothing is sent a second time.
3. **Given** the button had focus when pressed, **When** it is pending, **Then** it still has focus
   and is still in the tab order.
4. **Given** an answer within 300 milliseconds, **When** the result is shown, **Then** the button
   never changed.
5. **Given** a pending button, **When** the answer is a refusal, **Then** the button returns to its
   label (no earlier than 500 milliseconds after it changed) and the refusal is shown and announced
   as today.
6. **Given** reduced motion, more contrast or forced colours, **When** a button is pending, **Then**
   its mark does not turn and the words still say what is happening.

---

### Edge Cases

- **A wait that ends at about 300 milliseconds.** Either nothing is shown, or the waiting state is
  shown for its full minimum; never a flash of a few frames.
- **The session answer never comes** (the account service is unreachable). Everything that depends
  on it stays in its first-paint form, which is the visitor's form, in its kept place; nothing
  waits forever with a skeleton in the banner or on the book page.
- **The session turns out to be different from what the page expected** (signed out in another
  tab). The visitor's form returns in the same place, as it does today, without a shift.
- **A listener signs in or out while a page is open.** The parts that change take their kept place;
  the first paint rules are not replayed.
- **The position read fails.** The listening button stays «Слухати» (005), the kept places stay
  empty, nothing moves.
- **A very long chapter title or a long «Продовжити: …» offer** on a narrow screen. The kept place
  is sized for the offer at that width; an offer longer than two lines on a phone may grow the
  hero, and that is the one accepted exception (Assumptions).
- **Scrolled down when late content arrives above.** Nothing above the reader's place changes size,
  so the reader's place does not move.
- **A skeleton or the bar shown when the tab goes to the background.** Coming back, the page is in
  its final state; nothing is left half shown.
- **A page opened without scripts.** Prepared pages read exactly as today; nothing in them depends
  on this feature; no skeleton or bar is ever in a prepared document.
- **Back and Forward from the browser's memory.** No bar, no skeleton, no fade on covers already
  shown.
- **A second click on the same link while the first is awaited.** One bar, one page.
- **The visually hidden waiting announcement and the decorated ground.** The announcement's text
  sits on an opaque region, so contrast checks of the page are not made incomplete by it.
- **The player's tabs re-read in the background.** A list already shown is kept while a new read
  is made; no skeleton replaces content that is already there.

## Requirements *(mandatory)*

### Functional Requirements

**Throughout**

- **FR-001**: On every page, nothing already drawn MUST move or change size when data that arrives
  after the first paint (who is signed in, their saved positions, their saved books, notes,
  history, lists read in the browser, covers) lands, at any width from 320 to 1920 pixels, except
  as an edge case names.
- **FR-002**: Every element whose content depends on who is signed in or on what they have done
  MUST hold its final size and place from the first paint. Where the final content is not known
  until the answer, the place MUST be sized for every form it can take at that width.
- **FR-003**: Content that arrives late into a kept place, or at the end of a page or of a column
  where it moves nothing, MUST fade in over about 200 milliseconds. The fade is decoration: it
  carries no information, and it MUST be instant under reduced motion, more contrast or forced
  colours, as all of 019's motion is.
- **FR-004**: Nothing in this feature MUST change what a page says, what is announced when content
  arrives (except FR-018), where focus goes, or the order of the tab ring, once a page has loaded.
- **FR-005**: The first screen of every page MUST end before the footer begins, so that content
  arriving at the end of a short page moves nothing that is on the screen.

**Places that depend on who is looking (US1)**

- **FR-006**: The banner MUST keep a place for «Моя бібліотека» at the end of the navigation from
  the first paint, invisible and absent from the accessibility tree and the tab ring until a
  listener is known to be signed in. The account control MUST keep its reserved box (as 004 FR-008
  already requires) at every width.
- **FR-007**: The book page's listening area MUST keep one size from the first paint to the answer:
  the first listening button's start edge, «Зберегти» and the progress line MUST NOT move when
  «Слухати» becomes «Продовжити: …», «Слухати знову з початку» or «Відтворити», or when «Слухати з
  початку» appears. The first listening button MUST have the first line of the area to itself; the
  second line MUST begin with «Зберегти», followed by «Слухати з початку» when offered; the tab order
  MUST follow the same order. On a phone the first button MUST span the line and keep room for two
  lines of words. Where the second line cannot hold both at the hero's width, the area MUST keep a
  third line for «Слухати з початку» on every book that can be heard.
- **FR-008**: On a book that can be heard, the chapter list MUST have its first column from the
  first paint for everyone. It holds the chapter's play button for a listener, and the chapter's
  number, hidden from assistive technology, for anyone else and before the session is known.
- **FR-009**: «Ви зупинилися тут», the chapter progress bars and the tint of the stopped chapter MUST
  appear inside rows whose height does not change when they appear.
- **FR-010**: The progress line in the book's hero keeps its reserved place (006); its fill and
  words MUST fade in when they arrive.
- **FR-011**: The home page's «Продовжити слухати», the book page's «Мої нотатки» and «Історія
  прослуховування», the search page's «Спробуйте пошукати» and the footer's account links MUST
  arrive without moving anything on the first screen (FR-005) and fade in (FR-003).
- **FR-012**: A catalogue card's availability mark MUST keep its place and its box when the page
  becomes interactive, and the mark of the book loaded in the player MUST appear without moving
  anything.

**Waiting states (US2, and the rules for US4 and US5)**

- **FR-013**: Where a page or a part of a page waits for data read in the browser, it MUST show a
  skeleton: blocks in the layout of the content that is coming (a card's cover, title and lines; a
  list entry's lines; a count line), in the same grid, widths and heights as the content at that
  width, with no text in it. The places are: the library's two sections; the search results; a
  catalogue page, a book page and an author page that were not prepared ahead and are opened
  directly; the player's «Історія» and «Нотатки» tabs on their first read for a book.
- **FR-014**: A skeleton MUST sit under the page's real heading, which is drawn at once, and MUST
  NOT replace content that is already shown (a re-read keeps the old list until the new one is
  there).
- **FR-015**: No skeleton, bar or pending state MUST be drawn for a wait shorter than 300
  milliseconds.
- **FR-016**: Once drawn, a skeleton, the bar or a pending state MUST stay at least 500
  milliseconds; content that arrives within that time MUST wait for the rest of it, and then
  replace it in one step, together with its announcement and any focus its arrival moves. A press
  MUST never be held back, and the bar MUST never hold a page back.
- **FR-017**: The shimmer that passes over a skeleton is decoration (Principle I): it MUST stand
  still under reduced motion, more contrast and forced colours, and MUST never flash (at most one
  pass a second). Under forced colours the blocks MUST still be visible as shapes. It is, with the
  bar's movement (FR-025) and the pending mark's turn (FR-029), an exception to 019 FR-010's rule
  that nothing repeats by itself.
- **FR-018**: A waiting state MUST be announced politely, once, at the moment it is drawn, in
  words: «Завантажуємо каталог…», «Завантажуємо вашу бібліотеку…», «Шукаємо книжки…», «Завантажуємо
  книжку…», «Завантажуємо автора…», «Завантажуємо історію…», «Завантажуємо нотатки…». A wait that
  shows nothing announces nothing. The content's arrival is announced as each place announces it
  today, and no more.
- **FR-019**: A skeleton MUST be hidden from assistive technology except for its announcement, MUST
  take no focus, and MUST NOT be part of any page prepared ahead.
- **FR-020**: A read that fails after its skeleton was shown MUST show the place's error state in
  the skeleton's place, under the same FR-016 minimum.
- **FR-021**: A page opened directly whose data is read in the browser MUST draw the banner, the
  footer and its heading at once (for a book or an author, whose heading is the data itself, the
  skeleton of the heading), never an empty window until the data arrives.

**The navigation bar (US4)**

- **FR-022**: Following a link inside the site whose page is not ready within 300 milliseconds MUST
  show a thin bar along the top edge of the window, above everything, that grows while the page is
  awaited and completes and fades when it arrives. The current page MUST stay as it is, still and
  usable, until the next page replaces it.
- **FR-023**: The catalogue MUST NOT add a line of text above its grid while its next page is
  awaited.
- **FR-024**: The bar MUST be one bar for overlapping navigations, MUST NOT appear for Back or
  Forward that the browser answers at once, MUST NOT hold the new page back, and MUST be announced
  as «Завантажуємо сторінку…» once when it appears.
- **FR-025**: The bar is decoration in its movement: under reduced motion, more contrast and forced
  colours it is a still line, visible in forced colours, appearing and going at once.

**Pending buttons (US5)**

- **FR-026**: A button that sends something and waits for the answer (signing in, registering,
  asking for and setting a new password, resending the confirmation e-mail, the feedback form,
  saving a new note, saving a changed note, confirming a note's deletion, confirming the history's
  clearing) MUST show, after 300 milliseconds, a turning mark and the words of the action in
  progress inside itself, in place of its label, without changing its size or position.
- **FR-027**: A pending button MUST refuse a second press and a second submission of its form, MUST
  keep focus if it had it, and MUST stay in the tab ring; its accessible name MUST stay its label.
- **FR-028**: The words in progress MUST be announced politely once, when the pending state is
  drawn, by the region that announces today; the separate visible line of progress under a form
  MUST no longer be drawn.
- **FR-029**: The turning mark is decoration: it stands still under reduced motion, more contrast and
  forced colours, where the words alone say what is happening.

**Covers (US3)**

- **FR-030**: A cover frame waiting for its image MUST show a plate (the frame's own fill), then the
  cover's blurred fill as soon as that small image has arrived, and never an empty box or a broken
  image mark.
- **FR-031**: A cover that arrives after the page was drawn in the browser (a page reached inside the
  site, a list read in the browser, the player) MUST fade in over about 200 milliseconds; a cover in
  a page opened directly MUST show as it arrives, and MUST be shown without scripts.
- **FR-032**: A cover that fails MUST become the no-cover placeholder at once, in the same box.
- **FR-033**: The site's typefaces MUST be requested before the page is drawn, so that in the usual
  case the first paint already uses them.

**Measurement**

- **FR-034**: The browser suite MUST measure layout shifts on the key pages (the home page, the
  catalogue, a book page, an author page, the authors, the library, the search) with the account and
  data answers held back, as a listener and as a visitor, at 1440 and 390 pixels, and MUST fail on
  any shift.
- **FR-035**: The browser suite MUST prove that no waiting state is drawn or announced for a wait
  under the threshold, and that each one is drawn, announced once and held for its minimum for a
  wait above it.
- **FR-036**: The accessibility suite MUST stay green under its existing rules, with zero
  contrast incompletes outside the places CLAUDE.md allows, including while a skeleton, the bar or a
  pending button is drawn.

### Key Entities

- **Waiting state**: what a place shows while it waits: nothing for the first 300 milliseconds,
  then a skeleton, the bar or a pending button for at least 500 milliseconds, then the content (or
  the error). It has one announcement.
- **Kept place**: the box an element whose content depends on the session or on the listener's
  data occupies from the first paint, sized for every form the content can take at that width.
- **Arrival**: late content entering a kept place or the end of a page, with a short fade.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On the seven key pages, as a listener and as a visitor, at 1440 and 390 pixels, with
  the account and data answers held back by two seconds, the browser records a cumulative layout
  shift of 0 (no layout shift entry at all) from the first paint until 3 seconds after the last
  answer, with the typefaces already available.
- **SC-002**: At 1024 and 390 pixels on the book page as a listener with a position in the
  catalogue's longest-titled chapter («Частина 1, розділ 1», at more than an hour in), the same
  measure is 0.
- **SC-003**: For waits answered within 100 milliseconds, in 100 percent of checked loads no
  skeleton, bar or pending state is drawn and no waiting announcement is made.
- **SC-004**: For waits held back by 2 seconds, each waiting state is drawn between 300 and 400
  milliseconds after the wait begins, is announced exactly once, and stays at least 500
  milliseconds.
- **SC-005**: A pending button's box differs from its resting box by 0 pixels in every dimension,
  and focus is on it throughout, in 100 percent of checked forms.
- **SC-006**: With reduced motion, more contrast or forced colours asked for, 0 animations or
  transitions are running on any skeleton, the bar, a pending mark, a cover or an arrival.
- **SC-007**: The whole browser accessibility suite passes as before, with no new failure in two
  consecutive full runs, and with 0 colour contrast incompletes outside the places CLAUDE.md lists,
  including runs that capture a skeleton, the bar and a pending button.
- **SC-008**: Every route at 1440, 1024 and 390 pixels, captured during a held-back wait and after
  it, matches the approved design screens for this feature.

## Assumptions

- Features 018 (the player redesign) and 019 (motion) are merged first. This feature uses 019's
  named set of durations and easings and its single rule that turns motion off, and adds to them; it
  does not change any of 019's motions.
- Most waits on a good connection are under 300 milliseconds, so most visitors will never see a
  skeleton or the bar; that is intended.
- The site does not know a book's colour; the plate is neutral and the cover's blurred fill is the
  first sign of its colour. A colour stored with each cover is a separate change.
- The one accepted exception to FR-001: a «Продовжити: …» offer that needs more lines than the kept
  place holds (more than one line on a wider screen, more than two on a phone) grows the hero by the
  extra lines. Every offer for the chapters in the catalogue today fits in the kept place.
- The typefaces swap from a metric-matched fallback; their vertical metrics already match (003), and
  requesting them early makes a swap after the first paint rare. A swap that still happens on a
  very slow first visit may move a line break; it is outside SC-001, which measures with the
  typefaces available.
- Prepared pages keep working without scripts exactly as today; skeletons, the bar, pending buttons
  and fades exist only where scripts run.

## Out of Scope

- Making a page appear before the site's scripts have run on a page that is not prepared ahead (the
  library, the account pages, the search): the window shows the ground alone until then, as today.
  Recorded in research with the reason.
- Showing the next page as a skeleton during an in-site navigation (clarification 1).
- A colour per book for the cover plate.
- Faster loading itself: caching, prefetching on hover, smaller payloads.
- Any change to what is announced when content arrives, to focus, or to the content of any page.
- The confirmation page's own "Підтверджуємо адресу…" state: the page is that message.
- The search field's rotating example words, which change text but no geometry.
- Skeletons inside the player's sheets, the drawer or the avatar panel, which open only on a press
  when their data is already there.
