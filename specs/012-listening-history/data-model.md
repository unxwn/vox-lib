# Data Model: Listening History and a Way Back

## Server (PostgreSQL)

One migration, `ListeningHistory`, generated with `dotnet ef migrations add ListeningHistory
--project backend/src/VoxLib.Dal` (CLAUDE.md). It creates two tables and adds one column.

### `listening_events` (new)

| Column             | Type          | Null | Notes                                                              |
| ------------------ | ------------- | ---- | ------------------------------------------------------------------ |
| `id`               | `uuid`        | no   | Primary key. Made by the client (research R7), never by the server |
| `account_id`       | `uuid`        | no   | FK `accounts.id`, `ON DELETE CASCADE`. From the session only       |
| `book_id`          | `uuid`        | no   | FK `books.id`, `ON DELETE CASCADE`                                 |
| `device_id`        | `uuid`        | no   | The device that made it (research R9). No FK: devices are not rows |
| `kind`             | `varchar(16)` | no   | `segment`, `pause`, `jump`, `chapterAdvanced`, `timerStop`, `continued` |
| `cause`            | `varchar(16)` | yes  | Jumps only: `note`, `chapter`, `slider`, `history`, `back`, `forward` |
| `from_chapter`     | `integer`     | yes  | Chapter position (1-based), no FK (research R8)                    |
| `from_offset`      | `integer`     | yes  | Whole seconds into that chapter                                    |
| `to_chapter`       | `integer`     | no   |                                                                    |
| `to_offset`        | `integer`     | no   |                                                                    |
| `occurred_at`      | `timestamptz` | no   | When it happened (a segment: when it began). Capped at server now  |
| `ended_at`         | `timestamptz` | no   | A segment: when it ended so far. Otherwise equal to `occurred_at`. The sort key |
| `duration_seconds` | `integer`     | yes  | Segments only: seconds actually playing                            |
| `revision`         | `integer`     | no   | 0 for instant kinds; grows with every update of a segment          |
| `received_at`      | `timestamptz` | no   | Server time of the last write, for diagnosis only                  |

Indexes: `ix_listening_events_account_id_book_id_ended_at` on (`account_id`, `book_id`,
`ended_at`), the read and the 500 cap; `ix_listening_events_ended_at` on (`ended_at`), the pruning
pass; plus EF's FK index on `book_id`.

Check constraints are not added: the rules below are enforced in `.Model` (Constitution VII: the
rule lives on the entity, so every caller goes through it), and the table is written by one
statement only.

### `listening_history_clears` (new)

| Column       | Type          | Null | Notes                                                |
| ------------ | ------------- | ---- | ---------------------------------------------------- |
| `account_id` | `uuid`        | no   | PK part, FK `accounts.id`, `ON DELETE CASCADE`        |
| `book_id`    | `uuid`        | no   | PK part, FK `books.id`, `ON DELETE CASCADE`           |
| `cleared_at` | `timestamptz` | no   | Server time of the latest clear of this book's history |

### `listening_positions` (changed)

| Column      | Type   | Null | Notes                                                                    |
| ----------- | ------ | ---- | ------------------------------------------------------------------------ |
| `device_id` | `uuid` | yes  | The device whose save is the stored position. Null for rows saved before 012 |

Written by `SaveIfNewerAsync` together with the rest of the row (research R10).

## Domain (`backend/src/VoxLib.Model/History/`)

- `Place`: `readonly record struct Place(int ChapterPosition, int OffsetSeconds)`.
- `ListeningEventKind`: `Segment`, `Pause`, `Jump`, `ChapterAdvanced`, `TimerStop`, `Continued`.
- `JumpCause`: `Note`, `Chapter`, `Slider`, `History`, `Back`, `Forward`.
- `ListeningEvent` (class, `required` init properties for every column above except
  `received_at`): `Id`, `AccountId`, `BookId`, `DeviceId`, `Kind`, `Cause?`, `From?`, `To`,
  `OccurredAt`, `EndedAt`, `DurationSeconds?`, `Revision`.
- `ListeningEvent.Record(...)`: the one way to make one from what a client sent. Returns null when
  the event breaks a rule, so no caller can store one the rules refuse:
  - `ChapterPosition >= 1` and `OffsetSeconds >= 0` for every place present;
  - `segment`: `From`, `DurationSeconds` in `0..HistoryLimits.MaxSegmentSeconds`, `EndedAt >=
    OccurredAt`; no `Cause`;
  - `jump`: `From` and `Cause`;
  - `continued`: `From` optional; no `Cause`, no duration;
  - `pause`, `timerStop`, `chapterAdvanced`: no `From`, no `Cause`, no duration;
  - `Revision >= 0`; instant kinds have `EndedAt = OccurredAt`;
  - `OccurredAt` and `EndedAt` capped at `now`, as `ListeningPosition.Record` caps `UpdatedAt`.
- `HistoryLimits`: `RetentionDays = 90`, `MaxPerBook = 500`, `MaxPerBatch = 100`,
  `MaxSegmentSeconds = 604800`.
- `IListeningHistoryStore`:
  - `ListAsync(accountId, bookId, since, ct)`: newest first by `EndedAt`, then `Id`, at most
    `MaxPerBook`, only `EndedAt >= since`.
  - `RecordAsync(accountId, bookId, events, ct)`: one transaction: read the book's
    `cleared_at`; upsert every event whose `OccurredAt` is after it (research R8 statement); trim the
    book to the newest `MaxPerBook`.
  - `ClearAsync(accountId, bookId, clearedAt, ct)`: delete the book's rows, upsert the clear row.
  - `ForgetOlderThanAsync(cutoff, ct)`: delete every row with `EndedAt < cutoff`; returns the
    count.
- `ListeningPosition` gains `DeviceId` (`Guid?`), and `Record(...)` a `deviceId` parameter.

## Orchestration (`backend/src/VoxLib.Orchestrator/History/ListeningHistory.cs`)

`ListeningHistory(IBookRepository books, IListeningHistoryStore store, TimeProvider clock)`:

- `ListAsync(listener, slug)` → `Listed(events)` | `NotSignedIn` | `NoSuchBook`.
- `RecordAsync(listener, slug, deviceId, IReadOnlyList<IncomingEvent>)` → `Recorded(rejectedIds)` |
  `NotSignedIn` | `NoSuchBook`. `IncomingEvent` is the parsed request in domain terms (kind and
  cause already parsed or null when unknown, so an unknown kind is a rejection, not a 400).
  Events older than `RetentionDays` are counted as accepted and not passed to the store.
- `ClearAsync(listener, slug)` → `Cleared` | `NotSignedIn` | `NoSuchBook`.
- `ForgetExpiredAsync()` → number deleted, for the worker.

Books are resolved through `IBookRepository.FindBySlugAsync`, which returns listed books only, as
`BookNotes` does.

## Wire (`backend/src/VoxLib.Api/History/Contracts/`)

See contracts/listening-history.md. Requests carry `kind` and `cause` as strings, parsed in the
handler into the domain enums, so one event with an unknown kind is rejected alone. Responses use
the enums with the API's camel-case `JsonStringEnumConverter`. Mapping domain to wire happens once,
in the endpoint file (Constitution II).

## Client storage (`localStorage`)

| Key                       | Shape                                                                 | Written by                  |
| ------------------------- | --------------------------------------------------------------------- | --------------------------- |
| `voxlib.pendingHistory`   | `{ version: 1, entries: { account, bookSlug, deviceId, event }[] }`   | `history/historySync.ts`    |
| `voxlib.devices`          | `{ version: 1, byAccount: Record<email, uuid> }`                      | `history/device.ts`         |
| `voxlib.devicePlaces`     | `{ version: 1, entries: { account, bookSlug, chapterPosition, offsetSeconds, at }[] }` | `history/device.ts`, called from `positionSync.ts` |

`event` in the queue is exactly the wire event (contracts/listening-history.md). On sign-out the
account's entries in `voxlib.pendingHistory` are removed; `voxlib.devices` and
`voxlib.devicePlaces` stay, because they hold nothing of the history and keep the device the same
device after the next sign-in.

## Client state (memory only)

- **Way back** (`history/wayBack.ts`): `none`, or `offered` with `direction` (`back` |
  `forward`), `target: Place`, `from: Place`, `heardMs`. Transitions in research R2.
- **Recorder** (`history/recorder.ts`): the open segment (id, from, to, occurredAt, durationMs,
  revision, state `playing` | `pausePending` with `pausedAt` and `pausePlace`), the book and account
  it belongs to, and the last `occurredAt` issued (strictly increasing, research R5).
- **History store** (`history/HistoryProvider.tsx`): `{ account, entries: Record<slug, { status:
  'loading' | 'ready' | 'failed', items: HistoryEvent[] }> }`.

### Way back state transitions

```text
none ──jumped(from,to)──▶ offered(back, target=from, from=to)
offered(d) ──jumped(from,to)──▶ offered(back, target=from, from=to)
offered(d, target) ──used (player jumps to target, cause=d)──▶ offered(opposite d, target=place left)
offered ──heard ≥ 60 s──▶ none
any ──book changed │ signed out │ player cleared──▶ none
```

### Segment states

```text
(no segment) ──playing──▶ open
open ──timeupdate / 15 s tick──▶ open (revision + 1)
open ──chapter auto-advance──▶ open, + chapterAdvanced
open ──pause──▶ pausePending
pausePending ──play at same place (≤ 5 s) within 2 min──▶ open (same id)
pausePending ──2 min │ page hidden │ book changed │ play elsewhere──▶ closed, + pause
open │ pausePending ──jump──▶ closed, + jump
open ──sleep timer stop──▶ closed, + timerStop
open ──end of book──▶ closed
closed with < 5 s playing ──▶ dropped, never sent
```
