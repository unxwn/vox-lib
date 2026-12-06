# Data Model: Audio Playback

**Feature**: `specs/005-audio-playback/` | **Date**: 2026-11-23

Three homes, as `docs/ARCHITECTURE.md` section 9 requires: domain types in `VoxLib.Model`,
persistence in `VoxLib.Dal`, wire contracts in `VoxLib.Api`. Each boundary maps once. Wire shapes
are in [contracts/listening.yaml](./contracts/listening.yaml); this file is about what is stored
and the rules on it.

## Server side

### Chapter (existing, changed)

| Field          | Domain (`Model/Book/Chapter.cs`) | Column (`chapters`)           | Notes                                   |
| -------------- | -------------------------------- | ----------------------------- | --------------------------------------- |
| Id             | `Guid`                           | `id uuid`                     | unchanged                               |
| BookId         | `Guid`                           | `book_id uuid`                | unchanged                               |
| Title          | `string`                         | `title varchar(500)`          | unchanged                               |
| Position       | `int`                            | `position int`                | unchanged, unique per book              |
| RunningTime    | `TimeSpan`                       | `running_time interval`       | unchanged; the catalogue's declared time |
| **RecordingKey** | `string?`                      | `recording_key varchar(200)`  | **new**, nullable                       |

- `recording_key` is the object key in the audio bucket: opaque to every caller, never parsed,
  never sent to a browser. Format by convention `recordings/<uuid>.mp3` (research R3).
- Unique index `ix_chapters_recording_key` where not null: one object serves one chapter, which is
  what makes FR-014 a property of the data.
- `Chapter`'s summary comment ("Carries no audio... nothing that could be mistaken for one")
  changes to say what is now true: it carries a key, and only `RecordingAccess` reads it.

### Book (existing, two rules added)

```csharp
// VoxLib.Model/Book/Book.cs
public bool HasRecording =>
    Chapters.Count > 0 && Chapters.All(static chapter => chapter.RecordingKey is not null);

public bool IsAudioAudibleBy(Listener listener) =>
    IsListed && HasRecording && listener.IsSignedIn;
```

`HasRecording` is all or nothing by decision (research R6): a partly recorded book reads as not
available yet. `IsAudioAudibleBy` is the access rule the constitution names. When beneficiary
verification arrives it changes here and nowhere else.

### Recording grant (not stored)

```csharp
// VoxLib.Model/Listening/RecordingGrant.cs
public sealed record RecordingGrant(Uri Url, TimeSpan ValidFor)
{
    /// FR-010. The ceiling, and the value used.
    public static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(15);
}
```

Issued per request by `RecordingAccess` in `VoxLib.Orchestrator/Listening/`, never persisted,
never logged with its query string. `ValidFor` crosses the wire as `expiresInSeconds` (research
R4).

`RecordingAccess.GrantAsync(slug, chapterPosition, listener)` returns one of:

| Outcome        | When                                                        | HTTP  |
| -------------- | ----------------------------------------------------------- | ----- |
| `Granted`      | book listed, chapter exists, `IsAudioAudibleBy(listener)`   | `200` |
| `NotSignedIn`  | anonymous (normally stopped earlier by the auth policy)     | `401` |
| `NoSuchChapter`| no listed book with that slug, or no chapter at that position | `404` |
| `NoRecording`  | the book exists but `HasRecording` is false                 | `404` |
| `Unavailable`  | audio storage has no `ServiceUrl` configured                | `503` |

### Listening position (new)

Domain, `VoxLib.Model/Listening/ListeningPosition.cs`:

| Field        | Type             | Rule                                                                 |
| ------------ | ---------------- | -------------------------------------------------------------------- |
| AccountId    | `Guid`           | from the session, never from the request (FR-027)                    |
| BookId       | `Guid`           | a listed book                                                        |
| ChapterId    | `Guid`           | a chapter of that book                                               |
| Offset       | `TimeSpan`       | `>= 0`; no upper bound, because the recording's actual duration may differ from the declared one; the client resolves "beyond the end" (spec edge case) |
| IsFinished   | `bool`           | set by the client when the last chapter ends (FR-026)                |
| UpdatedAt    | `DateTimeOffset` | the client's time, **capped at the server's now** by `Record(...)` (research R7) |

```csharp
public static ListeningPosition Record(
    Guid accountId, Guid bookId, Guid chapterId,
    TimeSpan offset, bool isFinished,
    DateTimeOffset reportedAt, DateTimeOffset now);
```

Persistence, table `listening_positions` (`VoxLib.Dal/Listening/ListeningPositionDao.cs`):

| Column        | Type          | Constraint                                                  |
| ------------- | ------------- | ----------------------------------------------------------- |
| `account_id`  | `uuid`        | PK part; FK `accounts(id)` `ON DELETE CASCADE`              |
| `book_id`     | `uuid`        | PK part; FK `books(id)` `ON DELETE CASCADE`                 |
| `chapter_id`  | `uuid`        | FK `chapters(id)` `ON DELETE CASCADE`                       |
| `offset`      | `interval`    | not null                                                    |
| `is_finished` | `boolean`     | not null, default false                                     |
| `updated_at`  | `timestamptz` | not null; the comparison key for last write wins            |
| `received_at` | `timestamptz` | not null; server time of the write, for diagnosis only      |

Primary key `(account_id, book_id)`: one row per person per book (FR-021).

Store interface, `VoxLib.Model/Listening/IListeningPositionStore.cs`:

```csharp
Task<ListeningPosition?> FindAsync(Guid accountId, Guid bookId, CancellationToken cancellationToken);

/// Writes only if no row exists or the stored UpdatedAt is older. One statement (research R7).
Task SaveIfNewerAsync(ListeningPosition position, CancellationToken cancellationToken);
```

`ListeningProgress` in `VoxLib.Orchestrator/Listening/` owns the rules around it:

- reads resolve the slug through `IBookRepository.FindBySlugAsync`, so an unpublished book has no
  position for anyone (spec edge case);
- writes map the wire's `chapterPosition` to a `ChapterId` and reject a position the book does
  not have (`400`);
- reads map `ChapterId` back to the chapter's `position` for the wire.

### Lifecycle of a position

```
(none) ──PUT──▶ stored(updated_at = t1)
stored(t1) ──PUT t2 > t1──▶ stored(t2)        applied
stored(t1) ──PUT t2 <= t1──▶ stored(t1)       superseded, still 204
stored ──chapter, book or account deleted──▶ (none)       cascade
stored ──book unpublished──▶ hidden: GET answers 404, row kept
```

### Migration

One migration, `RecordingsAndListeningPositions`: adds `chapters.recording_key` with its filtered
unique index, and creates `listening_positions`. No data moves. An existing development database
needs the catalogue reseeded once to receive the new chapters and keys (research R12).

### Seed (`VoxLib.Dal/Seed/books.json`)

Each chapter of «Стратегія і тактика лідерства» gains `"recordingKey": "recordings/<uuid>.mp3"`,
eight fixed UUIDs committed once. No other book gets one (FR-035). `content.md` stays the
human-readable source and does not list keys, because they are not content.

`SeedChapter` in `CatalogueSeeder` gains `string? RecordingKey`, copied to `ChapterDao`. The
seeder also fails loudly if two chapters name the same key, matching its existing habit of
refusing data it would otherwise have to guess about.

## Client side

### Player state (in memory, `frontend/src/player/`)

```
            start(chapter)
   idle ───────────────────▶ loading ──canplay──▶ playing ◀──play──┐
    ▲                          │  ▲                  │             │
    │                          │  │ fresh grant      │ pause       │
    │ sign out                 │  │                  ▼             │
    │                     error│  └─────────── recovering ◀─error── paused
    │                          ▼        (one attempt)  │
    │                       failed ◀───second error────┘
    │                    (announced; chapter unplayable; other chapters still start)
    │
   any ──ended on last chapter──▶ finished (announced «Книжку завершено»)
   any ──grant answers 401──▶ signedOut (announced; offers sign-in)
```

| Held in memory     | Purpose                                                                |
| ------------------ | ---------------------------------------------------------------------- |
| `book`             | the `BookDetail` it was started from: chapters, titles, cover, authors |
| `chapterPosition`  | the loaded chapter                                                     |
| `grantDeadline`    | `performance.now()` value after which the address is treated as expired |
| `nextGrant`        | the next chapter's grant, fetched in the last 60 s                     |
| `lastKnownTime`    | `currentTime` at the last `timeupdate`, used to resume after recovery  |
| `wasPlaying`       | whether recovery should resume or stay paused                          |
| `lastSaved`        | the position last sent, to skip identical saves                        |

Nothing here survives a reload, by design (spec assumption: a reload starts without playback).

### Device storage (`localStorage`)

| Key                       | Value                                                                                   | Written                          |
| ------------------------- | --------------------------------------------------------------------------------------- | -------------------------------- |
| `voxlib.playbackRate`     | a number from `0.5` to `3` in steps of `0.25`, as a string                              | on change (FR-018)               |
| `voxlib.pendingPositions` | `{"version":1,"entries":[{account, bookSlug, chapterPosition, offsetSeconds, finished, updatedAt}]}` | when a save fails; at most one entry per `account` and `bookSlug`, newest kept |

- `account` is the signed-in email the session endpoint returns; the session response carries no
  account id, and the queue must never send one person's position under another's session.
- Every read and write is wrapped so that storage being unavailable (private mode, blocked site
  data) degrades to "speed resets to 1×" and "offline positions are not kept", never to an error.
- Entries for an account are dropped after that account signs out on this device, once a flush
  has been attempted.
