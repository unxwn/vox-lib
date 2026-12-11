# Feature Specification: The Expanded Player on One Screen

**Feature Branch**: `feature/player-redesign`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: the owner's requests of 2026-12-10 for the expanded (full) player, with
the decisions taken with the owner the same day. "At 1440 by 900 and at 390 by 844 the expanded
player runs off the screen and the mini bar covers its controls. Make it fit one screen on desktop
and phone, with no page scroll, and hide the mini bar while it is open; put «Згорнути» at its top
left. From 1280 pixels: a big cover, the controls, and the chapters, notes and history at full
height in three columns; narrower, two columns; phone, one column. The blurred cover behind it
should be brighter and more colourful than today's near black, with every text still readable. A
small round × on the speed button and on the sleep timer button resets them in one press. The
«Свій час» field: the number and «хв» centred, and no second «25 хв» under it. The closing message
gets «Продовжити слухати» and a ×. A sheet opened by a finger must not light up its first option
with the yellow ring." Design source: the canvas page «Програвач (018)».

## Why

- **It does not fit.** The expanded player was laid out as a page that scrolls: on a laptop at 1440
  by 900 and on a phone at 390 by 844 its last controls are below the fold, and the mini bar, which
  stays pinned to the bottom while the view is open, sits on top of them. A listener has to scroll
  a player to use it, and may not know there is more.
- **It is dark.** The cover behind the view is blurred and darkened until it reads as the site's
  navy; the book's own colour, which the book page's hero now shows (017), is lost the moment the
  player opens.
- **Two common undos take three presses.** Going back to normal speed or cancelling a sleep timer
  means opening a sheet, choosing, and closing it, for the two settings people most often want to
  put back.
- **Closing is a dead end.** After «Закрити» the message says where the book was left, and the only
  way back to that place is to find the book again.
- **Sheets opened by touch look broken.** Opening the timer with a finger moves focus to its first
  option, and iOS Safari draws the keyboard focus ring on it, which reads to a sighted touch user as
  a fault.
- **«Свій час» says its value twice.** The number sits against the right edge of its field, and the
  same «25 хв» is printed again underneath.

## Design source

The design canvas «vox-lib redesign» (https://claude.ai/artifact/5GiF14qCeeQ8ehqKRc8P13), page
«Програвач (018)», is the visual reference. Where the canvas and this document disagree, this
document holds; each such place is listed under the table.

| Artboard (page «Програвач (018)») | What it fixes                                                                     |
| --------------------------------- | --------------------------------------------------------------------------------- |
| Розгорнутий програвач 1440        | Three columns, the cover from the viewport's height, «Згорнути» top left, no bar  |
| Розгорнутий програвач 1024        | Two columns: cover above the controls, the panel at full height on the right      |
| Програвач на телефоні (390)       | One column, dock in rows of three, the panel peeking at the bottom                |
| Деталі 018                        | The reset badges, the «Свій час» field, the closing message with its two controls |

Where this document overrides the canvas:

1. **«Згорнути»** is drawn with a translucent fill and `aria-expanded="true"`. Here its fill is opaque
   and it has no expanded state: it exists only while the view is open, so it is an action, and its
   name says the action (clarification 2).
2. **The chapters panel** is drawn at 92 percent opacity. Here it is opaque, so the contrast of
   everything in it stays measurable by the automated checks (CLAUDE.md, axe and background images).
3. **The closing message** is drawn as a live status region holding its buttons, and its note implies
   a timer that pauses on hover and focus. Here it is not a live region (the player's one polite
   region already says it, and a live region holding buttons is read again whenever they change),
   and it has no timer at all (clarification 4).
4. **The backdrop's numbers** (brightness, saturation, the scrim's gradient) are illustrative. The
   floors in FR-012 to FR-015 decide, measured on rendered pixels.
5. **The volume track and the «Свій час» field** are drawn as plain shapes. The site keeps its native
   slider and its native text field with the spinbutton role; only their layout changes.
6. **Only 1440, 1024 and 390 are drawn.** The width at which three columns begin (1280) is the
   owner's, and the width at which two columns end is clarification 1.

## Clarifications

### Session 2026-12-10

Answered by the planning agent on the owner's behalf (the owner was not available), after the
owner's decisions that are written into the requirements directly.

- Q: "Two columns down to the existing phone breakpoint": which breakpoint, 40em (640 pixels, where
  the dock becomes rows of three) or 60em (960 pixels, where the view becomes one column today)? →
  A: 60em. From 960 to 1279 pixels wide the view is two columns; below 960 it is one column, with the
  dock in one row where its column has room for six whole words and in rows of three where it has
  not, which is every phone (see Assumptions). Reason: at 640 pixels a 340 pixel panel beside the
  controls leaves them about 260 pixels, and the transport row alone needs about 324; 60em is where
  the view already changes today (FR-005, FR-006, FR-010).
- Q: The bar's toggle is hidden while the view is open, so focus cannot stay on it as it does today
  (006 FR-031). Where does focus go when the view opens, and what is «Згорнути»? → A: Every opening
  moves focus to the view's heading (the chapter's title), as opening from a book page's start
  control already does (014 FR-006). «Згорнути» is a plain button named «Згорнути програвач», with
  no expanded state. Collapsing, by «Згорнути» or Escape, gives focus back to the control that asked
  for the view if it is still there, and otherwise to the bar's «Розгорнути програвач». Reason: the
  heading is where a screen reader should start in a view that replaced the page; a button that
  exists only in one state cannot report a toggle, and its visible word «Згорнути» begins its name
  (WCAG 2.5.3) (FR-002, FR-003).
- Q: What happens where the view cannot fit: a short window, or a large text size? → A: Below 30em
  tall (the height at which the bar stops pinning today) the view stays in the page's flow as it
  does now, covers nothing and the page scrolls. From 30em tall, the cover shrinks first, down to a
  floor; past that, the view scrolls inside itself, never the page behind it. Reason: 400 percent
  zoom reaches the short case, where a full-screen layer would hide the page and the reflow rule
  already put the view in flow; elsewhere nothing must ever be cut off (FR-008, FR-009).
- Q: How long does the closing message stay, now that it holds two controls? → A: Until the listener
  dismisses it (its × or Escape while focus is in it), a book starts playing, or the page's address
  changes. No timer. Without a saved place (the session had ended) it offers no «Продовжити
  слухати», only the ×. Reason: any timer short enough to tidy the screen is too short for a screen
  reader user to travel from the page's heading to the message, and pausing on hover or focus helps
  only someone who has already reached it (WCAG 2.2.1); following a link is the listener's own act.
  The message keeps clear of focus and of the end of the page as the bar did (FR-031 to FR-034).
- Q: The «Свій час» readout under the field: drop it altogether, or keep it where it says something
  the field does not (90 minutes as «1 год 30 хв»)? → A: Drop it for every valid value; keep the
  error («Від 1 хвилини до 8 годин.») as visible text, described by the field, when the value is out
  of range. Reason: the field's own value is already heard in words, hours included, through its
  value text, so a screen reader loses nothing; a line that appears and disappears at 60 minutes
  would move the row under it (FR-028, FR-029).
- Q: The reset badges are smaller than the site's 44 pixel targets. What exactly may they be, and
  where does focus go after a press removes the badge? → A: At least 24 by 24 CSS pixels (WCAG 2.5.8
  AA), the one exception to the 44 pixel rule, with the dock item under it keeping an unobstructed
  44 by 44 area of its own. After the press the badge is gone, so focus goes to its dock item. The
  change is said politely: «Швидкість: 1×.» and «Таймер сну вимкнено.». Reason: the owner asked for a
  small mark on the corner; the dock item it sits on stays an easy target, and focus left on nothing
  would be lost (FR-019 to FR-024).
- Q: How is "opened by keyboard" told apart from "opened by pointer or touch" for a sheet, and what
  does a screen reader's activation count as? → A: By the activation itself: a press made with the
  Enter or Space key opens the sheet with focus on its first option, as today; any other press
  (mouse, pen, finger, and VoiceOver's double tap on a phone, which arrives as a touch) opens it
  with focus on the sheet's title, with no ring drawn. A screen reader whose activation the browser
  reports as a key press (VoiceOver on a Mac, NVDA, possibly TalkBack) gets the keyboard path, which
  also keeps focus inside the sheet. Reason: the title is where a phone screen reader should start
  reading a sheet that has just appeared, and a keyboard user keeps exactly today's behaviour
  (FR-025 to FR-027).

A second pass over the spec (ambiguity scan, same day, same authority):

- Q: "Brighter and more colourful" has to be testable: what is measured? → A: Two things, on a patch
  of backdrop where nothing is drawn: its luminance is at least 1.5 times the site's ground (as the
  book hero's test already demands), and over a saturated cover it keeps the cover's hue: over the
  magenta fixture the red and blue channels each at least twice the green, over the yellow one the
  red and green each at least twice the blue. Reason: luminance alone would pass a grey wash, which
  is exactly the near black the owner rejected, only lighter (FR-012, SC-003).
- Q: Which part of the view may the automated contrast checks leave unmeasured, given that on a
  phone the controls run the whole height? → A: One block, the same at every width: from the view's
  heading down to the volume row (heading, «book · author», the position and its times, the
  transport, the way back, the volume and the status line). «Згорнути», the row of actions, the
  panel and every sheet stay opaque and measured. Reason: this is the text that sits on the scrim;
  naming it as one block keeps the allowance as narrow as the book hero's and makes the pixel test
  cover exactly what axe cannot (FR-013, FR-014).
- Q: How much of the panel must show on a phone? → A: Its tabs and at least one whole row at 375 ×
  667, and its tabs and at least two whole rows at 390 × 844, with the eight-chapter book and
  nothing else offered. Reason: "peeks" has to be a number for the layout test, and one row is the
  least that shows the list is there to be scrolled (FR-006, SC-001).
- Q: What happens to the closing message when the listener signs out, or the session ends, while it
  is shown? → A: It goes, as the closed place itself does (015 FR-017); focus, if it was inside,
  moves to the page's main heading. Reason: «Продовжити слухати» would then promise a place the
  next account does not own (FR-033).
- Q: Does «Продовжити слухати» count as a jump the way back may undo, or as a continuation in the
  history? → A: Neither: it resumes the book from its own saved place exactly as a «Продовжити
  слухати» card does, so no way back is offered and the history records what a card's press
  records. Reason: the listener returns to where they were; there is no other place to go back to
  (FR-031).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The expanded player fits one screen, with nothing over it (Priority: P1)

A listener opens the full player. On a laptop at 1440 by 900 it fills the screen in three columns:
a large cover, the controls (the chapter's title, «book · author», the position with «33:12 · 2 з 8 ·
-2:31:44», the transport, the volume, the row of actions) and the chapters, notes and history at full
height, scrolling by themselves. At 1024 by 768 the cover sits above the controls and the panel is
on the right. On a phone the column runs from «Згорнути» at the top to the panel peeking at the
bottom. Nothing needs the page to scroll, and the mini bar is not there while the view is open. A
press on «Згорнути», top left, folds the view back into the bar.

**Why this priority**: it is the defect the owner reported, and every other change in this feature
sits inside this view.

**Independent Test**: open the full player at 1440 × 900, 1280 × 800, 1024 × 768, 390 × 844 and 375
× 667; confirm every control is inside the screen with no scrolling, the bar is not shown, the panel
scrolls by itself, and «Згорнути» and Escape fold the view and bring the bar back with focus where it
belongs.

**Acceptance Scenarios**:

1. **Given** a book playing and the bar shown, **When** the listener presses «Розгорнути програвач»,
   **Then** the view covers the whole screen, the bar is not shown or reachable, and focus is on the
   view's heading.
2. **Given** the view open at 1440 × 900, **When** the listener looks at it, **Then** the cover, the
   controls and the panel stand side by side, every control is inside the screen, and no scrollbar
   is offered for the page.
3. **Given** the view open at 1024 × 768, **When** the listener looks at it, **Then** the cover is
   above the controls in one column and the panel takes the full height of the other.
4. **Given** the view open at 390 × 844, **When** the listener looks at it, **Then** it is one column
   ending in the panel, whose tabs and first rows show at the bottom and whose list scrolls inside
   it, and the row of actions is two rows of three.
5. **Given** the view open, **When** the listener presses «Згорнути» (top left), **Then** the view
   goes, the bar is back, and focus is on the bar's «Розгорнути програвач».
6. **Given** the view opened by a book page's «Слухати», **When** the listener presses Escape,
   **Then** the view goes and focus returns to that «Слухати».
7. **Given** a book of eight chapters, **When** the view is open with «Розділи» selected, **Then**
   each row shows only the chapter's title and length, and under the slider «2 з 8» sits between the
   two times.
8. **Given** the view open, **When** the listener turns the mouse wheel or swipes over the cover or
   the controls, **Then** the page behind does not move, and after collapsing it is where it was.

---

### User Story 2 - The book's colours behind the player, readable over any cover (Priority: P2)

Opening the full player, the listener sees the book's cover blurred into a bright, coloured
background in the cover's own colours, not a near black. Every word and every control is still as
readable as on the rest of the site, whether the cover is white, yellow or magenta.

**Why this priority**: it is the look the owner asked for, and it changes nothing a listener does;
the view's layout (US1) has to exist first.

**Independent Test**: open the view for books whose covers are white, saturated yellow and saturated
magenta, at 1440 × 900 and 390 × 844; confirm the background shows the cover's colour, lighter than
the site's ground, and every text and control meets its contrast floor measured on the screen's
pixels.

**Acceptance Scenarios**:

1. **Given** a book with a magenta cover, **When** the view opens, **Then** the background beside the
   controls is visibly magenta and lighter than the site's ground.
2. **Given** a book with a pure white cover, **When** the view opens, **Then** every text in the
   controls column reaches at least 4.5:1 (3:1 for large text) against the pixels behind it, and
   every control's icon at least 3:1.
3. **Given** the listener asks for more contrast, or uses forced colours, **When** the view opens,
   **Then** the background is the site's plain ground with no cover behind it.
4. **Given** a book with no cover, **When** the view opens, **Then** the background is the site's
   plain ground.

---

### User Story 3 - Back to normal speed, or no timer, in one press (Priority: P2)

With the speed at 1,5×, the speed item in the row of actions carries a small round × at its lower
right corner. One press puts the speed back to 1×, without opening the sheet, and the × goes. With a
sleep timer running, the timer item carries the same mark, and one press switches the timer off.

**Why this priority**: two of the most common undos in the player, each three presses today.

**Independent Test**: set 1,5× and a 15 minute timer; press each ×, by pointer and by keyboard;
confirm the speed is 1× and the timer is off, each change is said once, focus is on the dock item,
and no sheet opened.

**Acceptance Scenarios**:

1. **Given** the speed at 1×, **When** the listener looks at the row of actions, **Then** the speed
   item has no ×; **and given** no timer running, the timer item has none either.
2. **Given** the speed at 1,5×, **When** the listener presses «Скинути швидкість до 1×», **Then** the
   book plays at 1×, the speed item reads «1×», the × is gone, a screen reader hears «Швидкість:
   1×.», focus is on the speed item, and no sheet opened.
3. **Given** a timer running, **When** the listener presses «Вимкнути таймер сну», **Then** the timer
   is off, the timer item reads «Таймер», the × is gone, a screen reader hears «Таймер сну
   вимкнено.», and focus is on the timer item.
4. **Given** keyboard focus on the speed item with the speed at 1,5×, **When** the listener presses
   Tab, **Then** focus is on «Скинути швидкість до 1×», and the next Tab reaches the timer item.
5. **Given** the bar (the view folded), **When** the speed is 1,5×, **Then** the bar's speed control
   has no ×.

---

### User Story 4 - Continue from the closing message (Priority: P2)

A listener closes the book from the full player. The message at the bottom says the book is closed
and where it was left, and offers «Продовжити слухати» and a ×. «Продовжити слухати» starts the book
again from that place, with the mini bar back (not the full player). The × puts the message away.
The message does not slip away while the listener is reading it or reaching for it.

**Why this priority**: it turns closing from a dead end into a pause; it builds on 015's closing,
which already works.

**Independent Test**: close a book at «Вступ», 0:02; wait a minute; press «Продовжити слухати» by
pointer and, on another run, reach it by keyboard from the page's heading; confirm playback resumes
from 0:02 with the bar shown and the view closed. Close again and dismiss with the × and with
Escape.

**Acceptance Scenarios**:

1. **Given** the listener closed the book at «Вступ», 0:02, **When** the player goes, **Then** the
   message reads «Книжку закрито. Місце збережено: Вступ, 0:02.» beside «Продовжити слухати» and a ×
   named «Сховати повідомлення», a screen reader hears the sentence once, and focus is on the page's
   main heading.
2. **Given** the message shown, **When** a minute passes with nothing done, **Then** it is still
   there.
3. **Given** the message shown, **When** the listener presses «Продовжити слухати», **Then** the book
   plays from «Вступ», 0:02, the bar is back, the full view is not open, the message is gone, and
   focus is on the bar's play button (named «Пауза» once the recording plays).
4. **Given** the message shown, **When** the listener presses its ×, or presses Escape with focus
   inside it, **Then** it goes and focus is on the page's main heading.
5. **Given** the message shown, **When** the listener follows a link to another page, or starts any
   book from a page, **Then** the message goes.
6. **Given** the session had ended before closing, **When** the player goes, **Then** the message
   reads «Книжку закрито.» with only the ×.
7. **Given** the message shown, **When** the listener tabs to the end of the page, **Then** neither
   the focused element nor the footer's last line is hidden under it.

---

### User Story 5 - Calm sheets: no ring after a touch, and a tidy «Свій час» (Priority: P3)

A listener taps «Таймер» on a phone. The sheet rises with no yellow ring on its first option;
VoiceOver, if it is on, reads the sheet's title. A keyboard user who opens the same sheet with Enter
still lands on the first option with the ring drawn, as today. In the timer sheet, «Свій час» shows
«25 хв» centred in its field, once.

**Why this priority**: polish on controls that already work; neither changes what a listener can do.

**Independent Test**: open each of the dock's sheets by a click and by Enter; confirm the focused
element and whether a ring is drawn; open the timer sheet and look at «Свій час» at 1440 and 390.

**Acceptance Scenarios**:

1. **Given** the view open, **When** the listener clicks or taps «Таймер», «Швидкість», «Крок» or
   «Нотатка», **Then** the sheet opens with focus on its title and no focus ring drawn anywhere in
   it.
2. **Given** the same, **When** the listener focuses the item and presses Enter or Space, **Then**
   the sheet opens with focus on its first option (or the option already chosen), with the ring
   drawn, exactly as today.
3. **Given** a sheet opened by a tap, **When** the listener presses Tab, **Then** focus moves to the
   sheet's first control and the ring is drawn.
4. **Given** any sheet, **When** it closes by any route, **Then** focus returns to the item that
   opened it, as today.
5. **Given** the timer sheet, **When** the listener looks at «Свій час», **Then** the number and «хв»
   are one unit centred in the field, and «25 хв» does not appear again under it.
6. **Given** «Свій час» at 0 or above 480, **When** the listener looks at it, **Then** «Від 1
   хвилини до 8 годин.» shows under the field, as today.

---

### Edge Cases

- **A way back offered, or the save toggle's message shown**, adds a line to the controls column. The
  cover shrinks to make room; nothing is pushed off the screen at the sizes in SC-001.
- **The session ends while the view is open.** The bar, where «Увійти» lives today, is hidden, so the
  view shows the status line and its «Увійти» link itself; no control is ever shown twice.
- **A window resized across 1280, 960 or 640 pixels while the view is open.** The view changes
  layout in place; focus and the selected tab stay where they were.
- **A height below 30em** (a phone held sideways, 400 percent zoom). The view sits in the page's flow
  after the region, as today, the bar is still hidden while it is open, and the page scrolls.
- **A book with many chapters**, more than the panel shows. The list scrolls inside the panel, and
  the playing chapter is scrolled into view within it when the view opens.
- **Both badges at once** (1,5× and a timer). Each sits on its own item; focus order is speed, its
  ×, timer, its ×, then the next item.
- **A speed reset while the sheet is open.** Not possible: the open sheet is modal, and the badge is
  behind it.
- **The timer ends by itself** while its × is focused. The × goes, and focus moves to the timer item.
- **«Продовжити слухати» after the recording's address has expired** (a long wait). It resumes as the
  book page's «Продовжити» does, asking for a new address first.
- **«Продовжити слухати» offline.** It behaves as any start offline does today: the player comes back
  and reports that the connection is lost.
- **A book started from the catalogue while the message shows.** The message goes, and the started
  book plays; the closed book keeps its closed place, as 015 FR-017 says.
- **A sheet opened by a screen reader on a computer** (VoiceOver's VO-Space, NVDA's Enter) counts as
  a keyboard press and lands on the first option, as today.

## Requirements *(mandatory)*

### Functional Requirements

**One screen, no bar under it (US1)**

- **FR-001**: While the expanded view is open, the player's bar MUST NOT be shown, and nothing in it
  MUST be reachable by pointer, keyboard or screen reader. It MUST come back when the view closes, by
  any route.
- **FR-002**: The view MUST have, at its top left, a button «Згорнути» named «Згорнути програвач»,
  with no expanded state, that closes the view. Escape with focus in the view MUST close it too, as
  today (clarification 2).
- **FR-003**: Opening the view, by any route, MUST move focus to the view's heading (the chapter's
  title). Closing it MUST give focus back to the control that asked for it (014 FR-006) if that
  control is still on the page, and otherwise to the bar's «Розгорнути програвач» (clarification 2).
  The heading's focus MUST NOT draw a ring when the view was opened by a pointer or a touch.
- **FR-004**: From 30em tall, the view MUST cover the whole viewport, and the page behind it MUST stay
  inert and MUST NOT scroll while it is open; on closing, the page MUST be at the scroll position it
  had.
- **FR-005**: From 1280 pixels wide (80em at the default text size), the view MUST be three columns:
  the cover, sized from the viewport's height (about 360 by 540 at 1440 × 900); the controls; and the
  chapters, notes and history panel at the view's full height.
- **FR-006**: From 960 to 1279 pixels wide (60em to 80em), the view MUST be two columns: the cover
  above the controls, and the panel at full height beside them. Below 960 pixels it MUST be one
  column: «Згорнути», the cover, the controls, and the panel last, taking the height that is left
  and showing at least its tabs and one whole row (clarifications 1 and 10).
- **FR-007**: The controls MUST be, in this order: the chapter's title (the view's heading); «book ·
  author»; the position slider with the line «elapsed · N з M · remaining» under it (016 FR-008,
  unchanged); the transport (previous chapter, skip back, play or pause, the way back when offered,
  skip forward, next chapter); the volume where it is offered (015); and the row of actions.
- **FR-008**: The panel MUST keep its tabs in view and MUST scroll its list by itself. The cover MUST
  shrink before anything else when the view lacks height, down to a floor; past that floor the view
  MUST scroll inside itself, never the page (clarification 3).
- **FR-009**: Below 30em tall, the view MUST stay in the page's flow and cover nothing, as today, with
  the bar hidden while it is open (clarification 3).
- **FR-010**: The row of actions MUST keep 015's rules: equal items, each word whole, one row where
  the controls are wide enough for six whole words and rows of three where they are not.
- **FR-011**: Chapter rows in the panel MUST show the title and the length and no number (016
  FR-011). When the view opens, the playing chapter MUST be scrolled into view inside the panel
  without moving focus.

**The backdrop (US2)**

- **FR-012**: Behind the view, the book's cover MUST be shown blurred past recognition in its own
  colours: lighter than the site's ground and keeping the cover's hue, where no text or control sits
  on it, as clarification 8 measures them. It is decoration (Constitution I): it MUST be hidden
  from assistive technology and from selection, and MUST never flash.
- **FR-013**: Under the controls, a darker layer (a scrim) MUST lie between the backdrop and the
  text, so every text in the view reaches at least 4.5:1, or 3:1 for large text, and every control's
  icon or boundary at least 3:1, against the pixels actually behind it, over any cover: proved over a
  pure white, a saturated yellow and a saturated magenta cover. The keyboard focus indicator of
  every control in the view MUST keep at least 3:1 against what surrounds it over the same covers,
  a yellow cover included.
- **FR-014**: The panel, the row of actions, «Згорнути» and every sheet MUST stay opaque, so the
  automated contrast checks measure them as they do today. Only the block from the view's heading
  to the volume row may sit on the scrim, and it is the only place in the view the automated checks
  may leave unmeasured (clarification 9).
- **FR-015**: Under `prefers-contrast: more` and under forced colours, the backdrop MUST NOT be shown:
  the view's background is the site's plain ground. A book with no cover has the plain ground too.

**Reset badges (US3)**

- **FR-016**: While the speed is not 1×, the speed item in the view's row of actions MUST carry a
  round button with a × at its lower right corner, named «Скинути швидкість до 1×». A press MUST set
  the speed to 1× and MUST NOT open the speed sheet.
- **FR-017**: While a sleep timer runs (a time or «до кінця розділу»), the timer item MUST carry the
  same button, named «Вимкнути таймер сну». A press MUST switch the timer off, with the same effect
  as «Вимкнути» in the timer sheet, and MUST NOT open the sheet.
- **FR-018**: The badges MUST exist only in the expanded view's row of actions, never in the bar.
- **FR-019**: Each badge MUST be a separate button, at least 24 by 24 CSS pixels, and the item under
  it MUST keep an unobstructed area of at least 44 by 44 pixels (clarification 6).
- **FR-020**: Each badge MUST follow its item in focus order, immediately.
- **FR-021**: A press on a badge MUST be said once through the player's polite region: «Швидкість:
  1×.» or «Таймер сну вимкнено.».
- **FR-022**: After a press, and whenever a badge goes while it has focus (the timer ends by itself),
  focus MUST move to its dock item.
- **FR-023**: A badge MUST be told from its item by shape and position, not by colour alone, and
  MUST stay visible and distinct under forced colours.
- **FR-024**: The dock item's own name, word and state MUST be unchanged by the badge: «Швидкість:
  1,5×» still opens the speed sheet.

**Sheets (US5)**

- **FR-025**: A sheet opened by a pointer or a touch MUST move focus to its title (or the sheet
  itself), made focusable for this, so a screen reader starts reading there and no focus ring is
  drawn (clarification 7).
- **FR-026**: A sheet opened by the Enter or Space key MUST move focus to the control it focuses today
  (its first option, or the option already chosen), with the focus ring drawn.
- **FR-027**: The ring MUST never be removed for keyboard use: a Tab from a sheet opened by touch
  MUST draw it on the next control. The sheet's other behaviour (return of focus to its opener,
  Escape, the backdrop, placement above its dock item from 40em and from the bottom below it) MUST be
  unchanged.
- **FR-028**: In «Свій час», the number and «хв» MUST be drawn as one unit centred in the field, with
  the unit never covering a digit and the typed text still editable as today.
- **FR-029**: The line under the field MUST NOT repeat the value. When the value is out of range,
  «Від 1 хвилини до 8 годин.» MUST still show under the field and be its description; the field's
  value MUST still be heard in words (clarification 5).

**The closing message (US4)**

- **FR-030**: The closing message (015 FR-019) MUST keep its sentence and MUST add a button
  «Продовжити слухати» and a button with a × named «Сховати повідомлення». It is still said once,
  politely, by the player's region, and MUST NOT be a live region itself.
- **FR-031**: «Продовжити слухати» MUST resume the closed book at the saved place, as a «Продовжити
  слухати» card does, start playback, show the bar and not open the full view; the message MUST go
  and focus MUST move to the bar's play button. It MUST offer no way back and MUST be
  recorded in the history as a card's press is (clarification 12).
- **FR-032**: The × and Escape (with focus inside the message) MUST remove the message and move focus
  to the page's main heading, or the main content where there is none.
- **FR-033**: The message MUST NOT go by itself on a timer. It MUST go when dismissed, when any book
  starts, when the page's address changes, or when the account signs out or the session ends
  (clarifications 4 and 11). It MUST NOT be removed while it holds focus, except by its own buttons
  or by the session ending; when it goes with focus inside, focus MUST move as FR-032 says.
- **FR-034**: With no saved place (the session had ended), the message MUST read «Книжку закрито.»
  and offer only the ×.
- **FR-035**: The message MUST keep clear of the focused element and of the end of the page, as the
  bar does (015), and appear without motion where reduced motion is asked for.

**Throughout**

- **FR-036**: Every changed control MUST meet the site's accessibility bar (Constitution I): a 44 by
  44 pixel target except the badges (FR-019), names that begin with their visible words, operable by
  keyboard and screen reader, focus visible from the keyboard, and the media session unchanged.
- **FR-037**: Nothing in this feature MUST animate. The bar and the view MUST stay separate elements
  whose showing and hiding is a state of the player region, so that a later feature (019) can animate
  them without restructuring.

### Key Entities

- **The expanded view's state**: open or closed, and the control that asked for it, if any. While
  open, the bar is hidden and the page behind is inert and still.
- **The closing message**: the sentence, the book and the saved place (if any), shown until
  dismissed, a book starts, or the address changes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At 1440 × 900, 1280 × 800, 1024 × 768, 390 × 844 and 375 × 667, with the eight-chapter
  book, the view open and nothing else offered, 100 percent of the view's controls are inside the
  viewport, the view does not scroll, the page behind does not scroll, the bar is not shown, and on
  the two phones the panel shows its tabs and at least one (375 × 667) or two (390 × 844) whole rows.
- **SC-002**: Folding the view takes one press («Згорнути» or Escape) from anywhere in it, and the bar
  is back in 100 percent of attempts, with focus on the opener or the bar's toggle.
- **SC-003**: Over white, yellow and magenta covers at 1440 × 900 and 390 × 844, 0 text boxes in the
  view fall below 4.5:1 (3:1 large) and 0 control icons below 3:1, measured on rendered pixels; and a
  patch of backdrop with nothing on it is at least 1.5 times as luminous as the site's ground and
  keeps the cover's hue (clarification 8).
- **SC-004**: Resetting the speed to 1× or switching a running timer off takes one press from the
  view, down from three.
- **SC-005**: Continuing a closed book takes one press from the closing message, and the message is
  still there after 60 seconds of nothing being done.
- **SC-006**: A sheet opened by a click shows no focus ring in 100 percent of attempts; a sheet
  opened by Enter shows one on its first option in 100 percent of attempts.
- **SC-007**: No accessibility check (names, focus order, target size, contrast, forced colours,
  more contrast, reduced motion) changes result for the worse on any page with the player, at 1440,
  1024 and 390 pixels wide.

## Assumptions

- "Fits one screen" is judged at the default text size and at the sizes in SC-001; larger text may
  make the view scroll inside itself (FR-008), never the page.
- The row of actions decides its rows by the width it is given: one row where it has at least the
  32rem six whole words need (015), rows of three otherwise, which is every phone. Between about
  544 and 959 pixels wide the one-column view therefore has one row where today it has rows of
  three below 640.
- The panel's tabs, their contents (chapters, notes, history) and their behaviour are unchanged; only
  where the panel sits and that it scrolls by itself are new.
- The volume control's rules (015: computers only, in the view while it is open) are unchanged.
- No information about books or listening is added or stored; nothing about the message, the badges
  or the layout is remembered beyond the visit.

## Out of Scope

- Any animation: the view sliding up, sheets rising, the message appearing (019 motion).
- The bar's own layout and contents while the view is closed.
- A reset for the skip step, the volume, or any other setting.
- Swiping the view down to fold it, or any other gesture.
- Changing what the tabs hold or how notes and history work.
