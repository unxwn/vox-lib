# Feature Specification: A Quicker Sleep Timer, the Full Player on «Слухати», and a Worn Ground

**Feature Branch**: `feature/player-polish`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "The sleep timer menu should let a listener set the most convenient
time quickly, and just as quickly set any custom time they want. Pressing «Слухати» on a book page
should bring up the full player at once. The scratched ground looks like short narrow white lines;
it should look uneven, a bit dirty and worn. And could a light follow the pointer, as if a lamp
under the coating were trying to shine through it?"

## Why

Three owner remarks on things already built, collected into one feature because each is small and
all three are about how the site feels rather than what it can do.

- **The timer (009, 011)** offers five fixed choices (15, 30, 45 minutes, 1 hour, the chapter's
  end). A listener who wants 20 minutes, or 2 hours, cannot have it, and one who wants a little more
  time on a running timer has to start it again.
- **«Слухати»** starts playback with the player folded into the bar; the listener then has to find
  the expand control to see the chapters, the cover and the controls. On a book page, pressing
  «Слухати» is a decision to listen to this book now.
- **The ground (011)** became a plate with scratches; the owner finds it reads as thin white lines
  rather than as a worn surface, and asks for wear: uneven tone, grime, rubbed patches. The light
  under the pointer is a flourish, offered only where it cannot hurt anybody.

## Clarifications

### Session 2026-12-08

- Q: Which of the book page's controls open the full player, given that the first button reads
  «Пауза» or «Відтворити» once this book is loaded? → A: Every control on the book page whose press
  starts or resumes playback of this book: «Слухати», «Продовжити: …», «Слухати знову з початку»,
  «Слухати з початку», «Відтворити» (this book loaded and paused) and a chapter's play control in
  the chapter list. «Пауза» pauses and opens nothing, and for a person who is not signed in the
  first button stays the disclosure it is today. The notes on the book page are not start controls.
  (recommended, to confirm with the owner)
- Q: How do «−» and «+» behave on a typed value that is not a multiple of 5, and what may be typed?
  → A: Digits only, read as minutes. «+» moves to the next multiple of 5 and «−» to the previous one
  (23 becomes 25 or 20), so the value is back on the step after one press. The arrow keys in the
  field do the same, and Page Up and Page Down move by an hour. (recommended, to confirm with the
  owner)
- Q: When is a custom time remembered, and how is it marked among the presets? → A: When
  «Запустити» starts it, not while it is only typed. It joins the presets in order of length with
  the small word «свій» under the value, and it is not added when it equals a preset. Only the last
  one is kept. (recommended, to confirm with the owner)
- Q: How far can a running timer be extended? → A: A timer of minutes by «+5 хв» and «+15 хв» as
  often as wanted, up to 8 hours left, where it stops growing and the sheet says so. «До кінця
  розділу» once, to «До кінця наступного розділу», and not at all on the book's last chapter.
  (recommended, to confirm with the owner)
- Q: How bright may the light under the pointer be? → A: No lighter than the ground's band already
  allows (`--ground-grain-hi`): the light reveals the worn places in the lit colour the texture
  already uses, so every contrast figure computed against the band stays true with the light on. A
  brighter lamp would widen the band, which is a change to 006's contrast matrix and not part of
  this feature. (recommended, to confirm with the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Set the timer in one press, or to any time in a few (Priority: P1)

A listener opens «Таймер сну». The common choices are one press each: 10, 15, 20, 30, 45 minutes,
1 hour, and «До кінця розділу». Below them, «Свій час» shows a value with «−» and «+» on either side
(steps of 5 minutes) and «Запустити». The last custom time they used is offered as a choice of its
own next time. While a timer runs, the sheet offers «+5 хв» and «+15 хв» to extend it.

**Why this priority**: the timer is used every night by the people who use it at all; two presses
saved are saved every night.

**Independent Test**: set each preset in one press; set 25 and 120 minutes with the custom control;
extend a running timer; confirm the remembered custom time appears next time.

**Acceptance Scenarios**:

1. **Given** the timer sheet open and no timer running, **When** the listener presses «20 хв»,
   **Then** the timer runs for 20 minutes and the sheet closes, as 011 decided for one choice.
2. **Given** the sheet open, **When** they press «+» three times from the default 25 minutes and
   then «Запустити», **Then** the timer runs for 40 minutes.
3. **Given** the custom value, **When** they type «95» in it, **Then** it reads 1 год 35 хв and
   «Запустити» runs it; values below 1 minute or above 8 hours are refused in words.
4. **Given** a timer running with 7 minutes left, **When** they press «+15 хв», **Then** 22 minutes
   are left and that is announced; the sheet stays open.
5. **Given** a custom 25 minutes was used last time, **When** the sheet opens again, **Then** «25 хв»
   is offered among the one-press choices, marked as their own.
6. **Given** keyboard only, **When** the sheet opens, **Then** focus is on the current choice (or
   the first), arrow keys move between the presets, and every control is reachable in order.

---

### User Story 2 - «Слухати» opens the full player (Priority: P1)

A listener on a book page presses «Слухати» (or «Продовжити», or a chapter's play control). Playback
starts and the full player opens over the page at once. Closing it folds it into the bar and focus
returns to the control they pressed.

**Why this priority**: it is the first thing everybody does with a book.

**Independent Test**: press each start control on a book page at phone and desktop widths and
confirm the full player opens with focus inside, and that closing returns focus to the control.

**Acceptance Scenarios**:

1. **Given** a book page and nothing playing, **When** the listener presses «Слухати», **Then**
   playback starts and the full player opens with focus on its heading.
2. **Given** the full player opened that way, **When** they close it, **Then** the bar remains,
   playback continues, and focus returns to «Слухати».
3. **Given** this book is already loaded in the bar and paused, **When** they press «Відтворити»,
   **Then** it plays on from where it was and the full player opens without restarting anything;
   «Пауза» on the same button pauses and opens nothing.
4. **Given** a different book is playing, **When** they press «Слухати» here, **Then** this book
   starts (as today) and the full player opens for it.
5. **Given** playback is started from anywhere else (the bar, the catalogue's «Продовжити слухати»,
   a note, the system media controls), **When** it starts, **Then** the player keeps its current
   folded or open state: only the book page's start controls open it.
6. **Given** the recording fails to load, **When** the full player has opened, **Then** the failure
   is said inside it, as 005 says it in the bar.

---

### User Story 3 - A worn ground (Priority: P2)

The decorated ground beside the content looks like an old, worn surface: uneven in tone, with
darker grime in places and rubbed, lighter patches in others, and fine wear rather than distinct
white lines. It stays quiet: it never competes with the content and never lies behind text.

**Why this priority**: it is the site's character, but nothing depends on it.

**Independent Test**: compare the gutters at desktop width against the owner's approval on the
design canvas; confirm the contrast floors still hold and no text sits on the decoration.

**Acceptance Scenarios**:

1. **Given** any page at desktop width, **When** it is shown, **Then** the gutters show uneven tone,
   grime and rubbed patches, and no stroke reads as a distinct bright line at normal viewing
   distance.
2. **Given** the same page, **When** it is measured, **Then** the visibility floor of 011 (the
   texture is measurably present) still holds and no text has the decoration behind it.
3. **Given** a person who prefers more contrast or uses forced colours, **When** the page is shown,
   **Then** the decoration is reduced or gone, as 003 and 011 decided.

---

### User Story 4 - A light under the coating (Priority: P3)

On a computer, moving the mouse over the ground beside the content shows a soft light under the
pointer, as if a lamp were behind the worn surface: it shows most where the surface is most worn and
hardly at all where it is intact. It never appears over the content, the header, the footer or the
player.

**Why this priority**: a flourish; it must cost nothing to anybody who does not want it.

**Independent Test**: move a mouse over the gutters and confirm the light follows and respects the
wear; confirm it is absent with a touch screen, with reduced motion, with forced colours and over
any content.

**Acceptance Scenarios**:

1. **Given** a computer with a mouse, **When** the pointer moves over the gutters, **Then** a soft
   light follows it within one frame and fades when the pointer stops or leaves.
2. **Given** a touch screen, a person who prefers reduced motion, more contrast, or forced colours,
   **When** a page is shown, **Then** there is no light at all.
3. **Given** the pointer over the content column, the header, the footer or the player, **When** it
   moves, **Then** no light shows anywhere.
4. **Given** the page is idle, **When** nothing moves for a moment, **Then** nothing is being redrawn.

---

### Edge Cases

- **The timer sheet on a phone** keeps every preset reachable without scrolling at 390 by 640; the
  custom row stays one row.
- **A custom time longer than the rest of the book**: allowed; the book ends first, as 009 handles.
- **Extending «До кінця розділу»**: «+5 хв» and «+15 хв» are not offered for it; the sheet offers
  «До кінця наступного розділу» instead.
- **The remembered custom time equals a preset**: it is not listed twice.
- **«Слухати» pressed while the full player is open over another page**: not possible; the player
  is modal and the page is inert (005).
- **«Слухати» for a book that has no recording**: unchanged; there is no such control (005).
- **A slow device**: if the light cannot keep up, it is dropped for the visit rather than lagging.
- **Printing**: no decoration and no light, as today.

## Requirements *(mandatory)*

### Functional Requirements

**Sleep timer**

- **FR-001**: The timer sheet MUST offer one-press choices of 10, 15, 20, 30, 45 minutes, 1 hour
  and «До кінця розділу», plus the listener's last custom time when it is not one of them.
- **FR-002**: The sheet MUST offer «Свій час»: a value in minutes, changed with «−» and «+» to the
  previous or next multiple of 5 minutes or typed as digits, between 1 minute and 8 hours, shown in
  hours and minutes, started with «Запустити». Its default is 25 minutes, or the last custom time.
- **FR-003**: While a timer of minutes runs, the sheet MUST offer «+5 хв» and «+15 хв», which extend
  it without closing the sheet and announce the new remaining time, up to 8 hours left. While «До
  кінця розділу» runs and the current chapter is not the last, it MUST offer «До кінця наступного
  розділу», once.
- **FR-004**: The last custom time started with «Запустити» MUST be remembered on the device.
- **FR-005**: Everything 009 decided about how a timer runs (the fade, what stops or keeps it, the
  bar's indication, the announcements) MUST hold unchanged.

**The full player on «Слухати»**

- **FR-006**: The book page's start controls («Слухати», «Продовжити: …», «Слухати знову з
  початку», «Слухати з початку», «Відтворити», a chapter's play control) MUST open the full player
  as playback starts, with focus inside it. «Пауза» MUST NOT open it.
- **FR-007**: Closing the full player opened this way MUST return focus to the control that opened
  it.
- **FR-008**: No other way of starting playback MUST change whether the player is open.

**The ground and the light**

- **FR-009**: The ground's decoration MUST read as worn: uneven tone, grime and rubbed patches, with
  no stroke standing out as a bright line, and MUST stay within the two band colours 011 allowed
  for it.
- **FR-010**: The decoration MUST remain measurably present (011's floor) and MUST NOT lie behind
  any text.
- **FR-011**: On a device with a fine pointer that can hover, the ground MUST show a soft light
  under the pointer, strongest where the decoration is most worn, only over the gutters.
- **FR-012**: The light MUST be absent with touch input, reduced motion, more contrast, forced
  colours and in print, and MUST NOT redraw anything while the pointer is still.
- **FR-013**: The light MUST NOT lower the contrast of any text or control, MUST stay inside the
  ground's band (no lighter than `--ground-grain-hi`), and MUST be dropped for the visit on a device
  that cannot draw it smoothly.

**Throughout**

- **FR-014**: Every changed control MUST keep the site's accessibility bar (Constitution I).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Any of the seven presets is set in two presses from the full player's «Таймер» (open
  the sheet, choose).
- **SC-002**: Any custom time from 1 minute to 8 hours is set in under 15 seconds.
- **SC-003**: From a book page, the full player is open and playing with one press.
- **SC-004**: The owner approves the worn ground on the design canvas before it is built, and the
  built ground matches it at 1440 and 390 pixels wide.
- **SC-005**: The light follows the pointer without a visible lag on a mid-range laptop, and a
  page at rest uses no more processor time with the light than without it.
- **SC-006**: No contrast or accessibility check changes result because of the ground or the light.

## Assumptions

- The preset list and the 5-minute step are defaults the owner can change.
- "A computer" means a fine pointer that can hover, not a screen width.
- The worn ground is drawn on the design canvas first; the spec's words are not enough to judge a
  texture (SC-004).
- 011's two band colours and its visibility floor stay; the new texture changes the pattern, not
  the band.

## Out of Scope

- A volume control and closing the current book: both are in the backlog (2026-12-08).
- Light or texture inside the content, the header, the footer or the player.
- A timer that stops at a chosen clock time («о 23:30»).
