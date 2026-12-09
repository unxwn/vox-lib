# Contract: Notes API

All under `/api/account/notes/{bookSlug}`. Signed-in only (401 otherwise, with `Cache-Control:
no-store`, see CLAUDE.md on `OnRedirectToLogin`). Every response carries `Cache-Control: no-store`.
Writes need the antiforgery header (`X-XSRF-TOKEN`), as every state-changing account call does.
Outside the account rate limit. The account is the session's; nothing in the address or body can
name another. `bookSlug` must be a listed book, else 404 (problem details).

## GET `/api/account/notes/{bookSlug}`

200:

```json
{
  "items": [
    {
      "id": "6f1c…",
      "chapterPosition": 2,
      "chapterTitle": "Частина 1, розділ 1",
      "offsetSeconds": 2911,
      "text": "Перечитати історію про бій у Рамаді.",
      "createdAt": "2026-12-08T10:15:00Z",
      "updatedAt": "2026-12-08T10:15:00Z"
    }
  ]
}
```

`chapterPosition` is the chapter's position, the same numbering the listening-position contract uses (005).
Ordered by chapterPosition, offsetSeconds, createdAt.

## POST `/api/account/notes/{bookSlug}`

Body: `{ "chapterPosition": 2, "offsetSeconds": 2911, "text": "…" }`

- 201 with the note (same shape as an item) and `Location` of the note.
- 400 problem: text empty after trimming, longer than 2000, offset negative, or a field missing.
  The problem's `errors` names the field, as the account endpoints do.
- 404 problem: no such listed book, or no chapter at that position.
- 409 problem titled «Note limit reached»: the account already holds 500 notes on this book.

## PUT `/api/account/notes/{bookSlug}/{noteId}`

Body: `{ "text": "…" }`. 200 with the note. 400 as above. 404 when the note does not exist, is
another account's, or belongs to another book (one answer for all three).

Superseded by specs/013-note-moments/contracts/notes.md.

## DELETE `/api/account/notes/{bookSlug}/{noteId}`

204 whether or not it existed (idempotent, as the library's delete). Another account's note is
never removed.
