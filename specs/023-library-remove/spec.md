# Feature Specification: Removing a book from the library page

**Feature Branch**: `feature/library-remove`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: "Remove a book from the library page itself. Today a person can stop
saving a book only from the book's own page: 008 left removal from «Моя бібліотека» out of scope.
In «Збережені», stop saving a book straight from its card, with the same effect as the save toggle
on the book page. In «Продовжити слухати», take a started book off that list when they do not mean
to come back to it. Specify how a mistaken removal is undone, where focus goes when a card
disappears, what a screen reader hears, the empty state, a failed removal, keyboard and phone
width, and that the other cards do not jump. Anonymous visitors see no change."

## Clarifications

### Session 2026-12-22

Points settled with a default, and the two the owner answered:

- Q: Is a removal confirmed before it happens, or undone after? → A: Undone after. The card goes at
  once and a message offers «Повернути». A confirmation dialog would ask every person about every
  removal to protect the few who press by mistake, and on this page nothing is lost that one press
  cannot bring back. (default chosen, not asked)
- Q: How long is «Повернути» offered? → A: For a timer of 8 seconds, shown as the outline of the
  message's close button filling round as the time runs out; the message goes when the outline is
  full, when the close button is pressed, when another removal replaces it, or when the person signs
  out. Moving to another page does not end it: it stays and keeps counting, and «Повернути» still
  works from there. The timer stands still while a pointer rests on the message or focus is inside
  it, so a person who reaches it by keyboard or screen reader is not cut off mid-way. (owner,
  2026-12-22: an offer with no timer hangs about too long; the default of no timer was replaced)
- Q: Does taking a book off «Продовжити слухати» forget where the person stopped? → A: No. It only
  hides the book from the list. The position is kept, the book page still offers «Продовжити» from
  that point, and the book returns to the list when the person plays it again. (owner, 2026-12-22,
  option A)
- Q: Where does focus go when a card disappears? → A: To the removal control of the card that took
  its place (the next one), or of the one before it when the removed card was last, or to the
  section's heading when the section is now empty. Every removal control is named after its book,
  so the next one is heard with its title. (default chosen, not asked)
- Q: Does the home page's continue section get a removal control too? → A: No. The control lives
  on the library page only; the home section shows the same list, so a book taken off it there is
  gone from the home section too on its next read. (default chosen, not asked)
- Q: A book is both started and saved, so it appears in both sections. What does removing it from
  one do to the other? → A: Nothing. Each section answers its own question, as 008 decided: no
  longer saving a book does not touch where the person stopped, and taking it off «Продовжити
  слухати» does not unsave it. (default chosen, not asked)
- Q: Is the removal remembered on this device or for the account? → A: For the account, like saves
  and positions: the same library on every device the person signs in on. (default chosen, not
  asked)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Stop saving a book from the library page (Priority: P1)

A signed-in listener opens «Моя бібліотека», looks through «Збережені» and decides a book no longer
belongs there. They remove it from its card, without opening the book's page. The card goes, the
other cards close the gap, focus lands on the next card's removal control, and a message says the
book was removed and offers «Повернути». The book is still in the catalogue, and if they had started
it, it is still in «Продовжити слухати» at the same place.

**Why this priority**: This is the backlog item as 008 left it, and it needs nothing new about what a
library is: it does from the list exactly what the save toggle already does on the book page.

**Independent Test**: Save three books, open the library, remove the middle one from «Збережені»,
check where focus lands and what is announced, reload and check it is gone, then save it again from
its page and check it returns.

**Acceptance Scenarios**:

1. **Given** a listener with three saved books, **When** they remove the second from its card,
   **Then** the card disappears, the third card takes its place, focus is on the third card's removal
   control, and a polite message says the book was removed from the library and offers «Повернути».
2. **Given** that message is showing, **When** the listener chooses «Повернути», **Then** the book is
   saved again, its card returns at the place it had, focus is on its removal control, and the
   message says it is back.
3. **Given** a listener removed the last card of «Збережені», **When** the card goes, **Then** the
   section shows the same empty state a person with no saved books sees, and focus is on the
   section's heading.
4. **Given** a book that is both started and saved, **When** it is removed from «Збережені», **Then**
   it stays in «Продовжити слухати» with its place, and its book page shows it as not saved.
5. **Given** the removal cannot be stored (no connection), **When** the listener removes a card,
   **Then** the card stays (or comes back) where it was, focus stays on its removal control, and a
   message that stays until dismissed says the book could not be removed and why.
6. **Given** the listener's session has ended, **When** they remove a card, **Then** the card stays,
   and the site's own message for an ended session appears instead of a removal message.

---

### User Story 2 - Take a started book off «Продовжити слухати» (Priority: P2)

A listener started a book weeks ago, did not like it, and does not mean to come back to it. Today it
sits at the top of «Продовжити слухати» on the library page and on the home page until they finish
it. They take it off the list from its card, with the same undo, focus and announcement as in
User Story 1. The book stays in the catalogue, stays saved if it was saved, and its listening history
and notes are untouched.

The place they stopped at is kept: the book is only hidden from the list. Its page still offers
«Продовжити» from that point, and if they ever play it again it comes back to the list like any
started book.

**Why this priority**: It answers a real annoyance (an abandoned book that cannot be got rid of), but
it introduces something the library has never had, a way for a started book to leave the list other
than finishing it, so it comes after the plain removal.

**Independent Test**: Start two books, open the library, take one off «Продовжити слухати», check it
is gone from the library and from the home section, reload, then check what its book page offers.

**Acceptance Scenarios**:

1. **Given** a listener with two started books, **When** they take the first off «Продовжити
   слухати», **Then** its card disappears, focus is on the remaining card's removal control, and a
   polite message says the book was taken off the list and offers «Повернути».
2. **Given** that message is showing, **When** the listener chooses «Повернути», **Then** the book is
   back in the list at the place it had, with the same chapter and point as before the removal.
3. **Given** a book was taken off the list, **When** the listener opens the home page, **Then** the
   home section's continue list does not show it.
4. **Given** a book was taken off the list, **When** the listener plays it again from its page,
   **Then** it returns to «Продовжити слухати» as any started book does.
5. **Given** a book that is both started and saved, **When** it is taken off «Продовжити слухати»,
   **Then** it stays in «Збережені».
6. **Given** the book was taken off the list on one device, **When** the listener opens the library
   on another device, **Then** it is not there either.

---

### User Story 3 - Remove several books in a row by keyboard and screen reader (Priority: P3)

A listener who uses a screen reader tidies their library: they remove four books one after another
without a mouse. After each removal they hear what was removed, land on the next book's removal
control and hear its title, and never lose their place on the page or have to find the list again.

**Why this priority**: Stories 1 and 2 already require each step to be accessible; this one proves
the sequence holds up, which is where focus rules usually break.

**Independent Test**: With the keyboard only and a screen reader on, remove four books in a row from
«Збережені», then from «Продовжити слухати», and note every focus position and announcement.

**Acceptance Scenarios**:

1. **Given** five saved books, **When** the listener removes four in a row by keyboard, **Then** each
   removal leaves focus on the removal control of the card now in that place, each control is heard
   with its book's title, and each removal is announced once.
2. **Given** a «Повернути» offer is showing for one book, **When** the listener removes another,
   **Then** the offer is replaced by one for the second book, and the first stays removed.
3. **Given** the listener is on a phone with a screen reader, **When** they remove a card, **Then**
   the same focus and announcement rules hold, and the control can be reached by swiping in reading
   order.

### Edge Cases

- **The removed book is the one in the player.** The player is not affected: it keeps playing, and
  the book's place keeps being saved. Because it is being played, it comes back to «Продовжити
  слухати» on the list's next read, as FR-011 says for any book played again.
- **The same book is removed on another device while this page is open.** The card stays until the
  page reads the list again; removing it here then succeeds quietly, as if it had been removed here.
- **The book stops being published while it is in the list.** It leaves every list as 008 defines;
  nothing in this feature changes that.
- **«Повернути» fails** (no connection). The card does not come back, and a message that stays until
  dismissed says the book could not be returned; the person can save it again from its page.
- **The person moves to another page with a «Повернути» offer showing.** The offer stays and keeps
  counting. Choosing «Повернути» there restores the book; there is no card to focus, so focus stays
  where it was, and the message says the book is back. Opening the library afterwards shows it in its
  place.
- **The timer runs out while focus is on the close button or «Повернути».** It cannot: the timer
  stands still while focus is inside the message, and starts again from where it stopped when focus
  leaves.
- **The person signs out with an offer showing.** The offer goes with the session's other messages.
- **A press made while the page is still waiting for the lists.** There are no cards yet, so there is
  nothing to press; the controls arrive with the cards.
- **Two quick presses on the same control.** The second does nothing; one removal, one message.
- **Forced colours and high contrast.** The removal control stays visible, distinguishable from the
  card's title link and from «Продовжити», and its focus indicator stays visible.

## Requirements *(mandatory)*

### Functional Requirements

**Removal control**

- **FR-001**: Every card in «Збережені» and in «Продовжити слухати» on the library page MUST offer a
  removal control, visible at all times (not only on hover or focus), on every screen width.
- **FR-002**: Each removal control MUST have an accessible name that includes its book's title and
  says which list it removes the book from, so two controls on the page never share a name.
- **FR-003**: The removal control MUST be a separate control from the card's title link and from
  «Продовжити», operable by keyboard, pointer and touch, and pressing it MUST never also open the book
  or start playback.
- **FR-004**: The removal control MUST meet the site's minimum target size and keep its visible
  label, icon and focus indicator in forced colours and high contrast.
- **FR-005**: The home page's continue section MUST NOT gain a removal control.
- **FR-006**: Anonymous visitors MUST see no change anywhere.

**Removing from «Збережені»**

- **FR-007**: Removing a book from «Збережені» MUST have the same stored effect as turning off the
  save toggle on the book's page: the book is no longer saved for the account, on every device.
- **FR-008**: Removing a book from «Збережені» MUST NOT change its listening position, its place in
  «Продовжити слухати», its listening history or its notes.

**Taking a book off «Продовжити слухати»**

- **FR-009**: Taking a book off «Продовжити слухати» MUST remove it from that list on the library
  page and from the home page's continue section, for the account, on every device.
- **FR-010**: Taking a book off «Продовжити слухати» MUST NOT unsave it, and MUST NOT change its
  listening history or its notes.
- **FR-011**: A book taken off «Продовжити слухати» MUST return to it when the person plays it again,
  as any started book does.
- **FR-012**: Taking a book off «Продовжити слухати» MUST keep its listening position: the book page
  still offers «Продовжити» from the same chapter and point, and the book is only hidden from the
  continue lists until it is played again.

**Undo**

- **FR-013**: After a stored removal, the site MUST show a message that names the book, says which
  list it left, and offers «Повернути».
- **FR-014**: The offer MUST last 8 seconds and then go on its own. It MUST also go when the person
  presses its close button or Escape inside it, removes another book (which replaces it) or signs
  out. Moving to another
  page MUST NOT end it: it keeps counting there, and «Повернути» keeps working.
- **FR-014a**: The time left MUST be shown as the outline of the close button filling round, from
  empty to full, so that the message goes when the outline closes. With motion off (reduced motion,
  forced colours or high contrast) the outline MUST NOT animate; the timer still runs.
- **FR-014b**: The timer MUST stand still while a pointer rests on the message or keyboard focus is
  inside it, and carry on from where it stopped afterwards.
- **FR-014c**: The close button MUST have an accessible name, and the remaining time MUST NOT be
  announced as it changes.
- **FR-015**: «Повернути» MUST restore the book to the list it left, at the place it had, with
  everything it had before the removal (for a started book, its chapter and point).
- **FR-016**: After «Повернути», the message MUST say the book is back. On the library page focus
  MUST move to the restored card's removal control; on any other page focus stays where it was.
- **FR-017**: Only the most recent removal MUST be undoable; an earlier one stands once the offer for
  it is replaced.

**Focus, announcement and layout**

- **FR-018**: When a card disappears after a removal, focus MUST move to the removal control of the
  card that now holds its place; if it was the last card, to the removal control of the card before
  it; if the section is now empty, to the section's heading.
- **FR-019**: Each stored removal MUST be announced once, politely, with the book's title and the
  list it left; the announcement MUST come from the message itself, not from a second source.
- **FR-020**: When the last card of a section goes, the section MUST show the same empty state that
  a person with nothing in that list sees on arrival.
- **FR-021**: Other cards MUST only close the gap the removed card leaves; nothing else on the page
  may move, and the other section MUST not move at all unless it is below the changed one and the
  changed one got shorter.
- **FR-022**: With motion allowed, the card MAY leave and the gap MAY close with the site's existing
  motion; with motion off (reduced motion, forced colours or high contrast), both happen at once.
  Focus and the announcement MUST NOT wait for the motion.

**Failures**

- **FR-023**: A removal that is not stored MUST leave the card where it was (or put it back if it
  had already gone), keep or return focus to its removal control, and show a message that stays
  until dismissed, saying the book could not be removed and to check the connection.
- **FR-024**: A removal attempted after the session has ended MUST leave the card and show the
  site's existing ended-session message, not a removal message.
- **FR-025**: A second press on a removal control while the first is in progress MUST do nothing.

### Key Entities

- **Saved book**: a book the person keeps in «Збережені» (from 008). This feature only adds another
  place to end a save.
- **Started book**: a book with a listening position the person has not finished (from 005 and 008),
  listed in «Продовжити слухати». This feature adds a way to hide it from that list other than
  finishing it; the position itself is kept.
- **Hidden started book**: a started book the person took off «Продовжити слухати». It keeps its
  position and leaves the hidden state when it is played again. Held for the account.
- **Removal offer**: the message after a removal: the book, the list it left, «Повернути» and a
  close button whose outline shows the time left; at most one at a time, 8 seconds long.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A listener can remove a book from either list in one press from the library page,
  without opening the book's page.
- **SC-002**: A mistaken removal is undone in one press within the offer's 8 seconds, from the
  library page or any other page, and the book returns with everything it had.
- **SC-003**: In a run of removals by keyboard alone, focus after each removal is on the next
  removal control in 100% of cases, and never on the page's start or on nothing.
- **SC-004**: Every removal and every «Повернути» is announced exactly once with the book's title, by
  VoiceOver and TalkBack.
- **SC-005**: Automated accessibility checks report no critical or serious violations on the
  library page in every state this feature adds (a removal offer showing, a failure message showing,
  a section just emptied), including forced colours and high contrast.
- **SC-006**: After a removal, no element of the page other than the cards after the removed one
  (and anything below them) changes position.
- **SC-007**: A removal made on one device is reflected on another device's library page on its
  next read.

## Assumptions

- The library page, its two sections, their order and their empty states are as 008 and 021 built
  them; this feature adds controls and behaviour, not a new layout.
- The site's existing message system (the one the save toggle and closing the player use) carries
  the removal offer and failure messages, with the same look and rules.
- The library's lists are short (no more books than the catalogue), so removals need no paging or
  bulk selection; "remove several" means one after another.
- Removing a book never deletes anything the person cannot get back by saving it again or playing
  it again. «Повернути» is a shortcut, not the only way back, which is why an 8-second offer is
  acceptable for people who reach it slowly.
- Listening history (012) and notes are separate from the library's lists and are not affected.
- The manual screen reader passes on real devices join the deferred list in `docs/BACKLOG.md`, like
  every feature since 001.

## Out of Scope

- Removal controls on the home page, on book pages other than the existing toggle, or in the player.
- A shelf of finished or removed books, or any list of what was taken off «Продовжити слухати».
- Selecting several books and removing them at once.
- Paging, sorting or filtering the library (still in the backlog).
- Clearing a book's listening history or notes from the library page (the history page already
  clears history).
