# Implementation Plan: Removing a book from the library page

**Branch**: `feature/library-remove` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/023-library-remove/spec.md`

## Summary

Every card on «Моя бібліотека» gets a «Прибрати» button. In «Збережені» it ends the save through
the existing `DELETE /api/account/saved-books/{slug}`; in «Продовжити слухати» it hides the book
through a new sub-resource, `PUT /api/account/listening-positions/{slug}/hidden`, backed by an
`is_hidden` column on `listening_positions` that the position upsert clears whenever a newer
position is stored, so "played again" brings the book back with no clock comparison (R1, R2). A
successful removal shows one undo message through the site's Sonner `Toaster`: custom content
with «Повернути» and a close button whose outline fills over 8 seconds, on a timer of our own that
stands still under a pointer, under focus and while the tab is hidden, because Sonner pauses only
on hover (R5, R6). «Повернути» restores exactly what was there: a hidden position is shown again
(its `updated_at` never moved), and a save is made again with its original `savedAt`, which
`PUT /saved-books/{slug}` now accepts in an optional body (R3). A root-level provider owns the offer,
so it survives navigation and ends on sign-out (R7). The library page removes pessimistically with
a `PendingButton`, then moves focus by the spec's rule (R8, R9).

## Technical Context

**Language/Version**: C# 14 on .NET 10 (backend); TypeScript 7, React 19, React Router 8 (frontend)

**Primary Dependencies**: ASP.NET Core minimal APIs, EF Core with Npgsql; Sonner 2.0.8 for toasts
(already the site's one `Toaster`); nothing new

**Storage**: PostgreSQL. One migration: `listening_positions.is_hidden boolean NOT NULL DEFAULT
false`. `saved_books` is unchanged.

**Testing**: xunit + `WebApplicationFactory<Program>` (`backend/tests/VoxLib.Api.Tests/`);
`node --test` for the pure countdown module; Playwright + axe for the library page
(`frontend/tests/a11y/`)

**Target Platform**: The PWA in evergreen browsers, VoiceOver on iOS and TalkBack on Android

**Project Type**: Web application (backend + frontend)

**Performance Goals**: A removal answers within the site's waiting rule: nothing drawn under 300 ms,
the pending state held 500 ms once drawn (`loading/waiting.ts`)

**Constraints**: The migration runs against the previous release's code (CLAUDE.md). Every duration
in a stylesheet is a token (`check-design-tokens.mjs` check 7). The motion-off query appears in the
five agreed places. No `aria-label` that differs from what is drawn except by adding words after it
(`label-content-name-mismatch`).

**Scale/Scope**: A person's lists are at most the catalogue (4 books now, fewer than 20). Two
endpoints added, one changed, one list filter added; one new toast kind; one control on two card
kinds.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Question | Answer |
| - | -------- | ------ |
| 1 | Accessibility | Yes. Native buttons with names that start with their visible text and add the book and the list (FR-002). Focus moves by FR-018 and never waits for motion. Announcements come only from the toast region (FR-019), the restored and failed states included. The ring is the one animated part; it carries information (time left), so it is not decoration, and it is still under motion off while the timer runs (FR-014a). No playback path is touched. |
| 2 | Dependency rule | Yes. The hidden rule lives in `ListeningPosition` and `ListeningProgress` (Model, Orchestrator), the restore-with-time rule in `SavedBook.Record` (Model). Handlers parse and map only. |
| 3 | Audio and access | No path touches audio. Both new routes are signed-in only, the caller's own, `no-store`. |
| 4 | HTTP | Yes. `.../listening-positions/{slug}/hidden` is a sub-resource with `PUT` and `DELETE`, mirroring `saved-books/{slug}`; the list gains a `hidden` filter beside `finished`. Relative paths from the frontend. |
| 5 | Tests | Yes. `HiddenPositionsTests` and `SavedBookRestoreTests` (endpoint tests) prove the backend; `library-remove.spec.ts` and `undo-toast.spec.ts` prove the page; `countdown.test.ts` proves the timer arithmetic. |
| 6 | Abstractions | None adopted. A column, not a table or an event (R1). |

Post-design re-check (after Phase 1): unchanged, all yes. The contracts add no deferred pattern.

## Project Structure

### Documentation (this feature)

```text
specs/023-library-remove/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1 to R12
├── data-model.md        # Phase 1: the column, the rules, the states
├── quickstart.md        # Phase 1: how to see it work and how to prove it
├── contracts/
│   ├── api.md           # The HTTP changes
│   └── ui.md            # The controls, messages, focus and layout
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
backend/src/
├── VoxLib.Model/Listening/ListeningPosition.cs          # + IsHidden
├── VoxLib.Model/Listening/IListeningPositionStore.cs    # + SetHiddenAsync
├── VoxLib.Model/Library/SavedBook.cs                    # + Record(..., requestedAt, now)
├── VoxLib.Orchestrator/Listening/ListeningProgress.cs   # + HideAsync, ShowAsync, hidden filter
├── VoxLib.Orchestrator/Library/PersonalLibrary.cs       # SaveAsync takes an optional time
├── VoxLib.Dal/Listening/ListeningPositionDao.cs         # + IsHidden
├── VoxLib.Dal/Listening/ListeningPositionStore.cs       # upsert clears it; SetHiddenAsync
├── VoxLib.Dal/Persistence/Migrations/<ts>_ListeningPositionHidden.cs
├── VoxLib.Api/Listening/ListeningEndpoints.cs           # + /hidden PUT and DELETE, ?hidden=
├── VoxLib.Api/Listening/Contracts/Responses/ListeningPosition.cs  # + Hidden
├── VoxLib.Api/Library/LibraryEndpoints.cs               # PUT takes an optional body
└── VoxLib.Api/Library/Contracts/Requests/SaveBookRequest.cs       # new

backend/tests/VoxLib.Api.Tests/
├── Listening/HiddenPositionsTests.cs                    # new
└── Library/SavedBookRestoreTests.cs                     # new

frontend/src/
├── api/library.ts                 # hideStarted, showStarted, saveBook(slug, { savedAt })
├── api/schema.d.ts                # regenerated
├── library/countdown.ts           # new, pure: remaining time, pause and resume
├── library/UndoToast.tsx          # new: the message's content, the ring, the timer
├── library/LibraryRemovals.tsx    # new: provider at the root; remove, restore, the one offer
├── library/RemoveButton.tsx       # new: «Прибрати» on a card, a PendingButton
├── library/SavedBooksProvider.tsx # + learn(slug, account, saved)
├── library/ContinueCard.tsx       # + an optional remove control
├── library/HomeContinue.tsx       # asks for hidden=false
├── routes/library.tsx             # lists in state, removal, focus, restore
├── root.tsx                       # mounts LibraryRemovals inside SavedBooksProvider
├── styles/catalogue.css           # the control on both cards, the focus ring rule
├── styles/toast.css               # the undo message, the ring, its motion-off rule
└── styles/tokens.css              # + --duration-undo: 8s

frontend/tests/
├── unit/countdown.test.ts
└── a11y/library-remove.spec.ts, a11y/undo-toast.spec.ts
```

**Structure Decision**: The existing web layout. The feature is library code, so new frontend
modules go in `frontend/src/library/`; the countdown is pure and unit-tested beside the history
modules' rules (`.ts` imports, no React, no emitted syntax; frontend CLAUDE.md).

## Complexity Tracking

No violations.
