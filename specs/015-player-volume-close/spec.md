# Feature Specification: Volume on Computers, and Closing the Current Book

**Feature Branch**: `feature/player-volume-close`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: two owner items from the backlog (2026-12-08). "Volume control in the
player, on computers only: design and build a control that changes the book's volume. Phones have
none: their hardware buttons do it." And "Closing the current book: design the control and the
process that ends listening to the current book and takes the player off the screen." Design
source: the canvas page «Гучність і закриття (015)», artboards Volume015Bar (the bar), Player015
(the expanded player) and PhoneClose015 (closing on a phone).

## Why

- **Volume.** A listener at a computer has the system volume and nothing else. An audiobook is often
  heard beside other sound (a call, a video, music in another tab), and turning the whole computer
  down to quieten one voice is clumsy. A phone or a tablet is different: its hardware buttons are
  the volume control, and the system browsers on iPhone and iPad do not let a page change a
  recording's loudness at all, so a control there would be a lie.
- **Closing.** Once something has been played, the player stays on screen for the rest of the
  visit. A listener who has finished for now, or who started a book by mistake, has no way to put it
  away: the bar keeps a strip of every page, the lock screen keeps the book, and the only exit is
  signing out or leaving the site.

## Clarifications

### Session 2026-12-10

Answered by the planning agent on the owner's behalf (advance consent, 2026-12-10), after the
orchestrator's decisions that are written into the requirements directly.

- Q: How does a sixth action fit the expanded player's row on a phone, where five already fill it?
  → A: Below the width at which the bar drops its clock and speed, the row becomes two rows of three
  equal actions; from that width up it stays one row of six, made wide enough for the longest word.
  Reason: measured in the site's font, six equal items at 390 pixels are 59 pixels each and
  «Зберегти» needs 64, «Збережено» 78, so one row of six would cut words on every phone; two rows
  keep every word whole (FR-013, SC-006).
- Q: From what width does the bar hold the volume, given it must never be below the width at which
  the bar drops its clock and speed? → A: From the width at which the expanded player becomes two
  columns (960 pixels at the default text size); narrower, the volume is in the expanded view only.
  Reason: the bar's right-hand group with the volume needs about 460 pixels, and below 960 the book
  and chapter titles would be squeezed to nothing (FR-008).
- Q: Is muting remembered on the device along with the level? → A: Yes, both, but they apply only
  where the control is offered; anywhere else the book plays at full volume. Reason: that is what a
  listener who muted expects to find, and a device without the control can never be left silent
  with no way back (FR-006, FR-010).
- Q: What exactly does the closing message say, for how long, and when the session has ended? →
  A: The time as the player's clock shows it («Вступ, 12:05»; «1:02:33» past an hour), the same
  words seen and heard, visible for 6 seconds; with the session ended, «Книжку закрито.» alone.
  Reason: the clock form is the one the bar and the way back already use, and with no account
  nothing can be saved, so saying it was would be false (FR-019).
- Q: After closing, what place do the book page, the cards and «Продовжити слухати» offer for the
  rest of the visit, given that the save may still be on its way and lists were read earlier? →
  A: The closed place, until the book is played again or the listener signs out. Reason: a read
  made a moment after closing can arrive before the save, and a list read when the page opened is
  older still; either would resume from an earlier place and then save it over the real one
  (FR-016, FR-017).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Change the volume on a computer (Priority: P1)

A listener at a computer with a mouse or a trackpad sees, in the player, a speaker button and a
slider beside it, together named «Гучність». Dragging the slider or using its keys makes the book
quieter or louder at once; the speaker button silences it and brings it back to the level it had.
The level is the same the next time they visit on this computer. On a phone or a touch tablet there
is no such control at all.

**Why this priority**: it is used every time a computer listener plays anything next to other
sound, and nothing else in the player can do it.

**Independent Test**: on a computer, change the volume with the slider by mouse and by keyboard,
mute and unmute, reload and confirm the level is kept; on a touch device, and on a device that
ignores volume changes, confirm there is no control.

**Acceptance Scenarios**:

1. **Given** a computer with a mouse, a book playing and the bar wide enough to hold it, **When** the
   listener looks at the bar, **Then** between the elapsed time and the speed there is a speaker
   button named «Вимкнути звук» and a slider named for the volume, at 100 percent on a first visit.
2. **Given** the slider focused, **When** they press the left arrow twice, **Then** the book is at 90
   percent, the slider says «90 відсотків», and the percent shows above the thumb while the slider
   is focused or being dragged; Home gives 0 and End gives 100.
3. **Given** the book at 60 percent, **When** they press «Вимкнути звук», **Then** the book is silent,
   the icon shows a speaker with a cross, and the same button now reads «Увімкнути звук»; pressing
   it again brings the book back to 60 percent.
4. **Given** the book muted, **When** they move the slider, **Then** the book is no longer muted and
   plays at the level the slider now shows.
5. **Given** they set 40 percent, **When** they reload the page and start the book, **Then** it plays
   at 40 percent and the control says so.
6. **Given** the expanded player open, **When** they look under the transport buttons, **Then** a row
   holds the speaker button, the slider and the percent in figures, and the bar's own volume is not
   drawn while the view is open.
7. **Given** a phone, a touch tablet, or a tablet with a trackpad whose browser ignores volume
   changes, **When** the player is shown, **Then** there is no volume control anywhere in it.
8. **Given** the sleep timer is fading the book out, **When** the fade runs, **Then** it fades from
   the listener's chosen volume, and when playback stops or the fade ends the volume is exactly the
   one they chose; a volume change during the fade ends the timer, and the new volume stands.
9. **Given** a note is being written, **When** the listener plays the moment's three-second preview,
   **Then** it is as loud as the book.

---

### User Story 2 - Close the current book (Priority: P2)

A listener who is done for now opens the expanded player and presses «Закрити», the last item of
the row of actions. Playback stops, the place is saved, and the player leaves the screen. A short
message at the bottom says the book is closed and where it was left; it goes away by itself. The
book is still in «Продовжити слухати» at that place, and any listen control brings the player back.

**Why this priority**: it is a rare action, but without it there is no way to put the player away.

**Independent Test**: start a book, listen a little, close it from the expanded player on a phone
and on a computer; confirm the player is gone, focus is on the page's heading, the message is seen
and heard, and «Продовжити» on the book's card and page resumes from the closed place.

**Acceptance Scenarios**:

1. **Given** a book playing and the expanded player open, **When** the listener presses «Закрити»,
   **Then** playback stops at once, the player (bar and view) is gone from the screen, and no
   confirmation is asked.
2. **Given** they closed the book at chapter «Вступ», 12:05, **When** the player goes, **Then** a
   screen reader says «Книжку закрито. Місце збережено: Вступ, 12:05.», the same words appear
   briefly at the bottom of the screen, and focus is on the page's main heading.
3. **Given** the book closed, **When** they look at «Продовжити слухати» or at the book's page,
   **Then** the book is offered to continue from «Вступ», 12:05, and one press plays it from there
   with the player back on screen.
4. **Given** a sleep timer running or a way back offered, **When** the book is closed, **Then** the
   timer is off and the way back is gone; starting again begins with neither.
5. **Given** the session ended while the player stayed on screen, **When** the listener closes the
   book, **Then** the player goes the same way and the message says only «Книжку закрито.»
6. **Given** a phone at 390 pixels wide, **When** the expanded player is open, **Then** «Закрити» is
   reachable like every other action in the row, and every action keeps its whole word.
7. **Given** the book closed, **When** the page is reloaded, **Then** nothing about the closing is
   remembered: the page is as it would be after any reload.

---

### Edge Cases

- **A window too narrow for the bar to hold the volume** (between the width at which the bar drops
  its clock and speed and the width at which it has room for the volume): the volume is in the
  expanded view only. No control is ever drawn twice.
- **A computer that becomes a touch device** (a convertible laptop folded into a tablet): the control
  goes, and the book plays at full volume, so nothing silenced is left without a way back.
- **A device that stops honouring volume changes during the visit** (found when the sleep timer
  fades): the control goes for the rest of the visit.
- **The slider at 0**: the icon is the crossed speaker and the button reads «Увімкнути звук»; it
  brings back the last level above 0, or 100 percent if there never was one.
- **Closing while the recording is still loading or recovering**: the place it was asked to start
  from is saved, and the player goes.
- **Closing a finished book**: saved as finished, as today; it leaves «Продовжити слухати» as any
  finished book does, and its page offers to listen again from the beginning.
- **Closing while offline**: the place is kept on the device and sent when the connection returns,
  as every save is; the message still says the place is saved.
- **The closing message and focus**: it never covers the focused element, and pages that scroll to
  their end keep their last controls clear of it.
- **Closing on a page without a main heading**: focus goes to the main content.
- **Another book started after closing**: the closed book keeps the closed place for the rest of the
  visit, wherever it is offered.

## Requirements *(mandatory)*

### Functional Requirements

**Volume (US1)**

- **FR-001**: The player MUST offer a volume control only on a device whose primary pointer is fine
  and can hover (a computer with a mouse or a trackpad), decided by input capability and never by
  screen width.
- **FR-002**: On such a device the site MUST check that the browser honours volume changes, and MUST
  NOT offer the control where it does not, from the start or from the moment it is found out.
- **FR-003**: The control MUST be a group named «Гучність» holding a speaker button and a slider. The
  button's name MUST be the action it performs, «Вимкнути звук» or «Увімкнути звук», with no pressed
  state; its icon MUST be a speaker with waves, or a speaker with a cross when muted or at 0.
- **FR-004**: The slider MUST run from 0 to 100 percent in steps of 5, with Home and End at 0 and 100,
  and MUST say its value as words for percent («90 відсотків»).
- **FR-005**: Muting MUST keep the level and unmuting MUST restore it; moving the slider while muted
  MUST unmute at the slider's value; at 0 the button MUST restore the last level above 0, or 100.
- **FR-006**: The level and whether it is muted MUST be remembered on the device, not on the account,
  and not shared between devices, and MUST apply only where the control is offered (clarification
  3). The default MUST be 100 percent, not muted.
- **FR-007**: The volume MUST apply to the book and to a note's moment preview alike.
- **FR-008**: In the bar the control MUST sit between the elapsed time and the speed, MUST show the
  percent above the thumb only while the slider is focused or dragged, and MUST NOT be drawn while
  the expanded view is open or where the bar lacks room for it (never below the width at which the
  bar drops its clock and speed; from 960 pixels wide at the default text size, clarification 2).
- **FR-009**: In the expanded view the control MUST be a row of its own under the transport buttons
  and above the row of actions, with the percent always shown in figures.
- **FR-010**: Where the control is not offered, the site MUST leave the volume at full and change it
  nowhere except for the sleep timer's fade.
- **FR-011**: The sleep timer's fade MUST run from the chosen volume and MUST give back exactly that
  volume; a volume or mute change during the fade MUST count as the listener's action, which ends
  the timer (009 FR-022), and the new choice MUST stand.
- **FR-012**: The volume MUST have no keyboard shortcuts and no key handling outside its own
  controls.

**Closing the book (US2)**

- **FR-013**: The expanded view's row of actions MUST end with an item «Закрити» named «Закрити
  книжку», on every width and device. It MUST NOT appear in the bar. Where six equal actions cannot
  each show their whole word in one row, the row MUST become two rows of three (clarification 1).
- **FR-014**: Closing MUST ask for no confirmation.
- **FR-015**: Closing MUST stop playback, save the place at once in the same way leaving the page
  does (on the device and, for a signed-in listener, on the server), end a running sleep timer, drop
  the way back offer, stop a note preview, unload the recording, take the book off the lock screen
  and system controls, and remove the player (bar and view) until the next start in this visit.
- **FR-016**: The book MUST stay in «Продовжити слухати» with the closed place, and every listen or
  continue control (the book page, a chapter in its list, a card) MUST bring the player back as it
  does today, from that place.
- **FR-017**: For the rest of the visit, wherever the closed book's place is offered, it MUST be the
  place it was closed at, until the book is played again or the listener signs out
  (clarification 5).
- **FR-018**: After closing, focus MUST go to the page's main heading, or to the main content if the
  page has none.
- **FR-019**: Closing MUST be said once, politely: «Книжку закрито. Місце збережено: <розділ>,
  <час>.», the time as the player's clock shows it, or «Книжку закрито.» when the session has ended
  and nothing can be saved (clarification 4). The same text
  MUST appear in a short visible message at the bottom of the screen, with no controls in it, that
  goes by itself after 6 seconds (or as soon as a book starts again), never covers the focused element, and appears and goes without
  motion for a listener who prefers reduced motion.
- **FR-020**: Nothing about closing MUST be remembered beyond the visit: a reload starts as any
  reload does.

**Throughout**

- **FR-021**: Every new control MUST meet the site's accessibility bar (Constitution I): a target of
  at least 44 by 44 pixels, contrast inside the existing colour roles, operable by keyboard and
  screen reader.

### Key Entities

- **Volume choice**: a level from 0 to 100 percent in steps of 5 and whether it is muted, kept on
  the device. Applies to everything the player plays.
- **Closed place**: the book, chapter and time the player was at when closed, for the rest of the
  visit.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On a computer, any volume from 0 to 100 percent is set in one drag or in at most 20
  key presses from the slider, and muting or unmuting is one press.
- **SC-002**: A chosen volume is the one heard after a reload, in 100 percent of attempts on the same
  device.
- **SC-003**: On a phone, a touch tablet, or a device that ignores volume changes, no volume control
  is present in 100 percent of player states.
- **SC-004**: After a sleep timer fade the volume is exactly the chosen one, in every way the fade can
  end.
- **SC-005**: Closing the book takes two presses from the bar (open the view, «Закрити») and one from
  the open view, and continuing it afterwards takes one press, from the closed place to the second.
- **SC-006**: No accessibility check (target size, contrast, names, focus) changes result because of
  the new controls, at 1440, 1024 and 390 pixels wide.

## Assumptions

- "A computer" is a fine pointer that can hover; a touch laptop follows the pointer it is being used
  with, as the book cards already do.
- The canvas artboards are the visual reference; the words here decide behaviour where they differ.
- The player already does not come back by itself after a reload, so closing needs nothing stored.
- 100 percent is the loudness the browser gives today; the control only ever makes the book quieter
  than the system volume, never louder.

## Out of Scope

- Volume on phones and tablets, a volume boost above 100 percent, and per-book volume.
- Syncing the volume between devices or keeping it on the account.
- Keyboard shortcuts for the player.
- Closing the book from the bar, from the lock screen, or by a gesture such as swiping the bar away.
- Removing a book from «Продовжити слухати» (that is the library's own backlog item).
