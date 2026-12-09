# Feature Specification: Listening History and a Way Back

**Feature Branch**: `feature/listening-history`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "Listening history and a way back after a jump. Pressing «Слухати звідси»
on a note moves playback to the note's moment and the place the listener was at is gone. Offer a
way back after every deliberate jump, keep a history of meaningful listening events per book that
follows the account across devices, and weigh the owner's idea of logging every action including
automatic 30-second checkpoints."

## Why

A listener who plays from a note, picks another chapter or drags the slider loses the place they
were at, and in a book hours long finding it again means scrubbing. The owner noticed it with notes
(011): «мене просто перекидає на той час, і вже збивається те що я слухав до того, і я не знаю що я
слухав». Two needs follow, of different weight:

1. **Never lose the place** (the way back). This is the defect, and most of the value.
2. **See what happened** (the history). Useful for "where was I yesterday", for a listener who
   dozed off, and for a book shared between two devices.

The owner proposed logging every action, automatic checkpoints every 30 seconds included. This spec
keeps the intent and drops the checkpoints as rows: the position is already saved every few seconds
(005), and a row every 30 seconds would make three hours of listening 360 rows that say nothing.
Continuous listening becomes one entry, "listened from A to B", instead.

## Clarifications

### Session 2026-12-08

- Q: Does the way back remember one place or a stack of them? → A: One level: the place just
  before the latest jump, and after using it the way forward; older places are in the history
  (recommended, to confirm with the owner).
- Q: Are the previous and next chapter buttons, and the lock screen's previous and next track,
  jumps? → A: Yes, with the cause «розділ»: they leave the place in the chapter as a chapter choice
  does. Skipping forward past a chapter's end into the next one stays a skip (recommended, to
  confirm with the owner).
- Q: Which slider moves count as jumps? → A: Keyboard steps on the slider (arrows, Page Up, Page
  Down) never do. Every other move (a drag, a click on the track, Home, End, the lock screen's
  seek bar) does when it lands more than 30 seconds from where playback was (recommended, to
  confirm with the owner).
- Q: Does the way back survive reloading the page or reopening the site? → A: No. It lives in the
  open page only; after a reload the history is where the previous place is found (recommended,
  to confirm with the owner).
- Q: Which place does «Слухати звідси» play on an entry that has two? → A: A listening segment
  plays from where it ended, a jump from the place it left, a continuation from the place it
  continued from; single-place entries from their place (recommended, to confirm with the owner).

The other defaults the requirements checklist lists (two-minute pause merging, 90 days and 500
entries, five entries on the book page) are kept as written, to confirm with the owner.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A way back after a jump (Priority: P1)

A listener is in chapter 4 at 27:10, opens the notes, and presses «Слухати звідси» on a note in
chapter 2. Playback moves there, and the player now offers «Повернутися до 27:10, розділ 4». One
press takes them back. Having gone back, the player offers the way forward to the note's moment,
so they can compare the two places.

**Why this priority**: it is the defect the owner reported, and it is useful without any history
being stored.

**Independent Test**: play a book, jump by each kind of jump, and confirm the way back is offered
and returns to the place within a second of where the jump left it.

**Acceptance Scenarios**:

1. **Given** a book playing at chapter 4, 27:10, **When** the listener plays from a note in
   chapter 2, **Then** the player offers «Повернутися до 27:10, розділ 4» in the bar and in the
   expanded view, and pressing it resumes chapter 4 at 27:10.
2. **Given** a way back is offered, **When** the listener presses it, **Then** the player offers
   the way forward («Повернутися до 03:05, розділ 2») in the same place, and pressing that returns
   to the place the way back left (the note's moment when it was pressed at once).
3. **Given** a jump within the same chapter, **When** the way back is offered, **Then** it names
   only the time («Повернутися до 27:10»).
4. **Given** a way back is offered, **When** the listener keeps listening from the new place for one
   minute, **Then** the offer goes, quietly.
5. **Given** a way back is offered, **When** the listener jumps again, **Then** the offer is
   replaced by a way back to the place just before this newest jump.
6. **Given** a listener uses the keyboard or a screen reader, **When** a jump happens, **Then** the
   offer is announced once, politely, focus stays where it was, and the offer is the next control
   after the play button in the bar's order.
7. **Given** the listener presses a skip button (±N seconds) or uses the arrow keys on the slider,
   **When** playback moves, **Then** no way back is offered: those moves are their own way back.

---

### User Story 2 - The book's listening history (Priority: P2)

A listener opens the expanded player and chooses the tab «Історія». They see what happened with
this book, newest first and grouped by day: when they listened and from where to where, where they
paused, where they jumped and why, where a chapter ended and the next began on its own, where the
sleep timer stopped them, and that they continued on another device. Every entry with a place
offers «Слухати звідси».

**Why this priority**: it answers "where was I" after more than a minute has passed, which the way
back cannot, and it builds on the same events.

**Independent Test**: listen, pause, jump and let the timer stop playback, then open «Історія» and
confirm each event is there once, in order, with its place, and that «Слухати звідси» works and can
itself be undone.

**Acceptance Scenarios**:

1. **Given** a listener played chapter 1 from 00:00 to 41:20 without stopping, **When** they open
   «Історія», **Then** that is one entry: «Слухали: розділ 1, 00:00 → 41:20», with the clock time
   it started and how long it lasted.
2. **Given** a listener paused at 12:00 and resumed from the same place within two minutes, **When**
   they open the history, **Then** no separate pause entry and no second listening entry appear.
3. **Given** a listener paused and left for longer, **When** they open the history, **Then** there
   is a pause entry at the place («Пауза: розділ 2, 12:00»).
4. **Given** a jump from a note, **When** they open the history, **Then** the entry says where from,
   where to and why («Перехід з нотатки: розділ 4, 27:10 → розділ 2, 03:05»).
5. **Given** the sleep timer stopped playback, **When** they open the history, **Then** the entry
   says so with the place («Таймер сну зупинив: розділ 3, 18:45»).
6. **Given** a chapter ended and the next started on its own, **When** they open the history,
   **Then** the start of the next chapter is marked at the moment it happened, and the listening
   across it stays one entry (SC-003).
7. **Given** any entry with a place, **When** the listener presses «Слухати звідси», **Then**
   playback moves there and the way back is offered, as after any jump.
8. **Given** a history of several days, **When** it is shown, **Then** entries are grouped under
   «Сьогодні», «Вчора» and dated headings, newest first.

---

### User Story 3 - History on every device, and the listener's to clear (Priority: P3)

A listener who listened on the phone on the way to work opens the book on the computer in the
evening and sees the phone's listening in the history, marked «на іншому пристрої». They can clear
one book's history, and it is gone on every device.

**Why this priority**: the history is worth most when it spans devices, but the way back and the
history on one device already deliver value without it.

**Independent Test**: listen on one device, open the book's history on another signed in to the
same account, and confirm the entries are there and marked; clear it and confirm it is empty on
both.

**Acceptance Scenarios**:

1. **Given** listening on device A, **When** the same account opens the book's history on device B,
   **Then** device A's entries are there, marked «на іншому пристрої».
2. **Given** a book whose saved position on another device is ahead of this device's, **When** the
   listener continues on this device from that position, **Then** the history records the
   continuation and the way back offers this device's own last place.
3. **Given** a history, **When** the listener chooses «Очистити історію цієї книжки» and confirms
   once, in place, **Then** the history is empty on every device and the listening position and
   notes are untouched.
4. **Given** the book page of a book with history, **When** a signed-in listener opens it, **Then**
   a section «Історія прослуховування» shows the latest five entries and a way to see all of them.

---

### Edge Cases

- **A jump before the recording has loaded, or offline.** The way back is offered as soon as the
  jump is made, using the last known place. History entries made offline are kept on the device and
  sent when the connection returns, in the order they happened; none is lost or duplicated.
- **The way back points into a recording that was replaced.** If the remembered place lies beyond
  the chapter's end, going back starts that chapter from its beginning, as any out-of-range
  position does (005). If the chapter no longer exists, the offer is not shown and the history entry keeps its
  text but offers no «Слухати звідси».
- **Two devices playing the same book at once.** Each device's entries are kept and interleaved by
  time; neither overwrites the other. The way back is per device and never moves another device.
- **The sleep timer stops playback right after a jump.** The way back stays offered while playback
  is stopped; the minute of listening that retires it counts only time actually playing.
- **A jump made while the note sheet is open.** Not possible from the sheet; a jump from the notes
  tab behind it is a normal jump.
- **Signed out mid-listening.** Playback already stops (005). Entries not yet sent are discarded on
  this device so the next person on a shared device inherits nothing, and the way back goes.
- **Hours of uninterrupted listening.** One entry, however long; it ends at a pause, a jump, the
  timer or the end of the book. A chapter change made on its own is a marker, not a new segment.
- **Many short pause and resume presses in a row** at the same place merge, so the history does not
  fill with them.
- **The way back after the book has finished.** Offered as after any jump; going back resumes the
  remembered place.
- **History limits reached.** Entries older than 90 days, or beyond the newest 500 for one book,
  go without notice; the listening position is not affected.
- **Another book is started from the catalogue.** Changing books is not a jump inside a book: no way
  back is offered, and each book keeps its own history.

## Requirements *(mandatory)*

### Functional Requirements

**The way back**

- **FR-001**: Before every jump the system MUST remember the place being left (chapter and moment).
  A jump is any move of playback within one book not made by plain playing: playing from a note,
  choosing a chapter in the player or on the book page, dragging the progress slider to a point
  more than 30 seconds away, the previous and next chapter controls (in the player and on the lock
  screen), playing from a history entry, continuing from another device's newer position, and
  going back or forward by the way back itself.
- **FR-002**: The skip buttons (also when a skip crosses into the next chapter), the slider's
  keyboard steps (arrows, Page Up, Page Down) and media keys that skip MUST NOT count as jumps.
- **FR-003**: After a jump the player MUST offer the way back as a visible control, in the bar and
  in the expanded view, naming the time and, when it differs, the chapter.
- **FR-004**: Using the way back MUST return to the remembered place within one second of it and
  MUST then offer the way forward to the place it came from.
- **FR-005**: The offer MUST stay until one minute of playing from the new place, another jump
  (which replaces it), the book is changed, or the listener signs out. It MUST NOT time out while
  playback is paused or stopped.
- **FR-006**: The offer MUST be announced once, politely, MUST NOT take focus, and MUST follow the
  play button in the keyboard order of the bar. Its name MUST match its visible text.
- **FR-007**: The way back MUST work for a signed-in listener without the history having been
  stored or read (US1 stands alone).

**The history**

- **FR-008**: The system MUST record these events for a signed-in listener per book: a listening
  segment (from place, to place, started at, lasted), a pause at a place, a jump (from, to, cause),
  a chapter that ended with the next starting on its own, playback stopped by the sleep timer, and
  a continuation from another device's position.
- **FR-009**: Continuous playing MUST be one segment. Automatic position saves MUST NOT be entries.
  A pause followed by resuming at the same place within two minutes MUST merge into the segment.
- **FR-010**: The expanded player MUST offer a tab «Історія» beside «Розділи» and «Нотатки» showing
  the playing book's history newest first, grouped by day («Сьогодні», «Вчора», then dates).
- **FR-011**: Every entry with a place that still exists MUST offer «Слухати звідси», which is a
  jump (FR-001). On an entry with two places it plays the end of a segment, the place a jump left,
  and the place a continuation continued from.
- **FR-012**: The book page MUST show a signed-in listener with history a section «Історія
  прослуховування» with the latest five entries and a control that shows the rest in place.
  Nothing of the history is shown to a visitor or rendered into the page's prerendered document.
- **FR-013**: The listener MUST be able to clear one book's history after one in-place
  confirmation; clearing MUST remove it on every device and MUST NOT touch the listening position,
  notes or the library.
- **FR-014**: The history MUST belong to the account, follow it across devices, and mark entries
  made on a device other than the one showing them («на іншому пристрої»).
- **FR-015**: Entries MUST be kept no longer than 90 days and no more than the newest 500 per book.
- **FR-016**: Entries recorded while offline MUST be kept on the device and delivered in order once
  the connection returns, without duplicates.
- **FR-017**: Entries MUST be readable and changeable only by their account; responses carrying
  them MUST NOT be cached by shared caches; signing out MUST discard undelivered entries on the
  device.
- **FR-018**: Every new control and the history list MUST meet the site's accessibility bar
  (Constitution I): names that match what is drawn, keyboard reachable, announced changes polite,
  contrast and target sizes as the rest of the player.

### Key Entities

- **Listening event**: belongs to one account and one book; a kind (segment, pause, jump, chapter
  advanced, timer stop, continued elsewhere), a place or a pair of places (chapter and moment), a
  cause for jumps, when it happened, how long for segments, and which device made it.
- **Way back** (on the device only, not stored): the remembered place, the place it leads from, and
  how much listening from the new place has passed.
- **Device**: an anonymous identity of one browser on one account, only so entries can be marked as
  made elsewhere. It carries no name and no fingerprint.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After any jump, the listener is back at the previous place with one press, within one
  second of it, in 100% of the jump kinds listed in FR-001.
- **SC-002**: A keyboard user reaches the way back from the play button in one Tab press.
- **SC-003**: Three hours of uninterrupted listening across chapters produce one segment entry plus
  one marker per chapter change, and no other entries.
- **SC-004**: Listening on one device appears in the history on another device of the same account
  the next time the history is opened there, provided the first device was online.
- **SC-005**: No entry is lost or doubled when a device goes offline during listening and comes back.
- **SC-006**: The history of another account is never visible: zero entries returned for any book
  to anybody but their owner, proven by tests across two accounts.

## Assumptions

- Listening requires an account (005, Constitution IV), so the way back and the history exist only
  for signed-in listeners.
- "Slider dragged more than 30 seconds" is the boundary between a scrub and a jump; shorter drags
  behave as skips.
- The way back keeps one level (the place just before the latest jump), plus the forward place
  after using it. A stack of several ways back is not offered; the history covers older places.
- The way back lives in the open page only and does not survive a reload.
- Device identity is a random identifier kept by the browser; clearing the browser makes a new
  device, which only affects the «на іншому пристрої» marking.
- No account deletion exists yet; when it does, it removes the history with the account.
- The 90-day and 500-entry limits are defaults the owner can change later.
- Times in the examples are illustrative; the player's own clock format applies («3:05», «0:00»,
  «1:02:03»), as in note moments.

## Out of Scope

- Listening statistics, streaks, totals per day, and recommendations from history.
- One history across all books (a later «Моя історія» page).
- Editing or deleting single entries; only clearing one book's history.
- Sharing history with anybody.
