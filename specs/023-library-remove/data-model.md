# Data Model: Removing a book from the library page

## listening_positions (changed)

| Column      | Type      | Rule                                                                 |
| ----------- | --------- | -------------------------------------------------------------------- |
| `is_hidden` | `boolean` | NOT NULL, DEFAULT `false`. New. True while the book is off «Продовжити слухати». |

All other columns as 005 and 012 left them.

Migration `ListeningPositionHidden`: one `AddColumn` with the default, nothing else. It runs against
the previous release's code: its upsert names its columns and never mentions `is_hidden` (research
R2).

### Rules (Model and Orchestrator)

- `ListeningPosition.IsHidden` (init). `ListeningPosition.Record(...)` always produces `false`: a
  reported position is a listen, and a listen shows the book.
- `IListeningPositionStore.SetHiddenAsync(accountId, bookId, hidden, ct) → bool`: sets the flag on
  the existing row without touching `updated_at`, `received_at` or `device_id`; false when there is
  no row.
- `SaveIfNewerAsync`: `DO UPDATE SET ..., is_hidden = false` under the existing
  `WHERE listening_positions.updated_at < EXCLUDED.updated_at`.
- `ListeningProgress.HideAsync(listener, slug)` and `ShowAsync(listener, slug)` →
  `HideOutcome`: `Done` | `NotSignedIn` | `NoSuchBook` (not a listed book with a recording) |
  `NoPosition`.
- `ListeningProgress.ListAsync(listener, finished, hidden, limit)`: the `hidden` filter is applied
  with `finished`, before ordering and the limit, so a hidden position never takes a place under the
  limit.
- `ListeningProgress.ReadAsync` is unchanged and still returns a hidden position.

### States of one position

```text
           report (newer)               PUT .../hidden
 (none) ─────────────────▶ shown ───────────────────────▶ hidden
                             ▲  ◀──── DELETE .../hidden ────┘ │
                             └──────── report (newer) ────────┘
```

An older report changes nothing in either state.

## saved_books (unchanged schema)

### Rule (Model)

- `SavedBook.Record(accountId, bookId, requestedAt, now)`: `SavedAt` is `requestedAt` when given and
  not later than `now`, otherwise `now`. Mirrors `ListeningPosition.Record`.
- `PersonalLibrary.SaveAsync(listener, slug, requestedAt, ct)`: `requestedAt` is null for a plain
  save. The store's `ON CONFLICT DO NOTHING` keeps an existing save's own time.

## Removal offer (frontend, in memory)

| Field     | Meaning                                                                      |
| --------- | ---------------------------------------------------------------------------- |
| `id`      | The toast id, `library-removal-<n>`.                                         |
| `list`    | `saved` or `started`.                                                        |
| `book`    | The entry as the page drew it: the `SavedBook` (with `savedAt`) or the `ListeningPositionEntry`. |
| `account` | The signed-in address it belongs to.                                         |
| `state`   | `offered` → `restoring` → `restored` or `restoreFailed`; or `ended` (timer, ×, replaced, sign-out). |

At most one exists. A new removal ends the current one (its removal stands, FR-017).

## Countdown (frontend, pure: `library/countdown.ts`)

`{ total, remaining, runningSince | null }` with `start(now)`, `pause(now)`, `resume(now)`,
`left(now)`, `done(now)`. No React, `.ts` imports only, nothing that emits code (frontend CLAUDE.md).
