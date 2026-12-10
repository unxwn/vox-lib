# Tasks: Volume on Computers, and Closing the Current Book

**Input**: spec.md (with the clarifications of 2026-12-10), plan.md, research.md (R1 to R12),
data-model.md, contracts/ui.md, quickstart.md.

**Format**: `- [ ] T### [P?] [Story] Description with file path`. [P] means it can run in parallel
with the other [P] tasks of its phase (different files, no unfinished dependency). Tests are written
before the code they test and must be seen to fail first.

**Order**: Phase 1, then US1, then US2, then Polish. US1 and US2 are independent in behaviour but
both edit `PlayerProvider.tsx`, `Player.tsx` and `player.css`, so one agent does them in this
order.

**Rules for every task**: read CLAUDE.md's Gotchas before touching the player or a Playwright spec.
Ukrainian UI strings exactly as contracts/ui.md writes them. No colour literal outside
`frontend/src/styles/tokens.css`. No em dashes or double hyphens in prose or comments. Match the
existing comment style (why, not what; doc comments that cite the spec, as `FR-0xx` of 015). Pure
modules under `frontend/src/player/` that a unit test imports use `.ts` sibling imports, no React,
no enums, no parameter properties. Run a subset of specs with
`pnpm --filter frontend exec playwright test <files>`, never `test:a11y -- <files>`. After a
stylesheet change, restart `pnpm dev` before a Playwright run (the `critical.css` cache): kill by
PID, check port 5080 and 5173 are free, start detached, wait for `curl -s localhost:5080/health`,
then one visit to `http://localhost:5173/`.

## Phase 1: Setup

- [x] T001 Read `CLAUDE.md` (Gotchas in full), `.specify/memory/constitution.md`, and in
  `specs/015-player-volume-close/`: spec.md, research.md, data-model.md, contracts/ui.md. Read
  `frontend/src/player/PlayerProvider.tsx` (`restoreVolume`, `stepFade`, `interrupt`, `clear`,
  `switchTo`, the element events effect, the context value) and `frontend/src/player/Player.tsx`
  whole. Confirm `curl -s localhost:5080/health` answers and `http://localhost:5173/` serves; if
  not, start `pnpm dev` as the rules above say
- [x] T002 Baseline: run `pnpm --filter frontend exec playwright test tests/a11y/player-controls.spec.ts
  tests/a11y/player-layout.spec.ts tests/a11y/player-sleep-timer.spec.ts` and note any failure that
  exists before this feature (docs/BACKLOG.md lists known flaky ones), so it is not mistaken for a
  regression later

## Phase 2: Foundational

None: the stories share no new code.

---

## Phase 3: User Story 1, change the volume on a computer (Priority: P1)

**Goal**: a speaker button and a slider in a group «Гучність», in the bar from 60em and in a row of
the expanded view, on a hovering fine pointer whose browser honours volume writes; remembered on the
device; the sleep timer fades from it (FR-001 to FR-012).

**Independent test**: the slider by mouse and keys, mute and unmute, reload keeps it; no control on a
touch context or where volume writes are ignored; the fade gives back the chosen volume (spec US1).

### Tests first

- [x] T003 [P] [US1] Create `frontend/tests/unit/volume.test.ts` modelled on
  `frontend/tests/unit/playbackRate.test.ts` (same `node:test` imports, the same `useStorage`
  stand-in and `afterEach`), importing from `../../src/player/volume.ts`. Cases:
  `DEFAULT_VOLUME` is `{ level: 100, muted: false }`;
  `sliderValue` ({60,false} → 60, {60,true} → 0);
  `fromSlider` ({60,false}, 40 → {40,false}; {60,false}, 0 → {60,true}; {60,true}, 5 → {5,false};
  {60,false}, 43 → {45,false}; {60,false}, 120 → {100,false}; {60,false}, -5 → {60,true});
  `toggleMute` both ways;
  `gainOf` ({60,false} → 0.6, {60,true} → 0, {100,false} → 1);
  `muteActionName` ({60,false} → «Вимкнути звук», {60,true} → «Увімкнути звук»);
  `percentInWords` (0 → «0 відсотків», 1 → «1 відсоток», 2 → «2 відсотки», 5 → «5 відсотків», 11 →
  «11 відсотків», 21 → «21 відсоток», 100 → «100 відсотків»);
  `percentLabel(60)` → «60%»;
  `readVolume` (nothing stored → default; `{"level":40,"muted":true}` → that; `{"level":0,
  "muted":false}`, `{"level":42,"muted":false}`, `{"level":105,"muted":false}`, `{"level":"40",
  "muted":false}`, `{"level":40}`, `not json` → default; a throwing `getItem` → default);
  `writeVolume({40,true})` stores exactly `{"level":40,"muted":true}` under `voxlib.volume`, and a
  throwing `setItem` does not throw;
  `probeVolume` with a plain object `{ volume: 1 }` → true and its `volume` is 1 again afterwards;
  with an object whose `volume` getter always returns 1 and setter ignores → false; with a setter
  that throws → false.
  Run `pnpm --filter frontend test:unit`: it fails (no module)
- [x] T004 [P] [US1] Create `frontend/tests/a11y/player-volume.spec.ts`. Serial, one signed-in session
  for the file exactly as `player-sleep-timer.spec.ts` does (`STATE =
  'test-results/player-volume-state.json'`, `beforeAll` with `signIn`, `test.use({ storageState:
  STATE })`); each test's fresh context starts with no `voxlib.volume`, and a reload inside a test
  keeps it. Constants `REGION = 'section[aria-label="Програвач"]'`, `BOOK_PATH = \`/books/${BOOK}\``.
  Helper `start(page)`: `goto(BOOK_PATH)`, `waitForHydration`, wait for
  `.session-menu__slot[data-session="signedIn"]` attached, click
  `page.getByRole('main').locator('.listen__button')`, poll
  `document.querySelector('audio').paused` to be false, then `collapsePlayer(page)` (014 opens the
  view). Helper `volumes(page)`: `[...document.querySelectorAll('audio')].map(a => a.volume)` (the
  book's element first, the note preview's second). Helper `group(scope)`:
  `scope.getByRole('group', { name: 'Гучність', exact: true })`. Tests, at 1440 × 900 unless said:
  (a) «sits in the bar between the clock and the speed, named as the contract gives it»: in
  `.player__bar` one group; inside it, in order, a button named «Вимкнути звук» and a slider named
  «Рівень гучності» with `aria-valuenow` 100 and `aria-valuetext` «100 відсотків»; by
  `compareDocumentPosition`, `.player__clock` comes before the group and the group before
  `.player__rate`; `.volume__bubble` is not visible; after `slider.focus()` it is visible with text
  «100%»; after Tab away it is hidden again;
  (b) «keys move it by five, Home and End reach the ends»: focus the slider, ArrowLeft twice →
  `aria-valuetext` «90 відсотків» and `volumes` both 0.9 (`toBeCloseTo(0.9, 2)`); Home → 0, the
  group has `data-muted`, the button is named «Увімкнути звук», `volumes` both 0; End → 100, no
  `data-muted`, «Вимкнути звук»;
  (c) «mutes and gives back the level»: reach 60 (focus the slider, End, ArrowLeft × 8), press the
  button → `volumes` 0, slider `aria-valuenow` 0, name «Увімкнути звук»; press again → 0.6, slider
  60, «Вимкнути звук»; then Home on the slider and the button → 60 again (the last level above 0);
  (d) «moving the slider while muted unmutes at its value»: at 60, mute, focus the slider, ArrowRight
  → `aria-valuenow` 5, no `data-muted`, `volumes` 0.05;
  (e) «is remembered on this device»: reach 40, reload, `start(page)` again: slider 40, `volumes`
  0.4, and `localStorage.getItem('voxlib.volume')` is `{"level":40,"muted":false}`; mute, reload,
  start: slider 0, «Увімкнути звук», `volumes` 0;
  (f) «is never drawn twice»: `expandPlayer(page)`; the bar has no group; the view (the element the
  toggle's `aria-controls` names) has exactly one, with `.volume__value` showing «100%», after
  `.player__transport--large` and before `.player-dock` in document order; the page has exactly one
  slider named «Рівень гучності»; `collapsePlayer`, and the bar has it again;
  (g) «needs room in the bar»: at 959 × 800 the bar has no group (and `.player__bar
  .player__roomy-only` computes `display: none`), the view has it; at 960 × 800 the bar has it,
  `.player__titles` is at least 160 px wide, and `document.documentElement.scrollWidth <=
  innerWidth`; at 1024 × 768 the same;
  (h) «is absent on a touch device, and leaves the volume full»: a new context
  `browser.newContext({ storageState: STATE, hasTouch: true, isMobile: true, viewport: { width: 1024,
  height: 768 } })` with an init script that sets `voxlib.volume` to `{"level":30,"muted":true}`;
  `start`; no group in the page, `expandPlayer`, still none; `volumes` both 1;
  (i) «is absent where volume writes are ignored (an iPad with a trackpad)»: an init script
  (before `goto`) that defines `HTMLMediaElement.prototype.volume` with `configurable: true`, a
  getter returning 1 and a setter that ignores the value, as the FR-023 test in
  `player-sleep-timer.spec.ts` does; `start`; no group in the bar; `expandPlayer`; none in the view;
  (j) «touches no key outside its own controls»: at 60, focus `body`
  (`page.evaluate(() => (document.activeElement as HTMLElement)?.blur())`), press ArrowUp,
  ArrowDown, `m` and `M`: `volumes` still 0.6 and the slider still 60;
  (k) «passes axe, keeps its targets, and its contrast is measured», at 1440 × 900 and 1024 × 768
  (bar and view) and at 390 × 844 (view only, the bar has no room): with the bar's slider focused
  (bubble shown) and, separately, with the view expanded: `new AxeBuilder({ page }).withTags(['wcag2a',
  'wcag2aa', 'wcag21aa', 'wcag22aa'])` has no violations, and the `color-contrast` incompletes,
  passed through `uncheckedContrast(page, incomplete)` from `pages.ts` for the view (the book hero
  rule) and with the player-layout exemptions for the bar, are empty; the button's box is at least
  44 × 44 and the slider's at least 44 tall, in both variants;
  (l) «goes for the visit once a write is ignored» (FR-002): an init script that wraps
  `HTMLMediaElement.prototype.volume` so writes are honoured until `window.__ignoreVolume` is true
  and ignored after (getter returns the last honoured value); `start`, the bar has the group; set
  `window.__ignoreVolume = true`, focus the slider and press ArrowLeft: the group is gone from the
  bar, `expandPlayer`, and it is not in the view either.
  Run it: it fails
- [x] T005 [P] [US1] In `frontend/tests/a11y/player-sleep-timer.spec.ts`, after the test «fades the
  same with reduced motion asked for (FR-020)», add two tests using the file's helpers
  (`page.clock.install()` before navigation, `playUnderFrozenClock`, `choose`, `runUntilLeft`,
  `runFor`, `audio`, `volume`, `pill`, `recordAnnouncements`, `OFF`), each with an init script
  added before `playUnderFrozenClock` that sets `localStorage['voxlib.volume']` to
  `{"level":50,"muted":false}`:
  (a) «fades from the chosen volume and gives exactly it back (015 FR-011)»: `choose(page, '15
  хв')`; before the fade `volume` is 0.5; `runUntilLeft(page, 5)` → `volume` `toBeCloseTo(0.125,
  2)` (the existing test's 0.25 at full volume, halved); run on until playback stops, as the
  existing fade test does → `volume` is exactly 0.5; play again → still 0.5;
  (b) «a volume change during the fade ends the timer, and the new volume stands (015 FR-011)»:
  `choose(page, '15 хв')`, `runUntilLeft(page, 5)`, then in the expanded view (the helper expanded
  it) focus the slider named «Рівень гучності» and press ArrowRight → `volume` is 0.55, `pill` is
  named «Таймер сну: вимкнено», `said()` equals `[OFF]`; `runFor(page, 60_000)` → still playing at
  0.55.
  Run them: they fail
- [x] T006 [P] [US1] In `frontend/tests/a11y/player-controls.spec.ts`, test «names every control as
  the contract gives it, each once, in both states»: replace
  `await expect(region.getByRole('slider')).toHaveCount(0)` with
  `await expect(region.getByRole('slider', { name: 'Позиція в розділі' })).toHaveCount(0)` and,
  after it, assert the bar holds the group «Гучність» with a button «Вимкнути звук» and a slider
  «Рівень гучності» (this test runs at the default 1280 wide, where the bar has room, 015 FR-008).
  At the end, where it asserts the expanded bar, add that the bar has no group «Гучність» and the
  view has one. Keep a comment naming 015 FR-008. Run it: it fails

### Implementation

- [x] T007 [US1] Create `frontend/src/player/volume.ts` (data-model.md section 1, research R2, R3):
  `VolumeChoice`, `DEFAULT_VOLUME`, `VOLUME_STEP`, `sliderValue`, `fromSlider`, `toggleMute`,
  `gainOf`, `muteActionName`, `percentInWords` (using `formFor` imported from `./timeInWords.ts` with
  forms `['відсоток', 'відсотки', 'відсотків']`), `percentLabel`, `parseVolume`, `readVolume`,
  `writeVolume` (key `voxlib.volume`, every access in `try`/`catch`, as `playbackRate.ts`), and
  `probeVolume(element: { volume: number }): boolean`. A module doc comment in the style of
  `playbackRate.ts`: why the level is never 0, why per device, why the probe (iOS and iPadOS accept
  the write and read back 1). T003 passes
- [x] T008 [P] [US1] Add `VolumeIcon` and `VolumeMutedIcon` to `frontend/src/components/icons.tsx`
  after `PlusIcon`, as `StrokeIconProps` icons whose paths are copied verbatim from contracts/ui.md
  section 4, each with a one-line doc comment naming Lucide's icon and 015 contracts/ui.md as the
  source
- [x] T009 [US1] In `frontend/src/player/PlayerProvider.tsx` (research R1, R3, R4; data-model.md
  section 2):
  1. Beside `SleepTimerStore`, export `VolumeView = { choice: VolumeChoice; offered: boolean }`,
     `VolumeSource` (`read`, `subscribe`) and a `VolumeStore` class holding `choice`,
     `finePointer`, `honoured` (start `false`, `false`, `true`), notifying only when `read()`'s
     object changes; `offered` is `finePointer && honoured`. One instance per provider
     (`useState(() => new VolumeStore())`).
  2. `chosenGain()`: `volume.read().offered ? gainOf(choice) : 1`.
  3. `applyVolume()` (`useCallback`): for `audioRef.current` and `previewRef.current`, if the
     element's `volume` differs from `chosenGain()` by more than 0.001, write it; then, when the
     control is offered, read the book element back and, if it differs by more than 0.01, set
     `honoured` false in the store (writes not honoured, R1). Skipping equal writes keeps the FR-023
     test's write count of 2.
  4. After hydration, in one effect: `volume.setHonoured(probeVolume(document.createElement('audio')))`
     and `volume.setChoice(readVolume())`. In another: push `useFinePointer()`'s value into the store
     on every change (`import { useFinePointer } from '../useFinePointer'`). Subscribe an effect to
     the store that calls `applyVolume()` whenever `offered` or the choice changes (including going
     from offered to not, which writes 1).
  5. `setVolume(value: number)`: `interrupt()`, then `const next = fromSlider(choice, value)`,
     `volume.setChoice(next)`, `writeVolume(next)`, `applyVolume()`. `toggleMute()`: the same with
     `toggleMute(choice)`.
  6. `stepFade`: `const before = fade.current?.before ?? chosenGain()`; in the refusal branch also
     set `honoured` false. Update its doc comment: the site sets the volume nowhere else but here
     and `applyVolume`.
  7. `restoreVolume`: when `fade.current !== null`, write `chosenGain()` (not `before`). Update its
     doc comment (015 FR-011).
  8. Context: add `volume: VolumeSource`, `setVolume`, `toggleMute` to `PlayerContextValue`, with doc
     comments, and to the value object.
  Nothing else in the timer changes
- [x] T010 [US1] In `frontend/src/player/usePlayer.ts` add `useVolume(): VolumeView`, as
  `useSleepTimer` is written
- [x] T011 [US1] Create `frontend/src/player/VolumeControl.tsx` (research R5, contracts/ui.md section
  1): `export function VolumeControl({ variant }: { variant: 'bar' | 'view' })`; returns null unless
  `useVolume().offered`. Renders `<div role="group" aria-label="Гучність" className={\`volume
  volume--${variant}\${variant === 'bar' ? ' player__roomy-only' : ''}\`} data-muted={value === 0 ?
  '' : undefined} style={{ '--volume-fraction': value / 100 }}>` with: the button
  (`type="button"`, `className="player__button volume__mute"`, `aria-label={muteActionName(choice)}`,
  `onClick={toggleMute}`, icon `VolumeMutedIcon` when `value === 0` else `VolumeIcon`, size 22 in the
  bar and 24 in the view, `className="player__icon"`); the input (`type="range"`,
  `className="volume__slider"`, `min={0} max={100} step={5} value={value}`, `aria-label="Рівень
  гучності"`, `aria-valuetext={percentInWords(value)}`, `onChange={(event) =>
  setVolume(Number(event.currentTarget.value))}`), wrapped with, in the bar only, `<span
  className="volume__bubble" aria-hidden="true">{percentLabel(value)}</span>` after it, in one
  `<span className="volume__track">` (the bubble is positioned against the track, not the group);
  and in the view, after the track, `<span className="volume__value"
  aria-hidden="true">{percentLabel(value)}</span>`. `value` is
  `sliderValue(choice)`. The inline custom property needs a cast to `React.CSSProperties`. A doc
  comment: where each variant sits and why, the name being the action (no `aria-pressed`, as
  play and pause), why the slider is «Рівень гучності» and not «Гучність», why the percent is
  aria-hidden, no shortcuts (FR-012)
- [x] T012 [US1] In `frontend/src/player/Player.tsx`: import `VolumeControl`; in `.player__aside`,
  inside the `!expanded` fragment, render `<VolumeControl variant="bar" />` between `<BarClock />`
  and `<SpeedControl variant="bar" />`; in the view's `.player__panel`, render `<VolumeControl
  variant="view" />` right after the `.player__transport--large` div and before the
  `.player-dock` div. Add a sentence to the component's doc comment under "No control exists twice":
  the volume is in the bar from 60em while the view is closed, and in the view otherwise
- [x] T013 [US1] Styles in `frontend/src/styles/player.css`, a new section `/* --- Volume (015)
  --- */` after the speed pill's: `.volume` (inline-flex, `align-items: center`, `gap:
  var(--space-2)`, `position: relative`); `.volume__slider` (`accent-color: var(--action)`,
  `min-height: var(--target-min)`, `margin: 0`); `.volume--bar .volume__slider { width: 6rem; }`;
  `.volume__bubble` and its `.volume__slider:focus + .volume__bubble { visibility: visible; }` as
  contracts/ui.md section 1 gives them (`visibility: hidden` at rest, `left: calc(0.5rem +
  (100% - 1rem) * var(--volume-fraction))`, where 0.5rem is half the native thumb, so it sits over
  the thumb at both ends); `.volume__track` (`position: relative`, `display: inline-flex`);
  `.volume--view` (`display: flex`, `width: 100%`, `max-width: 24rem`, centred) with
  `.volume--view .volume__track { flex: 1; min-width: 0; }`, `.volume--view .volume__slider {
  width: 100%; }` and `.volume__value` (`min-width:
  3.5em`, `text-align: end`, `color: var(--text-muted)`, `font-size: var(--text-sm)`,
  `font-variant-numeric: tabular-nums`); `@media (max-width: 59.99em) { .player__bar
  .player__roomy-only { display: none; } }` with a comment pointing to research R6;
  `@media (forced-colors: active) { .volume__bubble { border-color: CanvasText; } }`. Tokens only.
  Restart `pnpm dev`
- [x] T014 [US1] Run `pnpm --filter frontend test:unit`, then `pnpm --filter frontend exec
  playwright test tests/a11y/player-volume.spec.ts tests/a11y/player-sleep-timer.spec.ts
  tests/a11y/player-controls.spec.ts tests/a11y/player-layout.spec.ts
  tests/a11y/target-size.spec.ts`; fix until green (a failure T002 recorded as existing is not this
  feature's). If axe reports the bar's bubble as `incomplete` (`shortTextContent` or `bgOverlap`),
  draw its text as generated content (`data-value` and `::after`, as the timer pill does), and in
  T004 (k) measure the bubble's text and background from computed style against 4.5:1 instead;
  never widen an exemption. Then `pnpm format:check && pnpm lint && pnpm build`. Commit
  `feat(web): a volume control in the player on computers`

**Checkpoint**: US1 complete and shippable alone.

---

## Phase 4: User Story 2, close the current book (Priority: P2)

**Goal**: «Закрити» at the end of the dock stops, saves, unloads and removes the player, moves focus
to the page's heading, says and shows the closing, and the closed place is what is offered for the
rest of the visit (FR-013 to FR-020).

**Independent test**: close from the view at 1440 and 390; focus, announcement and message; the book
page and the continue card resume from the closed place; nothing remembered after a reload (spec
US2).

### Tests first

- [x] T015 [US2] Create `frontend/tests/a11y/player-close.spec.ts`, serial, one signed-in session
  (`STATE = 'test-results/player-close-state.json'`, as T004). Constants: `REGION`, `BOOK_PATH`,
  `GRANT = /\/api\/books\/[^/]+\/chapters\/\d+\/recording$/`, `SESSION =
  /\/api\/account\/session$/`, `POSITION_PATH = \`/api/account/listening-positions/${BOOK}\``,
  `TITLE = 'Стратегія і тактика лідерства'`. Helpers: `start(page)` (as T004 but leaving the view
  open, which «Слухати» opened); `playTo(page, seconds)`
  (`document.querySelector('audio').currentTime = seconds`, then poll until `currentTime >=
  seconds`); `closeItem(page)` = the view's `getByRole('group', { name: 'Дії програвача'
  }).getByRole('button', { name: 'Закрити книжку', exact: true })`; `recordAnnouncements(page)`
  copied from `player-sleep-timer.spec.ts` (the region is `body > [role="status"]`); `inSite(page,
  path)` navigating with `__reactRouterDataRouter.navigate` as `player-layout.spec.ts` does
  (a `goto` would reload and end the visit). Tests:
  (a) at 1440 × 900 and again at 390 × 844, «closes from the last item of the row, with no
  question, and the player goes»: `start`; the dock's last button is `closeItem`, its text
  «Закрити», with no `aria-pressed` and no `aria-haspopup`; click it; `page.locator(REGION)` has
  count 0; `page.getByRole('dialog')` count 0; the book element is paused and has no `src`
  attribute; `navigator.mediaSession.metadata` is null;
  (b) «moves focus to the page heading, and says and shows where the book was left»: `start`,
  `playTo(page, 65)`, `recordAnnouncements`, click `closeItem` while it plays; the said texts are
  one, matching `/^Книжку закрито\. Місце збережено: Вступ, 1:0[5-7]\.$/`; `.player-closed` is
  visible with the same text; `document.activeElement` is `#main h1` and that `h1` has `tabindex="-1"`; the message's
  box does not intersect the `h1`'s; within 8 s (`expect(...).toHaveCount(0, { timeout: 8000 })`)
  the message is gone, and it was still there at 5 s;
  (c) «offers the closed place at once, even before the save arrives»: `page.route` the `PUT` to
  `POSITION_PATH` to wait 3000 ms and then `route.continue()`; `start`, `playTo(page, 65)`, press
  the view's «Пауза» (so the place is exact), close;
  immediately the first listening button (`main .listen__button`) has text «Продовжити: Вступ, 1
  хвилина 5 секунд» (`expectListenName` from `support.ts` with `TITLE`); after the route resolves,
  `page.request.get(POSITION_PATH)` answers `chapterPosition` 1 and `offsetSeconds` 65 (±1);
  press the button: playback resumes with `currentTime >= 64`, and the full player opens (014);
  (d) «the continue card on the front page continues from it»: `start`, `playTo(page, 125)`, press
  the view's «Пауза», close,
  `inSite(page, '/')`; the «Продовжити слухати» card for the book has a button named «Продовжити
  «Стратегія і тактика лідерства»: Вступ, 2 хвилини 5 секунд»; press it: the region appears with
  `aria-expanded="false"` on its toggle (a card does not open the view, 014 FR-008) and
  `currentTime >= 124`;
  (e) «ends the sleep timer and the way back»: `start`; choose «15 хв» from the dock's
  «Таймер сну: вимкнено» item (sheet «Таймер сну», radio «15 хв»); press another chapter in the
  view's chapter list so `.way-back` appears; close; `start` again: the dock's timer item is named
  «Таймер сну: вимкнено» and `.way-back` has count 0;
  (f) «closes the same when the session has ended, and says only that»: as `player.spec.ts`
  «signing in again from the bar…» does, route `GRANT` to 401 and `SESSION` `GET` to
  `{ signedIn: false, email: null, isVerifiedBeneficiary: false }` before pressing «Слухати»; wait
  for «Сеанс завершився. Увійдіть, щоб слухати далі.» in the region; `expandPlayer(page)`; the dock
  has 5 buttons and the last is `closeItem`; count `PUT` requests to `POSITION_PATH` from here;
  close; said texts equal `['Книжку закрито.']`, the message says «Книжку закрито.», and no `PUT`
  was sent;
  (g) «keeps every action whole on a phone»: at 390 × 844 and 320 × 640, `start`; the dock's six
  `.dock-item`s lie on two distinct `top`s with three on each, equal widths within 1.5 px, each
  `.dock-item__word` with `scrollWidth <= clientWidth`, each at least 44 tall;
  (h) «passes axe with the message on screen, and keeps it clear of what has focus», at 1440 × 900,
  1024 × 768 and 390 × 844: close, then
  `AxeBuilder` with the wcag tags: no violations and no `color-contrast` incompletes (pass them
  through `uncheckedContrast` from `pages.ts`, the book hero's allowance); then press `End`
  (scroll to the bottom) and Tab to the last link of the footer: its box does not intersect the
  message's, and `getComputedStyle(document.body).paddingBottom` is at least the message's height;
  (i) «appears without motion when motion is reduced»: `page.emulateMedia({ reducedMotion: 'reduce'
  })` before closing; `.player-closed` has `getAnimations().length === 0`; without it, 1 while it
  fades in (or `animationName` is not `none`);
  (j) «remembers nothing after a reload»: close, `page.reload()`, `waitForHydration`: no region, no
  `.player-closed`, and the first listening button reads «Продовжити: …» from the server;
  (k) «closes while the recording is still loading, keeping the place it was to start from»:
  `start`, `playTo(page, 65)`, press the view's «Пауза», poll `page.request.get(POSITION_PATH)`
  until `offsetSeconds` is 65 (±1); `page.reload()`, `waitForHydration`; route `GRANT` to wait 3000
  ms and then continue; press «Продовжити: Вступ, 1 хвилина 5 секунд» (the view opens); press
  `closeItem` at once, before the grant answers: the said text is «Книжку закрито. Місце
  збережено: Вступ, 1:05.» and the server's `offsetSeconds` is still 65 (±1).
  (l) «the catalogue card's badge continues from it» (T021): `start`, `playTo(page, 65)`, press the
  view's «Пауза», close, `inSite(page, '/books')`; hover the book's card (the badge reads its
  continue word); press its badge: playback resumes with `currentTime >= 64`.
  Run it: it fails
- [x] T016 [P] [US2] In `frontend/tests/a11y/player-controls.spec.ts`, test «names every control as
  the contract gives it, each once, in both states»: the dock has 6 buttons, texts `['1×',
  'Таймер', 'Нотатка', 'Зберегти', 'Крок', 'Закрити']`, names with «Закрити книжку» added last;
  replace `actions.getByRole('button').last()` named `/^Крок перемотки/` by `.nth(4)`; add that
  `.last()` is named «Закрити книжку» and has neither `aria-haspopup` nor `aria-pressed`. Grep the
  file for any other `toHaveCount(5)` on the dock and update it the same way. Run it: it fails
- [x] T017 [P] [US2] In `frontend/tests/a11y/player-layout.spec.ts`: in «fits 320 pixels without
  scrolling sideways on …», `expect(items.length).toBe(5)` becomes 6. Rewrite the SC-001 loop «keeps
  the dock to one row of equal items, none overflowing, at ${width} pixels» as «keeps the dock to
  equal items with whole words, one row from 40em and rows of three below, at ${width} pixels»
  (015 clarification 1): `dock.count` 6; at 768 and 1440 `tops` 1; at 320 and 390 `tops` 2 and
  three items per top; `heights` 1; equal widths within 1.5 px; `clipped` empty; in viewport. Run it
  twice per width: once with the timer's longest word (as now) and once with the book saved (press
  the dock's «Зберегти в мою бібліотеку», wait for the name «Збережено в моїй бібліотеці», measure,
  press it again to unsave, so later tests in the serial file still see «Зберегти»). Run it: it
  fails

### Implementation

- [x] T018 [US2] In `frontend/src/player/PlayerProvider.tsx` (research R8, R9; data-model.md section
  3):
  1. `ANNOUNCEMENTS.closed: (chapter: string, time: string) => \`Книжку закрито. Місце збережено:
     ${chapter}, ${time}.\`` and `ANNOUNCEMENTS.closedUnsaved: 'Книжку закрито.'`; import `clockTime`
     from `./timeInWords`.
  2. `const closedPlaces = useRef(new Map<string, ListeningPosition>())` (type from
     `../api/listening`), and `closedPlace = useCallback((slug) => closedPlaces.current.get(slug) ??
     null, [])`.
  3. Extract `unload()` from `clear()`: everything `clear()` does except `sync.forget()`,
     `recordNow((owner) => history.forget(owner))`, and the last three lines that silence the live
     region. `clear()` becomes: `sync.forget()`, the history forget, `closedPlaces.current.clear()`,
     `unload()`, then the three silencing lines. Its behaviour must not change (the sign-out specs
     prove it).
  4. `close()` (`useCallback`, returns `{ text: string } | null`) with research R8's eight steps in
     order; the closed place is `{ chapterPosition, offsetSeconds, finished: finished.current,
     updatedAt: new Date().toISOString(), deviceId: null }`, set only when `accountRef.current !==
     null`; the chapter title from `titleOf(loaded)` read before `unload()`. Doc comment: what it
     does, why it records the pause and saves itself (the element's events find nothing loaded),
     why `keepalive`, why the text differs without an account.
  5. In `switchTo`, right after computing `newBook`, `closedPlaces.current.delete(target.book.slug)`
     (played again, FR-017).
  6. Context: `close`, `closedPlace` with doc comments, and in the value object.
- [x] T019 [P] [US2] In `frontend/src/catalogue/useSavedPosition.ts`, `useSavedPosition`: `const
  closed = player.closedPlace(book.slug)`; `reads` also requires `closed === null`; before the
  `if (!reads)` return, when `closed !== null` and the session is signed in and the book is not
  loaded here, return `{ status: 'ready', position: closed, read: async () => ({ ok: true, value:
  closed }) }` (the `read` callback likewise returns it). Extend the doc comment with 015 FR-017
- [x] T020 [P] [US2] In `frontend/src/library/ContinueCard.tsx`: `const position =
  player.closedPlace(book.slug) ?? entry.position` (rename the destructured one to `entry.position`
  use), used for `saved`, the name, `listenKind` and `listen`. One comment line naming 015 FR-017
- [x] T021 [P] [US2] In `frontend/src/components/BookCard.tsx`, `useBadgeAction`: `const closed =
  player.closedPlace(book.slug)`; `position` is `signedIn ? (closed ?? (heard?.slug === book.slug ?
  heard.position : null)) : null`; `warm()` skips the read when `closed !== null`; `pressListen()`
  uses `{ ok: true, value: closed }` in place of `listeningPosition(book.slug)` when `closed !==
  null`. One comment line naming 015 FR-017
- [x] T022 [US2] In `frontend/src/player/Player.tsx` (research R10, contracts/ui.md sections 2 and
  3):
  1. Generalise `useKeepContentAboveTheBar`: `room` becomes `${window.innerHeight -
     element.getBoundingClientRect().top}px` while the element is `position: fixed` (for the bar,
     whose bottom is 0, that is its height as before); update its doc comment to cover the closing
     message.
  2. State `const [notice, setNotice] = useState<{ text: string; key: number } | null>(null)`, a ref
     `noticeRef`, and a ref `focusPage = useRef(false)`. During render, `if (book !== null &&
     notice !== null) setNotice(null)`.
  3. `function closeBook()`: `returnFocus.current = null`, `focusHeading.current = false`, `const
     outcome = player.close()`, return if null, `focusPage.current = true`, `setNotice({ text:
     outcome.text, key: Date.now() })`.
  4. After the existing return-focus effect, an effect on `[book]`: when `book === null &&
     focusPage.current`, clear the flag and call `focusMainHeading()`, a module function: the first
     `#main h1` gets `tabindex="-1"` if it has no `tabindex` attribute and is focused, else `#main`
     is focused. Comment why it is after `useInertPage` (the same reason as the return-focus
     effect).
  5. An effect on `[notice]`: when set, a 6000 ms timeout that sets it to null, cleared on cleanup.
  6. `useKeepContentAboveTheBar(noticeRef, book === null && notice !== null)` beside the bar's call.
  7. Replace `if (book === null) { return null }` with: `if (book === null) { return notice ===
     null ? null : <p key={notice.key} ref={noticeRef} className="player-closed">{notice.text}</p>
     }`, with a comment: not live, because the provider's region said it (as the bar's status lines).
  8. In the dock, after `<SkipStepControl />`, `<DockItem icon={<CloseIcon size={22}
     className="dock-item__icon" />} word={<span className="dock-item__word">Закрити</span>}
     name="Закрити книжку" onClick={closeBook} />` (import `DockItem` and `CloseIcon`); update the
     dock's comment to list six items and 015 FR-013.
  9. Update the component's doc comment: the second exception to "never moves focus" is closing the
     book, which moves it to the page's heading (015 FR-018).
- [x] T023 [US2] Styles in `frontend/src/styles/player.css`: `.player-dock` from 40em `max-width:
  32rem` (replace the 30rem, with the arithmetic of research R7 in the comment); in the existing
  `@media (max-width: 39.99em)` dock block, `.player-dock { justify-content: center; row-gap:
  var(--space-1); }` and `.dock-item { flex: 0 0 calc((100% - 2 * 2px) / 3); }`, and rewrite the
  block's comment (rows of three, the measured words, the 011 «Збережено» clip it ends); a new
  section `/* --- The closing message (015) --- */` with `.player-closed` exactly as contracts/ui.md
  section 3 gives it, and `@media (prefers-reduced-motion: no-preference) { .player-closed {
  animation: player-closed-in 200ms ease-out; } @keyframes player-closed-in { from { opacity: 0;
  transform: translateY(0.5rem); } } }`; `@media (forced-colors: active) { .player-closed {
  border-color: CanvasText; } }`. Tokens only. Restart `pnpm dev`
- [x] T024 [US2] Run `pnpm --filter frontend exec playwright test tests/a11y/player-close.spec.ts
  tests/a11y/player-controls.spec.ts tests/a11y/player-layout.spec.ts tests/a11y/player.spec.ts
  tests/a11y/home-continue.spec.ts tests/a11y/library.spec.ts tests/a11y/book-progress.spec.ts
  tests/a11y/account-sign-out.spec.ts tests/a11y/player-sleep-timer.spec.ts`; fix until green;
  `pnpm format:check && pnpm lint && pnpm build`. Commit `feat(web): close the current book from
  the full player`

**Checkpoint**: US1 and US2 complete.

---

## Phase 5: Polish and cross-cutting

- [ ] T025 [P] Update `CLAUDE.md` Gotchas: one entry for the volume (the site writes
  `HTMLMediaElement.volume` only in `applyVolume` and the fade, both from `chosenGain()`; a spec
  that pins the prototype's `volume` makes the control absent, and `applyVolume` skips equal writes
  so the FR-023 write count holds; the control is offered only for a hovering fine pointer that
  passes the probe), one for closing (`close()` saves and records the pause itself because the
  element's events find nothing loaded, and the closed place wins over reads until the book plays
  again; a spec that wants it must navigate in-site, since a `goto` ends the visit), and amend the
  dock's facts where CLAUDE.md states them (six items, rows of three below 40em). Then `pnpm exec
  prettier --write CLAUDE.md` and `pnpm exec prettier --check CLAUDE.md`
- [ ] T026 [P] In `docs/BACKLOG.md`: strike out «Volume control in the player, on computers only»
  and «Closing the current book» with «Done in 015.» as the done items are; add under "Technical
  debt" that a «Продовжити слухати» card of a book left by starting another (not closed) still
  shows the place its list was read with until the page reloads (found while planning 015, research
  R9); add the 015 screen reader pass to the deferred table (`specs/015-player-volume-close/
  manual-verification.md`)
- [ ] T027 [P] Create `specs/015-player-volume-close/manual-verification.md` in the style of
  `specs/014-player-polish/manual-verification.md`: VoiceOver on macOS with Safari (the group, the
  button's name changing, the slider's value text, no control on the iPad), VoiceOver on iOS and
  TalkBack on Android (closing: «Закрити книжку» in the row, the announcement, focus on the heading,
  «Продовжити» afterwards); and a real iPad with a trackpad showing no volume control
- [ ] T028 Run the full checks once: `dotnet format backend/VoxLib.slnx --verify-no-changes`,
  `dotnet test backend/VoxLib.slnx`, `pnpm --filter frontend test:unit`, `pnpm format:check && pnpm
  lint && pnpm build`, and the whole browser suite `pnpm --filter frontend test:a11y` (restart the
  API first: the account rate limit is in memory). Fix anything this feature broke; record anything
  T002 found already failing
- [ ] T029 Screenshots, checked by eye (owner rule): write a throwaway Playwright script under
  `frontend/test-results/015-screens/` (gitignored, never committed) that, signed in as in
  `session-fixture.ts`, captures every page of `PAGES_IN_SCOPE` (`frontend/tests/a11y/pages.ts`) at
  1440 × 900, 1024 × 768 and 390 × 844, full page, with the player bar on screen (start the book
  first, navigate in-site); plus at the same three widths: the expanded view (volume row, dock of
  six), the bar with the volume slider focused (bubble), the dock with «Збережено», and the closing
  message after «Закрити». Open every image and look for overlap, clipping, misalignment, a word cut
  short, a control off its row, colour that leaves the roles. Fix what is wrong and capture again.
  List in `manual-verification.md` the date, the widths and "checked by eye, nothing wrong" or what
  was fixed
- [ ] T030 Tick every task here, and commit `docs: record the 015 verification`

---

## Dependencies

- T001, T002 before everything.
- US1: T003 → T007; T004, T005, T006 before T011 to T013; T007 → T009 → T010 → T011 → T012; T008
  before T011; T013 after T011; T014 last.
- US2 after US1 (shared files): T015, T016, T017 before T018 to T023; T018 before T019 to T022; T023
  after T022; T024 last.
- Polish after both stories; T028 before T029; T030 last.

## Parallel examples

- US1: T003, T004, T005, T006 together (four test files); T008 beside T007.
- US2: T016 and T017 together beside T015; T019, T020, T021 together after T018.
- Polish: T025, T026, T027 together.

## Implementation strategy

1. **MVP**: Phase 1 and US1: the volume alone is shippable.
2. **Then** US2 on top of it, in the same branch and pull request.
3. Polish, the full run and the screenshots before the feature is called done.
