# Contract: Notes API (changes from 011)

Everything in `specs/011-site-redesign-2/contracts/notes.md` stands except the PUT below. Signed
in only, `Cache-Control: no-store` on every answer (the 401 included), antiforgery header on
writes, outside the account rate limit, the account always the session's.

## GET `/api/account/notes/{bookSlug}`

Unchanged. A moved note is listed at its new chapter and moment, in the same order: chapter
position, then `offsetSeconds`, then `createdAt`.

## POST `/api/account/notes/{bookSlug}`

Unchanged. The composer now sends the moment chosen in the editor rather than the moment the sheet
opened at. A chapter position the book does not have is still **404** «No such chapter».

## PUT `/api/account/notes/{bookSlug}/{noteId}` (changed)

Replaces a note's chapter, moment and text together.

Body (all three required):

```json
{ "chapterPosition": 1, "offsetSeconds": 760, "text": "Перечитати вступ." }
```

| Answer | When                                                                                                    |
| ------ | ------------------------------------------------------------------------------------------------------- |
| 200    | Changed. Body: the note, same shape as a list item; `createdAt` unchanged, `updatedAt` the server's now |
| 400    | Validation problem, title «Invalid note», `errors` naming every field at fault (below)                  |
| 401    | Not signed in (`no-store`)                                                                              |
| 404    | No such note of this account on this book, or no such listed book: one answer for all (011)             |

`errors` keys:

| Key               | Message                                                  | Cause                                              |
| ----------------- | -------------------------------------------------------- | -------------------------------------------------- |
| `chapterPosition` | «A chapter position of 1 or more is required.»           | missing, null, or below 1                          |
| `chapterPosition` | «The book has no chapter at that position.»              | well formed, but the note's book has no such chapter |
| `offsetSeconds`   | «An offset of 0 seconds or more is required.»            | missing, null, or negative                         |
| `text`            | «A note of 1 to 2000 characters is required.»            | missing, or empty after trimming, or too long      |

The first three shape checks run before the book is read and are reported together. The chapter
check runs after the note is found, so a request for another account's note never learns whether
the chapter exists (404 first). Nothing is changed by any answer but 200.

**Why 400 and not 404 for an unknown chapter** (research R6): the address names a note that exists;
a 404 would tell the client the note is gone.

## DELETE

Unchanged.

## Tests that prove it (backend/tests/VoxLib.Api.Tests/Notes/NotesApiTests.cs)

- `Moving_a_note_changes_its_chapter_moment_and_place_in_the_list_and_keeps_created_at`
- `Changing_only_the_text_keeps_the_chapter_and_moment_and_moves_updated_at` (replaces
  `Changing_the_text_moves_updated_at_and_nothing_else`)
- `A_change_without_a_chapter_or_moment_is_refused_naming_each_field`
- `A_change_to_a_chapter_the_book_does_not_have_is_refused_naming_chapterPosition_and_changes_nothing`
- `A_change_to_a_negative_moment_is_refused_and_changes_nothing`
- Existing cases updated to send the full body: empty text on change, another account's note,
  another book's note, no antiforgery header.
