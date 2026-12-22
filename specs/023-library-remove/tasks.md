---
description: "Task list for 023, removing a book from the library page"
---

# Tasks: Removing a book from the library page

**Input**: `specs/023-library-remove/` (spec.md, plan.md, research.md, data-model.md, contracts/api.md,
contracts/ui.md, quickstart.md)

**Where**: the worktree `/workspaces/vox-lib/.worktrees/feature-library-remove`, slot 1 (API :5081,
web :5174, database `voxlib_wt1`, from `.env.worktree`). Run every command from the worktree root.
Read `CLAUDE.md` and `frontend/CLAUDE.md` there first: the gotchas about toasts (`leaveToast`,
`endedByScript`), `BookCard`'s stretched link, `PendingButton`, motion tokens and `check-design-tokens`
all apply.

**Tests**: required. Constitution VI and the spec's success criteria name endpoint tests, a unit test
and browser specs.

**Format**: `[ID] [P?] [Story] Description`. [P] = different files, no dependency on an unfinished task.

---

## Phase 1: Setup

- [x] T001 Start the worktree's servers as `quickstart.md` "Where" shows (`setsid nohup pnpm dev ...`), wait for `curl -sf localhost:5081/health`, warm `localhost:5174`, and confirm `dotnet tool restore` has run (needed by `dotnet ef`). No file changes.

---

## Phase 2: Foundational (backend and wire types; blocks every story)

**Purpose**: the hidden flag, the restore time and the HTTP surface of `contracts/api.md`.

### Hidden flag (research R1, R2; data-model "listening_positions")

- [x] T002 Add `public bool IsHidden { get; init; }` to `backend/src/VoxLib.Model/Listening/ListeningPosition.cs` with a doc comment (true while off «Продовжити слухати», cleared by any newer report); `Record(...)` leaves it false.
- [x] T003 Add `Task<bool> SetHiddenAsync(Guid accountId, Guid bookId, bool hidden, CancellationToken cancellationToken)` to `backend/src/VoxLib.Model/Listening/IListeningPositionStore.cs` (false when no row; never touches `updated_at`, `received_at`, `device_id`).
- [x] T004 Add `IsHidden` to `backend/src/VoxLib.Dal/Listening/ListeningPositionDao.cs` and map it in the entity configuration (find it from `VoxLibDbContext.cs`): column `is_hidden`, `NOT NULL`, default `false`.
- [x] T005 In `backend/src/VoxLib.Dal/Listening/ListeningPositionStore.cs`: add `is_hidden = false` to the upsert's `DO UPDATE SET` (under the existing `WHERE ... updated_at < EXCLUDED.updated_at`, R2) with a comment saying why; map `IsHidden` in `ToDomain`; implement `SetHiddenAsync` with `ExecuteUpdateAsync` on `(account_id, book_id)` returning whether a row matched.
- [x] T006 Generate the migration: `dotnet ef migrations add ListeningPositionHidden --project backend/src/VoxLib.Dal` (no `--startup-project`). Check it is one `AddColumn<bool>` with `defaultValue: false` and nothing else, and that the snapshot changed only by that column.

### Hide, show and the list filter (research R4; data-model rules)

- [x] T007 In `backend/src/VoxLib.Orchestrator/Listening/ListeningProgress.cs`: add `IsHidden` to `PositionInBook` and fill it in `ReadAsync` and `ToEntry`; add a `bool? hidden` parameter to `ListAsync` applied beside `finished`, before ordering and `limit` (update the doc comment); add `HideAsync(Listener, string slug, CancellationToken)` and `ShowAsync(...)` returning a new `HideOutcome` record hierarchy (`Done`, `NotSignedIn`, `NoSuchBook` for no listed book with a recording, `NoPosition`), both through `SetHiddenAsync`. Update every caller of `ListAsync` (grep) to pass `hidden`.
- [x] T008 In `backend/src/VoxLib.Api/Listening/Contracts/Responses/ListeningPosition.cs` add `bool Hidden` (last parameter, documented), and update `ToResponse` in `backend/src/VoxLib.Api/Listening/ListeningEndpoints.cs`.
- [x] T009 In `backend/src/VoxLib.Api/Listening/ListeningEndpoints.cs`: add `bool? hidden = null` to `GET /api/account/listening-positions` and pass it on; on the `{bookSlug}` group add `PUT "/hidden"` and `DELETE "/hidden"` (204; 401; 404 problem with title `no-book` or `no-position`), with `AntiforgeryGuard`, `NoStoreFilter` and `SignedInPolicy` as the group's other writes have, named `HideListeningPosition` / `ShowListeningPosition`, `.Produces...` like the neighbouring `PUT`.

### Restore a save at its own time (research R3)

- [x] T010 [P] In `backend/src/VoxLib.Model/Library/SavedBook.cs` add `static SavedBook Record(Guid accountId, Guid bookId, DateTimeOffset? requestedAt, DateTimeOffset now)`: `SavedAt` is `requestedAt` when given and not later than `now`, otherwise `now`, in UTC. Doc comment mirrors `ListeningPosition.Record`.
- [x] T011 In `backend/src/VoxLib.Orchestrator/Library/PersonalLibrary.cs` give `SaveAsync` a `DateTimeOffset? requestedAt` parameter and build the save with `SavedBook.Record`. Update callers.
- [x] T012 Create `backend/src/VoxLib.Api/Library/Contracts/Requests/SaveBookRequest.cs` (`public sealed record SaveBookRequest(DateTimeOffset? SavedAt)`), and in `backend/src/VoxLib.Api/Library/LibraryEndpoints.cs` let the `PUT /{bookSlug}` handler take an optional `SaveBookRequest? request` body (no body must still work exactly as today; verify minimal APIs treat a nullable body parameter as optional, and use `[FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)]` if not), passing `request?.SavedAt`.

### Endpoint tests (Constitution VI)

- [x] T013 [P] Create `backend/tests/VoxLib.Api.Tests/Listening/HiddenPositionsTests.cs` (`[Collection(AccountCollection.Name)]`, helpers from `Positions.cs` and `Accounts`), proving: hide answers 204 and the book leaves `?finished=false&hidden=false` but stays in the unfiltered list with `hidden: true`; the single read still returns it; hiding does not change `updatedAt` or the list order after `DELETE`; a newer report unhides; an older report does not; hide and show are idempotent; 404 `no-position` for a book never played; 404 `no-book` for an unknown slug; 401 anonymous; a write without the antiforgery token is refused; another account's list is untouched; with five started books of which one is hidden, `?finished=false&hidden=false&limit=4` returns four shown books (hiding comes before the limit). Extend `Positions.cs` with `HidePathFor(slug)` and helpers if it keeps the tests short.
- [x] T014 [P] Create `backend/tests/VoxLib.Api.Tests/Library/SavedBookRestoreTests.cs` proving: `PUT` with no body behaves as before; with a past `savedAt` the book is saved at that time and sorts by it in the collection; a future `savedAt` is capped at now; a `savedAt` on an already saved book keeps the original time; a malformed date is 400.
- [x] T015 Run `dotnet test backend/VoxLib.slnx` and `pnpm lint:cs`; fix until green.

### Wire types and API client

- [x] T016 Restart the worktree API so it serves the new routes (kill by PID, see CLAUDE.md), then `pnpm --filter frontend gen:api-types` (it reads `localhost:5080` in its script: run `openapi-typescript http://localhost:5081/openapi/v1.json -o src/api/schema.d.ts` from `frontend/` instead, or the equivalent with the worktree port) and commit `frontend/src/api/schema.d.ts`.
- [x] T017 In `frontend/src/api/library.ts`: `readListeningPositions` accepts `hidden?: boolean` and puts it in the query; add `hideStarted(slug)` and `showStarted(slug)` (`PUT` / `DELETE` `/api/account/listening-positions/<slug>/hidden`) returning the existing `WriteResult`, through `send` in `frontend/src/api/account.ts` as `saveBook` does; `saveBook(slug, options?: { savedAt?: string })` sends the JSON body only when `savedAt` is given. Map a 404 from hide/show to a distinct result (`gone`) if `WriteResult` has no fitting case.

**Checkpoint**: backend green, wire types regenerated, client functions in place.

---

## Phase 3: User Story 1, stop saving a book from the library page (P1) 🎯 MVP

**Goal**: «Прибрати» on every «Збережені» card; the undo message with its ring timer; «Повернути» from
any page.

**Independent test**: quickstart "Seeing it" step 3, first two bullets, and step 4.

### Countdown and the message (research R5, R6; contracts/ui.md §4, §5)

- [x] T018 [P] [US1] Create `frontend/src/library/countdown.ts`: pure functions over `{ total, remaining, runningSince: number | null }`: `start(total, now)`, `pause(c, now)`, `resume(c, now)`, `left(c, now)`, `done(c, now)`. No React, no imports without `.ts`, no enums or parameter properties (frontend CLAUDE.md, `node --test` only strips types).
- [x] T019 [P] [US1] Create `frontend/tests/unit/countdown.test.ts`: a running countdown reaches 0 at `total`; a pause holds `left`; a resume continues from the held value; two pauses in a row change nothing; `done` is true exactly at the end.
- [x] T020 [P] [US1] Add `--duration-undo: 8s; /* the undo message's timer and its ring (023 R6) */` to `frontend/src/styles/tokens.css` beside the other durations. Do NOT add it to the motion-off block that zeroes durations.
- [x] T021 [US1] Create `frontend/src/library/UndoToast.tsx`: the custom content for `toast.custom` (props: `id`, `text`, `onUndo: () => Promise<void>`, `onEnd: (how: 'timer' | 'close') => void`). Markup: `.toast.toast--undo` with the check icon (`toast__icon`), the text (`toast__title`), «Повернути» as a `PendingButton` with `data-pending-label="Повертаємо…"` and class `toast__button`, and a close button `.toast__close.toast__close--timed` named «Сховати повідомлення» holding an `aria-hidden` SVG ring (`<circle>` with `pathLength="1"`, class `toast__ring`) around `CloseIcon`. The timer uses `countdown.ts`, its length read once from `getComputedStyle(document.documentElement).getPropertyValue('--duration-undo')` (fallback 8000 ms); paused while a pointer is over the root (`pointerenter`/`pointerleave`), focus is inside (`focusin`/`focusout` with `relatedTarget`), the document is hidden (`visibilitychange`), or «Повернути» is pending; `data-paused` on the root mirrors it. Escape inside the message ends it as `close`. On the end it calls `toast.dismiss(id)` after `leaveToast()` only if focus is inside.
- [x] T022 [US1] In `frontend/src/styles/toast.css`: `.toast--undo` layout (text wraps, the two buttons stay on one row; the existing toast look); `.toast__ring` stroke in the toast's text colour, `stroke-dasharray: 1; stroke-dashoffset: 1` animating to `0` with `animation: toast-undo-ring var(--duration-undo) var(--ease-linear) forwards`, `[data-paused='true'] .toast__ring { animation-play-state: paused }`; in the existing motion-off block in this file, `.toast__ring { animation: none; stroke-dashoffset: 0 }`; forced colours: stroke `CanvasText`. Run `node frontend/scripts/check-design-tokens.mjs` (part of `pnpm lint`).

### The provider (research R7; contracts/ui.md §4 «Повернути»)

- [x] T023 [US1] In `frontend/src/library/SavedBooksProvider.tsx` add `learn(slug, account, saved)` to the context: sets the entry `known` with `intended = saved` for that account (ignored for another), so a player toggle for the same book agrees after a removal or a restore. Document it.
- [x] T024 [US1] Create `frontend/src/library/LibraryRemovals.tsx`: `LibraryRemovalsProvider` and `useRemovals()`. State: the one offer (data-model "Removal offer"). `remove({ list: 'saved', entry: SavedBook })` calls `removeSavedBook` (US2 adds `'started'`); on success calls `learn(slug, account, false)`, ends any current offer (its removal stands, FR-017), and shows `toast.custom` with `UndoToast`, id `library-removal-<n>`, `duration: Infinity`, text «<title>» прибрано зі збережених. Returns the outcome to the caller (`removed` | `failed` | `signedOut`). On `failed` shows the error toast of contracts/ui.md §2 (no timer, close button, the `toast.error` options `savedToasts.tsx` uses for failures) and leaves any current offer alone. On `signedOut` calls `refresh()` from `useSession` and shows nothing. `restore()` calls `saveBook(slug, { savedAt: entry.savedAt })`; on success `learn(slug, account, true)`, replaces the offer with an ordinary 4 s toast «<title> повернуто.» and emits a restore event `{ list, entry }` to subscribers (`onRestored(callback)` returning an unsubscribe); on failure the error toast of §4. Ends (dismiss, marked in an `endedByScript` set as `SiteMessage.tsx` does) when the signed-in address changes or the session `notice` appears. Navigation does nothing.
- [x] T025 [US1] Mount `LibraryRemovalsProvider` in `frontend/src/root.tsx` directly inside `SavedBooksProvider`.

### The control and the page (research R8 to R11; contracts/ui.md §1 to §3, §6)

- [x] T026 [P] [US1] Create `frontend/src/library/RemoveButton.tsx`: a `PendingButton` (`frontend/src/loading/PendingButton.tsx`) with `TrashIcon` from `components/icons.tsx`, visible «Прибрати», `aria-label` «Прибрати «<title>» зі збережених» or «Прибрати «<title>» з „Продовжити слухати“» by a `list` prop, `data-pending-label="Прибираємо…"`, class `book-card__remove`, forwarding a ref so the page can focus it, and `onRemove: () => Promise<void>`.
- [x] T027 [US1] In `frontend/src/styles/catalogue.css`: `.book-card__remove` (secondary outline style, card text colour, at least `var(--target-min)` tall, `position: relative; z-index: 1` above the stretched link, forced-colours `ButtonText`, focus ring as other card buttons); place it at the foot of a saved card; generalise the card focus-ring rule so a card whose own control has focus is not ringed (today `.book-card--continue:has(.book-card__title a:focus-visible)`; give saved cards in the library a class such as `book-card--removable` and cover both). Wrap rather than overflow at 390 px (contracts/ui.md §6).
- [x] T028 [US1] In `frontend/src/components/BookList.tsx` add an optional `renderExtra?: (book) => ReactNode` (or an `onRemove` prop) so the library can pass a `RemoveButton` as the `BookCard` child and the `book-card--removable` class, without changing the catalogue, search or author pages.
- [x] T029 [US1] In `frontend/src/routes/library.tsx` (`Signed`): keep `saved` in state seeded from the read; render «Збережені» through `BookList` with a `RemoveButton` per card; on a press call `useRemovals().remove(...)`; on `removed`, drop the entry and move focus by contracts/ui.md §3 (same index, else index − 1, else the section `h2` with `tabIndex={-1}`, which then shows `Nothing`), in a `useLayoutEffect` after the render; remember `{ slug → index }` of what was removed; subscribe with `onRestored` and reinsert at `min(index, length)`, then focus the restored card's `RemoveButton` after `leaveToast()`. Focus nothing on `failed` or `signedOut`.
- [x] T030 [US1] Create `frontend/tests/a11y/library-remove.spec.ts` (fixtures from `library-fixture.ts` and `session-fixture.ts`, one fresh session per test): with three saved books, removing the middle one leaves two, focus on the third's «Прибрати», the toast text and «Повернути»; «Повернути» restores it at index 1 with focus on its «Прибрати»; removing the only saved book shows the empty state with focus on the «Збережені» heading; a started and saved book keeps its «Продовжити слухати» card when removed from «Збережені»; offline (`context.route('**/api/account/saved-books/**', r => r.abort())`) the card stays, focus stays, the error toast stays; a deleted session cookie (`endSession` pattern from `site-message.spec.ts`) leaves the card and shows the session message; a double press removes once; the book page shows «Зберегти» afterwards; an anonymous visitor's `/library` has no «Прибрати» (FR-006); axe with no critical or serious violations with a toast showing.
- [x] T031 [US1] Create `frontend/tests/a11y/undo-toast.spec.ts` (motion on only where stated, `page.clock` installed before the first navigation, steps of at most a minute): the message goes after 8 s; it stays past 8 s while a pointer rests on it and while focus is in it (Alt+T or Tab into it), and goes 8 s of unpaused time after; the × ends it and focus returns by Sonner's rule; a second removal replaces the first and the first stays removed; navigating in-site to `/authors` keeps it and «Повернути» there restores (then `/library` shows the book in place); signing out removes it; under `emulateMedia({ reducedMotion: 'reduce' })` the ring has no running animation (`getAnimations()` empty) and the message still goes at 8 s; under `emulateMedia({ forcedColors: 'active' })` the ring's computed `stroke` and both buttons' computed `border-color` are system colours, not transparent.
- [x] T032 [US1] Run `pnpm --filter frontend test:unit`, the two new specs, `pnpm lint`, `pnpm format:check`; fix until green. Commit.

**Checkpoint**: US1 works and is proved on its own.

---

## Phase 4: User Story 2, take a started book off «Продовжити слухати» (P2)

**Goal**: «Прибрати» on every continue card on `/library`; hidden for the account; back when played.

**Independent test**: quickstart step 3, third and fourth bullets.

- [x] T033 [US2] In `frontend/src/library/HomeContinue.tsx` and `frontend/src/routes/library.tsx` read with `readListeningPositions({ finished: false, hidden: false, ... })` (FR-009, R11).
- [x] T034 [US2] Extend `LibraryRemovals.tsx`: `remove({ list: 'started', entry: ListeningPositionEntry })` calls `hideStarted`, text «<title>» прибрано з „Продовжити слухати“.; `restore()` for it calls `showStarted`; a `gone` (404) answer to a hide counts as removed (contracts/ui.md §2), to a show as failed with the «Увімкніть її знову на сторінці книжки.» sentence. `learn` is not called for this list.
- [x] T035 [US2] In `frontend/src/library/ContinueCard.tsx` accept an optional `onRemove` (and a ref for its button); when given, render `RemoveButton list="started"` inside `.continue` after «Продовжити». `frontend/src/library/ContinueListening.tsx` passes it through per entry; `HomeContinue` passes none (FR-005).
- [x] T036 [US2] In `frontend/src/routes/library.tsx` keep `started` in state too and apply T029's removal, focus and restore rules to «Продовжити слухати» with its own heading and empty state.
- [x] T037 [US2] In `frontend/src/styles/catalogue.css` lay «Продовжити» and «Прибрати» in one wrapping row inside `.continue` (contracts/ui.md §6), «Продовжити» first.
- [x] T038 [US2] Add to `frontend/tests/a11y/library-remove.spec.ts`: with two started books, removing the first leaves focus on the other's «Прибрати»; the home page's section no longer lists it; its book page still offers «Продовжити» at the same chapter (use `setPosition` from `library-fixture.ts`); recording a newer position for it (`setPosition` with a later time) brings it back on the next read; «Повернути» restores it in its place; a started and saved book stays in «Збережені»; a second browser context of the same account does not list it; offline (`context.route('**/listening-positions/**/hidden', r => r.abort())`) the card stays with focus on its «Прибрати» and the error toast stays.
- [x] T039 [US2] Run the two specs, `pnpm lint`, `pnpm format:check`; fix until green. Commit.

**Checkpoint**: US1 and US2 work independently.

---

## Phase 5: User Story 3, several removals in a row by keyboard (P3)

**Goal**: the focus and announcement rules hold over a sequence.

- [x] T040 [US3] Add to `frontend/tests/a11y/library-remove.spec.ts` a keyboard-only test: five saved books (seed with `setSaved`), focus the first «Прибрати», press Enter four times waiting for each card to go; after each, the focused element is the «Прибрати» of the card now in that place and its accessible name holds that book's title; the toast region holds exactly one message each time (`[data-sonner-toast]` count 1). Then the same for «Продовжити слухати» with three started books. Around one removal, record the bounding boxes of the banner, both section headings and every card before the removed one, and assert none moved (SC-006).
- [x] T041 [US3] Add a 390 px test (`page.setViewportSize({ width: 390, height: 844 })`): every «Прибрати» is visible without hover, is at least 44 px tall, the page has no horizontal scroll, and the toast's buttons are on one row.
- [x] T042 [US3] Add forced-colours and `prefers-contrast: more` runs of the library page with a toast showing to the existing high-contrast coverage (follow `high-contrast.spec.ts`: `color-contrast` off under forced colours only), and check `label-content-name-mismatch` passes for every «Прибрати». Under `prefers-contrast: more`, measure each «Прибрати» border colour against the card surface from computed style and assert at least 3:1 (FR-004; axe does not check non-text contrast).
- [x] T043 [US3] Run the specs; fix until green. Commit.

---

## Phase 6: Polish and cross-cutting

- [x] T044 Screenshots of `/library` at 1440, 1024 and 390 wide: the two sections with «Прибрати», a continue card with both buttons, the undo message showing (ring mid-way), the error message, an emptied section. Look at every one for layout faults (overlap, clipping, misalignment, a button that wraps alone) and fix them. Save them under the scratchpad, not the repository.
- [x] T045 [P] In `docs/BACKLOG.md`: add a row «023 library remove» to the manual screen reader table pointing at `specs/023-library-remove/quickstart.md` "Manual pass"; strike the item **Remove a book from the library page itself** under "Product: next features" with «Done in 023.».
- [x] T046 [P] If anything here deserves a gotcha (for example the own-timer toast pattern or the upsert clearing `is_hidden`), add one short entry to `frontend/CLAUDE.md` or `CLAUDE.md`, then `pnpm exec prettier --write` the file.
- [x] T047 Full checks once: `pnpm lint:cs && dotnet test backend/VoxLib.slnx && pnpm format:check && pnpm lint && pnpm --filter frontend test:unit && pnpm build`, then `pnpm test:a11y:built`. Record failures that are not this feature's (the known flakes in `docs/BACKLOG.md`) in the report rather than fixing them. Commit.

---

## Dependencies

- Phase 1 → Phase 2 → US1 → US2 → US3 → Polish. US2 reuses US1's provider, toast and page wiring, so
  it follows US1 rather than running beside it; US3 is tests over both.
- Inside Phase 2: T002 to T006 in order; T007 to T009 after T005; T010 to T012 independent of the
  hidden flag; T013 and T014 after their endpoints; T016 after T015; T017 after T016.
- Inside US1: T018, T019, T020, T026 in parallel; T021 after T018 and T020; T022 after T021; T024
  after T021 and T023; T029 after T024, T026 to T028.

## Parallel opportunities

- T010 with T002 to T006 (different projects' files).
- T013 with T014.
- T018, T019, T020, T026 at the start of US1.
- T045 with T046.

One implementation agent works through the list in order; [P] marks what it may batch.

## Implementation strategy

MVP is Phases 1 to 3: a saved book can be removed from the library with an undo, which is the backlog
item as 008 left it. US2 adds hiding started books, US3 proves the sequence. Commit after each
checkpoint with a Conventional Commit (`feat(api): ...`, `feat(web): ...`, `test(web): ...`).
