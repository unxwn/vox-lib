# Implementation Plan: Listening History and a Way Back

**Branch**: `feature/listening-history` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/012-listening-history/spec.md`

## Summary

Three slices on the existing stack. US1 is frontend only: every player action that moves playback
gets a `cause`, `PlayerProvider` decides what is a jump (research R1), and a pure way-back state
(R2) drives one control placed right after the play button in the bar and in the expanded view
(R3, contracts/ui.md §1). US2 records listening as a few meaningful events per book (segments with
revisions, pauses merged within two minutes, jumps, chapter markers, timer stops; R5) in a
`localStorage` queue with client event ids, delivers them to an idempotent batch endpoint (R7), and
shows them in a third player tab «Історія» (R13). US3 makes the history span devices: a random
device id per account per browser (R9), positions that say which device saved them so a
continuation from another device is recorded and offers a way back to this device's own place
(R10), clearing one book's history everywhere with a tombstone (R8), and the book page section.

## Technical Context

**Language/Version**: C# on .NET 10 (API), TypeScript with React 19, React Router 8 and Vite
(frontend)

**Primary Dependencies**: ASP.NET Core minimal APIs, EF Core with Npgsql. No new packages on either
side.

**Storage**: PostgreSQL: new tables `listening_events` and `listening_history_clears`, new nullable
column `listening_positions.device_id` (data-model.md). Browser `localStorage`: three new keys.

**Testing**: xunit with `WebApplicationFactory<Program>` (backend), `node --test` for pure modules
(`frontend/tests/unit`), Playwright with axe (`frontend/tests/a11y`).

**Target Platform**: evergreen browsers, phones from 320px; iOS Safari for the PWA.

**Project Type**: web application (backend + frontend).

**Performance Goals**: no re-render of the player tree from the way back's minute counter (a store
read with `useSyncExternalStore`); one history request per minute while playing, plus one per
committed event, debounced.

**Constraints**: Constitution I (accessibility) and II (dependency rule); no second live region;
no service worker; `keepalive` bodies under 64 KB; every region holding text opaque (axe).

**Scale/Scope**: at most 500 events per account per book; about 20 frontend files touched or
added, one backend vertical slice, three new browser spec files, four new unit test files.

## Constitution Check

*Before Phase 0 and again after Phase 1: both pass.*

| # | Question | Answer |
| - | -------- | ------ |
| 1 | Accessibility | Native buttons, tabs in the APG pattern, `<h3>` day groups, names equal to or starting with visible text, one polite announcement per offer through the existing region, no focus moves except the documented ones (contracts/ui.md). Media session: lock-screen `seekto` and previous/next track are jumps; skips are not. axe on every new state in the three new specs |
| 2 | Dependency rule | `Place`, `ListeningEvent` (with its rules in `Record`), `HistoryLimits`, `IListeningHistoryStore` in `.Model`; `ListeningHistory` orchestrator in `.Orchestrator`; EF and raw SQL in `.Dal`; contracts, parsing and mapping in `.Api`. Handlers only parse and map |
| 3 | Audio and access | No audio path changes. History is metadata about listening, signed-in only, no URLs stored |
| 4 | HTTP | `GET`/`DELETE /api/account/listening-history/{bookSlug}` and `POST …/{bookSlug}/events`, resources under `/api/account`, relative paths through `send` |
| 5 | Tests | Each behaviour names its endpoint test in tasks.md (`ListeningHistoryApiTests`, `ListeningHistoryLimitsTests`, `ListeningPositionTests`) |
| 6 | Abstractions | None of Principle VII's deferred items. "Listening events" are rows of a table, not the domain-events pattern: nothing publishes or subscribes to them. A second `BackgroundService` follows the existing `FeedbackDeliveryWorker` precedent and is not a deferred pattern |

No violations; Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/012-listening-history/
├── spec.md
├── plan.md                       # this file
├── research.md                   # R1 to R15
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── listening-history.md      # HTTP contract, and the position contract change
│   └── ui.md                     # the way back, the tab, the book page section
├── checklists/requirements.md
└── tasks.md
```

### Source code (repository root)

```text
backend/src/
├── VoxLib.Model/History/            Place.cs, ListeningEvent.cs, ListeningEventKind.cs, JumpCause.cs,
│                                     HistoryLimits.cs, IListeningHistoryStore.cs
├── VoxLib.Model/Listening/          ListeningPosition.cs (+ DeviceId)
├── VoxLib.Orchestrator/History/     ListeningHistory.cs (+ outcomes, IncomingEvent)
├── VoxLib.Orchestrator/Listening/   ListeningProgress.cs (+ deviceId passed through)
├── VoxLib.Dal/History/              ListeningEventDao.cs, ListeningHistoryClearDao.cs,
│                                     ListeningHistoryStore.cs
├── VoxLib.Dal/Listening/            ListeningPositionDao.cs, ListeningPositionStore.cs (+ device_id)
├── VoxLib.Dal/Persistence/          VoxLibDbContext.cs (config), Migrations/<ts>_ListeningHistory.*
└── VoxLib.Api/
    ├── History/                     ListeningHistoryEndpoints.cs, ListeningHistoryPruningWorker.cs,
    │                                 Contracts/Requests/*, Contracts/Responses/*
    ├── Listening/                   ListeningEndpoints.cs, Contracts (+ DeviceId)
    └── Program.cs                   registrations, worker switch, MapListeningHistoryEndpoints
backend/tests/VoxLib.Api.Tests/
├── History/                         History.cs (helpers), ListeningHistoryApiTests.cs,
│                                     ListeningHistoryLimitsTests.cs
├── Listening/                       ListeningPositionTests.cs (+ deviceId cases)
└── Infrastructure/ApiFixture.cs     ListeningHistory:PruningWorker:Enabled=false

frontend/src/
├── history/                         places.ts, wayBack.ts, recorder.ts, historyQueue.ts,
│                                     historySync.ts, device.ts, limits.ts, text.ts, messages.ts,
│                                     HistoryProvider.tsx, HistoryList.tsx, HistoryTab.tsx,
│                                     BookHistory.tsx, ClearHistory.tsx
├── api/history.ts                   new; api/listening.ts (+ deviceId); api/schema.d.ts regenerated
├── player/PlayerProvider.tsx        causes, jumps, WayBackStore, recorder calls, announcements
├── player/WayBackControl.tsx        new
├── player/Player.tsx                way back in bar and view; causes on chapter list, previous, next
├── player/PositionSlider.tsx        onSeek(seconds, 'step' | 'move')
├── player/mediaSession.ts           seekto as a move
├── player/positionSync.ts           deviceId in saves, device place written
├── player/usePlayer.ts              useWayBack()
├── notes/NotesTab.tsx               third tab
├── notes/NoteList.tsx               resume with cause 'note'
├── components/ChapterList.tsx       start with cause 'chapter'
├── components/ListenControl.tsx     resume with savedBy
├── components/icons.tsx             WayBackIcon
├── library/ContinueCard.tsx         resume with savedBy
├── routes/book.tsx                  BookHistory after BookNotes
├── root.tsx                         HistoryProvider between NotesProvider and PlayerProvider
└── styles/player.css, catalogue.css way back, history list, book section
frontend/tests/
├── unit/                            wayBack.test.ts, historyRecorder.test.ts, historyQueue.test.ts,
│                                     historyText.test.ts
└── a11y/                            way-back.spec.ts, listening-history.spec.ts,
                                     history-devices.spec.ts; player-layout.spec.ts and
                                     target-size.spec.ts extended
```

**Structure Decision**: the existing web application layout. History gets its own folder on both
sides (`History/` in each backend project, `frontend/src/history/`), like Notes did in 011, because
it is its own resource; the position change stays in `Listening/`.

## Approach by slice

### US1, the way back (frontend only)

1. Unit tests first for `history/places.ts` (distance, "is a jump") and `history/wayBack.ts`
   (transitions in data-model.md).
2. `PositionSlider` reports `'step'` or `'move'`; `mediaSession` passes `seekto` as a move.
3. `PlayerProvider`: options `{ cause, savedBy }` on `start`, `resume`, `seek`; `previous` and
   `next` carry `chapter`; the jump rule (R1) before `switchTo` and `seekTo`; `WayBackStore`;
   heard time from `timeupdate`; composed announcements (R4); cleared on book change and `clear()`.
4. Callers pass causes: `NoteList`, `Player` (chapter list), `ChapterList` on the book page.
5. `WayBackControl` and its placement and styles (contracts/ui.md §1).
6. `way-back.spec.ts`; `player-layout.spec.ts` and `target-size.spec.ts` gain the two-line bar.

### US2, the history on one device

1. Backend tests first (`ListeningHistoryApiTests`, `ListeningHistoryLimitsTests`), then Model,
   Orchestrator, Dal with the raw-SQL upsert, the endpoints, the worker. The tables come from the
   Foundational phase.
2. `pnpm --filter frontend gen:api-types` against the new API.
3. Unit tests first for `recorder.ts`, `historyQueue.ts`, `text.ts`.
4. `device.ts` (id only), `historySync.ts`, `HistoryProvider`, recorder calls in `PlayerProvider`,
   flush and forget on sign-out.
5. The «Історія» tab, `HistoryList`, «Слухати звідси» as a jump.
6. `listening-history.spec.ts`.

### US3, every device, clearing, book page

1. Backend tests first for the position `deviceId` and for clearing with the tombstone; then the
   position change through Model, Orchestrator, Dal and Api, and `DELETE`. The schema for both is
   already in the feature's one migration (Foundational phase).
2. `device.ts` device places; `positionSync` sends `deviceId`; `resume(..., { savedBy })` records
   `continued` and offers the way back (R10); «на іншому пристрої».
3. `ClearHistory` in the tab and the section; `BookHistory` on the book page.
4. `history-devices.spec.ts` with two contexts on one account.

## Order and agents

US1, then US2, then US3: each builds on the one before (US2 records the jumps US1 defines; US3
marks and clears what US2 stores). The Foundational phase creates the whole schema in one
migration, `ListeningHistory` (both tables and the position column, data-model.md), so `main`
receives one migration and no story regenerates it.

Two implementation agents, one after the other because they share the dev servers: agent A does
Setup and US1 (frontend only); agent B does Foundational, US2, US3 and the polish. Each runs the
full checks once at the end (CLAUDE.md CI section).

## Risks

- `PlayerProvider.tsx` is 1 500 lines with subtle ordering (`switching`, `noteEpoch`,
  `offPending`). The jump rule must read the place being left **before** `switchTo` or `seekTo`
  changes `lastKnownTime`. Keep the new logic in the pure modules and only call them from the
  provider.
- `schema.d.ts` regeneration needs the API on 5080 with the new endpoints; a stale `dotnet watch`
  serves old code (CLAUDE.md, port check).
- Time-based behaviour (one minute, two minutes) under `page.clock`: install before the first
  navigation and move in steps of at most a minute (CLAUDE.md).
- The two-line bar changes the bar's height; `player-layout.spec.ts` and the focus-not-obscured
  checks must be rerun at 320, 390, 768 and 1440px.
- A migration on `main` during this branch's life: regenerate, never merge the snapshot (CLAUDE.md).

## Complexity Tracking

Empty: no violations.
