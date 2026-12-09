# Contract: Listening History API

All under `/api/account/listening-history/{bookSlug}`. Signed-in only: 401 otherwise, with
`Cache-Control: no-store` (applied in `OnRedirectToLogin` for the `/api/account` prefix, CLAUDE.md).
Every response carries `Cache-Control: no-store` (`NoStoreFilter`) and `X-Robots-Tag: noindex`.
Writes need the antiforgery header (`X-XSRF-TOKEN`) and are sent by the client through `send` in
`frontend/src/api/account.ts`. Outside the account rate limit, as notes, listening and the library
are. The account is the session's; nothing in the address or body names another. `bookSlug` must be
a listed book, else 404 problem «No such book». Paths are relative in the client (Constitution V).

## The event on the wire

```json
{
  "id": "0b8e7f3a-8d0e-4c47-9a8b-0f1f5a0c2d11",
  "kind": "jump",
  "cause": "note",
  "from": { "chapterPosition": 4, "offsetSeconds": 1630 },
  "to": { "chapterPosition": 2, "offsetSeconds": 185 },
  "occurredAt": "2026-12-08T18:41:07.120Z",
  "endedAt": "2026-12-08T18:41:07.120Z",
  "durationSeconds": null,
  "revision": 0
}
```

| Field             | Kinds that carry it                         | Rule                                         |
| ----------------- | ------------------------------------------- | -------------------------------------------- |
| `id`              | all                                         | uuid, made by the client, stable for the event's life |
| `kind`            | all                                         | `segment` `pause` `jump` `chapterAdvanced` `timerStop` `continued` |
| `cause`           | `jump` only (required there)                | `note` `chapter` `slider` `history` `back` `forward` |
| `from`            | `segment`, `jump` (required); `continued` (optional) | place where it began or was left       |
| `to`              | all (required)                              | place playback was at after it               |
| `occurredAt`      | all (required)                              | client clock; capped at server now           |
| `endedAt`         | `segment` (required, ≥ `occurredAt`)        | for other kinds omitted or equal to `occurredAt` |
| `durationSeconds` | `segment` (required, 0 to 604800)           | seconds actually playing                     |
| `revision`        | all, default 0                              | ≥ 0; a segment's grows with each update      |

A place is `{ "chapterPosition": int ≥ 1, "offsetSeconds": int ≥ 0 }`, the numbering of the
listening-position contract (005). Chapter existence is not checked: an entry outlives a replaced
chapter, and the client decides whether it can still be played.

In responses every event also carries `"deviceId": "<uuid>"`.

## GET `/api/account/listening-history/{bookSlug}`

200:

```json
{
  "items": [
    {
      "id": "…",
      "kind": "segment",
      "cause": null,
      "from": { "chapterPosition": 1, "offsetSeconds": 0 },
      "to": { "chapterPosition": 1, "offsetSeconds": 2480 },
      "occurredAt": "2026-12-08T18:00:02Z",
      "endedAt": "2026-12-08T18:41:22Z",
      "durationSeconds": 2480,
      "revision": 166,
      "deviceId": "…"
    }
  ]
}
```

Newest first by `endedAt`, then `id`. At most 500. Only events whose `endedAt` is within the last
90 days. Only this account's. An empty history is `{ "items": [] }`, not 404.

## POST `/api/account/listening-history/{bookSlug}/events`

Body:

```json
{ "deviceId": "<uuid>", "events": [ /* 1 to 100 events */ ] }
```

200:

```json
{ "rejected": ["<id>", "…"] }
```

- Every event that is valid is stored or, when an event with that id is already this account's,
  treated as follows: a higher `revision` of the same `kind` replaces `to`, `endedAt` and
  `durationSeconds`; an equal or lower revision changes nothing. Either way it is not listed in
  `rejected`. Replaying a batch, or batches in any order, gives the same rows.
- An id that belongs to another account changes nothing and is not reported (no answer reveals that
  the id exists).
- An event that breaks a rule of the table above, or has an unknown `kind` or `cause`, or a
  malformed `id`, is listed in `rejected` and not stored. The others in the batch are stored.
  An event without a parseable `id` cannot be named, so it is skipped silently.
- An event whose `occurredAt` is at or before this book's last clear, or older than 90 days, is
  accepted and not stored.
- After the batch the book keeps only its newest 500 events.
- 400 validation problem for the whole request: `deviceId` missing or not a uuid, `events` missing,
  empty, or longer than 100. The problem's `errors` names the field.
- 400 without field errors: the antiforgery check refused the request (`send` renews the token and
  retries once).
- 404 problem: no such listed book.

## DELETE `/api/account/listening-history/{bookSlug}`

204. Removes every event of this account on this book and records the time of the clear, so events
made before it and delivered later are not stored. Idempotent. Never touches the listening
position, notes or the library. 404 problem: no such listed book.

## Change to the listening-position contract (005, 008)

- `PUT /api/account/listening-positions/{bookSlug}` accepts an optional `"deviceId": "<uuid>"`.
  A value that is not a uuid is a 400 naming `deviceId`. Absent means unknown, as before.
- `GET /api/account/listening-positions/{bookSlug}` and every `position` in
  `GET /api/account/listening-positions` carry `"deviceId": "<uuid>" | null`: the device whose save
  is the stored position, null for positions saved before 012 or by a client that sent none.
- Most recent wins exactly as before; `device_id` is written with the winning row and never on its
  own.

## Tests that prove this contract

`backend/tests/VoxLib.Api.Tests/History/ListeningHistoryApiTests.cs`,
`ListeningHistoryLimitsTests.cs`, and the additions to
`backend/tests/VoxLib.Api.Tests/Listening/ListeningPositionTests.cs`, as listed in tasks.md.
