# Feature Specification: The Phone Player as a Sheet

**Feature Branch**: `feature/player-sheet`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: the owner's report of 2026-12-21 (in Ukrainian originally), from an iPhone in
Google Chrome, and the decisions taken with the owner the same day. "On the phone the expanded player
folds by a swipe down, but it is jerky, and it only starts on «Згорнути», on the cover, or on the
title and the controls; beside the cover nothing happens. Below the controls the tabs «Розділи»,
«Нотатки», «Історія» show literally one row, and there is no way to pull them up to see more. I want
it to work the way Uklon's or Apple Maps' panels do: the interface understands what I want; if I
start working with the list, the list takes the screen and the cover gives way; it must be smooth
and obvious to the listener."

## Why

- **The fold is jerky.** A finger that pulls the expanded player down is followed, but when it lets
  go the player jumps back to the top of the screen and only then slides down at a fixed pace, as
  if the swipe had not happened. The speed and the place of the release are thrown away.
- **The fold starts only on a few things.** Only «Згорнути», the cover image, the chapter's title and
  the book's line start it. A finger on the empty space beside the cover, the most natural place to
  grab, does nothing, so the gesture feels broken.
- **The list is a slit.** On the owner's phone (an iPhone in Chrome, whose visible screen is about 390
  by 664 points once the browser's bars are drawn) the tabs and one chapter row are all there is room
  for under the controls, and nothing can be pulled up to see more. Notes and history, which are
  longer, are read through the same slit.
- **The tools that would make it smooth were never used.** The swipe was built as a hand-written
  drag that the browser's own scrolling competes with, and the phone browser the owner uses ignores
  the rule that was meant to stop that competition. Every phone already knows how to follow a finger,
  carry its speed and settle on a resting place: that is what scrolling does.

## Clarifications

### Session 2026-12-21

Answered by the planning agent on the owner's behalf (the owner was not available), after the
owner's decisions that are written into the requirements directly. Measurements were taken on the
current site in Chromium on 2026-12-21 (research.md R1).

- Q: What is the control that moves between «Плеєр» and «Список», and where does it sit? → A: One
  toggle button, icon only, 44 by 44, at the right end of the player's top row, named «Список на весь
  екран» with a pressed state (pressed at «Список»); its arrow points up at «Плеєр» and down at
  «Список». The top row holds the grabber, «Згорнути» and the button at «Плеєр», and the compact row's
  cover, titles, play or pause and the same button at «Список». Reason: the owner asked for a control
  with a name and a state; one element that never moves and keeps its name is a toggle (APG button
  pattern), where two buttons that each exist in one place would be actions with no state. It cannot
  join the tab row: at 320 wide each tab is 79 points, and a 44 point button would leave 69, less than
  «Нотатки» with its count needs. Icon only like the bar's «Розгорнути програвач»; the name is the
  label (FR-011).
- Q: At «Список», may a keyboard or screen reader still reach the cover, the slider, the transport
  and the row of actions that went under the compact row? → A: No: they are out of reach until
  «Плеєр», and the compact row's play button is out of reach at «Плеєр», so one play button is
  reachable at a time; focus that was in the part going out of reach moves to the list button.
  Reason: a control under an opaque row is invisible, and reaching it would scroll the player back
  under the finger; the list button is in both resting places, so focus is never lost (FR-014,
  FR-015).
- Q: How many rows of the list must show at «Плеєр», on which screens? → A: At 390 by 844 the tabs,
  two whole rows and part of a third; at 390 by 664 (the owner's iPhone in Chrome) and at 375 by 667
  the tabs and one whole row, as 018 set. The cover gives way first, down to its least size, and the
  panel's header spacing tightens on a phone. Reason: measured on the current site at 390 by 664 the
  cover is already at its 80 point floor and the list shows exactly one row; a second row there would
  cost the cover or the row of actions, both of which the owner kept. On such a screen «Список» is what
  shows the list, one push away (FR-003, SC-002).
- Q: Where exactly does a release stop folding and start settling back? → A: Where the phone's own
  scroll snapping puts it: a slow release goes to the nearer resting place (the line is half of the
  screen), and a flick goes in its direction. The spec names no other threshold and the tests use only
  clear cases (a slow 70 point pull settles back, a slow pull past half folds, a fast short flick
  folds). Reason: the release is the platform's physics by the owner's decision, which is what makes
  it feel like every other sheet on that phone; a site threshold on top would fight it (US1, FR-009).
- Q: Can a mouse wheel or a trackpad fold the player on a narrow window? → A: No. The fold area
  exists only where the main pointer is a finger; with a mouse on a window under 60em wide the wheel
  moves between «Плеєр» and «Список» and stops there. Reason: a wheel turned up to reach the top of
  the list must never close the player; a finger pulling down past the top is a deliberate gesture,
  a wheel is not (FR-010).

A second pass (same day, same authority):

- Q: With motion turned off (reduced motion, more contrast, forced colours), does the player still
  follow the finger and settle? → A: Yes. The finger's own pull is the listener's direct movement and
  the settling is the phone's scrolling, which reduced motion has never stopped anywhere on the site;
  what this feature adds of its own (the cover shrinking, the compact row fading, the button's glide)
  is off, and the button and the intents change the resting place at once. Reason: 019's switch turns
  off motion the site makes; stopping a scroll from following the finger would make the list unusable
  rather than calm, and iOS keeps its own sheets following the finger under Reduce Motion (FR-018,
  FR-019).
- Q: Which actions count as "working with the list" and move the player to «Список» by themselves?
  → A: A pointer or finger press on any tab, and keyboard focus entering the list's content. Not the
  arrow keys among the tabs, not a press on a chapter, a note or a history entry, and nothing at
  «Список» moves the player back by itself. Reason: a press on «Нотатки» says the listener wants to
  read notes, and the notes need the screen; a keyboard user who tabs into the rows would otherwise
  push focus off the bottom edge. Choosing a chapter is listening, not reading, so the player stays
  where it is (FR-013).
- Q: Where is the playing chapter at «Плеєр», now that the list area is taller than what shows? → A:
  When the player opens, the list is scrolled so the playing chapter is its first row (or as near as
  the list's end allows), so it is in the rows that show; when the chapter changes, it is kept in view
  as 018 does. Reason: 018 centred the row in the list's box, and at «Плеєр» most of that box is below
  the screen (FR-007).
- Q: What does the compact row's time say, and is it read? → A: The elapsed time in the chapter,
  updated every second, after the chapter's title, hidden from assistive technology as the bar's clock
  is; the slider says the position in words. Reason: a text that changes every second would be read
  again and again; the same choice was made for the bar (FR-004).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Fold the player with a swipe down, smoothly, from anywhere at the top (Priority: P1)

A listener on a phone has the expanded player open. They put a finger anywhere in its upper part,
on the cover, beside it, on the title, between the controls, and pull down. The player follows the
finger exactly. When they let go it carries on from that place and at that speed: a short slow pull
settles back up, a long pull or a quick flick carries the player down off the screen, and the bar
comes back at the bottom. Nothing jumps.

**Why this priority**: it is the defect the owner reported first, and a gesture that jumps or ignores
the finger is worse than none.

**Independent Test**: on a phone-sized screen with touch, open the expanded player; pull down from the
cover, from the empty space beside the cover, from the title, from between the transport buttons and
from the row of actions; release slowly near the top and quickly from the middle; watch where the
player is after every frame of the release.

**Acceptance Scenarios**:

1. **Given** the expanded player open at «Плеєр», **When** the listener presses on the empty space
   beside the cover and pulls down 120 points, **Then** the player has moved down with the finger,
   one point for one point once past the few points the phone holds back to tell a drag from a tap
   (SC-001), while the finger is still down.
2. **Given** the same pull, **When** the finger lets go slowly before half of the screen,
   **Then** the player settles back to the top and stays open.
3. **Given** a slow pull past half of the screen, or a quick flick of any length (where the line falls is the phone's own, clarification 4), **When** the finger
   lets go, **Then** the player continues down from where it was, never moving up first, leaves the
   screen, and the bar is back with its «Розгорнути програвач» button.
4. **Given** a pull that starts on the position slider or on the volume control, **When** the finger
   moves down, **Then** the slider does what it does today and the player does not move.
5. **Given** a sheet (speed, timer, step, note) open over the player, **When** the listener pulls
   down inside the sheet, **Then** the player does not move.
6. **Given** reduced motion, more contrast or forced colours asked for, **When** the listener pulls
   down and lets go, **Then** the fold still follows the finger and completes, with no added effect
   that moves anything on its own (clarification 6).

---

### User Story 2 - Pull the list up to see it whole, and back down (Priority: P1)

The expanded player has two resting places on a phone. At «Плеєр» it looks as it does today: the
cover, the chapter's title and the book, the slider and the transport, the row of actions, and at
the bottom the tabs with the first rows of the list. The listener pushes the list up and the player
moves to «Список»: the tabs and the list take the whole screen, the cover and the controls slide away
under a compact row at the top that keeps a small cover, the book's title, the chapter and the time,
and play or pause. The list then scrolls by itself under that row. Pulling down with the list at its
start brings the player back to «Плеєр»; pulling down again folds it into the bar.

**Why this priority**: it is the second defect the owner reported, and it is what makes the notes and
the history readable on a phone at all.

**Independent Test**: on a phone-sized screen with touch, a book of eight chapters and a few notes, open
the expanded player; push the list up from the visible rows; check what is on screen; scroll the
list; pull down at the list's start; pull down again.

**Acceptance Scenarios**:

1. **Given** the expanded player just opened on a phone, **When** the listener looks at it, **Then** it
   is at «Плеєр», the «Розділи» tab is selected, the tabs are on screen and at least the rows
   clarification 3 names are whole, and the playing chapter is among them.
2. **Given** «Плеєр», **When** the listener pushes up on the list's visible rows, **Then** the whole
   player moves up with the finger (the list itself does not scroll first), and on release it settles
   at «Список» or back at «Плеєр» by the same rule as the fold.
3. **Given** «Список», **When** the listener looks at it, **Then** the compact row is at the top with
   the small cover, the book's title, the chapter and the elapsed time, and play or pause; under it
   the tabs; under them the list fills the rest of the screen to the bottom edge.
4. **Given** «Список» with more rows than fit, **When** the listener pushes the list up, **Then** the
   list scrolls under the compact row and the tabs, which stay where they are.
5. **Given** «Список» with the list scrolled down, **When** the listener pulls down, **Then** the list
   scrolls back towards its start and stops there; only a pull that starts with the list at its start
   moves the player back to «Плеєр».
6. **Given** «Список», **When** the listener presses play or pause in the compact row, **Then** the
   book pauses or plays as with any other play button, and the player stays at «Список».
7. **Given** «Список», **When** the listener presses a chapter, a note's moment or a history entry,
   **Then** it does what it does today, and the player stays at «Список» unless the press leads to
   another page.
8. **Given** a pull or push between the two resting places, with motion allowed, **When** the player
   moves, **Then** the cover shrinks and fades as it goes under the compact row and the compact row
   fades in, in step with the finger. With motion turned off the compact row simply appears at
   «Список» and the cover slides away unchanged.

---

### User Story 3 - The same two places without the gesture (Priority: P1)

A listener who does not swipe (a keyboard, VoiceOver or TalkBack, a switch, a mouse on a narrow
window) moves between «Плеєр» and «Список» with one visible button that says what it does and
whether the list is on the whole screen. The player also follows what the listener is doing: pressing
a tab, or moving keyboard focus into the list, brings the list to the whole screen.

**Why this priority**: Constitution I. The gesture is a convenience; nothing may depend on it.

**Independent Test**: open the expanded player on a phone-sized screen with a keyboard only, then with
a screen reader; reach the list button, press it, read the page, press it again; Tab into the list;
press a tab with a finger; check focus and what is announced each time.

**Acceptance Scenarios**:

1. **Given** «Плеєр», **When** a screen reader reaches the list button, **Then** it hears «Список на
   весь екран, кнопка-перемикач, не натиснуто» (or the platform's wording of a toggle that is off).
2. **Given** «Плеєр», **When** the listener presses the list button by any means, **Then** the player
   moves to «Список» (at once where motion is turned off), focus stays on the button, and the button
   now reports itself pressed.
3. **Given** «Список», **When** the listener presses the list button, **Then** the player moves back
   to «Плеєр», focus stays on the button, and it reports itself not pressed.
4. **Given** «Плеєр», **When** the listener presses «Нотатки» with a finger or a mouse, **Then** the
   notes are selected and the player moves to «Список».
5. **Given** «Плеєр», **When** a keyboard user tabs from the tabs into the list, **Then** the player
   moves to «Список» and the focused row is on screen with its focus ring.
6. **Given** «Список», **When** a keyboard user or a screen reader moves through the player, **Then**
   they meet the compact row, the list button, the tabs and the list, and nothing that is hidden under
   the compact row.
7. **Given** «Плеєр», **When** they move through the player, **Then** they meet everything they meet
   today, in today's order, and not the compact row's play button.
8. **Given** either resting place, **When** the listener presses Escape with focus in the player,
   **Then** the player folds into the bar as today.

---

### Edge Cases

- **A short pull at the very top of «Плеєр» followed by a push up before releasing.** The player
  follows the finger both ways; the release decides by the final speed and place.
- **The fold during the player's own rising (019).** A pull that starts while the player is still
  rising follows the finger from where it is; nothing waits.
- **Rotation, or the browser's bars appearing or hiding.** The player stays at the resting place it
  was at, re-measured to the new screen.
- **Resizing across 60em wide, or below 30em tall, with the player open.** From 60em the player is
  the two or three column layout of 018 with no resting places; below 30em tall it is in the page's
  flow as today. Coming back below 60em, it opens at «Плеєр».
- **A list shorter than the screen** (a book with two chapters, no notes). «Список» still exists: the
  list area takes the whole height under the compact row and the tabs, with empty space at its end.
- **The listener signed out** (no tabs, the chapter list only). The resting places, the button and
  the gestures are the same; the list is the chapter list.
- **Focus inside the part that goes under the compact row** (a finger moves to «Список» while a
  keyboard user had focus on the slider). Focus moves to the list button, never to nothing.
- **Focus on the compact row's play button when the player returns to «Плеєр».** Focus moves to the
  list button.
- **A tap, not a drag.** Taps act as today on every control; a tap never moves the player between
  resting places by itself, except the list button and the tabs (US3).
- **Two fingers.** A pinch is the browser's, as today; it never folds the player.
- **A mouse on a narrow window** (under 60em wide on a computer). The wheel moves between «Плеєр» and
  «Список» as it scrolls anything; the wheel never folds the player (clarification 5).
- **A sheet opened from the row of actions while at «Плеєр».** Unchanged: it opens over the player.
- **The playing chapter changes while at «Список».** The list keeps the playing row in view as it does
  today, without moving the player between resting places.
- **The book is closed, the session ends, or a link is followed while at «Список».** The player goes
  as today (018, 019); it opens next time at «Плеєр».

## Requirements *(mandatory)*

### Functional Requirements

**Where this applies**

- **FR-001**: Everything in this feature applies only where the expanded player is one column and
  covers the screen: narrower than 60em and taller than 30em. From 60em wide (two and three columns)
  and below 30em tall (in the page's flow) the player MUST look and behave exactly as it does before
  this feature.

**The two resting places (US2)**

- **FR-002**: The expanded player MUST have two resting places, «Плеєр» and «Список», and MUST always
  open at «Плеєр» with «Розділи» selected.
- **FR-003**: At «Плеєр» the player MUST show, top to bottom: the grabber, «Згорнути» and the list
  button on one row, the cover, the chapter's title, the book and its author, the position slider and
  its times, the transport, the row of actions, and the panel's tabs with the first rows of the list.
  The cover MUST give way first when height is short, down to its least size; the rows of the list
  that show are those clarification 3 sets.
- **FR-004**: At «Список» the player MUST show, top to bottom: the compact row, then the tabs (with
  the list button on the compact row), then the list running to the bottom edge of the screen. The
  compact row MUST hold the book's small cover, the book's title, the chapter's title with the elapsed
  time (hidden from assistive technology, clarification 9), play or pause, and the list button, on an
  opaque surface.
- **FR-005**: Between the two resting places, and only there, the list MUST NOT scroll by itself: a
  push on the list at «Плеєр» MUST move the whole player. At «Список» the list MUST scroll by itself
  under the compact row and the tabs, which stay in place. A pull down at «Список» MUST first scroll
  the list back to its start; only a pull that begins with the list at its start MUST move the player
  to «Плеєр».
- **FR-006**: A fast pull down from deep in the list, or a fast push up from «Плеєр», MUST stop at the
  next resting place and never pass two in one movement: from «Список» a pull ends at «Плеєр», never
  folded.
- **FR-007**: When the player opens, the list MUST be scrolled so the playing chapter is its first row
  (or as near as the list's end allows), so it is among the rows shown at «Плеєр»; as the chapter
  changes it MUST be kept in view at either resting place, without moving the player between resting
  places (018 FR-011, adjusted; clarification 8).

**The fold (US1)**

- **FR-008**: At «Плеєр», a finger pulling down MUST move the whole player with it, one point for one
  point, wherever the finger started in the player, except on a slider, inside an open sheet or
  dialog, or inside a list that can still scroll towards its start.
- **FR-009**: On release the player MUST continue from the place and speed of the release: it MUST
  either settle back at «Плеєр» or continue down and fold into the bar. It MUST never move back
  towards the top before folding, and never jump. The fold that follows MUST be the same fold as
  «Згорнути»: the bar comes back as it does today, focus goes where a fold by «Згорнути» sends it, and
  the page behind is reachable from that moment.
- **FR-010**: The fold by gesture MUST exist only on a device whose main pointer is a finger. A mouse
  wheel or a trackpad MUST NOT fold the player (clarification 5).

**Without the gesture (US3)**

- **FR-011**: The player MUST offer one button that moves between «Плеєр» and «Список», shown at both
  resting places in the same place on the top row, at least 44 by 44 points, named «Список на весь
  екран» and reporting its state as a toggle: not pressed at «Плеєр», pressed at «Список». Its drawn
  sign MUST change with the state, and MUST stay visible under forced colours (clarification 1).
- **FR-012**: Pressing the button MUST move the player to the other resting place, with motion where
  motion is allowed and at once where it is not (019 FR-001), and MUST leave focus on the button.
- **FR-013**: At «Плеєр» a press on a tab by a pointer or a finger MUST select it and move the player to
  «Список». Keyboard focus that enters the list (its rows, its buttons, its links) at «Плеєр» MUST move
  the player to «Список». Arrow keys among the tabs MUST NOT move the player, and nothing MUST move it
  back from «Список» by itself (clarification 7).
- **FR-014**: At «Список» the cover, the title, the slider, the transport, the volume and the row of
  actions are under the compact row and MUST be out of reach of keyboard, pointer and screen reader
  until the player is back at «Плеєр». At «Плеєр» the compact row's play button MUST be out of reach
  (clarification 2).
  At no time MUST two play buttons be reachable at once.
- **FR-015**: When a resting place changes while focus is inside the part that goes out of reach, focus
  MUST move to the list button, without scrolling anything.
- **FR-016**: Escape with focus in the player MUST fold it from either resting place, as today. Every
  way the player opens or folds today (018, 019) MUST keep working and keep sending focus where it
  does.

**Motion and the off switch**

- **FR-017**: The movement between resting places and the fold that follows a finger MUST be the
  phone's own scrolling, so the finger, its speed and the settling are the platform's. Nothing in
  this feature MUST hold back a press, an announcement or a focus move (019 FR-002).
- **FR-018**: With motion allowed, the cover shrinking and fading as it goes under the compact row,
  and the compact row fading in, MUST follow the player's position between the two resting places
  (not a clock). This is decoration (Constitution I): it MUST carry no information the resting places
  do not, MUST be hidden from assistive technology, MUST be absent under reduced motion, more contrast
  and forced colours, and MUST be absent where the browser cannot tie an effect to scrolling, where the
  cover simply slides away and the compact row appears at «Список».
- **FR-019**: With motion turned off (019's one switch), the button and the intents of FR-013 MUST
  change the resting place at once. A finger's own pull is still followed and still settles (clarification
  6).

**Throughout**

- **FR-020**: Every text and control in the compact row MUST meet the site's contrast floors on an
  opaque surface, measured by the automated checks; every control at least 44 by 44 points; names that
  begin with their visible words where they have words.
- **FR-021**: The phone's sheet MUST NOT change the bar, the sheets of the row of actions, the closing
  message, or anything in the player from 60em wide.
- **FR-022**: Nothing about the resting place MUST be remembered beyond the open player.

### Key Entities

- **Resting place (detent)**: «Плеєр» or «Список», the place the expanded player settles at on a phone;
  it decides what is in reach, the list button's state and what the screen shows. Not stored.
- **The head**: the player's top row at both resting places. At «Список» it is **the compact row**: small cover, book, chapter and time, play or pause, the
  list button. At «Плеєр» it holds the grabber, «Згорнути» and the list button.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: During a pull down at «Плеєр» that starts anywhere in the player outside the exceptions of
  FR-008, once the finger has passed the few points the phone holds back to tell a drag from a tap (at
  most 16), the player's travel differs from the finger's by no more than 2 points in 100 percent of
  sampled frames; and in 100 percent of releases that fold, no sampled frame after the release has the
  player higher than the frame before it.
- **SC-002**: At 390 by 844 the tabs and at least two whole rows of the list show at «Плеєр»; at 390 by
  664 and 375 by 667 the tabs and at least one whole row (clarification 3).
- **SC-003**: At «Список», at 390 by 844, 390 by 664, 375 by 667 and 320 by 568, the list area runs from
  under the tabs to the bottom edge of the screen, and a list of twenty rows can be scrolled to its
  last row with the compact row and the tabs still on screen.
- **SC-004**: Moving between «Плеєр» and «Список» takes one press of one button from either, by pointer,
  keyboard and screen reader, in 100 percent of attempts, and the button reports the new state.
- **SC-005**: Folding takes one swipe from «Плеєр», and two from «Список», and never fewer from
  «Список».
- **SC-006**: From 60em wide and below 30em tall, the player's layout, every box's position and every
  automated check give the same results as before the feature at 1024, 1280 and 1440 wide.
- **SC-007**: No accessibility check (names, focus order, target size, contrast, forced colours, more
  contrast, reduced motion) changes result for the worse on any page with the player, at 1440, 1024
  and 390 wide.

## Assumptions

- "A phone" is the one-column player: narrower than 60em and at least 30em tall (018's layout band).
  A small tablet upright falls in it too, and gets the same resting places.
- The owner's iPhone runs a recent iOS, on which Chrome uses the same engine as Safari; the support
  verdicts in research.md are for that engine. Older phones keep a working player: where an effect is
  missing, the player still moves and settles, only without the decoration.
- The rows of the list, notes and history keep their current height and contents; only where the list
  sits changes.
- The bar, its toggle, the full player's rising and folding (019), the closing message and the sheets
  are unchanged.
- At 320 by 568 the controls alone are taller than the screen, so at «Плеєр» the tabs are below the
  bottom edge, as the list is today; the player can be pushed up past the row of actions to «Список».
- The browser suite cannot drive Safari or Chrome on iOS here; the owner checks the gesture on an
  iPhone after merge (quickstart.md lists what to try).

## Out of Scope

- Any change from 60em wide or below 30em tall.
- A third resting place (a half-height list), resizing the cover by the listener, or remembering the
  resting place.
- A gesture or animation library of any kind (019 R1).
- Changing what the tabs hold, the row of actions, or the bar.
- Haptic feedback.
