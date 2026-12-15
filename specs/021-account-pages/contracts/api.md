# API Contract: History and Notes Across Books

Two reads, the only server change in 021 (research R8). Both:

- require a signed-in session (`AccountDefaults.SignedInPolicy`); without one, `401` with
  `Cache-Control: no-store` (set in `OnRedirectToLogin` for `/api/account`, CLAUDE.md);
- carry `NoStoreFilter` (`Cache-Control: no-store`) on every answer;
- are outside the account rate limit, as the per-book history and notes reads are;
- read only the caller's rows, taken from the session; nothing in the address can name another
  account;
- list only published books (a withdrawn book's rows stay stored and are not listed);
- are added to the OpenAPI document, so `pnpm --filter frontend gen:api-types` regenerates
  `frontend/src/api/schema.d.ts` with the new schemas.

## GET /api/account/listening-history

Name `ListListeningHistoryAcrossBooks`. The caller's listening history across books, newest first.

Query:

| Name | Required | Meaning |
| --- | --- | --- |
| `cursor` | no | the `next` of the previous answer; absent for the first page |

`200` body, `ListeningHistoryAcrossBooks`:

```json
{
  "items": [
    { "bookSlug": "stratehiia-i-taktyka-liderstva", "event": { "...": "a ListeningEvent of 012" } }
  ],
  "books": [ { "...": "a BookDetail, once per book that appears in items" } ],
  "next": "MTM4OTk...OmQ1YzQ"
}
```

- `items`: at most 50, ordered by `event.endedAt` descending, then `event.id` descending; only
  events whose `endedAt` is within the last 90 days. `event` is exactly 012's `ListeningEvent`
  (`specs/012-listening-history/contracts/listening-history.md`).
- `books`: every book named in `items`, once, in the order of first appearance; `BookDetail` as the
  book page reads it (chapters with titles, for 016's chapter names). No recording address.
- `next`: an opaque string to pass as `cursor`, or `null` when there is nothing older.

`400` problem (`invalid-cursor`) when `cursor` is not one this API issued. An empty history is
`200` with `items: []`, `books: []`, `next: null`.

## GET /api/account/notes

Name `ListNotesAcrossBooks`. The caller's notes grouped by book.

Query:

| Name | Required | Meaning |
| --- | --- | --- |
| `page` | no | 1-based, default 1; below 1 is a `400` validation problem |

`200` body, `NotesAcrossBooks`:

```json
{
  "items": [
    {
      "book": { "...": "a BookDetail" },
      "latestChange": "2026-12-10T19:04:11Z",
      "count": 3,
      "notes": [ { "...": "a Note of 013, in book order" } ]
    }
  ],
  "hasMore": false
}
```

- `items`: at most 20 books, ordered by `latestChange` (the newest `updatedAt` among the book's
  notes) descending, then by book id; each with every note the caller holds on it (at most 500,
  013's limit) in book order: chapter position, moment, time written. `Note` is exactly 013's.
- `hasMore`: whether page `page + 1` holds any book.
- A page past the end is `200` with `items: []` and `hasMore: false`, including one too large for an offset (above `int.MaxValue / 20`), which is answered without reading.

## Tests that prove it

`backend/tests/VoxLib.Api.Tests/History/ListeningHistoryAcrossBooksTests.cs`:

1. Two books, events in both: one list, newest first across books, `books` holding each once.
2. 120 events: pages of 50, 50 and 20 through `next`, no event twice, none missed, ties on
   `endedAt` ordered by id.
3. An event older than 90 days is not listed.
4. Another account's events are never listed.
5. A withdrawn book's events are not listed, and its book is not in `books`.
6. No session: `401` with `no-store`; a malformed cursor: `400`.
7. Every answer carries `Cache-Control: no-store`.

`backend/tests/VoxLib.Api.Tests/Notes/NotesAcrossBooksTests.cs`:

1. Notes on three books: groups ordered by the newest change; editing an old note moves its book
   first.
2. Notes within a group in book order, with `count` equal to their number.
3. 25 books with notes: page 1 holds 20 and `hasMore: true`, page 2 holds 5 and `hasMore: false`.
4. Another account's notes are never listed; a withdrawn book's group is not listed.
5. No session: `401` with `no-store`; `page=0`: `400`.
