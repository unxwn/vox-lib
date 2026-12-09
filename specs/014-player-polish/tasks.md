# Tasks: A Quicker Sleep Timer, the Full Player on «Слухати», and a Worn Ground

**Input**: spec.md (with the clarifications of 2026-12-08), plan.md, research.md (R1 to R11),
data-model.md, contracts/ui.md, quickstart.md.

**Format**: `- [ ] T### [P?] [Story] Description with file path`. [P] means it can run in parallel
with the other [P] tasks of its phase (different files, no unfinished dependency). Tests are written
before the code they test and must be seen to fail first.

**Order**: Phase 1, then US1 and US2 in either order (independent), then US3, whose first task is a
gate on the owner, then US4, then Polish. One implementation agent can take US1 and US2; US3 and US4
wait for the gate and can go to the same agent or a second one.

**Rules for every task**: read CLAUDE.md's Gotchas before touching the ground, a sheet or a
Playwright spec. Ukrainian UI strings exactly as contracts/ui.md writes them. No colour literal
outside `frontend/src/styles/tokens.css`. No em dashes or double hyphens in prose or comments. Match
the existing comment style (why, not what). Run a subset of specs with
`pnpm --filter frontend exec playwright test <files>`, never `test:a11y -- <files>`.

## Phase 1: Setup

- [x] T001 Read `CLAUDE.md` (Gotchas in full), `.specify/memory/constitution.md`, and in
  `specs/014-player-polish/`: spec.md, research.md, data-model.md, contracts/ui.md. Confirm
  `curl -s localhost:5080/health` answers and `http://localhost:5173/` serves; if not, start
  `pnpm dev` detached as CLAUDE.md describes, wait for the API, then warm the web server with one
  visit
- [ ] T002 [P] Add `frontend/scripts/out/` to the root `.gitignore`, under a comment «Ground texture
  previews (014 research R8)»

## Phase 2: Foundational

None: the stories share no new code. US1 and US2 both edit
`frontend/src/player/PlayerProvider.tsx`, in different functions; if two agents run them at once,
merge that file by hand.

---

## Phase 3: User Story 1, set the timer in one press or to any time in a few (Priority: P1)

**Goal**: seven presets plus the remembered custom time, a «Свій час» row, and extensions on a
running timer (FR-001 to FR-005).

**Independent test**: each preset in one press; 25 and 120 minutes through the custom row;
«+15 хв» on a running timer; the remembered time offered next time (spec US1).

### Tests first

- [x] T003 [P] [US1] Extend `frontend/tests/unit/sleepTimer.test.ts` (data-model.md section 1):
  replace the `SLEEP_CHOICES` assertion with `SLEEP_PRESETS` equal to
  `[10, 15, 20, 30, 45, 60, 'chapter']`; widen the `held()` helper to `minutes: number`; add cases
  for `durationLabel` (10 → «10 хв», 60 → «1 год», 95 → «1 год 35 хв», 480 → «8 год», 125 →
  «2 год 5 хв»); `presetsWith` (null → the six durations; 25 → inserted between 20 and 30; 30 →
  unchanged, no duplicate; 95 → after 60); `nextStep` (23 +1 → 25, 23 -1 → 20, 25 +1 → 30, 25 -1 →
  20, 1 -1 → 1, 3 -1 → 1, 478 +1 → 480, 480 +1 → 480); `parseMinutes` («95» ok 95, «» not ok,
  «0» not ok, «481» not ok, «007» ok 7); `arm(95, true, 0)` is minutes 95 with 5 700 000 ms;
  `extend` (held 7 min + 15 → 22 min, `since` still null; running keeps its `since` and adds;
  remaining 470 min + 15 → 480; not a minutes timer → the same object); `canExtend` (470 min left:
  true for 5, false for 15; 465 min left: true for 15); `extendToNextChapter` (`ends: 1` → `ends: 2`; `ends: 2` →
  same object; off → same object); `fading` is false for `{ kind: 'chapter', ends: 2 }` even with
  `chapterMs` 5000 and true for `ends: 1`; `accessibleName` for `ends: 2` is «Таймер сну: до кінця
  наступного розділу»; `view` exposes `ends` (0 for off and minutes) and `canAdd5`, `canAdd15`.
  Run `pnpm --filter frontend test:unit`: it fails
- [x] T004 [P] [US1] Create `frontend/tests/unit/customSleepMinutes.test.ts` modelled on
  `frontend/tests/unit/playbackRate.test.ts` (same `localStorage` stand-in): nothing stored →
  null; «25» → 25; «0», «481», «2.5», «abc» → null; a throwing `getItem` → null; `write(95)` stores
  «95»; a throwing `setItem` does not throw. Run it: it fails (no module)
- [x] T005 [P] [US1] Rewrite the timer sheet test in `frontend/tests/a11y/player-sheets.spec.ts`
  («timer: opens on the first chip…»): the chip faces are `['10 хв', '15 хв', '20 хв', '30 хв',
  '45 хв', '1 год', 'До кінця розділу']` with nothing stored; focus on «10 хв»; ArrowDown checks
  «15 хв». Add to the same `describe`, each test clearing `voxlib.sleepTimerCustomMinutes` in an
  init script first:
  (a) «+» three times from the default 25 then «Запустити» runs 40 minutes (dock name
  `/^Таймер сну: ще (39|40) хвилин/`), the sheet closes and focus is on the dock item;
  (b) typing «95» in the spinbutton named «Свій час» shows «1 год 35 хв» in its description and
  `aria-valuetext` «1 година 35 хвилин»; Enter in the field starts it;
  (c) «0» and «481» show «Від 1 хвилини до 8 годин.», set `aria-invalid="true"`, and «Запустити»
  starts nothing and moves focus to the field;
  (d) after (b), reopening offers a chip named «1 год 35 хв свій» between «1 год» and «До кінця
  розділу», and the field's default is 95; a remembered 30 adds no chip;
  (e) with a 20 minute timer running, «+15 хв» keeps the sheet open, keeps focus on the button, and
  the status region (`[role="status"]` outside the player) reads `/^Таймер сну: ще (34|35)
  хвилин/` (select the provider's region, the `.visually-hidden[role="status"]` that is a sibling
  of `.player`, not any `[role="status"]`); «20 хв» stays the checked chip; with 470 minutes left
  (a 480 minute custom timer moved 10 minutes on `page.clock`), «+15 хв» has
  `aria-disabled="true"` and the status shows «Не більше 8 годин.»;
  (f) spinbutton keys: from 23, ArrowUp → 25, ArrowDown → 20, PageUp → 80, Home → 1, End → 480;
  «−» at 1 and «+» at 480 have `aria-disabled="true"` and stay focusable;
  (g) layout: at 390 × 640 with a timer running and a remembered 95, the dialog's
  `scrollHeight <= clientHeight` and the custom row's four controls share one `top` within 2 px;
  at 1440 × 900 the dialog does not scroll either; at 320 nothing scrolls sideways (extend the
  existing 320 test to the timer sheet with the custom row);
  (h) axe (`wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa`, the file's existing helper) has no violations
  and no `color-contrast` incompletes with the sheet open: idle, running with extensions, and with
  an invalid value.
  Run it: it fails
- [x] T006 [P] [US1] Update `frontend/tests/a11y/player-sleep-timer.spec.ts`: `CHIPS` becomes the
  seven faces; the SC-001 keystroke test asserts every preset is reached from the dock item in at
  most 8 keystrokes (Enter to open, up to 6 arrows, Enter) and the custom row is reached by Tab
  after the presets. Add, using the file's `page.clock` rules (installed before navigation, moved
  at most a minute at a time):
  (a) a custom 25 minute timer stops playback on time and says «Таймер сну зупинив відтворення.»;
  (b) «+5 хв» during the fade restores the volume and keeps playing (fade read as the file's
  existing fade tests read it);
  (c) «До кінця наступного розділу» near a chapter's end in real time (as the existing «До кінця
  розділу» test does): the next chapter plays, then the one after is held at its start, paused, and
  only «Таймер сну зупинив відтворення.» is said for the stop;
  (d) on the book's last chapter (`LAST_CHAPTER`) «До кінця наступного розділу» is not offered.
  Run it: it fails

### Implementation

- [x] T007 [US1] Implement R1 and R4's pure parts in `frontend/src/player/sleepTimer.ts`: the types
  and constants of data-model.md section 1; `durationLabel`, `presetsWith`, `nextStep`,
  `parseMinutes`, `extend`, `extendToNextChapter`, `canExtend`; `arm` takes any minutes and
  `{ kind: 'chapter', ends: 1 }` for 'chapter'; `fading` is true for the chapter kind only when
  `ends === 1`; `accessibleName` adds the `ends: 2` wording; `SleepTimerView` gains `ends: 0 | 1 |
  2`, `canAdd5`, `canAdd15` and `view` compares them too. Remove `SLEEP_CHOICES` and `SLEEP_LABELS`.
  Update the module's doc comments to say 014 widened the lengths. T003 passes
- [x] T008 [P] [US1] Create `frontend/src/player/customSleepMinutes.ts` (R3), shaped like
  `frontend/src/player/playbackRate.ts`: key `voxlib.sleepTimerCustomMinutes`,
  `readCustomMinutes(): number | null`, `writeCustomMinutes(minutes: number): void`, every access in
  `try`/`catch`. T004 passes
- [x] T009 [P] [US1] Add `MinusIcon` and `PlusIcon` to `frontend/src/components/icons.tsx` as
  `StrokeIconProps` icons in the style of `CloseIcon` (a 24 unit viewBox, one horizontal stroke; one
  horizontal and one vertical), `aria-hidden` like the others
- [x] T010 [US1] In `frontend/src/player/PlayerProvider.tsx`: `setSleepTimer` accepts the widened
  `SleepChoice`; add `extendSleepTimer: (by: 5 | 15 | 'chapter') => void` to
  `PlayerContextValue` and the context value (R4): `restoreVolume()`, then `applySleep(extend(...))`
  or `applySleep(extendToNextChapter(...))`, then `announce(`${accessibleName(next, now)}.`)`; in
  the `ended` handler, when `sleep.timer.kind === 'chapter'` and `ends === 2`, apply `{ kind:
  'chapter', ends: 1 }` and fall through to the normal `switchTo` that plays the next chapter;
  `ends === 1` keeps today's hold. Update `SleepTimerStore` for the new view fields. Nothing else in
  the timer's 009 behaviour changes (FR-005)
- [x] T011 [US1] In `frontend/src/player/PlayerSheet.tsx` replace the fixed `SHEET_ROOM` test in
  `place()` with the dialog's own height: centred when `box.top < element.scrollHeight +
  margin`, where margin is the `--space-4` value read once from computed style (R5); keep the doc
  comment's placement paragraph true
- [x] T012 [US1] Rebuild `TimerSheet` in `frontend/src/player/SleepTimerControl.tsx` to
  contracts/ui.md section 1: the status block with «Вимкнути» and the extension buttons (from
  `ends`, `canAdd5`, `canAdd15`, and the last-chapter check from `usePlayer().state`; a button
  that would pass 8 hours gets `aria-disabled="true"` and the status adds «Не більше 8 годин.»); the
  presets
  from `presetsWith(readCustomMinutes())` as `ChoiceChip`s, the remembered one with `note="свій"` and
  `className="chip--own"`; a second `<fieldset>` with a visible `<legend className="sheet__legend">`
  «Свій час» holding the row: «−» button (`MinusIcon`, `aria-label` «Менше на 5 хвилин»), the field
  (`type="text"`, `inputMode="numeric"`, `role="spinbutton"`, `aria-labelledby` the legend,
  `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext` from `elapsedInWords`,
  `aria-describedby` the readout, `aria-invalid` when invalid; non-digits dropped on input; keys of
  R2), a decorative «хв» suffix (`aria-hidden`), «+» button (`PlusIcon`, «Більше на 5 хвилин»), and
  «Запустити»; the readout `<p>`. «Запустити» or Enter: if valid, `setSleepTimer(minutes)`,
  `writeCustomMinutes(minutes)`, `onClose()`; if not, focus the field. Pressing «До кінця
  наступного розділу» moves focus to «Вимкнути» since the button goes. Update the component's doc
  comment (presets, custom row, extensions, what is announced)
- [x] T013 [US1] Styles in `frontend/src/styles/player.css`: `.chips--timer` three columns below
  40em and four from 40em with the chapter chip spanning the row (replace the `:last-child` rule so
  it targets the chapter chip by a class `chip--chapter` set in T012); `.chip--own .chip__face`
  stacked like `.chip--default .chip__face` at the normal size; `.sheet__extend` row; the custom
  row (`.timer-custom`, one flex row, 44 px buttons, field `flex: 1; min-width: 4.5rem`, the suffix
  inside the field's box); the field reusing `.note-field`'s colours and focus ring and its
  `aria-invalid` border; the readout `--text-muted`, `--danger` when invalid. Tokens only
- [x] T014 [US1] Run `pnpm --filter frontend test:unit`, then
  `pnpm --filter frontend exec playwright test tests/a11y/player-sheets.spec.ts
  tests/a11y/player-sleep-timer.spec.ts tests/a11y/player-layout.spec.ts
  tests/a11y/target-size.spec.ts`; fix until green; then `pnpm format:check && pnpm lint && pnpm
  build`. Commit `feat(web): set the sleep timer in one press or to any time`

**Checkpoint**: US1 complete and shippable alone.

---

## Phase 4: User Story 2, «Слухати» opens the full player (Priority: P1)

**Goal**: the book page's start controls open the full player with focus inside, and closing
returns focus to the control (FR-006 to FR-008).

**Independent test**: each start control at 390 and 1440 opens the view with focus on its heading;
closing returns focus; other starts leave the view as it was (spec US2).

### Tests first

- [x] T015 [US2] Create `frontend/tests/a11y/player-full-open.spec.ts` (serial, one signed-in
  session for the file, as `player-sleep-timer.spec.ts` does with `signIn` and `STATE`), run at
  1440 × 900 and again at 390 × 844 for (a) to (c):
  (a) «Слухати» on `/books/${BOOK}` with nothing playing: audio plays, the toggle «Розгорнути
  програвач» has `aria-expanded="true"`, the view's heading (`.player__heading`) is focused, and
  `#main` is `inert`;
  (b) Escape: `aria-expanded="false"`, audio still playing, focus on the first listening button
  (now «Пауза …»); then the toggle by keyboard opens and closes the view and focus stays on the
  toggle (005 unchanged when opened by the toggle);
  (c) pause, then press the first button («Відтворити …»): no new recording grant request, playback
  resumes from the same `currentTime` within 1 s, and the view opens; «Пауза» while playing opens
  nothing;
  (d) a chapter's «Слухати розділ …» in the chapter list opens the view; closing returns focus to
  that button;
  (e) with a saved position, «Слухати з початку» opens the view and closing returns focus to the
  first button;
  (f) another book playing, «Слухати» on this book starts this book and opens the view for it;
  (g) FR-008: the bar's play, «Продовжити слухати» on the front page (`ContinueCard`), a note's play
  on the book page, and the media session's `play` action each leave `aria-expanded` as it was;
  (h) AS6: with the recording grant route answering 503 (`page.route`), «Слухати» opens the view and
  the view shows «Аудіо зараз недоступне. Спробуйте пізніше.» under its heading;
  (i) signed out (a fresh context), «Слухати» is the disclosure and no view opens;
  (j) axe with the view opened this way: no violations, no `color-contrast` incompletes beyond the
  existing player allowances.
  Run it: it fails
- [x] T016 [US2] Add helpers to `frontend/tests/a11y/support.ts`: `expandPlayer(page)` (expands only
  if `aria-expanded` is false, then waits for the view) and `collapsePlayer(page)` (presses Escape
  inside the player when expanded, waits for `aria-expanded="false"`). Then update every spec that
  starts playback from the book page and then expects the view closed or toggles it open:
  `player.spec.ts`, `player-sheets.spec.ts` (`startAndExpand`), `player-sleep-timer.spec.ts`,
  `player-controls.spec.ts`, `player-recovery.spec.ts`, `player-media-session.spec.ts`,
  `player-settings.spec.ts`, `player-layout.spec.ts`, `listening-position.spec.ts`,
  `notes.spec.ts`, `save-toggle.spec.ts`, `book.spec.ts`, `book-progress.spec.ts` (find each with
  `grep -n "Слухати\|toggle" frontend/tests/a11y/<file>`). Replace a toggle click meant to expand
  with `expandPlayer`, and add `collapsePlayer` where the test goes on to use the page. An assertion
  that focus stays on the book page's listening button after a press that starts playback (005
  FR-031 and the `ListenControl` doc comment) is superseded by 014 FR-006 for those controls only:
  change it to focus on `.player__heading`, then on the button after `collapsePlayer`, and say so
  in a comment naming 014 FR-006. Do not change what a test asserts otherwise

### Implementation

- [x] T017 [US2] In `frontend/src/player/PlayerProvider.tsx` (R6, data-model.md section 4): a
  `FullPlayerRequests` class beside `SleepTimerStore` with `subscribe(listener: (opener: HTMLElement
  | null) => void): () => void` and `emit(opener)`; one instance in the provider; add
  `openFullPlayer: (opener: HTMLElement | null) => void` to `PlayerContextValue` (doc comment: only
  the book page's start controls call it, FR-008) and to the context value, and a
  `fullPlayerRequests` source for `Player` to subscribe to
- [x] T018 [US2] In `frontend/src/player/Player.tsx`: subscribe to the requests in an effect; a
  request sets `expanded` true, stores the opener in a ref `returnFocus` and sets a ref
  `focusHeading`; give `.player__heading` `tabIndex={-1}` and a ref, and focus it in an effect after
  an expanded render when `focusHeading` is set (then clear it); add an effect, declared after
  `useInertPage`, that on `expanded` turning false focuses `returnFocus.current` if `isConnected`,
  then clears it (comment why the order is safe: React runs a commit's passive cleanups before its
  setups, so `inert` is already lifted); in `onKeyDown`, skip focusing the toggle when
  `returnFocus.current` is set; clear `returnFocus` when the view is opened by the toggle. Show
  `problemText(state.problem, chapterTitle)` in the view's `.player__panel` under the heading when
  `state.problem` is set, not live (AS6). Update the component's doc comment, which says the region
  never moves focus: it now does so on a request from the book page, and only then
- [x] T019 [P] [US2] In `frontend/src/components/ListenControl.tsx`: after `act(...)` in both
  awaited paths, `player.openFullPlayer(firstButton.current)`; in the `loadedHere` path, call it
  only when the press plays (the text was «Відтворити» or «Слухати знову з початку», not
  «Пауза»); in `startAgain`, pass `firstButton.current`. Never in the signed-out disclosure path.
  Add a line to the doc comment naming 014 FR-006
- [x] T020 [P] [US2] In `frontend/src/components/ChapterList.tsx`: the chapter play button's
  `onClick` passes `event.currentTarget` to `player.openFullPlayer` after `player.start`
- [x] T021 [US2] Style the view's problem line in `frontend/src/styles/player.css` if
  `.player__status` does not already read correctly inside `.player__panel` (opaque panel,
  `--text-muted` or the bar's colour); tokens only
- [x] T022 [US2] Run `pnpm --filter frontend exec playwright test tests/a11y/player-full-open.spec.ts`
  and every spec T016 touched; fix until green; `pnpm format:check && pnpm lint && pnpm build`.
  Commit `feat(web): open the full player from the book page's listen controls`

**Checkpoint**: US1 and US2 complete; together they are the MVP.

---

## Phase 5: User Story 3, a worn ground (Priority: P2)

On hold by the owner's decision (2026-12-08), see docs/BACKLOG.md

**Goal**: the gutters read as a worn surface, inside the band, above the visibility floor
(FR-009, FR-010, SC-004, SC-006).

**Independent test**: compare the gutters with the owner's approved stills at 1440 and 390; the
contrast specs pass unchanged (spec US3).

- [ ] T023 [US3] **GATE, blocks T024 to T035.** Get the owner's approval of the texture on the
  design canvas (SC-004, research R8). Steps: (1) add a `--preview` flag to
  `frontend/scripts/generate-ground-texture.mjs` that writes only to `frontend/scripts/out/` and
  never to `src/assets`: the R7 wear fields (seeded periodic value noise, 4 octave fBm, one domain
  warp; grime in `--ground-cut`, rubbed patches in `--ground-grain-hi`), a PNG encoder on
  `node:zlib` (`deflateSync`, `crc32`; colour type 6, filter 1 on every row, no colour chunks,
  alpha quantised to 64 levels), and the thinned, broken scratches; three variants (light, medium,
  heavy wear) from one parameter block each; for each variant a `preview-<variant>.html` that lays
  the files over `--ground` with the stamped name, using the real `ground.css` rules; then
  `pnpm --filter frontend exec playwright screenshot --viewport-size=1440,900 file://…` and
  `--viewport-size=390,844` into the same folder; (2) the orchestrating session (not an
  implementation agent) puts the stills, beside today's plate, on a new page «Потерте тло (014)» of
  the canvas «vox-lib redesign», with one still of the light at a pointer position; (3) the owner
  picks a variant or asks for changes, and the loop repeats; (4) paste the approved parameter block
  and the approval date into `specs/014-player-polish/research.md` under a new heading «R8
  approved». Commit the preview code as `build(web): preview worn ground textures`; nothing under
  `src/` changes in this task

### Tests first (after the gate)

- [ ] T024 [US3] Add «no stroke stands out» to the «the decorated ground at desktop width» describe
  in `frontend/tests/a11y/contrast.spec.ts` (R9): sample the catalogue's gutters as the existing
  test does; count the share of pixels whose luminance is at or above
  `L(--ground) + 0.9 × (L(--ground-grain-hi) − L(--ground))`; assert it is below the ceiling
  recorded in «R8 approved» (measure it on the approved preview at 1440 and set the ceiling 25%
  above it), with a message that names the owner's complaint and says to thin the lips in the
  generator, not raise the ceiling. Run it against today's plate: it fails

### Implementation

- [ ] T025 [US3] In `frontend/scripts/generate-ground-texture.mjs`: make the approved parameter
  block the script's constants; without `--preview` write `src/assets/ground-plate.svg`,
  `src/assets/ground-wear.png` and `src/assets/ground-light.png` (data-model.md section 6); the
  budget check covers the sum of the three, still 120 KB, with the same refusal message; extend the
  header comment with the wear layer, the light map and the per-channel band argument of R7
- [ ] T026 [US3] Run `node frontend/scripts/generate-ground-texture.mjs`; check the printed sizes;
  run it a second time and confirm `git status` shows no further change (deterministic)
- [ ] T027 [US3] In `frontend/src/styles/ground.css`, `.ground__plate`: `background-image:
  url('../assets/ground-plate.svg'), url('../assets/ground-wear.png')` with `background-size:
  768px 768px, 768px 768px` and `background-repeat: repeat`; rewrite the rule's comment for the two
  layers and the band argument. `.ground` stays `display: none` under more contrast and forced
  colours
- [ ] T028 [US3] Restart `pnpm dev` (CLAUDE.md: `critical.css` is cached), then run
  `pnpm --filter frontend exec playwright test tests/a11y/contrast.spec.ts
  tests/a11y/high-contrast.spec.ts tests/a11y/hero-contrast.spec.ts tests/a11y/page-column.spec.ts`.
  The band test and both 1.09 floors must pass unchanged; update only the measurement numbers in
  their comments (the floor itself is never lowered). If the floor fails, strengthen the wear in the
  generator within the approved look and tell the owner; if «no stroke stands out» fails, thin the
  lips. Re-measure the bright-pixel share on the real page here: if it differs from the preview's,
  set T024's ceiling 25% above the real page's figure, provided that stays below what today's plate
  measured when T024 first failed, and record both numbers in the test's comment
- [ ] T029 [US3] Create `specs/014-player-polish/manual-verification.md` with a «Worn ground»
  section: screenshots of the catalogue at 1440 × 900 and 390 × 844 compared with the approved
  stills, by eye, with the date and the result. Commit `feat(web): wear the ground`

**Checkpoint**: US3 complete; US4 may start.

---

## Phase 6: User Story 4, a light under the coating (Priority: P3)

On hold by the owner's decision (2026-12-08), see docs/BACKLOG.md

**Goal**: a soft light under a hovering mouse, over the gutters only, inside the band, absent for
anyone who should not have it, and costing nothing at rest (FR-011 to FR-013, SC-005).

**Independent test**: move a mouse over the gutters; confirm absence under touch, reduced motion,
more contrast, forced colours and over content (spec US4).

### Tests first

- [ ] T030 [P] [US4] Create `frontend/tests/a11y/ground-light.spec.ts` at 1440 × 900 on `/books`:
  (a) `page.mouse.move` to a gutter point: within one animation frame (`page.evaluate` awaiting a
  `requestAnimationFrame`), `.ground__lamp` has `data-lit` and a `transform` whose translation is
  the point minus 240 px, and `.ground__lamp-glow` the opposite; (b) moving over `.page-column`,
  `.site-header`, `.site-footer` and, with playback started, the player bar removes `data-lit`;
  (c) 600 ms after the last move `data-lit` goes; one second later an init-script counter of
  `requestAnimationFrame` calls has not grown and `document.getAnimations().length` is 0;
  (d) for each of `reducedMotion: 'reduce'`, `contrast: 'more'`, `forcedColors: 'active'` and
  `media: 'print'` (`page.emulateMedia`), and for a context with `hasTouch: true, isMobile: true`,
  the lamp is not displayed and moving the mouse sets nothing; (e) an init script that busy-waits
  80 ms in every animation frame: after 30 moves over a gutter the lamp is gone and
  `sessionStorage['voxlib.groundLight']` is «off», and a reload keeps it off; (f) the lamp has no
  node in the accessibility tree and takes no pointer events. Run it: it fails
- [ ] T031 [P] [US4] In `frontend/tests/a11y/contrast.spec.ts` add «stays inside the band with the
  light lit»: at 1440 on `/books`, move the mouse to a gutter point, wait until `data-lit` and the
  opacity transition ends, hide everything but `.ground` as the band test does, screenshot, and
  apply the same min and max assertions within 300 px of the point. Also run the zero-incomplete
  contrast check on `/books` with the light lit. Run it: it fails (no lamp yet)

### Implementation

- [ ] T032 [US4] Create `frontend/src/components/GroundLight.tsx` (R10, contracts/ui.md section 4):
  export `LIGHT_QUERY`; render `<div className="ground__lamp" ref><div
  className="ground__lamp-glow" ref /></div>`; in an effect, return early when
  `matchMedia(LIGHT_QUERY)` does not match or `sessionStorage['voxlib.groundLight'] === 'off'`
  (both in `try`); otherwise listen to `pointermove` (passive, `pointerType === 'mouse'` only),
  `pointerleave` on `document.documentElement`, and `blur` on `window`; coalesce moves into one
  `requestAnimationFrame` that writes both `transform`s and `data-lit` (lit only when the event
  target matches `'html, body, #main, .page-column--full'` itself); a 600 ms idle timer removes
  `data-lit`; the first 30 lit frames' intervals are recorded and more than 10 over 50 ms drops the
  light (remove listeners, set `data-dropped`, write sessionStorage); re-run on the query's `change`
  event; clean up everything on unmount. No React state on moves. Doc comment in the style of
  `Ground.tsx`: what is compositor-only, why the counter-translation, why inside the band
- [ ] T033 [US4] In `frontend/src/components/Ground.tsx` render `<GroundLight />` after
  `.ground__plate` and before the `<svg>`; add a sentence to the doc comment
- [ ] T034 [US4] In `frontend/src/styles/ground.css`: `.ground__lamp` (`display: none`; `position:
  absolute; top: 0; left: 0; width: 480px; height: 480px; border-radius: 50%; overflow: hidden;
  mask-image: radial-gradient(closest-side, var(--ground-grain-hi), transparent); opacity: 0;
  transition: opacity
  400ms ease-out`), shown with `display: block; will-change: transform, opacity` only inside the
  `LIGHT_QUERY` media query (a comment naming `GroundLight.tsx`'s constant as the twin);
  `[data-lit]` sets `opacity: 1`; `[data-dropped]` is `display: none`; `.ground__lamp-glow`
  (`width: 100vw; height: 100vh; background: url('../assets/ground-light.png') 0 0 / 768px 768px
  repeat; will-change: transform`); `@media print { .ground__lamp { display: none; } }`. A mask
  reads only alpha, so any opaque token serves in the gradient and no colour literal is needed
  (`check-design-tokens.mjs` rejects them outside `tokens.css`)
- [ ] T035 [US4] Run `pnpm --filter frontend exec playwright test tests/a11y/ground-light.spec.ts
  tests/a11y/contrast.spec.ts tests/a11y/high-contrast.spec.ts`; fix until green; `pnpm
  format:check && pnpm lint && pnpm build`. Add a «Light» section to
  `specs/014-player-polish/manual-verification.md` (quickstart «By hand» steps 2 to 4, with the
  Performance panel result). Commit `feat(web): light the worn ground under the pointer`

**Checkpoint**: all four stories complete.

---

## Phase 7: Polish and cross-cutting

- [ ] T036 [P] Update `CLAUDE.md`: the «plate is held visible by a floor» gotcha names the three
  generated files and the per-channel band argument; add one gotcha for the light (its media query
  lives twice, in `GroundLight.tsx` and `ground.css`; it must stay inside the band; it is dropped per
  visit through `sessionStorage`). Then `pnpm exec prettier --write CLAUDE.md`
- [ ] T037 [P] Add to `specs/014-player-polish/manual-verification.md` a screen reader pass with
  VoiceOver on iOS and TalkBack on Android: the timer sheet (presets, the spinbutton's value text,
  the extension's announcement) and the full player opening from «Слухати» and closing back to it
- [ ] T038 Run the full checks once: `pnpm --filter frontend test:unit`, `pnpm format:check &&
  pnpm lint && pnpm build`, and the whole browser suite `pnpm --filter frontend test:a11y` (restart
  the API first, the account rate limit is in memory); fix anything this feature broke
- [ ] T039 Tick every task here, and commit `docs: record the 014 verification`

---

## Dependencies

- T001, T002 before everything.
- US1 (T003 to T014) and US2 (T015 to T022) are independent of each other and of US3 and US4.
  Within US1: T003 → T007; T004 → T008; T005, T006 before T012 and T013; T007 → T010 → T012.
  Within US2: T015 first; T017 → T018; T019, T020 after T017; T016 with or after T018.
- US3: T023 (the owner's approval) blocks T024 to T035, that is the rest of US3 and all of US4. T024 before T025 to T027.
- US4: after T026 (needs `ground-light.png`). T030, T031 before T032 to T034.
- Polish after the stories it describes.

## Parallel examples

- US1: T003, T004, T005, T006 together (four test files); then T008 and T009 beside T007.
- US2: T019 and T020 together after T017.
- US4: T030 and T031 together.

## Implementation strategy

1. **MVP**: Phase 1, US1, US2. Both are P1 and need nothing from the owner; they can ship as one PR
   while the canvas gate waits.
2. **Then** US3 once T023 is approved, then US4 on top of it.
3. If the owner rejects every texture, open the PR with US1 and US2 only and move US3 and US4 to
   the backlog.
