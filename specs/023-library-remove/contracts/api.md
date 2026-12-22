# API contract: Removing a book from the library page

All routes: signed-in only (`AccountDefaults.SignedInPolicy`), the caller's own (the account comes
from the session), `NoStoreFilter`. State-changing routes carry `AntiforgeryGuard`; the frontend
sends them through `send` in `frontend/src/api/account.ts` (antiforgery retry).

## PUT /api/account/listening-positions/{bookSlug}/hidden

Takes the book off the caller's «Продовжити слухати». Idempotent.

| Answer | When |
| ------ | ---- |
| 204 | Hidden (or already hidden). `updated_at` unchanged. |
| 400 | Antiforgery problem. |
| 401 | Not signed in. |
| 404 `no-book` | No listed book with a recording has this slug. |
| 404 `no-position` | The caller has no position in this book. |

## DELETE /api/account/listening-positions/{bookSlug}/hidden

Puts it back. Idempotent; same answers, 204 when shown (or already shown).

## GET /api/account/listening-positions (changed)

New optional query `hidden` (`true` | `false`), applied with `finished` before ordering and
`limit`. Absent: hidden and shown positions both returned, as today. The library page and the home
section ask `?finished=false&hidden=false` (with `limit=4` on the home page).

## Listening position on the wire (changed)

`ListeningPosition` gains `hidden: boolean`. It appears in the list above and in
`GET /api/account/listening-positions/{bookSlug}`, which still returns a hidden position (the book
page's «Продовжити»).

## PUT /api/account/saved-books/{bookSlug} (changed)

Optional JSON body:

```json
{ "savedAt": "2026-12-20T18:04:11Z" }
```

| Body | Effect |
| ---- | ------ |
| none, or no `savedAt` | Saved now, as today. |
| `savedAt` not later than now | Saved at that time (the undo of a removal). |
| `savedAt` later than now | Saved now (capped, never an error). |
| book already saved | Nothing changes; its own time is kept. |

Answers unchanged: 204, 400, 401, 404 `No such book`. A body that is not valid JSON, or a `savedAt`
that is not a date, is 400 from the framework.

## Types

`frontend/src/api/schema.d.ts` is regenerated with `pnpm --filter frontend gen:api-types` from the
worktree's API, and committed.
