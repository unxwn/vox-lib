---
description: 'Task list for the sleep timer'
---

# Tasks: Sleep Timer

**Input**: Design documents from `specs/009-sleep-timer/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/ui.md](./contracts/ui.md),
[quickstart.md](./quickstart.md)

**Tests**: included. The constitution (VI) requires behaviour changes to ship with tests, and
research R11 names the test that proves each behaviour.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an incomplete task)
- **[Story]**: US1 to US3, the user stories in [spec.md](./spec.md)

## Path Conventions

Repository root is `/workspaces/vox-lib`. Frontend only: everything is under `frontend/`, apart
from documents under `specs/` and `docs/`. Paths below are from the repository root.

## Reading the sequence

- Every name, text, key and measurement is in [contracts/ui.md](./contracts/ui.md) (cited as
  "ui §N"); every state rule in [data-model.md](./data-model.md) (cited as "dm §N"). Do not open
  the canvas to guess.
- No backend file changes in this feature (FR-028). If a task seems to need one, stop: the design
  is wrong, not the API.
- Colours only through tokens; `pnpm lint` rejects a colour literal outside `tokens.css` and any
  `outline: none`.
- After every stylesheet change, confirm the dev server serves it before running Playwright:
  `curl -s "http://localhost:5173/@react-router/critical.css?pathname=/" | grep sleep-timer`;
  restart `pnpm dev` if not (CLAUDE.md). Wait for `curl -s localhost:5080/health` before warming
  the web server.
- Browser specs that move time install `page.clock` before the first navigation and move it in
  steps of at most a minute (research R3): one jump of 15 minutes makes the recording address look
  expired and may start a recovery mid-jump.
- The API rate-limits the browser suite's account requests; restart the API between full
  `test:a11y` runs.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: a known-green starting point and the two icons.

- [X] T001 Start `pnpm dev` per [quickstart.md](./quickstart.md) prerequisites and run `pnpm --filter frontend test:unit` and `pnpm --filter frontend exec playwright test player-controls.spec.ts player-layout.spec.ts player-media-session.spec.ts listening-position.spec.ts` on the untouched branch; all green, so every later failure is this feature's
- [X] T002 [P] Add `MoonIcon` and `CheckIcon` to `frontend/src/components/icons.tsx` with the path data of ui §5 copied verbatim, following the file's existing stroke-icon pattern (`aria-hidden`, `focusable="false"`, `currentColor`, round caps and joins, optional `size` and `className`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the pure rules and the provider plumbing every story uses: the timer exists, counts
only while audio plays, and is visible to components, but nothing stops yet.

**⚠️ CRITICAL**: no user story starts before this phase is done.

- [X] T003 [P] Create `frontend/tests/unit/sleepTimer.test.ts` (node `--test`, same style as `skipIntervals.test.ts` and `timeInWords.test.ts`) covering dm §2 to §4: arming each of the six choices with and without playback; `remaining` falls while running and is unchanged while held; holding then running again continues from the held value; re-arming the same time starts over; `due` true at exactly zero and false at 1 ms; every face and name in the dm §3 table at 30:00, 29:59.4, 1:00.0, 0:59.9, 0:00.2 and 60:00 («Таймер 1:00:00»); the noun forms for 1, 2, 5, 11, 21, 24 and 60; `fadeGain` at 12, 10, 7.5, 5, 2.5, 0 and −1 seconds; `chapterRemainingMs` at rates 1 and 2; the view object is the same reference until a field changes. It fails until T004
- [X] T004 [P] Create `frontend/src/player/sleepTimer.ts` per dm §1 to §5 and research R1, R2, R8: `SLEEP_CHOICES`, `FADE_MS`, `TICK_MS`, the menu labels, the `SleepTimer` union, `arm`, `run`, `hold`, `remaining`, `due`, `fadeGain`, `chapterRemainingMs`, `face`, `accessibleName` (using `formFor` and `clockTime` from `frontend/src/player/timeInWords.ts`) and a `view` builder that returns the previous object when nothing shown has changed. Every function takes `now`; nothing reads a clock. No React. T003 passes
- [X] T005 In `frontend/src/player/PlayerProvider.tsx`, add the timer per research R10 and dm §5: a small store class beside `ProgressStore` holding the `SleepTimer` state and its view (`read`, `subscribe`, notifying only when the view object changes), created once with `useState`; `sleepTimer` and `setSleepTimer(choice)` on `PlayerContextValue` and in the provider's value (`setSleepTimer` arms with `performance.now()` and whether the element is playing); add `useSleepTimer()` to `frontend/src/player/usePlayer.ts` reading it with `useSyncExternalStore`, as `useProgress` does
- [X] T006 In `frontend/src/player/PlayerProvider.tsx`, drive the timer from the element per research R2 and dm §2 transitions: `run` on `playing`; `hold` on `pause`, `waiting`, `ended` and `emptied`, all inside the existing listener effect and ignoring nothing that the existing handlers ignore only for `switching`; a `TICK_MS` interval that exists only while a timer of minutes is running, plus a check on `timeupdate`, both refreshing the store; `clear()` sets the timer off and stops the interval. Add a short doc comment saying the timer counts only while audio plays and why the deadline is on `performance.now()`. `pnpm build` passes and every T001 spec still passes

**Checkpoint**: the timer exists and counts correctly, unseen. Stories can start.

---

## Phase 3: User Story 1 - Stop playing after a chosen time (Priority: P1) 🎯 MVP

**Goal**: the «Таймер» pill and its menu in the expanded player; a timer of minutes that counts
while playing, pauses and saves at zero, and announces the stop once.

**Independent Test**: [quickstart.md](./quickstart.md), Story 1.

### Tests for User Story 1

- [X] T007 [P] [US1] Create `frontend/tests/a11y/player-sleep-timer.spec.ts` (signed in through `signIn` from `session-fixture.ts`, with its own small helpers for the audio element, the live region recorder and expanding the player, modelled on those in `player-controls.spec.ts`, which a spec file cannot import) with the US1 tests: the pill sits after «Налаштування програвача» in the expanded view, shows «Таймер», is named «Таймер сну: вимкнено», has `aria-haspopup="menu"` and `aria-expanded="false"`; no timer element in the compact bar at 1440 or 375 px; every row of ui §4 (Enter, Space, ArrowDown and ArrowUp open with focus on the checked item; arrows wrap; Home and End; Escape closes, refocuses the pill and leaves the view expanded; Tab closes; a pointer press outside closes); six `menuitemradio` items in order with exactly one `aria-checked="true"`; choosing «30 хвилин» by keyboard closes the menu, refocuses the pill, shows «Таймер 30:00», names it «Таймер сну: ще 30 хвилин» and announces nothing; SC-001 keystroke counts for «45 хвилин», «1 година» and «До кінця розділу»; axe with zero serious or critical violations with the menu open and closed
- [X] T008 [US1] Extend `frontend/tests/a11y/player-sleep-timer.spec.ts` with the US1 timing tests under `page.clock` (install before navigation, move in steps of at most a minute): pausing holds the face and the name; playing counts on; a 15-minute timer is still playing at 14:59 of playing and paused by 15:01 (SC-002), with one position PUT whose `offsetSeconds` is the element's `currentTime` at the pause floored, «Таймер сну зупинив відтворення.» said exactly once, focus where it was, and the pill back to «Таймер сну: вимкнено»; re-choosing the same time starts over; «Вимкнено» lets playback run on past the old due time; a chapter change by «Наступний розділ» keeps the remaining time; starting another book keeps it (seed one with `single-chapter-fixture.ts` for this test only and clear it straight after, as its doc comment requires) (FR-011); a grant answering `401` on a chapter change (`page.route`, as `player-recovery.spec.ts` does) stops playback as 005 says and leaves the timer held, its face unchanged after another minute of clock (FR-015); with the menu open when the timer runs out, the menu stays open, «Вимкнено» becomes checked and focus does not move. In real time, without the clock: ten in-site navigations keep the remaining time within 1 second of the time the test measured (SC-007); a timer of minutes set when the last chapter ends finishes the book with only «Книжку завершено.» said and the pill off (FR-012); `pressSignOut` clears it; `page.reload()` starts with it off, and choosing a timer added no key to `localStorage` (FR-014)
- [X] T009 [P] [US1] In `frontend/tests/a11y/player-controls.spec.ts`, remove `/таймер/` and `/сну/` from the "later features" loop (006 FR-032, amended by FR-029) and update its comment to say the sleep timer is 009's; confirm "says nothing while time passes" still passes with a timer set, since the pill carries no `role="timer"` or live attribute
- [X] T010 [P] [US1] In `frontend/tests/a11y/player-layout.spec.ts`, run the existing per-control checks (44 by 44 targets, axe contrast with zero incompletes, forced colours and more contrast keeping icons visible, 320 px without sideways scrolling) a second time with the timer menu open, and once with the pill showing its longest face «Таймер: до кінця розділу» (done: with the menu open, text the menu covers is reported by axe as `bgOverlap` or `shortTextContent` and only those nodes are exempted, by geometry; the menu's own items are still measured)

### Implementation for User Story 1

- [X] T011 [US1] In `frontend/src/player/PlayerProvider.tsx`, stop a timer of minutes per research R4: when a check finds it `due`, call the internal `pause()` (never the context's wrapped action), set the timer off, and `announce(ANNOUNCEMENTS.sleepTimerStopped)`; add `sleepTimerStopped: 'Таймер сну зупинив відтворення.'` to `ANNOUNCEMENTS`; in `onEnded`'s last-chapter branch, set the timer off with no announcement of its own (FR-012). The position save is the existing `pause` event's, unchanged
- [X] T012 [US1] Create `frontend/src/player/SleepTimerControl.tsx` per ui §2 to §4 and research R7, R9: the wrapper, the pill (`MoonIcon`, the face and `aria-label` from `useSleepTimer()`, `aria-haspopup="menu"`, `aria-expanded`, `aria-controls` only while open), and the menu rendered only while open (`role="menu"`, `aria-label="Таймер сну"`, six `<li role="none"><button role="menuitemradio" aria-checked tabIndex={-1}>` with `CheckIcon` on the checked one); the keyboard table of ui §4 with `event.stopPropagation()` on Escape, as `PlayerSettings.tsx` does; close on a `pointerdown` outside; choosing calls `setSleepTimer`, closes and refocuses the pill; on opening, measure and flip downward when the menu does not fit above inside `.player__scroller` (or the viewport in the short-viewport layout). Doc comment in the house style naming the requirements it meets (done with one change: the value after «Таймер» is generated content from `data-value`, because axe's `label-content-name-mismatch` reads every visible text node, `aria-hidden` ones included; see ui §2)
- [X] T013 [US1] In `frontend/src/player/Player.tsx`, render `<SleepTimerControl />` immediately after `<PlayerSettings />` in `.player__actions`, nowhere else; replace the comment above the row ("The sleep timer, saving to a library and «Ще дії» … are not rendered") with one saying saving and «Ще дії» are still later features and the sleep timer is 009's; give the speed select the `player__pill` class (T014)
- [X] T014 [US1] In `frontend/src/styles/player.css`, move the pill look of `.player__speed-select` into a shared `.player__pill` (no visible change to the speed control) and style `.sleep-timer`, its button, face (`tabular-nums`), menu and items per ui §2 and §3: opaque `--surface` menu with `--border-control`, `--radius-lg` and `--shadow-region`; 44 px items; a fixed check slot; `--surface-raised` and the `--focus` ring on the focused item; forced-colours rules keeping the check and the focus ring; no transition or animation. Confirm the dev server serves it (Reading the sequence)
- [X] T015 [US1] Amend the earlier contracts per ui §8, each marked "(amended by 009, 2026-12-06)": `specs/005-audio-playback/contracts/player.md` section 2 item 12 and section 3 (the «Таймер сну зупинив відтворення.» row), `specs/006-site-redesign/contracts/ui.md` section 8, and the "Not drawn in this feature" paragraph of `specs/006-site-redesign/contracts/icons.md`
- [X] T016 [US1] Run `pnpm --filter frontend test:unit`, `pnpm lint`, `pnpm build`, and `pnpm --filter frontend exec playwright test player-sleep-timer.spec.ts player-controls.spec.ts player-layout.spec.ts player-media-session.spec.ts listening-position.spec.ts player.spec.ts`; fix what breaks. Save `specs/009-sleep-timer/screenshots/us1-timer-menu-1440.png` and `us1-timer-counting-390.png` of the expanded player

**Checkpoint**: US1 is shippable alone: a working sleep timer of minutes.

---

## Phase 4: User Story 2 - Stop at the end of the chapter (Priority: P2)

**Goal**: «До кінця розділу» holds the next chapter at its beginning, paused and saved, instead of
playing it.

**Independent Test**: [quickstart.md](./quickstart.md), Story 2.

### Tests for User Story 2

- [X] T017 [P] [US2] Extend `frontend/tests/a11y/player-sleep-timer.spec.ts` with the US2 tests, in real time near a chapter's end (a `playNearTheEnd` helper as in `player-controls.spec.ts`): choosing «До кінця розділу» shows «Таймер: до кінця розділу» and names it «Таймер сну: до кінця розділу»; when «Вступ» ends, the element is paused at 0 on chapter 2 and stays paused for three seconds (no audio of it is heard, SC-004), the bar shows «Частина 1, розділ 1», play/pause reads «Відтворити», one PUT reports `chapterPosition` 2, `offsetSeconds` 0, `finished` false, the live region said «Таймер сну зупинив відтворення.» once and no «Розділ:», and the pill is off; pressing play then plays chapter 2 from 0; in a second signed-in context (as `listening-position.spec.ts` does) the book page offers to continue at chapter 2; moving to another chapter before the end makes the stop happen at that chapter's end (FR-017); on the last chapter the choice ends with only «Книжку завершено.» (FR-018)

### Implementation for User Story 2

- [X] T018 [US2] In `frontend/src/player/PlayerProvider.tsx`, give `switchTo` an options argument `{ play?: boolean; announce?: boolean }`, both defaulting to true, per research R4: with `play: false` the intent stays paused (`wantsToPlay` false, `state.playing` false) so `load()` ends in `paused` without `play()`; with `announce: false` it skips «Розділ: …». The detach, the Media Session description, the prefetched address and the immediate chapter-start save are unchanged. Every existing caller keeps today's behaviour
- [X] T019 [US2] In `onEnded` in `frontend/src/player/PlayerProvider.tsx`, when the timer is the chapter choice and a further chapter exists, call `switchTo(next, true, { play: false, announce: false })` instead of auto-advancing, set the timer off and `announce(ANNOUNCEMENTS.sleepTimerStopped)`; the last-chapter branch is T011's. Update the handler's comment to name FR-016
- [X] T020 [US2] Run `pnpm --filter frontend test:unit`, `pnpm lint`, `pnpm build`, and `pnpm --filter frontend exec playwright test player-sleep-timer.spec.ts player-controls.spec.ts listening-position.spec.ts player-recovery.spec.ts`; fix what breaks

**Checkpoint**: US1 and US2 both work; the chapter choice reuses US1's control and announcement.

---

## Phase 5: User Story 3 - A gentle stop (Priority: P3)

**Goal**: the last 10 seconds before any stop fade the volume out and restore it afterwards; any
action during the fade cancels the timer.

**Independent Test**: [quickstart.md](./quickstart.md), Story 3.

### Tests for User Story 3

- [X] T021 [P] [US3] Extend `frontend/tests/a11y/player-sleep-timer.spec.ts` with the US3 tests: under the clock, `audio.volume` is 1 at 11 s before a minutes stop and falls through 10, 7.5, 5 and 2.5 s before it, and is 1 again after the pause, and the next play is at 1 (SC-005); in real time, the volume is below 1 in the last seconds of a chapter under «До кінця розділу» and 1 after the stop; during a fade, «Назад на 10 секунд» on the page restores 1 at once, moves playback back, switches the pill off and says «Таймер сну вимкнено.» once; the same through the registered `seekforward` Media Session handler (record handlers with an init script as `player-media-session.spec.ts` does), while the same handler, and `pause` then `play`, used outside the fade leave the timer set with the volume untouched (FR-013); choosing «30 хвилин» during a fade restores 1 and announces nothing; a pause the page did not ask for during a fade (`audio.pause()` from `page.evaluate`) restores 1 without an announcement and leaves the timer set, under a timer of minutes and under «До кінця розділу» alike; with `reducedMotion: 'reduce'` the fade is the same (FR-020); with an init script making `HTMLMediaElement.prototype.volume` read 1 and ignore writes, the stop comes at the same moment and nothing throws (FR-023)

### Implementation for User Story 3

- [X] T022 [US3] In `frontend/src/player/PlayerProvider.tsx`, fade per research R5 and dm §4: on each check while `fading` (minutes: `remaining < FADE_MS`; chapter: `chapterRemainingMs(audio) < FADE_MS` while playing), on the first step remember the element's volume and set `volume = before × fadeGain(...)`, and if the value read back did not take, skip the fade for this stop; restore `before` after the stop's pause (T011, T019), on every hold event for either kind (`pause`, `waiting`, `emptied`, and `ended` for minutes; dm §2), on `clear()` and whenever the timer is set by `setSleepTimer`. Never touch volume outside a fade
- [X] T023 [US3] In `frontend/src/player/PlayerProvider.tsx`, wrap the person-facing actions per research R6: `toggle`, `skipBack`, `skipForward`, `previous`, `next`, `seek`, `setRate`, `start` and `resume`, each first interrupting a fade (restore the volume, timer off, `announce(ANNOUNCEMENTS.sleepTimerOff)`) and then acting; the context and the Media Session handlers use the wrapped ones; the timer's own stop, `onEnded`, recovery and `pauseAndSave` keep calling the internal ones. Add `sleepTimerOff: 'Таймер сну вимкнено.'` to `ANNOUNCEMENTS`
- [X] T024 [US3] Add the «Таймер сну вимкнено.» row to section 3 of `specs/005-audio-playback/contracts/player.md`, marked "(amended by 009, 2026-12-06)"
- [X] T025 [US3] Run `pnpm --filter frontend test:unit`, `pnpm lint`, `pnpm build`, and `pnpm --filter frontend exec playwright test player-sleep-timer.spec.ts player-controls.spec.ts player-media-session.spec.ts player-settings.spec.ts`; fix what breaks

**Checkpoint**: all three stories done.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T026 [P] Create `specs/009-sleep-timer/manual-verification.md` in the shape of `specs/005-audio-playback/manual-verification.md`: setup (phones reaching development storage), pass 1 locked screen on iOS Safari and Android Chrome (SC-003: stop within a minute of due; note whether a fade was heard), pass 2 VoiceOver and TalkBack over User Stories 1 and 2 (SC-006), each with empty Result cells
- [X] T027 [P] In `docs/BACKLOG.md`, strike the "Sleep timer" line under "Product: next features" and add a `009 sleep timer` row to the manual screen reader passes table pointing at `specs/009-sleep-timer/manual-verification.md`; then `pnpm exec prettier --write docs/BACKLOG.md`
- [X] T028 [P] Record in `CLAUDE.md` (then `pnpm exec prettier --write CLAUDE.md`) only the gotchas implementation confirmed and that are not already there, at minimum: iOS Safari ignores `HTMLMediaElement.volume`, so the fade cannot be seen on iOS and is proved only in Chromium; moving `page.clock` past 15 minutes makes recording addresses look expired
- [X] T029 Run the full CI parity set from [quickstart.md](./quickstart.md) ("Whole suite and CI parity"), restarting the API before the full `test:a11y` run, and fix anything red
- [ ] T030 Walk [quickstart.md](./quickstart.md) Stories 1 to 3 by hand at 1440 and 390 px with the keyboard only, and once with a desktop screen reader (NVDA or macOS VoiceOver); note any deviation in the pull request
- [x] T031 If `feature/personal-library` (008) has merged into `main` by now, rebase onto `main` and resolve the conflicts as the plan's "Merging beside feature 008" table says, then rerun T029's `player-controls.spec.ts` and `player-layout.spec.ts` and take a 390 px screenshot of the expanded player with all four controls in the row
  - Obsolete, closed 2026-12-21: 008 merged into `main` before 009 did (#80, then #81) and the conflicts were resolved at that merge, so there is nothing left to rebase.

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: T001 first (baseline). T002 any time.
- **Foundational (Phase 2)**: T003 ∥ T004 (test first, then the module), then T005 → T006 (both in
  `PlayerProvider.tsx`). Blocks every story.
- **US1 (Phase 3)**: needs Phase 2 and T002. Tests T007, T009, T010 in parallel, then T008 (same
  file as T007); implementation T011, then T012 ∥ T014, then T013; T015 any time in the story;
  T016 last.
- **US2 (Phase 4)**: needs US1 (the control and the stop announcement). T017, then T018 → T019 →
  T020.
- **US3 (Phase 5)**: needs US1; independent of US2 apart from T022 restoring the volume after
  T019's stop, which it does whether or not US2 is in. T021, then T022 → T023, T024 any time, T025
  last.
- **Polish (Phase 6)**: after the stories. T031 only if 008 is already on `main`.

### Within each story

Tests first and failing, then the provider, then the component, then CSS, then contract
amendments, then the story's check task.

### Parallel opportunities

- Phase 1: T002 alongside T001.
- Phase 2: T003 ∥ T004.
- US1: T007 ∥ T009 ∥ T010 (three different spec files); T012 (component) ∥ T014 (CSS) once T011 is
  in; T015 (documents) any time.
- US2 and US3 touch the same two files (`PlayerProvider.tsx` and `player-sleep-timer.spec.ts`), so
  run them one after the other even if staffed.
- Polish: T026 ∥ T027 ∥ T028.

## Parallel Example: User Story 1

```text
T007 player-sleep-timer.spec.ts (US1 control)   ∥   T009 player-controls.spec.ts   ∥   T010 player-layout.spec.ts
then T008 (timing tests, same file as T007)
T011 PlayerProvider stop → T012 SleepTimerControl.tsx ∥ T014 player.css → T013 Player.tsx → T015 contracts → T016 checks
```

## Implementation Strategy

### MVP first

Phases 1 and 2, then US1. Stop and validate: a sleep timer of minutes with a fully accessible
control is the feature most listeners need and can ship alone.

### Incremental delivery

US1 → US2 → US3, each checked and committed on its own, then Polish. One pull request for the
feature, squash merged, titled `feat(web): add a sleep timer to the player`.

### Notes

- Commit after each story's check task, Conventional Commits with scope `web` (`docs` for T015,
  T024, T026 to T028 when committed on their own).
- No change under `backend/`, and no new dependency.
- New UI copy is Ukrainian and has no em dashes.
