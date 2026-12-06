# Feature Specification: Sleep Timer

**Feature Branch**: `feature/sleep-timer`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "A sleep timer in the player: listening at night, playback stops on
its own. From the design canvas (expanded player action row): a pill button with
aria-label «Таймер сну: вимкнено», aria-haspopup menu and aria-expanded, a moon icon, and the
visible label «Таймер». In 006 the player has a speed pill (native select) and a «Налаштування
програвача» gear button that opens a bottom sheet; the timer goes in that same row. Decide and
specify: the choices (suggestion: off, 15, 30, 45, 60 minutes, and «до кінця розділу»); how the
remaining time shows on the pill, with the accessible name kept in step; what happens at the end
(fade the volume over the last seconds, unless reduced motion is preferred, though volume fading
is not motion, so decide; pause and save the position as 005 pause does; announce politely);
whether the timer survives page navigation (the player does) and a reload (probably not); whether
any media-session interaction resets it; whether it is remembered on the device or always starts
off; chapter changes, the end of the book, sign-out and an expired session; menu versus bottom
sheet and its accessibility (Constitution I); testing a timer without waiting minutes. Frontend
only, no API change. Feature 008 (personal library) adds «Зберегти» to the same row on a parallel
branch."

## Design source

The design canvas «vox-lib redesign», the artboard «Розгорнутий програвач (десктоп)» and its phone
counterpart, draws the timer in the expanded player's row of actions, beside the speed pill. 006
left it out (006 FR-032) and recorded the moon icon as "not drawn in this feature". What the canvas
fixes, and this feature keeps:

| Element         | From the canvas                                                               |
| --------------- | ----------------------------------------------------------------------------- |
| Control         | a pill button in the expanded player's row of actions, visible label «Таймер» |
| Accessible name | «Таймер сну: вимкнено» while off                                              |
| Popup           | the control says it opens a menu, and whether the menu is open                |
| Icon            | a moon, stroke drawing on a 24 grid, stroke width 2, round caps and joins     |

Everything else (the choices, what the pill shows while a timer runs, what happens when it ends)
is decided by this document.

## Clarifications

### Session 2026-12-06

- Q: Does a timer of minutes keep counting while playback is paused, or only while audio plays? →
  A: Only while audio actually plays. Pausing, buffering, recovery and any stop caused by a problem
  hold the remaining time, and it counts on when playback resumes, so the stop always comes after
  the chosen amount of listening and a pause for a phone call does not use it up. It counts clock
  time, not book time, so the playback speed does not change it. (default chosen, not asked)
- Q: Is the timer chosen from a menu attached to the pill, as the canvas marks it, or from a
  bottom sheet like the player settings? → A: A menu, opening directly after the pill: six single
  choices, focus on the chosen one, arrows to move, Enter or Space to choose, which applies, closes
  the menu and returns focus to the pill in one step. The sheet suits two groups of settings that
  are changed together; a timer is one choice made once, often half asleep. (default chosen, not
  asked)
- Q: Does the volume fade before the stop for a person who asks for reduced motion, and how long
  is the fade? → A: It fades for everyone, over the last 10 seconds, because a change in loudness is
  not motion on screen and the abrupt cut is what the fade exists to avoid. Where the browser does
  not let a page set the volume, the stop happens at the same moment without a fade. (default
  chosen, not asked)
- Q: With «До кінця розділу», where does the player rest after the stop, at the end of the chapter
  just heard or at the start of the next? → A: At the start of the next chapter, paused, and that is
  the point saved, so the next play and the offer to continue on any device begin with a fresh
  chapter rather than with the closing second of the old one. The stop is announced as a timer stop,
  not as a chapter change. (default chosen, not asked)
- Q: Do actions on the lock screen, the system media controls or headphones reset, extend or
  cancel a running timer? → A: No, with one exception. Outside the fade every action behaves as on
  the page and leaves the timer as it is; only the timer's own menu changes it. During the fade,
  any player action by the person, from anywhere, means they are awake: the volume comes back at
  once, the action takes effect, the timer switches off, and «Таймер сну вимкнено.» is announced.
  (default chosen, not asked)

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Stop playing after a chosen time (Priority: P1)

A person listens in bed with the screen off. Before settling down they open the player, activate
«Таймер» and choose 30 minutes. The pill now reads «Таймер 30:00» and counts down while the book
plays. They fall asleep. Thirty minutes of listening later, playback pauses on its own, the point
they reached is saved exactly as when they press pause, and a screen reader, if one is running,
says politely that the sleep timer stopped playback. The next evening they open the book and
continue from that point. If they change their mind before the time is up, they open the timer
again and choose another time, or «Вимкнено».

**Why this priority**: It is the feature. Listening to fall asleep is one of the most common ways
audiobooks are used, and without a timer the book plays on for hours, the place is lost, and the
next session starts with hunting for it inside a chapter hours long, which is slow for anyone and
very slow with a screen reader. This story alone is a usable sleep timer.

**Independent Test**: With a book playing, open the expanded player with the keyboard alone, choose
15 minutes, let 15 minutes of playback pass (in the automated test, on a controlled clock), and
confirm that playback pauses, the position is saved, the pause is announced once, focus has not
moved, and the control reads off again. Repeat with a screen reader. Navigate to three other pages
while a timer runs and confirm the remaining time carries on.

**Acceptance Scenarios**:

1. **Given** the expanded player, **When** the person reaches the timer control, **Then** it shows
   a moon and «Таймер», a screen reader announces it as «Таймер сну: вимкнено» and as a control
   that opens a menu, collapsed.
2. **Given** the timer control, **When** the person activates it, **Then** a list of single
   choices opens directly after it: «Вимкнено», «15 хвилин», «30 хвилин», «45 хвилин», «1 година»,
   «До кінця розділу», with the current one marked as chosen and focus on it.
3. **Given** the list is open, **When** the person chooses «30 хвилин», **Then** the list closes,
   focus returns to the timer control, the control reads «Таймер 30:00», and its accessible name
   becomes «Таймер сну: ще 30 хвилин».
4. **Given** a 30-minute timer and audio playing, **When** time passes, **Then** the visible
   remaining time counts down each second, the accessible name changes at most once a minute, and
   nothing is announced.
5. **Given** a running timer, **When** the person pauses, **Then** the remaining time stops
   counting; **When** they play again, **Then** it counts on from where it stopped.
6. **Given** a running timer, **When** the remaining time reaches zero, **Then** playback pauses
   as the pause control pauses it, the position is saved as on any pause, «Таймер сну зупинив
   відтворення.» is announced once without moving focus, and the control reads «Таймер» and «Таймер
   сну: вимкнено» again.
7. **Given** a running timer, **When** the person opens the timer and chooses another time (the
   same one included), **Then** the countdown starts again from the full new time; **When** they
   choose «Вимкнено», **Then** the timer stops and playback continues.
8. **Given** a running timer, **When** the person follows links to other pages of the site,
   **Then** the timer keeps counting and still stops playback when it runs out.
9. **Given** a running timer, **When** the person moves to another chapter by any means, or the
   chapter ends and the next one starts on its own, or they start another book, **Then** the timer
   keeps counting.
10. **Given** a running timer, **When** the book finishes before it runs out, **Then** the player
    finishes the book as 005 does, the timer switches off, and only «Книжку завершено.» is
    announced.
11. **Given** a person using only a screen reader and keyboard, **When** they do everything in
    scenarios 1 to 10, **Then** every step is reachable, the control announces its name and
    whether its list is open, every choice announces whether it is chosen, and no step requires
    sight or a pointing device.

---

### User Story 2 - Stop at the end of the chapter (Priority: P2)

A person prefers to stop at a natural break rather than mid-sentence. They choose «До кінця
розділу». The pill reads «Таймер: до кінця розділу». When the chapter ends, the next chapter does
not start; the player rests at the beginning of the next chapter, paused, and that is the point
saved, so tomorrow the book continues with a fresh chapter rather than with the closing seconds of
the old one. The stop is announced like any other timer stop.

**Why this priority**: Chapters are the units a book is written in, and many listeners would
rather stop between them than at an arbitrary minute. It follows P1 because it reuses everything
P1 builds (the control, the list, the stop and its announcement) and changes only when the stop
happens.

**Independent Test**: Start a chapter, move to a point a few seconds before its end, choose «До
кінця розділу», and confirm that when the chapter ends the next chapter does not play, the player
shows the next chapter paused at its beginning, the position saved is the next chapter at its
start, the timer stop is announced and no chapter change is announced.

**Acceptance Scenarios**:

1. **Given** the timer list, **When** the person chooses «До кінця розділу», **Then** the control
   reads «Таймер: до кінця розділу» and is named «Таймер сну: до кінця розділу».
2. **Given** «До кінця розділу» is chosen, **When** the current chapter ends and the book has a
   further chapter, **Then** the further chapter is not heard, the player shows it paused at its
   beginning, its beginning is saved as the listening position, «Таймер сну зупинив відтворення.»
   is announced once and no chapter change is announced, and the timer is off.
3. **Given** «До кінця розділу» is chosen, **When** the person moves to another chapter by any
   means before the end, **Then** the timer applies to the chapter now playing.
4. **Given** «До кінця розділу» is chosen on the last chapter, **When** it ends, **Then** the book
   finishes as 005 says, only «Книжку завершено.» is announced, and the timer is off.
5. **Given** the player stopped at the end of a chapter by the timer, **When** the person plays
   again, from the page, the lock screen or headphones, **Then** the next chapter plays from its
   beginning.
6. **Given** the player stopped at the end of a chapter, **When** the person returns to the book
   page later, on this device or another, **Then** the offer to continue names the next chapter at
   its beginning.

---

### User Story 3 - A gentle stop (Priority: P3)

A person half asleep is not woken by a voice cut off mid-word. Over the last ten seconds before
any timer stop, the reading fades out, and playback pauses in silence. The next time they press
play, the book is at its normal volume. If they stir during those seconds and use any control, on
the page, the lock screen or their headphones, the volume comes straight back, the timer switches
off, and they are told so.

**Why this priority**: The stop works without it, so it is last, but an abrupt cut is exactly what
wakes a sleeping listener, and the fade is what makes the timer pleasant to rely on. It builds on
the stops of P1 and P2.

**Independent Test**: Let a timer reach its last ten seconds and confirm the loudness falls
steadily to silence before the pause, then press play and confirm full loudness. Repeat, and during
the fade press any control: confirm the loudness returns at once, the timer is off and «Таймер сну
вимкнено.» is announced.

**Acceptance Scenarios**:

1. **Given** a timer of either kind, **When** ten seconds of playing remain before its stop,
   **Then** the volume of the reading falls gradually to silence over those seconds, and playback
   then pauses.
2. **Given** playback paused by a timer after a fade, **When** the person plays again, **Then** the
   reading is at the volume it had before the fade.
3. **Given** a fade in progress, **When** the person uses any player control on the page, the lock
   screen, the system media controls or headphones, **Then** the volume returns to normal at once,
   the control does what it always does, the timer switches off, and «Таймер сну вимкнено.» is
   announced.
4. **Given** a fade in progress, **When** the person chooses another time or «Вимкнено» in the
   timer list, **Then** the volume returns to normal at once and the new choice applies, with no
   announcement beyond what the control itself says.
5. **Given** the device asks for reduced motion, **When** a timer ends, **Then** the volume still
   fades, because a change in loudness is not motion on screen.
6. **Given** a browser that does not let a page change the volume, **When** a timer ends, **Then**
   playback pauses at the same moment without a fade, and nothing else differs.

---

### Edge Cases

- **A timer chosen while nothing plays.** It is armed and shows its full time; it starts counting
  when playback starts.
- **The timer runs out while its list is open.** The list stays open, «Вимкнено» becomes the
  chosen item, and focus stays where it is.
- **The timer runs out while the expanded player is collapsed, or on another page.** It stops
  playback just the same; nothing in the compact bar shows the timer.
- **The screen is locked or the browser is in the background.** The timer still stops playback.
  A platform that suspends pages may make the stop late; the stop happens as soon as the page runs
  again, and never earlier than chosen (SC-003 bounds how late).
- **Playback stops on its own while a timer runs** (the network drops, a chapter cannot be played,
  another app takes the audio, the session ends elsewhere). Playback stops as 005 says; the timer
  holds its remaining time and counts on when playback resumes.
- **The session ends elsewhere and the person signs in again.** As above: the timer is held and
  counts on when they press play.
- **Signing out on this device.** The player is cleared as 005 says, and the timer with it.
- **A reload, a new tab or closing the tab.** The timer is gone, as the player itself is (005). A
  new visit always starts with the timer off.
- **Two tabs playing at once.** Each has its own player and its own timer; neither affects the
  other.
- **A playback speed other than 1×.** A timer of minutes counts time on the clock, not time in the
  book: 30 minutes at 2× stops after 30 minutes. «До кінця розділу» stops when the chapter ends,
  whatever the speed.
- **«До кінця розділу» with less than ten seconds of the chapter left.** The fade covers whatever
  remains.
- **Moving within the chapter while «До кінця розділу» is chosen.** The stop is still the
  chapter's end; skipping forward past the end is the person's own move to the next chapter
  (scenario 2.3), and the timer then applies to that chapter.
- **Choosing rapidly.** The last choice wins; nothing stacks.
- **The device's own volume and mute.** Never changed. Only the reading's loudness inside the page
  fades, and it is restored after the stop.
- **Forced colours, increased contrast and 320 px.** The control, its icon and its list stay
  visible and distinguishable, the chosen item is marked by more than colour, and at 320 px the
  row of actions wraps rather than scrolling sideways.
- **The lock screen and headphones.** They never show or set the timer. Their play, pause, skip and
  chapter actions behave as on the page, and outside the fade they leave the timer as it is.

## Requirements _(mandatory)_

### Functional Requirements

**The control (P1)**

- **FR-001**: The expanded player MUST offer a sleep timer control in its row of actions, with
  the speed control and the player settings button. The compact bar MUST NOT gain any timer
  element.
- **FR-002**: The control MUST show the canvas moon icon and the visible text «Таймер» while off,
  «Таймер {m:ss}» with the remaining time while a timer of minutes is set (for example «Таймер
  23:41», and «Таймер 1:00:00» for the hour), and «Таймер: до кінця розділу» while the chapter
  choice is set.
- **FR-003**: The control's accessible name MUST be «Таймер сну: вимкнено» while off, «Таймер сну:
  ще {N} {хвилин}» while a timer of minutes is set, where N is the remaining whole minutes rounded
  up and the noun takes the form N asks for («ще 1 хвилина», «ще 24 хвилини», «ще 30 хвилин»),
  «Таймер сну: менше хвилини» in its last minute, and «Таймер сну: до кінця розділу» for the chapter
  choice. The name MUST change at most once a minute while counting.
- **FR-004**: The control MUST tell assistive technology that it opens a menu and whether the menu
  is open.
- **FR-005**: Activating the control MUST open, directly after it, a list of exactly six single
  choices in this order: «Вимкнено», «15 хвилин», «30 хвилин», «45 хвилин», «1 година», «До кінця
  розділу». The current choice MUST be marked as chosen, to assistive technology and visibly by
  more than colour.
- **FR-006**: Choosing an item MUST apply it at once, close the list and return focus to the
  control. Choosing a time MUST start the countdown from the full time, also when that time was
  already chosen; choosing «Вимкнено» MUST switch the timer off.
- **FR-007**: The list MUST be operable by keyboard alone: it opens with Enter, Space or either
  arrow key on the control, with focus on the chosen item; the up and down arrows move between items,
  wrapping at the ends; Home and End reach the first and last; Enter and Space choose; Escape
  closes it and returns focus to the control without changing the choice; Tab closes it and moves
  on. A pointer press outside it closes it.
- **FR-008**: Escape inside the timer list MUST close only the list, never the expanded player
  behind it.

**Counting and stopping (P1)**

- **FR-009**: A timer of minutes MUST count only while audio is actually playing: it MUST hold its
  remaining time while playback is paused, loading, recovering or stopped by any problem, and count
  on when playback resumes. It MUST count time on the clock, independent of the playback speed.
- **FR-010**: When a timer of minutes runs out, playback MUST pause exactly as the pause control
  pauses it, including saving the listening position as 005 saves on pause, and the timer MUST
  switch off.
- **FR-011**: A timer of minutes MUST keep counting through chapter changes of every kind, through
  starting another book, and through navigation between pages of the site in the same tab.
- **FR-012**: When the book finishes while a timer is set, the book MUST finish as 005 says, and the
  timer MUST switch off without an announcement of its own.
- **FR-013**: Apart from signing out (FR-015) and actions during the fade (FR-022), no action on
  the page, the lock screen, the system media controls or headphones MUST reset, extend or switch
  off a timer; only a choice in the timer list does. Pausing holds a timer of minutes (FR-009) and
  does not cancel it.
- **FR-014**: The timer MUST start switched off on every visit, MUST NOT be remembered on the
  device or the account, and MUST NOT survive a reload or carry over to another tab.
- **FR-015**: Signing out on this device MUST switch the timer off along with clearing the player.
  A session that ends elsewhere stops playback as 005 says, and the timer MUST then hold as for
  any stop (FR-009).

**End of chapter (P2)**

- **FR-016**: With «До кінця розділу» chosen, when the chapter playing ends and the book has a
  further chapter, the further chapter MUST NOT be heard. The player MUST hold the further chapter
  at its beginning, paused, and that point MUST be saved as the listening position, as 005 saves a
  chapter change. The timer MUST then switch off.
- **FR-017**: «До кінця розділу» MUST apply to whichever chapter is playing: when the person moves
  to another chapter before the end, the stop is at the end of that chapter.
- **FR-018**: With «До кінця розділу» chosen on the last chapter, its end MUST finish the book as
  005 says (FR-012).

**The fade (P3)**

- **FR-019**: Over the last 10 seconds of playing before any timer stop, the reading's volume MUST
  fall gradually and steadily to silence, and playback MUST pause at the end of those seconds. A
  timer of minutes counts those seconds under FR-009; for «До кінця розділу» they are the last 10
  seconds of real time before the chapter ends at the current speed.
- **FR-020**: The fade MUST happen whether or not the device asks for reduced motion.
- **FR-021**: After a timer stop, the volume MUST be back where it was before the fade, so the next
  play is at normal volume. The fade MUST NOT change the device's own volume or mute.
- **FR-022**: During a fade, any player action by the person (play, pause, skip, seek, previous or
  next chapter, starting a chapter, changing speed), from the page, the lock screen, the system
  media controls or headphones, MUST restore the volume at once, take its usual effect, and switch
  the timer off. A choice in the timer list during a fade MUST restore the volume and apply the
  choice.
- **FR-023**: Where the browser does not let a page change the volume, a timer MUST stop playback
  at the same moment without a fade.

**Announcements and accessibility**

- **FR-024**: The player MUST announce, politely and without moving focus, exactly two new things:
  «Таймер сну зупинив відтворення.» when a timer stops playback (FR-010, FR-016), and «Таймер сну
  вимкнено.» when an action during a fade switches the timer off (FR-022). Choosing a time, the
  chapter or «Вимкнено» MUST NOT be announced, because the control's own name says it; the
  remaining time MUST never be announced. At the end of the book only 005's «Книжку завершено.» is
  announced (FR-012), and a timer stop at the end of a chapter announces no chapter change.
- **FR-025**: Nothing in this feature MUST move focus on its own: not when a timer stops playback,
  not during a fade, not when the timer switches off. Focus moves only into the list when the
  person opens it and back to the control when they close it or choose.
- **FR-026**: The control and its list MUST meet the site's contrast, target size, forced colours,
  increased contrast, reduced motion and 320 pixel width obligations, as every player control
  does, with no animation in either.
- **FR-027**: All new interface text MUST be in Ukrainian.

**Scope**

- **FR-028**: This feature MUST NOT change the API, store anything on the server, or send anything
  to it beyond the listening position saves 005 already makes.
- **FR-029**: 006 FR-032 MUST be read as amended: the sleep timer is now rendered. Every other
  element FR-032 excludes stays excluded by this feature.

### Key Entities

- **Sleep timer**: one per player, so one per tab, never stored. Either off; or a timer of minutes
  (15, 30, 45 or 60) with its remaining time, counting only while audio plays; or the chapter
  choice, which has no time of its own and ends with the chapter playing. Switches off when it
  stops playback, when the book finishes, on sign-out, and when an action interrupts its fade.
- **Fade**: the last 10 seconds of playing before a timer stop, during which the reading's volume
  falls to silence. Not stored; the volume before it is restored after the stop.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: From the timer control, a keyboard user sets any of the six choices in at most five
  keystrokes, and focus ends on the control.
- **SC-002**: With a 15-minute timer and audio playing in a desktop browser, playback pauses no
  earlier than 15 minutes and no later than 1 second after 15 minutes of playing, and the saved
  position is within 1 second of where the audio stopped, in 100% of automated runs.
- **SC-003**: On iOS Safari and Android Chrome with the screen locked, a 15-minute timer stops
  playback no later than 1 minute after it is due, in a manual pass on real devices.
- **SC-004**: With «До кінця розділу» chosen, no audio of the following chapter is heard in 100% of
  attempts, and the offer to continue on the book page then names the following chapter at its
  beginning.
- **SC-005**: In 100% of timer stops after a fade, the next play is at the same volume as before
  the fade.
- **SC-006**: While a timer runs, a screen reader hears nothing from the player apart from 005's
  announcements and the two of FR-024; the automated accessibility checks report zero critical
  and zero serious violations with the timer list open and closed; and the manual screen reader
  pass (VoiceOver on iOS, TalkBack on Android) completes every acceptance scenario of User Stories
  1 and 2 without sight.
- **SC-007**: After navigating through ten pages of the site while a timer runs, the remaining time
  differs from an uninterrupted countdown by no more than 1 second.

## Assumptions

- **Frontend only.** No API change, no new endpoint, no stored preference. The timer lives in the
  player in the tab, like the player itself (005). Pausing saves the position through 005's
  existing saves.
- **Not remembered.** A timer is a decision for one night. Remembering it on the device would arm a
  timer the person did not set today and stop a book they meant to hear through, which is worse
  than choosing it again. Speed and skip intervals are remembered because they are preferences;
  the timer is not.
- **Counts listening, not the clock on the wall.** A timer of minutes counts time while audio
  plays, so a pause for a phone call does not use it up, and the stop always comes after the chosen
  amount of listening.
- **Fade length is 10 seconds.** Long enough to be gentle, short enough not to lose more than a
  sentence; the stop's position is saved at the point audio actually paused, so nothing faded out
  is lost from the place.
- **The fade is not motion.** Reduced motion concerns movement on screen; a change of loudness is
  not one, and leaving it out for people who ask for reduced motion would give them the abrupt stop
  the fade exists to avoid.
- **No timer in the compact bar.** The canvas draws the timer in the expanded player only, and the
  bar has one fixed height and no room at 320 px. A person checks or changes the timer by
  expanding the player.
- **The lock screen does not know the timer.** The media session has no way to show or set one.
  Lock-screen and headphone actions act as on the page; they interrupt the timer only during its
  fade, where an action means the person is awake.
- **Background limits are the platform's.** A locked phone may run the page's scripts less often;
  the stop is due by listening time and happens at the first chance after it is due, never before.
- **The order of the row.** The row reads speed, player settings, then the timer. Feature 008 adds
  «Зберегти» to the same row on a parallel branch; whichever merges second places its control
  after the other's (see the plan).
- **The development catalogue is enough.** «Стратегія і тактика лідерства» has eight chapters with
  real durations, which covers the chapter choice, chapter changes and the end of the book.

## Out of Scope

- Durations other than the five offered, and entering a custom one.
- Extending a timer by a gesture (such as shaking the phone), or by any action outside the fade.
- Showing or setting the timer on the lock screen or the system media controls.
- Remembering the last timer, or synchronising it across devices or tabs.
- A wake-up alarm, or starting playback at a time.
- An «until the end of the book» choice: letting the book play is the same thing.
