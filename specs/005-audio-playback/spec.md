# Feature Specification: Audio Playback

**Feature Branch**: `feature/audio-playback`

**Created**: 2026-11-23

**Status**: Draft

**Input**: User description: "Listening to audiobooks. A signed-in person can play any chapter of a book in the browser, pause, seek, skip between chapters and change playback speed. Playback keeps going while they move around the site, and can be controlled from the lock screen and headphone buttons. Anonymous visitors still browse the whole catalogue, but playing audio requires an account and the site says so at the point they try. When a person comes back to a book they started, it offers to continue where they stopped, on any device they sign in from. Audio must never be publicly reachable by a guessable or shareable address. The player must be fully usable with a screen reader and keyboard alone, since the primary audience is visually impaired. The development catalogue needs playable audio for its books without committing copyrighted recordings to the repository. Priorities: P1 play a chapter, P2 controls and lock screen, P3 resume position across devices."

## Clarifications

### Session 2026-11-23

- Q: Should the development recordings last as long as the catalogue declares for each chapter,
  or may they be short? → A: Only one book gets development audio, «Стратегія і тактика
  лідерства», and its stand-in recordings mirror the real recording exactly: the same chapters
  («Вступ», 27:40; «Частина 1, розділ 1» to «розділ 3»; «Частина 2, розділ 1» to
  «розділ 4»; eight files from 1:01:01 to 3:04:56, 12:17:34 in all, as recorded in
  `content.md`), in the same order, with the same titles and
  durations. They are generated stand-ins, not the recording itself. Every other book shows that
  audio is not available yet.
- Q: Should a book's structure be shown as a flat list of chapters, or as parts containing
  sections? → A: A flat list. Each chapter carries whatever title the book itself uses, which
  varies by book («Вступ. Проєкт Івана Залізняка», «Частина 1, розділ 1», «Екзистенційні
  ризики»), and next and previous follow that list. Skip back and skip forward are both 10
  seconds. The player also offers its own list of the current book's chapters, so any chapter
  can be reached from the player on any page without returning to the book page.
- Q: What does a book page show when that same book is currently loaded in the player? → A: The
  live state. The page's main control becomes play/pause for the player, the chapter list marks
  the playing chapter as current, and there is no offer to continue from a saved position.
- Q: When an anonymous visitor activates the control to start listening, where does focus go and
  how does a screen reader user learn the explanation? → A: The control works as a disclosure. The
  explanation opens directly after it and its expanded state is announced, focus stays on the
  control, and the next Tab reaches the links to sign in and to register.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Play a chapter (Priority: P1)

A signed-in person opens a book page, chooses a chapter (or simply the start of the book) and
hears it. They can pause and play again. The player stays on screen and keeps playing while they
move to another book, to search, to an author page or back to the catalogue, so listening is not
tied to the page that started it. An anonymous visitor on the same book page finds the same
control to start listening; activating it tells them, right there, that listening needs an
account, and offers to sign in or register. After signing in they land back on the book they were
on.

**Why this priority**: It is the product. vox-lib is an audiobook library that today cannot play a
single second of audio. Everything else in this specification refines a player that has to exist
first, and this story alone is already something a listener can use.

**Independent Test**: Sign in, open a book, start its first chapter using only the keyboard, hear
audio, pause and resume it, then navigate to three other pages and confirm audio never stops.
Repeat signed out and confirm the explanation and the return to the book after signing in. Repeat
with a screen reader.

**Acceptance Scenarios**:

1. **Given** a signed-in person on a book page that has audio, **When** they activate the control
   to start listening, **Then** the first chapter (or the chapter they chose) begins playing and
   the player shows which book and chapter is playing.
2. **Given** a signed-in person on a book page, **When** they look at the chapter list, **Then**
   each chapter can be started directly, and each control names the chapter it starts.
3. **Given** audio is playing, **When** the person activates pause, **Then** audio stops at that
   point, and activating play continues from the same point.
4. **Given** audio is playing, **When** the person follows any link within the site, including
   search, author pages, other books and account screens, **Then** audio continues without an
   audible break and the player remains available on the new page.
5. **Given** audio is playing a book, **When** the person starts a chapter of a different book,
   **Then** the new chapter replaces what was playing and the player reflects the new book.
6. **Given** a book is loaded in the player, playing or paused, **When** the person opens that
   book's page, **Then** the page's main control pauses and resumes the player rather than
   starting anything again, the chapter list marks the loaded chapter as current, and starting
   another chapter from that list switches the player to it.
7. **Given** an anonymous visitor on a book page that has audio, **When** they activate the
   control to start listening, **Then** an explanation that listening requires an account opens
   directly after the control, a screen reader announces the control as expanded, focus stays on
   the control, the next Tab reaches links to sign in and to register, and no audio is fetched.
8. **Given** an anonymous visitor who was told an account is needed, **When** they sign in from
   that offer, **Then** they return to the same book page with focus on the control to start
   listening.
9. **Given** a chapter finishes playing, **When** the book has a further chapter, **Then** the
   next chapter starts on its own and the change is announced to assistive technology.
10. **Given** the last chapter of a book finishes, **When** playback ends, **Then** the player
    says the book is finished and does not start anything else.
11. **Given** a book whose chapters have no recording yet, **When** anyone opens its page,
    **Then** the page says audio is not available yet and offers no control to start listening,
    to anonymous visitors or signed-in people alike.
12. **Given** a person using only a screen reader and keyboard, **When** they do everything in
    scenarios 1 to 10, **Then** every step is reachable, every control announces its name, role
    and state, and no step requires sight or a pointing device.

---

### User Story 2 - Full controls, from the page, the lock screen and the headphones (Priority: P2)

A person listening wants to go back a little because they missed a sentence, jump forward, move to
the next or previous chapter, go to an exact point in a long chapter, and listen faster or slower.
They can do all of this from the player on the page. When they lock their phone or switch to
another app, the lock screen and the system media controls show the book, the chapter and the
cover, and offer play, pause, skip and chapter controls. Pressing the play/pause button on wired
or wireless headphones pauses and resumes; the next and previous gestures on headphones move
between chapters.

**Why this priority**: Pause and play alone make a demo, not a listening experience. A chapter several hours
long is unusable without seeking, and for this audience the lock screen and headphone buttons
are often the primary controls, because unlocking a phone and finding a button on a page with a
screen reader is far slower than pressing a button on a cable. It follows P1 because each of these
acts on a player that P1 creates.

**Independent Test**: With a book of several chapters playing, use every control on the page with
the keyboard alone and with a screen reader; then lock a phone and operate playback from the lock
screen, and from headphone buttons, confirming each action has the stated effect.

**Acceptance Scenarios**:

1. **Given** audio is playing, **When** the person activates skip back, **Then** playback moves 10
   seconds earlier (or to the start of the chapter if less has been played).
2. **Given** audio is playing, **When** the person activates skip forward, **Then** playback moves
   10 seconds later (or to the next chapter's start if less remains).
3. **Given** audio is playing, **When** the person moves to the next or previous chapter, **Then**
   that chapter starts from its beginning and the change is announced; previous on the first
   chapter restarts it.
4. **Given** the player's position control has keyboard focus, **When** the person uses the arrow
   and page keys, **Then** playback position moves in small and large steps, and a screen reader
   announces the position as elapsed and total time in words (for example "12 хвилин 30 секунд з
   45 хвилин"), never as a raw number of seconds.
5. **Given** a chapter many hours long, **When** the person moves to a point near its end,
   **Then** playback continues from that point within a few seconds, without waiting for the
   chapter to load from the beginning.
6. **Given** the person changes playback speed, **When** they choose a speed between 0.5 and 3
   times, **Then** speech continues at that speed without a change in pitch, the chosen speed is
   announced, and it stays in effect for later chapters and books on that device.
7. **Given** audio is playing on a phone, **When** the screen is locked, **Then** the lock screen
   shows the book title, the chapter, the author and the cover, and offers play/pause, skip back,
   skip forward, previous and next chapter, and the position within the chapter.
8. **Given** audio is playing, **When** the person presses the play/pause button on their
   headphones, **Then** playback pauses, and pressing again resumes it.
9. **Given** audio is playing, **When** the person uses the next or previous track gesture on
   their headphones or system controls, **Then** playback moves to the next or previous chapter.
10. **Given** any control in the player, **When** a screen reader reaches it, **Then** its name
    says what it does and to what (for example which chapter "next" leads to), and a toggle
    announces its current state.
11. **Given** audio is playing, **When** time passes, **Then** nothing is announced to the screen
    reader on its own except chapter changes, the end of the book and errors; elapsed time is
    never read out continuously.
12. **Given** audio is playing on any page of the site, **When** the person opens the player's
    chapter list, **Then** it lists every chapter of the current book by its title, marks the one
    playing as current, and starting any chapter from it plays that chapter from its beginning,
    all with the keyboard alone and announced by a screen reader.

---

### User Story 3 - Continue where you stopped, on any device (Priority: P3)

A person listened to half a book on their phone on the way home. In the evening they sign in on a
laptop and open the same book. The page offers to continue from the chapter and point where they
stopped, with the option to start from the beginning instead. Continuing starts playback at that
point. The same works the other way round, and when they come back to the book on the phone the
next morning.

**Why this priority**: Audiobooks are long and are listened to in pieces. Without remembered
position, every return starts with hunting for a point inside a chapter hours long, which is slow
for anyone and very slow with a screen reader. It is last because it builds on a player that
already works (P1) and on seeking (P2).

**Independent Test**: Listen to part of a chapter on one device and stop. Sign in on a second
device, open the book, and confirm it offers to continue at the same chapter and within 30
seconds of the stopping point; accept, and confirm playback starts there. Close a browser
abruptly mid-playback and confirm the position survives.

**Acceptance Scenarios**:

1. **Given** a signed-in person who has listened to part of a book, **When** they open that book
   page again on any device they are signed in on, **Then** the page offers to continue, naming
   the chapter and the point in it, and also offers to start from the beginning.
2. **Given** the offer to continue, **When** the person accepts it, **Then** playback starts at
   the saved chapter and point.
3. **Given** a person listened on device A and later on device B, **When** they return on device
   A, **Then** the offer reflects where they stopped on device B, because the most recent
   listening wins.
4. **Given** a person who listened for a while and then closed the browser or lost power without
   pausing, **When** they return, **Then** the saved point is no more than 30 seconds of
   listening behind where audio actually stopped.
5. **Given** the connection drops while a person is listening, **When** it returns, **Then** the
   positions reached while offline are saved and are not lost.
6. **Given** a person who finished a book, **When** they open its page again, **Then** they are
   offered to listen again from the beginning rather than to continue from the end.
7. **Given** a person who has never started a book, **When** they open its page, **Then** there is
   no offer to continue, only the control to start listening.
8. **Given** an anonymous visitor, **When** they open any book page, **Then** no listening
   position is shown, saved or implied.
9. **Given** a screen reader user who opens a book they started, **When** the page loads,
   **Then** the offer to continue is reachable in the normal reading order next to the control to
   start listening, and focus is not moved to it on its own.

---

### Edge Cases

- **Session ends while listening.** If the person signs out on this device, playback stops and the
  player is cleared. If the session expires or is revoked elsewhere, the audio already being
  played may run until it can no longer be fetched; the next attempt to continue asks them to sign
  in again, and the position reached so far is saved once they do.
- **Audio address lifetime is shorter than a chapter.** A chapter can run for several hours,
  much longer than any address the person is given remains valid. Playback, pausing for hours and
  seeking anywhere in the chapter keep working for as long as the person is signed in, with no
  action from them and no audible interruption.
- **An address copied out of the browser.** Pasted into another browser, a chat or a download
  tool, it works for at most the short validity window and then stops; it never works when built
  from anything the public catalogue shows.
- **Network loss mid-chapter.** Playback stops where it stopped, the person is told without
  interrupting other speech, and playback can resume from that point once the connection returns;
  the position is not lost.
- **The recording is missing or unreadable for one chapter.** That chapter reports that it cannot
  be played, the error is announced, and the rest of the book stays playable.
- **Saved position beyond the recording's end** (the recording was replaced by a shorter one).
  The offer to continue starts that chapter from its beginning rather than failing.
- **Saved position in a chapter that no longer exists.** The offer falls back to the start of the
  book.
- **Book becomes unpublished while someone is listening or has a saved position.** It cannot be
  started again; a saved position for it is not offered.
- **Two devices playing the same account at once.** Both are allowed to play; the saved position
  is whichever was reported most recently.
- **The person starts listening on a page, then reloads it or opens the site in a new tab.**
  In-site navigation never interrupts audio, but a full reload or a new tab starts without
  playback; the offer to continue on the book page covers the return.
- **Phone call or another app takes the audio.** Playback pauses; it resumes only when the person
  asks, not on its own.
- **Screen reader speech and audio at the same time.** The player never moves focus or triggers an
  announcement while audio plays except as listed in User Story 2, scenario 11, so speech from the
  screen reader is not interrupted by the player.
- **Narrow screens and zoom.** At 320 pixels wide and at 400% zoom the player does not cover
  page content, does not cause horizontal scrolling, and every control keeps a target size that
  can be activated by touch.
- **Book with exactly one chapter.** Next and previous chapter controls are absent or clearly unavailable rather than silently doing nothing.

## Requirements *(mandatory)*

### Functional Requirements

**Playing**

- **FR-001**: Signed-in people MUST be able to start any chapter of any published book that has a
  recording, either from the start of the book or from a specific chapter in the chapter list.
- **FR-002**: The player MUST support play, pause, and resuming from the paused point.
- **FR-003**: Playback MUST continue without an audible break while the person navigates between
  any pages of the site within the same tab.
- **FR-004**: The player MUST be present on every page while something is loaded in it, as a
  distinct, named region that can be reached by landmark navigation, and MUST NOT appear when
  nothing has been played in the current visit.
- **FR-005**: When a chapter ends, the next chapter MUST start automatically; when the last
  chapter ends, playback MUST stop and the player MUST say the book is finished.
- **FR-006**: Playback MUST NOT start without an explicit action by the person; arriving on a page,
  signing in and accepting nothing MUST never start audio.
- **FR-007**: A book page MUST say when a book has no recording yet and MUST then offer no control
  to start listening.

**Access**

- **FR-008**: Anonymous visitors MUST be offered the same enabled control to start listening as
  signed-in people. For them it MUST act as a disclosure: activating it opens, directly after the
  control, an explanation that listening needs an account with links to sign in and to register,
  exposes the control's expanded state to assistive technology, leaves focus on the control, and
  fetches no audio. Activating it again closes the explanation.
- **FR-009**: Signing in from that offer MUST return the person to the book page they came from,
  with focus on the control to start listening.
- **FR-010**: Audio MUST be reachable only through an address issued to a signed-in person at the
  moment they ask to listen, valid for no longer than 15 minutes.
- **FR-011**: No public response of the site (catalogue, book, author, search or any other page or
  data a visitor can read without signing in) MUST contain an audio address or anything from which
  one can be derived.
- **FR-012**: While a person stays signed in, playback, long pauses and seeking anywhere in a
  chapter MUST keep working beyond the lifetime of any single issued address, without action from
  the person.
- **FR-013**: Audio MUST NOT be stored for offline use or replayed from a local cache by the site;
  offline listening is a separate future feature.
- **FR-014**: An issued audio address MUST fetch only the one recording it was issued for.

**Controls (P2)**

- **FR-015**: The player MUST offer skip back 10 seconds, skip forward 10 seconds, previous
  chapter and next chapter, where previous and next follow the book's flat chapter list.
- **FR-039**: The player MUST offer a list of every chapter of the current book, by the title the
  book gives it, from which any chapter can be started, with the playing chapter marked as
  current. It MUST be reachable from the player on every page, closed until the person opens it,
  and fully operable by keyboard and screen reader.
- **FR-016**: The player MUST offer a position control for the current chapter, operable by
  keyboard in small and large steps, whose value is announced as elapsed and total time in words.
- **FR-017**: Moving to any point in a chapter, including near the end of a chapter several hours
  long, MUST resume playback from that point without first loading the chapter from its start.
- **FR-018**: The player MUST offer playback speeds from 0.5 to 3 times in steps of 0.25, keeping
  voice pitch natural, and MUST remember the chosen speed on that device for later chapters and
  books.
- **FR-019**: While audio is loaded, the operating system's media controls (lock screen,
  notification shade, media keys) MUST show the book title, chapter title, author and cover, and
  MUST offer play, pause, skip back, skip forward, previous chapter, next chapter and position
  within the chapter, each with the same effect as on the page.
- **FR-020**: Headphone play/pause MUST pause and resume, and headphone next and previous gestures
  MUST move between chapters, on every platform whose browser passes those buttons to web pages.

**Remembered position (P3)**

- **FR-021**: The system MUST remember, per person and per book, the chapter and point reached,
  and when it was reached.
- **FR-022**: The saved position MUST be updated while listening often enough that an abrupt stop
  loses no more than 30 seconds of listening, and MUST be updated on pause, on chapter change and
  when the person leaves the page.
- **FR-023**: Positions reached while the connection is unavailable MUST be kept and saved once it
  returns.
- **FR-024**: When positions arrive from more than one device, the one reached most recently MUST
  win.
- **FR-025**: A book page MUST offer a signed-in person who has started that book to continue from
  the saved chapter and point, naming both, and MUST also offer to start from the beginning,
  except while that book is loaded in the player, when FR-040 applies instead.
  _2026-12-14, 020 (clarification 7): on the book page's hero «Слухати з початку» no longer follows
  the offer at once. The first listening button has the first line to itself, «Зберегти» starts the
  second and «Слухати з початку» comes after it, so nothing moves when the offers change; the tab
  order follows what is seen. 017's «Зберегти» beside «Слухати» is replaced the same way, for the
  book page's hero only._
- **FR-040**: While a book is loaded in the player, its book page MUST reflect the player's live
  state: the main control pauses and resumes the player, and the chapter list marks the loaded
  chapter as current.
- **FR-026**: A finished book MUST be offered from the beginning, not continued from its end.
- **FR-027**: A person MUST be able to see and act on the offer only for their own positions;
  positions MUST never be visible to anyone else.

**Accessibility**

- **FR-028**: Every player control MUST be a native, focusable control with a visible label or an
  accessible name that matches its visible text, and MUST say what it acts on (for example the
  chapter a "next" control leads to).
- **FR-029**: Toggle controls (play/pause) MUST expose their current state to assistive
  technology.
- **FR-030**: Chapter changes, the end of the book and errors MUST be announced politely without
  moving focus; nothing else in the player MUST be announced on its own, and elapsed time MUST
  never be read out continuously.
- **FR-031**: The player MUST NOT move focus at any point, including when it appears for the first
  time, when a chapter changes or when playback ends.
- **FR-032**: All player controls MUST be fully operable by keyboard alone, with no single-key
  shortcuts that could collide with screen reader commands.
- **FR-033**: The player MUST meet the site's existing contrast, target size, reduced motion,
  forced colours and 320 pixel width obligations, and MUST NOT cover any page content.
- **FR-034**: All new interface text MUST be in Ukrainian.

**Development audio**

- **FR-035**: In a fresh development or test environment, with no network access and no
  credentials, exactly one book, «Стратегія і тактика лідерства», MUST have a playable recording
  for every chapter. Every other book MUST have no recording and be shown as FR-007 describes.
- **FR-036**: The repository MUST NOT contain recordings of any catalogue work. Development
  recordings MUST be generated stand-ins produced locally rather than committed.
- **FR-037**: A development recording MUST let someone listening tell which chapter is playing and
  roughly where in it they are, so seeking and chapter changes can be verified by ear.
- **FR-038**: The chapters of «Стратегія і тактика лідерства» in the development catalogue MUST
  mirror the real recording: the same chapters in the same order, with the same titles and the
  same durations, so that several chapters and chapters of several hours are exercised in
  development exactly as they will be in production.

### Key Entities

- **Chapter** (existing): one item in a book's flat, ordered chapter list, with a free-text title
  and a running time. One chapter is one recording.
- **Recording**: the audio for one chapter. Belongs to exactly one chapter, is identified
  internally by an opaque reference that is never exposed publicly, and has an actual duration. A
  chapter may have no recording yet.
- **Audio access grant**: permission for one signed-in person to fetch one recording, issued when
  they ask to listen, expiring within 15 minutes. Not stored as a record the person can see.
- **Listening position**: one per person per book. Holds the chapter, the point within it, whether
  the book is finished, and when it was reached. Most recent wins.
- **Playback speed preference**: the chosen speed, kept on the device rather than per account.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A signed-in person can go from a book page to hearing audio with at most two
  keyboard activations after reaching the control, and audio starts within 3 seconds on an
  ordinary broadband connection in 95% of attempts.
- **SC-002**: Moving to any point in a chapter, including the last minute of the longest chapter
  of «Стратегія і тактика лідерства» (3:04:56), resumes audio within 3 seconds in 95% of attempts.
- **SC-003**: Navigating through ten consecutive pages of the site while audio plays produces no
  audible interruption.
- **SC-004**: The longest chapter of «Стратегія і тактика лідерства» plays from start to end, including a pause of one
  hour in the middle, without the person signing in again or acting in any way.
- **SC-005**: An audio address copied from a signed-in session fails in any other context after
  at most 15 minutes, and 100% of attempts to fetch audio without an issued address are refused.
- **SC-006**: Automated accessibility checks report zero critical and zero serious violations on
  every page with the player present, signed in and signed out, and the manual screen reader pass
  (VoiceOver on iOS, TalkBack on Android, and a desktop screen reader) completes every acceptance
  scenario of User Stories 1 and 2 without sight or a pointing device.
- **SC-007**: On iOS Safari, Android Chrome and a desktop browser, every lock screen and media key
  action listed in FR-019 has the stated effect in a manual verification pass.
- **SC-008**: After listening on one device and stopping, the offer on a second device names the
  same chapter and a point within 30 seconds of the stopping point, in 100% of attempts.
- **SC-009**: After an abrupt browser close during playback, the saved point is no more than 30
  seconds of listening behind the point audio actually reached.
- **SC-010**: A fresh development environment, set up with no network, plays every chapter of
  «Стратегія і тактика лідерства» for its full real duration, shows every other book as having
  no audio yet, and the repository contains zero recordings of catalogue works.

## Assumptions

- **Changes a decision from 004.** That feature put no play control on the book page for anonymous
  visitors, disabled or otherwise, because a disabled control is listed by screen readers and
  invites hunting for a way to enable it. This feature's control is enabled and answers when
  activated, so that objection does not apply; it replaces the sentence telling visitors they need
  an account with the control that says so at the point of trying.
- **This is not copy protection.** Anyone allowed to listen can capture the audio during the
  validity window. The short-lived address limits casual sharing of links; it does not prevent
  recording, and nothing in the product should claim otherwise.
- Only confirmed accounts can sign in (002), so there is no "signed in but unconfirmed" listener.
- Any signed-in person may listen to any published book. Beneficiary verification stays deferred,
  as the constitution records; when it arrives it is an access rule, not a change to this player.
- Skip back and skip forward are both 10 seconds. Speeds range from 0.5 to 3 times, because screen
  reader users commonly listen well above 2 times.
- Chapters are a flat, ordered list. A chapter's title is free text taken from the book itself
  and differs from book to book; any grouping into parts lives only in the titles. Showing parts
  as a separate level is a possible later refinement of display, not of playback.
- Searching inside the audio by text (finding a phrase and jumping to the moment it is spoken) is
  out of scope and a candidate for a later version. The position model here (chapter plus point
  within it) is what such a search would link to.
- Playback speed is remembered per device, not synchronised across devices; synchronising it is
  a small later addition.
- The offer to continue lives on the book page only. A "continue listening" list on the landing
  page or in an account area belongs to the later personal library feature.
- Playback continuity covers in-site navigation in one tab. A full reload, a new tab or leaving the
  site stops audio; the offer to continue covers the return. Restoring a paused player after a
  reload is not part of this feature.
- How a production recording gets into storage (upload, transcoding, an administrative screen) is
  out of scope. A book without a recording says so (FR-007).
- The development stand-ins have the real durations, so in development the running time the
  catalogue declares and the recording's actual duration agree. Where they ever differ, the player
  shows and seeks within the recording's actual duration.
- Real recordings for every catalogue book exist outside the repository, each with its own chapter
  structure. Only «Стратегія і тактика лідерства» gets its real chapter list in this feature; the
  other books keep their current single chapter until their audio arrives.
- One recording per chapter is enough. Adaptive quality for poor connections is deferred, as the
  architecture document records.
- Offline downloads, sleep timer, bookmarks within a book, listening history and statistics are
  out of scope.
- Behaviour when another app or a phone call takes the audio, and when headphones are unplugged,
  follows the operating system; the player pauses when told to and does not resume on its own.
- Concurrent playback of one account on several devices is allowed; limiting it is a later
  decision if abuse appears.
