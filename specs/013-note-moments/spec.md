# Feature Specification: A Note's Moment, Chosen and Changed, and a Draft That Survives

**Feature Branch**: `feature/note-moments`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "A note shows its time, but there is no way to change it. Pressing the
time should open a menu with keyboard shortcuts to nudge it by a small step, and a full way (a
button, a slider or similar) to set any time within the chapter, or move the note to another
chapter: somebody listening to chapter 2 may remember something in chapter 1. Also: when the
session ends while a note is written, the save fails and the text just stays; warn properly, tell
the person to copy it and sign in again, or copy it for them."

## Why

011 made a note remember the moment the sheet was opened, and nothing else. In practice that moment
is a few seconds late (the thought comes after the sentence), and some notes belong elsewhere: a
listener in chapter 2 remembers something from chapter 1. Today the only remedy is to delete the
note and write it again at a moment they have to reach by scrubbing.

011 also kept the text when the session ends under a note being written, but left the person with a
message and no way forward: signing in means leaving the page, which loses the text. The owner
suggested copying it to the clipboard automatically. That is not offered here: a browser lets a
page write the clipboard only right after the person presses something, and Safari refuses it once
the save has waited for the server; overwriting what somebody copied themselves is also unkind. The
text is kept on the device instead, and copying is a button the person presses.

## Clarifications

### Session 2026-12-08

The owner asked for planning without questions, so these are the recommended answers, chosen by the
author and each to be confirmed with the owner in review.

- Q: What happens to playback around a preview, when the book is playing or another book is loaded
  (US3 scenario 3), and does the sleep timer see the preview? → A: The preview plays on an audio
  element of its own and never moves the player. If the player is playing when «Прослухати» is
  pressed, it is paused first and stays paused afterwards: nothing resumes on its own. The sleep
  timer counts only the player's own playback, so a preview neither counts toward it nor is stopped
  by it, and the paused player holds it. (recommended, to confirm with the owner)
- Q: Which chapters can a note move to, given that a book's recording is all or nothing (005
  research R6)? → A: Every chapter of a book that has a recording. A book without one (its recording
  withdrawn after the notes were written) keeps each note in its chapter: the chapter list is shown
  and cannot be changed, the time can still be set over the catalogue's running time, and
  «Прослухати» is unavailable and says why. (recommended, to confirm with the owner)
- Q: Where and when is a kept draft restored, and what ends it? → A: On the book's page, whenever
  the draft's own account is signed in in this tab, however the person signed in: a new note in the
  note sheet, an edit on its note under «Мої нотатки», or as a new note in the sheet when that note
  has since been deleted. «Увійти і зберегти» signs in and returns to that page. A draft ends when
  its note is saved, when the person presses «Скасувати» (or Escape, or closes the sheet), when
  another account signs in, or when the tab closes. (recommended, to confirm with the owner)
- Q: A moment past the end of a chapter (its recording replaced by a shorter one): what does the
  editor show and where does it play? → A: The editor shows it at the chapter's end and keeps the
  stored value until the person changes it; playing from it behaves as any saved point past the end
  does today (005 edge cases: the chapter starts from its beginning). The earlier wording "plays
  from the chapter's end" was wrong about today's behaviour. (recommended, to confirm with the
  owner)
- Q: FR-005 asks for every change of the moment to be announced: is the slider announced twice? →
  A: No. The slider's own value text is what a screen reader says as it moves, so slider keys add
  no announcement of their own. The nudge buttons, the time field, the chapter choice and «Поточна
  позиція» change the moment without moving focus to the slider, and each of those announces the
  new value once through the polite status region. (recommended, to confirm with the owner)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Fix the moment while writing (Priority: P1)

A listener presses «Нотатка» at 33:12; the thought was about a sentence that started at 33:04. In
the sheet the moment reads «Розділ 4, 33:12» as a button. Pressing it opens the moment editor:
buttons «−15 с», «−5 с», «+5 с», «+15 с», a slider across the whole chapter, a time field, and the
chapter. They press «−5 с» twice, press «Прослухати» to hear three seconds from 33:02, and press
«Готово». The note is saved at 33:02.

**Why this priority**: every note is written a few seconds late; this is the most common fix.

**Independent Test**: open the note sheet, change the moment by each means, save, and confirm the
note lists and plays from the new moment.

**Acceptance Scenarios**:

1. **Given** the note sheet open at chapter 4, 33:12, **When** the listener presses the moment,
   **Then** the moment editor opens with focus on the slider, which stands at 33:12.
2. **Given** the editor open, **When** they press «−5 с» twice, **Then** the moment reads 33:02 and
   the change is announced politely.
3. **Given** focus on the slider, **When** they press the left or right arrow, **Then** the moment
   moves by 5 seconds; with Page Up or Page Down by 1 minute; with Home or End to the chapter's
   start or end.
4. **Given** the editor open, **When** they type «32:50» in the time field and leave it, **Then**
   the moment is 32:50; a time outside the chapter or not a time is refused in words and the moment
   stays.
5. **Given** the editor open, **When** they press «Прослухати», **Then** three seconds play from the
   chosen moment and playback stops again, leaving the book's own position where it was.
6. **Given** a changed moment, **When** they press «Готово», **Then** the sheet shows the new moment
   and saving stores it; **When** they press «Скасувати» or Escape instead, **Then** the moment is
   what it was before the editor opened.
7. **Given** a moment changed in the editor, **When** they press «Поточна позиція», **Then** it is
   set back to where the player stands.

---

### User Story 2 - Move a note to another chapter (Priority: P2)

A listener in chapter 2 remembers something from chapter 1. In the moment editor they choose
«Розділ 1» from the chapter list, set 12:40 on the slider, and save. The note is listed under
chapter 1, in book order.

**Why this priority**: less common than a few seconds' correction, but impossible today.

**Independent Test**: create a note in one chapter, move it to another, and confirm it lists in
the new place and plays from there.

**Acceptance Scenarios**:

1. **Given** the editor open, **When** the listener chooses another chapter, **Then** the slider and
   the time field span that chapter and the moment starts at that chapter's 0:00.
2. **Given** a chapter with no recording, **When** the chapter list is shown, **Then** it is listed
   but cannot be chosen, and says why.
3. **Given** a note moved to chapter 1, **When** the notes are listed, **Then** it appears in book
   order under its new chapter, in the player and on the book page.

---

### User Story 3 - Change the moment of a saved note (Priority: P2)

A listener sees a note from yesterday whose moment is off. «Змінити» on the note now changes its
moment as well as its text, with the same editor.

**Why this priority**: the same need as US1 and US2, met after the fact.

**Independent Test**: edit an existing note's moment only, its text only, and both, and confirm
each is saved and announced.

**Acceptance Scenarios**:

1. **Given** a saved note, **When** the listener presses «Змінити», **Then** the edit shows the text
   field and the moment button, and the moment editor works as in US1 and US2.
2. **Given** only the moment changed, **When** they save, **Then** «Нотатку змінено» is announced
   and the note's place in the list follows its new moment.
3. **Given** the playing book is a different one, **When** they use «Прослухати» on a note of this
   book's page, **Then** the preview plays this book's chapter for three seconds and the other book
   resumes nothing on its own.

---

### User Story 4 - A note survives the end of a session (Priority: P1)

A listener writes a long note; in another tab they sign out, or the session expires. They press
«Зберегти нотатку». The sheet says «Сеанс завершився, тож нотатку не збережено. Текст лишився на
цьому пристрої.» with two actions: «Увійти і зберегти» and «Скопіювати текст». They sign in and
land back on the book with the sheet open, the text and moment as they were, and press save.

**Why this priority**: losing written text is the worst outcome a note can have; 011 kept it on
screen but gave no way forward.

**Independent Test**: end the session under an open sheet, save, sign in through the offered
action, and confirm the note is restored and can be saved; repeat with another account and confirm
nothing is restored.

**Acceptance Scenarios**:

1. **Given** the session has ended, **When** the listener presses save, **Then** the message and
   both actions appear, focus goes to the message, and the text and moment stay in the sheet.
2. **Given** that message, **When** they press «Скопіювати текст», **Then** the text is on the
   clipboard and «Текст скопійовано» is announced; if the browser refuses, they are told so and
   the text is selected so they can copy it themselves.
3. **Given** that message, **When** they press «Увійти і зберегти» and sign in to the same account,
   **Then** they return to the same book with the sheet open, the text and the moment restored,
   and nothing saved until they press save.
4. **Given** a kept draft, **When** a different account signs in on this device, **Then** the draft
   is discarded and nothing of it is shown.
5. **Given** a kept draft, **When** the browser tab is closed, **Then** the draft is gone.
6. **Given** an edit of a saved note was interrupted the same way, **When** the listener signs back
   in, **Then** the edit is restored on that note in the same way.

---

### Edge Cases

- **The chapter's recording was replaced by a shorter one** between choosing and saving: a moment
  beyond the end is saved as chosen; the editor shows it at the chapter's end, and playing from it
  starts the chapter from its beginning, as any saved point past the end does (005).
- **The note's chapter is removed** while the editor is open: saving is refused in words, the
  text and the time stay, and the editor's chapter list is read again so it offers the remaining
  chapters.
- **Preview while the player is loading or failed**: «Прослухати» is unavailable and says why; the
  moment can still be set.
- **The sleep timer and a preview**: the player is paused while a preview plays, which holds the
  timer; the preview is neither counted nor stopped by it (Clarifications).
- **Nudging past the chapter's start or end** stops at 0:00 or at the end; it never crosses into the
  next chapter.
- **A very long chapter** (hours): the slider's arrow step stays 5 seconds; the time field accepts
  hours («1:02:30»).
- **Phone**: the editor is a sheet over the note sheet, not a popover; every control meets the
  target size.
- **The session ends while the moment editor is open**: the same as US4; the moment chosen so far
  is part of the draft.
- **Several drafts**: one per book; a new draft for the same book replaces the old one.

## Requirements *(mandatory)*

### Functional Requirements

**Choosing the moment**

- **FR-001**: The moment in the note sheet and in a note's edit MUST be a button naming the chapter
  and time («Розділ 4, 33:12»), which opens the moment editor.
- **FR-002**: The moment editor MUST offer: nudge buttons −15, −5, +5 and +15 seconds; a slider over
  the chosen chapter (arrow keys 5 seconds, Page Up and Page Down 1 minute, Home and End the
  chapter's ends); a time field accepting m:ss and h:mm:ss; the chapter; «Поточна позиція»;
  «Прослухати»; «Готово» and «Скасувати».
- **FR-003**: Nudging and the slider MUST stay within the chosen chapter.
- **FR-004**: «Прослухати» MUST play three seconds from the chosen moment and stop, without
  changing the book's saved position, the way back (012), or the chapter and place the player holds.
  A player that is playing is paused first and is not resumed by the preview (Clarifications).
- **FR-005**: Every change of the moment MUST be announced politely with the new value, once: the
  slider through its own value text, every other control through the status region; a refused time
  MUST be explained next to the field.
- **FR-006**: «Скасувати» and Escape MUST restore the moment from before the editor opened, and
  return focus to the moment button.
- **FR-007**: A note MUST be movable to any chapter of its book that has a recording; chapters
  without one are listed and not choosable. Recording is all or nothing per book (005 R6), so in
  practice either every chapter is choosable or the chapter is fixed (Clarifications).

**Changing a saved note**

- **FR-008**: Editing a note MUST allow changing its text, its moment and its chapter, separately or
  together, with the same limits as creating (011 FR-012). This replaces 011 FR-016's "only the
  text".
- **FR-009**: A changed note MUST take its place in book order everywhere it is listed.

**A draft that survives the session**

- **FR-010**: When saving fails because the session has ended, the sheet MUST say so in words with
  «Увійти і зберегти» and «Скопіювати текст», keep the text and the moment, and keep them as a draft
  on this device for this tab only.
- **FR-011**: «Увійти і зберегти» MUST lead to signing in and back to the same book with the sheet
  (or the note's edit) restored, without saving on its own.
- **FR-012**: A draft MUST be restored only to the account that wrote it; signing in as another
  account MUST discard it.
- **FR-013**: «Скопіювати текст» MUST copy only on the person's press, announce the result, and fall
  back to selecting the text when copying is refused.
- **FR-014**: The site MUST NOT write to the clipboard without the person's press.

**Throughout**

- **FR-015**: Every new control MUST meet the site's accessibility bar (Constitution I): names that
  match what is drawn, keyboard reachable, focus returned where it came from, targets and contrast
  as the rest of the player, and forced colours supported.

### Key Entities

- **Book note** (011): its chapter and moment become changeable; nothing else changes. Its last
  changed time moves on a moment change too.
- **Note draft** (on the device, for one tab): the book, the account it belongs to, the note it
  edits if any, the text, the chapter and the moment.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Moving a note's moment by up to 15 seconds takes at most two presses after opening the
  editor.
- **SC-002**: Moving a note to another chapter and a chosen time takes under 20 seconds for a
  listener who knows where it goes.
- **SC-003**: Every function of the moment editor can be used by keyboard alone, and every change is
  announced.
- **SC-004**: No note text is lost when the session ends while it is written: in 100% of test runs
  the text is restored after signing in again to the same account.
- **SC-005**: No draft is ever shown to an account other than its writer, proven by a test that
  signs in as a second account.

## Assumptions

- The moment editor's nudge steps (5 and 15 seconds) and preview length (three seconds) are
  defaults; the owner can change them.
- The draft is kept for the tab only, so a shared device does not keep somebody's note after the
  tab is closed.
- The way back (012) is not affected by a preview; if 012 is not yet built, FR-004 still holds for
  the saved position.
- Signing in already returns a person to the page they came from (002); restoring the sheet is new.

## Out of Scope

- Notes with a range (from and to) rather than a moment.
- Notes on a book that is not the playing one from inside the player (the book page already lists
  them).
- Syncing drafts across devices.
