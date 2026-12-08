# Data Model: A Note's Moment, Chosen and Changed, and a Draft That Survives

## BookNote (server, changed)

Table `book_notes`, unchanged in shape (011 data-model.md). **No migration.** What changes is which
fields a change may write.

| Field            | Type           | Rule                                                                              |
| ---------------- | -------------- | --------------------------------------------------------------------------------- |
| `id`             | uuid           | Never changes                                                                     |
| `account_id`     | uuid           | From the session; never changes                                                   |
| `book_id`        | uuid           | Never changes: a note moves between chapters of its own book only                 |
| `chapter_id`     | uuid           | **Now writable.** Must be a chapter of `book_id`, named on the wire by position   |
| `offset_seconds` | int            | **Now writable.** 0 or more; no upper bound (the client resolves past the end)    |
| `text`           | varchar(2000)  | Trimmed, 1 to 2000 characters (`BookNote.NormaliseText`)                          |
| `created_at`     | timestamptz    | Never changes                                                                     |
| `updated_at`     | timestamptz    | Server time of the creation and of every change: text, chapter or moment         |

Domain: `VoxLib.Model.Notes.BookNote` keeps `init` properties (a change produces a new instance
from the store). Its summary changes from "The moment never changes; only the text does" to say
that the chapter, the moment and the text change together through `INoteStore.UpdateAsync`.

`INoteStore`:

```text
UpdateTextAsync(accountId, noteId, text, updatedAt)            removed
UpdateAsync(accountId, noteId, chapterId, offsetSeconds, text, updatedAt) -> BookNote?   added
```

`BookNotes` (orchestrator): `ChangeTextAsync` is replaced by
`ChangeAsync(listener, slug, noteId, chapterPosition, offsetSeconds, text)`. Order of checks, so
each answer says one true thing:

1. Not signed in → `NotSignedIn`.
2. No listed book, no such note of this account, or the note is on another book → `NoSuchNote`.
3. The book has no chapter at `chapterPosition` → `NoSuchChapter`.
4. Text not a note's text → `InvalidText`.
5. Otherwise `UpdateAsync` and `Written`, or `NoSuchNote` if it vanished in between.

Ordering in lists is unchanged (chapter position, moment, creation time, id), so a moved note takes
its new place in every list on the next read, and the client re-sorts at once (FR-009).

## Note fields on the wire (client, changed)

```ts
type NoteFields = { chapterPosition: number; offsetSeconds: number; text: string }
```

Used by both `createNote(slug, fields)` and `changeNote(slug, id, fields)` in
`frontend/src/api/notes.ts`. `NoteWrite` gains `{ result: 'noChapter' }` (research R9).

## Moment (client, new, in memory)

The value the moment editor works on. Not stored anywhere by itself.

| Field             | Type   | Rule                                                                         |
| ----------------- | ------ | ---------------------------------------------------------------------------- |
| `chapterPosition` | number | A chapter of the book; changeable only when the book has a recording (C2)    |
| `offsetSeconds`   | number | Whole seconds, 0 to the chapter's catalogue length (shown clamped, C4)       |

Transitions inside the editor (`frontend/src/notes/moment.ts`, pure):

| Action                       | Result                                                               | Announced (editor's region)            |
| ---------------------------- | -------------------------------------------------------------------- | -------------------------------------- |
| Nudge −15, −5, +5, +15       | `clamp(offset + delta, 0, length)`                                   | «Момент: {elapsedInWords}»             |
| Slider key or drag           | as R4: ±5, Shift ±15, Page ±60, Home 0, End length                   | nothing (the slider's value text)      |
| Time field, valid            | the parsed seconds                                                    | «Момент: {elapsedInWords}»             |
| Time field, invalid or out   | unchanged; the refusal sentence beside the field                     | nothing (the field's own `role=alert`) |
| Chapter chosen               | `{ chapterPosition: chosen, offsetSeconds: 0 }` (US2 scenario 1)     | «Розділ {title}, з початку»            |
| «Поточна позиція»            | the player's chapter and elapsed second (only shown for this book)   | «Момент: {title}, {elapsedInWords}»    |
| «Готово»                     | the editor's value becomes the note's moment; editor closes          | nothing; focus to the moment button    |
| «Скасувати», Escape, close   | the moment from before the editor opened; editor closes              | nothing; focus to the moment button    |

## NoteDraft (client, new, `sessionStorage`)

Key `voxlib.noteDrafts`, value `{ "version": 1, "drafts": NoteDraft[] }`. Read defensively: a
missing key, unreadable JSON, a different version or a malformed entry reads as no drafts.

| Field             | Type           | Rule                                                                |
| ----------------- | -------------- | ------------------------------------------------------------------- |
| `account`         | string         | The signed-in email the store belonged to when the save failed      |
| `bookSlug`        | string         | One draft per book: writing replaces any draft with the same slug   |
| `noteId`          | string \| null | The note being edited, or null for a new note                       |
| `chapterPosition` | number         | The moment chosen so far, editor included                           |
| `offsetSeconds`   | number         |                                                                     |
| `text`            | string         | As typed, not trimmed                                               |

Functions (`frontend/src/notes/noteDraft.ts`, each taking `storage = sessionStorage` last):

```text
readDraft(account, bookSlug)  -> NoteDraft | null     only a draft of this account
keepDraft(draft)                                       replaces the book's draft
dropDraft(bookSlug)
dropOtherAccounts(account)                             removes every draft not of `account`
```

Lifecycle:

```text
            save answers signedOut
 (none) ─────────────────────────────▶ kept ──┐ text or moment changes: rewritten
                                        │ ▲   │ «Увійти і зберегти»: rewritten, sheet closes
                                        │ └───┘
       saved / «Скасувати» / Escape /   │
       another account signs in /       ▼
       tab closed                     (none)

 kept + same account signed in + book page + nothing being written ──▶ restored (still kept)
```

## NotesContextValue (client, changed)

- `change(slug, account, id, fields: NoteFields)`; on `done` the list is re-sorted with
  `inBookOrder` (FR-009), not mapped in place.
- `writing: boolean`: true while any sheet or edit holds the notes (the existing hold count is
  above 0), whoever is signed in. Read by `NoteDraftRestore` (research R8).
- `account: string | null`: the account the store belongs to, kept while `kept`, so a sheet can
  bind a draft to it after the session has ended.
- On a change of the signed-in account to a non-null one, `dropOtherAccounts(account)` runs before
  the store switches (FR-012).

## PlayerContextValue (client, changed)

```ts
type PreviewOutcome = 'playing' | 'signedOut' | 'notFound' | 'network' | 'unavailable'

preview: (book: BookDetail, chapterPosition: number, offsetSeconds: number) => Promise<PreviewOutcome>
stopPreview: () => void
```

`preview` must be called synchronously from the press (it unlocks the preview element before its
first `await`, research R1). It resolves once the preview has started, or with the reason it could
not. `NoteHold` is unchanged.
