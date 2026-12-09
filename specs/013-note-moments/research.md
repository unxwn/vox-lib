# Research: A Note's Moment, Chosen and Changed, and a Draft That Survives

Each entry: the decision, why, and what else was weighed. Clarifications in the spec are referred
to as "C1" to "C5" in the order they appear there.

## R1. The preview plays on a second audio element, never on the player's own

**Decision**: `PlayerProvider` renders a second `<audio preload="none">` beside the player's
element and exposes `preview(book, chapterPosition, offsetSeconds)` and `stopPreview()` through
the player context. The preview asks for its own short-lived address (`recordingAccess` from
`frontend/src/api/listening.ts`, called directly, not through `RecordingAddresses`), plays from the
chosen moment at the listener's speed, and stops when the element's `currentTime` reaches the
moment plus three seconds (checked on `timeupdate`) or on `ended`. Stopping pauses the element,
removes its `src` and calls `load()`, as `detach` does for the main element. The logic lives in a
small class, `PreviewPlayer` in `frontend/src/player/preview.ts`, which the provider owns as it owns
`RecordingAddresses`.

**Why**: FR-004 asks that a preview leave the saved position, the way back (012) and the player's
chapter and place untouched. On the player's own element that means suspending, then undoing,
everything that listens to it: the `pause` handler saves the position (`sync.save()`), the 15-second
timer saves while `wantsToPlay`, `pagehide` saves, `ended` advances chapters, `onTrouble` recovers,
the sleep timer counts on `playing`, the media session mirrors every state, and `switchTo` saves a
chapter change at once. Each would need a "previewing" exception, and every future listener on the
element (012's jump history is one) would need it too. A second element is outside all of them by
construction: `PositionSync` reads only the main element's refs (`snapshotReader`), so nothing the
preview does can be reported. 012 does not have to exist, or know about previews, for this to hold.

**Ordering, concretely, inside `preview`**:

1. Synchronously, inside the press: `previewer.unlock()` calls `play()` on the empty preview
   element, which is how WebKit lets an element play later after an `await` (005 research R5, the
   same reason `unlock` exists for the main element).
2. If the player is playing (`wantsToPlay.current`), `interrupt()` then `pause()`, so a fading sleep
   timer is ended as by any action and the main element's own `pause` saves the position it truly
   has. iOS also pauses one element when another starts, so the main element must already be paused
   when the preview plays, or its `pause` handler would fire from the platform. `noteEpoch` is not
   bumped: a note sheet's hold made before the preview stays valid, so closing the sheet still
   resumes playback where it was (011 FR-011).
3. `await recordingAccess(slug, position)`; a token drops an answer superseded by a newer preview or
   by `stopPreview`.
4. Apply the address, `playbackRate` and `preservesPitch` from `state.rate`, `currentTime` = the
   start (see below), `play()`.

**Start and length**: the start is `min(offsetSeconds, max(0, chapterLength - 3))`, so a moment at
the chapter's end still gives three seconds to hear. Three seconds are measured in the recording
(`currentTime`), not on the wall clock, so at 2× the listener hears the same three seconds of text
in half the time.

**What stops a preview**: its own end; a newer preview; `stopPreview()` (the editor closing, «Готово»,
«Скасувати»); the main element's `playing` event (a lock-screen play); `clear()` on sign-out.

**Availability** (spec edge case "player loading or failed"): `preview` is offered only when the
book has a recording and the player's status is not `loading`, `recovering`, `failed` or
`signedOut`. The reasons are sentences in `contracts/ui.md`. A failed grant is reported back as an
outcome and said next to the button.

**Sleep timer** (C1): the main element is paused during a preview, which holds the timer
(`onSleepHold`); the preview element has no sleep listeners, so it is neither counted nor stopped.

**Media session**: the page's `navigator.mediaSession` metadata and handlers belong to the main
element and are not touched. After a preview, `mediaSession.mirror('paused')` is called again, so
a platform that showed the short preview in its media notification goes back to the paused book.
This cannot be asserted in Playwright and is checked by hand (quickstart).

**Alternatives considered**:

- *The player's own element with a "previewing" flag*: rejected for the reasons above; it is also
  the design most likely to break silently when 012 adds its jump history to `seekTo` and
  `switchTo`.
- *Web Audio decoding of a range*: needs CORS on storage and reading bytes from script, which the
  player deliberately avoids (005: no `crossorigin`), and is far more code.
- *Media fragment `#t=from,to` on the address*: the end time is honoured inconsistently across
  browsers, and the signed address's query would need the fragment appended after signing; the
  `timeupdate` check is simpler and the same everywhere.

## R2. The moment editor is a `PlayerSheet`, nested in the note sheet when there is one

**Decision**: The editor is a `PlayerSheet` titled «Момент нотатки», opened from the moment button.
At 40em and wider, `PlayerSheet` already stands above its opener and is centred on it (or centred in
the viewport when there is less than `SHEET_ROOM` above), which is the popover the owner described;
below 40em it rises from the bottom, which is the sheet the spec asks for on a phone. In the note
sheet it is a second modal `<dialog>` over the first; on the book page, in a note's edit, it is the
only one. Escape fires `cancel` on the topmost modal dialog only, but React bubbles its synthetic
`cancel` through the component tree, so `PlayerSheet`'s `onCancel` ignores a `cancel` whose target is
not its own dialog; otherwise one Escape would close the editor and the note sheet. `PlayerSheet` gives focus
back to its opener, the moment button, when it unmounts (FR-006).

**Why**: one dialog component, already tested for focus return, Escape, backdrop presses and
placement (011 R4), and a native modal dialog contains focus with no hand-written trap. A non-modal
`popover` would need its own focus handling, and inside the note sheet it would compete with the
sheet's modality.

**Alternatives considered**: the Popover API with `popover="auto"` (light dismiss comes free, focus
containment does not, and a phone layout would be a second component); an inline disclosure inside
the note sheet (the sheet's height is already `SHEET_ROOM`, the tallest of all sheets, and the
editor's controls would double it on a phone).

## R3. The editor has its own polite status region

**Decision**: The editor's announcements (C5: nudges, the time field, the chapter, «Поточна
позиція») go to a `role="status"` region inside the editor's dialog, present from its first render
and empty until something changes. The player's own region (`announce`) is used only after the
editor has closed, as 011 does for «Нотатку збережено».

**Why**: `showModal()` makes everything outside the dialog inert, and inert content leaves the
accessibility tree. The player's region is outside every sheet, so while a modal sheet is open
screen readers may not announce it at all. The same region text is repeated after a short clear
when the same value is set twice, as `announce` does, so a second «−5 с» to the chapter's start is
still heard.

**Alternatives considered**: moving the player's region into the top dialog while it is open
(fragile and moves a region screen readers already track); `aria-live` on the visible time readout
(it changes on every slider step too, which C5 says must not be spoken twice).

## R4. The slider: a native range with a 5-second step and handled keys

**Decision**: `<input type="range" min=0 max={chapter length rounded up to 5} step=5>`, its value
the moment and its `aria-valuetext` `positionInWords(moment, length)`. Arrow keys move exactly 5
seconds from the moment, Shift with an arrow 15, Page Up and Page Down 60, Home and End to the
chapter's start and end, every key handled with `preventDefault` (as `PositionSlider` does with 10
and 60). A drag or an assistive technology's increment moves on the 5-second grid. Every value is
clamped to the chapter's real length. The slider sets the moment on `input`, since nothing is
fetched while it moves.

**Why**: a step of 1 would make a screen reader's swipe move one second, and a step of 5 with a
value off the grid is what the player's slider already lives with. Handling the keys keeps a moment
of 33:12 moving to 33:07 rather than snapping to 33:05.

**Chapter length**: the catalogue's `runningTimeSeconds` for every chapter, whether or not it is the
one the player has loaded, so the editor behaves the same in the player and on the book page. A
moment past it is shown at the end (C4) and kept until changed.

## R5. Reading a typed time

**Decision**: a pure function `parseClock(text)` in `frontend/src/notes/moment.ts` accepts `m:ss`
and `mm:ss` (minutes of any size, seconds 00 to 59) and `h:mm:ss` (minutes and seconds 00 to 59),
with surrounding spaces ignored and `.` accepted in place of `:` (the Ukrainian keyboard has no
colon without Shift). Anything else is not a time. A time past the chapter's length is refused as
outside the chapter. The field applies on `blur` and on Enter (Enter is handled and does not
submit or press «Готово»). The field is `type="text"` with `inputmode="text"`, `autocomplete="off"`,
`spellcheck="false"`, since a numeric keypad on iOS has no `:`.

**Alternatives considered**: `<input type="time">` (a time of day, with AM/PM in some locales and
no hours past 23 in a useful form); three number fields (three stops for the keyboard where one
will do).

## R6. The notes API: PUT replaces the chapter, the moment and the text together

**Decision**: `PUT /api/account/notes/{bookSlug}/{noteId}` takes `{ chapterPosition, offsetSeconds,
text }`, all three required, validated as POST validates them. A chapter position the book does not
have answers **400** with `errors.chapterPosition`, not 404. `INoteStore.UpdateTextAsync` becomes
`UpdateAsync(accountId, noteId, chapterId, offsetSeconds, text, updatedAt)`, and
`BookNotes.ChangeTextAsync` becomes `ChangeAsync`. `createdAt` never changes; `updatedAt` moves on
every change, the moment included (spec, Key Entities). No migration: `chapter_id` and
`offset_seconds` exist already and only become writable.

**Why**: PUT is a replacement of the resource's writable fields, which is what the edit form holds:
it always shows all three. Partial updates would add an "absent means unchanged" rule nothing asks
for. The 400 on PUT is deliberate: the address names a note that exists, and a 404 there would be
read by the client as "the note is gone" and remove it from the list (`NotesProvider.change`). A
field the book cannot accept is a validation problem, and the client already tells a field-naming
400 apart from the antiforgery 400 (`interpret` in `frontend/src/api/notes.ts`). POST keeps its
404 for an unknown chapter, as 011 specified, and the composer handles that answer (R9).

**Alternatives considered**: PATCH with optional fields (a second semantics for one form); keeping
PUT `{ text }` and adding `PUT …/{noteId}/moment` (two requests for one «Зберегти», which can half
succeed).

**Compatibility**: a client from before this change sends `{ text }` alone and receives 400 naming
`chapterPosition` and `offsetSeconds`; it shows its generic change failure. Nothing is deployed to
production yet, and frontend and API ship together.

## R7. The draft: `sessionStorage`, one key, one draft per book

**Decision**: `frontend/src/notes/noteDraft.ts` keeps drafts under one `sessionStorage` key,
`voxlib.noteDrafts`, as `{ version: 1, drafts: NoteDraft[] }` (data-model.md), the same shape and
the same defensive reading as `voxlib.pendingPositions` (`positionSync.ts`): every access is caught,
and storage that is missing or refuses simply keeps nothing. Functions take the storage as an
argument with `sessionStorage` as the default, so `node --test` can pass a fake. One draft per
book: writing one replaces any other for the same book, whoever wrote it.

**When it is written** (FR-010): when a create or a change answers `signedOut`, and from then on at
every change of the text or the moment while that sheet or edit stays open, and once more when
«Увійти і зберегти» is pressed. Not before the first failure: a draft is the answer to a session
that ended, not autosave.

**When it ends** (C3): the note is saved; «Скасувати», Escape, the close button or the backdrop
close the sheet or edit (an explicit choice to drop the text, as in 011); a different account
signs in in this tab (FR-012); the tab closes (`sessionStorage`).

**Binding to the account**: the signed-in email the session reports, which is what every other
per-account client store already uses (`NotesProvider`, `PositionSync`). The draft records the
email of the store's account when the failure happened (`latest.account` in `NotesProvider`, which
is kept while `kept`). On any change of the signed-in account to a non-null one, drafts of every
other account are removed before anything renders them (`NotesProvider`'s account effect).

**A tab opened from this one** (Chrome and Firefox copy `sessionStorage` into a tab opened by a
link or `window.open`) starts with a copy of the draft. Both tabs may then restore it; the second
save makes a second note with the same text, which the person sees in the list and can delete. Not
guarded against: it needs a session that ended, a draft, and a tab opened from the page in between.

**Why per tab**: the spec's assumption: a shared device does not keep somebody's note after the
tab is closed. `localStorage` would outlive the tab, and sync across devices is out of scope.

**Alternatives considered**: keeping the draft in memory only (lost on the reload that a sign-in
round trip can involve, for example after confirming an address from a mail); `localStorage` with
an expiry (outlives the tab, which the spec rules out).

## R8. The sign-in round trip returns to the book's page, where the draft is restored

**Decision**: «Увійти і зберегти» is a link to `/sign-in?returnTo=/books/{slug}`. Pressing it writes
the draft, closes the sheet or edit **without** resuming playback, and follows the link. The
sign-in page already returns to `returnTo` with `state: { focus: 'listen' }` (002 FR-009,
`frontend/src/routes/sign-in.tsx`), and the book route already moves focus to the listening control
on that state. The book page calls `useNoteDraftRestore` (`frontend/src/notes/NoteDraftRestore.tsx`), which restores when all of these hold: the
session is signed in as the draft's account, a draft exists for this book, the book's notes have
been read (`status === 'ready'`), and nothing is being written (`NotesProvider`'s hold count is 0).

- A new note's draft opens the note sheet (`useNoteComposer(book).compose(opener, draft)`) with the
  draft's chapter, moment and text, focus in the field, and the line «Нотатку відновлено. Її ще не
  збережено.» described by the field. The opener is the book page's listening control (the
  element 002 returns focus to), or the page heading when the book has no recording.
- An edit's draft opens that note's edit under «Мої нотатки», with the draft's text and moment and
  the same line. Only the book page's list restores an edit; the player's notes tab never does, so
  one draft is never open twice.
- An edit's draft whose note is no longer listed opens the note sheet as a new note, with
  «Цієї нотатки вже немає, тож текст відкрито як нову нотатку.»
- Nothing is saved until the person presses save (FR-011).

**Why the book page and not the page the person was on**: the spec's scenario returns "to the same
book", the book page is the one place both kinds of draft can be shown (the list for an edit, a
sheet for a new note), and it does not depend on the player still holding the book after a reload.
Restoring on any sign-in of the same account, not only through the link, covers the person who
reloaded and signed in from the header (SC-004). The hold count check is what keeps the restorer
from opening a second sheet while the original one is still open after a session that came back
by itself.

**Closing without resuming**: `useNoteComposer`'s close takes `{ resume: false }` for this one exit.
Resuming would ask for a recording address on a session that has ended, which would fail as
«Сеанс завершився» in the player as well.

**Alternatives considered**: a `?note=restore` marker passed through `returnTo` (the restore would
then miss the header sign-in after a reload, and a stale marker in history could reopen a sheet);
signing in inside the sheet (duplicates 002's sign-in page, its confirmation and lockout handling).

## R9. Refusals while saving, and the chapter that has gone

**Decision**: `NoteWrite` gains one result, `noChapter`: a 400 whose `errors` name
`chapterPosition` (PUT), or a 404 on POST. On it, the sheet or edit says «Цього розділу вже немає в
книжці. Оберіть інший розділ.», keeps the text and the time, and reads the book again
(`fetchBook(slug)`) so the editor's chapter list is the current one (spec edge case). Until that
answer lands, the old list stays. A 404 on PUT keeps meaning "the note is gone" (011).

**Why**: a POST 404 cannot be told apart from "no such book" without reading the problem's title,
which is brittle; a book that has left the catalogue under an open sheet is rarer still, and the
same sentence with a reread book that fails is honest enough (the reread failing leaves the list
and the sentence as they are).

## R10. Copying the text

**Decision**: «Скопіювати текст» calls `navigator.clipboard.writeText(text)` inside its click
handler, with nothing awaited before it. Success says «Текст скопійовано» in the sheet's or edit's
own status line; a rejection, or a browser without `navigator.clipboard`, says «Браузер не дозволив
скопіювати. Текст виділено, скопіюйте його самі.», focuses the field and selects its whole text.
Nothing else in the site writes to the clipboard (FR-014).

**Why**: browsers allow a clipboard write only with transient user activation, which a press
gives and an awaited server answer does not (Safari in particular); this is why the owner's
automatic copy was not adopted (spec, Why).

## R11. Where 012 meets this feature

**Decision**: nothing in 013 depends on 012. The preview never calls `seekTo`, `switchTo` or
`resume`, which are where 012's way back is recorded, so FR-004's "the way back" holds whether 012
lands before or after. The two features touch the same files (`NoteList.tsx`, `PlayerProvider.tsx`,
the player context's type); whichever merges second rebases and keeps both changes. 012's
specification renames the note's play button to «Слухати звідси»; 013 does not touch that button's
name, so the rename stays 012's.
