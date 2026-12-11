# Tasks: Motion

**Input**: spec.md (with the clarifications of 2026-12-10), plan.md, research.md (R1 to R15),
data-model.md, contracts/motion.md, quickstart.md.

**Format**: `- [ ] T### [P?] [Story] Description with file path`. [P] means it can run in parallel
with the other [P] tasks of its phase (different files, no unfinished dependency). Tests are written
before the code they test and must be seen to fail first.

**Order**: Phase 1, Phase 2, then US1 to US6, then Polish. Phase 2 blocks every story. US2 uses the
presence module US1 proves first; the rest are independent of each other but share
`player.css`, so one agent does them in this order.

**This feature starts after 018 is merged.** Every path below is today's. Before T001, rebase onto
`main` with 018 in it. Where a task names a class or a component (`.player__view`, `.player__bar`,
`.player-closed`, «Згорнути»), it means the element that plays that role after 018: re-read the
file and apply the task there. Never undo a decision of 018 (layout, content, focus targets).

**Rules for every task**: read CLAUDE.md's Gotchas before touching the player, a Playwright spec or a
stylesheet. No colour literal, and after T004 no duration or easing, outside
`frontend/src/styles/tokens.css`; every `var()` names a token. No em dashes or double hyphens in
prose or comments. Match the existing comment style (why, not what; doc comments that cite the spec
as `019 FR-0xx` and research as `019 R<n>`). Run a subset of specs with `pnpm --filter frontend exec
playwright test <files>`, never `test:a11y -- <files>`. After a stylesheet change, restart `pnpm
dev` before a Playwright run (the `critical.css` cache): kill by PID, check ports 5080 and 5173 are
free, start detached (`setsid nohup pnpm dev > /tmp/dev.log 2>&1 < /dev/null &`), wait for `curl -s
localhost:5080/health`, then one visit to `http://localhost:5173/`. The account rate limit is 100
requests per 15 minutes: restart the API between full suite runs. Never use `page.clock` in
`motion.spec.ts`.

## Phase 1: Setup

- [x] T001 Read `CLAUDE.md` (Gotchas in full), `.specify/memory/constitution.md`, and in
  `specs/019-motion/`: spec.md, research.md, data-model.md, contracts/motion.md. Read whole, as 018
  left them: `frontend/src/player/Player.tsx`, `frontend/src/player/PlayerSheet.tsx`,
  `frontend/src/player/SkipButton.tsx`, `frontend/src/components/NavDrawer.tsx`,
  `frontend/src/components/MenuButton.tsx`, `frontend/src/components/SessionMenu.tsx`,
  `frontend/src/catalogue/useChapterArrival.ts`, `frontend/src/components/ChapterList.tsx`,
  `frontend/src/history/HistoryList.tsx`, `frontend/src/root.tsx`,
  `frontend/scripts/check-design-tokens.mjs`, `frontend/playwright.config.ts`; in
  `frontend/src/styles/player.css` the bar, the view, the sheet, the dock, the tabs, the chips, the
  closing message and the history entry; in `shell.css` the drawer and the avatar panel; in
  `catalogue.css` every `transition`, `animation` and `.chapters__item--arrived` rule. Write down,
  in the commit message of T002, which classes 018 renamed for the view, the bar, the collapse
  control and the closing message
- [x] T002 Baseline: `pnpm lint`, `pnpm --filter frontend test:unit`, and `pnpm --filter frontend
  exec playwright test tests/a11y/player.spec.ts tests/a11y/player-full-open.spec.ts
  tests/a11y/player-sheets.spec.ts tests/a11y/nav-drawer.spec.ts tests/a11y/signed-in.spec.ts
  tests/a11y/history-link.spec.ts tests/a11y/player-close.spec.ts
  tests/a11y/player-settings.spec.ts`; note any failure that exists before this feature
  (docs/BACKLOG.md lists known flaky ones), so it is not mistaken for a regression later

---

## Phase 2: Foundational

**Purpose**: the motion set and its switch, the check that keeps it the only source, the two
modules, and the suite's default. Blocks every story.

- [x] T003 In `frontend/scripts/check-design-tokens.mjs` add check 7 (research R2), and list it in
  the header comment: outside `tokens.css`, in a declaration whose property is `transition`,
  `transition-duration`, `transition-delay`, `transition-timing-function`, `animation`,
  `animation-duration`, `animation-delay` or `animation-timing-function`, fail on a time literal
  (`/(^|[^-\w])\d+(\.\d+)?m?s\b/`) or a timing function (`/\b(ease|ease-in|ease-out|ease-in-out|linear|steps|cubic-bezier)\b/`).
  Use the existing `declarations()` over `stripComments`/`stripStrings` output. Run `pnpm lint`: it
  fails, listing today's raw values (book card, continue button, pill link, playing bars, drawer,
  closing message, skip confirmation)
- [x] T004 In `frontend/src/styles/tokens.css` add the "Motion" block and the off switch exactly as
  data-model.md section 1 (durations, easings, `--rise-small`, `--rise-confirm`,
  `--press-scale`), with a comment naming the two other places the query appears
  (`frontend/src/motion/motion.ts`, `catalogue.css`). Leave `--arrival-light` to T033. Then replace
  every raw value T003 listed with the tokens: the book card, continue button and pill link
  `150ms ease-out` with `var(--duration-state) var(--ease-state)`; `book-card-bars 900ms
  ease-in-out` with `var(--duration-pulse) var(--ease-pulse)` and its delays with
  `calc(var(--duration-pulse) / -3)` and `calc(var(--duration-pulse) / -1.5)`; `nav-drawer-in 180ms
  ease-out` with `var(--duration-sheet) var(--ease-enter)`; `player-closed-in 200ms ease-out` with
  `var(--duration-panel) var(--ease-enter)`; `skip-confirm 600ms ease-out` with
  `var(--duration-confirm) var(--ease-enter)` (its keyframes change in US4). Keep the existing
  `prefers-reduced-motion: no-preference` wrappers as they are. `pnpm lint` passes
- [x] T005 [P] Create `frontend/src/motion/motion.ts` per data-model.md section 2:
  `MOTION_OFF_QUERY`, `motionAllowed()`, `useMotionAllowed()` (a `useSyncExternalStore` hook,
  server snapshot `false`, subscribing to the query's `change`), `topLayerExitSupported()`
  (`typeof CSS !== 'undefined' && CSS.supports('overlay', 'auto')`). Doc comment: the one question
  script asks about motion, and the query must stay identical to the switch in `tokens.css` (019
  R2, R3). In `frontend/src/player/SkipButton.tsx` replace `useReducedMotion`, `subscribeToMotion`
  and `REDUCED_MOTION` with `useMotionAllowed()` (render the confirmation only when it is true);
  update its doc comment (motion off now also means forced colours and more contrast)
- [x] T006 [P] Create `frontend/src/motion/presence.tsx` per data-model.md section 3 and research
  R4: `usePresence(open, element)`, `<Leaving open>` with its context, `useLeaving()` (outside a
  `<Leaving>`: `{ leaving: false, exitRef: () => {} }`), `EXIT_FALLBACK_MS = 600`. Rules: with
  motion not allowed, `open` false makes `present` false in the same render (state adjusted during
  render, no timer, no effect); with motion allowed, `leaving` turns true and a layout effect after
  that commit collects `element.getAnimations({ subtree: true })` filtered by `animation.effect
  instanceof KeyframeEffect && animation.effect.target === element`, waits for
  `Promise.allSettled` of their `finished` or `EXIT_FALLBACK_MS`, whichever first, then sets
  `present` false unless the generation counter moved (an `open` true in between). No animation:
  unmount at once. Doc comment: why the element's own animations and not events (R4), and that the
  caller must make the element `inert` while `leaving`
- [x] T007 In `frontend/playwright.config.ts` add `reducedMotion: 'reduce'` to `use`, with a comment:
  the suite checks the site with motion off so no check measures a half-faded element and no spec
  waits for an exit; `motion.spec.ts` turns it on (019 FR-011, R13). Then make the specs that prove
  motion is on opt back in, found by `grep -rn "skip__confirm\|getAnimations\|animationName\|reducedMotion" frontend/tests/a11y`:
  in `player-settings.spec.ts` add `test.use({ reducedMotion: 'no-preference' })` to the describe
  that counts and reads confirmations (leave the test "shows no confirmation at all under reduced
  motion" emulating `reduce` itself); in `player-close.spec.ts` "appears without motion when motion
  is reduced", call `page.emulateMedia({ reducedMotion: 'no-preference' })` before its first part.
  `history-link.spec.ts` "calm: nothing animates" is rewritten in T031. Run those three spec files
  and the T002 set: same results as the baseline
- [x] T008 Create `frontend/tests/a11y/motion.spec.ts` with `test.use({ reducedMotion:
  'no-preference' })` and helpers only (tests come per story): `runningOn(locator)` (the number of
  animations whose effect targets the element or its pseudo-elements, by `evaluate`), `settle(locator)`
  (await every such animation's `finished`, ignoring rejections), `isInert(locator)`,
  `pageInert(page)` (whether `.site-header`, `#main` or `.site-footer` is `inert`),
  `visibleAtCentre(locator)` (`document.elementFromPoint` at the element's centre is the element or
  inside it), and `motionOff(page, mode)` for `reduce`, `forced-colors` and `more-contrast` through
  `page.emulateMedia`. Reuse `expandPlayer`, `collapsePlayer`, `waitForHydration` from
  `support.ts` and `signIn`/`freshSession` from `session-fixture.ts`; never `page.clock`. Doc
  comment: the one spec that runs with motion on, and what it proves (019 R13)

**Checkpoint**: `pnpm lint` green; the T002 set green; nothing on screen has changed yet except
that existing motions take their timing from tokens.

---

## Phase 3: User Story 1, the full player slides up and back down (Priority: P1)

**Goal**: FR-012 to FR-014 with FR-002 to FR-005, FR-008, FR-009.

**Independent test**: spec US1.

### Tests first

- [x] T009 [US1] In `frontend/tests/a11y/motion.spec.ts`, describe "the full player" (serial,
  signed in, a book playing, widths 1440 and 390): (a) expand: straight after the press the view
  has a running animation, its heading is focused, `pageInert` is true; after `settle` the view's
  `translate` is `0px` (or `none`); (b) collapse by «Згорнути»: straight after the press
  `aria-expanded` is `false`, `pageInert` is false, the view is `inert` and has a running
  animation, the bar's expand control is focused and `visibleAtCentre`, and the view's subtree is
  absent from `page.accessibility.snapshot()`; after `settle` the view has no content; (c) the same
  by Escape and by following a history entry out of it; (d) expand then collapse within 100 ms:
  it ends collapsed, nothing inert, no view content after `settle`; and collapse then expand: it
  ends expanded with the heading focused; (e) a click on the page, at a point the leaving view
  still covers, straight after collapse, reaches the page's element there; (f) at a short viewport
  (`setViewportSize({ width: 800, height: 400 })`) expand and collapse run no animation on the
  view. Run it: (a) to (e) fail (no animation)

### Implementation

- [x] T010 [US1] In `frontend/src/player/Player.tsx` (as 018 left it): `const presence =
  usePresence(expanded, view)`; render the view's content while `presence.present` instead of while
  `expanded`, and its `hidden` from `!presence.present`; while `presence.leaving` set `inert` and
  `data-leaving` on the view. Leave `useInertPage`, the heading focus effect, the return focus
  effect, `aria-expanded` and Escape keyed on `expanded` (research R6). Pass a flag to the region
  (`data-view-leaving`) while leaving, for the bar's stacking. Doc comment beside the presence:
  focus and the page's `inert` follow `expanded`, the picture follows `present` (019 FR-002, R6)
- [x] T011 [US1] In `frontend/src/styles/player.css`: the view takes `translate: 0 0` with
  `transition: translate var(--duration-view) var(--ease-enter)`, `@starting-style` (for the view
  not `[hidden]`) `translate: 0 100%`, and `[data-leaving]` `translate: 0 100%` with
  `transition-duration: var(--duration-view-exit)` and `transition-timing-function:
  var(--ease-exit)`. The bar, when shown, enters from `opacity: 0; translate: 0 var(--rise-small)`
  by `@starting-style` on `var(--duration-panel) var(--ease-enter)`, and under
  `[data-view-leaving]` is stacked above the view (`position: relative; z-index` one above the
  view's). Inside `@media (max-height: 30em)` the view has `transition: none` and no
  `@starting-style` offset (FR-014). Comment on each rule with its FR. T009 passes
- [x] T012 [US1] Run `pnpm --filter frontend exec playwright test tests/a11y/player.spec.ts
  tests/a11y/player-full-open.spec.ts tests/a11y/player-layout.spec.ts tests/a11y/history-link.spec.ts
  tests/a11y/player-close.spec.ts`: same results as the baseline (motion is off there, so the view
  must open and close exactly as before)

**Checkpoint**: the full player moves with motion on and behaves as before with it off.

---

## Phase 4: User Story 2, sheets, menus and panels come and go smoothly (Priority: P1)

**Goal**: FR-015 to FR-017 with FR-002 to FR-005, FR-008, FR-009.

**Independent test**: spec US2.

### Tests first

- [x] T013 [US2] In `motion.spec.ts`, describe "sheets" (serial, signed in, full player open): for
  «Швидкість», «Таймер», «Крок перемотки» and «Нотатка», at 390 and at 1440: straight after the
  press of the opener the dialog is open, has a running animation, and focus is where 018 puts it;
  straight after Escape the dialog has no `open` attribute, is `inert`, has a running animation,
  the opener is focused and the full player's content is not inert; after `settle` there is no
  `dialog.sheet` in the document. At 390 the entering dialog's computed `translate` is not `0px` on
  the first frame (`requestAnimationFrame` then read); at 1440 its `opacity` is below 1. Also: close
  by the backdrop and by a choice («1,25×»), same end; the note's moment editor opened and closed
  leaves the note sheet open and focus on the editor's opener; a press on the dock straight after
  closing a sheet at 390 reaches the dock item under the leaving sheet; a press on a chip straight
  after opening «Швидкість» (during its entrance) changes the speed (FR-004); pressing the opener
  again within 100 ms of Escape leaves the dialog `open`, not `inert`, with focus inside it, and
  after `settle` it is still in the document (FR-008). Run it: it fails
- [x] T014 [US2] In the same file, describe "menus": the drawer at 390 (open by «Меню»: running
  animation, close button focused; Escape: not `open`, `inert`, «Меню» focused, page reachable,
  gone after `settle`); the avatar panel at 1440 signed in (`openAccountPanel`: running animation,
  as today's focus; close by Escape and by Tab out: `hidden`, `inert` at once, a running animation,
  then `display: none` after `settle`). Run it: it fails

### Implementation

- [x] T015 [US2] In `frontend/src/player/PlayerSheet.tsx`: read `useLeaving()`; attach `exitRef` to
  the dialog only when `topLayerExitSupported()` (research R5); when `leaving` turns true, in one
  effect call `dialog.close()` if it is open, set `inert` and `data-leaving`, and give focus back
  to the opener through a `giveBack()` shared with the unmount cleanup and guarded by a ref so it
  runs once (the opener still read at that moment, the 016 gotcha). `onCancel`, the close button and
  the backdrop keep calling `onClose`. When `leaving` turns false again (reopened during its exit,
  FR-008), call `showModal()` again, clear `inert` and `data-leaving`, and focus as on open; the
  dialog is still displayed, so its transition turns back from where it is. Update the doc
  comment's "Closing, whichever way it happens" paragraph: the close is at once, the picture leaves
  after (019 FR-017, R5)
- [x] T016 [P] [US2] Wrap each sheet in `<Leaving open={...}>` instead of `{open && ...}`:
  `frontend/src/player/SpeedSheet.tsx`, `frontend/src/player/SleepTimerControl.tsx`,
  `frontend/src/player/PlayerSettings.tsx`, `frontend/src/notes/NoteSheet.tsx` (the note sheet
  where it is rendered, and its `editing` moment editor), `frontend/src/notes/NoteList.tsx` (the
  `choosing` moment editor). Any other `{x && <…Sheet` found by `grep -rn "&& <.*Sheet\|&& (\s*$"
  frontend/src` that renders a `PlayerSheet` gets the same
- [x] T017 [US2] In `frontend/src/styles/player.css`, the sheet per contracts/motion.md section 1:
  phone (`translate` from `0 100%`), above the opener from 40em (`opacity` and `translate` by
  `--rise-small`), centred (`opacity` and `scale: 0.96`); entrance by `@starting-style` on
  `.sheet[open]`, exit on `.sheet:not([open])`, with `display` and `overlay` in the transition and
  `transition-behavior: allow-discrete`; `::backdrop`'s `background-color` from `transparent` the
  same way. Entrance durations `--duration-sheet` (phone) and `--duration-panel` (wide), exits the
  `-exit` tokens, easings `--ease-enter` and `--ease-exit`. T013 passes
- [x] T018 [US2] In `frontend/src/components/NavDrawer.tsx` do what T015 did (read `useLeaving`,
  `exitRef` when supported, close, `inert`, focus back to «Меню» at once through a shared guarded
  `giveBack()`, and `showModal()` with the close button focused again when reopened during the
  exit); in `frontend/src/components/MenuButton.tsx` wrap it in `<Leaving open={open}>`. In
  `frontend/src/styles/shell.css` replace the `nav-drawer-in` keyframes with the transition of
  contracts/motion.md (`translate: 100% 0` in and out, `display` and `overlay` allow-discrete,
  backdrop fading); remove the `prefers-reduced-motion: no-preference` wrapper that held the
  keyframes, since the tokens now turn it off
- [x] T019 [US2] In `frontend/src/components/SessionMenu.tsx` add `inert={!open}` beside
  `hidden={!open}` on the panel (research R7). In `shell.css` give `.session-menu__panel`
  `transition-property: opacity, translate, display`, `transition-behavior: allow-discrete`,
  durations and easings per contracts/motion.md, `@starting-style` for the shown panel, and
  `opacity: 0; translate: 0 calc(-1 * var(--rise-small))` beside the existing `display: none` in
  `[hidden]`. T014 passes
- [x] T020 [US2] Run `pnpm --filter frontend exec playwright test tests/a11y/player-sheets.spec.ts
  tests/a11y/player-settings.spec.ts tests/a11y/player-sleep-timer.spec.ts tests/a11y/notes.spec.ts
  tests/a11y/note-moments.spec.ts tests/a11y/note-drafts.spec.ts tests/a11y/nav-drawer.spec.ts
  tests/a11y/signed-in.spec.ts tests/a11y/shell.spec.ts`: same results as the baseline

**Checkpoint**: every sheet and menu enters and leaves with motion on; with it off they are as
before.

---

## Phase 5: User Story 3, arriving at a chapter from the history (Priority: P2)

**Goal**: FR-018 to FR-020.

**Independent test**: spec US3.

### Tests first

- [x] T021 [US3] In `motion.spec.ts`, describe "history" (serial, signed in, the eight-chapter book
  with some history): (a) hover an entry (not its button): its computed `background-color` reaches
  `--surface-raised`'s value, its link's `text-decoration-line` is `none`, its `cursor` is `pointer`
  over the details line; hovering «Слухати звідси» leaves the entry's background as resting; (b)
  press an entry in the player on the home page: the row is focused as soon as the book page is
  there (before any `settle`), `document.documentElement.style.scrollBehavior` is empty after
  arrival, and within 2 s the row has a running `chapter-arrival` animation; after `settle` the
  row's background equals its resting value and it has no `box-shadow`; (c) press an entry in the
  book page's own history: the window's `scrollY` passes through at least one value between start
  and end (sampled each frame), and the light runs; (d) press the same entry again: the light runs
  again from `currentTime` near 0; (e) open `…#chapter-3` directly: the row's animation is paused
  at 0 (no light on a direct load). Run it: it fails
- [x] T022 [US3] Rewrite `frontend/tests/a11y/history-link.spec.ts` "calm: nothing animates,
  reduced motion or not" as "calm without motion": for `reduce`, `forced-colors: active` and
  `contrast: more` in turn, after an arrival the row has no running animation and has the still
  bar (`border-inline-start-width` 4px), and the document's `scroll-behavior` is not `smooth`. The
  other tests of the file run with the suite's default and keep asserting the still mark

### Implementation

- [x] T023 [P] [US3] In `frontend/src/styles/tokens.css` add `--arrival-light` with the colours
  (research R11), chosen so the five pairs of data-model.md section 1 pass; add those pairs to
  `CONTRAST_FLOORS` in `frontend/scripts/check-design-tokens.mjs` with the reason «019 FR-019, the
  arrival's light»; record them with measured ratios in prose in
  `specs/003-visual-identity/data-model.md`. `pnpm lint` passes
- [x] T024 [US3] In `frontend/src/styles/player.css`, the history entry per contracts/motion.md
  section 3: hover `background-color: var(--surface-raised); border-color: var(--border-control)`;
  delete the hover underline rule; `cursor: pointer` on `.history-entry`; transition of
  `background-color` and `border-color` on `--duration-state` and `--ease-state`. Update the
  comment (019 FR-018)
- [x] T025 [US3] In `frontend/src/styles/catalogue.css`: move 016's still bar
  (`.chapters__item.chapters__item--arrived` border and padding, and its phone-width padding) inside
  `@media (prefers-reduced-motion: reduce), (forced-colors: active), (prefers-contrast: more)` with
  the cross-reference comment of contracts/motion.md section 4; keep the forced-colours
  `CanvasText` rule; add `@keyframes chapter-arrival` (research R11) and, outside the query,
  `.chapters__item.chapters__item--arrived { animation: chapter-arrival var(--duration-arrival)
  var(--ease-state) paused; }`; give `.chapters__item` transitions of `background-color` and
  `border-color` on `--duration-state`. Rewrite the comment that says "no animation, no transition,
  whatever the motion preference" to say what is true now
- [x] T026 [US3] In `frontend/src/history/HistoryList.tsx`, in the entry link's click handler (the
  one that sends 016's collapse request), when `motionAllowed()` and the click is a plain one (no
  modifier, primary button: the same test the router uses), set
  `document.documentElement.style.scrollBehavior = 'smooth'` before the navigation; comment why
  (research R11: the router scrolls to the hash itself, instantly, before the hook runs)
- [x] T027 [US3] In `frontend/src/catalogue/useChapterArrival.ts`: after focusing with
  `preventScroll`, measure whether the row is already centred, call `scrollIntoView({ block:
  'center', behavior: motionAllowed() ? 'smooth' : 'auto' })`, then clear
  `document.documentElement.style.scrollBehavior`; when motion is allowed, wait for the scroll to end
  (data-model.md section 6: `scrollend` once, 1000 ms, or at once) and restart the row's
  `chapter-arrival` animation (`currentTime = 0`, `play()`); clean the listener and the timer up in
  the effect's cleanup. Update the doc comment ("Instant, in every motion preference" no longer
  holds; 019 FR-019, FR-020). T021 and T022 pass
- [x] T028 [US3] Run `pnpm --filter frontend exec playwright test tests/a11y/history-link.spec.ts
  tests/a11y/listening-history.spec.ts tests/a11y/chapter-titles.spec.ts tests/a11y/book.spec.ts
  tests/a11y/contrast.spec.ts tests/a11y/high-contrast.spec.ts`: green

**Checkpoint**: the entry's hover and the arrival's glide and light work with motion on; with it
off 016's arrival is unchanged.

---

## Phase 6: User Story 4, a skip press is readable (Priority: P2)

**Goal**: FR-021, FR-022.

**Independent test**: spec US4.

### Tests first

- [x] T029 [US4] In `frontend/tests/a11y/player-settings.spec.ts` (the describe opted in by T007)
  and in `motion.spec.ts`: one press of «Вперед на 10 секунд» shows «+10» whose `opacity` is 1 at
  300 ms (read by `getAnimations()[0].currentTime` and computed style) and whose animation's
  duration is 1000 ms; three presses within 600 ms show «+10», «+20», «+30» in turn and never two
  confirmations at once on that button; a press of «Назад» meanwhile shows «−10» over its own
  button; after the confirmation has gone a press shows «+10» again; with the skip step changed to
  30 s, two quick presses show «+60». With `forcedColors: 'active'` and with `contrast: 'more'`, no
  confirmation is added. Update every existing assertion of the confirmation's text that pressed
  more than once in a second. Run them: they fail

### Implementation

- [x] T030 [US4] In `frontend/src/player/SkipButton.tsx` keep `presses` as the key and add `total`
  per data-model.md section 5; `press()` adds `seconds` to `total` when a confirmation is showing
  and starts from `seconds` otherwise; `onAnimationEnd` sets `total` to null; the text is `+${total}`
  or `−${total}` (U+2212). Update the doc comment (019 FR-021, FR-022, clarification 3). In
  `frontend/src/styles/player.css` replace the `skip-confirm` keyframes with research R9's (hold
  to 40 percent, rise by `--rise-confirm`) and update the comment above `.skip__confirm` (about a
  second, about 1.5 lines). T029 passes

**Checkpoint**: the confirmation is readable and sums repeated presses.

---

## Phase 7: User Story 5, controls change state smoothly (Priority: P3)

**Goal**: FR-023 to FR-025.

**Independent test**: spec US5.

### Tests first

- [x] T031 [US5] In `motion.spec.ts`, describe "controls": hovering a `.player__button`, a
  `.dock-item`, a `.player-tab` and a `.pill-link` starts a running transition on the element whose
  property is a colour or background; pressing (mouse down, held) a `.player__button` gives a
  computed `scale` of `0.97` after `settle` and `1` after release; a chapter row in the player's list
  and a `.chip__face` transition `background-color` when checked or hovered; focusing a button by
  Tab gives its full `outline-width` on the next frame and no running animation whose property is
  `outline`; the closing message: after «Закрити» it has a running animation; after it goes by
  itself (wait out 018's timeout) it has a running exit, is `inert`, and is gone after `settle`;
  when listening resumes from it, it is gone at once. Run it: it fails

### Implementation

- [x] T032 [P] [US5] In `frontend/src/styles/base.css` add the `:where(...)` rule of research R10
  and contracts/motion.md section 2, with a comment that `outline` is absent on purpose (019
  FR-024) and that zero specificity lets component transitions win. Add the press rule for the
  compact buttons listed there (`:active:not([aria-disabled='true'])`, `scale: var(--press-scale)`)
  in `base.css` too, listing them by class
- [x] T033 [P] [US5] In `frontend/src/styles/player.css` give `.player__chapter-button`, `.chip__face`
  and `.player-tab` the transitions of contracts/motion.md section 2 where their own rules would
  otherwise override the base rule (check computed style), and the closing message: replace
  `player-closed-in` with the entrance by `@starting-style` (`opacity: 0; translate: 0
  var(--rise-small)`) and an exit on `[data-leaving]` per contracts/motion.md, durations
  `--duration-panel` and `--duration-panel-exit`
- [x] T034 [US5] In `frontend/src/player/Player.tsx` keep the last notice while
  `usePresence(notice !== null, noticeRef)` is leaving (a `shownNotice` state that only follows a
  non-null notice), render it with `inert` and `data-leaving` while leaving, and leave the path
  where a book starts again rendering the bar at once (research R8, FR-025). Keep 018's hold on
  pointer and focus: the exit starts only when 018 clears the notice. T031 passes
- [x] T035 [US5] Run `pnpm --filter frontend exec playwright test tests/a11y/player-close.spec.ts
  tests/a11y/player-controls.spec.ts tests/a11y/target-size.spec.ts tests/a11y/contrast.spec.ts
  tests/a11y/book-card-states.spec.ts tests/a11y/catalogue.spec.ts`: green

**Checkpoint**: every control's state change is smooth with motion on, and instant with it off.

---

## Phase 8: User Story 6, pages cross-fade (Priority: P3)

**Goal**: FR-026 to FR-028. **Dropped in review (T045)**: T036 to T038 were built and removed again,
because a press during the fade is lost (T039's gate, FR-002). Not shipped; see `docs/BACKLOG.md`.

**Independent test**: spec US6.

### Tests first

- [x] T036 [US6] In `motion.spec.ts`, describe "pages": (a) from the catalogue follow a book's
  link: during the navigation `document.getAnimations()` contains animations whose
  `effect.pseudoElement` starts with `::view-transition` and names `page`, none naming `root`; the
  header, the footer and the player have no `view-transition-name`; after they finish, focus and
  `scrollY` are what `book.spec.ts` expects; (b) follow an entry of the book page's own history
  (hash only): no `::view-transition` animation; (c) change the catalogue page (`?page=2`, with
  `paging-fixture.ts`): no `::view-transition` animation (search only); (d) a click on a link of the
  new page within 50 ms of the first navigation reaches it (the address changes again); (e) with
  `reduce`, a navigation creates no running `::view-transition` animation; (f) `goBack()` works and
  ends on the previous page with today's focus. Run it: it fails

### Implementation

- [x] T037 [US6] In `frontend/src/root.tsx` wrap the page column inside `<main>` in React's
  `<ViewTransition name="page" update={pageChanged ? 'page' : 'none'}>` per data-model.md section 7,
  with `shownPath` a ref assigned in a `useLayoutEffect` on `pathname`, and a comment: why React's
  component and not the router's deprecated `viewTransition` (research R12), why the ref is read in
  render, and that the banner, the footer and the player are outside on purpose (FR-026)
- [x] T038 [US6] In `frontend/src/styles/base.css` add `::view-transition-group(page) { animation:
  none; }` and, for `::view-transition-old(page)` and `::view-transition-new(page)`,
  `animation-duration: var(--duration-page)` and `animation-timing-function: var(--ease-state)`,
  with a comment (the group must not morph between pages of different heights; the tokens' switch
  makes the fade instant). T036 passes
- [x] T039 [US6] The gate (FR-028, SC-009, research R12): with a script in the scratch directory
  (not committed) using Playwright with motion on, a cold cache (new context each run) and 10 runs
  each, measure the time from the click on a catalogue card to the book page's heading being
  focused, and from the book page to an author page, with the boundary and with it removed. Record
  the medians in the commit message. If either median difference is over 50 ms, or T036 (d) fails
  because a press during the fade is lost (FR-002), revert T036 to T038,
  mark US6 as not shipped in `docs/BACKLOG.md` with the numbers, and continue with the Polish phase

**Checkpoint**: pages cross-fade without holding anything back, or the story is recorded as not
shipped.

---

## Phase 9: Polish and cross-cutting

- [x] T040 [P] In `motion.spec.ts`, describe "motion off": for each of `reduce`, `forced-colors:
  active` and `contrast: more`, open and close the full player, a sheet, the drawer, the avatar
  panel, follow a link and arrive at a chapter, and assert zero running animations and transitions
  on each element straight after each press (SC-002)
- [x] T041 Screenshots at 1440, 1024 and 390 of the catalogue, a book page, the full player, each
  sheet open, the drawer and the avatar panel, with motion off, compared with the same pages before
  this feature (the owner wants every page looked at): nothing has moved at rest. Fix anything that
  differs
- [x] T042 [P] `CLAUDE.md` Gotchas: one entry for "the suite runs with motion off by default
  (`reducedMotion: 'reduce'` in `playwright.config.ts`); a spec that needs motion opts in, and only
  `motion.spec.ts` proves entrances and exits"; one for "a sheet or the drawer closes at once and
  only its picture leaves: focus and `inert` never wait for an exit (`motion/presence.tsx`); a new
  sheet goes in a `<Leaving>`, never `{open && ...}`"; one for "every duration and easing is a token
  (check 7), and the motion-off query is written in three places that must agree". Run `pnpm exec
  prettier --write CLAUDE.md`
- [x] T043 [P] `docs/BACKLOG.md`: a row for the manual pass of `specs/019-motion/manual-verification.md`
  (Safari, Firefox, VoiceOver, TalkBack), and, if T039 dropped US6, that row
- [x] T044 Full checks: `dotnet format backend/VoxLib.slnx --verify-no-changes`, `pnpm format:check
  && pnpm lint && pnpm build`, `pnpm --filter frontend test:unit`, then `pnpm --filter frontend
  test:a11y` twice in a row with the API restarted before each (the account rate limit): both runs
  green apart from the baseline's known flaky cases (SC-008)

---

## Dependencies

- Phase 1 before Phase 2; Phase 2 (T003 to T008) before every story.
- US1 (T009 to T012) before US2: US2 reuses `presence.tsx` as US1 proved it.
- US3, US4, US5 each depend only on Phase 2; US5's T034 edits `Player.tsx` after US1's T010.
- US6 last; T039's gate removed it (T045).
- Polish after every story that ships.

## Parallel opportunities

- T005 and T006 (different new files).
- T016 (five caller files) once T015 is done.
- T023 with T024 (different files); T032 with T033.
- T042 with T043.

## Implementation strategy

One Sonnet implementation agent, high effort, for the whole feature in this order, with the full
suite run once at the end (T044). US1 and US2 together are the owner's headline request; if time
runs short, ship them with Phase 2 and continue the rest in the same branch.

---

## Phase 10: Review and converge

Review of `feature/player-redesign...feature/motion` and convergence against spec, plan and tasks
(2026-12-11). Each finding below was reproduced in the browser with a throwaway Playwright spec
(deleted) or read in the code. Everything else checked holds: focus, `inert`, `aria-expanded` and
the page lock follow the press on every exit path of the view, the sheets, the drawer, the avatar
panel and the closing message; reopening during an exit turns back; leaving elements are out of
the accessibility tree and let presses through; the off switch zeroes every duration in all three
modes; check 7 and the token matrix pass. Mid-animation frames looked at: the view rising and
falling with the bar above it at 1440, a phone sheet rising and sinking at 390.

- [x] T045 HIGH. Drop US6 (the page cross-fade), as T039's gate requires: a press made during the
  fade is lost (FR-002, FR-027, US6 AC4 and AC6; contradicts). While a view transition is active,
  Chromium hit-tests every point of the window to `<html>`: `elementFromPoint` returned `HTML` over
  the banner and over the page for 350 to 800 ms after each in-site navigation, and a real
  `page.mouse.click` on a link 0, 80 and 160 ms into the fade reached `HTML` and did nothing.
  `::view-transition { pointer-events: none }` and zeroing the root's animations did not change it.
  It happens with motion off too: `update` is `'page'` whatever the preference, so React still
  starts a transition (0 s for `page`) and the root's default 250 ms animations run under it, which
  `moving()` in `motion.spec.ts` hides by filtering out `(root)`. The spec's "a link of the new
  page works at once, in the middle of the fade" passes only because `locator.click()` waits until
  the link is the hit target. Remove: `<ViewTransition>`, `shownPath`, `pageChanged` and their
  comment in `frontend/src/root.tsx`; the "page cross-fade" block in `frontend/src/styles/base.css`;
  `--duration-page` and its off-switch line in `frontend/src/styles/tokens.css`; the "pages"
  describe and the `(root)` exclusion in `moving()` in `frontend/tests/a11y/motion.spec.ts` (keep
  the motion-off step "A link: no fade of the page", which must then pass with no filter); the
  cross-fade sentences in the third 019 gotcha of `CLAUDE.md` (then `pnpm exec prettier --write
  CLAUDE.md`). Add a `docs/BACKLOG.md` row: "019 US6 not shipped: Chromium drops pointer input for
  the whole of a view transition (measured 350 to 800 ms per navigation); revisit when hit testing
  during a transition reaches the live page". Verify: `pnpm lint`, `pnpm build`, and
  `pnpm --filter frontend exec playwright test tests/a11y/motion.spec.ts tests/a11y/book.spec.ts
  tests/a11y/history-link.spec.ts` green
- [x] T046 MEDIUM. The skip confirmation comes back with no press, and the next press over-counts
  (FR-022, US4 AC4; contradicts). The bar is `display: none` while the full player is open, which
  cancels the confirmation's animation without `animationend`, so `total` in
  `frontend/src/player/SkipButton.tsx` is never cleared: press «Вперед на 10 секунд» on the bar,
  expand within a second, collapse, and «+10» rises again from the bar unpressed; one press then
  reads «+20» (reproduced). Clear `total` on the native `animationcancel` event of the
  `.skip__confirm` span, attached through a ref callback (React has no `onAnimationCancel`), and
  also when `useMotionAllowed()` turns false while a confirmation is held. Add to the "skip
  confirmation" describe of `frontend/tests/a11y/motion.spec.ts`: press the bar's forward button,
  expand, collapse, assert the bar has no `.skip__confirm`, then one press reads «+10»
- [x] T047 LOW. A chapter address opened directly or reloaded marks nothing where motion is
  allowed (016 FR-018 "the highlight is drawn once scripts run", 016 FR-019; partial). The class
  is drawn but its `chapter-arrival` animation stays paused at 0 and the still bar exists only
  under the motion-off query, so the row looks like any other; `motion.spec.ts` "opened by its
  address, the row is marked and nothing lights" asserts only the class. In
  `frontend/src/catalogue/useChapterArrival.ts`, when the page is first hydrated with a hash that
  names a row (`arrivalTarget(hash)` not null, not an in-site arrival), play the light once with
  no glide and no focus change (the browser has already scrolled there); then change that test to
  expect one run of the light from `currentTime` near 0. If the owner prefers no light on load,
  record that as a clarification in `specs/019-motion/spec.md` instead and leave the code
- [x] T048 LOW. `frontend/tests/a11y/history-link.spec.ts` "an entry answers the pointer" compares
  the entry's fill with literal `rgb(37, 51, 108)` and `rgb(13, 21, 52)`, which breaks on any token
  change without anything being wrong. Resolve `--surface-raised` and `--surface-sunk` through a
  probe element, as `motion.spec.ts` does, and compare with those

## Phase 11: Round 2 (owner, 2026-12-11)

- [x] T049 The skip confirmation «+10» rises higher: `--rise-confirm` is `3em` (was `1.5em`), the
  duration `--duration-confirm` stays 1000ms. `data-model.md`, `plan.md`, `research.md` R9 and
  FR-021 are updated; no test pinned the old value.
- [x] T050 The closing message is a Sonner toast since 018 round 2 (T060), so its enter and exit
  motion (`.player-closed`, the leaving state, its keyframes and its motion test) is dropped; the
  toast stylesheet turns Sonner's own transition off under `prefers-reduced-motion`, which
  `player-close.spec.ts` "appears without motion when motion is reduced" proves.
