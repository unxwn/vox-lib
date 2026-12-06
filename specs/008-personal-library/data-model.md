# Data Model: Personal Library

**Feature**: `specs/008-personal-library/` | **Date**: 2026-12-06

Three homes, as `docs/ARCHITECTURE.md` section 9 requires: domain types in `VoxLib.Model`,
persistence in `VoxLib.Dal`, wire contracts in `VoxLib.Api`. Each boundary maps once. Wire shapes
are in [contracts/library.yaml](./contracts/library.yaml); this file is about what is stored, what
is read, and the rules on both.

## Server side

### Book (existing, one rule added)

```csharp
// VoxLib.Model/Book/Book.cs, beside IsAudioAudibleBy
public bool CanBeSavedBy(Listener listener) => IsListed && listener.IsSignedIn;
```

No recording requirement: a book whose audio is coming can be saved (spec clarification). When an
eligibility rule ever arrives for saving, it changes here and nowhere else.

### Saved book (new)

Domain, `VoxLib.Model/Library/SavedBook.cs`:

| Field     | Type             | Rule                                                            |
| --------- | ---------------- | --------------------------------------------------------------- |
| AccountId | `Guid`           | from the session, never from the request (FR-022)               |
| BookId    | `Guid`           | a listed book at the moment it is saved                          |
| SavedAt   | `DateTimeOffset` | the server's time of the first save; kept by a repeat (FR-029)  |

```csharp
/// Throws InvalidOperationException unless book.CanBeSavedBy(listener).
public static SavedBook For(Book book, Listener listener, DateTimeOffset now);
```

Persistence, table `saved_books` (`VoxLib.Dal/Library/SavedBookDao.cs`):

| Column       | Type          | Constraint                                        |
| ------------ | ------------- | ------------------------------------------------- |
| `account_id` | `uuid`        | PK part; FK `accounts(id)` `ON DELETE CASCADE`    |
| `book_id`    | `uuid`        | PK part; FK `books(id)` `ON DELETE CASCADE`       |
| `saved_at`   | `timestamptz` | not null                                          |

Primary key `(account_id, book_id)`: at most one save per person per book. The one other index is
the foreign key's own on `book_id`, which EF creates and which serves the cascade when a book is
deleted; every read filters by account, so the key's leading column serves them (research R1).

Store interface, `VoxLib.Model/Library/ISavedBookStore.cs`:

```csharp
Task<SavedBook?> FindAsync(Guid accountId, Guid bookId, CancellationToken cancellationToken);

/// Every save of this account, newest first. Includes saves of books that are not listed;
/// the orchestrator drops those when it resolves the books.
Task<IReadOnlyList<SavedBook>> ListAsync(Guid accountId, CancellationToken cancellationToken);

/// Inserts if absent, in one statement; an existing save keeps its SavedAt (research R1).
Task AddAsync(SavedBook saved, CancellationToken cancellationToken);

/// Removes if present. Removing nothing is not an error.
Task RemoveAsync(Guid accountId, Guid bookId, CancellationToken cancellationToken);
```

`PersonalLibrary` in `VoxLib.Orchestrator/Library/` owns the rules around it:

| Operation                               | Outcome                                                                  | HTTP          |
| --------------------------------------- | ------------------------------------------------------------------------ | ------------- |
| `FindAsync(listener, slug)`             | the save, or null: not signed in, no listed book, or not saved           | `200` / `404` |
| `ListAsync(listener)`                   | `(Book, SavedAt)` pairs for listed books, `SavedAt` newest first, then slug | `200`      |
| `SaveAsync(listener, slug)`             | `Saved`, `NotSignedIn`, `NoSuchBook` (no listed book with that slug)     | `204` / `401` / `404` |
| `RemoveAsync(listener, slug)`           | `Removed` (also for an unknown or unlisted slug), `NotSignedIn`          | `204` / `401` |

Books are resolved through `IBookRepository`, which returns listed books only, so an unpublished
book is absent from every answer without a filter here (research R4).

### Book repository (existing, one read added)

```csharp
// VoxLib.Model/Book/IBookRepository.cs
/// The listed books among these ids, with authors and chapters as FindBySlugAsync loads them.
/// Ids of books that are not listed, or do not exist, are left out. Order is not defined.
Task<IReadOnlyList<Book>> FindByIdsAsync(IReadOnlyCollection<Guid> ids, CancellationToken cancellationToken);
```

### Listening position (existing, 005; one read added)

```csharp
// VoxLib.Model/Listening/IListeningPositionStore.cs
/// Every position of this account, UpdatedAt newest first.
Task<IReadOnlyList<ListeningPosition>> ListAsync(Guid accountId, CancellationToken cancellationToken);
```

`ListeningProgress.ListAsync(listener, bool? finished, int? limit)` in
`VoxLib.Orchestrator/Listening/` returns `IReadOnlyList<BookInProgress>`:

```csharp
public sealed record BookInProgress(Book Book, PositionInBook Position);
```

Steps, in order:

1. Anonymous: empty.
2. Read the account's positions; resolve their books with `FindByIdsAsync`.
3. Keep a position only when its book is listed, `HasRecording` is true, and its `ChapterId` is one
   of the book's chapters: the same three rules `ReadAsync` applies to one book (005).
4. Keep only those whose `IsFinished` equals `finished`, when `finished` is given.
5. Order by `UpdatedAt` descending, then by slug.
6. Take `limit`, when given. The endpoint has already refused a limit outside 1 to 100 (`400`).

`PositionInBook` is 005's record (chapter by its one-based position, offset, finished, updated at),
so the wire's `position` is exactly what `GET /api/account/listening-positions/{bookSlug}` returns.

### Lifecycle of a save

```
(none) ──PUT──▶ saved(saved_at = t1)
saved(t1) ──PUT──▶ saved(t1)                        unchanged (FR-029)
saved ──DELETE──▶ (none)
(none) ──DELETE──▶ (none)                           204 all the same
saved ──book unpublished──▶ hidden: item 404, absent from the collection; row kept
hidden ──book published again──▶ saved(t1)          returns as it was (FR-026)
saved ──book or account deleted──▶ (none)          cascade (FR-028)
```

### Migration

One migration, `SavedBooks`: creates `saved_books` with its primary key and two cascading foreign
keys. No data moves and no existing table changes, so no reseed. Ordering against 007's migration
is in research R12.

## Client side

### Saved states (in memory, `frontend/src/library/SavedBooksProvider.tsx`)

| Held               | Purpose                                                                     |
| ------------------ | --------------------------------------------------------------------------- |
| `account`          | the signed-in address the map belongs to; a different value clears the map |
| `entries`          | slug to entry, below                                                        |
| `messages`         | per slug, the latest sentence to announce and which toggle instance asked   |

Entry:

| Field       | Values                                  | Meaning                                                  |
| ----------- | --------------------------------------- | -------------------------------------------------------- |
| `status`    | `unknown`, `reading`, `known`           | whether the stored state has been read for this visit    |
| `confirmed` | `boolean`                               | the state the server last confirmed                      |
| `intended`  | `boolean`                               | the state on screen, which the last press asked for      |
| `sending`   | `boolean`                               | a request is in flight; at most one per slug             |

Transitions (`frontend/src/library/savedIntent.ts`, pure, unit-tested):

```
press:        intended = !intended (or true while status is not known); send if not sending
sent ok(v):   confirmed = v; sending = false; if intended != confirmed send again,
              else announce intended ("added" or "removed")
sent failed:  intended = confirmed; sending = false; announce the failure
              (no connection; the book is no longer in the catalogue, for a 404 on PUT;
              or the session has ended, for a 401, which also refreshes the session)
identity changed: every entry dropped; answers for the old identity ignored
```

A read (`GET /api/account/saved-books/{slug}`) is made when a toggle for a slug mounts and the
entry is `unknown`, and again on each visit to a book page, so a save made on another device shows
on the next visit. A `404` is "not saved". A read's answer is applied only while nothing is being
sent for that slug and `intended` equals `confirmed`; otherwise it is dropped, because the person's
own press is newer than anything the read could say.

Nothing is written to `localStorage` or `sessionStorage`.

### Lists (in memory, per mount)

| Where                     | Read                                                      | Held until                 |
| ------------------------- | --------------------------------------------------------- | -------------------------- |
| `/library`, «Продовжити слухати» | `GET /api/account/listening-positions?finished=false` | the route unmounts or the identity changes |
| `/library`, «Збережені»   | `GET /api/account/saved-books`                            | the same                   |
| `/`, home section         | `GET /api/account/listening-positions?finished=false&limit=4` | the same              |

### Progress on a card

Derived by 006's `bookProgress(book, point)` with the item's `book` (a `BookDetail`) and its
`position`, or, while that book is loaded in the player, the player's chapter, elapsed time and
finished state, exactly as `useBookProgress` feeds the book page. Nothing new is computed or
stored. The rounding and the `unknown` case are 006 data-model section 2; the server never returns
an `unknown` position (step 3 above), so a card always has a figure.
