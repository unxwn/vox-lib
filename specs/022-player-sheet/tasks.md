# Tasks: The Phone Player as a Sheet

**Input**: `specs/022-player-sheet/` (spec.md, plan.md, research.md, data-model.md, contracts/ui.md,
quickstart.md)

**Tests**: required. Constitution VI and the plan name a test for every behaviour; tests come first in
each story and must fail before the implementation they cover.

**Read before starting**: `CLAUDE.md`, `frontend/src/player/Player.tsx`, the expanded-view section of
`frontend/src/styles/player.css` (from `/* --- The expanded view` to the 60em block),
`frontend/src/player/useSwipeToCollapse.ts` (being replaced), `frontend/tests/a11y/player-swipe.spec.ts`
(its CDP touch helpers are reused), and contracts/ui.md, which holds every selector and value this
file names. "The band" means `SHEET_QUERY`, `(max-width: 59.99em) and (min-height: 30.01em)`.

**Rules that bind every task**: no Motion or other library; every colour, duration and easing a token
(`pnpm lint` runs `check-design-tokens.mjs`); never a `transform`, `filter` or `opacity` on `.player`
or on an ancestor of `.player__stage`; the view moves only by 019's `translate`; focus and `inert`
change at the press; from 60em and below 30em tall nothing may change. No em dashes or `--` in prose
or comments.

**Commands**: start the stack per CLAUDE.md (`setsid nohup pnpm dev > log 2>&1 < /dev/null &`, wait for
`curl -s localhost:5080/health`, warm :5173). A subset: `pnpm --filter frontend exec playwright test
<files>`. Run the whole suite only in T024.

**WebKit cannot be tested here** (Playwright's WebKit lacks host libraries in this container, and is
not iOS anyway). Every browser test is Chromium with CDP touch; the owner checks the iPhone with
quickstart.md's table after merge. Do not try to install WebKit.

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [X] T001 [P] Add three tokens to the player block of `frontend/src/styles/tokens.css`, each with a
  one-line comment: `--player-compact: 3.75rem` (the head at both resting places), `--player-compact-cover:
  2rem` (the compact row's cover, 32 by 48), and `--player-sheet-peek: calc(var(--space-2) + 1px +
  var(--target-min) + 2 * var(--space-1) + 2px + var(--space-2) + 2.5 * (var(--target-min) +
  var(--space-1)))` (the panel's head on a phone and two and a half rows, 191 px). No colour.
- [X] T002 [P] Create `frontend/src/player/sheetPosition.ts` with no imports, exporting `type Detent =
  'player' | 'list'`, `SHEET_QUERY = '(max-width: 59.99em) and (min-height: 30.01em)'`,
  `detentAt(scrollTop, sheetTop, listTop): Detent` (`'list'` when `scrollTop >= (sheetTop + listTop) /
  2`, else `'player'`) and `isFold(scrollTop, sheetTop, placed): boolean` (`placed && sheetTop > 0 &&
  scrollTop <= 1`). Write `frontend/tests/unit/player-sheet.test.ts` (node:test, as
  `tests/unit/chapterNames.test.ts` is written) covering: both sides of the midpoint and exactly on it;
  `sheetTop` 0 (no dismiss area) never folds; not placed never folds; 1 and 1.5 at the edge. Run
  `pnpm --filter frontend test:unit`.

## Phase 2: Foundational (blocks every story)

- [X] T003 Create `frontend/src/player/usePlayerSheet.ts` per data-model.md section 2, importing
  `Detent`, `SHEET_QUERY`, `detentAt` and `isFold` from `./sheetPosition` and `motionAllowed` from
  `../motion/motion`. Signature `usePlayerSheet({ scroller, active, onCollapse, onChange })` returning
  `{ inBand, detent, moveTo }`. Behaviour: `inBand` by `useSyncExternalStore` on
  `matchMedia(SHEET_QUERY)` (server snapshot `false`); `onCollapse` and `onChange` read through refs (as
  the old hook did for `onCollapse`); a `useLayoutEffect` on `[active, inBand]` that, when both are true
  and the scroller exists, reads `sheetTop` (`scroller.querySelector('.player__sheet').offsetTop`),
  sets `scrollTop = sheetTop`, sets `detent` to `'player'` and only then sets the placed flag; a passive
  `scroll` listener that folds once when `isFold(...)` (then ignores further scrolls until the next
  opening) and otherwise sets `detent` from `detentAt(scrollTop, sheetTop, scrollHeight -
  clientHeight)`, calling `onChange(next, previous)` before `setDetent` and only when it changes;
  `moveTo(d)` that does nothing outside the band, calls `onChange`, sets the state at once, stores the
  target and calls `scroller.scrollTo({ top, behavior: motionAllowed() ? 'smooth' : 'instant' })`; while a
  target is stored the scroll listener skips the midpoint rule until `Math.abs(scrollTop - target) <= 1`,
  and passive `pointerdown`, `wheel` and `keydown` listeners on the scroller clear it; a `resize`
  listener on `window` that recomputes the resting place. Everything is removed on cleanup. Detent is
  `'player'` whenever `inBand` is false.
- [X] T004 First, with the stack running, capture "before" screenshots at 1024 × 768 and 1440 × 900 of
  the bar, the expanded view and the speed sheet (scratchpad, not committed) for T021. Then restructure
  the expanded view in `frontend/src/player/Player.tsx` to data-model.md section 3, without changing
  behaviour yet: inside `.player__scroller`, first `<div className="player__dismiss"
  aria-hidden="true" />`, then `<div className="player__sheet">` holding the `.player__backdrop-frame`
  block (moved from directly under the view) and `.player__layout`. In the layout, replace the grabber
  and «Згорнути» with `<div className="player__head">` holding, in order, the grabber, the «Згорнути»
  button (unchanged), `<div className="player__compact">` (empty for now) and the list button
  (`<button type="button" className="player__list-toggle" aria-label="Список на весь екран"
  aria-pressed={...}>`, icon `ExpandIcon` at «Плеєр», `CollapseIcon` at «Список», size 22, class
  `player__icon`, with a `listToggle` ref); then `<span className="player__snap" aria-hidden="true" />`;
  then `.player__cluster` unchanged. Replace `useSwipeToCollapse(view, scroller, book !== null &&
  expanded, collapse)` with `const sheet = usePlayerSheet({ scroller, active: book !== null && expanded,
  onCollapse: collapse })` (T016 adds `onChange`), keeping the call above the `book === null` early
  return. Set `data-detent={sheet.inBand ? sheet.detent : undefined}` on `.player__view`. Delete
  `frontend/src/player/useSwipeToCollapse.ts`.
- [X] T005 In `frontend/src/styles/player.css`, outside any media query, add the rules contracts/ui.md
  section 2 lists under "Outside the band" (`.player__sheet, .player__head { display: contents }`;
  `.player__dismiss, .player__snap, .player__compact, .player__list-toggle { display: none }`), and delete
  the `touch-action: pan-down pinch-zoom` rule with its four `:not([data-scrolled])` selectors and its
  comment. Then prove 60em and up is untouched: run `player-one-screen.spec.ts` (desktop sizes),
  `player-layout.spec.ts`, `player-contrast.spec.ts` and `high-contrast.spec.ts`; all must pass
  unchanged (SC-006). Phone tests may fail until US1.

**Checkpoint**: the build compiles, the desktop player is as before, the phone player has the new DOM.

## Phase 3: User Story 1, fold with a swipe down, smoothly, from anywhere at the top (P1)

**Goal**: the sheet follows the finger and folds from where it is let go. **Independent test**: the
rewritten `player-swipe.spec.ts`.

- [X] T006 [US1] Rewrite `frontend/tests/a11y/player-swipe.spec.ts` (keep its sign-in `beforeAll`, its
  `drag`, `moveTo` and `lift` CDP helpers, `test.use` with `reducedMotion: 'no-preference'`, 390 × 844,
  `hasTouch`, `isMobile`, serial mode). Read positions from `.player__sheet`'s `getBoundingClientRect().top`
  (0 at «Плеєр»). Add a helper `sampleAfterRelease(page, ms)` that, inside one `page.evaluate`, records the
  sheet's top on every `requestAnimationFrame` for `ms` milliseconds or until `.player__view` has
  `data-leaving` or is hidden, and returns the list. Tests: (a) the view opens at «Плеєр»
  (`data-detent="player"`, sheet top 0, `expanded` true) and opening never folds it; (b) for each start
  point, beside the cover (x 24, y the cover's centre), the cover, the heading, the gap between the
  skip back and play buttons, a dock item, «Згорнути»: a 150 px drag without lifting moves the sheet's
  top by between 150 minus 16 and 150 plus 2 (SC-001, the slop); (c) a slow 300 px pull (12 steps, 40
  ms) then lift: every sample is at or below the previous one (tolerance 0.5 px) and the bar's
  «Розгорнути програвач» becomes visible; (d) a 90 px flick in 3 steps of 8 ms folds; (e) a slow 70 px
  pull (7 steps, 60 ms) settles back to top 0 and stays expanded; (f) a vertical drag starting on
  `.player__slider` leaves the sheet at 0 and the slider's value unchanged; (g) with the speed sheet open
  (press «Швидкість»), a drag inside the dialog leaves the sheet at 0; (h) two fingers moving down 300 px
  do not fold (keep today's test); (i) with `page.emulateMedia({ reducedMotion: 'reduce' })` a slow 300
  px pull still follows the finger and folds (clarification 6). Run it: (a) to (i) fail now.
  Note: a slow pull that folds is 500 px, not 300: the spec has a slow pull fold only past half the screen (390 by 844 is 422), and the snap goes to the nearer place. A "slow" release in a CDP drag is a finger that stops for 200 ms before it lifts (`hold`), because a drag that lifts at speed is a flick. The 150 px drag uses 30 steps of 5 px (the touch slop swallows the whole move that crosses it, so coarse steps lose more than 16 px), and every test waits for 019's rise to end before it measures. The slider test starts on the thumb: a press on the bare track moves a slider as any slider does. Focus after the fold is on the control that opened the view (here the book page's start button), as «Згорнути» leaves it, not on the bar's toggle.
- [X] T007 [US1] Implement the sheet in `frontend/src/styles/player.css` inside `@media (max-width:
  59.99em) and (min-height: 30.01em)`, exactly as contracts/ui.md section 2 gives them: `.player__view`
  transparent; `.player__scroller` `scroll-snap-type: y mandatory`; `.player__dismiss` (shown only inside
  `@media (pointer: coarse)`, `height: 100%`, `scroll-snap-align: start`); `.player__sheet`;
  `.player__backdrop-frame` sticky with `height: 100dvh; margin-bottom: -100dvh`; `.player__layout`
  rows, `height: auto`, `max-height`, `min-height: min-content`, `padding: 0 var(--space-4)`;
  `.player__head` sticky grid with `z-index: 1`, its `margin-inline`, and `.player__head >
  .player__collapse` placement; `.player__grabber` stays absolute at the head's top centre;
  `.player__list-toggle` (44 round, `--surface-sunk`, `--border-control`, hover `--surface`);
  `.player__snap`; explicit `grid-row` and `grid-column` for `.player__art` (2), `.player__controls` (3)
  and `.player__chapters` (4) because `.player__snap` is placed by hand; `.player__chapters` height,
  `scroll-snap-align`, `scroll-margin-top`; `.player__slider { touch-action: pan-x pinch-zoom }`; and the
  forced-colours rules for the toggle. Replace the band's old `.player__layout` rows (the base rule and
  the `min-height: 45em` and `max-height: 44.99em` overrides apply only below 60em, so override them
  inside the band rather than editing the shared rules the short viewport uses). Run T006: (a) to (i)
  pass. If the panel's rows test in T010 later shows the cover not giving way, apply research R5's
  fallback.
  Note: research R5's fallback applied at once, not later: Chromium does not size the grid's tracks against `max-height` (the panel stayed at 771 px instead of 653 at 390 by 844). `.player__layout` has `height: calc(200dvh - ...)`, the cover's track is `minmax(var(--player-art-floor), 1fr)` and `.player__art` has `max-height: var(--player-art-max)`. On a very tall screen the panel's top stays at the peek and the cover is centred in a taller row. `.player__head` also needs `grid-column: 1`, or the hand-placed snap mark pushes it into an implicit second column.
- [X] T008 [US1] Confirm the fold goes through «Згорнути»'s path in `frontend/src/player/Player.tsx`:
  after a swipe fold, focus is on the bar's «Розгорнути програвач» (as `collapse()` sets
  `focusToggle`), the page behind is not inert, and 019's exit ran (the view had `data-leaving`). Add
  these three assertions to T006's test (c). Nothing in the hook writes a style on `.player__view`
  (assert `view.getAttribute('style')` is null after every test in the file).

**Checkpoint**: the owner's first defect is fixed in Chromium.

## Phase 4: User Story 2, pull the list up to see it whole, and back down (P1)

**Goal**: «Плеєр» and «Список» as contracts/ui.md section 1 draws them. **Independent test**: the
geometry part of `player-sheet.spec.ts`, and T006's file for the touch paths.

- [X] T009 [US2] Create `frontend/tests/a11y/player-sheet.spec.ts` (signed in through `signIn` in a
  `beforeAll` storage state as `player-swipe.spec.ts` does; touch and `isMobile` on; motion off, the
  suite default). Geometry tests, at 390 × 844, 390 × 664, 375 × 667 and 320 × 568: at «Плеєр» the head
  is 60 tall at the top, «Згорнути» and the list button are visible and the compact row has opacity 0;
  the whole rows of the selected tab panel that lie inside the screen (`rect.bottom <= innerHeight`) are
  at least 2 at 390 × 844 and at least 1 at 390 × 664 and 375 × 667 (SC-002); at 320 × 568 skip the
  rows check. Press the list button: `data-detent="list"`, the compact row has opacity 1 and is 60 tall
  at the top, the tab list's top is at or below 60, the tab panel's bottom is the screen's bottom (within
  1 px), its computed `overflow-y` is `auto` (and `hidden` back at «Плеєр»), and the compact row shows
  the book's title, the chapter's title and a time. Also: the playing chapter's row (`[aria-current="true"]`)
  is inside the screen at «Плеєр» when the view opens on chapter 5 (start chapter 5 from the book page's
  chapter list, then open the view); then press «Список на весь екран» and start chapter 7 by pressing
  its row: the new playing row is inside the screen (FR-007). These
  fail now.
  Note: the list button's `onClick` was wired in T011, not T016, so the geometry tests that press it can pass at the end of US2; T016 adds the rest of its behaviour.
- [X] T010 [US2] Finish the band CSS in `frontend/src/styles/player.css`: `.player__compact` grid,
  padding, `--surface-raised` fill, bottom edge, `opacity: 0` with the `--duration-panel` /
  `--ease-state` opacity transition; `.player__compact-cover`, `.player__compact-titles`,
  `.player__compact-book`, `.player__compact-chapter` (single line, ellipsis); the `[data-detent='list']`
  rules (compact opacity 1, «Згорнути» and grabber opacity 0); the tab panel rules (`overflow-y: hidden;
  overscroll-behavior-y: auto`, and `auto` at `[data-detent='list']`) for both `[role='tabpanel']` and
  `.player__chapter-list`; `.player__chapters` `padding-top: var(--space-2)` and `.player-tabs`
  `margin-bottom: var(--space-2)` inside the band. Keep the existing `.player__chapters` rule for 60em
  untouched.
- [X] T011 [US2] Fill `.player__compact` in `frontend/src/player/Player.tsx`: the smallest cover source
  as `<img className="player__compact-cover" alt="">` (or `<span className="player__compact-cover
  player__art--placeholder" aria-hidden="true">` when there is none, as the bar does), a
  `.player__compact-titles` block with `<p className="player__compact-book" lang={book.language}>` and
  `<p className="player__compact-chapter" lang={book.language}>{chapterTitle}<CompactClock /></p>`, and a
  play button `<button type="button" className="player__button player__button--play"
  aria-label={playName} onClick={toggle}>{playIcon(24)}</button>`. `CompactClock` is a small component
  in `Player.tsx` that reads `useProgress()` and renders `<span aria-hidden="true"> ·
  {clockTime(elapsed)}</span>` (only it re-renders each second, as `NoteMoment` does in `NotesTab.tsx`).
- [X] T012 [US2] Change the effect in `frontend/src/player/PlayerChapterList.tsx` (research R9): the
  scroller search stops at the first ancestor whose `overflowY` is `auto` or `hidden`; when
  `matchMedia(SHEET_QUERY).matches` (import from `./sheetPosition`), treat the row as visible only if it
  is inside the box clipped to `window.innerHeight`, and when it is not, set `scroller.scrollTop` to the
  row's offset within the scroller (so it is the first row); otherwise keep today's centring. Update the
  component's comment.
  Note: a list of eight rows fits its screen-tall panel, so it cannot scroll and the playing chapter cannot reach the first row (the SC-002 / FR-007 test failed). A `::after` box one screen tall at «Плеєр» (`.player__view[data-detent='player']`, in `player.css`) gives the list room to scroll; padding was tried first and it stops the panel from shrinking to its place. The effect also subtracts the view's own rise (019) from the rectangles it reads.
- [X] T013 [US2] Add the scroll-linked decoration to `frontend/src/styles/player.css` exactly as
  contracts/ui.md section 2 "The decoration" gives it: the three `@keyframes`
  (`player-compact-in`, `player-collapse-out`, `player-art-give-way`), `.player__layout { timeline-scope:
  --player-panel }` and `.player__chapters { view-timeline: --player-panel block }` in the band, the
  `@supports (animation-timeline: view())` block, and the motion-off block with `animation: none`. Add to
  `player-sheet.spec.ts`, in a describe with `reducedMotion: 'no-preference'`: after pressing the list
  button and waiting for the scroll to end, `.player__compact`'s `getAnimations()` has one animation with
  a `ScrollTimeline` or `ViewTimeline` timeline and its computed opacity is 1; with `reducedMotion:
  'reduce'`, `forcedColors: 'active'` and `contrast: 'more'` (three runs) it has none. `pnpm lint` passes
  (check 7: no time literal or easing keyword).
- [X] T014 [US2] Add the touch paths of US2 to `frontend/tests/a11y/player-swipe.spec.ts`: (j) a 300 px
  push up starting on the first visible chapter row moves to `data-detent="list"` and the tab panel's
  `scrollTop` is unchanged (the list did not scroll first); (k) at «Список» with 20 notes (create them in
  `beforeAll` through the API as `createNoteThroughApi` in `notes.spec.ts` lines 104 to 120 does, delete
  them in `afterAll`, select «Нотатки»), a push up scrolls the tab panel (`scrollTop > 0`) while the
  compact row and the tabs stay put, and scrolled to its end the last note is wholly inside the screen
  under the tabs (SC-003); a pull down then brings `scrollTop` back towards 0 and the view
  stays at «Список»; a second pull from `scrollTop` 0 moves it to «Плеєр»; (l) at «Список» a fast 400 px
  flick down ends at «Плеєр», expanded (FR-006). Then update `frontend/tests/a11y/player-one-screen.spec.ts`
  for the `PHONES` sizes only: drop the "view and scroller do not scroll" expectation there (the sheet
  scrolls by design) and count whole rows inside the screen (`rect.bottom <= window.innerHeight`), not
  inside the tab panel's box; desktop sizes unchanged.

  Note: the 300 px push and pull of (j) and (k) are 400 px: the touch slop takes the first fifteen points, and 285 is before the midpoint (296), so the nearer place is the one it left. `player-one-screen.spec.ts` for the phones: the panel's `overflow-y` is `hidden` at «Плеєр», the scroller's own scrolling is no longer asserted, and rows are counted inside the screen.
**Checkpoint**: the owner's second defect is fixed.

## Phase 5: User Story 3, the same two places without the gesture (P1)

**Goal**: the toggle, reach, focus and intents of contracts/ui.md sections 3 to 5. **Independent
test**: the keyboard and screen reader part of `player-sheet.spec.ts`.

- [X] T015 [US3] Add to `frontend/tests/a11y/player-sheet.spec.ts` (390 × 844, touch): (a)
  `getByRole('button', { name: 'Список на весь екран' })` has `aria-pressed="false"`; pressing it with
  Enter moves to «Список», keeps focus on it, and `aria-pressed="true"`; Enter again returns; with motion
  off the move is complete in the next frame (sheet top at its target right after the press); (b) at
  «Список» `.player__controls` and `.player__collapse` are `inert`, `.player__compact` is not; at
  «Плеєр» the reverse; exactly one button named «Пауза» or «Відтворити» is reachable
  (`getByRole` count 1) at each; (c) Tab order at «Список» from the compact play: the list button, then
  the selected tab; Tab order at «Плеєр» from «Згорнути»: the list button, then the slider; (d) focus on
  the slider, then the list button pressed by `page.evaluate` click (simulating a touch move): focus ends
  on the list button, never on `body` (FR-015); focus on the compact play at «Список», then the button:
  focus on the button; (e) a pointer click on «Нотатки» at «Плеєр» selects it and moves to «Список»;
  ArrowRight on the tabs at «Плеєр» does not; Tab from the tabs into the first chapter row at «Плеєр»
  moves to «Список» and the row is inside the screen; a click on a chapter row at «Список» starts it and
  stays at «Список»; (f) Escape at «Список» folds the player and focus goes to «Розгорнути програвач»; reopening it opens at
  «Плеєр» (FR-002, FR-022); at «Список», `setViewportSize` to 1024 × 768 shows the two-column view with no
  `data-detent`, and back to 390 × 844 it is at «Плеєр»;
  (g) a desktop context (no touch, 600 × 800): no `.player__dismiss` is displayed, the list button works,
  and `page.mouse.wheel(0, -2000)` at «Плеєр» leaves the view expanded (FR-010); (h) axe on the view at
  each resting place, at 390 × 844 and 320 × 568, has no violations (use the suite's axe helper in
  `pages.ts`), and every button in the head is at least 44 by 44. These fail now.
- [X] T016 [US3] In `frontend/src/player/Player.tsx`: wire the list button's `onClick` to
  `sheet.moveTo(sheet.detent === 'list' ? 'player' : 'list')` and its `aria-pressed` and icon to
  `sheet.detent`; add `inert={sheet.inBand && sheet.detent === 'list'}` on `.player__collapse` and on
  `.player__controls`, and `inert={sheet.inBand && sheet.detent === 'player'}` on `.player__compact`
  (`inert` must be absent, not false, outside the band, as the view's own `inert` is written today);
  implement `rescueFocus(next)` and pass it to `usePlayerSheet` as `onChange`: when `next === 'list'` and `document.activeElement`
  is inside `.player__controls` or is `.player__collapse`, or `next === 'player'` and it is inside
  `.player__compact`, call `listToggle.current?.focus({ preventScroll: true })`.
  Note: `aria-hidden` is set with `inert` on the three parts, because Playwright's `getByRole` reads `aria-hidden` but not `inert` and counted two play buttons in every phone spec that looks for «Пауза» in the view. With it no existing spec needed `toPlayerDetent`, so the helper was not written.
- [X] T017 [US3] Add the intents: in `frontend/src/notes/NotesTab.tsx`, `ChaptersAndNotes` and
  `TabbedPanel` take `onWorkWithList?: () => void`; each tab's `onClick` calls it after `setSelected`
  when `openedByOf(event) === 'pointer'`; the panel root (both the tabbed and the signed-out
  `.player__chapters`) gets `onFocus={(event) => { if (event.target.closest('[role="tabpanel"],
  .player__chapter-list') && event.target.matches(':focus-visible')) onWorkWithList?.() }}`. In
  `Player.tsx` pass `onWorkWithList={() => { if (sheet.inBand && sheet.detent === 'player')
  sheet.moveTo('list') }}`. Run T015: (a) to (h) pass.
- [X] T018 [US3] Forced colours and more contrast: in `frontend/tests/a11y/high-contrast.spec.ts` add one
  test at 390 × 844 with touch, `forcedColors: 'active'` then `contrast: 'more'`: open the view, press
  the list button; the toggle's border is visible (computed `border-color` is not `transparent`), the
  compact row has its bottom edge, the backdrop is not displayed, and the move was instant. Fix any gap in
  `player.css`'s forced-colours block.

**Checkpoint**: all three stories pass in Chromium.

## Phase 6: Polish and cross-cutting

- [X] T019 Run the phone specs that press a tab and then use a control above the panel, which is
  `inert` at «Список» now: `notes.spec.ts`, `listening-history.spec.ts`, `chapter-titles.spec.ts`,
  `way-back.spec.ts`, `history-link.spec.ts`, `history-devices.spec.ts`, `note-moments.spec.ts`,
  `loading-states.spec.ts`, `player-close.spec.ts`, `player-controls.spec.ts`, `motion.spec.ts`,
  `target-size.spec.ts`, `player-sheets.spec.ts`, `player-contrast.spec.ts` (its 390 × 844 backdrop
  patch), `layout-stability.spec.ts`, `save-toggle.spec.ts`, `player-reset.spec.ts`. Where
  one fails because a control is `inert` or scrolled under the head, add a helper `toPlayerDetent(page)`
  in `frontend/tests/a11y/support.ts` (press «Список на весь екран» when it reports pressed) and call it
  before that step; never weaken an assertion. A failure that is not about the resting place is a bug
  to fix in the code, not the spec.
  Note: the only edits were in `motion.spec.ts` (the first `.player__button` in the view is now the compact row's play button, `display: none` from 60em: the two locators are scoped to `.player__controls`) and `player-contrast.spec.ts` (on a phone Shift+Tab from the heading meets the list button before «Згорнути»; it is measured too). Nothing was weakened.
- [X] T020 [P] Add a gotcha to `CLAUDE.md` (frontend gotchas list, three to five lines): the phone player
  (under 60em, over 30em tall) is a scroll-snap sheet: `.player__scroller` snaps between
  `.player__dismiss` (touch only, the fold), `.player__snap` («Плеєр») and `.player__chapters`
  («Список»); no snap area may be taller than the screen (iOS loses momentum, research R3); the tab
  panel scrolls only at «Список»; phone specs that cross resting places use `toPlayerDetent`; WebKit is
  checked by hand. Run `pnpm exec prettier --write CLAUDE.md`.
  Note: the gotcha is in `frontend/CLAUDE.md`'s Player list, not the root `CLAUDE.md`, and it names `aria-hidden` with `inert` instead of `toPlayerDetent`.
- [X] T021 Screenshots, and look at every one: with the stack running, signed in, write a throwaway
  script (in the scratchpad, not committed) that captures at 390 × 844 and 390 × 664 with touch, and at
  1024 × 768 and 1440 × 900 without: the bar; the view at «Плеєр»; at «Список» with «Розділи», with
  «Нотатки» (a few notes) and with «Історія»; the speed sheet open; halfway through a pull (finger
  down, 200 px); folded again; the same view under forced colours and under more contrast. At 1024
  and 1440 only the bar, the view and the speed sheet (no resting places there); compare them with the
  "before" shots T004 took: they must be identical to the eye. Fix any layout bug seen (overlap, clipped text, a gap under the
  panel, the head not opaque at «Список», the compact row's text not ellipsised).
  Note: the screenshots are in the session scratchpad `shots-022/`; the "before" shots of T004 and the "after" at 1024 and 1440 are the same to the eye, apart from the notes badge of a second account. Mid-pull, the compact row is half faded over the controls that scroll under it, which is the decoration (R8) and only while the finger is between the places.
- [X] T022 Run `pnpm lint`, `pnpm format:check` (after `pnpm exec prettier --write` on the changed
  files), `pnpm --filter frontend test:unit` and `pnpm --filter frontend exec tsc -b`; all green.
- [X] T023 Self-review against contracts/ui.md sections 1 to 6 and the spec's FR-001 to FR-022, ticking
  each; confirm `useSwipeToCollapse` and `data-scrolled` appear nowhere (`grep -rn
  "useSwipeToCollapse\|data-scrolled" frontend/src frontend/tests`), and that no `inert`,
  `data-detent` or snap rule exists outside the band.
- [X] T024 Run the whole browser suite once: `pnpm test:a11y:built` (about 6 minutes). Fix failures
  and rerun only the failing files; then commit per the project's rules
  (`feat(web): the phone player as a sheet with two resting places (022)`), staging files by path and
  never `docs/BACKLOG.md`.

  Note: `pnpm test:a11y:built`: 1495 passed, 10 skipped, 4 failed and 45 not run (the serial rest of `player-close.spec.ts`), all four failures timing specs under six workers (`loading-states.spec.ts` twice, `password-field.spec.ts`, `player-close.spec.ts`'s «after a minute»); each file passes alone against `pnpm dev` and, for the two this feature's own specs touched, against the built site. The first full run also failed `player-sheet.spec.ts` at 320 × 568 (the file's sessions shared one state file and one saved place; now one state file per describe, and the compact row is checked against the playing row) and `player-swipe.spec.ts`'s flick (120 px in four steps now, for a loaded machine).
## Dependencies

- T001 and T002 first (parallel). T003 needs T002. T004 needs T003. T005 needs T004.
- US1 (T006 to T008) needs Phase 2. US2 (T009 to T014) needs T007 (the band's sheet). US3 (T015 to
  T018) needs T010 and T011 (the compact row exists to be made inert).
- Polish needs all stories; T020 can run any time after T007.

## Parallel opportunities

- T001 with T002. T006 (a test file) can be written while T003 to T005 are done. T009 and T015 extend
  the same file, so they are sequential; T012 (`PlayerChapterList.tsx`) and T013 (CSS) are independent
  of T011 (`Player.tsx`). T020 with T021.

## Implementation strategy

One implementer, in order: Phase 1 and 2, then US1 (the jerk and the dead zones, the owner's first
complaint, shippable alone with the list still a slit), then US2, then US3 (accessibility makes the
feature mergeable: Constitution I), then polish. The browser suite runs once, in T024; each story's
own spec files run at its checkpoint.

## Phase 7: Review

Findings of the code review of `origin/main...feature/player-sheet` (2026-12-22), each confirmed in
Chromium against `pnpm dev` (390 × 844, 390 × 664 and 1024 × 500, touch through CDP) or by reading
the code. Ordered by severity. `pnpm lint`, `pnpm --filter frontend test:unit` (351 pass) and
`prettier --check` on the changed files are green. Each task: write its test first, see it fail,
then fix. Run the files a task names, and the whole suite once after the last task.

- [X] R001 [High] **Reopening after a fold at «Список» loses focus to `body` and hides the playing
  chapter.** `frontend/src/player/usePlayerSheet.ts`: the `detent` state is never reset when the view
  closes (the layout effect's cleanup resets only refs), so the first commit of the next opening
  renders `data-detent="list"`: `.player__controls` is `inert` and `aria-hidden` in that commit.
  `Player`'s focus effect then calls `focusFor(heading)` on an inert heading (refused, focus stays on
  `body`), and `PlayerChapterList`'s effect scrolls the chapter list while the `::after` room is
  absent, so the scroll clamps to 0. The layout effect's `setDetent('player')` comes one render too
  late. Measured: open on chapter 5, press the list button, Escape, press chapter 5's row on the
  book page again: `document.activeElement` is `BODY`, the playing row's top is 916 on an 844 screen.
  Without the visit to «Список» the same steps focus `.player__heading` and show the row at 724.
  **Fix**: reset during render on the rising edge of `active`, the React pattern for state that
  follows a prop: `const [opened, setOpened] = useState(active); if (opened !== active) {
  setOpened(active); if (active) setDetent('player') }`. Remove `setDetent('player')` from the
  layout effect (keep `at.current = 'player'` there), which also clears the new
  `react(set-state-in-effect)` lint warning at line 112. **Test**, in `player-sheet.spec.ts`
  ("the button, the reach and the intents"): the steps above, then `.player__heading` is focused,
  `data-detent` is `player`, the playing row (`[aria-current="true"]`) is inside the screen, and a
  `MutationObserver` installed on `.player__controls` before the second press saw no `inert`.

- [X] R002 [High] **The list jumps under the finger halfway to «Список».** `frontend/src/styles/player.css`
  (the `[data-detent='player'] ... ::after` room) and `frontend/src/player/Player.tsx`: with a
  chapter past the first rows playing, `PlayerChapterList` scrolls the tab panel at «Плеєр» into its
  screen-tall `::after` room (192 px for chapter 5 of 8 at 390 × 844). At the midpoint, with the
  finger still down, `data-detent` becomes `list`, the room goes, the eight rows fit the panel and
  its `scrollTop` clamps from 192 to 0: every row jumps 192 px down mid-gesture (measured: the
  playing row at 601 where the sheet's travel puts it at 409). Back at «Плеєр» the list stays at 0,
  so the playing chapter is no longer among the rows shown. **Fix**: keep the room while the list is
  scrolled into it. In `Player`, extend the `onChange` handler (`rescueFocus`) so that when `next`
  is `list` and the selected panel (`.player__chapters > [role='tabpanel']:not([hidden])`, or
  `.player__chapters > .player__chapter-list` signed out) has `scrollTop > 0`, it sets `data-room`
  on that element; add `.player__chapters > [data-room]::after` to the room's selector list in the
  band. A passive `scroll` listener on that panel (added with the attribute, removed with it)
  removes `data-room` once `scrollTop + clientHeight <= scrollHeight - roomHeight` (the list no
  longer reaches into the room, so nothing clamps), and the next move to `player` removes it too
  (the detent rule keeps the room there). Notes and history are never scrolled by script at
  «Плеєр», so they never get the attribute and SC-003's end of list is unchanged. **Test**, in
  `player-swipe.spec.ts` ("the list at «Список»…"): open on chapter 5 (`.chapters__play` nth 4),
  push up 330 px from a visible row without lifting: `data-detent` is `list`, the panel's
  `scrollTop` is still what it was at «Плеєр», and the playing row has moved by the sheet's travel
  within 2 px; lift, press the list button back: the playing row is inside the screen. Then at
  «Список» again, scroll the panel to 0 and to its end: the last row's bottom is within one row
  pitch (48 px) of the panel's bottom, no screen of blank below it.

- [X] R003 [Medium] **Midway between «Плеєр» and «Список» the compact row fades in translucent over
  the controls** (`shots-022/390x664-normal-8-between.png`): its title, chapter, clock and pause
  button overlap the transport, «1 з 8» and the times. The whole `.player__compact`, surface
  included, fades on the panel's timeline, so its text and the controls under it are both half
  drawn; that is text without a surface that keeps its contrast (Constitution I, decoration rule 1).
  On a short phone the effect also starts late: the range begins at `--player-sheet-peek` above the
  bottom, but at 390 × 664 the panel rests 117 px above it, so for the first 74 px of travel the cover
  slides under a transparent head beneath «Згорнути» (measured: travel 65, compact opacity 0,
  cover's top at 3). **Fix** (`frontend/src/styles/player.css`, no new token): the head's surface
  first, its content last.
  1. A second timeline that starts exactly at «Плеєр» on every phone: `.player__snap {
     view-timeline: --player-top block }` in the band, and `.player__layout { timeline-scope:
     --player-panel, --player-top }`.
  2. New keyframes `player-compact-ground { from { opacity: 1; background-color: transparent;
     border-bottom-color: transparent } to { opacity: 1 } }` (the `to` colours are the element's
     own `--surface-raised` and `--border-structural`).
  3. In the `@supports (animation-timeline: view())` band block: `.player__compact {
     animation-name: player-compact-ground; animation-timeline: --player-top; animation-range:
     exit-crossing 0% exit-crossing var(--player-compact) }`, so the opaque surface is whole after
     the first 60 px of travel, before the transport can reach the head; `.player__head >
     .player__collapse` on the same timeline and range (it goes as the surface comes);
     `.player__compact > *` (the cover, the titles, the play button) get the longhands of the
     shared rule with `animation-name: player-compact-in; animation-timeline: --player-panel;
     animation-range: cover calc(100dvh - 2 * var(--player-compact)) cover calc(100dvh -
     var(--player-compact))`, so the content fades in over the last 60 px before «Список», over its
     own opaque surface. `.player__art` keeps its range.
  4. Add `.player__compact > *` to the motion-off block's `animation: none` list. The attribute
     path (no scroll timelines, iOS 18, or motion off) is unchanged.
  **Test**, in `player-sheet.spec.ts` ("the decoration that follows the sheet", motion allowed),
  at 390 × 844 and 390 × 664: set `scroll-snap-type: none` inline on `.player__scroller` (a test
  only style, so a script can hold a place between the two), then for travel 30, 60, 120, 240 and
  each tenth of the way to «Список» read: once travel is at least 60, `.player__compact`'s computed
  `background-color` has alpha 1; whenever `.player__transport--large`'s top is under 60 (inside the
  head's box) and the compact row's children have opacity above 0, its background alpha is 1. Update
  the existing `getAnimations` assertion (the compact row's own animation now has `--player-top`;
  its children carry `--player-panel`) and the motion-off runs (no animation on the children
  either). Retake `390x664-normal-8-between.png` and look at it.

- [X] R004 [Medium] **From 60em on a short window the backdrop scrolls away.** The backdrop frame now
  sits inside `.player__scroller` (in `.player__sheet`, which is `display: contents` outside the
  band) and keeps `position: absolute; inset: 0`, so its containing block is the scroller and it
  scrolls with the content. Before 022 it was the view's child and stayed put. At 1024 × 500 the
  scroller scrolls 14 px and, scrolled to its end, the frame's bottom is at 486: a strip of the plain
  ground under the dock (SC-006, FR-021). **Fix**: move the band's sticky rule for
  `.player__backdrop-frame` (`position: sticky; top: 0; height: 100dvh; margin-bottom: -100dvh`) out
  of the band into `@media (min-height: 30.01em)`, so it holds at every width where the view is
  fixed and `100dvh` tall; below 30em tall the scroller does not scroll and the absolute frame stays.
  **Test**, in `player-one-screen.spec.ts` (or `player-layout.spec.ts`), at 1024 × 500 with the view
  open: set the scroller's `scrollTop` to its end; the frame's rectangle is `top` 0 and `bottom`
  500 (within 1 px). Rerun the desktop sizes of `player-one-screen.spec.ts`, `player-layout.spec.ts`
  and `player-contrast.spec.ts`.

- [X] R005 [Low] **The push-up test does not prove "the list does not scroll first".**
  `frontend/tests/a11y/player-swipe.spec.ts`, "a push up from the first visible row moves to
  «Список», and the list does not scroll first", asserts the tab panel's `scrollTop` is 0 after the
  move, but at «Список» an eight-row list fits its panel, so `scrollTop` is 0 whatever happened during
  the push. **Fix**: push up 200 px (before the midpoint) without lifting and assert, finger still
  down, that the panel's `scrollTop` is unchanged and the sheet's top has moved up by at least 150
  (the slop allowed); then continue and lift as now.

- [X] R006 [Nit, optional] **The follow test's name says one point for one point, its bound is 40.**
  `player-swipe.spec.ts`, "a pull moves the sheet one point for one point…": the comment explains
  CDP resampling, but a sheet that lags by a constant 30 px passes. A sharper check that the slop
  does not enter: the sheet's travel between the marks at 60 and 105, and 105 and 150, equals the
  finger's 45 within 6 px. Keep it only if it holds over five runs (`--repeat-each 5`); otherwise
  leave the test as it is.
  Note: skipped. Tried the 6 point bound over `--repeat-each 5`: three runs failed (the offsets between marks wandered by 8 to 12 points, CDP's resampling), so the test is as it was.

- [X] R007 [Nit, optional] **T020's note names the wrong file.** It says the gotcha went into the root
  `CLAUDE.md` because there is no `frontend/CLAUDE.md`; the diff puts it in `frontend/CLAUDE.md`'s
  Player list, which is right. Correct the note.
