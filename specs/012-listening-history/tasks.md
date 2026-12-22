# Tasks: Listening History and a Way Back

**Input**: spec.md (with Clarifications 2026-12-08), plan.md, research.md (R1 to R15),
data-model.md, contracts/listening-history.md, contracts/ui.md, quickstart.md.

**Format**: `- [ ] T### [P?] [Story] Description with file path`. [P] = can run in parallel with
the other [P] tasks of its phase (different files, no dependency on an unfinished task). Tests are
written before the code they test and must fail first; "Run: fails" means run it and see it fail
for the expected reason before writing the code.

**Order**: Phase 1 → Phase 2 (US1) → Phase 3 (schema) → Phase 4 (US2) → Phase 5 (US3) → Phase 6
(polish). The schema phase blocks US2 and US3 only, so US1 can be built and shipped without it. Agent A does
T001 to T022; agent B does T023 to T076. They never run at the same time (shared dev servers).

**Conventions every task follows**: UI strings are Ukrainian and copied verbatim from
contracts/ui.md; prose, comments and docs are English with no em dashes and no double hyphens;
comments in the style of the file being edited; tokens only in CSS (`check-design-tokens.mjs`);
every state-changing call goes through `send` in `frontend/src/api/account.ts`; any provider call
made on behalf of an account takes the account as an argument (CLAUDE.md, provider effect
ordering); pure modules under `frontend/src/history/` import siblings with the `.ts` extension and
have no React import, so `node --test` runs them (as `frontend/src/player/sleepTimer.ts` does).

## Phase 1: Setup

- [X] T001 Read `CLAUDE.md` (Gotchas in full), `.specify/memory/constitution.md`, and every
  document in `specs/012-listening-history/`. Run `pnpm --filter frontend test:unit` and
  `dotnet test backend/VoxLib.slnx` once and note any failure that exists before this feature, so
  it is not mistaken for one this feature causes
- [X] T002 Make sure the dev servers serve the current build: `curl -s localhost:5080/health`
  answers and port 5173 serves; otherwise start `pnpm dev` detached as CLAUDE.md describes (kill
  stale servers by PID, check 5080 is free, wait for /health, then warm the web server with one
  visit)

---

## Phase 2: User Story 1, a way back after a jump (Priority: P1)

**Goal**: after any jump the player offers one press back to the place just left, then forward
again (spec US1, FR-001 to FR-007). Frontend only.

**Independent test**: play a book, jump by each kind of jump, confirm the way back is offered,
returns within a second, and that skips and slider keys offer nothing (quickstart §1).

### Tests for User Story 1

- [X] T003 [P] [US1] Write `frontend/tests/unit/wayBack.test.ts` (node:test, as
  `frontend/tests/unit/sleepTimer.test.ts`) for the pure modules of T004 and T005:
  `isJump(from, to)` is true for another chapter at any offsets, true for the same chapter 31
  seconds apart, false at 30 and at 0 apart; `jumped` from `none` gives `offered back` with
  `target = from`, `from = to`, `heardMs = 0`; a second `jumped` replaces target and resets
  `heardMs`; `used(state, placeLeft)` gives `offered forward` with `target = placeLeft` and
  `from = previous target`, and `used` again gives `offered back`; `heard(state, 59_999)` keeps it,
  a further 1 ms makes `none`; `heard` with a delta of 10 000 adds only `HEARD_STEP_CAP_MS` (2 000);
  `cleared` gives `none`; `wayBackText(target, currentChapterPosition, numberOf)` gives
  «Повернутися до 27:10, розділ 4» when the chapters differ and «Повернутися до 27:10» when they are
  the same, using `clockTime` (so 185 s is «3:05» and 3723 s is «1:02:03»); `offerSentence` adds
  «Можна » and a full stop: «Можна повернутися до 27:10, розділ 4.». Run: fails
- [X] T004 [P] [US1] Create `frontend/src/history/places.ts`: `export type Place = {
  chapterPosition: number; offsetSeconds: number }`, `JUMP_THRESHOLD_SECONDS = 30`,
  `isJump(from, to)`, `samePlace(a, b, toleranceSeconds)` (same chapter and within tolerance, used
  by the recorder later), and `export type JumpCause = 'note' | 'chapter' | 'slider' | 'history' |
  'back' | 'forward'` (research R1)
- [X] T005 [US1] Create `frontend/src/history/wayBack.ts` with the type and pure transitions of
  research R2 and data-model.md ("Way back state transitions"): `WAY_BACK_NONE`, `jumped(state,
  from, to)`, `used(state, placeLeft)`, `heard(state, deltaMs)`, `cleared()`,
  `HEARD_LIMIT_MS = 60_000`, `HEARD_STEP_CAP_MS = 2_000`, `wayBackText`, `offerSentence`
  (importing `clockTime` from `../player/timeInWords.ts`). Run T003: passes
- [X] T006 [US1] Write `frontend/tests/a11y/way-back.spec.ts` (serial; sign in once and save state
  to `test-results/way-back-state.json`, reusing the helpers' pattern of `notes.spec.ts`: `player`,
  `expand`, `playFrom`, `writeNote`, `antiforgeryHeader`; the player's announcements are
  `body > [role="status"]`). Locate the control by role and exact name
  (`getByRole('button', { name: 'Повернутися до …' })`). Cases:
  1. Note jump to another chapter (spec US1 scenario 1): write a note at chapter 1 near 0:20 through
     the API (as `createNoteThroughApi` does), play chapter 2 from 120 s, open «Нотатки», press the
     note's moment. The way back is visible in the expanded view with the text «Повернутися до
     2:0x, розділ 2» (compute the expected second from the element's time just before the press,
     allow ±1 s); collapse the view: it is in the bar, exactly once on the page. The status region
     says «Розділ: Вступ. Можна повернутися до …, розділ 2.» once
  2. Pressing it resumes chapter 2 within 1 s of the left place (read `audio.currentTime` and the
     chapter line), and the same element is now «Повернутися до 0:2x, розділ 1» (scenario 2) and
     still has focus
  3. A slider move within one chapter more than 30 s away (set the range input's value and dispatch
     `change`, as a drag release does) offers «Повернутися до m:ss» with no chapter (scenario 3)
  4. No offer after: skip back, skip forward, the slider's ArrowRight and PageUp, skip forward
     across a chapter's end (seek to 5 s before the end, then skip forward) (scenario 7, FR-002).
     Assert the control is absent and nothing about it was announced
  5. Previous and next chapter buttons in the view each offer a way back (clarification Q2)
  6. Keyboard (scenario 6, SC-002): focus the bar's play button, press Tab: the focused element is
     the way back. Make a jump from the chapter list with the keyboard: focus stays on the chapter
     button that was pressed
  7. Paused for two minutes (`page.clock` installed before the first navigation, then
     `page.clock.fastForward('01:00')` twice while paused): still offered (FR-005)
  8. One minute of playing (scenario 4): with real time, play on for 62 s (`test.slow()`): the
     control is gone and the status region said nothing new; if it had focus, focus is on the bar's
     play button
  9. Changing book (open the compiled book `COMPILED_BOOK` from `pages.ts` and press «Слухати»):
     no offer
  10. Signing out while it is offered (`pressSignOut` from `session-fixture.ts`, in a context made
      for this case so the saved state stays valid): the player and the offer are gone (FR-005)
  11. With the book loaded, choosing another chapter on the book page (`Слухати розділ …` in
      `#main`) offers a way back (FR-001); for this case and cases 3 and 5, pressing the way back
      returns within 1 s of the place left (SC-001)
  12. axe (`AxeBuilder`, the same options the other player specs use) with the offer in the bar
      at 390 and 1440 px and in the expanded view: no violations, and zero `color-contrast`
      incompletes inside `.way-back`
  Run: fails

### Implementation for User Story 1

- [X] T007 [US1] `frontend/src/player/PositionSlider.tsx`: `onSeek(seconds, kind)` where `kind` is
  `'step'` from `onKeyDown` and `'move'` from the native `change` listener; update the doc comment
  (a step never offers a way back, a move may, research R1)
- [X] T008 [US1] `frontend/src/player/mediaSession.ts`: no change of shape. Update the doc comment
  of `handle` to say that `seekto` is a slider move (a jump past 30 seconds), `previoustrack` and
  `nexttrack` are chapter jumps, and `seekbackward` and `seekforward` are skips (clarifications Q2
  and Q3); the registration itself changes in T010
- [X] T009 [US1] `frontend/src/player/PlayerProvider.tsx`, the jump rule (research R1). Add
  `type MoveOptions = { cause?: JumpCause; savedBy?: string | null }` and change the context
  signatures: `start(book, chapterPosition, options?)`, `resume(book, chapterPosition,
  offsetSeconds, options?)`, `seek(seconds, options?: { fast?: boolean; cause?: JumpCause })`.
  Add a helper `placeNow(): Place | null` reading `loaded.current` and
  `Math.floor(lastKnownTime.current)`, and `noteJump(cause, to)` that, **before** `switchTo` or
  `seekTo` changes anything, checks `cause !== undefined`, the same book slug is loaded, and
  `isJump(placeNow(), to)`; if so it hands `(from, to)` to the way-back store (T010). `start` and
  `resume` call it with `to = { chapterPosition, offsetSeconds: resume ? offset : 0 }` only when
  the target book is the loaded one; `previous` and `next` (and so the lock screen's tracks) pass
  `chapter`; `seek` passes its cause. Do not add a cause to `skip`, `play` on a finished book,
  auto-advance in `onEnded`, recovery, or the sleep timer's chapter hold
- [X] T010 [US1] In `frontend/src/player/PlayerProvider.tsx` add a `WayBackStore` class beside
  `SleepTimerStore` (`read`, `subscribe`, notifies only when the offer appears, changes direction or
  target, or goes) holding the `wayBack.ts` state. Feed `heard` from the existing `onTimeUpdate`
  handler: when the element is not paused, add `performance.now()` minus the previous
  `timeupdate`'s time (reset that time on `playing` and on `pause`). Clear it in `switchTo` when the
  book changes and in `clear()`. Expose `wayBack: WayBackSource` and `takeWayBack()` in the context
  value: `takeWayBack` calls `unlock()` first, reads `placeNow()` as the place left, computes the
  `used` state, and moves with `resume(book, target.chapterPosition, target.offsetSeconds, { cause:
  direction })` when the target is in another chapter or `seekTo` within the chapter. A target whose
  chapter is not in `book.chapters` is never offered. Register the media session's `seek` as
  `actSeek(seconds, { fast, cause: 'slider' })`
- [X] T011 [US1] Announcements (research R4, contracts/ui.md §1 "Announcements") in
  `frontend/src/player/PlayerProvider.tsx`: add `ANNOUNCEMENTS.wayBack(text)` returning the
  `offerSentence`; keep a `wayBackPending` ref like `offPending`; `switchTo` appends it after
  «Розділ: …» in the same `announce` call; a jump within the chapter announces it from a
  `queueMicrotask` if `switchTo` has not taken it; the sleep timer's «Таймер сну вимкнено.» prefix
  still comes first. The offer going says nothing
- [X] T012 [US1] Add `useWayBack()` to `frontend/src/player/usePlayer.ts` (a
  `useSyncExternalStore` over `wayBack`, returning `{ direction, text } | null`, `text` from
  `wayBackText` with the chapter number taken from `state.book.chapters` index + 1)
- [X] T013 [P] [US1] Add `WayBackIcon` to `frontend/src/components/icons.tsx` (curved arrow back,
  the skip icons' stroke, `aria-hidden`, a `size` prop like its neighbours); a `direction` prop
  mirrors it for forward
- [X] T014 [US1] Create `frontend/src/player/WayBackControl.tsx`: renders nothing when
  `useWayBack()` is null; otherwise `<button type="button" className="way-back"
  data-direction={direction} onClick={takeWayBack}>` with the icon and the text, no `aria-label`
  (contracts/ui.md §1). Prop `fallback: RefObject<HTMLButtonElement | null>` (the play button of
  its region): when the offer goes while this button has focus, focus `fallback` after the render
  (an effect that remembers whether it had focus, as `ChaptersAndNotes` does for its panel)
- [X] T015 [US1] `frontend/src/player/Player.tsx`: give both play buttons refs; render
  `<WayBackControl>` immediately after the bar's play button inside `.player__transport` (view
  closed) and immediately after the view's play button inside `.player__transport--large`; set
  `data-way-back="true"` on the section while `useWayBack()` is not null; `ViewPosition` passes
  `seek(seconds, kind === 'move' ? { cause: 'slider' } : undefined)`; the chapter list's `onStart`
  passes `{ cause: 'chapter' }`. Update the component's doc comment (no control exists twice still
  holds)
- [X] T016 [P] [US1] Pass causes from the other callers: `frontend/src/notes/NoteList.tsx` resumes
  with `{ cause: 'note' }`; `frontend/src/components/ChapterList.tsx` (book page) starts with
  `{ cause: 'chapter' }` (it becomes a jump only when that book is loaded, which the provider
  decides)
- [X] T017 [US1] Styles in `frontend/src/styles/player.css` (contracts/ui.md §1 "Placement" and
  research R3): `.player[data-way-back] .player__bar` wraps with `height: auto` and
  `min-height: var(--player-bar)`; `.player[data-way-back] .player__bar .player__transport` is
  `display: contents` (only while offered, so nothing else moves when there is no offer);
  `.way-back` is a 44px pill with `--surface-sunk` fill, `--border-control` border, radius 22px,
  icon then text, `flex-basis: 100%`, `order: 1`; at `(min-width: 40em)` centred with `max-width:
  32rem` in the bar and `24rem` in the view; forced colours keep a `ButtonText` border; the
  existing focus ring applies. Check the bar's existing gap rules still hold on line 1
- [X] T018 [US1] Extend `frontend/tests/a11y/player-layout.spec.ts`: with a way back offered, at 320,
  390, 768 and 1440 px the control is below every other bar control (its top ≥ their bottom), fits
  inside the bar without horizontal overflow, the page's bottom padding equals the bar's height,
  and the last element of the page can be scrolled fully above the bar; the expanded view shows it
  between the transport and the dock. Extend `frontend/tests/a11y/target-size.spec.ts` so the way
  back is measured (≥ 44 px tall)
- [X] T019 [US1] Run `pnpm --filter frontend test:unit` and `pnpm --filter frontend exec playwright
  test tests/a11y/way-back.spec.ts tests/a11y/player-layout.spec.ts tests/a11y/target-size.spec.ts
  tests/a11y/player-controls.spec.ts tests/a11y/player-media-session.spec.ts tests/a11y/notes.spec.ts`;
  fix until green (restart the dev server first if styles look stale: CLAUDE.md, critical.css)
- [X] T020 [US1] `pnpm format:check && pnpm lint && pnpm build`; fix
- [X] T021 [US1] Commit (`feat(web): offer a way back after a jump in the player`)
- [X] T022 [US1] Agent A hand-over: run the whole `pnpm --filter frontend test:a11y` once; report
  what changed, test counts, and anything left

**Checkpoint**: US1 complete and shippable on its own.

---

## Phase 3: Foundational, the schema (blocks US2 and US3, not US1)

**Purpose**: the whole database change of the feature in one migration (plan.md "Order and
agents"), so no story regenerates it.

- [X] T023 Create `backend/src/VoxLib.Model/History/Place.cs` (`readonly record struct
  Place(int ChapterPosition, int OffsetSeconds)`), `ListeningEventKind.cs`, `JumpCause.cs` (members
  in data-model.md, PascalCase), `HistoryLimits.cs` (`RetentionDays = 90`, `MaxPerBook = 500`,
  `MaxPerBatch = 100`, `MaxSegmentSeconds = 604800`), and `ListeningEvent.cs` with the `required`
  init properties of data-model.md "Domain" (the `Record` factory comes in T033). XML doc comments
  in the style of `backend/src/VoxLib.Model/Notes/BookNote.cs`
- [X] T024 Add `DeviceId` (`Guid?`, doc: the device whose save is stored, null before 012) to
  `backend/src/VoxLib.Model/Listening/ListeningPosition.cs` as an init property and a `Guid?
  deviceId` parameter of `Record(...)`; pass `null` from the one existing caller in
  `backend/src/VoxLib.Orchestrator/Listening/ListeningProgress.cs` for now (US3 passes the real one)
- [X] T025 Create `backend/src/VoxLib.Dal/History/ListeningEventDao.cs` and
  `ListeningHistoryClearDao.cs` (one property per column of data-model.md; `Kind` and `Cause` as
  strings), add `DeviceId` (`Guid?`) to `backend/src/VoxLib.Dal/Listening/ListeningPositionDao.cs`
- [X] T026 Configure them in `backend/src/VoxLib.Dal/Persistence/VoxLibDbContext.cs`: DbSets
  `ListeningEvents` and `ListeningHistoryClears`; tables, snake_case column names, `id` with
  `ValueGeneratedNever`, `kind` and `cause` `varchar(16)`, FKs to `accounts` and `books` with
  cascade, composite key for the clears table, the indexes named
  `ix_listening_events_account_id_book_id_ended_at` and `ix_listening_events_ended_at`; and the
  `device_id` column on `listening_positions`. Follow the `BookNoteDao` block's style and comments
- [X] T027 Migration: `dotnet tool restore`, then `dotnet ef migrations add ListeningHistory
  --project backend/src/VoxLib.Dal` (no `--startup-project`, CLAUDE.md). Read the generated file:
  two `CreateTable`, one `AddColumn` on `listening_positions`, the indexes, nothing else. Apply it
  with `dotnet ef database update --project backend/src/VoxLib.Dal`
- [X] T028 `dotnet build backend/VoxLib.slnx` and `dotnet test backend/VoxLib.slnx` green (nothing
  uses the new tables yet); `dotnet format backend/VoxLib.slnx`

**Checkpoint**: the schema exists; US2 can start.

---

## Phase 4: User Story 2, the book's listening history (Priority: P2)

**Goal**: listening becomes a few meaningful events per book, delivered without loss or duplicates,
shown in the player's «Історія» tab with «Слухати звідси» (spec US2, FR-008 to FR-011, FR-015 to
FR-018).

**Independent test**: listen, pause, jump and let the timer stop playback; open «Історія»; each
event is there once, in order, with its place; «Слухати звідси» works and can be undone (quickstart
§2).

### Server tests for User Story 2

- [X] T029 [US2] Create `backend/tests/VoxLib.Api.Tests/History/History.cs`, helpers in the style of
  `backend/tests/VoxLib.Api.Tests/Notes/Notes.cs`: `CollectionFor(slug)`, `EventsFor(slug)`,
  `PostEventsAsync(client, slug, Guid deviceId, params object[] events)` and a raw variant taking
  any body, `ListAsync(client, slug)` returning typed items, builders `Segment(id, from, to,
  occurredAt, endedAt, durationSeconds, revision)`, `Pause(...)`, `Jump(..., cause)`,
  `ChapterAdvanced(...)`, `TimerStop(...)`, `Continued(...)` producing anonymous objects with the
  wire names of contracts/listening-history.md, and a direct-to-database insert for the limits tests
- [X] T030 [US2] Write `backend/tests/VoxLib.Api.Tests/History/ListeningHistoryApiTests.cs`
  (`[Collection(AccountCollection.Name)]`, `AccountApiFixture`, books from
  `Positions.CreateBookAsync`, accounts from `Accounts.SignedInAsync`), one `[Fact]` each:
  every kind round-trips with every field and the poster's `deviceId`; the list is newest first by
  `endedAt` then `id`; an empty history is 200 `{ items: [] }`; the same batch posted twice leaves
  one row per id; a segment's higher revision replaces `to`, `endedAt`, `durationSeconds`, a lower
  or equal one changes nothing, and posting revision 3 then 2 equals posting 2 then 3; a different
  `kind` under an existing id changes nothing; rejected and the rest stored, one fact per rule
  (unknown kind, jump without cause, cause on a pause, segment without `from`, segment without
  duration, duration 604801, `endedAt` before `occurredAt`, chapter position 0, negative offset,
  negative revision); a future `occurredAt` is stored capped at the server's now; 400 with
  `errors.deviceId` for a missing or non-uuid `deviceId`, 400 with `errors.events` for no events
  and for 101; another account posting an event with my event's id changes nothing in mine, and
  neither account ever lists the other's events (SC-006); GET and POST signed out answer 401 with
  `Cache-Control: no-store`; every 200 carries `no-store` and `X-Robots-Tag: noindex`; POST without
  the antiforgery header answers 400; unknown book: GET and POST answer 404. Run: fails (404s,
  the routes do not exist)
- [X] T031 [US2] Write `backend/tests/VoxLib.Api.Tests/History/ListeningHistoryLimitsTests.cs`:
  with 500 events already stored for one account and book (inserted directly), posting one newer
  event leaves 500 with the oldest gone and another book's events untouched; an event whose
  `endedAt` is 91 days old (inserted directly) is not listed; posting an event with `occurredAt`
  91 days ago answers 200, not rejected, and stores nothing; `ListeningHistory.ForgetExpiredAsync`
  resolved from a scope of the fixture's services deletes the 91-day-old rows of every account and
  keeps the 89-day-old ones. Run: fails
- [X] T032 [US2] In `backend/tests/VoxLib.Api.Tests/Infrastructure/ApiFixture.cs`, next to the other
  `UseSetting` calls, set `ListeningHistory:PruningWorker:Enabled` to `false` with a comment saying
  why (a timer must not delete rows under a test; CLAUDE.md on the feedback worker)

### Server implementation for User Story 2

- [X] T033 [US2] `ListeningEvent.Record(...)` in `backend/src/VoxLib.Model/History/ListeningEvent.cs`
  with every rule of data-model.md "Domain", returning null when a rule is broken and capping times
  at `now` (as `ListeningPosition.Record` does); `IListeningHistoryStore.cs` with the four methods
  of data-model.md
- [X] T034 [US2] `backend/src/VoxLib.Orchestrator/History/ListeningHistory.cs`: the outcomes
  (`ListHistoryOutcome`, `RecordEventsOutcome`, `ClearHistoryOutcome`, sealed records as in
  `BookNotes.cs`), `IncomingEvent` (id, parsed kind and cause or null when unknown, places,
  times, duration, revision), `ListAsync`, `RecordAsync` (books through `IBookRepository`; each
  incoming event through `Record`, collecting rejected ids; events older than `RetentionDays`
  dropped silently; then one `store.RecordAsync`), `ForgetExpiredAsync`. `ClearAsync` comes in US3.
  Register it in `backend/src/VoxLib.Api/Program.cs` next to `BookNotes`
- [X] T035 [US2] `backend/src/VoxLib.Dal/History/ListeningHistoryStore.cs` implementing
  `IListeningHistoryStore` (register next to `BookNoteStore`): `ListAsync` with `AsNoTracking`,
  the `since` filter, order by `EndedAt` desc then `Id` desc, `Take(MaxPerBook)`; `RecordAsync` in
  one transaction: read the book's `cleared_at`, then per event one
  `ExecuteSqlInterpolatedAsync` `INSERT … ON CONFLICT (id) DO UPDATE SET to_chapter, to_offset,
  ended_at, duration_seconds, revision, received_at WHERE listening_events.revision <
  EXCLUDED.revision AND listening_events.account_id = EXCLUDED.account_id AND
  listening_events.kind = EXCLUDED.kind`, skipping events with `occurred_at <= cleared_at`; then
  `DELETE` the rows of that account and book beyond the newest 500 by `ended_at desc, id desc`.
  Comment why it is raw SQL, citing `ListeningPositionStore.SaveIfNewerAsync`.
  `ForgetOlderThanAsync` with `ExecuteDeleteAsync`. Times to UTC before Npgsql. `ClearAsync` throws
  `NotImplementedException` until T060
- [X] T036 [US2] `backend/src/VoxLib.Api/History/Contracts/Requests/RecordEventsRequest.cs`,
  `ListeningEventRequest.cs` (`Kind` and `Cause` as `string?`, every field nullable so a missing one
  is a rejection), `PlaceRequest.cs`; `Contracts/Responses/ListeningHistory.cs`
  (`Items`), `ListeningEvent.cs` (with `DeviceId`, enums for kind and cause), `Place.cs`,
  `RecordEventsResult.cs` (`Rejected`)
- [X] T037 [US2] `backend/src/VoxLib.Api/History/ListeningHistoryEndpoints.cs`:
  `MapListeningHistoryEndpoints` with a group on `/api/account/listening-history/{bookSlug}`,
  `RequireAuthorization(AccountDefaults.SignedInPolicy)`, `NoStoreFilter`; `GET ""` and
  `POST "/events"` (with `AntiforgeryGuard`), names `ListListeningHistory` and
  `RecordListeningEvents`, summaries, `Produces` like `NotesEndpoints.cs`; batch validation (400
  naming `deviceId` or `events`), parsing strings into the domain enums (camel case, unknown →
  null), mapping domain to response once. Map it in `Program.cs` after `MapNotesEndpoints`. The
  class doc says why it is outside the account rate limit
- [X] T038 [US2] `backend/src/VoxLib.Api/History/ListeningHistoryPruningWorker.cs`, modelled on
  `FeedbackDeliveryWorker.cs`: hourly `PeriodicTimer`, a scope, `ForgetExpiredAsync`, a failed pass
  logged and retried next tick; registered in `Program.cs` only when
  `ListeningHistory:PruningWorker:Enabled` is true (default true), with a comment like the
  feedback worker's
- [X] T039 [US2] `dotnet test backend/VoxLib.slnx` (T030 and T031 green, nothing else broken) and
  `dotnet format backend/VoxLib.slnx`

### Client tests for User Story 2

- [X] T040 [US2] Restart the API so 5080 serves the new endpoints (CLAUDE.md: kill by PID, check the
  port is free, start detached, wait for /health; quickstart "Prerequisites" check answers 401), then
  `pnpm --filter frontend gen:api-types`; commit-ready `frontend/src/api/schema.d.ts`
- [X] T041 [P] [US2] Write `frontend/tests/unit/historyRecorder.test.ts` for T046's
  `HistoryRecorder` with an injected clock and id generator and an `emit` spy: playing across two
  chapter auto-advances for three simulated hours with a `progress` call every 15 s emits one
  segment id (many revisions, the last with `to` in the third chapter and `durationSeconds` 10 800)
  plus two `chapterAdvanced` (SC-003); each `progress` raises `revision` by 1 and keeps the id;
  `playing` while a segment is already open (recovery, a new address) changes nothing;
  pause then play at the same place 90 s later continues the same segment and emits no pause
  (FR-009, scenario 2); pause then play after 121 s emits a `pause` with `occurredAt` = the pause
  time and opens a new segment; pause then play 40 s away emits the pause at once; `tick()` after
  2 min of pause and `hidden()` during a pause both commit the pause; a jump closes the segment at
  `from`, emits a `jump` with the cause, and a pending pause is dropped; a timer stop emits
  `timerStop` and no pause; a segment of under 5 s of playing is never emitted (and an
  already-emitted revision of it is not possible, because the first emit waits for 5 s);
  `occurredAt` values are strictly increasing even when the clock returns the same millisecond;
  `bookChanged()` commits a pending pause and closes the segment; `reset()` forgets everything
  without emitting. Run: fails
- [X] T042 [P] [US2] Write `frontend/tests/unit/historyQueue.test.ts` for T044's functions, each
  taking a `Storage`-like object (a small in-memory fake in the test): `enqueue` upserts by id and
  keeps the higher revision; `pending(storage, account, slug)` returns that account's entries for
  the book in `occurredAt` order; more than 500 for one account and book drops the oldest;
  `dequeue(storage, sent)` removes an entry only if its revision is not newer than the one sent;
  `dropBook` and `forget(storage, account)` remove only what they name; a stored value with another
  `version` or invalid JSON reads as empty; a storage whose methods throw never throws. Run: fails
- [X] T043 [P] [US2] Write `frontend/tests/unit/historyText.test.ts` for T045's `text.ts`: the
  sentence of every kind and every cause exactly as in contracts/ui.md §2, split into the parts the
  list renders (before the arrow, after it) so the arrow can be `aria-hidden`; a segment within one
  chapter names it once; `continued` with and without `from`; `playPlace(event)` per research R12
  (segment `to`, jump `from`, continued `to`, the others `to`, `chapterAdvanced` at 0);
  `dayHeading(date, now)` gives «Сьогодні», «Вчора», «5 грудня» and «5 грудня 2025» (genitive month
  names for all twelve months); `groupByDay(events, now)` keeps newest first and groups by the local
  date of `endedAt`; `whenLine(event, isOtherDevice)` gives «18:41», «18:00 · 41 хв» and
  «18:41 · на іншому пристрої». Run: fails

### Client implementation for User Story 2

- [X] T044 [P] [US2] `frontend/src/history/limits.ts` (`MAX_PER_BOOK = 500`, `RETENTION_DAYS = 90`,
  `BATCH_SIZE = 50`, `PAUSE_MERGE_MS = 120_000`, `SAME_PLACE_SECONDS = 5`, `MIN_SEGMENT_MS = 5_000`)
  and `frontend/src/history/historyQueue.ts` (the `voxlib.pendingHistory` shape of data-model.md,
  every access caught as `frontend/src/player/positionSync.ts` does). Run T042: passes
- [X] T045 [P] [US2] `frontend/src/history/text.ts` and `frontend/src/history/messages.ts` (every
  string of contracts/ui.md §2 and the clear texts of §2 "Clearing", in one object, as
  `frontend/src/notes/messages.ts`); the history event type `HistoryEvent` (the wire event plus
  `deviceId`) taken from `schema.d.ts`. Run T043: passes
- [X] T046 [US2] `frontend/src/history/recorder.ts`: `class HistoryRecorder` (constructor `{ now,
  newId, emit }`), methods `playing(slug, place)`, `progress(place)`, `paused(place)`,
  `chapterAdvanced(place)`, `jumped(from, to, cause)`, `timerStopped(place)`, `continued(from,
  to)`, `ended(place)`, `tick()`, `hidden()`, `bookChanged()`, `reset()`, following research R5 and
  data-model.md "Segment states"; `emit(slug, event)` receives wire-shaped events. Run T041: passes
- [X] T047 [US2] `frontend/src/history/device.ts`: `deviceIdFor(account, storage = localStorage)`
  with the `voxlib.devices` shape of data-model.md, made with `crypto.randomUUID()` on first need,
  every access caught (a storage that refuses gives a fresh id per page, never an error)
- [X] T048 [US2] `frontend/src/api/history.ts` (relative paths only): `readHistory(slug)` returning
  `{ state: 'read', items } | { state: 'signedOut' } | { state: 'failed' }` like `readNotes`;
  `sendEvents(slug, deviceId, events, { keepalive })` through `send` returning `{ outcome: 'sent',
  rejected } | { outcome: 'drop' } | { outcome: 'retry' }` per research R7 "Outcomes"
- [X] T049 [US2] `frontend/src/history/historySync.ts`, `class HistorySync` in the shape of
  `PositionSync`: `setAccount(account)` (signing in flushes that account's queue), `record(account,
  slug, event)` (enqueue, then flush two seconds later, debounced), `flush()` (per book, batches of
  `BATCH_SIZE` oldest first, outcomes applied with `dequeue` and `dropBook`), `start(isPlaying)`
  attaching `pagehide`, `visibilitychange` to hidden (keepalive, one batch), `online`, and a 60 s
  interval that flushes while `isPlaying()`; `forget(account)`. Doc comment cites research R7
- [X] T050 [US2] `frontend/src/history/HistoryProvider.tsx` (research R11): owns one `HistorySync`
  and one `HistoryRecorder` whose `emit` calls `sync.record` for the account the provider was told
  and upserts into the held entry; context value `{ store, read(slug, account), record: { …the
  recorder's methods, each taking the account first }, deviceId(account), flush(), forget(account)
  }`; `read` switches to the account first and merges the server items with `pending(...)` from the
  queue, by id, higher revision winning; everything dropped when the account changes. A hook
  `useBookHistory(slug, { refresh })` like `useBookNotes`. Mount it in `frontend/src/root.tsx`
  between `NotesProvider` and `PlayerProvider`, with a comment on why there
- [X] T051 [US2] Wire the recorder in `frontend/src/player/PlayerProvider.tsx` (research R6), always
  passing the signed-in account and doing nothing for a visitor: `onPlaying` → `playing`; the
  `onPause` branch that is a real pause → `paused`; `onEnded` auto-advance → `chapterAdvanced` and
  last chapter → `ended`; `checkSleep`'s stop and the end-of-chapter timer hold → `timerStopped`
  (before the pause they cause, so the pause handler does not also record a pause: add a ref the
  pause handler checks); `noteJump` → `jumped` with the cause; a book change in `switchTo` →
  `bookChanged`; `clear()` → `reset` and `forget(account)`; `pauseAndSave` also awaits the history
  flush. Every 15 s while playing call `progress` and `tick`: add an optional `onTick` argument to
  `PositionSync.start` in `frontend/src/player/positionSync.ts` and call it from the existing
  interval, so there is one timer; call `hidden()` from the history sync's hide handler
- [X] T052 [US2] Write `frontend/tests/a11y/listening-history.spec.ts` (serial, one sign-in saved to
  `test-results/listening-history-state.json`; a fresh account so its history starts empty). Cases:
  scenario 1, play chapter 1 for 20 s then pause for longer than two minutes (`page.clock`
  installed before navigation, fast-forward in one-minute steps): «Історія» shows one «Слухали:
  розділ 1, 0:00 → 0:2x» and one «Пауза: розділ 1, 0:2x» and nothing else; scenario 2, pause and
  play within a few seconds: no new entries; a jump from a note: «Перехід з нотатки: …» with both
  places; the sleep timer's stop (choose «5 хв», fast-forward five minutes in one-minute steps):
  «Таймер сну зупинив: …» and no pause entry for it; auto-advance (seek to 3 s before chapter 1's
  end): «Почався розділ 2»; newest first under «Сьогодні»; «Слухати звідси» on an entry moves
  playback there and offers the way back (scenario 7); a reload keeps every entry (delivered, and
  read back from the API: check with `context.request.get` that the API holds each id once);
  offline (`context.setOffline(true)`): play and jump, the entries appear in the open tab at once;
  back online, the API holds each exactly once (SC-005, FR-016); signing out with entries still
  queued leaves `voxlib.pendingHistory` without this account's entries (FR-017); axe with the tab
  selected (empty state and with entries), no violations and zero `color-contrast` incompletes;
  every «Слухати звідси» and «Очистити історію цієї книжки» is at least 44 px tall (FR-018).
  Run: fails (no «Історія» tab yet)
- [X] T053 [US2] `frontend/src/history/HistoryList.tsx`: day sections with `<h3>` headings and an
  `<ol>` each (contracts/ui.md §2 "The list"), entry sentence with the arrow `aria-hidden` plus a
  visually hidden « до », the when line, and «Слухати звідси» per R12 (absent when the chapter
  position is not in `book.chapters`), whose click is `unlock()` then `resume(book, chapter,
  offset, { cause: 'history' })`. Props: `book`, `events`, `isOtherDevice(event)` (US2 passes
  `() => false`; US3 fills it in)
- [X] T054 [US2] `frontend/src/history/HistoryTab.tsx` (loading text, failure with `role="alert"`,
  empty state, `HistoryList`) and the third tab in `frontend/src/notes/NotesTab.tsx`: `TABS` gains
  `'history'`, the tab «Історія» after «Нотатки», its panel reads with `useBookHistory(book.slug)`
  when selected, the tab list's name becomes «Розділи, нотатки та історія». Styles for the list,
  entries and the empty state in `frontend/src/styles/player.css`, opaque panel fill
- [X] T055 [US2] Run `pnpm --filter frontend test:unit`, the history and way-back specs, and the
  player specs (`pnpm --filter frontend exec playwright test tests/a11y/listening-history.spec.ts
  tests/a11y/way-back.spec.ts tests/a11y/player*.spec.ts tests/a11y/notes.spec.ts
  tests/a11y/listening-position.spec.ts`); fix until green
- [X] T056 [US2] Commit (`feat: record listening history and show it in the player`)

**Checkpoint**: US1 and US2 complete.

---

## Phase 5: User Story 3, history on every device, and the listener's to clear (Priority: P3)

**Goal**: entries from other devices marked, a continuation recorded with a way back to this
device's own place, one book's history cleared everywhere, and the book page section (spec US3,
FR-012 to FR-014).

**Independent test**: quickstart §3.

### Server tests for User Story 3

- [X] T057 [US3] Extend `backend/tests/VoxLib.Api.Tests/Listening/ListeningPositionTests.cs`: a
  save with `deviceId` is read back with it, in the per-book read and in the list; a save without
  it reads `deviceId: null`; a non-uuid `deviceId` is 400 naming `deviceId`; an older save from
  another device changes neither the position nor its `deviceId`; a newer one changes both.
  Run: fails
- [X] T058 [US3] Add clearing facts to
  `backend/tests/VoxLib.Api.Tests/History/ListeningHistoryApiTests.cs`: DELETE answers 204 and the
  list is empty; the listening position, the notes and the saved book of that account are unchanged;
  DELETE twice answers 204 twice; another book's history and another account's history of the same
  book are untouched; an event with `occurredAt` before the clear posted after it answers 200, is
  not rejected, and is not stored; one after the clear is stored; unknown book 404; signed out 401
  with `no-store`; without the antiforgery header 400. Run: fails

### Server implementation for User Story 3

- [X] T059 [US3] Position `deviceId` end to end: `ListeningPositionRequest` gains `Guid? DeviceId`
  (a non-uuid string is a 400 from binding; check the problem names `deviceId`, and add the field to
  the endpoint's validation if binding does not) and `ListeningPosition` response gains `Guid?
  DeviceId` in `backend/src/VoxLib.Api/Listening/Contracts/`; `ListeningEndpoints.cs` passes it and
  maps it back; `ListeningProgress.RecordAsync` and the read and list in
  `backend/src/VoxLib.Orchestrator/Listening/ListeningProgress.cs` carry it; `SaveIfNewerAsync` in
  `backend/src/VoxLib.Dal/Listening/ListeningPositionStore.cs` inserts and updates `device_id` with
  the rest of the row; `ToDomain` maps it. Update the doc comments that cite the 005 and 008
  contracts to mention 012
- [X] T060 [US3] Clearing: `ClearAsync` in `ListeningHistoryStore` (one transaction: delete the
  book's rows, upsert `listening_history_clears` with `ON CONFLICT (account_id, book_id) DO UPDATE
  SET cleared_at`), `ListeningHistory.ClearAsync` with its outcome, and `DELETE ""` in
  `ListeningHistoryEndpoints.cs` (`AntiforgeryGuard`, name `ClearListeningHistory`, 204 or 404)
- [X] T061 [US3] `dotnet test backend/VoxLib.slnx` green and `dotnet format backend/VoxLib.slnx`;
  restart the API (CLAUDE.md) and `pnpm --filter frontend gen:api-types`

### Client tests for User Story 3

- [X] T062 [US3] Write `frontend/tests/a11y/history-devices.spec.ts`: one fresh account signed in
  twice, in two browser contexts with separate storage (device A and device B), states saved to
  `test-results/history-devices-a.json` and `-b.json`. Cases: A listens and jumps; B opens
  «Історія»: A's entries carry «на іншому пристрої», and B's own (after B listens) do not
  (scenario 1, FR-014); B listens chapter 1 to 0:30 and stops, A listens further in chapter 2;
  B opens the book page and presses «Продовжити»: the history on B has «Продовжили з іншого
  пристрою: розділ 1, 0:30 → розділ 2, …», the way back offers «Повернутися до 0:30, розділ 1»,
  and the status region says «Продовжено з іншого пристрою. Можна повернутися до 0:30, розділ 1.»
  (scenario 2); a device with no own place continuing records the entry without `from` and offers
  no way back; the book page section «Історія прослуховування» shows five entries and «Показати всю
  історію (N)» (seed extra events with `context.request.post` to the events endpoint using the
  antiforgery helper of `notes.spec.ts`); the disclosure keeps focus and toggles `aria-expanded`
  and its text; «Очистити історію цієї книжки» → focus on «Скасувати»; Escape returns focus to the
  clear button; «Очистити» empties the section (it goes, focus on `#main`) and announces «Історію
  цієї книжки очищено.»; reopening on A shows the empty tab; the position offered by «Продовжити»
  and the notes are unchanged (scenario 3, FR-013); the prerendered document of the book page
  (`page.request.get` of the path, no scripts) contains no «Історія прослуховування»; a signed-out
  visitor and a second account see no section (FR-012, SC-006); axe on the section collapsed and
  expanded, the confirmation group, and the tab with marked entries. Run: fails

### Client implementation for User Story 3

- [X] T063 [US3] `frontend/src/history/device.ts`: `readOwnPlace(account, slug)` and
  `writeOwnPlace(account, slug, place)` over `voxlib.devicePlaces` (at most 50 books per account,
  oldest dropped, every access caught); `frontend/src/player/positionSync.ts` sends `deviceId` (from
  `deviceIdFor(account)`) in every save and calls `writeOwnPlace` for each save it makes;
  `frontend/src/api/listening.ts` types pick up `deviceId` from the regenerated schema
- [X] T064 [US3] `frontend/src/player/PlayerProvider.tsx` (research R10): in `resume`, when the book
  is not the loaded one and `options.savedBy` is a device id other than this account's own, read
  `readOwnPlace`; record `continued(own ?? null, to)`; when `own` exists and `isJump(own, to)`,
  offer the way back to `own` and announce `ANNOUNCEMENTS.continued(text)` = «Продовжено з іншого
  пристрою. » followed by the offer sentence (contracts/ui.md §1). A `savedBy` that is null or this
  device's id changes nothing
- [X] T065 [P] [US3] `frontend/src/components/ListenControl.tsx` and
  `frontend/src/library/ContinueCard.tsx` pass `{ savedBy: position.deviceId ?? null }` to `resume`
- [X] T066 [US3] «На іншому пристрої»: `HistoryProvider` exposes this browser's device id for the
  signed-in account; `HistoryTab` passes `isOtherDevice = (event) => event.deviceId !== own` to
  `HistoryList`
- [X] T067 [US3] `clearHistory(slug)` in `frontend/src/api/history.ts` through `send` (`'done' |
  'signedOut' | 'failed'`); `clear(slug, account)` in `HistoryProvider`: switch to the account,
  call it, on success set the entry to ready and empty, drop the book's queued entries
  (`dropBook`), and close the open segment so the next one gets a new id (`bookChanged` semantics
  without changing book)
- [X] T068 [US3] `frontend/src/history/ClearHistory.tsx`: the button and the in-place confirmation
  group of contracts/ui.md §2 "Clearing" (focus to «Скасувати», Escape and «Скасувати» return focus
  to the button, failure texts with `role="alert"`, success calls `onCleared`); used at the end of
  `HistoryTab` (on success focus the tab panel and announce through `usePlayer().announce`)
- [X] T069 [US3] `frontend/src/history/BookHistory.tsx` (contracts/ui.md §3): renders nothing until
  signed in and read with at least one entry (as `BookNotes`), `<h2>` «Історія прослуховування»,
  the latest five, the disclosure «Показати всю історію (N)» / «Згорнути історію», `ClearHistory`
  (success: focus `#main`, announce), «Слухати звідси» as a plain resume when the book is not
  loaded. Place it after `<BookNotes>` in `frontend/src/routes/book.tsx`; styles beside
  `.book-notes` (in `frontend/src/styles/catalogue.css` or wherever `.book-notes` is styled)
- [X] T070 [US3] Run T062, T052 and T006 together, then the book and library specs
  (`book.spec.ts`, `library.spec.ts`, `home-continue.spec.ts`, `listening-position.spec.ts`,
  `prerender` specs with `pnpm --filter frontend exec playwright test`); fix until green
- [X] T071 [US3] Commit (`feat: share listening history across devices and let it be cleared`)

**Checkpoint**: all three stories complete.

---

## Phase 6: Polish and cross-cutting concerns

- [X] T072 [P] `docs/ARCHITECTURE.md`: add listening history beside notes and the personal library
  (what is stored, the batch endpoint's idempotency, the pruning worker, the device id), in the
  document's existing style
- [X] T073 [P] `CLAUDE.md`: add a Gotcha only for a trap the implementation actually hit (for example
  if `display: contents` on the transport, `page.clock` with the minute counter, or `keepalive`
  batches behaved unexpectedly); then `pnpm exec prettier --write CLAUDE.md`
- [X] T074 Check `git log main --oneline backend/src/VoxLib.Dal/Persistence/Migrations` against
  `git merge-base HEAD main`; if `main` gained a migration, regenerate `ListeningHistory` as CLAUDE.md
  describes (delete it and the snapshot change, rebase, `migrations add` again)
- [X] T075 Walk through `specs/012-listening-history/quickstart.md` §1 to §4 by hand once at 390 and
  1440 px with a screen reader emulation check (names and announcements as contracts/ui.md); list
  any difference in the hand-over report
- [x] T076 Full checks once: `dotnet format backend/VoxLib.slnx --verify-no-changes`, `dotnet test
  backend/VoxLib.slnx`, `pnpm format:check && pnpm lint && pnpm build`, `pnpm --filter frontend
  test:unit`, the whole `pnpm --filter frontend test:a11y` (restart the API first if the account
  rate limiter may be spent: CLAUDE.md); commit any fixes (`fix: …` or `docs: …`) and report test
  counts and anything left
  - Done 2026-12-21 on `chore/open-spec-tasks`: format, lint and `dotnet format` clean; `dotnet test` 618 passed; frontend unit 343 passed; the whole browser suite on the built site (`pnpm test:a11y:built`, which builds) 1536 passed, 11 skipped, and two load flakes (`password-field.spec.ts` "hidden again after a submit", `player-swipe.spec.ts` "a long drag") that pass alone.

## Dependencies

- T001, T002 before everything. T003 to T005 before T009 to T012. T009 before T010 and T011;
  T010 before T012, T014; T013 before T014; T014 before T015; T015 and T017 before T018 and T019.
- Phase 3 (T023 to T028) before T029. T029 to T032 before T033 to T038. T039 before T040. T040
  before T045 (schema types) and T048. T041 to T043 before T044 to T046. T046 to T050 before T051.
  T051 before T052; T052 before T053 and T054.
- US3: T057, T058 before T059, T060; T061 before T062 and T063; T063 before T064; T067 before T068;
  T068 before T069.
- US2 needs US1's causes (`noteJump`, T009); US3 needs US2's provider and list.

## Parallel opportunities

- US1: T003 with T004 and T013; T016 with T013 and T014.
- US2: T041, T042, T043 together; T044 and T045 together; the server tests T030 and T031 are one
  file each and can be written together once T029 exists.
- US3: T065 with T066.
- Polish: T072 with T073.
- Not in parallel: anything touching `PlayerProvider.tsx` (T009 to T011, T051, T064), or
  `VoxLibDbContext.cs`. The two agents never run at the same time (shared dev servers and rate
  limiter).

## Implementation strategy

- **MVP**: Phase 1 and US1. It fixes the defect the owner reported and needs no backend change; it
  can be merged alone if the history is postponed.
- **Increment 2**: Phase 2 and US2, the history on one device, offline-safe.
- **Increment 3**: US3, devices, clearing and the book page.
- Each checkpoint is a commit with green checks; the pull request is one, at the end, unless the
  owner asks to ship US1 first.
