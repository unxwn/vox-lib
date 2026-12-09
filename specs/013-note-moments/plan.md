# Implementation Plan: A Note's Moment, Chosen and Changed, and a Draft That Survives

**Branch**: `feature/note-moments` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/013-note-moments/spec.md`

## Summary

Builds on the notes 011 shipped. The server's PUT on a note starts replacing its chapter, moment
and text together (no migration: the columns exist and become writable). The client gains a moment
editor, a `PlayerSheet` opened from a new moment button in the note sheet and in a note's edit: a
popover above the button on desktop and a bottom sheet on a phone, with a chapter select, a slider,
four nudge buttons, a time field, «Поточна позиція», «Прослухати», «Готово» and «Скасувати». The
three-second preview plays on a second audio element owned by `PlayerProvider`, so the player's
position, its saves and 012's way back are untouched by construction (research R1). A save that
fails because the session ended now offers «Увійти і зберегти» and «Скопіювати текст», keeps a
per-tab draft in `sessionStorage` bound to the account, and the book page restores it after
signing in as that account (research R7, R8).

## Technical Context

**Language/Version**: C# on .NET 10 (API); TypeScript with React 19, React Router 8, Vite (frontend)

**Primary Dependencies**: ASP.NET Core minimal APIs, EF Core with Npgsql. No new packages.

**Storage**: PostgreSQL `book_notes`, unchanged in shape; browser `sessionStorage` key
`voxlib.noteDrafts` (new, data-model.md).

**Testing**: xunit with `WebApplicationFactory<Program>` (`backend/tests/VoxLib.Api.Tests/Notes`);
`node --test` (`frontend/tests/unit`); Playwright with axe (`frontend/tests/a11y`).

**Target Platform**: evergreen browsers, phones from 320px, VoiceOver on iOS and TalkBack on
Android.

**Project Type**: web application (backend + frontend).

**Performance Goals**: a nudge or slider step updates the readout within one frame; a preview
starts within the time one recording grant takes (one request).

**Constraints**: Constitution I and II; colours from `tokens.css` only; every region that holds
text is opaque (axe); no `aria-label` that differs from drawn text; clipboard written only inside a
press (FR-014); nothing depends on 012 (research R11).

**Scale/Scope**: one backend slice changed (four files and tests), about 12 frontend files changed
or added, two new browser spec files, two new unit test files.

## Constitution Check

_Before Phase 0 and again after Phase 1; both pass._

| #   | Question                                                                                          | Answer |
| --- | ------------------------------------------------------------------------------------------------- | ------ |
| 1   | Accessibility: every UI story operable by screen reader and keyboard, with announcements, and media session where playback is involved? | Yes. Native `<dialog>`, `<select>`, range, buttons and a link; keyboard map in `contracts/ui.md` section 4; announcements in the editor's own region because the player's is inert under a modal (R3); the slider is not announced twice (C5); the preview restores the media session's paused state (R1) |
| 2   | Dependency rule: `.Model` free of outward references, every business rule outside handlers?      | Yes. `INoteStore.UpdateAsync` in `.Model`, the order of checks in `BookNotes.ChangeAsync` (`.Orchestrator`), EF in `.Dal`, the handler only parses, validates shape and maps outcomes |
| 3   | Audio and access: audio through the API, long-lived URL, audio without an account, service worker caching? | No. The preview asks the existing grant endpoint for a short-lived signed address and storage serves the bytes; signed in only |
| 4   | HTTP: new routes resources under `/api/`, relative paths?                                         | No new route. The PUT on the note resource changes its body; relative paths as before |
| 5   | Tests: each behaviour change names the test that proves it?                                       | Yes. `contracts/notes.md` names the endpoint tests; tasks.md names the browser and unit tests per story |
| 6   | Abstractions: any deferred item from Principle VII adopted?                                       | No. `PreviewPlayer` is a plain class beside `RecordingAddresses`, the draft a module of functions |

No violations; Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/013-note-moments/
├── spec.md
├── plan.md            # this file
├── research.md        # R1 to R11
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── notes.md       # the changed PUT
│   └── ui.md          # moment editor, session-ended message, restored draft
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
backend/src/
├── VoxLib.Model/Notes/            BookNote.cs (summary), INoteStore.cs (UpdateAsync)
├── VoxLib.Orchestrator/Notes/     BookNotes.cs (ChangeAsync)
├── VoxLib.Dal/Notes/              BookNoteStore.cs (UpdateAsync)
└── VoxLib.Api/Notes/              NotesEndpoints.cs (PUT), Contracts/Requests/ChangeNoteRequest.cs
backend/tests/VoxLib.Api.Tests/Notes/   NotesApiTests.cs, Notes.cs (PutAsync helper)

frontend/src/
├── api/notes.ts                   NoteFields, changeNote(slug, id, fields), 'noChapter'
├── api/schema.d.ts                ChangeNoteRequest regenerated
├── player/preview.ts              PreviewPlayer (new)
├── player/PlayerProvider.tsx      second <audio>, preview, stopPreview
├── player/PlayerSheet.tsx         a nested sheet's cancel does not close the outer one
├── notes/moment.ts                parseClock, clamp, nudge, slider keys (new, pure)
├── notes/noteDraft.ts             sessionStorage drafts (new, pure with injected storage)
├── notes/MomentButton.tsx         the moment button (new)
├── notes/MomentEditor.tsx         the editor sheet (new)
├── notes/SessionEnded.tsx         the session-ended message with its two actions (new)
├── notes/NoteDraftRestore.tsx     useNoteDraftRestore: restores a draft on the book page (new)
├── notes/NoteSheet.tsx            moment state, editor, draft, compose(opener, draft)
├── notes/NoteList.tsx             edit with moment, draft, restore of an edit
├── notes/NotesProvider.tsx        change(fields), re-sort, writing, account, dropOtherAccounts
├── notes/BookNotes.tsx            passes the edit draft to the list
├── notes/messages.ts              every new sentence
├── routes/book.tsx                calls useNoteDraftRestore, passes the edit draft to BookNotes
└── styles/player.css              moment button, editor, session-ended message
frontend/tests/
├── unit/noteMoment.test.ts        (new)
├── unit/noteDraft.test.ts         (new)
├── a11y/note-moments.spec.ts      US1, US2, US3 (new)
├── a11y/note-drafts.spec.ts       US4 (new)
└── a11y/notes.spec.ts             011's session-ended cases updated to the new message
```

**Structure Decision**: the existing web application layout; notes code stays in
`frontend/src/notes`, the preview beside the player it must not disturb, in `frontend/src/player`.

## Delivery order

1. **Foundation**: the PUT change (backend and `api/notes.ts`), `moment.ts`, the provider's
   `change(fields)` with re-sort. Needed by US1 to US3.
2. **US1 (P1)**: moment button and editor in the note sheet, the preview.
3. **US4 (P1)**: session-ended message, drafts, restore. Independent of the editor except that a
   draft carries the moment.
4. **US2 (P2)**: the chapter select and moving between chapters.
5. **US3 (P2)**: the editor in a note's edit, saving with PUT.

## Complexity Tracking

Empty: no constitution violations.
