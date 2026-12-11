# Tasks: The Expanded Player on One Screen

**Input**: spec.md (with the clarifications of 2026-12-10), plan.md, research.md (R1 to R15),
data-model.md, contracts/ui.md, quickstart.md.

**Format**: `- [ ] T### [P?] [Story] Description with file path`. [P] means it can run in parallel
with the other [P] tasks of its phase (different files, no unfinished dependency). Tests are written
before the code they test and must be seen to fail first.

**Order**: Phase 1, Phase 2, then US1, US2, US3, US4, US5, then Polish. US2 needs US1's
`.player__stage`; US3, US4 and US5 touch files US1 has already reshaped (`Player.tsx`,
`player.css`), so one agent does the stories in this order. Commit after each story, Conventional
Commits (`feat(web): ...`, `test(web): ...`), checks green.

**Rules for every task**: read CLAUDE.md's Gotchas before touching the player, a Playwright spec or a
stylesheet, in particular: the axe gotchas (background images, `bgOverlap`, `z-index: -1`,
pseudo-elements), `PlayerSheet` and `<dialog>`, «A start control opens the full player», the two
audio elements, the closing message, `chapterNames.ts` and `heardText`. Ukrainian UI strings exactly
as contracts/ui.md writes them. No colour literal outside `frontend/src/styles/tokens.css`; every
`var()` names a token; no `outline: none` (or `0`). No em dashes or double hyphens in prose or
comments. Match the existing comment style (why, not what; doc comments that cite the spec, as
`FR-0xx` of 018 or `018 R<n>`). No animation anywhere in this feature (019 owns motion). Run a subset
of specs with `pnpm --filter frontend exec playwright test <files>`, never `test:a11y -- <files>`.
After a stylesheet change, restart `pnpm dev` before a Playwright run (the `critical.css` cache):
kill by PID, check ports 5080 and 5173 are free, start detached (`setsid nohup pnpm dev >
/tmp/dev.log 2>&1 < /dev/null &`), wait for `curl -s localhost:5080/health`, then one visit to
`http://localhost:5173/`. The account rate limit is 100 requests per 15 minutes: restart the API
between full suite runs.

## Phase 1: Setup

- [x] T001 Read `CLAUDE.md` (Gotchas in full), `.specify/memory/constitution.md`, and in
  `specs/018-player-redesign/`: spec.md, research.md, data-model.md, contracts/ui.md. Open the
  canvas copies in the worktree's `.design/` if present (`Player018.dc.html`,
  `Player018Mid.dc.html`, `PhonePlayer018.dc.html`, `Details018.dc.html`, `p18.css`; never commit
  `.design/`). Read whole: `frontend/src/player/Player.tsx`, `frontend/src/player/PlayerSheet.tsx`,
  `frontend/src/player/DockItem.tsx`, `frontend/src/player/SpeedSheet.tsx`,
  `frontend/src/player/SleepTimerControl.tsx`, `frontend/src/player/PlayerSettings.tsx`,
  `frontend/src/notes/NotesTab.tsx`, `frontend/src/notes/NoteSheet.tsx`,
  `frontend/src/player/PlayerChapterList.tsx`, `frontend/src/library/listenAction.ts`,
  `frontend/tests/a11y/support.ts`, `frontend/tests/a11y/hero-contrast.spec.ts`,
  `frontend/tests/a11y/pages.ts`; in `frontend/src/player/PlayerProvider.tsx` `close()`,
  `closedPlace`, `ANNOUNCEMENTS`, `setRate`, `setSleepTimer`; in `frontend/src/styles/player.css`
  the bar, the expanded view, the dock, the closing message and the sheet sections. Confirm the
  stack answers; if not, start `pnpm dev` as the rules above say
- [x] T002 Baseline: run `pnpm --filter frontend exec playwright test tests/a11y/player-layout.spec.ts
  tests/a11y/player-controls.spec.ts tests/a11y/player-sheets.spec.ts
  tests/a11y/player-close.spec.ts tests/a11y/player-full-open.spec.ts`; note any failure that
  exists before this feature (docs/BACKLOG.md lists known flaky ones), so it is not mistaken for a
  regression later

---

## Phase 2: Foundational

**Purpose**: the tokens every story reads. Nothing on screen changes yet.

- [x] T003 In `frontend/src/styles/tokens.css`, beside the player's tokens, add with a comment each
  (why, citing 018): `--player-scrim: rgb(7 13 34 / 72%)`, `--player-art-floor: 5rem`,
  `--player-art-max: 16.5rem`, `--player-panel: 21.25rem`, `--player-panel-wide: 25rem`,
  `--player-panel-peek` (the tab list's height plus one chapter row plus the panel's padding,
  written from existing tokens with `calc()`), `--dock-reset: 1.625rem` (data-model.md section 5).
  Do not change `--player-backdrop` yet (US2). Run `pnpm lint` (it runs
  `check-design-tokens.mjs`): green

**Checkpoint**: `pnpm lint` green; nothing on screen has changed.

---

## Phase 3: User Story 1, the expanded player fits one screen (Priority: P1)

**Goal**: FR-001 to FR-011: no bar while the view is open, «Згорнути», focus on the heading,
the page locked, three, two or one columns, the panel at full height with its own scroll.

**Independent test**: spec US1: the five SC-001 sizes, the bar hidden, nothing but the panel's list
scrolling, «Згорнути» and Escape with focus where it belongs.

### Tests first

- [x] T004 [US1] Rewrite the helpers in `frontend/tests/a11y/support.ts` (research R15):
  `expandPlayer(page)` presses the region's «Розгорнути програвач» only when
  `section[aria-label="Програвач"]` lacks `data-expanded`, then expects
  `collapseButton(page)` visible; `collapsePlayer(page)` returns at once when the region lacks
  `data-expanded`, otherwise focuses `collapseButton(page)` if focus is not inside the region,
  presses Escape, and expects the bar's toggle visible with `aria-expanded="false"`; new
  `export function collapseButton(page)` = the region's `getByRole('button', { name: 'Згорнути
  програвач', exact: true })`; new `export async function isExpanded(page)` reading the region's
  `data-expanded`. Update their doc comments: the bar's toggle is hidden while the view is open
  (018 FR-001), so it is never the way to read or change the view's state
- [x] T005 [US1] Create `frontend/tests/a11y/player-one-screen.spec.ts` (signed in through
  `session-fixture.ts`; playback started on the eight-chapter book `BOOK` and paused, then the view
  opened by the bar's toggle unless the test says otherwise). For each size of SC-001 (1440 × 900,
  1280 × 800, 1024 × 768, 390 × 844, 375 × 667): every `button, a[href], input, [role="tab"]` inside
  `.player__view` that is visible has its box inside the viewport; `.player__view` and
  `.player__scroller` have `scrollHeight <= clientHeight + 1`; the bar is not visible and
  `getByRole('button', { name: 'Розгорнути програвач' })` has count 0; `document.documentElement`
  has `data-player-open`; a `page.mouse.wheel(0, 2000)` over the cover leaves `window.scrollY`
  unchanged; the column layout by band (three columns at 1440 and 1280: cover, `.player__stage`
  and the panel at increasing x with overlapping y ranges; two at 1024: cover above the stage, the
  panel to their right; one at the phones: cover, stage, dock, panel at increasing y); the panel's
  tab panel has `overflow-y: auto` and its `scrollHeight > clientHeight` at the phones; on the
  phones the tab list and at least one (375 × 667) or two (390 × 844) whole chapter rows are inside
  the viewport; at 1440 × 900 the cover is 360 × 540 within 2 px. Separately: after opening by the
  toggle focus is on the view's `h2`; «Згорнути програвач» (pointer) and Escape (keyboard) each
  bring the bar back with focus on «Розгорнути програвач»; opened from the book page's «Слухати»,
  «Згорнути програвач» returns focus to that «Слухати» (it opens the view itself; do not press the
  toggle, CLAUDE.md); the page's `window.scrollY` before opening equals the value after collapsing,
  starting from the very end of the catalogue page (R2); `data-player-open` is gone after
  collapsing; at 1024 × 400 (below 30em tall) the view is in flow, nothing is `inert`, there is no
  `data-player-open`, and the bar is hidden while the view is open; with the session ended under
  the open view (`endSessionUnderPage`) the view shows «Увійти» once and the page has exactly one
  link named «Увійти» in the player region (R12); with the playing chapter set to the last of the
  eight at 390 × 844, its row is inside the panel's visible box after opening (R10); after opening
  by a click the heading does not match `:focus-visible` (FR-003); with «Нотатки» selected and focus
  on that tab, resizing from 1440 × 900 to 1100 × 800 to 600 × 800 keeps the tab selected and
  focused (spec edge case). Run it: it fails

### Implementation

- [x] T006 [US1] `frontend/src/player/Player.tsx`, the bar and focus (R1, R4, R5): render the bar's
  transport, clock, volume and speed unconditionally (drop the `!expanded` guards and update the
  component's doc comment: the bar is hidden while the view is open, so no control exists twice);
  the toggle's `onClick` opens only (sets `returnFocus.current = null`, `focusHeading.current =
  true`, `setExpanded(true)`), since it cannot be pressed while the view is open, and its icon is
  always `ExpandIcon`; add `function collapse()` that sets `expanded` false, used by Escape and by
  the new «Згорнути» button; the return-focus effect focuses `returnFocus.current` if connected and
  otherwise `toggleButton.current`; `onKeyDown` no longer focuses the toggle itself. Add, as the
  first child of `.player__layout`, `<button type="button" className="player__collapse"
  aria-label="Згорнути програвач" onClick={collapse}>` with `<CollapseIcon size={22}
  className="player__icon" />` and `<span>Згорнути</span>` (contracts/ui.md section 1)
- [x] T007 [US1] `frontend/src/player/Player.tsx`, the page (R2, R3, R8): `useKeepContentAboveTheBar`
  takes the bar's ref (add `bar = useRef<HTMLDivElement>(null)` on `.player__bar`) and a `frozen`
  flag, `expanded`, while which it neither updates nor clears the padding; add
  `useLockPageScroll(active)` beside `useInertPage`, setting and removing
  `data-player-open` on `document.documentElement`, called with the same condition as
  `useInertPage` (`book !== null && expanded && !short`); doc comments citing 018 R2 and R3,
  including R3's caution about `scrollIntoView`
- [x] T008 [US1] `frontend/src/player/Player.tsx`, the view's markup (R6, R12, contracts/ui.md
  section 1): replace `.player__now`/`.player__panel` with: the cover art; `<div
  className="player__stage">` holding the heading, the status line (and, for `signedOut`, the same
  `Link` to `/sign-in?returnTo=…` the bar draws, class `player__sign-in`), the byline,
  `ViewPosition`, the transport and `VolumeControl variant="view"`; then the dock; inside one
  `<div className="player__controls">` (the container for the dock's rows) wrapping stage and dock.
  The cover art's `sizes` becomes `(min-width: 80em) 28rem, 16.5rem`. Keep `.player__scroller` as
  the view's fallback scroller (R6)
- [x] T009 [US1] `frontend/src/styles/player.css` (R1, R3, R6, R8; contracts/ui.md section 2):
  `.player[data-expanded] .player__bar { display: none; }`; `:root[data-player-open] { overflow:
  hidden; scrollbar-gutter: stable; }`; `.player__view` from 30em tall `position: fixed; inset: 0;
  height: 100dvh` (the short-viewport block keeps it in flow); `.player__collapse` (opaque
  `--surface-sunk`, `--border-control`, `min-height: var(--target-min)`, radius half the target,
  hover `--surface`, forced colours `ButtonText` border); the three bands (below 60em, 60em to
  79.99em, from 80em) as contracts/ui.md section 2 gives them, with `.player__layout` a grid of
  the full view's height; the cover rules of R6 (three columns `clamp(12rem, 40dvh, 28rem)` wide;
  one and two columns a `minmax(var(--player-art-floor), var(--player-art-max))` row with the image
  `height: 100%; width: auto; aspect-ratio: 2 / 3`); gaps stepping down below 45em tall;
  `.player__controls { container-type: inline-size; }` and `@container (width < 32rem)` for the
  dock's rows of three, replacing the two media bands of today's rows-of-three block and the
  `max-width: 39.99em` dock widening (keep the 22em word size rule); delete the rules of
  `.player__now` and `.player__panel` that no element uses any more. Update the file's top comment:
  the view covers the viewport with no bar under it, and the stage is the one region with text that
  is not opaque, proved by `player-contrast.spec.ts` (written in US2; until then the stage has the
  same opaque `--surface` the panel had, so axe still measures it)
- [x] T010 [US1] `frontend/src/notes/NotesTab.tsx` and `player.css`: the panel
  (`.player__chapters` in `ChaptersAndNotes`) is a flex column at its grid area's full height; the
  tab list keeps its height; each `role="tabpanel"` is `flex: 1 1 auto; min-height: 0; overflow-y:
  auto; overscroll-behavior: contain`; widths `--player-panel` (two columns) and
  `--player-panel-wide` (three); on a phone it reaches the bottom edge, top corners rounded, no
  bottom border, `min-height: var(--player-panel-peek)`. No change to the tabs' behaviour
- [x] T011 [US1] `frontend/src/player/PlayerChapterList.tsx` (R10): on mount, and when the playing
  chapter changes while mounted, set the closest scrolling tab panel's `scrollTop` so the playing
  row is inside it (centred when it was outside), from `offsetTop` relative to the scroller. Never
  `scrollIntoView`; never move focus. Doc comment citing 018 FR-011 and R3's caution
- [x] T012 [US1] Remove `--player-art`, `--player-art-narrow` and `--player-chapters` from
  `tokens.css` if `grep -rn` finds no reader left in `frontend/src`; `pnpm lint` green. Restart
  `pnpm dev`; T005 passes

### Existing specs (research R15)

Each file below: replace reads of the bar's toggle's `aria-expanded="true"` with
`collapseButton(page)` visible or `isExpanded`; replace a click on the toggle that collapses with
`collapsePlayer(page)`; replace an expectation that focus stays on the toggle after opening with the
view's heading; keep every other assertion. Run each file after editing it.

- [x] T013 [P] [US1] `frontend/tests/a11y/player-layout.spec.ts`: rewrite «opens the view in flow,
  with nothing inert, at a viewport shorter than 30em» for the hidden bar (the view's top at or
  below `main`'s bottom; no `data-player-open`); replace «covers the viewport above the bar and
  scrolls inside itself at 375 by 667» with a test that the view's box is the viewport and nothing
  but the panel's list scrolls (or delete it, since `player-one-screen.spec.ts` covers it, saying
  so in the commit); rewrite the dock rows test for the container query: one row at 1440 × 900 and
  1024 × 768 and at 600 × 800, rows of three at 1280 × 800 and at 390, words whole, with and
  without the book saved;
  update «keeps only cover, titles, skip back, play/pause and the toggle in the bar at 375» only if
  it reads the expanded state; and «draws the way back between the transport and the dock in the
  expanded view» for the stage
- [x] T014 [P] [US1] `frontend/tests/a11y/player-controls.spec.ts`, `player-full-open.spec.ts`,
  `player-settings.spec.ts`, `player-sleep-timer.spec.ts`, `player-volume.spec.ts`: the toggle
  reads and focus expectations as above. In `player-controls.spec.ts` keep the assertion that the
  bar's toggle is named «Розгорнути програвач» (checked while the view is closed) and add that the
  view's «Згорнути програвач» has no `aria-expanded`
- [x] T015 [P] [US1] `frontend/tests/a11y/notes.spec.ts`, `note-drafts.spec.ts`,
  `note-moments.spec.ts`, `history-link.spec.ts`, `history-devices.spec.ts`,
  `listening-history.spec.ts`, `listening-position.spec.ts`, `way-back.spec.ts`,
  `save-toggle.spec.ts`, `target-size.spec.ts`, `player.spec.ts`, `chapter-titles.spec.ts`,
  `book-card-states.spec.ts`, `player-media-session.spec.ts`, `player-recovery.spec.ts`: the same
  sweep (most only call the helpers and need nothing; read each use)
- [x] T016 [P] [US1] `frontend/tests/a11y/player-sheets.spec.ts` and `player-close.spec.ts`: the
  toggle reads only (their US3, US4 and US5 changes come later)
- [x] T017 [US1] Run every spec touched in T013 to T016 and `player-one-screen.spec.ts`; fix what
  this story broke. Take screenshots of the open view at 1440 × 900, 1280 × 800, 1024 × 768 and
  390 × 844 with a throwaway script under `frontend/test-results/018-screens/` (gitignored, never
  committed), open each, and fix any overlap, clipping or misalignment before moving on. Commit
  `feat(web): fit the expanded player on one screen with no bar under it`

**Checkpoint**: US1 works alone: the view fits, the bar is hidden, the panel scrolls; the stage is
still opaque.

---

## Phase 4: User Story 2, the book's colours behind the player (Priority: P2)

**Goal**: FR-012 to FR-015: a brighter backdrop in the cover's colours, a scrim under the stage,
measured on pixels; none under more contrast or forced colours.

**Independent test**: spec US2 over white, yellow and magenta covers at 1440 × 900 and 390 × 844.

- [x] T018 [US2] Create `frontend/tests/a11y/player-contrast.spec.ts` from
  `hero-contrast.spec.ts` (R7): fixtures white `#ffffff`, yellow `#ffff00`, magenta `#ff00ff` as
  SVG covers routed in place of `BOOK`'s cover files; viewports 1440 × 900 and 390 × 844; signed in
  (`session-fixture.ts`), playback started from the book page and paused (the view opens itself),
  `page.mouse.move(0, 0)`, the backdrop `img` decoded, fonts ready. Collect: text line boxes inside
  `.player__stage` (floor 4.5, or 3 for large text: 24 px, or 18.66 px and bold); every `svg` box
  inside a `button` in `.player__stage` with the button's computed `color` (floor 3); the position
  slider's box with `--action` read from the root (floor 3). Make text, those `svg`s and the
  slider transparent (`color`, `-webkit-text-fill-color`, `visibility: hidden` on `svg` and the
  `input[type="range"]`), screenshot, and assert the worst ratio over every pixel under each box.
  Also sample a 9 × 9 patch where nothing is drawn (R7: desktop centred on the cover horizontally,
  midway between «Згорнути»'s bottom and the cover's top; phone midway between the view's left edge
  and the cover's, at the cover's vertical centre): mean luminance at least 1.5 × `--ground`'s, and
  for magenta mean red and mean blue each at least twice mean green, for yellow mean red and mean
  green each at least twice mean blue. And the focus ring (R7): with the text visible again, focus
  «Згорнути» and then the play button by keyboard (Tab from the heading, Shift+Tab to «Згорнути»),
  screenshot, and require at least 3:1 between the ring's pixels (the `--focus-width` band at
  `--focus-offset` outside the element's box) and the 2 px band just outside the ring. Failure messages name `--player-backdrop` and
  `--player-scrim`. Run it: the brightness and hue checks fail (today's backdrop is near black)
- [x] T019 [P] [US2] `frontend/tests/a11y/pages.ts`: `uncheckedContrast` excuses nodes inside
  `.book-hero` or `.player__stage` and nothing else; doc comment names `player-contrast.spec.ts` as
  what the second rests on. `player-layout.spec.ts`'s `contrastInRegion` gets the same exception for
  `.player__stage` in its expanded states only, and still requires zero incompletes everywhere else
  in the region
- [x] T020 [P] [US2] `frontend/tests/a11y/high-contrast.spec.ts`: under `prefers-contrast: more`
  and under `forced-colors: active`, with the view open, `.player__backdrop` is not displayed and
  the view's computed background is `--ground`; axe's contrast passes over the stage there with no
  incomplete (the backdrop is gone, so nothing excuses it)
- [x] T021 [US2] `frontend/src/player/Player.tsx`: the backdrop `img` gains `aria-hidden="true"`
  and its comment says it is decoration (Constitution I, 018 FR-012); in `player.css` it gets
  `pointer-events: none; user-select: none` and `inset: calc(-1 * var(--space-12))` with the size to
  match, clipped by the view's `overflow: hidden` (R7, rewrite the old comment about the box
  reaching over the bar); `.player__view :focus-visible` adds the `--ground` halo of R7. `tokens.css`:
  `--player-backdrop: blur(3rem) saturate(220%) brightness(80%)` with its comment rewritten (no
  longer "a tint of the ground"; text sits on the scrim, proved by pixels). `player.css`:
  `.player__stage` background `var(--player-scrim)`, `border-radius: var(--radius-lg)`, padding
  `var(--space-4)` (`var(--space-3)` below 45em tall, R6's arithmetic), a soft edge from a `box-shadow` in the same token; under
  `@media (prefers-contrast: more), (forced-colors: active)` `.player__backdrop { display: none; }`
  and the view's background `--ground`. Restart `pnpm dev`; run T018 to T020 and tune
  `--player-backdrop` and `--player-scrim` until all pass with margin over the three fixtures
  (never by lowering a floor). Record the final values and the lowest measured ratios in the
  tokens' comments
- [x] T022 [US2] Run `contrast.spec.ts`, `player-layout.spec.ts` and `high-contrast.spec.ts` whole.
  Commit `feat(web): show the book's colours behind the expanded player`

**Checkpoint**: US1 and US2 together; the stage is measured on pixels, everything else by axe.

---

## Phase 5: User Story 3, reset badges (Priority: P2)

**Goal**: FR-016 to FR-024.

**Independent test**: spec US3.

- [x] T023 [US3] Create `frontend/tests/a11y/player-reset.spec.ts` (signed in, view open at 1440 ×
  900 unless said): at 1× and no timer, no `.dock-reset` exists; set 1,5× through the speed sheet
  (Enter on a chip), then «Скинути швидкість до 1×» by click: no dialog opened, the speed item named
  «Швидкість: 1×» and focused, the badge gone, the player's status region said «Швидкість: 1×.»
  (read the region's text as existing specs do), and the audio element's `playbackRate` is 1; the
  same by keyboard (Tab from the speed item reaches the badge, Enter); start a 15 minute timer,
  then «Вимкнути таймер сну»: timer item named «Таймер сну: вимкнено», focused, «Таймер сну
  вимкнено.» said, no dialog; «до кінця розділу» likewise shows the badge; with both badges the
  Tab order is speed, its badge, timer, its badge, the next item; the timer ending by itself under
  `page.clock` while its badge is focused moves focus to the timer item (install the clock before
  the first navigation, move it in steps of at most a minute, CLAUDE.md); with the view collapsed
  the bar's speed pill has no badge at 1,5×; at 1440, 1280 and 390 each badge is at least 24 × 24,
  and its item keeps a 44 × 44 rectangle the badge does not cover (R9); under forced colours the
  badge is visible (its border is not `Canvas`). Run it: it fails
- [x] T024 [US3] `frontend/src/player/DockItem.tsx`: add `DockSlot` (data-model.md section 3, R9):
  `<div className="dock-slot">` with the `DockItem` and, when `reset` is given, `<button
  type="button" className="dock-reset" aria-label={reset.name} onClick={reset.onReset}>` holding
  `<CloseIcon size={14} className="dock-reset__icon" />`; an effect that, when the badge goes while
  it holds `document.activeElement`, focuses the item (`buttonRef`). `onReset` callers focus the
  item themselves after acting. Doc comment citing 018 FR-016 to FR-024
- [x] T025 [US3] `frontend/src/styles/player.css`: `.dock-slot` takes a dock item's place in the
  row (`display: flex; flex: 1 1 0; min-width: 0; position: relative`, and the rows-of-three basis
  in the container query, where `.dock-item`'s basis moves to the slot), the item inside it `flex:
  1 1 auto`; `.dock-reset` as contracts/ui.md section 4 (size `--dock-reset`, right and bottom 2px,
  round, fill `--badge-listen-text`, glyph `--ground`, 2px border `--surface-sunk`, hover fill
  `--heading`, forced colours `ButtonFace`/`ButtonText`). Add the pair `['--ground',
  '--badge-listen-text', 3, '018 FR-023, the reset badge glyph']` to `CONTRAST_FLOORS` in
  `frontend/scripts/check-design-tokens.mjs` and the same pair, with its measured ratio, in prose to
  `specs/003-visual-identity/data-model.md`
- [x] T026 [P] [US3] `frontend/src/player/SpeedSheet.tsx`: the dock variant renders `DockSlot` with
  `reset` while `state.rate !== 1`: `name` «Скинути швидкість до 1×», `onReset` calls `setRate(1)`,
  `announce('Швидкість: 1×.')` (from `usePlayer()`), then `opener.current?.focus()`. The bar variant
  is unchanged
- [x] T027 [P] [US3] `frontend/src/player/SleepTimerControl.tsx`: render `DockSlot` with `reset`
  while `choice !== 'off'`: `name` «Вимкнути таймер сну», `onReset` calls `setSleepTimer('off')`,
  `announce(ANNOUNCEMENTS.sleepTimerOff)`, then focuses the item
- [x] T028 [US3] `frontend/tests/a11y/target-size.spec.ts` and `player-layout.spec.ts`'s 44 by 44
  test: exempt `.dock-reset` from 44 and require at least 24 × 24 for it, with a comment citing 018
  FR-019 and WCAG 2.5.8. Restart `pnpm dev`; T023 passes; `pnpm lint` green. Commit
  `feat(web): reset speed and the sleep timer from the dock in one press`

**Checkpoint**: badges work by pointer and keyboard; the dock's layout did not move.

---

## Phase 6: User Story 4, continue from the closing message (Priority: P2)

**Goal**: FR-030 to FR-035.

**Independent test**: spec US4.

- [x] T029 [US4] `frontend/tests/a11y/player-close.spec.ts`: replace the test that the message goes
  by itself after six seconds with one that it is still there after 60 seconds (`page.clock`,
  installed before the first navigation, moved a minute at a time); add: the message holds «Книжку
  закрито. Місце збережено: Вступ, 0:02.» (use the book's real first place as the existing tests
  do), a button «Продовжити слухати» and a button «Сховати повідомлення», and is not a live region
  (no `aria-live`, no `role="status"` on it or its ancestors up to `body`); «Продовжити слухати»
  plays from the closed place (the bar's chapter line and the audio's `currentTime` within 2 s of
  the saved offset), the bar is back, the region lacks `data-expanded`, the message is gone, focus
  is on the bar's play button; × and, separately, Escape with focus in the message remove it and
  focus the page's `h1`; following a link (the header's catalogue link) removes it; starting another
  book from the catalogue removes it; with the session ended before closing, «Книжку закрито.» and
  only the ×; signing out while it shows (`pressSignOut`) removes it; the existing axe and
  keep-clear-of-focus tests run with the buttons present. Run it: it fails
- [x] T030 [US4] `frontend/src/player/PlayerProvider.tsx`: `close()` returns `{ text, book, place }`
  (`place` the `ListeningPosition` stored in `closedPlaces`, or null when nothing was saved); its
  type in `PlayerContextValue` and its doc comment updated (018 R14)
- [x] T031 [US4] `frontend/src/player/Player.tsx` (R14, data-model.md section 4): `notice` holds
  `{ text, book, place, key }`; remove `NOTICE_MS` and its effect; clear the notice on an address
  change (extend the `lastAddress` block) and when `place !== null` but
  `player.closedPlace(notice.book.slug)` is null; render `<div ref={noticeRef}
  className="player-closed" onKeyDown={Escape dismisses}>` with `<p
  className="player-closed__text">{notice.text}</p>`, «Продовжити слухати» (only while both
  `place` and `closedPlace(...)` are not null: a `button` with the site's primary button classes
  and a play icon, `onClick` calling `player.unlock()` then `listen(player, notice.book, false,
  place)` from `frontend/src/library/listenAction.ts` and setting a ref that the next commit with a
  book focuses `barPlay`), and the × (`player__button`, `aria-label="Сховати повідомлення"`,
  `CloseIcon`). Dismissal by × or Escape, and removal for any other reason while focus is inside,
  call `focusMainHeading()`. Update the component's doc comment and the 015 comment above the old
  timer
- [x] T032 [US4] `frontend/src/styles/player.css`, the closing message (contracts/ui.md section 6):
  a flex row that wraps (text first, buttons after; buttons under the text when the row is
  narrower than 30rem), `max-width: min(40rem, calc(100% - 2 * var(--space-4)))`, left-aligned
  text, everything else as today (opaque, fixed, the existing entrance animation untouched).
  Restart `pnpm dev`; T029 passes. Commit `feat(web): continue a closed book from the closing
  message`

**Checkpoint**: closing, continuing, dismissing; the message has no timer.

---

## Phase 7: User Story 5, calm sheets and «Свій час» (Priority: P3)

**Goal**: FR-025 to FR-029.

**Independent test**: spec US5.

- [x] T033 [US5] `frontend/tests/a11y/player-sheets.spec.ts`: for each of «Швидкість», «Таймер»,
  «Крок» and «Нотатка»: opened by `click()`, focus is on the dialog's `h2` and
  `document.activeElement.matches(':focus-visible')` is false; a Tab then puts focus on the sheet's
  first control and `:focus-visible` is true; opened by focusing the item and pressing Enter, focus
  is where it is today (the checked or first chip, the skip step's first group, the note's field)
  and `:focus-visible` is true; Space the same as Enter for one of them. «Свій час»: the
  digits' box and «хв»'s box are centred in the field's box within 2 px (the midpoint of the union
  of the two boxes against the field's midpoint), nothing under the field at 25, «Від 1 хвилини до
  8 годин.» under it at 0, the field described by it only then, and the field's value text
  unchanged. Run it: it fails
- [x] T034 [US5] `frontend/src/player/PlayerSheet.tsx` (R11, data-model.md section 2): export
  `type SheetOpening` and `openedByOf(event)`; prop `openedBy?: SheetOpening` (default
  `'keyboard'`); in the opening effect focus `initialFocus` for `'keyboard'` and the title (`ref` on
  the `h2`, now `tabIndex={-1}`) for `'pointer'`; doc comment citing 018 FR-025 to FR-027 and why
  `detail` (Enter and Space click with 0, every pointer and a phone screen reader's double tap with
  1 or more)
- [x] T035 [P] [US5] Openers in `frontend/src/player/SpeedSheet.tsx` (dock item and bar pill),
  `frontend/src/player/SleepTimerControl.tsx` and `frontend/src/player/PlayerSettings.tsx`:
  `open: boolean` becomes `opening: SheetOpening | null`, set with `openedByOf(event)` in `onClick`,
  passed as `openedBy`; `DockItem`'s `onClick` type widens to receive the event
- [x] T036 [P] [US5] `frontend/src/notes/NoteSheet.tsx`, `frontend/src/notes/NoteList.tsx`,
  `frontend/src/notes/MomentButton.tsx`: `compose(opener, restored?, openedBy?)` stores and passes
  `openedBy` (a restored draft passes none); `NoteDockItem` and the notes tab's button pass
  `openedByOf(event)`; `MomentButton`'s `onPress` receives the event and both callers pass
  `openedByOf(event)` to `MomentEditor`, which forwards it to `PlayerSheet`
- [x] T037 [US5] «Свій час» (R13, contracts/ui.md section 5) in
  `frontend/src/player/SleepTimerControl.tsx` and `player.css`: the wrapper becomes `<label
  className="timer-custom__field">` around the input (`size={Math.max(2, text.length)}`) and the
  unit; the readout renders only when invalid, and `aria-describedby` is set only then; CSS moves
  the border, background, radius, invalid border and focus ring to the label (`:has()`), centres
  the input and the unit as one inline group, removes the input's own border, padding and
  `text-align: end`, and adds `field-sizing: content` to it. Remove `durationLabel`'s import if
  nothing else in the file uses it
- [x] T038 [US5] Existing specs that click a dock item, the notes tab's button or a moment button and
  then expect focus on a chip, a field or a slider (`player-sheets.spec.ts`,
  `player-settings.spec.ts`, `player-sleep-timer.spec.ts`, `notes.spec.ts`, `note-drafts.spec.ts`,
  `note-moments.spec.ts`, `player-controls.spec.ts`): where the test is about the keyboard path,
  focus the opener and press Enter; where it is about something else, click and then focus the
  control it needs (click the note's field before typing). Search each file for `toBeFocused`
  and `.fill(` after an opener's `click()`. Also the «25 хв» readout assertions in
  `player-sheets.spec.ts`. Restart `pnpm dev`; T033 and every file here pass. Commit
  `feat(web): calm sheets after a touch and a centred custom time`

**Checkpoint**: all five stories.

---

## Phase 8: Polish and cross-cutting

- [x] T039 [P] `CLAUDE.md` Gotchas: rewrite «The book hero is the one place axe may report
  `color-contrast` incomplete» as two places, `.book-hero` and `.player__stage`, each replaced by a
  pixel spec (`hero-contrast.spec.ts`, `player-contrast.spec.ts`), selectors not to be widened;
  in «A start control opens the full player…» say that every opening now focuses the view's heading
  and that the bar (and its toggle) is `display: none` while the view is open, so specs read the
  state from `data-expanded` or «Згорнути програвач» through `expandPlayer`, `collapsePlayer`,
  `collapseButton` and `isExpanded`; in «Closing the book…» replace the six seconds with the
  message's new lifetime and its two buttons; add: a sheet's initial focus follows `click.detail`
  (0 is Enter or Space), so Playwright's `click()` lands on the title and `press('Enter')` on the
  first option; `<html data-player-open>` locks the page with `overflow: hidden`, so never call
  `scrollIntoView` from inside the view (it scrolls the locked page); and never put a `transform`
  or `filter` on `.player` (the fixed view would take the region as its containing block; 019).
  Then `pnpm exec prettier --write CLAUDE.md` and `pnpm exec prettier --check CLAUDE.md`
- [x] T040 [P] Create `specs/018-player-redesign/manual-verification.md` in the style of 015's:
  VoiceOver on macOS with Safari, VoiceOver on iOS and TalkBack on Android: opening the view lands
  on the chapter's title and the bar is not reachable; «Згорнути програвач» is read and folds the
  view; the badges are read by name after their items and announce their change once; a tapped
  sheet starts reading at its title with no ring drawn (iOS Safari is the case the owner reported);
  «Свій час» reads its value in words once; the closing message's sentence is read once, and
  «Продовжити слухати» and «Сховати повідомлення» are reachable by swiping from the heading;
  `prefers-contrast` and Windows high contrast show no backdrop. In `docs/BACKLOG.md` add the row
  `| 018 player redesign | \`specs/018-player-redesign/manual-verification.md\`: VoiceOver, TalkBack,
  iOS Safari focus ring |` to the deferred table, then `pnpm exec prettier --write docs/BACKLOG.md`
- [x] T041 Run the full checks once: `dotnet format backend/VoxLib.slnx --verify-no-changes`,
  `dotnet test backend/VoxLib.slnx`, `pnpm --filter frontend test:unit`, `pnpm format:check && pnpm
  lint && pnpm build`, and the whole browser suite `pnpm --filter frontend test:a11y` (restart the
  API first). Fix anything this feature broke; record anything T002 found already failing
- [x] T042 Screenshots, checked by eye (owner rule): extend the throwaway script under
  `frontend/test-results/018-screens/` (never committed) to capture, signed in, at 1440 × 900, 1280
  × 800, 1024 × 768, 390 × 844 and 375 × 667, the viewport only: the open view with «Розділи»,
  «Нотатки» and «Історія»; with 1,5× and a timer running (both badges); with the way back offered;
  with the timer sheet opened by a click and by Enter (the custom row at 25 and at 0); the closing
  message on the book page and on the catalogue; the view over the white, yellow and magenta
  fixture covers at 1440 and 390; and under forced colours and more contrast at 1440. Also the
  collapsed bar on the catalogue at 1440 and 390, to confirm the bar is unchanged. Open every image
  and look for overlap, clipping, a word cut short, misalignment, a control off screen, the bar
  showing under the view, text on a bright patch without its scrim, colour outside the roles. Fix
  and capture again. List in `manual-verification.md` the date, the sizes and "checked by eye,
  nothing wrong" or what was fixed
- [x] T043 Tick every task here, and commit `docs(web): record the 018 verification`

---

## Dependencies

- T001, T002 before everything; T003 before every story.
- US1: T004 and T005 first; T006 → T007 → T008 → T009; T010 and T011 after T009; T012 after T011;
  T013 to T016 after T012 (in parallel); T017 last.
- US2 after US1 (`.player__stage`): T018 first; T019 and T020 beside it; T021 after T018; T022 last.
- US3 after US2 (both edit `player.css`): T023 first; T024 → T025; T026 and T027 after T024 (in
  parallel); T028 last.
- US4 after US3 (`Player.tsx` again): T029 first; T030 → T031 → T032.
- US5 after US4: T033 first; T034 → T035 and T036 (in parallel); T037 beside them; T038 last.
- Polish after the five stories; T041 before T042; T043 last.

## Parallel examples

- US1: T013, T014, T015 and T016 together (different spec files) once T012 is done.
- US2: T019 and T020 beside T018.
- US3: T026 and T027 together after T024.
- US5: T035 and T036 together after T034.
- Polish: T039 and T040 together.

## Implementation strategy

1. **MVP**: Phases 1 and 2 and US1: the view fits one screen with no bar under it; shippable alone
   (the stage keeps an opaque fill until US2).
2. **Then** US2 (the look), US3 and US4 (one-press undo and continue), US5 (sheets), in the same
   branch and pull request, each its own commit.
3. Polish, the full run and the screenshots before the feature is called done.

---

## Phase 9: Review and converge

Review of `main...HEAD` and `/speckit-converge` against spec, plan, tasks and contracts, 2026-12-11.
Every finding was reproduced on the running stack (Chromium, a throwaway spec since deleted) or read
in the code. Checked and found sound: the page lock and `inert` are released on «Згорнути», Escape,
closing the book, sign-out, a followed link and an address change; «Продовжити слухати» resumes the
closed place with the view closed and focus on the bar's «Пауза», also after navigating in-site; the
closing message shows on the catalogue; the badges announce once and are absent from the bar; at
1366 × 768, 1536 × 864, 1920 × 1080, 768 × 1024, 820 × 1180, 960 × 600 and 1280 × 600 every control
is on screen and the view does not scroll; at 360 × 640 and 320 × 568 the view scrolls inside itself
past the cover's floor (FR-008 allows it) and the page does not; at 844 × 390 the view is in flow
(FR-009). The orchestrator's finding that a mouse press on a reset badge rings its item did not
reproduce in a pointer-only flow: in `b-1440-badges.png` both badges are still shown, so no badge
had been pressed, and the ring is the timer item's after its sheet closed from the keyboard. What
does reproduce is the wider case in T046.

Severity: HIGH T044 and T045; MEDIUM T046 and T047; LOW T048 to T050. T051 closes the phase.

- [x] T044 [US1] Tests first, `frontend/tests/a11y/player-one-screen.spec.ts`: at 1280 × 800 and
  1440 × 900 (desktop, a classic scrollbar), with the view open, assert
  `document.querySelector('.player__view').getBoundingClientRect().width === window.innerWidth` and
  that the backdrop reaches the right edge (sample `document.elementFromPoint(innerWidth - 2,
  innerHeight / 2)` is inside `.player__view`). Today the view is 10 px narrower at every desktop
  size (1270 at 1280, 1430 at 1440, 1910 at 1920) and a strip of `--ground` is drawn down the right
  edge, which is the dark strip in `view-1280x800.png` and `v-1280-chapters.png`. In
  `frontend/tests/a11y/player-sheets.spec.ts` revert the weakened assertion that followed the bug:
  `expect(narrow.width, 'the full width').toBeCloseTo(viewWidth, 0)` and its comment about the
  scrollbar's room go back to `toBeCloseTo(390, 0)`. See both fail first. Per FR-004, SC-001,
  contracts/ui.md section 2 (partial)
- [x] T045 [US1] Fix the strip: in `frontend/src/styles/player.css` remove `scrollbar-gutter:
  stable` from `:root[data-player-open]` (keep `overflow: hidden`). Measured: with the gutter
  reserved, a fixed view cannot paint into it even at `width: 100vw` (the pixels stay `--ground`);
  without it the view is the viewport's width and the backdrop reaches the edge. So the page behind
  keeps its width (R3), compensate in `useLockPageScroll` in `frontend/src/player/Player.tsx`: before
  setting `data-player-open`, read `window.innerWidth - document.documentElement.clientWidth` and,
  when it is above 0, set it as `document.body.style.paddingInlineEnd` in px; clear it in the
  cleanup. Update the comment on the lock rule and the 31.25rem paragraph above `@container (width <
  31.25rem)` (it explains the threshold by the locked gutter; the controls' column is now 10 to
  17 px wider, so one row at 1440 and rows of three at 1280 still hold). Run
  `player-one-screen.spec.ts` (T044 and «the page is where it was after collapsing», R2),
  `player-layout.spec.ts` (the dock rows at 1280 and 1440) and `player-sheets.spec.ts`. Per FR-004
  (partial)
- [x] T046 [US5] Tests first for a ring after a pointer press when the last input was the keyboard.
  Reproduced in Chromium: focus «Таймер» in the dock, press Enter, press Escape (focus returns to the
  item, ringed, correctly), then `click()` the same item: the sheet's title takes focus and matches
  `:focus-visible`. The click lands on the element that already has focus, so the browser keeps the
  keyboard modality and script focus inherits it; `t-phone-click.png` shows the ringed title. In
  `frontend/tests/a11y/player-sheets.spec.ts`, for each of speed, timer, skip and note: Enter, Escape,
  then `click()` the opener; expect the title focused and `:focus-visible` false. In
  `frontend/tests/a11y/player-one-screen.spec.ts`: collapse with Escape so focus is on the bar's
  toggle by keyboard, then `click()` the toggle; expect the heading focused and not
  `:focus-visible`. In `frontend/tests/a11y/player-reset.spec.ts`: Tab to the speed item, then
  `click()` its badge; expect the item focused and not `:focus-visible` (passes in Chromium today, a
  guard for T047). See the first two fail. Per FR-003, FR-025, SC-006 (partial)
- [x] T047 [US5] Make every focus that follows a pointer press ring-free by asking for it, not by
  the browser's heuristic: `element.focus({ focusVisible: false })` (measured in Chromium: the
  element then does not match `:focus-visible`; Firefox honours it too, Safari to be confirmed on a
  device in T051). (1) `frontend/src/player/PlayerSheet.tsx`: the title's focus when `openedBy ===
  'pointer'`. (2) `frontend/src/player/Player.tsx`: the view's heading when the opening came from a
  pointer; give `FullPlayerRequest`'s `open` and `openFullPlayer` in
  `frontend/src/player/PlayerProvider.tsx` an optional `openedBy: SheetOpening`, passed from the
  click in `frontend/src/components/ListenControl.tsx` (four calls) and
  `frontend/src/components/ChapterList.tsx`, and from the bar toggle's own click (`openedByOf(event)`);
  keep it in a ref beside `focusHeading`. (3) `frontend/src/player/DockItem.tsx`: let `ResetBadge`
  focus the item itself after `reset.onReset()`, with `{ focusVisible: false }` when
  `event.detail > 0`, and drop the `opener.current?.focus()` calls from the two `onReset`s in
  `SpeedSheet.tsx` and `SleepTimerControl.tsx`. (4) `PlayerSheet.tsx`: when the sheet was closed by a
  pointer (its «Закрити» or the backdrop with `detail > 0`, or a timer chip pressed by a pointer),
  give focus back to the opener with `{ focusVisible: false }`. Keyboard paths stay exactly as they
  are (FR-026, FR-027). Run `player-sheets`, `player-one-screen`, `player-reset`, `notes`,
  `note-moments` and `player-controls`. Per FR-003, FR-022, FR-025 (partial)
- [x] T048 [US4] A finished book closed from the view offers «Продовжити слухати», but `listen()` in
  `frontend/src/library/listenAction.ts` starts a finished place from the first chapter, so the
  button does what the card's «Слухати знову з початку» does under a label that says otherwise. In
  `frontend/src/player/Player.tsx` label the message's button «Слухати знову з початку» when
  `notice.place.finished`, as `ContinueCard` and `ListenControl` do; add a case to
  `frontend/tests/a11y/player-close.spec.ts` (seek the last chapter to its end so the book is finished,
  close, read the label, press it, expect the first chapter at 0). Per FR-031 (partial)
- [x] T049 [US4] The closing message against the design (`.design/Details018.dc.html`) and
  contracts/ui.md section 6: the sketch puts an icon before the sentence (the design's check mark)
  and the implementation has none; and at 1440 the sentence wraps to a second line («Вступ, /
  0:01.») inside a 640 px box while the design holds it on one line at up to 760 px. In
  `frontend/src/player/Player.tsx` add `CheckIcon` (`aria-hidden`, 20 px, `player__icon`) before
  `.player-closed__text`; in `frontend/src/styles/player.css` raise `.player-closed`'s `max-width`
  to `min(48rem, calc(100% - 2 * var(--space-4)))` and keep the wrap below that. Update section 6
  of `specs/018-player-redesign/contracts/ui.md` to 48rem. Re-run `player-close.spec.ts` (axe, the
  phones' «keeps every action whole», focus clear of the message). Per contracts/ui.md section 6
  (partial)
- [x] T050 [P] [US4] `frontend/tests/a11y/player-close.spec.ts`, «continues from the closed place
  with «Продовжити слухати»»: also assert that no way back is offered after continuing (the view's
  and the bar's way back control absent, the region has no `data-way-back`), which clarification 12
  requires and no test checks today. Per FR-031 (partial)
- [x] T051 After T044 to T050: run the full browser suite once and the CI checks; capture again
  `view-1280x800`, `view-1440x900`, `b-1440-badges` (pressed by the mouse, nothing from the keyboard
  first), `t-*-click` and the closing message at 1440 and 390, open each and look; replace the
  «One thing seen and left» paragraph of `specs/018-player-redesign/manual-verification.md` with
  what T047 changed, and add to its iOS section: tap a dock item, a badge and «Розгорнути
  програвач» after using a hardware keyboard, and confirm no ring (Safari's support of
  `focusVisible: false`). In `CLAUDE.md`, in «A sheet's initial focus follows `click.detail`…», say
  that a pointer path focuses with `{ focusVisible: false }` and that the lock compensates the
  scrollbar's width on the body rather than reserving the gutter; `pnpm exec prettier --write
  CLAUDE.md`. Tick T044 to T051 and commit

## Phase: owner review, round 2 (2026-12-11)

The owner reviewed PR #109 at 1440 and 2560 and rejected the layout and several details. The
approved design is the canvas page «Програвач (018)», round 2, copied to `.design/`:
`Player018.dc.html` (1440×900), `Player018Mid.dc.html` (1024×768), `Player018Wide.dc.html`
(2560×1440), `PhonePlayer018.dc.html` (390×844), `Details018.dc.html` (badges, «Свій час», toasts),
`p18.css` (their styles; the round 2 rules are at its end and override the earlier ones) and
`v2.css` (the «Редизайн 2» page, for the header). Literal colours in the design map to tokens in
`frontend/src/styles/tokens.css`; never write a literal where `check-design-tokens.mjs` wants a
token. Where this phase and an earlier task or `contracts/ui.md` disagree, this phase wins, and
`contracts/ui.md` is updated to say so in the same commit.

- [x] T052 [US1] Layout as «Редизайн 2». In the expanded view at desktop widths the content is one
  centred cluster, not three columns across the screen: a grid `[controls 1fr | panel]` inside a
  centred box of `max-width` 960px at 1024, 1200px at 1440 and 1440px at 2560 (interpolate
  between with `clamp()` or container units; check 1280 and 1920 too). The cover sits above the
  title and the controls in the controls column, large: 150×225 at 1024, 220×330 at 1440, 340×510
  at 2560 (2:3, scaled from the column and the viewport height so the dock is never pushed off a
  900px or 768px screen). The chapters/notes panel is the right column. Phones keep their current
  single column apart from T057. Files: `frontend/src/player/Player.tsx`,
  `frontend/src/styles/player.css`. Screenshot 1024×768, 1440×900, 1920×1080, 2560×1440 and compare
  with the boards side by side.
- [x] T053 [US1] Backdrop with more of the cover's colour. The blurred cover behind the expanded
  view's stage uses `filter: blur(64px) brightness(0.42) saturate(1.9)` and the scrim over it
  `rgba(7, 13, 34, 0.28)` (as tokens). Only the player view, not the book hero.
  `player-contrast.spec.ts` must stay green over its white, yellow and magenta covers: if a
  sample fails, raise the scrim the least amount that passes and report the value you settled on;
  never lower a floor.
- [x] T054 [US1] «Згорнути» in three places, all doing what the top-left control does today
  (collapse, focus back to the bar's toggle per the existing rules):
  1. the top-left control stays as it is;
  2. a pill beside the playback controls, in one row with the volume control (`.p18__near` and
     `.p18__chev` in the design): chevron-down icon and the visible word «Згорнути», a visually
     hidden « програвач» so the name is «Згорнути програвач» and starts with the visible text. It
     is outlined, never filled, and it is not in the dock: «Закрити» stays in the dock, so the two
     never sit together. Where there is no volume control (touch, or `probeVolume` fails) the pill
     stands alone in that row, centred;
  3. a ghost circle of 48px at the bottom right of the view (`.p18__ghost`), where the bar's
     chevron was, chevron-down icon only, named «Згорнути програвач», translucent at rest and
     raised on hover, desktop widths only (hidden below the phone breakpoint).
  Three controls now share a name, so update `collapseButton` and friends in
  `frontend/tests/a11y/support.ts` to target the top-left one explicitly, and add a test that each
  of the three collapses the view and returns focus as the top-left one does (keyboard path) in
  `frontend/tests/a11y/player-view.spec.ts` or the spec that owns collapsing today.
- [x] T055 [US2] Reset badges: the × that resets speed and the sleep timer is a 24px circle
  (2px border in the view's surface colour) overlaid on the dock item's top-right corner, `top:
  2px; right: 2px`, absolutely positioned, so the item's icon and label do not move at all when
  it appears. Remove the 20px shift added earlier. Its hit area stays at least 24×24 (target-size
  spec). Check that an item with a badge and one without have their icons on the same line.
- [x] T056 [US2] «2 з 8» centred under the slider whatever the lengths of the times: the times row
  becomes `display: grid; grid-template-columns: 1fr auto 1fr`, elapsed left, counter centre,
  remaining `justify-self: end` (`.p18__times--grid`). Assert in a spec that the counter's centre
  is within 1px of the slider's centre with a short and a long elapsed time.
- [x] T057 [US1] Phone: swipe down to collapse. A grabber bar (36×4px, rounded, muted) at the top
  of the view on touch layouts (`PhonePlayer018.dc.html`), `aria-hidden`, purely a hint. A touch
  drag that starts in the view's top area (header, cover, title; never in the chapter list, a
  slider, a sheet or any scroller) moves the view down with the finger via `transform:
  translateY()` on the view itself, not on `.player` (see CLAUDE.md: a transform on `.player`
  breaks the fixed view); released past 25% of the view height or with a downward velocity above
  0.5px/ms it collapses as the top-left control does, otherwise it springs back. Pointer events
  with `pointerType === 'touch'` only, no library, `touch-action` set so vertical page scrolling
  inside the lists still works. Under `prefers-reduced-motion: reduce` there is no following and
  no spring: a qualifying swipe collapses at once. Screen readers use the buttons; nothing to
  announce. Test in `frontend/tests/a11y/` with a touch-enabled phone project, dispatching pointer
  events: a long drag collapses, a short one springs back, a drag starting in the chapter list does
  nothing.
- [x] T058 [US3] Notifications through Sonner. Add `sonner` to `frontend` (`CI=true pnpm --filter
  frontend add sonner`), mount one `<Toaster>` in the root layout, bottom centre, Ukrainian region
  label «Сповіщення», styled with tokens in its own stylesheet to match `.p18-toast` in
  `Details018.dc.html` (dark raised card, radius, shadow, the action as a text link in the accent
  colour with no underline, the owner set `text-decoration-line: none` on it). It must render
  above the expanded player and the bar, and never inside the page made `inert` by the view (the
  Toaster sits outside that subtree; verify a toast is reachable while the view is open). Hold
  `prefers-reduced-motion` (no slide), forced colours (a border) and contrast (axe; add a pixel or
  computed-style check if axe reports it incomplete, as the closing message's gotcha describes).
- [x] T059 [US3] Saved-book messages become toasts. In `frontend/src/library/useSavedBook.ts`
  the sentences become «Додано до бібліотеки» and «Прибрано з бібліотеки»; «Додано» carries an
  action «Відкрити» linking to the library page (in-site navigation). They show for about 4s and
  replace each other rather than stack when the toggle is pressed repeatedly. The error sentences
  also go through Sonner as error toasts that stay until dismissed. Remove the old inline
  message element and its styles; keep the toggle's own state announcement if it has one. Update
  every spec and unit test that reads the old sentences or element.
- [x] T060 [US4] The closing message becomes a toast that stays until dismissed: the sentence with
  the check icon, the action «Продовжити слухати» (or «Слухати знову з початку» for a finished
  book, T048) and Sonner's close button named «Сховати повідомлення». It still goes when the
  listener follows a link, starts a book or signs out (dismiss it programmatically from where
  `.player-closed` is cleared today), and focus after closing is unchanged by the toast. Remove
  `.player-closed` and its rules; port `player-close.spec.ts` to the toast (all its cases keep
  their meaning, including the phones' «keeps every action whole» and «no way back after
  continuing»). Update the CLAUDE.md gotcha that describes `.player-closed`.
- [x] T061 [US2] The «Крок перемотки» sheet fits its content: its width is the content's
  (`inline-size: fit-content` with the same viewport cap), not the generic sheet width, anchored
  over its dock item as now. Check the other sheets did not change.
- [x] T062 Header navigation as «Редизайн 2» (`v2.css`, `.z-nav`): each link a pill, `min-height`
  44px, `padding: 0 12px`, radius 22px, gap 8px; hover fills it with the raised surface token
  (#1a2654 in the design) and no underline; the current page has that fill plus the existing inset
  2px bottom bar in the action colour and the heading colour. Keep `:focus-visible` as a visible
  ring, keep the forced-colours rule (adjust it if the fill hides the current page there). File:
  `frontend/src/styles/shell.css`. Check 390, 1024, 1440.
- [x] T063 After T052 to T062: run the full browser suite once (`pnpm --filter frontend
  test:a11y`, restart `pnpm dev` first per CLAUDE.md), the unit tests and the CI checks (`pnpm
  format:check` fails only on `.design/`, which is expected). Screenshot the expanded view at
  390×844, 1024×768, 1440×900, 2560×1440, the bar, a dock item with a badge, the skip-step sheet,
  each toast and the header at 1440, open every screenshot and compare it with the boards; fix
  what differs. Update `contracts/ui.md` and `manual-verification.md` (add the swipe to the iOS
  and Android sections). Tick T052 to T063 and commit in coherent pieces, Conventional Commits,
  `fix(web): ...` / `feat(web): ...`.

## Phase: review of round 2

Review of `3bd2d5e..HEAD` (T052 to T063) against the boards in `.design/` and CLAUDE.md. Layout,
badges, the counter, the skip sheet and the header match the boards; the findings below are what
does not hold. Each was reproduced in a browser where it says so.

- [x] T064 [US4] Focus after the closing toast's × and Escape goes back to wherever it was before
  the toast, not to the page's heading. `frontend/src/player/Player.tsx`: `dismissNotice` and the
  `onHide` branch of `showClosingToast` call `focusMainHeading()` while focus is still inside the
  toast. Sonner's list (`onBlur` in `node_modules/sonner/dist/index.mjs`) then sees focus leave and
  focuses `lastFocusedElementRef`, the element that had focus when the toast was entered, which
  overrides ours. Reproduced: close the book, focus the last footer link, Tab into the toast, Tab to
  «Сховати повідомлення», Enter: focus ends on «Ліцензія шрифту Fixel», not on `#main h1`. The
  «Продовжити слухати» path already handles this with a `blur()` first (the effect on
  `focusBarPlay`); the × and Escape do not. The existing test (`player-close.spec.ts`, «is dismissed
  by × and by Escape») passes only because it enters the toast from the heading, so Sonner's
  refocus lands on the heading by coincidence. Do: one helper that leaves the toast and then
  focuses, used by all three paths (blur the active element when it is inside `[data-sonner-toast]`,
  then focus the target), and update the CLAUDE.md gotcha to say every path does it. Verify: extend
  that test so the toast is entered from somewhere other than the heading, once by Tab from the last
  footer link and once by Alt+T, then × by Enter and, separately, Escape; both must end on
  `#main h1`. Run `player-close.spec.ts`.
- [x] T065 [US3] A toast in the expanded view lies over the dock it came from. At desktop widths the
  view's cluster is centred and the stack is bottom centre, so «Додано до бібліотеки» covers part of
  «Збережено», the word of «Крок» and most of «Закрити» for 4s (`toast-over-view-1440.png` shows it).
  The item just pressed cannot be pressed again by its word, and a pointer resting on «Крок» or
  «Закрити» is over the toast, which holds its timer, so it does not go while the pointer stays.
  `save-toggle.spec.ts` works around it (it waits for the toast to go before axe, with a comment
  that the toast lies over the dock) instead of failing on it. Do: while the view is open, put the
  stack where it covers no control. From 60em the simplest is Sonner's own `position="top-center"`
  while `html[data-player-open]` is set (read it in `frontend/src/components/Notifications.tsx`
  with `useSyncExternalStore` over a `MutationObserver` on that attribute, or from the player's
  context), and `bottom-center` otherwise; check it clears the top left «Згорнути» and the cover at
  1024×768, 1440×900 and 2560×1440. On a phone keep it at the bottom only if it clears the dock
  (it does at 390×844, where it lies over the panel). Verify: in `save-toggle.spec.ts`, with the
  view open at 1024, 1440, 2560 and 390, press the dock's «Зберегти» and assert the toast's box
  intersects neither `.player-dock` nor `.player__near` nor `button.player__collapse`; then remove
  the «wait for the toast to go» step before the expanded axe run, so axe runs with the toast up.
  Run `save-toggle.spec.ts` and `player-close.spec.ts`.
- [x] T066 [US1] The swipe's `touch-action: none` costs more than the swipe needs, and it leaves
  state behind. `frontend/src/styles/player.css` gives `.player__collapse`, `.player__art`,
  `.player__heading` and `.player__byline` `touch-action: none`, which also forbids pinch zoom from
  those areas (a person zooming the cover or the title gets nothing) and native scrolling from them:
  reproduced at 360×640, where the view scrolls by 20px, an upward drag on the heading leaves
  `scrollTop` at 0 while one on the dock scrolls it. Once the view is scrolled the swipe is off
  (`scrollTop > 0` in `useSwipeToCollapse.ts`) and those areas still cannot scroll it back, so they
  are dead to a finger. In `frontend/src/player/useSwipeToCollapse.ts`, `onDown` writes
  `transition: none` inline even for a tap and nothing ever clears it (reproduced: the view keeps
  `style="transition: none;"`), which will silently cancel any transition 019 puts on the view; and
  the spring's `setTimeout(settle, 220)` is never cleared, so a second drag started within 220ms is
  reset mid-drag by the first one's timer. Do: `touch-action: pan-down pinch-zoom` on those four
  (MDN: `pan-down` is a finger moving up, so a finger moving down is still left to the script), and
  only while the scroller is at its top: toggle a `data-scrolled` attribute on `.player__view` from
  a passive `scroll` listener on the scroller and scope the rule with
  `.player__view:not([data-scrolled])`. `settle()` sets `transition` and `transform` to `''`; keep
  the spring's timer id and clear it in `onDown` and in the effect's cleanup. Verify, in
  `player-swipe.spec.ts`: at 360×640 an upward drag starting on the heading scrolls the scroller;
  a two finger touch on the cover (two `touchPoints`) moving down does not fold the view; after a
  tap on the cover `.player__view` has no `style` attribute; two short drags 100ms apart both spring
  back with the view at `transform: none`. The existing swipe tests still pass.
- [x] T067 [US1] More of the cover's colour behind the expanded view, without lowering a floor (the
  owner's question on T053). Today the stage is one flat box at `--player-scrim` 52% with a soft
  edge, and the yellow cover's slider (`--action` over a bright yellow backdrop) is what forced it
  up from the design's 28%. Only the slider and the muted text need a dark ground; the transport
  icons and the play disc are near white and clear 3:1 over every fixture cover at 28%. So make the
  shade strong only under what needs it, and light everywhere else in the stage:
  1. `frontend/src/styles/tokens.css`: `--player-scrim` back to the design's `rgb(7 13 34 / 28%)`,
     and a new `--player-scrim-text` (start at `rgb(7 13 34 / 72%)`) for a local shade.
  2. `frontend/src/styles/player.css`: the stage keeps `--player-scrim` as now. The rows that carry
     text or a slider get the local shade, drawn as a soft plate that fades rather than a box:
     `.player__heading`, `.player__byline`, `.player__status--view`, `.player__position` (the slider
     and `.player__times`) and `.volume--view` (its slider and percentage), each with
     `background-color: var(--player-scrim-text)`, a radius and
     `box-shadow: 0 0 var(--space-3) var(--space-2) var(--player-scrim-text)`. The transport row and
     the outlined «Згорнути» pill stay on the light stage shade. No `background-image` and no
     `z-index: -1` on these (the axe gotchas in CLAUDE.md), and nothing on `.player` itself.
  3. Lower `--player-scrim-text` to the least value at which `player-contrast.spec.ts` passes all
     six runs (three covers, desktop and phone) with at least 0.05 to spare on every pair, and write
     the measured worst margins into the token's comment as the current one does. If the slider
     still binds above 80%, give `.player__position` alone the stronger value and keep the rest
     lower; never lower a floor and never shrink what the spec measures.
  4. Prove the colour: add to `player-contrast.spec.ts` a second bare patch inside the stage, at
     the transport row's height midway between the stage's left edge and the previous-chapter
     button, which must keep the fixture's hue (the same channel rules as the outer patch) and be
     at least a fixed share of the outer patch's luminance. Measure the share at today's 52% and at
     the new values, and set the floor between them so that it fails at 52%; record both figures
     in the spec's comment.
  Verify: `player-contrast.spec.ts` green; screenshot the view at 1440×900 and 390×844 with the
  real cover and with the yellow fixture, before and after, and look at them side by side with
  `Player018.dc.html`: colour must show between the rows of the stage and the rows must not read
  as separate boxes. Run `player-layout.spec.ts` and `contrast.spec.ts` for the axe incompletes.
- [x] T068 Leftovers of the old layout. `frontend/src/styles/tokens.css` still defines
  `--player-panel` and `--player-panel-wide`, which nothing reads since the three-column rules went
  (T052); remove them. The cover's `sizes` in `frontend/src/player/Player.tsx`
  (`(min-width: 80em) 28rem, 16.5rem`) describes the old cover; it is now `--player-cluster-art`
  wide (150px at 1024, 220px at 1440, 340px at 2560), so the browser fetches a larger source than
  it draws at every desktop width. Write `sizes` from the same two lines as the token
  (`(min-width: 60em) min(16.83vw - 1.39rem, 10.71vw + 4.11rem), 16.5rem`, or what the phone
  cover's real width is), and check with `currentSrc` at 1024, 1440 and 2560 that the chosen source
  is the smallest that covers the drawn width at DPR 1 and 2. Verify: `node
  frontend/scripts/check-design-tokens.mjs` passes and `pnpm build` passes.
- [x] T069 After T064 to T068: restart `pnpm dev` (CLAUDE.md: wait for the API, then warm the web
  server), run `player-close`, `save-toggle`, `player-swipe`, `player-contrast`, `player-layout`,
  `player-one-screen`, `contrast` and `target-size` specs, then the full browser suite once
  (`pnpm --filter frontend test:a11y`), the unit tests and the CI checks (`pnpm format:check`
  fails only on `.design/`, which is expected). Screenshot the expanded view at 390×844, 1024×768,
  1440×900 and 2560×1440 with a saved toast up, and open each. Update `contracts/ui.md` for the
  toast's place in the view and the local shade, and the CLAUDE.md gotcha for T064. Tick T064 to
  T068 and commit in coherent pieces, Conventional Commits, `fix(web): ...`.
