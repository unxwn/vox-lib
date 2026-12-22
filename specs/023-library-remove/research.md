# Research: Removing a book from the library page

Decisions taken while planning 023. Each names what was chosen, why, and what was weighed.

## R1. Where "hidden from «Продовжити слухати»" is stored

**Decision**: A column on the position, `listening_positions.is_hidden boolean NOT NULL DEFAULT
false`, carried as `ListeningPosition.IsHidden`.

**Rationale**: Hidden is a fact about one person's position in one book and lives and dies with it:
a position removed with its chapter (`CatalogueSync`) or its account takes the flag with it, and
nothing else needs it. The list read already loads every position of the account, so filtering one
more boolean costs nothing.

**Alternatives considered**: A `hidden_books` table (a second thing to delete with accounts and
books, and a join for a list of four). A `hidden_at` timestamp compared with `updated_at` (see R2:
it depends on two clocks).

## R2. How playing the book again brings it back

**Decision**: The position upsert (`ListeningPositionStore.SaveIfNewerAsync`) sets
`is_hidden = false` in its `DO UPDATE SET`, which runs only when the report is newer than the stored
position. A new row starts `false` by the column default.

**Rationale**: "Played again" means exactly "a newer position was stored". Tying the flag to the
same `WHERE` that decides most recent wins makes it immune to clock skew: `updated_at` is the
client's clock capped at the server's, while a hide happens at server time, so comparing a
`hidden_at` with `updated_at` would leave a book hidden after it was played on a device whose clock
runs slow. An older report replayed from an offline queue does not apply and does not unhide, which
is right: it is not a new listen.

**Consequence**: A book hidden while it is playing in the player comes back at the next save (spec
edge case). Accepted in the spec.

**Rollback**: The previous release's upsert names its columns and never touches `is_hidden`, so it
runs unchanged on the new schema; under it a hidden book played again stays hidden until this
release is back. Old code never reads the flag, so a rollback simply shows hidden books again.

## R3. How «Повернути» restores a save in its place

**Decision**: `PUT /api/account/saved-books/{slug}` accepts an optional JSON body
`{ "savedAt": "<ISO 8601>" }`. Without it, nothing changes (the save is made now). With it, the save
is made at that time, capped at the server's now by a rule on the entity, `SavedBook.Record(accountId,
bookId, requestedAt, now)`, as `ListeningPosition.Record` caps a reported time. The insert remains
`ON CONFLICT DO NOTHING`, so a book already saved keeps its own time.

**Rationale**: «Збережені» is ordered by `saved_at` newest first. A restore that saved "now" would
move the book to the top after the next read, which is not "at the place it had" (FR-015). The
client already holds the original `savedAt` in the list it drew.

**Alternatives considered**: Deferring the `DELETE` until the offer expires (undo becomes a cancel,
nothing to restore). Rejected: a removal would not be stored for 8 seconds, so another device or a
closed tab would disagree with what the person saw, a failure would surface seconds after the card
went, and spec FR-013 shows the offer after a stored removal. A soft delete on `saved_books` was a
heavier change for the same effect.

## R4. Hiding and showing as an HTTP resource

**Decision**: `PUT /api/account/listening-positions/{bookSlug}/hidden` hides, `DELETE` on the same
address shows; both 204, idempotent, antiforgery-guarded, `no-store`. 404 `no-position` when the
caller has no position in a listed book, 404 `no-book` when the slug is not a listed book with a
recording. The list read gains `hidden` beside `finished` (`?finished=false&hidden=false`), and the
position on the wire gains `hidden: boolean`.

**Rationale**: Mirrors `saved-books/{slug}` and keeps the list a general collection: a filter, not a
silent exclusion, so a future screen that wants hidden books can ask for them. The single position
read (`GET .../{slug}`) keeps returning a hidden position, because the book page's «Продовжити»
must still offer it (FR-012).

## R5. Why the undo message has a timer of its own

**Decision**: The undo toast is `toast.custom(...)` with `duration: Infinity`; its content component
(`UndoToast`) runs its own countdown and calls `toast.dismiss(id)` when it ends.

**Rationale**: Sonner 2.0.8 pauses its timer only while the stack is expanded (pointer over it),
during a swipe and while the document is hidden (`index.mjs`: `if (expanded || interacting ||
isDocumentHidden) pauseTimer()`). Focus inside a toast does not pause it, so a keyboard or screen
reader user who reached «Повернути» by Alt+T could lose it mid-way, which FR-014b forbids. Sonner
also exposes no remaining time, so it could not drive the ring.

**Pause conditions**: pointer over the message (`pointerenter` / `pointerleave` on the content), focus
inside it (`focusin` / `focusout` with `relatedTarget`), `document.hidden`. The arithmetic (remaining
time, pause, resume) is the pure module `library/countdown.ts`, tested with `node --test`.

## R6. Drawing the time left

**Decision**: The close button holds an SVG circle around its × icon; its `stroke-dashoffset` runs
from the full circumference to 0 with a CSS animation of `var(--duration-undo)` (a new token,
`8s`), linear, `forwards`. The component sets `data-paused` on the message, and `toast.css` maps it
to `animation-play-state: paused`. The JS countdown is the truth; it reads the length from the
token once per message (`getComputedStyle(document.documentElement).getPropertyValue('--duration-undo')`),
falling back to 8000 ms, so the two cannot drift.

**Motion off**: `--duration-undo` is not one of the durations the motion-off block zeroes (it is a
timer, not a transition). Instead, `toast.css`'s existing motion-off block sets the ring's
`animation: none` and draws it as a full static outline, so nothing moves while the timer still runs
(FR-014a). In forced colours the ring's stroke is `CanvasText`.

**Accessibility**: The ring is `aria-hidden`. The close button keeps the site's name «Сховати
повідомлення». The remaining time is never announced (FR-014c).

## R7. Who owns the offer

**Decision**: `LibraryRemovals`, a provider mounted in `root.tsx` inside `SavedBooksProvider`, owns
the one current offer and exposes `remove(target)`, `restore()` and a subscription for the library
page (`useRemovals()`). It dismisses its toast (marked as ended by script, the `endedByScript`
pattern of `Player.tsx` and `SiteMessage.tsx`) when the signed-in address changes or the session
notice appears. Navigation does nothing to it.

**Rationale**: The `Toaster` is already at the root, so the message survives navigation by itself;
what must also survive is the ability to restore, which therefore cannot live in the library route.
The session rule matches 021: session messages and other toasts never stand together.

## R8. Pessimistic removal on the page

**Decision**: «Прибрати» is a `PendingButton` (`loading/PendingButton.tsx`): `aria-disabled` while the
request runs, a second press ignored (FR-025), the waiting words drawn by `data-pending-label`
(«Прибираємо…»). The card leaves only when the request succeeds. On failure it never moved, focus
never moved, and the failure message shows (FR-023). On `signedOut` the provider calls `refresh()`
and lets `SiteMessage` speak (FR-024).

**Rationale**: An optimistic removal would move focus to the next card and then have to drag it back
on failure, which is worse for a screen reader user than a short wait. The waiting rule draws
nothing for an answer under 300 ms, which is the usual case.

## R9. Where focus goes, and how it gets out of a toast

**Decision**: After a removal the page computes the target from the list as it was: the removal
control of the card at the same index in the new list, else the one at index − 1, else the
section's `h2` (given `tabIndex={-1}`). Focus is set in a layout effect after the list renders. After
«Повернути» on the library page, focus goes to the restored card's removal control; the page reacts
to the provider's restore event. Every path out of the undo toast that focuses something calls
`leaveToast()` first (`components/focusMainHeading.ts`), because Sonner refocuses the element that
had focus before the toast on the blur itself and would override ours.

**Alternatives considered**: Focusing the next card's title link (a person removing several in a row
would have to tab back each time); focusing the toast (moves the person away from the list).

## R10. The two cards

**Decision**: `RemoveButton` is passed as a child of `BookCard` in «Збережені» and rendered inside
`ContinueCard` beside «Продовжити» when the card is given `onRemove`. The home page passes none
(FR-005). It sits above the title link's stretched `::after` (`position: relative; z-index: 1`), and
the card's focus ring rule (`.book-card--continue:has(.book-card__title a:focus-visible)`) is
generalised to any card with a control of its own, so the card is not ringed when «Прибрати» has
focus. Visible text «Прибрати» with an icon; name «Прибрати «<title>» зі збережених» or
«Прибрати «<title>» з „Продовжити слухати“», which begins with the visible text.

## R11. The library page's lists become state

**Decision**: `routes/library.tsx` keeps `started` and `saved` in state seeded from the read, removes
an entry on success, and reinserts a restored one at `min(index, length)` from the provider's
restore event (the page remembers the index of what it removed). It reads with
`readListeningPositions({ finished: false, hidden: false })`; `HomeContinue` does the same.

**Rationale**: No re-read after each removal (one request per press is enough, and a re-read would
redraw the section). The server order is the same as the local one after a restore, because neither
`updated_at` (R2) nor `saved_at` (R3) moved.

## R12. No card exit animation

**Decision**: The removed card is unmounted at once and the grid closes the gap by itself. The undo
message enters with the existing toast animation.

**Rationale**: FR-022 allows motion but does not require it. Animating a grid reflow needs a FLIP
measurement of every following card, which `presence.tsx` does not do, for a change that happens a
few times a visit. Focus and the announcement are immediate either way.
