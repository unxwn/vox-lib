# Data Model: Account Pages and Small Windows

Nothing new is stored: no table, no column, no migration. This file describes the domain reads the
two new endpoints add, the client state the screens hold, and the pure modules. Research numbers
(R1 and so on) are in research.md.

## 1. Domain reads (VoxLib.Model, VoxLib.Orchestrator)

### HistoryCursor (`VoxLib.Model/History/HistoryCursor.cs`)

| Field | Type | Rule |
| --- | --- | --- |
| `EndedAt` | `DateTimeOffset` | the `EndedAt` of the last event of the previous page |
| `Id` | `Guid` | its id; ties on `EndedAt` are broken by id, descending, as 012 orders |

The next page holds events strictly after the cursor in that order:
`EndedAt < cursor.EndedAt OR (EndedAt == cursor.EndedAt AND Id < cursor.Id)`. On the wire it is
base64url of `<EndedAt UTC ticks>:<Id>`; parsing lives in the API (`HistoryCursorText`), the record
in the model.

### IListeningHistoryStore.ListAcrossBooksAsync

```text
Task<IReadOnlyList<ListeningEvent>> ListAcrossBooksAsync(
    Guid accountId, DateTimeOffset since, HistoryCursor? before, int take, CancellationToken)
```

This account's events on published books, `EndedAt >= since`, after `before` when given, newest
first by `EndedAt` then `Id`, at most `take`.

### INoteStore additions

```text
Task<IReadOnlyList<BookWithNotes>> ListBooksWithNotesAsync(
    Guid accountId, int skip, int take, CancellationToken)
Task<IReadOnlyList<BookNote>> ListForBooksAsync(
    Guid accountId, IReadOnlyCollection<Guid> bookIds, CancellationToken)
```

`BookWithNotes(Guid BookId, DateTimeOffset LatestChange, int Count)` in `VoxLib.Model/Notes`:
published books on which the account has at least one note, ordered by `LatestChange` (the
greatest `UpdatedAt`) descending, then `BookId`. `ListForBooksAsync` returns the account's notes on
those books in book order (chapter position, offset, `CreatedAt`), the same order `ListAsync` gives
for one book.

### Orchestrator outcomes

- `ListeningHistory.ListAcrossBooksAsync(Listener, HistoryCursor?, CancellationToken)` →
  `ListHistoryAcrossBooksOutcome.Listed(IReadOnlyList<ListeningEvent> Events,
  IReadOnlyList<Book> Books, HistoryCursor? Next)` or `.NotSignedIn`. Page size
  `HistoryLimits.PageAcrossBooks = 50`; reads 51 to decide `Next`; `since` is now less
  `HistoryLimits.RetentionDays`.
- `BookNotes.ListAcrossBooksAsync(Listener, int page, CancellationToken)` →
  `ListNotesAcrossBooksOutcome.Listed(IReadOnlyList<NotesOfBook> Groups, bool HasMore)` or
  `.NotSignedIn`. `NotesOfBook(Book Book, DateTimeOffset LatestChange, IReadOnlyList<BookNote>
  Notes)`. Page size `NoteLimits.BooksPerPage = 20`; reads 21 books to decide `HasMore`; `page` is
  1-based and a page past the end is an empty list, not an error.

Both resolve books with `IBookRepository.FindByIdsAsync`, which returns published books only; an
event or a group whose book did not come back is dropped (a book withdrawn between the two reads).

## 2. Client state

### Session (`frontend/src/account/SessionProvider.tsx`)

```text
SessionContextValue = {
  session: Session
  refresh: (options?: { cause?: 'signOut' }) => Promise<Session>
  notice: 'signedOut' | 'expired' | null
  dismissNotice: () => void
}
```

| From | To | Cause | `notice` |
| --- | --- | --- | --- |
| `signedIn` | `anonymous` | `signOut` | `signedOut` |
| `signedIn` | `anonymous` | anything else | `expired` |
| any | `signedIn` | any | `null` |
| any | same state | any | unchanged |

`dismissNotice()` sets `null`. `SiteMessage` also calls it when the address changes.

### Account screens

| Screen | Phases | New in 021 |
| --- | --- | --- |
| sign-in | `form`, `alreadySignedIn` | `revealed`, field errors from leaving, `context` line, `showForm` after «Увійти з іншою адресою» |
| register | `editing`, `submitting`, `sent`, `alreadySignedIn` | `revealed`, checks on leave, «Змінити адресу» back to `editing` with the address |
| confirm | `incomplete`, `working`, `confirmed`, `alreadyConfirmed`, `expired`, `unavailable` | `incomplete`, `attempt` counter for retry |
| forgot-password | `editing`, `sent` | one resend in `sent` |
| reset-password | `incomplete`, `editing`, `submitting`, `done`, `expired` | `incomplete`, `revealed` |

`revealed` is false at mount and at the start of every submit.

### Feedback kinds (`frontend/src/feedback/draft.ts`)

| `Kind` (link token) | `WIRE_KIND` (unchanged) | Chip label | Description |
| --- | --- | --- | --- |
| `idea` | `idea` | Ідея | Як зробити бібліотеку кращою. |
| `book` | `bookRequest` | Побажання | Книжка, яку ви хочете тут почути. |
| `bug` | `bug` | Скарга | Щось не працює або працює не так. |

### Library views

| View | Address | Read | Page |
| --- | --- | --- | --- |
| Книжки | `/library` | listening positions and saved books (008) | unchanged |
| Історія | `/library/history` | `GET /api/account/listening-history` | 50 entries, cursor |
| Нотатки | `/library/notes` | `GET /api/account/notes` | 20 books, page number |

Each view's list is `{ status: 'loading' | 'read' | 'failed', items, next }`, read on mount and on
«Показати ще»; a `signedOut` read calls `refresh()` (which sets the `expired` notice) and the view
renders its signed-out state.

## 3. Pure modules (unit-tested under `node --test`)

- `frontend/src/account/initials.ts`: `initialsOf(email: string): string`. Part before the last
  «@» (the whole string if none); first letter or digit (`/[\p{L}\p{N}]/u`), else the first
  character; then, after the first `.`, `_` or `-` in that part (the three the spec's Clarifications name), the next letter or digit if
  any; upper-cased with `'uk'`. At most two characters.
- `frontend/src/account/fieldChecks.ts`: `checkAddress(value): string | undefined` (the sentence
  or nothing), `passwordShortBy(value, minimumLength): number`, `symbolsWord(count): string`
  (`1 символ`, `2 символи`, `5 символів`, `11 символів`, `21 символ`, `22 символи`).
