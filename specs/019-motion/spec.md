# Feature Specification: Motion

**Feature Branch**: `feature/motion`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: the owner's request (2026-12-10, in Ukrainian originally). "All
transitions on the site, screen changes, buttons, jumps and so on must change smoothly, not
instantly. For example the full player should not appear at once but slide up from the bottom."
With it, the owner's list of what that means: the full player slides up and back down, and the bar
comes back after it; the player's sheets and the site's menus come and go smoothly; moving between
pages cross-fades; a history entry has a calm hover and leads to its chapter with a smooth scroll
and a highlight that fades in, holds and fades out; the skip buttons' «+10» and «−10» are readable;
buttons, tabs, chips and the dock change state smoothly, and the message after closing a book slides
in and out. Short and snappy, nothing may slow down using the site, and reduced motion turns
movement off.

## Why

Today almost everything on the site changes in a single frame. The full player covers the page at
once and vanishes at once, a sheet is there and then not there, a page is replaced by the next with
no sign that anything happened, and a button's hover colour switches on and off. Each change is
correct, but nothing shows where the new thing came from or where the old one went, so a listener
who looked away for a moment has to work out what changed. The owner finds it abrupt and cheap.

Motion that says where something came from and where it went answers that question for the eye
without a word. It has to stay out of the way of everyone else: the people this library is for use
screen readers, keyboards, forced colours and high contrast, and some get sick from movement on a
screen. For them nothing may move, nothing may wait, and nothing may be in a different state from
what they are told.

Two places are not about polish but about being understood. The «+10» a skip press shows is gone in
0.6 seconds, before most people can read it. And arriving at a chapter from the history marks the
row with a thin bar that stays, which is easy to miss on a long list; the owner wants the arrival to
draw the eye, once, and then leave the list as it was.

## Clarifications

### Session 2026-12-10

Answered by the planning agent on the owner's behalf (the owner was not available), after the
owner's decisions that are written into the requirements directly.

- Q: When the device asks for less motion, does everything become instant, or do fades stay while
  movement goes? And do forced colours and more contrast turn motion off too? → A: Everything this
  feature adds becomes instant, under reduced motion, forced colours and more contrast alike.
  Reason: the constitution already requires decoration to stop in all three modes; "instant" is one
  rule with no exceptions to remember, and it keeps the accessibility suite from ever measuring an
  element half faded, which would make its contrast results meaningless (FR-001, FR-011).
- Q: The owner said the bar comes back "after the full player has gone", but focus often returns to
  the bar at the moment of collapse; does the bar wait, hidden, for the exit to end? → A: No. The bar
  comes back as the full player starts to leave, drawn above the leaving view, fading and rising into
  place, so it is seen arriving as the player goes down. Reason: a focused control that is invisible
  for a third of a second breaks the rule that motion never hides focus, and moving focus after the
  exit breaks the rule that motion never delays it; drawing the bar above the leaving view keeps both
  and still reads as "the player went down into the bar" (FR-002, FR-005, FR-013).
- Q: Three quick presses of «+10»: three times «+10», or a count to «+30»? → A: A count: each press
  while the confirmation is showing restarts it with the run's sum, and the sum starts over once it
  has gone. Reason: the owner asked that the feedback be correct when pressed repeatedly, and the
  sum is the one number that tells the listener how far they actually went; three identical «+10»s
  restarting in place read as one press, which is the listener's mistake the feedback exists to
  prevent. It is the pattern people know from video players (FR-022).
- Q: With motion allowed, does anything of 016's arrival mark stay after the light has faded? → A:
  No: the row returns to its own look, and focus, which has been on the row from the moment of
  arrival, is what keeps the place. With motion off the still mark of 016 stays exactly as it is.
  Reason: the owner asked for a light that "fades in, holds and slowly fades out", instead of the
  still mark; a mark that stays would be the thing he is replacing. Where motion is off nothing
  fades, so the still mark is the only way the row can be marked at all (FR-019, FR-020).
- Q: Closing the book from the full player, or signing out with it open: does the full player slide
  down? → A: No: it goes at once, and the closing message rises in its place. Reason: closing ends
  the player's state in that moment (the book, the chapter, the position are gone), so there is no
  player left to draw going down without a separate copy kept just for the exit; the closing message
  already carries the motion of that moment, and a copy of a player that no longer exists is a
  source of focus and reading mistakes for a third of a second of polish (Edge Cases).

Decided from the owner's brief without a question, recorded here so the plan does not reopen them:
scrolling does not glide in general, only on arrival at a chapter (a gliding scroll on every new
page would slow every page change); the page cross-fade is the last story and is dropped rather
than shipped if it cannot meet FR-027 and FR-028; a link that changes only the part after «#» does
not cross-fade; the full player does not slide in a short window; reported values (the slider, the
progress bars, the times) never animate.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The full player slides up and back down (Priority: P1)

A listener presses the bar's expand button. The full player rises from the bottom of the screen
over the page and settles in a third of a second. Pressing «Згорнути» (or Escape) sends it back down
the way it came, and the bar comes back at the bottom of the screen as it leaves. Focus and what a
screen reader hears do not wait for any of this.

**Why this priority**: it is the owner's own example and the largest surface on the site; every
listening session opens and closes it.

**Independent Test**: with motion allowed, open and collapse the full player by its buttons, by
Escape and by a start control on the book page; watch it rise and fall; confirm focus moved at the
press, the page behind was reachable again at the press of collapse, and nothing of the player's
view remained afterwards.

**Acceptance Scenarios**:

1. **Given** the bar on a page, **When** the listener opens the full player, **Then** it rises from
   the bottom edge to cover the page in about a third of a second, its heading has focus from the
   moment of the press, and the page behind cannot be reached from that moment.
2. **Given** the full player open, **When** the listener collapses it by «Згорнути», by Escape or by
   following a link out of it, **Then** it moves down off the screen in about a quarter to a third
   of a second, the bar comes back at the bottom as it goes, focus goes where it goes today at the
   moment of the press, and the page is reachable from that moment.
3. **Given** the full player moving, **When** the listener presses the other way before it has
   finished, **Then** it turns back from where it is and ends in the state last asked for.
4. **Given** the full player leaving, **When** the listener clicks the page where the player is
   still drawn, **Then** the click reaches the page, not the leaving player.
5. **Given** the full player leaving, **When** a screen reader reads the page, **Then** nothing of
   the leaving player is read.
6. **Given** reduced motion, forced colours or more contrast asked for, **When** the full player
   opens or closes, **Then** it appears and disappears at once, as today.

---

### User Story 2 - Sheets, menus and panels come and go smoothly (Priority: P1)

The player's sheets (speed, sleep timer, skip step, the note and its moment editor), the phone
navigation drawer and the avatar panel each have an entrance and an exit. On a phone a sheet rises
from the bottom edge and sinks back into it; on a wider screen a sheet anchored above its dock
button fades in while rising a few pixels, and fades out while sinking back. The drawer slides in
from its edge and out again. The avatar panel fades in just below the avatar and fades out. The
dimmed page behind a modal sheet or the drawer fades in and out with it.

**Why this priority**: the same abrupt appearance the owner named, on every action in the player
and on the site's two menus; it is also where the accessibility risk lies, because each of these
changes what is reachable and where focus is.

**Independent Test**: with motion allowed, open and close each sheet, the drawer and the panel by
pointer, by keyboard and by Escape, at phone and desktop widths; watch the entrance and the exit;
confirm focus moves at once, the page is reachable at once after closing, and nothing of the closed
element remains reachable or read.

**Acceptance Scenarios**:

1. **Given** a phone width, **When** the listener opens the speed sheet, **Then** it rises from the
   bottom edge, the page behind dims as it rises, and focus is inside it from the press as today.
2. **Given** a desktop width, **When** the listener opens the sleep timer from the dock, **Then** the
   sheet fades in above the button while rising a few pixels into place.
3. **Given** any sheet open, **When** it closes by its close button, Escape, a press on the dimmed
   page, or a choice that closes it, **Then** it leaves with the reverse movement, focus is back on
   the button that opened it at the moment of closing, and the page behind is reachable from that
   moment.
4. **Given** the note sheet with its moment editor open over it, **When** the editor closes, **Then**
   the editor leaves and the note sheet stays as it was, with focus back on the editor's opener.
5. **Given** a phone width, **When** the listener opens the menu, **Then** the drawer slides in from
   its edge; **When** they close it by any means, **Then** it slides back out and focus returns to
   «Меню».
6. **Given** a signed-in listener, **When** they open the avatar panel, **Then** it fades in below the
   avatar; **When** they close it by any means, **Then** it fades out, and while it fades nothing in
   it can be pressed, tabbed to or read.
7. **Given** a closing sheet, drawer or panel, **When** the listener presses what is beneath it
   before its exit has finished, **Then** the press reaches what is beneath.
8. **Given** reduced motion, forced colours or more contrast asked for, **When** any of them opens or
   closes, **Then** it appears and disappears at once.

---

### User Story 3 - Arriving at a chapter from the history (Priority: P2)

In the player's «Історія» and on the book page's «Історія прослуховування», an entry under the
pointer is highlighted like a selected row, with no underline, and the pointer is a hand. Pressing
it leads to the book page as 016 does; the page then glides to the chapter's row, and the row lights
up, holds for a moment and fades back to how it looks normally, a deliberate "look here" that
happens once.

**Why this priority**: the owner asked for it by name; it changes 016's static mark, which is easy to
miss on a long list, into a mark the eye cannot miss and that does not linger.

**Independent Test**: with motion allowed, hover an entry and see the highlight; press it from the
player on another page and from the book page itself; watch the page glide to the row and the row's
light come and go; confirm the row has focus from arrival and the same address still opens at the
same chapter.

**Acceptance Scenarios**:

1. **Given** a history entry, **When** the pointer is over it (but not over «Слухати звідси»),
   **Then** the entry's background changes smoothly to a highlight like a selected row, its text is
   not underlined, and the pointer is a hand.
2. **Given** an entry on the player's history on another page, **When** the listener presses it,
   **Then** the full player goes down, the book page comes in, the page glides to the chapter's row,
   and the row fades into a highlight, holds it for about a second and a half and fades out over
   about a second and a half.
3. **Given** the book page's own history, **When** an entry is pressed, **Then** the page glides up
   to the row and the row lights up the same way.
4. **Given** an arrival, **When** the light has faded, **Then** the row looks as it does without an
   arrival (keeping its own marks such as «Зараз грає»), and focus is still on the row.
5. **Given** the same entry pressed again, **When** the page arrives again, **Then** the light plays
   again from the start.
6. **Given** reduced motion, forced colours or more contrast asked for, **When** an entry is pressed,
   **Then** the page moves to the row at once, and the row carries 016's still mark for as long as
   the address names it.
7. **Given** a keyboard user, **When** they press Enter on an entry, **Then** the row has focus from
   the moment of arrival, before the glide or the light has finished.

---

### User Story 4 - A skip press is readable (Priority: P2)

A press of «Назад на 10 секунд» or «Вперед на 10 секунд» shows «−10» or «+10» rising from the button.
It now lasts about a second, rises about twice as far, slows as it rises and fades only in its
second half, so it can be read. Pressing again while it is still showing counts on: three quick
presses of «+10» end on «+30».

**Why this priority**: the owner named it; today's confirmation is too fast to read, which makes it
noise rather than feedback.

**Independent Test**: with motion allowed, press a skip button once, then three times quickly, then
alternate directions; read the number each time.

**Acceptance Scenarios**:

1. **Given** the bar or the full player, **When** the listener presses «Вперед на 10 секунд» once,
   **Then** «+10» appears over the button, stays fully readable for at least the first 0.4 seconds,
   rises about one and a half text lines, and is gone after about one second.
2. **Given** a confirmation still showing, **When** the listener presses the same button again,
   **Then** the confirmation starts over from the button showing the total of the run («+20», then
   «+30»), and only one confirmation is ever shown per button.
3. **Given** a confirmation from «+10» showing, **When** the listener presses «Назад на 10 секунд»,
   **Then** «−10» rises over that button on its own, and the forward one finishes as it was.
4. **Given** a confirmation has gone, **When** the listener presses again, **Then** the count starts
   again from one interval.
5. **Given** reduced motion, forced colours or more contrast asked for, **When** a skip button is
   pressed, **Then** no confirmation is shown, as under reduced motion today.

---

### User Story 5 - Controls change state smoothly (Priority: P3)

Buttons, links drawn as buttons, the dock's items, the player's tabs, the sheets' chips and the
chapter rows change colour, background, edge and shadow smoothly on hover, press and selection
instead of switching. A pressed button gives a slight press. The message after closing a book rises
into place and, when it goes by itself, sinks and fades away.

**Why this priority**: the widest change, but each instance is small; the site works the same
without it.

**Independent Test**: with motion allowed, hover and press a sample of buttons, switch tabs in the
player, pick chips in a sheet, press dock items; close a book and wait for its message to go.

**Acceptance Scenarios**:

1. **Given** any button or button-like link, **When** the pointer enters or leaves it, **Then** its
   colours change over a short moment, not in one frame.
2. **Given** a button, **When** it is pressed, **Then** it gives a slight press and returns, and the
   press acts at once.
3. **Given** the player's tabs, **When** the listener selects another, **Then** the selected look
   moves smoothly from the old tab to the new one's state.
4. **Given** a sheet's chips, **When** a chip is checked, **Then** its fill changes smoothly and its
   check mark is there at once.
5. **Given** a book just closed, **When** its message appears, **Then** it rises into place; **When**
   it goes by itself, **Then** it sinks and fades away.
6. **Given** focus moved by keyboard, **When** a control receives it, **Then** the focus ring is
   there in full at once, never faded in.
7. **Given** reduced motion, forced colours or more contrast asked for, **When** any of this happens,
   **Then** every change is immediate.

---

### User Story 6 - Pages cross-fade (Priority: P3)

Following a link inside the site, the content of the page softly cross-fades into the next page's;
the banner, the footer and the player stay where they are. The fade is short enough that nobody
waits for it. In a browser that cannot do it, a page simply replaces the last one, as today.

**Why this priority**: the most visible change for the least work, but also the one most likely to
interfere with focus, scrolling and prerendered pages, so it comes last and may be dropped if it
cannot meet its requirements.

**Independent Test**: with motion allowed, move between the catalogue, a book page, an author and
the library by links and by the player's history; watch the content fade; confirm focus, scroll
position and the address are what they are today, and that Back and Forward still work.

**Acceptance Scenarios**:

1. **Given** the catalogue, **When** the listener follows a book's link, **Then** the catalogue's
   content fades out while the book page's fades in, in about a fifth of a second, with the banner
   and the player still.
2. **Given** any in-site link, **When** it is followed, **Then** focus lands where it lands today, the
   new page starts at the top (or at its chapter for an arrival), and the address is the new one.
3. **Given** a link on the same page that only changes the part after «#» (an entry in the book
   page's own history), **When** it is followed, **Then** there is no cross-fade, only the glide of
   User Story 3.
4. **Given** a browser without support for this, **When** a link is followed, **Then** the page
   changes at once with no error and no delay.
5. **Given** a page opened directly, reloaded or opened without scripts, **When** it loads, **Then**
   it shows as it does today, with no fade.
6. **Given** reduced motion, forced colours or more contrast asked for, **When** a link is followed,
   **Then** the page changes at once.

---

### Edge Cases

- **A second request before the first motion ends** (open, close, open). The element turns back from
  where it is; it never finishes the old motion first, never jumps to the end, and ends in the state
  of the last request.
- **A navigation while something is leaving** (a link in the drawer, the full player collapsing on
  an address change). The leaving element finishes leaving or is carried away by the page's fade;
  either way it ends closed and is never reachable during it.
- **Closing the book or signing out with the full player open.** The player stops existing at that
  moment, so its view goes at once; the closing message brings the motion.
- **The closing message held by the pointer or focus** (018). It stays while held, and its exit
  starts only once nothing holds it.
- **«Продовжити слухати» on the closing message** (018). The message gives way at once and the bar
  comes in.
- **A sheet opened from the full player while the player is still rising.** The sheet opens over it
  as usual; nothing waits for the player.
- **A short window** (landscape phone, 400 percent zoom), where the bar and the full player sit in the
  page rather than over it. The full player appears and disappears in place without sliding, because
  sliding there would move the text under the reader.
- **The tab is in the background.** A motion that the browser does not run ends in its final state
  all the same; nothing is left half open or half closed when the listener comes back.
- **A motion preference changed while the site is open.** The next change follows the new preference.
- **Back and Forward.** They may change the page without a cross-fade; everything else about them is
  as today.
- **The arrival's light on the playing row or on «Ви зупинилися тут».** The light is over the row's
  own look and fades back to it, never hiding either mark while it holds.
- **A long press or a drag on a button.** The press gives way when released; it never moves the
  button out from under the pointer.

## Requirements *(mandatory)*

### Functional Requirements

**Throughout**

- **FR-001**: Every motion this feature adds MUST be decoration in the sense of Constitution
  Principle I: it carries no information that is not also given without it, it never lies under
  text that is being read while it plays, it is hidden from assistive technology, and it MUST turn
  off (the change happens at once) when the device asks for reduced motion, for more contrast, or for
  forced colours. A motion preference changed while the site is open MUST apply to the next change.
- **FR-002**: Motion MUST NOT delay anything: a press acts at its moment, focus moves at its moment
  (as 014, 015, 016 and 018 say where), an announcement is made at its moment, and the page behind a
  closing overlay is reachable from the moment it closes. No input MUST be ignored or held back
  because a motion is playing.
- **FR-003**: An element that is leaving MUST, from the moment it starts to leave, take no pointer
  input (a press reaches what is beneath it), take no focus, hold no focus, and be read by no
  assistive technology. When its exit ends it MUST be gone from the page.
- **FR-004**: An element that is arriving MUST be fully usable from the moment it starts to arrive:
  its controls can be pressed and focused, and a screen reader reads it.
- **FR-005**: A focused element MUST NOT be hidden by an arriving element, and MAY be covered by a
  leaving element only for the duration of that exit. The focus ring itself MUST NOT be animated.
- **FR-006**: Durations MUST be short. Entrances: 150 to 200 milliseconds for a change of state
  (hover, press, selection, colour), 200 to 300 milliseconds for a menu, a panel, a sheet, the
  drawer, the closing message and the page cross-fade, and 300 to 350 milliseconds for the full
  player. An exit MUST be no longer than its entrance and no shorter than 150 milliseconds. The two
  exceptions are the skip confirmation (about one second, FR-021) and the arrival's light (about
  three and a half seconds in all, FR-019).
- **FR-007**: Every duration and every easing MUST come from one named set, shared by the whole site,
  so that the site's motion is changed in one place and nothing uses a value of its own.
- **FR-008**: A second request that reverses a motion before it ends MUST turn it back from where it
  is and end in the state last asked for.
- **FR-009**: A motion that does not run (a background tab, a browser that lacks the feature, an
  interrupted animation) MUST still leave the element in its final state; nothing may stay half
  open, half closed, or still in the page after leaving.
- **FR-010**: Nothing that moves MUST flash, and no motion MUST repeat by itself, except the playing
  indicator the catalogue already has.
- **FR-011**: The browser accessibility suite MUST keep checking the site with motion turned off, so
  that no check measures an element half way through a motion, and a separate set of checks MUST
  run with motion on and prove that each entrance and exit happens and ends in the right state.

**The full player (US1)**

- **FR-012**: Opening the full player MUST move it up from the bottom edge of the screen to its place
  over the page; collapsing it MUST move it back down and off the screen, whatever caused the
  collapse (its own button, Escape, a link followed out of it, a history entry, an address change).
- **FR-013**: As the full player leaves, the bar MUST come back at the bottom of the screen, drawn
  above the leaving view, fading and rising into place. A control in the bar that receives focus at
  the collapse MUST be visible from that moment.
- **FR-014**: Where the bar and the full player sit in the page rather than over it (a short
  window), the full player MUST appear and disappear in place, without moving.

**Sheets, menus and panels (US2)**

- **FR-015**: Each of the player's sheets (speed, sleep timer, skip step, note, moment editor) MUST
  enter and leave with motion: on a phone width rising from and sinking back into the bottom edge;
  on a wider screen, where it stands above its opener, fading in while rising a few pixels into place
  and fading out while sinking back; centred in the viewport (no room above the opener), fading and
  growing slightly into place. The dimmed page behind it MUST fade in and out with it.
- **FR-016**: The navigation drawer MUST slide in from its edge and slide back out, whatever closes
  it, with the dimmed page fading in and out with it. The avatar panel MUST fade in while moving a
  few pixels down from the avatar, and fade out the reverse way, whatever closes it.
- **FR-017**: Closing any of these, by any means, MUST give focus back to the element it goes to
  today at the moment of closing, not at the end of the exit, and the page behind a modal one MUST
  be reachable from the moment of closing.

**Arriving at a chapter (US3)**

- **FR-018**: A history entry, in the player and on the book page, under the pointer and not over
  «Слухати звідси», MUST be highlighted with the look of a selected row, with a smooth change of
  background, no underline on its text, and a hand pointer over its whole area. «Слухати звідси»
  keeps its own hover. The highlight MUST keep the entry's text within the site's contrast roles.
- **FR-019**: On arrival at a chapter (016 FR-018), with motion allowed, the page MUST glide to the
  row rather than jump, and the row MUST light up: the light fades in over about 0.3 seconds, holds
  for about 1.5 seconds, and fades out over about 1.5 seconds, leaving the row as it looks without an
  arrival. The light MUST be a shape and a fill, not a colour alone, and MUST NOT hide the row's own
  marks («Зараз грає», «Ви зупинилися тут»).
- **FR-020**: Focus MUST be on the row (or on the list's heading, 016 FR-021) from the moment of
  arrival, not after the glide. Each arrival MUST play the light again from the start, including one
  to the address the page is already at. With motion turned off (FR-001), the arrival MUST be as 016
  has it: no glide, and the still mark that stays while the address names the chapter. This replaces
  the still mark of 016 FR-019 only where motion is allowed.

**Skip feedback (US4)**

- **FR-021**: A press of a skip button on the page MUST show its «+N» or «−N» rising from the button
  for about one second: fully opaque for at least the first 0.4 seconds, rising about 1.5 times the
  line height in all, slowing as it rises, and fading out over the rest. It MUST take no pointer
  input and MUST stay hidden from assistive technology (the button's name says what happened).
- **FR-022**: A press of the same button while its confirmation is showing MUST restart the
  confirmation from the button showing the sum of the run's intervals («+20», «+30»); the sum MUST
  start over once the confirmation has gone. Each button MUST show at most one confirmation at a
  time. With motion turned off (FR-001), no confirmation is shown.

**Controls (US5)**

- **FR-023**: Buttons, button-like links, dock items, tabs, chips and the rows of both chapter lists
  MUST change colour, background, edge and shadow over a short moment on hover, press, check and
  selection. A button MUST give a slight press while pressed, without moving out from under the
  pointer and without delaying its action.
- **FR-024**: The focus ring MUST appear and disappear at once, never with a transition.
- **FR-025**: The message after closing a book MUST rise into place when it appears and sink and fade
  away when it goes by itself; when listening resumes from it, it MUST give way at once.

**Pages (US6)**

- **FR-026**: Following a link to another page inside the site MUST cross-fade the page's content
  (the part between the banner and the footer) into the next page's, in about a fifth of a second,
  where the browser supports it. The banner, the footer and the player MUST NOT fade.
- **FR-027**: The cross-fade MUST NOT change where focus lands, where the new page is scrolled to,
  the address, what is announced, or what the page looks like opened directly, reloaded or without
  scripts. A browser without support MUST change the page at once, as today. A link that changes only
  the part after «#» on the same page MUST NOT cross-fade.
- **FR-028**: The cross-fade MUST NOT hold the new page back: the new page's content MUST be in place
  and its focus set no later than without the fade, plus at most 50 milliseconds.

### Key Entities

- **Motion set**: the named durations and easings every motion on the site takes its timing from,
  and the rule that turns all of them off together.
- **Leaving element**: an element between the moment it was closed and the end of its exit: still
  drawn, but unreachable by pointer, keyboard and assistive technology.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With motion allowed, each of the full player, the five sheets, the drawer, the avatar
  panel and the closing message is seen to move on entrance and on exit in 100 percent of checked
  attempts at 1440 and 390 pixels wide, and each is in its final state within its duration plus 100
  milliseconds.
- **SC-002**: With reduced motion, forced colours or more contrast asked for, 0 animations or
  transitions are running on any of those elements, on a chapter row after arrival, or on the page
  after a link is followed.
- **SC-003**: In 100 percent of checked attempts focus is where 014, 015, 016 and 018 put it within
  the same task as the press that moved it, before any motion has finished.
- **SC-004**: After any exit has ended, 0 parts of the leaving element are in the page, the
  accessibility tree or the tab order, and 0 parts of the page are left unreachable.
- **SC-005**: A press made on the page beneath a leaving element reaches its target in 100 percent of
  attempts.
- **SC-006**: The skip confirmation is fully readable for at least 0.4 seconds and visible for about
  one second; three presses within a second end on the sum of the three.
- **SC-007**: No motion lasts longer than 350 milliseconds except the skip confirmation and the
  arrival's light, and every duration and easing in the site's stylesheets comes from the motion set
  (checked on every pull request).
- **SC-008**: The whole browser suite passes as it did before the feature, with no new failure in two
  consecutive full runs, and every prerendered page opened directly shows the same content, focus
  and scroll position as before, with no motion on load.
- **SC-009**: Following an in-site link, the new page's heading (or its chapter row) has focus no
  more than 50 milliseconds later than it does without the cross-fade.

## Assumptions

- "Smooth" means a short eased change of position, opacity or colour; no bounce, no overshoot, no
  parallax, and no sound or vibration.
- Feature 018 lands first. It separates the bar from the full player (the bar is hidden while the
  player is open), adds «Згорнути» at the top left of the full player, keeps the closing message while
  the pointer or focus is on it and gives it «Продовжити слухати». Every requirement here applies to
  the structure 018 leaves.
- The position slider, the progress bars and the times do not animate between values: they report
  where listening is, and a lag would misreport it.
- Scrolling inside the site does not glide in general; only the arrival at a chapter glides
  (FR-019). Moving to a new page starts at its top at once, as today.
- Browsers that lack the newest motion features (an exit for elements leaving the top layer, the
  page cross-fade) show those changes at once; nothing depends on them.

## Out of Scope

- An animation library of any kind.
- A cover or title moving from a card to the book page (a shared-element transition).
- Animating the page on Back and Forward where the browser's support does not cover them.
- Any change to what the player, the sheets or the menus contain, how they are laid out, or where
  focus goes (018 and earlier features own all of that).
- A site setting to turn motion off; the device's preference does it.
- Animation of the position slider, the progress bars, the volume bubble or any reported value.
