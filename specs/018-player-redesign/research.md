# Research: The Expanded Player on One Screen

Decisions taken while planning, each with what was rejected and why. Numbers are referenced from
plan.md, contracts/ui.md and tasks.md as R1, R2 and so on. The clarifications of 2026-12-10 in
spec.md are taken as given here.

## R1. The bar and the view stay two elements; the region's state hides one of them

**Decision**: `Player.tsx` keeps its structure: one `<section class="player">` holding
`.player__bar` and, after it, `.player__view`. The `data-expanded` attribute the region already
carries is the one state: `.player[data-expanded] .player__bar { display: none; }` hides the bar
(gone from the accessibility tree, the Tab order and the pointer), and the view's `hidden`
attribute follows `expanded` as today. Both elements stay mounted while a book is loaded; the
view's contents still mount only while it is open, as today. The bar's transport, clock, volume and
speed stop being conditional on `!expanded` (they are hidden with the bar), which removes the
"no control exists twice" special cases from the bar's markup.

From 30em tall the view is `position: fixed; inset: 0; height: 100dvh` (today it is absolute,
above the bar, `height: calc(100dvh - 100%)`). Below 30em tall it stays in flow (R8).

**For 019 (motion)**: the view and the bar are separate boxes whose visibility is derived in CSS
from one attribute, so an enter or exit animation can be added by a second attribute (for example
`data-closing`, set for the length of the exit before `expanded` turns false) without moving
markup. Two constraints 019 must keep, recorded in plan.md: animate the view and the bar, never the
region (a `transform` or `filter` on `.player` would make it the containing block of the fixed
view, which would then shrink to the region's box); and keep the bar `display: none` (or `hidden`)
at rest while the view is open, so it is never reachable while invisible.

**Rejected**: unmounting the bar while expanded (019 could not animate it back, and the bar's
toggle would lose its identity as the return target); a separate top-level component for the view
(the inert, focus and Escape logic is shared and would have to be split for no gain).

## R2. The body padding is the bar's, and is frozen while the view is open

**Decision**: `useKeepContentAboveTheBar` measures `.player__bar`, not the region, and does not
update while `expanded` is true: the padding keeps the bar's last height. The closing message keeps
its own measurement as today.

**Why**: with the bar `display: none` the region's box shrinks to its border. Shrinking the body's
padding would shorten the page behind the view; a listener scrolled to the very end of a page would
be moved up by the bar's height, invisibly, and find the page elsewhere on collapsing (FR-004).

## R3. The page behind is locked by an attribute on the root, with a stable gutter

**Decision**: a hook `useLockPageScroll(active)` in `Player.tsx`, beside `useInertPage`, sets
`data-player-open` on `document.documentElement` while the view is open and covers the page (from
30em tall). `player.css`: `:root[data-player-open] { overflow: hidden; scrollbar-gutter: stable; }`.
The view's own scrollers (the panel's list, and the view when it has to scroll, R6) carry
`overscroll-behavior: contain`.

**Why**: a wheel or a swipe over a part of the view that does not scroll (the cover, the controls)
chains to the document, and Chromium skips a non-overflowing element in the chain even with
`overscroll-behavior: contain`, so containment alone does not hold the page. `overflow: hidden`
keeps the document's `scrollTop`, so collapsing finds the page where it was; `scrollbar-gutter:
stable` keeps the page's width while the scrollbar is gone on systems with classic scrollbars, so
the page behind does not reflow and clamp its scroll position.

**Caution, written into CLAUDE.md by the polish task**: an element with `overflow: hidden` is still
scrollable by script. `scrollIntoView` from anything inside the view would scroll the locked
document as well; R10 scrolls the panel's list by its own `scrollTop` for that reason.

**Rejected**: `position: fixed` on the body with a negative top (the classic iOS lock; it needs the
scroll position restored by script and fights React Router's scroll restoration); a `wheel` and
`touchmove` listener that calls `preventDefault` (passive listeners by default, breaks the panel's
own scroll).

## R4. Focus: every opening to the heading; collapsing to the opener or the bar's toggle

**Decision**: the toggle's `onClick` sets `focusHeading.current = true` before `setExpanded(true)`,
as `fullPlayerRequests` already does for a start control; the existing effect focuses the heading
(`tabIndex={-1}`). On collapse the existing return-focus effect focuses `returnFocus.current` if
connected, and otherwise `toggleButton.current`, which is displayed again in the same commit (the
effect runs after the DOM has `data-expanded` removed). Escape's handler (`onKeyDown`) keeps its
check that the key did not come from a sheet, and always lets the effect decide where focus goes.
The new «Згорнути» button calls the same `collapse()` as Escape.

A heading focused by script after a mouse or touch press does not match `:focus-visible` in
Chromium or WebKit (the previous focus, the pressed button, did not match it), so no ring is drawn
after a pointer opening; after Enter on the toggle it matches and the ring is drawn, which is right
for a keyboard user. No CSS is needed, and `outline: none` stays forbidden
(`check-design-tokens.mjs` check 6).

**Rejected**: focusing «Згорнути» on open (a screen reader would start on a control, not on what is
playing); keeping focus on the toggle (it is `display: none` while the view is open, so focus would
fall to the body).

## R5. «Згорнути»: an action button, opaque

**Decision**: the first element inside the view's layout, before the cover: `<button type="button"
class="player__collapse" aria-label="Згорнути програвач">` with `CollapseIcon` (22) and the visible
word «Згорнути». No `aria-expanded`, no `aria-controls`. Opaque fill `--surface-sunk`, border
`--border-control`, `min-height: var(--target-min)`, radius half the target, hover `--surface`.

The name contains the drawn word at its start, which passes axe's `label-content-name-mismatch` and
WCAG 2.5.3; the gotcha about `aria-label` (never one that differs from what is drawn) is about a
name that does not contain the visible text, and this one does, exactly as the canvas names it.

## R6. Layout: three bands by width, one by height, and a container query for the dock

**Decision**, in `player.css` (numbers at the default root size; contracts/ui.md section 2 holds
the full table):

| Band (width)          | Layout                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| below 60em            | one column: «Згорнути», cover, stage, dock, panel; grid rows `auto minmax(floor, max) auto auto minmax(peek, 1fr)` |
| 60em to 79.99em       | two columns: [«Згорнути» row across both] then [cover, stage, dock] beside [panel, full height]   |
| from 80em             | three columns: cover (from the viewport's height) beside [stage, dock] beside [panel, full height] |

- **The stage** is a new wrapper, `.player__stage`, around the heading, the byline, the position, the
  transport (with the way back) and the volume, and the view's status line with its «Увійти» link
  (R12). It carries the scrim (R7) and is the one block the automated contrast checks may leave
  unmeasured (spec clarification 9). The dock follows it, outside it, opaque as today. Today's
  `.player__panel` (an opaque panel around all of these) is replaced by the stage; the opaque panel
  is no longer needed because R7's pixel test measures what is on the scrim.
- **The cover** in three columns is `width: clamp(12rem, 40dvh, 28rem)` with `aspect-ratio: 2 / 3`:
  360 × 540 at 1440 × 900 and 320 × 480 at 1280 × 800, as the canvas draws. In one and two columns
  the cover's grid row (or flex item) is `minmax(var(--player-art-floor), var(--player-art-max))`,
  the image `height: 100%; width: auto; aspect-ratio: 2 / 3`, so the cover takes what the other rows
  leave. Grid sizing grows a track with a fixed maximum before it gives any space to an `fr` track,
  so on a phone the cover reaches its maximum before the panel grows past its peek.
- **The panel** (`ChaptersAndNotes`'s root, `.player__chapters`) is a flex column: the tab list at
  its natural height, the active tab panel `flex: 1 1 auto; min-height: 0; overflow-y: auto;
  overscroll-behavior: contain`. Width `--player-panel` (21.25rem, 340 px) in two columns and
  `--player-panel-wide` (25rem, 400 px) in three, replacing `--player-chapters`. On a phone it runs
  to the bottom edge with only its top corners rounded and no bottom border, as the canvas draws.
- **Tokens added** (`tokens.css`): `--player-art-floor: 5rem`, `--player-art-max: 16.5rem` (one and
  two columns), `--player-panel`, `--player-panel-wide`, `--player-panel-peek` (the tabs plus one
  row, computed from their tokens), and the backdrop tokens of R7. `--player-art`,
  `--player-art-narrow` and `--player-chapters` go if nothing else reads them.
- **Fitting.** At 375 × 667 one column holds the top padding 8, «Згорнути» 44, the stage about 230
  (heading 26, byline 26, slider and times 62, transport 68, with `--space-2` gaps and `--space-3`
  padding for the scrim), the dock's two rows 136 and the panel's peek about 124, with four
  `--space-2` gaps between rows: 574 px, which leaves the cover about 93 px of height, above the
  80 px floor. That needs the tighter spacing: below 45em tall the gaps step down from `--space-3`
  to `--space-2` and the stage's padding from `--space-4` to `--space-3`; with the roomier values
  the cover would get under 60 px. If the floor still cannot be met the view scrolls inside
  itself (`.player__scroller`, kept for this), never the page; at the five SC-001 sizes it must not.
  The tuning lever, if a measurement disagrees, is the floor and the gaps, not hiding controls.
- **The dock's rows** come from a container query on the stage's column (`container-type:
  inline-size` on the wrapper of stage and dock, `@container (width < 32rem)` for rows of three),
  replacing the two width bands in today's media query (`max-width: 39.99em`, and `60em to 69.99em`).
  At 1280 the controls column is about 400 px and gets rows of three; at 1440 about 520 px and one
  row; at 1024 about 604 px and one row; on every phone rows of three; in one column from about 544
  px wide one row (today rows of three below 640; six items there are at least 85 px each, more than
  the 77.5 «Збережено» needs). The 015 arithmetic for
  «Збережено» (77.5 px) is unchanged: one row only where the column is at least 32rem.

**Rejected**: viewport-height units for every gap (unreadable when text is enlarged); hiding the
cover below a height (the floor plus the internal scroll already covers it, and the cover is the
one thing that says which book it is at a glance); keeping the width bands for the dock (the column
width now depends on the viewport's height through the cover, so only the column itself knows).

## R7. The backdrop: brighter tokens, a scrim behind the stage, measured on pixels

**Decision**:

- `--player-backdrop` becomes `blur(3rem) saturate(220%) brightness(80%)`, the starting point; the
  hero's (017) is `blur(40px) saturate(260%) brightness(75%)`. The backdrop `<img>` keeps `alt=""`
  and gains `aria-hidden="true"`, `pointer-events: none` and `user-select: none` (FR-012).
- **The blurred edge.** A blur fades towards the box's edges, where it samples nothing, so a backdrop
  exactly the view's size is dark at its rim. The backdrop's box reaches `--space-12` beyond the
  view on every side (`inset: calc(-1 * var(--space-12))`), clipped by the view's `overflow:
  hidden`. Today's comment forbids that because the box then reached over the bar and axe reported
  the bar's text as overlapped (`bgOverlap`); with the bar hidden while the view is open, nothing
  readable lies outside the view.
- A new `--player-scrim` (starting at `rgb(7 13 34 / 72%)`, the hero's value) is the background of
  `.player__stage`, with `border-radius: var(--radius-lg)` and a soft edge drawn by a box shadow of
  the same token, so the backdrop shows at full brightness beside the cover, in the gutters, above
  the stage and between the dock and the panel, and darkens only under text. Values are tuned
  until the pixel test passes over the three fixtures with margin; the floor is never lowered.
- Under `@media (prefers-contrast: more)` and `@media (forced-colors: active)` the backdrop is
  `display: none` and the view's background is `--ground`; the stage's scrim then sits on the plain
  ground and axe measures it normally (Constitution I, decoration condition 3).
- **The pixel test** is a new `frontend/tests/a11y/player-contrast.spec.ts`, built like
  `hero-contrast.spec.ts`: covers routed to white, yellow and magenta SVGs, signed in, playback
  started and paused, view open, at 1440 × 900 and 390 × 844. It collects text line boxes in
  `.player__stage` (floor 4.5, or 3 for large) and the boxes of every `svg` inside a button in the
  stage (floor 3, the icon's colour being its button's computed `color`), and the slider's box
  (floor 3, against `--action`, the colour its filled part and thumb are drawn in). It then makes
  the text, the icons and the slider transparent, screenshots, and computes the worst ratio over
  every pixel under each box. It also samples a 9 × 9 patch of backdrop where nothing is drawn
  (desktop: centred on the cover horizontally, midway between «Згорнути»'s bottom and the cover's
  top; phone: midway between the view's left edge and the cover's, at the cover's vertical centre)
  for spec clarification 8: luminance at least 1.5 times `--ground`, and the fixture's hue
  (magenta: red and blue each at least twice green; yellow: red and green each at least twice
  blue).
- **The focus ring over a bright cover.** `--focus` is a light yellow; on a yellow backdrop around
  «Згорнути», or on the scrim's light rim, it would vanish. Inside `.player__view`, `:focus-visible`
  adds a dark halo under the ring: `box-shadow: 0 0 0 calc(var(--focus-offset) + var(--focus-width)
  + 2px) var(--ground)`, so the ring always has `--ground` on both sides (the two-colour indicator
  of WCAG technique C40; `--focus` on darker than `--ground-grain-hi` is already an enforced pair).
  The pixel test focuses «Згорнути» and the play button by keyboard over each fixture and compares
  the ring's pixels with the 2 px band just outside it, floor 3.
- **The axe allowance**: `uncheckedContrast()` in `frontend/tests/a11y/pages.ts` gains
  `.player__stage` beside `.book-hero`, and nothing else; `player-layout.spec.ts`'s
  `contrastInRegion` gets the same exception for the expanded states. «Згорнути», the dock, the
  panel and every sheet stay opaque and stay measured (FR-014).

**Rejected**: keeping an opaque panel under the text (it is today's look, which the owner asked to
change); a full-view gradient scrim as the canvas draws (it darkens the whole backdrop, which is the
near black again); measuring with axe only under more contrast (it would prove nothing about the
default look).

## R8. Below 30em tall: in flow, as today, with the bar hidden

**Decision**: unchanged rules for the short viewport (`(max-height: 30em)`): the region is static,
the view is in flow, nothing is inert and the page is not locked; the bar is hidden while the view
is open there too, so the view takes the bar's place in the flow. `useShortViewport` already gates
`useInertPage`; it gates `useLockPageScroll` the same way.

## R9. The reset badges: a slot around the item, a separate button, focus back to the item

**Decision**: a new component `DockSlot` in `frontend/src/player/DockItem.tsx`: `<div
class="dock-slot">` holding the `DockItem` and, when `reset` is given, `<button type="button"
class="dock-reset" aria-label={reset.name} onClick={reset.onReset}>` with `CloseIcon` at 14. The
slot is always rendered for speed and timer (in the dock variant only), so nothing moves when a
badge appears.

- **CSS**: `.dock-slot` takes the dock item's place in the row (`display: flex; flex: 1 1 0;
  min-width: 0; position: relative`, and the rows-of-three basis in the container query), the item
  inside it `flex: 1 1 auto`. `.dock-reset`: `position: absolute; right: 2px; bottom: 2px;` 1.625rem
  square (26 px), round, fill `--badge-listen-text`, glyph `--ground`, a 2px border in
  `--surface-sunk` that separates it from the item's fill, hover fill `--heading`. Forced colours:
  `ButtonFace` fill, `ButtonText` glyph and border. A new pair in `check-design-tokens.mjs` and in
  003's data-model: `--ground` on `--badge-listen-text`, floor 3 (a graphic carrying meaning).
- **Speed**: `SpeedControl` (dock variant) passes `reset` while `state.rate !== 1`: `onReset` calls
  `setRate(1)` (the same call the sheet's chips make), `announce('Швидкість: 1×.')`, then focuses
  the item.
- **Timer**: `SleepTimerControl` passes `reset` while `choice !== 'off'`: `setSleepTimer('off')`
  (the sheet's «Вимкнути»), `announce(ANNOUNCEMENTS.sleepTimerOff)`, then focuses the item. When
  the timer ends by itself while the badge has focus, an effect in `DockSlot` (the badge unmounting
  while it held `document.activeElement`) moves focus to the item.
- **Targets**: `target-size.spec.ts` and `player-layout.spec.ts` exempt `.dock-reset` from 44 and
  assert it at least 24 × 24; a new assertion that the item keeps a 44 × 44 rectangle not covered
  by the badge (the item's box minus the badge's: either the full width above the badge or the full
  height left of it, at least 44 in both directions).
- **Strings**: «Скинути швидкість до 1×», «Вимкнути таймер сну» (contracts/ui.md section 4).

**Rejected**: a badge nested inside the item's button (a button in a button is invalid and
unreachable); `aria-describedby` from the item to the badge (the badge is its own action, with its
own name, and must be in the Tab order); hiding the badge on phones (the owner asked for it in the
expanded player, which a phone has).

## R10. The playing chapter scrolled into view inside the panel

**Decision**: when the chapters tab panel mounts (the view opening) or the tab is selected,
`PlayerChapterList` sets the tab panel's `scrollTop` so the playing row is inside its box (centred
when it was outside), computed from `offsetTop` relative to the scroller. Never `scrollIntoView`
(R3's caution). Focus does not move.

## R11. Sheets: who opened them is the click's `detail`

**Decision**: `PlayerSheet` gains a prop `openedBy?: 'keyboard' | 'pointer'`, default
`'keyboard'`. With `'keyboard'` it focuses `initialFocus` as today; with `'pointer'` it focuses its
title, `<h2 class="sheet__title" tabIndex={-1}>`. The default keeps today's behaviour for a sheet
that opens without any press: the note sheet reopened with a restored draft after signing in. Each opener records the way it was pressed in its `open`
state: `onClick={(event) => setOpen(openedByOf(event))}`, with `openedByOf(event) = event.detail
=== 0 ? 'keyboard' : 'pointer'` exported from `PlayerSheet.tsx`. Enter and Space on a button fire
`click` with `detail` 0; a mouse, a pen, a finger, and VoiceOver's or TalkBack's double tap (which
arrive as touches) fire it with `detail` at least 1; VoiceOver on a Mac (VO-Space) and NVDA activate
with `detail` 0, so a screen reader at a computer lands on the first option as today (spec edge
case). All five sheets follow the rule: speed (dock item and bar pill), timer, skip step, note (the dock
item and the notes tab's button, through `compose(opener, restored, openedBy)` in `NoteSheet.tsx`)
and the moment editor (`MomentButton`'s `onPress`, in `NoteSheet.tsx` and `NoteList.tsx`).
Whether TalkBack's double tap reports `detail` 0 or 1 is not documented; either path keeps focus
inside the sheet, and the manual pass records which one it takes. The
note sheet opened by a tap therefore no longer puts the caret in the text field: the listener taps
the field, which on a phone is also what raises the keyboard.

Playwright's `click()` has `detail` 1 and `press('Enter')` has 0, so existing specs that click a
dock item and then expect focus on a chip are now testing the pointer path: tasks.md lists each,
and each either presses Enter (when it is about the keyboard path) or expects the title.

**Rejected**: tracking the last input modality globally (`pointerdown` and `keydown` listeners on
the document; a second source of truth that drifts, for example after a screen reader's synthetic
click); `:focus-visible` CSS tricks (the ring must stay for keyboard users, and `outline: none` is
forbidden).

## R12. The view shows its own «Увійти»

**Decision**: while `state.problem === 'signedOut'`, the stage's status line (`player__status--view`)
is followed by the same `Link` the bar draws (`/sign-in?returnTo=…`), class `player__sign-in`. The
bar is hidden while the view is open, so the link is never shown twice. Following it changes the
address, which closes the view (existing rule).

## R13. «Свій час»: a label box around a sized input and its unit

**Decision**: the bordered box becomes the wrapper, `<label class="timer-custom__field">`, holding
the input and `<span class="timer-custom__unit" aria-hidden="true">хв</span>` in an inline flex
group centred in the box (`justify-content: center; align-items: baseline; gap: var(--space-1)`).
The input loses its border, background and padding and is sized to its digits: `size={Math.max(2,
text.length)}`, `width: auto`, `field-sizing: content` where supported, `text-align: center`. The
focus ring moves to the box, `.timer-custom__field:has(.timer-custom__input:focus-visible)`, and
the invalid border to `.timer-custom__field:has([aria-invalid='true'])`. The input keeps
`aria-labelledby` the legend, so the label element adds nothing to its name; a press anywhere in
the box focuses the input.

The readout paragraph renders only when the value is invalid (`RANGE_NOTE`), and
`aria-describedby` points to it only then. `durationLabel` stays used by the chips if it is, and
goes if nothing else reads it.

**Rejected**: absolutely positioning «хв» at a measured offset (breaks with the font's loading and
with text size); keeping the readout visually hidden (the field's value text already says the
value in words; a hidden duplicate would be read twice on focus).

## R14. The closing message: a group with a sentence and two buttons, no timer

**Decision**: `close()` in `PlayerProvider.tsx` returns `{ text, book, place }` (`place` null when
nothing was saved). `Player.tsx` keeps `notice: { text, book, place, key } | null` and renders,
when `book === null`, `<div class="player-closed">` with `<p class="player-closed__text">`, the
«Продовжити слухати» button (only when `place !== null` and `player.closedPlace(book.slug) !==
null`) and the × button (`CloseIcon`, `aria-label="Сховати повідомлення"`). Not a live region: the
provider's region still says the sentence once.

- `NOTICE_MS` and its timer go. The notice is cleared when a book starts (existing rule), when the
  address changes (the existing `lastAddress` check, extended), and when `closedPlace` turns null
  for a notice that had a place (sign-out or a session ending clears the provider's closed places,
  and `closedPlace` changes identity with the account, which re-renders the player).
- «Продовжити слухати» calls `player.unlock()` and then `listen(player, book, false, place)` from
  `frontend/src/library/listenAction.ts`, the card's own action, so the history records it as a
  card's press and no way back is offered. A ref flag asks the next commit with a book to focus the
  bar's play button.
- × and Escape (a `keydown` on the group) clear the notice and call `focusMainHeading()`. If the
  notice goes for any other reason while focus is inside it, the same.
- The layout: a row (text, then the two buttons) from 30rem of width, wrapping the buttons under the
  text below it; `max-width: min(40rem, 100% - 2 * var(--space-4))`, opaque `--surface-raised`. The
  primary button uses the site's primary button classes; the × is a 44 × 44 `player__button`.
  `useKeepContentAboveTheBar(noticeRef, …)` stays, so the end of the page and the focused element
  keep clear of it.
- The entrance animation (`player-closed-in`, reduced motion respected) is left as it is; 019 owns
  motion.

**Rejected**: a timer paused on hover and focus (spec clarification 4); a live region around the
buttons (read again on every change); focus moved into the message on closing (015 FR-018 chose the
page's heading, and the message is now reachable for as long as the listener needs it).

## R15. Tests, and what existing specs must learn

**New specs** (`frontend/tests/a11y/`):

- `player-one-screen.spec.ts`: at the five SC-001 sizes, signed in, eight-chapter book, view open by
  the toggle: every interactive element in the view has its box inside the viewport; `.player__view`
  and `.player__scroller` do not overflow (`scrollHeight <= clientHeight + 1`); the bar is not
  visible and `getByRole('button', { name: 'Розгорнути програвач' })` resolves to nothing; a wheel
  over the cover leaves `window.scrollY` unchanged; on the phones the panel shows its tabs and one
  (375 × 667) or two (390 × 844) whole rows; the panel's list scrolls; the column count per band
  (cover, stage and panel x positions); focus on the heading after opening; «Згорнути» and Escape
  bring the bar back with focus on the toggle; from a book page's «Слухати», back to it.
- `player-contrast.spec.ts`: R7.
- `player-reset.spec.ts`: US3's scenarios, by pointer and keyboard, announcements read from the
  player's status region, focus after each, the focus order, the bar without badges, the 24 and 44
  geometry of R9, forced colours.
- Additions to `player-close.spec.ts` (US4), `player-sheets.spec.ts` (US5, both opening paths for
  each of the four dock sheets, and «Свій час»), `high-contrast.spec.ts` (no backdrop under more
  contrast and forced colours).

**Helpers** in `support.ts`: `expandPlayer` presses the bar's toggle only when the region lacks
`data-expanded`, then waits for «Згорнути програвач» to be visible; `collapsePlayer` focuses
«Згорнути програвач» when focus is not in the player, presses Escape, and waits for the bar's toggle
to be visible with `aria-expanded="false"`; a new `collapseButton(page)` locator. A locator for the
bar's toggle no longer resolves while the view is open, which is the point of FR-001, so every
spec that reads the toggle's `aria-expanded` to learn the view is open must read the region's
`data-expanded` or the collapse button instead.

**Existing specs that change** (found by grep for `Розгорнути програвач`, `expandPlayer`,
`collapsePlayer`, `aria-expanded` on the toggle, `toBeFocused` after a dock click, and the closing
message's timer): listening-history, target-size, history-link, history-devices, player-volume,
player-layout, player-controls, save-toggle, note-moments, player-close, player-sleep-timer,
player-full-open, note-drafts, player-sheets, way-back, notes, player-settings. tasks.md gives each
its own line.
