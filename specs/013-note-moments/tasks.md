# Tasks: A Note's Moment, Chosen and Changed, and a Draft That Survives

**Input**: spec.md (with Clarifications C1 to C5), plan.md, research.md (R1 to R11), data-model.md,
contracts/notes.md, contracts/ui.md, quickstart.md, all in `specs/013-note-moments/`.

**Format**: `- [ ] T### [P?] [Story] Description with file path`. [P] = can run in parallel with
the other [P] tasks of its phase (different files, no dependency on an unfinished task). Tests are
written before the code they test and must be run and seen to fail first.

**Order**: Phase 1 → Phase 2 → US1 (P1) → US4 (P1) → US2 (P2) → US3 (P2) → Polish. One
implementation agent can do the whole list; the full suites run once, in the last phase.

**Rules for every task**: Ukrainian UI strings exactly as `contracts/ui.md` writes them, all of them
in `frontend/src/notes/messages.ts`; English code comments in the repository's explanatory style;
no em dashes or double hyphens in prose or comments; colours only from `tokens.css`; no
`aria-label` that differs from drawn text; every new region that holds text is opaque.

## Phase 1: Setup

- [ ] T001 Read `CLAUDE.md` (Gotchas in full), `.specify/memory/constitution.md`, and every file in
  `specs/013-note-moments/`. Then read the code this feature changes:
  `frontend/src/notes/*.tsx`, `frontend/src/notes/messages.ts`, `frontend/src/api/notes.ts`,
  `frontend/src/player/PlayerSheet.tsx`, `frontend/src/player/PlayerProvider.tsx` (the refs at the
  top, `pauseForNote`, `resumeAfterNote`, `unlock`, `clear`, the element's event effect),
  `frontend/src/player/PositionSlider.tsx` (key handling to copy), `frontend/src/routes/book.tsx`,
  `frontend/src/routes/sign-in.tsx` (`returnTo`), the backend files under
  `backend/src/*/Notes/`, `backend/tests/VoxLib.Api.Tests/Notes/`, and
  `frontend/tests/a11y/notes.spec.ts` with `frontend/tests/a11y/support.ts`
  (`endSessionUnderPage`) and `frontend/tests/a11y/session-fixture.ts` (`signIn`, `goodPassword`)
- [ ] T002 Make sure the stack is up for the browser tests: `curl -s localhost:5080/health`
  answers and port 5173 serves; otherwise start `pnpm dev` detached as CLAUDE.md describes, wait for
  the API, warm the web server with one visit. Run `CI=true pnpm install --frozen-lockfile` first if
  `node_modules` is missing

## Phase 2: Foundational (blocks every story)

**Purpose**: the PUT that carries a moment, the client call and store that use it, and the pure
moment arithmetic every story's editor needs.

### Backend: PUT replaces chapter, moment and text (contracts/notes.md, research R6)

- [ ] T003 Write the failing endpoint tests in
  `backend/tests/VoxLib.Api.Tests/Notes/NotesApiTests.cs`, each with the name `contracts/notes.md`
  gives it:
  `Moving_a_note_changes_its_chapter_moment_and_place_in_the_list_and_keeps_created_at` (two notes
  in chapter 2; move the later one to chapter 1 at 760; the PUT answers 200 with
  `chapterPosition` 1, `chapterTitle` of chapter 1, `offsetSeconds` 760, `createdAt` equal to the
  original, `updatedAt` later; the list now has it first);
  `Changing_only_the_text_keeps_the_chapter_and_moment_and_moves_updated_at` (replaces
  `Changing_the_text_moves_updated_at_and_nothing_else`: send the same chapter and moment with new
  text);
  `A_change_without_a_chapter_or_moment_is_refused_naming_each_field` (body `{ text }` only → 400,
  `ErrorFieldsAsync` contains `chapterPosition` and `offsetSeconds`; the note is unchanged);
  `A_change_to_a_chapter_the_book_does_not_have_is_refused_naming_chapterPosition_and_changes_nothing`
  (`chapterPosition` 99 → 400 naming `chapterPosition` only; GET shows the note as it was);
  `A_change_to_a_negative_moment_is_refused_and_changes_nothing`. Update every existing PUT call in
  the file (empty text on change, another account's note, another book's note, the antiforgery
  test) to send `{ chapterPosition, offsetSeconds, text }`, keeping what each asserts. Run
  `dotnet test backend/VoxLib.slnx --filter "FullyQualifiedName~Notes"`: the new tests fail
- [ ] T004 [P] In `backend/src/VoxLib.Model/Notes/INoteStore.cs` replace `UpdateTextAsync` with
  `Task<BookNote?> UpdateAsync(Guid accountId, Guid noteId, Guid chapterId, int offsetSeconds,
  string text, DateTimeOffset updatedAt, CancellationToken cancellationToken)` and say in its
  summary that it replaces the chapter, the moment, the text and the time of the change, nothing
  else. In `backend/src/VoxLib.Model/Notes/BookNote.cs` change the class summary ("The moment never
  changes; only the text does") and the `UpdatedAt` summary to say a change of chapter or moment
  moves it too
- [ ] T005 [P] In `backend/src/VoxLib.Dal/Notes/BookNoteStore.cs` implement `UpdateAsync` in place
  of `UpdateTextAsync`: same account-scoped lookup, set `ChapterId`, `OffsetSeconds`, `Text`,
  `UpdatedAt` (UTC), save, return `ToDomain(row)`
- [ ] T006 In `backend/src/VoxLib.Orchestrator/Notes/BookNotes.cs` replace `ChangeTextAsync` with
  `ChangeAsync(Listener listener, string slug, Guid noteId, int chapterPosition, int offsetSeconds,
  string? text, CancellationToken cancellationToken)`, checks in the order of data-model.md
  (signed in; book, note, same book → `NoSuchNote`; chapter by position in `book.Chapters` →
  `NoSuchChapter`; `BookNote.NormaliseText` → `InvalidText`; then `UpdateAsync` with
  `chapter.Id` and `Stored(clock.GetUtcNow())`). Update the `WriteNoteOutcome.Written` and
  `NoSuchChapter` summaries to cover a change
- [ ] T007 In `backend/src/VoxLib.Api/Notes/Contracts/Requests/ChangeNoteRequest.cs` make the
  record `ChangeNoteRequest(int? ChapterPosition, int? OffsetSeconds, string? Text)` with param
  docs as `CreateNoteRequest` has, pointing at `specs/013-note-moments/contracts/notes.md`. In
  `backend/src/VoxLib.Api/Notes/NotesEndpoints.cs` make `Validate` take the three values (used by
  POST and PUT), make the PUT handler validate, call `ChangeAsync`, and map `NoSuchChapter` to
  `InvalidNote` with `errors["chapterPosition"] = ["The book has no chapter at that position."]`
  (POST keeps its 404); update `WithSummary` to «Change the chapter, moment and text of one of the
  caller's notes». Run the Notes tests: all pass. Run
  `dotnet format backend/VoxLib.slnx --verify-no-changes`
- [ ] T008 Regenerate `frontend/src/api/schema.d.ts` with `pnpm --filter frontend gen:api-types`
  while the API runs (restart it if `dotnet watch` did not pick up the change, CLAUDE.md on stale
  watchers); `ChangeNoteRequest` must now hold the three nullable fields. If the generator is
  unavailable, edit only that block by hand to match

### Frontend: the call, the store, the arithmetic

- [ ] T009 [P] Write `frontend/tests/unit/noteMoment.test.ts` (node --test, imports
  `../../src/notes/moment.ts`) for the functions of T010: `parseClock` accepts «0:05», «32:50»,
  « 32:50 », «32.50», «75:10» (4510), «1:02:30» (3750); refuses «», «abc», «1:60», «1:2», «1:60:00»,
  «-1:00», «1:02:30:00»; `clampMoment(5000, 4510)` is 4510 and `clampMoment(-3, 100)` is 0;
  `nudge(3, -5, 100)` is 0 and `nudge(98, 5, 100)` is 100; `sliderDelta` maps ArrowLeft and
  ArrowDown to -5, ArrowRight and ArrowUp to 5, the same with Shift to ∓15, PageDown -60, PageUp
  60, Home to `'start'`, End to `'end'`, any other key to undefined; `sliderMax(4512)` is 4515.
  Run `pnpm --filter frontend test:unit`: it fails
- [ ] T010 [P] Create `frontend/src/notes/moment.ts` (no React, no DOM) with `parseClock(text):
  number | null`, `clampMoment(seconds, length)`, `nudge(seconds, delta, length)`,
  `sliderDelta(key, shift): number | 'start' | 'end' | undefined`, `sliderMax(length)` (rounded up
  to 5), the constants `NUDGES = [-15, -5, 5, 15]`, `PREVIEW_SECONDS = 3`, and a doc comment
  citing research R4 and R5. T009 passes
- [ ] T011 In `frontend/src/api/notes.ts` add `export type NoteFields = { chapterPosition: number;
  offsetSeconds: number; text: string }`; `createNote(slug, fields: NoteFields)`;
  `changeNote(slug, id, fields: NoteFields)` sending all three; add `{ result: 'noChapter' }` to
  `NoteWrite` with a doc line; in `interpret`, a 400 whose `errors` has `chapterPosition` is
  `noChapter`, another field-naming 400 stays `invalid`. `interpret` is shared, so pass a flag
  `onCreate` so that a POST's `notFound` is also `noChapter` (research R9) while a PUT's stays `gone`
- [ ] T012 In `frontend/src/notes/NotesProvider.tsx`: `change(slug, account, id, fields:
  NoteFields)`; on `done` apply `inBookOrder(notes.map(...))` so a moved note takes its place
  (FR-009); expose `writing: holds > 0` and `account: view.account` (the store's own account, kept
  while `kept`) on the context value, and through `useBookNotes` return `writing` and `account`;
  `useBookNotes().change(id, fields)`. Update the callers in `frontend/src/notes/NoteList.tsx`
  (`change(note.id, { chapterPosition: note.chapterPosition, offsetSeconds: note.offsetSeconds,
  text: draft })` for now) and `frontend/src/notes/NoteSheet.tsx` (create with `NoteFields`).
  `pnpm --filter frontend exec tsc -b` passes; `pnpm --filter frontend exec playwright test
  tests/a11y/notes.spec.ts` still passes

**Checkpoint**: the API moves notes; the client still behaves as 011.

## Phase 3: User Story 1, fix the moment while writing (P1) MVP

**Goal**: in the note sheet the moment is a button that opens the moment editor; nudges, slider,
time field, «Поточна позиція», a three-second preview that does not move the player, «Готово» and
«Скасувати». **Independent test**: spec US1; open the sheet, change the moment by each means, save,
and the note lists and plays from the new moment.

### Tests for User Story 1

- [ ] T013 [US1] Write `frontend/tests/a11y/note-moments.spec.ts` (serial, one account signed in
  once with `signIn` from `session-fixture.ts` and saved to
  `test-results/note-moments-state.json`, as `notes.spec.ts` does; reuse its helper patterns
  `player`, `dockNote`, `composer`, `listenAndExpand`, copying them rather than importing from a
  spec file). Cases, each a `test`:
  1. the sheet's moment is a button named «Змінити момент: {time} {chapter title}» with
     `aria-haspopup="dialog"`; pressing it opens a dialog «Момент нотатки» with focus on the slider
     «Момент у розділі», whose `aria-valuetext` names the same time (US1 scenario 1);
  2. «−5 с» twice moves the moment 10 seconds earlier; the editor's own `role="status"` says
     «Момент: …» with the new value (US1 scenario 2);
  3. on the slider ArrowLeft −5, Shift+ArrowLeft −15, PageDown −60, Home 0:00, End the chapter's
     end; no extra text in the editor's status region after slider keys (C5) (US1 scenario 3);
  4. the time field: «32:50» then Tab sets 32:50; «99:99» and «abc» are refused with the sentences
     of contracts/ui.md section 5 beside the field, `aria-invalid="true"`, the moment unchanged
     (US1 scenario 4);
  5. «Прослухати»: the second audio element (`document.querySelectorAll('audio')[1]`) plays and is
     paused again within 5 seconds; the first element's `currentTime` is the same before and after
     (±0.5); no request to `/api/account/listening-positions/` is made between the press and the
     preview's end (count requests with `page.on('request')`) (US1 scenario 5, FR-004);
  6. «Готово» closes the editor, focus is on the moment button, whose name carries the new time;
     «Зберегти нотатку» saves; the notes tab lists the note at the new time (US1 scenario 6);
  7. «Скасувати», Escape and «Закрити» each restore the earlier moment and return focus to the
     moment button; Escape leaves the note sheet open (FR-006);
  8. «Поточна позиція» after nudges sets the moment back to where the sheet opened (US1 scenario 7);
  9. nudging at 0:00 stays at 0:00 and still announces (FR-003);
  10. axe (wcag2a, wcag2aa, wcag21aa) on the open editor at 1280 and at 375 pixels: no violations;
      at 375 the dialog's bottom touches the viewport's bottom; at 1280 it does not; every
      interactive element in the dialog is at least 44 by 44 (the rule of `target-size.spec.ts`);
  11. with the preview's grant answered 503 (`page.route` on
      `/api/books/*/chapters/*/recording`, set up after the sheet is open so the player's own load
      is untouched), «Прослухати» shows «Аудіо зараз недоступне. Спробуйте пізніше.» beside it and
      nothing plays.
  Run it: it fails

### Implementation for User Story 1

- [ ] T014 [P] [US1] Add to `frontend/src/notes/messages.ts` every sentence of `contracts/ui.md`
  sections 1 to 7: `MOMENT_EDITOR` (title «Момент нотатки», labels «Момент у розділі», «Зсунути
  момент», «Час у розділі», hint «Наприклад, 32:50 або 1:02:30.», «Поточна позиція»,
  «Прослухати», «Готово», «Скасувати», «Змінити момент:»), `momentAnnouncement(seconds)` →
  «Момент: {elapsedInWords}», `MOMENT_PROBLEMS` (`notATime`, `pastEnd(length)` with `clockTime`),
  `PREVIEW_UNAVAILABLE` (loading, failed, signedOut, noRecording, network, unavailable), and
  `nudgeLabel(delta)` → «−15 с», «−5 с», «+5 с», «+15 с» (U+2212 minus)
- [ ] T015 [P] [US1] Create `frontend/src/player/preview.ts`: `export type PreviewOutcome =
  'playing' | 'signedOut' | 'notFound' | 'network' | 'unavailable'` and `class PreviewPlayer` with
  `attach(element)`, `unlock()` (calls `play()` on the empty element once per element, catching),
  `async play(slug, chapterPosition, offsetSeconds, lengthSeconds, rate): Promise<PreviewOutcome>`
  (token per call; `recordingAccess` from `../api/listening`; start =
  `Math.min(offsetSeconds, Math.max(0, lengthSeconds - PREVIEW_SECONDS))`; set `src` to the
  granted URL, `playbackRate`, `defaultPlaybackRate`, `preservesPitch`, `currentTime`; `play()`;
  a `timeupdate` listener stops at start + `PREVIEW_SECONDS`; `ended` stops), and `stop()`
  (pause, remove `src`, `load()`, drop listeners, bump the token). Doc comment: research R1, why it
  is a separate element
- [ ] T016 [US1] Wire the preview into `frontend/src/player/PlayerProvider.tsx`: render a second
  `{hydrated && <audio ref={previewRef} preload="none" />}` after the main one; own one
  `PreviewPlayer` in state like `RecordingAddresses`; add to `PlayerContextValue` and the context
  value `preview(book, chapterPosition, offsetSeconds)` and `stopPreview()` with doc comments.
  `preview` calls `previewer.unlock()` first, synchronously; then, if `wantsToPlay.current`,
  `interrupt()` and `pause()` without touching `noteEpoch`; then awaits
  `previewer.play(book.slug, chapterPosition, offsetSeconds, the chapter's runningTimeSeconds,
  rate.current)`; when the preview ends call `mediaSession.mirror('paused')` if `loaded.current`
  is not null. Stop the preview in the main element's `onPlaying` handler and in `clear()`.
  Nothing in `sync`, `noteEpoch`, `loaded`, `lastKnownTime` or `progress` is touched by any of it
- [ ] T017 [US1] Create `frontend/src/notes/MomentButton.tsx` (contracts/ui.md section 1):
  props `book`, `chapterPosition`, `offsetSeconds`, `expanded`, `onPress`, `buttonRef`; content a
  visually hidden «Змінити момент:» then the time (`clockTime`, class `count count--time`), an
  `aria-hidden` «·», the chapter title with `lang={book.language}`, an `aria-hidden` `EditIcon`;
  `aria-haspopup="dialog"`, `aria-expanded`; no `aria-label`
- [ ] T018 [US1] Create `frontend/src/notes/MomentEditor.tsx` (contracts/ui.md sections 2 to 6):
  props `book`, `initial: { chapterPosition; offsetSeconds }`, `opener` (the moment button's ref),
  `onDone(moment)`, `onCancel()`. A `PlayerSheet` titled «Момент нотатки» with `initialFocus` the
  slider; local state `moment` starting at `initial` with the offset clamped (C4) and `typed`
  text; the `aria-hidden` readout «{clockTime} з {clockTime(length)}»; the slider (range, `min` 0,
  `max` `sliderMax(length)`, `step` 5, `aria-valuetext` `positionInWords`, keys from `sliderDelta`
  with `preventDefault`, `onChange` clamps); a `role="group"` named «Зсунути момент» of four
  buttons from `NUDGES`; the time field with its hint and refusal (`role="alert"`,
  `aria-invalid`, applies on Enter with `preventDefault` and on blur); «Поточна позиція» only when
  `state.book?.slug === book.slug` (sets `state.chapterPosition` and `progress.read().elapsed`);
  «Прослухати» calling `preview` synchronously in the click handler, `aria-disabled` plus the
  reason of section 5 when the book has no recording or `state.status` is `loading`,
  `recovering`, `failed` or `signedOut`, and the failed outcome's sentence after a press; «Готово»
  → `stopPreview()`, `onDone(moment)`; «Скасувати» and the sheet's own close → `stopPreview()`,
  `onCancel()`. Its own `role="status"` region (`aria-live="polite"`, `aria-atomic="true"`)
  rendered from the first render, written by a local `say(text)` that clears and rewrites after
  100 ms when the text repeats (copy the pattern of `announce` in `PlayerProvider`); nudges, the
  time field and «Поточна позиція» call it, slider keys do not (C5, research R3). For US1 the
  chapter is shown as plain text «Розділ: {title}» where US2 will put the select
- [ ] T019 [US1] In `frontend/src/notes/NoteSheet.tsx`: hold the note's moment in state,
  initialised from `hold`; replace the `.note-where` paragraph with `MomentButton`; open
  `MomentEditor` from it (state `editing`), `onDone` sets the moment, both ends close the editor;
  `save()` creates with the moment from state. **Nested sheets**: React bubbles synthetic events
  through the component tree, so the editor's `cancel` (Escape) would also reach the note sheet's
  `onCancel` and close both. In `frontend/src/player/PlayerSheet.tsx`, make `onCancel` return
  without closing when `event.target !== event.currentTarget` (after `preventDefault`), and do the
  same in the close button's and backdrop's paths if a test shows them reaching the outer sheet;
  comment why. T013 case 7 (Escape leaves the note sheet open) proves it
- [ ] T020 [US1] Style in `frontend/src/styles/player.css`: `.note-moment` (the button: the
  moment line's look from 011 plus a visible boundary and a focus ring, 44px tall), `.moment-editor`
  and its parts (readout, full-width slider with a thumb in `--action`, nudge row, time field row,
  action rows), desktop width 26rem from `(min-width: 40em)`; `@media (forced-colors: active)`
  borders on every control and the thumb in `Highlight`. Tokens only; `pnpm lint` passes
  (`check-design-tokens.mjs`)
- [ ] T021 [US1] Run `pnpm --filter frontend exec playwright test tests/a11y/note-moments.spec.ts
  tests/a11y/notes.spec.ts`: US1's cases and every 011 notes case pass. If the composer's layout
  changed `notes.spec.ts`'s expectations of the moment line (`.note-where`), update those
  expectations to the button and say so in the commit

**Checkpoint**: US1 works alone; commit `feat(web): choose a note's moment while writing it`.

## Phase 4: User Story 4, a note survives the end of a session (P1)

**Goal**: a save that fails because the session ended offers «Увійти і зберегти» and «Скопіювати
текст», keeps a per-tab draft bound to the account, and the book page restores it after signing in
as that account. **Independent test**: spec US4; end the session under an open sheet, save, sign in
through the action, the note is restored and saves; with another account nothing is restored.

### Tests for User Story 4

- [ ] T022 [P] [US4] Write `frontend/tests/unit/noteDraft.test.ts` (imports
  `../../src/notes/noteDraft.ts`, passes a fake `Storage` built on a `Map`): keep then read
  returns the draft for its account and book; another account reads null; a second draft for the
  same book replaces the first (whoever wrote it); `dropDraft` removes one book's only;
  `dropOtherAccounts` keeps only that account's; unreadable JSON, a `version` of 2, an entry
  missing `text` all read as no drafts; a storage whose `setItem` throws makes `keepDraft` a no-op
  without throwing. Run it: it fails
- [ ] T023 [US4] Write `frontend/tests/a11y/note-drafts.spec.ts` (serial; two accounts signed in
  once each with `signIn`, their emails kept, states saved under `test-results/`; the password is
  `goodPassword` from `account-support.ts`). Cases:
  1. composer open, text typed, `endSessionUnderPage(page)`, «Зберегти нотатку»: an alert with
     «Сеанс завершився, тож нотатку не збережено. Текст лишився на цьому пристрої.» has focus, and
     a link «Увійти і зберегти» with `href` `/sign-in?returnTo=/books/{BOOK}` and a button
     «Скопіювати текст» are in it; the text and moment are still in the sheet; with clipboard
     permissions granted and a sentinel written to the clipboard before the save, the clipboard
     still holds the sentinel after the failure (US4 scenario 1, FR-014);
  2. «Скопіювати текст» with clipboard permissions granted
     (`context.grantPermissions(['clipboard-read', 'clipboard-write'])`): the clipboard holds the
     text and «Текст скопійовано» is shown; in a context without the permission and with
     `navigator.clipboard.writeText` replaced by a rejecting function through `addInitScript`, the
     refusal sentence shows and the field has focus with all its text selected (US4 scenario 2);
  3. the round trip: after case 1's state, `page.unroute` the 401s, press «Увійти і зберегти»,
     sign in on `/sign-in` with the same account: the URL is the book page, a dialog «Нотатка» is
     open with the same text and moment, «Нотатку відновлено. Її ще не збережено.» is shown, no
     POST to `/api/account/notes/` happened; pressing save stores the note and
     `sessionStorage.getItem('voxlib.noteDrafts')` holds no draft for the book (US4 scenario 3,
     SC-004);
  4. the same up to the sign-in, then sign in as the second account: no dialog opens, the text
     appears nowhere on the page, and `sessionStorage` holds no draft (US4 scenario 4, SC-005);
  5. a draft written in one page, then the page closed and a new page opened in the same context
     and signed in as the same account: nothing is restored (US4 scenario 5: `sessionStorage` is
     per tab);
  6. an edit under «Мої нотатки» interrupted the same way: after the round trip the note's edit is
     open with the draft's text and the restored line (US4 scenario 6);
  7. a draft of an edit whose note was deleted through the API before signing back in opens the
     sheet as a new note with «Цієї нотатки вже немає, тож текст відкрито як нову нотатку.»;
  8. «Скасувати» after the failure closes the sheet and removes the draft;
  9. axe on the sheet with the session-ended message shown: no violations.
  Run it: it fails

### Implementation for User Story 4

- [ ] T024 [P] [US4] Create `frontend/src/notes/noteDraft.ts` per data-model.md "NoteDraft":
  `NoteDraft` type, key `voxlib.noteDrafts`, `{ version: 1, drafts }`, `readDraft(account,
  bookSlug, storage = sessionStorage)`, `keepDraft(draft, storage)`, `dropDraft(bookSlug,
  storage)`, `dropOtherAccounts(account, storage)`, every access in `try`/`catch` and a missing
  `sessionStorage` (prerender) treated as no storage. Doc comment: research R7. T022 passes
- [ ] T025 [P] [US4] Add the sentences of `contracts/ui.md` sections 8 and 9 to
  `frontend/src/notes/messages.ts` (`SESSION_ENDED` with its two sentences, `signInAndSave`
  «Увійти і зберегти», `copyText` «Скопіювати текст», `copied`, `copyRefused`, `restored`,
  `restoredAsNew`), replacing the use of 011's `NOTE_PROBLEMS.signedOut` in the sheet and the edit
  (keep the constant only if something else still uses it)
- [ ] T026 [US4] Create `frontend/src/notes/SessionEnded.tsx`: props `bookSlug`, `text`,
  `field` (the textarea's ref), `onLeave()` (called on the link's press, before navigation),
  `messageRef`. A `div role="alert" tabIndex={-1}` with the two sentences, a React Router `Link`
  to `/sign-in?returnTo=${encodeURIComponent(`/books/${bookSlug}`)}` styled as
  `sheet__button sheet__button--primary`, and a button «Скопіювати текст» that calls
  `navigator.clipboard.writeText(text)` with nothing awaited before it, and a `role="status"` line
  for the result; on refusal or a missing `navigator.clipboard`, focus the field and `select()` it
- [ ] T027 [US4] In `frontend/src/notes/NotesProvider.tsx`, in the account effect, call
  `dropOtherAccounts(account)` whenever `account` becomes non-null, before `switchTo` (FR-012)
- [ ] T028 [US4] In `frontend/src/notes/NoteSheet.tsx`: on a `signedOut` save, `keepDraft` with
  the store's `account` from `useBookNotes`, `noteId` null (a sheet is always a new note, a
  restored edit of a deleted note included), the moment and the text, set a `sessionEnded` flag,
  render `SessionEnded` above the field and focus its message; while the flag is set rewrite the
  draft on every change of the text or the moment; a successful save `dropDraft(book.slug)`;
  «Скасувати», Escape, «Закрити» and the backdrop `dropDraft`. Change `useNoteComposer`: `compose(
  opener, restored?: { chapterPosition; offsetSeconds; text; line: string })` seeds the moment, the text and a line shown under the field and referenced by its
  `aria-describedby`; `onClose({ resume })`, where the effect's cleanup calls
  `resumeAfterNote(hold)` only when `resume` was not `false`; `SessionEnded`'s `onLeave` writes
  the draft and closes with `{ resume: false }` (research R8)
- [ ] T029 [US4] In `frontend/src/notes/NoteList.tsx` do the same for an edit: on `signedOut`,
  `keepDraft` with `noteId: note.id`, show `SessionEnded` in the edit, rewrite on change, drop on
  save and on «Скасувати»; `onLeave` ends the edit. Add an optional prop `restore?: NoteDraft` to
  `NoteList`, passed to the `NoteItem` whose `note.id` equals `restore.noteId`. The prop can
  arrive after the item has mounted, so `NoteItem` enters `editing` in an effect the first time
  `restore?.noteId === note.id` holds (a ref makes it once per mount), with the draft's text (and,
  from US3 on, its moment), the restored line shown and described by the field, and focus in the
  field
- [ ] T030 [US4] In `frontend/src/notes/BookNotes.tsx` accept `restore?: NoteDraft` and pass it to
  `NoteList` (only this list restores an edit; the player's tab never does)
- [ ] T031 [US4] Create `frontend/src/notes/NoteDraftRestore.tsx` exporting the hook
  `useNoteDraftRestore(book: BookDetail, opener: RefObject<HTMLElement | null>): { sheet:
  ReactNode; editDraft: NoteDraft | undefined }`, per research R8. It calls `useNoteComposer(book)`
  and `useBookNotes(book.slug)` (`account`, `status`, `notes`, `writing`) and `readDraft`. Once per
  mount (a ref), when the session's account equals the draft's, `status === 'ready'` and `writing`
  is false: a draft with `noteId === null` calls `compose(opener, { chapterPosition,
  offsetSeconds, text, line: restored })`; a draft whose `noteId` is among `notes` becomes
  `editDraft` (state), which `BookNotes` passes to its list; a draft whose note is not listed calls
  `compose` with the `restoredAsNew` line. It returns the composer's `sheet` to render
- [ ] T032 [US4] In `frontend/src/routes/book.tsx`, in `Book`: `const { sheet, editDraft } =
  useNoteDraftRestore(book, book.hasRecording ? listenRef : headingRef)`, render `{sheet}` at the
  end of the page's root element, and pass `restore={editDraft}` to `<BookNotes>`. Leave the existing sign-in focus effect as it is (the dialog makes the page inert;
  the sheet's own focus wins)
- [ ] T033 [US4] Style `SessionEnded` and the restored line in `frontend/src/styles/player.css`
  (the problem style of 011's `.note-problem`, a warning icon, actions on one row that wrap on a
  phone, 44px targets, a visible boundary in forced colours). Tokens only
- [ ] T034 [US4] Update `frontend/tests/a11y/notes.spec.ts`: the two 011 cases about a session that
  ends under the composer and under an edit now expect the new message and actions instead of
  «Сеанс завершився. Увійдіть, щоб записувати нотатки.»; everything else they assert stays. Run
  `pnpm --filter frontend exec playwright test tests/a11y/note-drafts.spec.ts
  tests/a11y/notes.spec.ts`: all pass

**Checkpoint**: commit `feat(web): keep a note's draft when the session ends and restore it after
sign-in`.

## Phase 5: User Story 2, move a note to another chapter (P2)

**Goal**: the editor's chapter select moves the note to any chapter of a book with a recording.
**Independent test**: spec US2; create a note in one chapter, move it to another, it lists in the
new place and plays from there.

### Tests for User Story 2

- [ ] T035 [US2] Add to `frontend/tests/a11y/note-moments.spec.ts`: choosing «Вступ» in the select
  «Розділ» sets the moment to 0:00 of that chapter, the slider's `max` follows that chapter's
  length, and the editor's status says «Розділ Вступ, з початку» (US2 scenario 1); after «Готово»
  and save, the notes tab and the book page list the note under «Вступ» first, in book order, and
  its moment button plays «Вступ» from the chosen time (US2 scenario 3); a book page whose loader
  answer is rewritten with `hasRecording: false` (`page.route` on the book's API answer) shows the
  select `disabled` with its reason and «Прослухати» unavailable with «У книжки зараз немає
  запису.» (US2 scenario 2, C2); a save answered with POST 404 (`page.route`) shows «Цього розділу
  вже немає в книжці. Оберіть інший розділ.», keeps the text, and re-requests the book. Run it: the
  new cases fail

### Implementation for User Story 2

- [ ] T036 [US2] In `frontend/src/notes/MomentEditor.tsx` replace the plain chapter line with a
  native `<select>` labelled «Розділ» listing `chapters` (a prop, defaulting to `book.chapters`),
  each option with `lang={book.language}`; choosing sets `{ chapterPosition, offsetSeconds: 0 }`
  and says «Розділ {title}, з початку» (contracts/ui.md section 5); `disabled` with the reason
  as its description when `!book.hasRecording`. The slider, the readout and the time field's limit
  follow the chosen chapter's `runningTimeSeconds`; «Прослухати» previews the chosen chapter
- [ ] T037 [US2] Handle `noChapter` in `frontend/src/notes/NoteSheet.tsx` (and in
  `frontend/src/notes/NoteList.tsx` once US3 lands, T040): show the sentence, keep text and moment,
  focus the moment button, call `fetchBook(book.slug)` from `frontend/src/api/catalogue.ts` and on
  success pass its `chapters` to the editor; on failure keep the list. Add the sentence to
  `frontend/src/notes/messages.ts`. Run the note-moments spec: all pass

**Checkpoint**: commit `feat(web): move a note to another chapter`.

## Phase 6: User Story 3, change the moment of a saved note (P2)

**Goal**: «Змінити» on a note edits its text, its moment and its chapter with the same editor.
**Independent test**: spec US3; edit an existing note's moment only, its text only, and both; each
saves and is announced.

### Tests for User Story 3

- [ ] T038 [US3] Add to `frontend/tests/a11y/note-moments.spec.ts`: «Змінити» shows the text field
  and the moment button; changing only the moment and pressing «Зберегти» announces «Нотатку
  змінено» in the player's region, the note moves to its new place, and focus is on that note's
  «Змінити» (US3 scenarios 1 and 2); changing only the text keeps the moment; both together; the
  same on the book page under «Мої нотатки»; with another book playing (only one catalogue book
  has recordings, so seed a second with `frontend/tests/a11y/single-chapter-fixture.ts` for this
  one test and clear it straight after, as that file's comment requires; play it, then open the
  real book's page and edit a note there), «Прослухати» on the book page pauses the playing book, plays three seconds of this book's chapter, and the
  playing book stays paused afterwards with its `currentTime` unchanged (US3 scenario 3, C1); a PUT
  answered 400 naming `chapterPosition` (`page.route`) shows the `noChapter` sentence. Run it: the
  new cases fail

### Implementation for User Story 3

- [ ] T039 [US3] In `frontend/src/notes/NoteList.tsx` `NoteItem`: in `editing` mode hold the
  moment in state (initialised from the note, or from a restored draft, T029), render
  `MomentButton` above the field and `MomentEditor` from it; `save()` sends `change(note.id, {
  chapterPosition, offsetSeconds, text: draft })`; «Скасувати» resets the moment with the text; the
  draft written on `signedOut` carries the moment
- [ ] T040 [US3] Handle `noChapter` in the edit as T037 does for the sheet; on `done` focus
  returns to this note's «Змінити» after the list re-sorts (the item is keyed by id, so its ref
  survives the move; verify with the test). Run
  `pnpm --filter frontend exec playwright test tests/a11y/note-moments.spec.ts
  tests/a11y/notes.spec.ts tests/a11y/note-drafts.spec.ts`: all pass

**Checkpoint**: commit `feat(web): change the moment and chapter of a saved note`.

## Phase 7: Polish and cross-cutting

- [ ] T041 [P] Add the open moment editor and the session-ended message to the forced-colours and
  contrast checks: in `frontend/tests/a11y/note-moments.spec.ts` emulate `forcedColors: 'active'`
  and assert every control in the editor has a non-zero border width and the thumb is visible
  (computed style), and under `prefers-contrast: more` run axe's `color-contrast` on the open
  editor (CLAUDE.md: contrast is meaningless under forced colours)
- [ ] T042 [P] Update the doc comments that 011 left untrue: `NoteSheet.tsx` (the moment is no
  longer only captured), `NoteList.tsx` (edit changes the moment), `NotesProvider.tsx`
  (`writing`, `account`, drafts dropped on another account), `PlayerProvider.tsx` (the second
  element), and `specs/011-site-redesign-2/contracts/notes.md` gets one line under its PUT:
  «Superseded by specs/013-note-moments/contracts/notes.md.»
- [ ] T043 Add one Gotcha to `CLAUDE.md` (then `pnpm exec prettier --write CLAUDE.md`): the player
  has two audio elements; the second is the note preview's, nothing that saves or reports the
  position may listen to it, and a live region outside a modal `<dialog>` is inert while it is
  open, so a sheet that announces needs its own region (research R1, R3)
- [ ] T044 Run the full gate once: `dotnet format backend/VoxLib.slnx --verify-no-changes`,
  `dotnet test backend/VoxLib.slnx`, `pnpm format:check && pnpm lint && pnpm build`,
  `pnpm --filter frontend test:unit`, then `pnpm --filter frontend test:a11y` once (the account
  rate limit, CLAUDE.md). Fix what fails
- [ ] T045 Walk `specs/013-note-moments/quickstart.md` "By hand" items 1, 5 and 6 in Chromium and
  note in the pull request which of 2, 3, 4 and 7 need a device

## Dependencies and execution order

- Phase 1 → Phase 2 → every story. Within Phase 2: T003 before T004 to T007; T004 before T005 and
  T006; T007 before T008; T009 before T010; T011 before T012.
- **US1** (T013 to T021) needs Phase 2.
- **US4** (T022 to T034) needs Phase 2 and `MomentButton`/`MomentEditor` only for the moment it
  carries; it can be built right after Phase 2 if US1 is not done yet, with the moment taken from
  the hold.
- **US2** (T035 to T037) needs US1's editor.
- **US3** (T038 to T040) needs US1's editor and Phase 2's `change(fields)`; T039 also extends
  US4's edit draft with the moment.
- Polish after the stories it checks.

## Parallel opportunities

- Phase 2: T004 and T005 (different projects) once T003 is written; T009 and T010 beside the
  backend tasks.
- US1: T014 and T015 beside each other, then T017; T018 after T014, T015, T016, T017.
- US4: T022, T024 and T025 beside each other; T026 after T025.
- Polish: T041 and T042.

```text
# US1, after T013 is written and failing:
T014 messages.ts        T015 player/preview.ts
# US4, after T023 is written and failing:
T022 → T024 noteDraft.ts        T025 messages.ts
```

## Implementation strategy

1. **MVP**: Phase 1, Phase 2 and US1. A note's moment can be fixed while writing, the most common
   need, and the preview proves the player is left alone.
2. **US4** next: it is P1 and independent of US2 and US3.
3. **US2** and **US3** reuse the editor; each is a small increment with its own commit.
4. Full gate once at the end (T044), then the pull request with the template's sections.
