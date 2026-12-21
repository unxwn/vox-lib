# Research: The Phone Player as a Sheet

Decisions taken while planning, each with what was rejected and why. Numbers are referenced from
plan.md, data-model.md, contracts/ui.md and tasks.md as R1, R2 and so on. The spec's clarifications
of 2026-12-21 are taken as given here. Support data is from MDN's browser-compat-data (main branch,
read 2026-12-21) and the WebKit bug tracker; measurements are from the current site in Chromium
(Playwright 1.66, `isMobile` and `hasTouch`) on 2026-12-21.

## R1. What the phone view is today, measured

The expanded view at four sizes, signed in, eight-chapter book (`stratehiia-i-taktyka-liderstva`),
motion off. Tops and heights in CSS pixels.

| Viewport  | «Згорнути» | Cover          | Stage    | Dock     | Panel top | Tab list | First rows          |
| --------- | ---------- | -------------- | -------- | -------- | --------- | -------- | ------------------- |
| 390 × 844 | 8, 44      | 64, 170        | 246, 261 | 519, 138 | 669       | 686, 54  | 752, 800 (44 each)  |
| 390 × 664 | 8, 44      | 60, 82         | 150, 245 | 403, 126 | 537       | 554, 54  | 620 (one whole row) |
| 375 × 667 | 8, 44      | 60, 85         | 153, 245 | 406, 126 | 540       | 557, 54  | 623 (one whole row) |
| 320 × 568 | 8, 44      | 60, 80 (floor) | 148, 297 | 453, 126 | 587       | 604, 54  | below the edge      |

- 390 × 664 is about what an iPhone shows in Chrome once its two bars are drawn, so the owner sees
  exactly one row: the defect as reported. The cover is already within 2 px of its 80 px floor
  (`--player-art-floor`), so no rearrangement of the same blocks can show a second row there; this is
  why clarification 3 keeps one row on such screens and makes «Список» the fix.
- Rows are 44 px with a 4 px gap (a 48 px pitch); the panel's head before the first row is 16 px of
  padding, 1 px of border, the 54 px tab list and its 12 px margin.
- Tabs at 320 are 79 px each: no room for a 44 px button in the tab row (clarification 1).
- `(pointer: coarse)`, `(any-pointer: coarse)` and `(hover: none)` all match in a Playwright context
  with `isMobile: true, hasTouch: true`, so the browser suite can test the touch-only parts (R6).

## R2. Why today's swipe is jerky, and why it starts in so few places

**The jerk** (all browsers): `useSwipeToCollapse.ts` moves `.player__view` with an inline
`transform` while the finger is down. On a release that folds, it calls `settle()` (clearing the
transform) and then `collapse()`. For one frame the view is back at the top, and then 019's exit,
`.player__view[data-leaving] { translate: 0 100% }`, starts from the top at its fixed
`--duration-view-exit` with `--ease-exit` (slow start). The place and the speed of the release are
thrown away. The spring back is a fixed 200 ms transition, also blind to the speed.

**The dead zones** (WebKit, so Safari and every iOS browser including Chrome): the hook only starts
on `START` (`.player__collapse, .player__art, .player__heading, .player__byline`), and those carry
`touch-action: pan-down pinch-zoom` so the browser does not take the finger for a scroll.
browser-compat-data: Safari and Safari iOS support `touch-action` values `auto`, `manipulation`,
`none`, `pan-x`, `pan-y` and `pinch-zoom` (Safari 13, iOS 9.3/13); `pan-up`, `pan-down`, `pan-left`
and `pan-right` are `version_added: false`. An unknown value invalidates the whole declaration, so
on iOS those elements have `touch-action: auto`; WebKit then begins its own pan and sends
`pointercancel`, which ends the hook's drag. Whether a given spot works depends on whether WebKit
commits to a pan before the hook's 8 px slop: hence "only on the cover, the title or «Згорнути», and
not beside the cover". The browser suite drives touch only through Chromium's CDP, where `pan-down`
is supported, so none of this was ever seen in a test.

**Conclusion**: patching the hook (a non-passive `touchmove` with `preventDefault`, a velocity-based
release, an exit that starts from the finger's place) would fix the dead zones and the jump, but the
physics would still be hand-made: the follow, the fling, the settling and the spring would all be
ours, and would never match the phone's own feel. The owner's agreed route, the phone's scrolling,
gives all four for free (R3). The hook is removed, with its `touch-action` rules and the
`data-scrolled` attribute.

## R3. The sheet is one native scroll container that snaps

**Decision**: in the phone band (`(max-width: 59.99em) and (min-height: 30.01em)`, 018's one-column
layout) `.player__scroller` becomes the sheet: `overflow-y: auto; overscroll-behavior: contain;
scroll-snap-type: y mandatory`. Its content, top to bottom:

1. `.player__dismiss`, an empty, transparent block exactly the scroller's height, `scroll-snap-align:
   start`. Present only `@media (pointer: coarse)` (clarification 5). Scrolled to (scrollTop 0), the
   sheet is entirely below the screen: that is the fold.
2. `.player__sheet`, the player itself (backdrop, head, cover, controls, panel), on the site's ground.
   Two snap areas inside it:
   - «Плеєр»: `.player__snap`, an empty element spanning the grid rows from the head to the controls,
     `scroll-snap-align: start; scroll-snap-stop: always`. Its top is the sheet's top.
   - «Список»: `.player__chapters` (the panel), `scroll-snap-align: start; scroll-margin-top:
     var(--player-compact)`. The panel is exactly `100dvh - var(--player-compact)` tall, so this
     position is also the end of the scroll range.

The phone does the rest: the sheet follows the finger 1:1 (after the platform's tap slop), a release
carries its speed, and mandatory snapping settles it on the nearer or the flicked-to snap position.
Folding is "the scroll reached the dismiss area" (R6), so the fold continues from where the finger
let go; the 019 exit that follows moves a view whose content is already off the screen, so nothing
visible jumps.

**Support** (browser-compat-data): `scroll-snap-type` and `scroll-snap-align` Safari 11, Chrome 69;
`scroll-snap-stop: always` Safari 15, Chrome 75; `scroll-margin-top` Safari 14.1 (iOS 14.5);
`overscroll-behavior` Safari 16 (with the note that it has no effect on a scroller with nothing to
scroll), Chrome 63; `position: sticky` Safari 13. All are in every iOS the owner can have.

**Why snap areas no taller than the screen**: the spec (CSS Scroll Snap, "snapping boxes that
overflow the scrollport") lets a scroller rest anywhere inside a snap area larger than the screen.
WebKit implemented that in 2021 (bug 223021, fixed) but bug 253195 (open since 2023, iOS 16) reports
that scrolling inside such an area on iOS has no momentum and feels rough. If the sheet itself were a
snap area (it is taller than the screen) there would be no snapping between «Плеєр» and «Список» at
all, and the list would scroll without momentum. Hence the empty `.player__snap` instead of the
sheet, and a panel exactly one screen tall (with its margin) instead of a long one. Only at 320 × 568,
where the controls alone are taller than the screen, is `.player__snap` taller than the screen; there
the listener can rest anywhere between the head and the end of the row of actions, which is exactly
what makes the row of actions reachable (spec assumption).

**iOS snapping is directional**: WebKit bug 243582 (open, iOS 15 and later): with scroll snap on iOS
a swipe "moves from one item to the next" instead of a momentum scroll followed by a snap. For a
two-detent sheet that is the wanted behaviour, and `scroll-snap-stop: always` on «Плеєр» makes
Chromium agree: a fling from «Список» stops at «Плеєр» (FR-006).

**Precedent**: `pure-web-bottom-sheet` (viliket, GitHub) builds bottom sheets on exactly this: scroll
snap points, an implicit snap point at the bottom for swipe-to-dismiss, scroll-driven animations for
the rest, and states Safari 18.2 as its floor because its initial snap is set in CSS by a discrete
animation. We set the initial position by script (R6), which needs no such feature.

**Verdict**: native scroll snapping is viable on iOS for a two-detent sheet with a dismiss area, with
the three cautions above designed around. Motion stays rejected (019 R1): nothing found shows the
native route failing to follow a finger or to carry a fling on iOS; the open risk is only in the
nested list (R4) and in the exact feel, which the owner checks on the iPhone (quickstart.md).

**Rejected**: a hand-written drag (R2); Motion or any gesture library (owner, 019 R1); `touch-action:
pan-y` everywhere plus a hook (it fixes the dead zones but keeps hand-made physics);
`scrollsnapchange` events (Chrome 129, not in Safari) and `scroll-state()` container queries (Chrome
only) as the source of the resting place; `scroll-initial-target` (Chrome only) for the opening
position.

## R4. The list inside: not a scroller between the resting places, a scroller at «Список»

**Decision**: the selected tab panel (`.player__chapters > [role='tabpanel']`, and
`.player__chapter-list` when signed out) keeps the panel's remaining height, but in the phone band its
`overflow-y` is `hidden` at «Плеєр» and `auto` only at «Список» (`.player__view[data-detent='list']`),
with `overscroll-behavior-y: auto` (not `contain`) in the band.

- At «Плеєр» the list is not user-scrollable, so a push on its rows moves the sheet (FR-005). It is
  still scrollable by script, which R9 needs. `overflow: clip` was rejected for that reason.
- At «Список» the list scrolls under the compact row and the tabs, with the phone's own momentum. A
  pull down that starts with the list at its start chains to the sheet (scroll chaining starts at the
  edge, which is why the tab panel's `overscroll-behavior` is `auto` in the band), and the sheet moves
  to «Плеєр» and stops there (`scroll-snap-stop`). A pull that starts with the list scrolled scrolls
  the list only: both Chromium and WebKit latch a gesture to the scroller it started in, so the same
  gesture does not carry on into the sheet (spec US2 scenario 5).
- **Open risk, WebKit only**: whether iOS chains a pull from an inner overflow scroller at its start
  to the outer one, rather than rubber-banding the inner one, is the platform's behaviour that the
  "scroll bleed" of iOS modals shows to exist, but it cannot be tested here. If it rubber-bands
  instead, the listener reaches «Плеєр» by the head (a pull on the compact row always moves the sheet)
  or the list button; nothing is unreachable. Quickstart step 6 checks it.

**Rejected**: a long list as part of the sheet's own scrolling, with sticky tabs (an oversized snap
area, R3: no snapping between the resting places, no momentum on iOS); a free nested scroller at both
resting places (at «Плеєр» the list would scroll first and the sheet would never rise, the classic
nested-sheet failure).

## R5. The layout of the sheet

**Decision**, in the phone band only (contracts/ui.md section 2 has every value):

- `.player__view`: background transparent (the sheet carries the ground, so the page shows above the
  sheet while it is pulled down, as under any phone sheet; the page is inert and locked as today).
- `.player__sheet`: `position: relative; background-color: var(--ground)`.
- `.player__backdrop-frame` moves into `.player__sheet` as its first child (for every width, R11) and
  in the band is `position: sticky; top: 0; height: 100dvh; margin-bottom: -100dvh`: it covers the
  screen whenever the sheet's top is at or above the screen's top, and travels down with the sheet
  when it is pulled down. The stage's luminosity card keeps blending with it: no ancestor of the stage
  gains `z-index`, `opacity`, `filter` or `isolation` (the head's `z-index` is on a sibling).
- `.player__layout` stays the grid it is, with the head as row 1 and the panel as row 4:
  `grid-template-rows: var(--player-compact) minmax(var(--player-art-floor), var(--player-art-max))
  max-content calc(100dvh - var(--player-compact))`, `height: auto`, `max-height: calc(200dvh -
  var(--player-sheet-peek) - var(--player-compact))`, `min-height: min-content`, top padding 0.
  Grid track sizing grows the cover's track up to `--player-art-max` or until the grid would exceed
  its `max-height` (CSS Grid 12.6, "maximize tracks", redone against the max size), so the panel's top
  sits at `100dvh - --player-sheet-peek` from the sheet's top when the cover can give way, higher on a
  tall screen where the cover reaches its maximum (more rows show), and lower only when the cover is at
  its floor (`min-height: min-content` wins over `max-height`). **Fallback if a browser does not redo
  the maximize step against `max-height`** (the rows test of SC-002 fails): give the grid
  `height: calc(...)` instead of `max-height`, make the cover's track `minmax(var(--player-art-floor),
  1fr)` and cap the image with `max-height: var(--player-art-max)`.
- `--player-sheet-peek` is the panel's head on a phone plus two and a half rows: `calc(var(--space-2)
  + 1px + var(--target-min) + 2 * var(--space-1) + 2px + var(--space-2) + 2.5 * (var(--target-min) +
  var(--space-1)))`, 191 px. In the band the panel's top padding and the tab list's margin step down
  from `--space-4` and `--space-3` to `--space-2` (8 px), which the peek counts.
- Arithmetic (R1's heights, the new head of 60 px): at 390 × 844 the cover gets about 146 px and the
  tabs plus two rows and 22 px of a third show; at 390 × 664 and 375 × 667 the cover is at its floor
  and the first row starts at about 614 and 617, one whole row (SC-002); at 320 × 568 the panel starts
  below the edge (spec assumption).

## R6. The resting place in script: `usePlayerSheet`

**Decision**: a new hook `frontend/src/player/usePlayerSheet.ts` replaces `useSwipeToCollapse.ts`
(data-model.md section 2 has its contract). It:

- follows `SHEET_QUERY` (`(max-width: 59.99em) and (min-height: 30.01em)`) through
  `useSyncExternalStore`, server snapshot `false`;
- reads the positions from the DOM, never from CSS values: «Плеєр» is `.player__sheet`'s `offsetTop`
  (the dismiss area's height, 0 without one), «Список» is `scrollHeight - clientHeight`;
- on opening (a layout effect when the view's content mounts in the band) sets `scrollTop` to «Плеєр»
  before the first paint and only then counts the dismiss area, so the scroller's initial 0 is never
  taken for a fold;
- on `scroll` (passive): folds when a dismiss area exists and `scrollTop <= 1`, once, by the same
  `collapse()` «Згорнути» calls (FR-009, so focus, `inert`, the bar's return and 019's exit are those
  of «Згорнути»); otherwise sets the resting place to «Список» when `scrollTop` is past the midpoint
  of the two positions and «Плеєр» before it, changing React state only when it changes;
- `moveTo(detent)`: `scrollTo({ top, behavior: motionAllowed() ? 'smooth' : 'instant' })`, sets the
  resting place at once (the button's state and `inert` change at the press, 019 FR-002), and ignores
  the midpoint rule until the scroll reaches the target or the listener touches, wheels or presses a
  key that scrolls (`pointerdown`, `wheel`, `keydown` on the scroller cancel the wait);
- re-reads positions on `resize` (rotation, the browser's bars) and lets the browser re-snap;
- calls `onChange(next, previous)` before committing a change, so `Player` can move focus out of the
  part about to become inert while it is still focusable (FR-015).

`scrollend` (Safari 26.2, Chrome 114) is not needed and not used: the midpoint rule on `scroll` gives
the same answer at every rest.

## R7. Accessibility without the gesture

- **The list button** (clarification 1): `<button type="button" class="player__list-toggle"
  aria-label="Список на весь екран" aria-pressed={detent === 'list'}>` with `ExpandIcon` at «Плеєр» and
  `CollapseIcon` at «Список» (both 22, `player__icon`), in the head, after «Згорнути» and the compact
  row in DOM order. 44 × 44, round, opaque `--surface-sunk` fill and `--border-control` edge as
  «Згорнути» has, so it is measured on any backdrop. `aria-pressed` with a fixed name is the APG toggle
  button; it is not `aria-expanded` because nothing is shown or hidden by it (the panel is always
  there), and its name is not an action word because it is present in both states (contrast 018
  clarification 2).
- **Out of reach** (clarification 2, FR-014): at «Список» `inert` on `.player__collapse`
  and `.player__controls` (stage and dock); `.player__art` needs nothing (`alt=""`, never focusable); at «Плеєр» `inert` on
  `.player__compact`. Outside the band nothing is inert by this feature.
- **Focus rescue** (FR-015): `onChange` moves focus to the list button with `preventScroll` when
  `document.activeElement` is inside a part about to become inert.
- **Intents** (clarification 7, FR-013): `ChaptersAndNotes` gains `onWorkWithList?: () => void`.
  `TabbedPanel` calls it in each tab's `onClick` when `openedByOf(event) === 'pointer'`; the panel's
  root calls it on `focus` (React's bubbling focus) when the target is inside a tab panel or the
  signed-out list and `matches(':focus-visible')`. `Player` passes a callback that moves to «Список»
  only in the band and only from «Плеєр».
- **Escape and every other route**: unchanged, from either resting place (FR-016).
- **No live announcement of the resting place** (Principle I asks for state changes to be said): a
  press on the list button is answered by the button itself, whose pressed state the screen reader
  reads on the press; a change by gesture happens only under the listener's own finger or VoiceOver's
  own scroll, which VoiceOver already reports (the page position). A polite message for every change
  would repeat the button and speak during scrolling. The player's region keeps its announcements as
  they are.
- **Screen readers**: VoiceOver's three-finger scroll scrolls the sheet like a finger, and the
  midpoint rule updates the resting place; the button is the reliable path.

## R8. The decoration that follows the sheet

**Decision**: with motion allowed and where `@supports (animation-timeline: view())`, three
scroll-linked animations share one named view timeline, `view-timeline: --player-panel block` on
`.player__chapters`, made visible to the head and the cover by `timeline-scope: --player-panel` on
`.player__layout`:

| Element                    | Keyframes                                         | Range                                                                     |
| -------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------- |
| `.player__compact`         | `player-compact-in`: opacity 0 to 1               | `cover var(--player-sheet-peek) cover calc(100dvh - var(--player-compact))` |
| `.player__collapse`        | `player-collapse-out`: opacity 1 to 0             | the same                                                                  |
| `.player__art`             | `player-art-give-way`: opacity 1 to 0, scale 1 to 0.6, origin top | the same                                                  |

`animation-duration: auto`, `animation-timing-function: var(--ease-linear)`, `animation-fill-mode:
both`. The range ends exactly at «Список» (the panel's top at `--player-compact`); it starts at the
panel's top at the peek's height, so on a short phone, where the panel sits lower, the effect starts a
few pixels later. Nothing else is needed for correctness: the resting place's attribute already gives
the end states.

- **Support** (browser-compat-data): `animation-timeline`, `scroll()`, `view()`, `animation-range`,
  `view-timeline-name` Chrome 115, Safari 26 (iOS 26), Firefox 159; `timeline-scope` Chrome 116,
  Safari 26. On iOS 18 and earlier (and so Chrome on those iPhones) the block does not apply and the
  attribute rules below do the work.
- **Without it, and with motion off**: `.player__compact` is `opacity: 0` and becomes `opacity: 1` at
  `[data-detent='list']`, `.player__collapse` the reverse, each with `transition: opacity
  var(--duration-panel) var(--ease-state)`, which 019's switch makes instant. The cover is never
  animated; it slides under the head.
- **The off switch**: scroll-linked animations have no duration for 019's switch to zero, so the
  motion-off query (the same text as `MOTION_OFF_QUERY`) sets `animation: none` on the three elements,
  in the same block style 019 used for the arrival's still mark. This is decoration under Principle I:
  hidden from assistive technology (CSS only), never under text being read (the compact row's text
  only fades while the sheet is moving), off in all three modes, never flashing.
- **The token check** (check 7): no time literal and no easing keyword appear (`auto` and
  `var(--ease-linear)`).
- **Under motion off the finger is still followed** (clarification 6): `scroll-snap-type` is not
  turned off; only the button's glide (`behavior: 'instant'`) and the decoration are.

## R9. The playing chapter at «Плеєр»

**Decision**: `PlayerChapterList`'s effect (018 R10) changes in two ways. Its search for the list's
scroller stops at the first ancestor whose `overflowY` is `auto` or `hidden` (today only `auto`, which
at «Плеєр» would now skip the tab panel and scroll the sheet). In the phone band
(`matchMedia(SHEET_QUERY)`) it puts the playing row at the top of the list (`scrollTop` = the row's
offset) when the row is not inside the part of the list's box that is on the screen (the box clipped
to `window.innerHeight`), instead of centring it in the box, most of which is below the screen at
«Плеєр» (clarification 8). From 60em it centres as today.

## R10. Tokens

New in `tokens.css` (data-model.md section 4): `--player-compact: 3.75rem` (the head, 60 px),
`--player-compact-cover: 2rem` (32 by 48 cover in the compact row), `--player-sheet-peek` (R5). No new
colours: the compact row uses `--surface-raised`, `--heading`, `--text-muted`, `--border-structural`,
the toggle `--surface-sunk` and `--border-control`, all pairs already in the matrix.

## R11. Nothing changes from 60em, or below 30em tall

The DOM changes at every width, so each is neutralised outside the band:

- `.player__backdrop-frame` now sits in `.player__sheet` inside the scroller. Outside the band
  `.player__sheet` is `display: contents` and the frame stays `position: absolute; inset: 0`, whose
  containing block is the scroller (`position: absolute; inset: 0` in the view, and `position:
  relative` below 30em tall): the same box as before wherever the view does not scroll, which it does
  not at any size 018 measured.
- `.player__head` wraps the grabber, «Згорнути», the compact row and the list button. Outside the band
  it is `display: contents`, so «Згорнути» stays the grid item it is; the compact row, the list button,
  `.player__dismiss` and `.player__snap` are `display: none`.
- No scroll snapping, no `data-detent`, no `inert`, no intents outside the band: the hook reports
  `inBand: false` and `Player` passes nothing.
- `player-one-screen.spec.ts`, `player-layout.spec.ts` and `player-contrast.spec.ts` at 1024, 1280,
  1440 and 1920 must pass unchanged (SC-006).

## R12. Tests, and what cannot be tested here

- **Rewritten** `frontend/tests/a11y/player-swipe.spec.ts` (touch through CDP, as now): the fold from
  six starting places including beside the cover; the follow during the drag; the release sampled
  every frame (never upward before folding); the spring back; the flick; the slider and an open sheet
  not moving the sheet; the push from the rows to «Список»; the list scrolling at «Список»; the pull
  back to «Плеєр» only from the list's start; no fold from «Список» in one pull; two fingers.
- **New** `frontend/tests/a11y/player-sheet.spec.ts` (no touch needed): the two resting places'
  geometry at four phone sizes; the button (name, pressed state, focus, motion off is instant); the
  intents; `inert` at each resting place and the focus rescue; keyboard order; Escape from «Список»; the
  playing row at «Плеєр»; a desktop pointer at 600 × 800 (no dismiss area, the wheel never folds); the
  decoration running only with motion on and `@supports`; 60em and up unchanged.
- **Updated**: `player-one-screen.spec.ts` (on the phones the scroller now scrolls by design; rows are
  counted inside the screen, not inside the tab panel's box), and every phone spec that presses a tab
  and then a control above it (R7 makes the controls inert at «Список»): found by running the phone
  specs listed in tasks.md.
- **Not testable here**: WebKit. Playwright's WebKit cannot be installed in this container (missing
  host libraries), and WebKit on Linux is not iOS anyway (no UIScrollView, no iOS snapping, no Chrome
  for iOS). R2's dead zones, R3's iOS snapping, R4's chaining and the scroll-linked decoration on
  Safari 26 are checked by the owner on the iPhone after merge, with quickstart.md's list.
