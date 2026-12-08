# Research: A Quicker Sleep Timer, the Full Player on «Слухати», and a Worn Ground

Decisions taken while planning, each with what was rejected and why. Numbers are referenced from
plan.md, contracts/ui.md and tasks.md as R1, R2 and so on. The clarifications of 2026-12-08 in
spec.md are taken as given here.

## R1. A timer of minutes holds any length, and the presets are a list, not a type

**Decision**: in `frontend/src/player/sleepTimer.ts` the minutes kind becomes
`{ kind: 'minutes'; minutes: number; remainingMs: number; since: number | null }`, with `minutes`
an integer from 1 to 480 (`MIN_MINUTES`, `MAX_MINUTES`). `SLEEP_CHOICES` is replaced by
`SLEEP_PRESETS = [10, 15, 20, 30, 45, 60, 'chapter'] as const`, and `SleepChoice` becomes
`'off' | number | 'chapter'`. `SLEEP_LABELS` is replaced by `durationLabel(minutes)`: «10 хв»,
«1 год», «1 год 35 хв», «8 год», the short forms the chips and the custom row use. The chapter kind
gains a count: `{ kind: 'chapter'; ends: 1 | 2 }` (R4). `arm`, `run`, `hold`, `remaining`, `due`,
`fading`, `face`, `accessibleName` and `view` keep their meaning; only their types widen, and
`accessibleName` adds «Таймер сну: до кінця наступного розділу» for `ends: 2`.

**Why**: the custom time and the extension both produce lengths no union of literals can name, and
everything 009 built (the hold while paused, the fade, the `performance.now()` clock, the view that
changes once a minute) is independent of the length. FR-005 is kept by changing types, not rules.

**Rejected**: a separate `custom` kind beside `minutes` (two kinds that count identically, and every
switch in the provider would grow a branch for nothing); keeping 15, 30, 45 and 60 as literals and
widening only at the edge (the extension would leave the literal type immediately).

## R2. «Свій час» is a text field with the spinbutton role, between two icon buttons

**Decision**: the custom row is, in order, a «−» button, the field, a «+» button and «Запустити».

- The field is `<input type="text" inputmode="numeric" role="spinbutton">` with
  `aria-valuemin="1"`, `aria-valuemax="480"`, `aria-valuenow` (the minutes) and `aria-valuetext`
  in words through `elapsedInWords(minutes * 60)` («1 година 35 хвилин»). Its accessible name is the
  visible legend «Свій час» of its fieldset, through `aria-labelledby`; the unit «хв» drawn after
  the digits inside the field's box is `aria-hidden`, because the value text already says
  «хвилин». It accepts digits only (other characters are
  dropped as typed). ArrowUp and ArrowDown move to the next or previous multiple of 5, PageUp and
  PageDown by 60, Home and End to 1 and 480, as the APG spinbutton pattern lists them. Enter starts
  the timer, as «Запустити» does.
- «−» and «+» are icon buttons, as every player button is (`MinusIcon`, `PlusIcon` in
  `components/icons.tsx`), named «Менше на 5 хвилин» and «Більше на 5 хвилин» through `aria-label`;
  they draw no text, so `label-content-name-mismatch` has nothing to compare (CLAUDE.md). Each snaps
  to the previous or next multiple of 5 (clarification 2), within 1 and 480; at a limit the button
  stays focusable and does nothing more, with `aria-disabled="true"`, so focus is never lost.
- Under the row, one line, `<p id>` referenced by the field's `aria-describedby`: the value in
  hours and minutes («1 год 35 хв») while it is valid, and in its place, while it is not, «Від 1
  хвилини до 8 годин.» with `aria-invalid="true"` on the field. «Запустити» on an invalid or empty
  value does nothing but move focus to the field, which then reads its description. Nothing in the
  row is live: the field's own value text and description are read when it has focus, and the
  arrows already speak through the spinbutton role.
- `nextStep(value, +1 | -1)` and `parseMinutes(text)` are pure, in `sleepTimer.ts`, unit-tested.

**Why**: the APG spinbutton gives a screen reader user the value in words and the arrow keys for
free, and a text input with that role is allowed by ARIA in HTML. Digits only keeps the one way of
typing obvious (clarification 2). The readout under the row keeps the row one row at 390 (edge
case) while still showing hours and minutes (FR-002).

**Rejected**: `<input type="number" step="5">` (a typed 23 is a step mismatch the browser marks
invalid, the wheel changes it under a scrolling finger, «e» and «-» are accepted, and
`aria-valuetext` on it is not supported everywhere); a native `<select>` of every 5 minutes up to 8
hours (96 options, and nothing typed); parsing «1:35» or «1 год 35» (more than the spec asks and a
second thing to learn).

## R3. The last custom time is one integer in `localStorage`

**Decision**: `frontend/src/player/customSleepMinutes.ts`, shaped like `playbackRate.ts`: key
`voxlib.sleepTimerCustomMinutes`, the value as a decimal string, `readCustomMinutes(): number |
null` and `writeCustomMinutes(minutes)`, every access in `try`/`catch`, and anything that is not an
integer from 1 to 480 read as `null`. Written when «Запустити» starts a timer (clarification 3),
also when the value equals a preset (the preset list simply does not add it twice). Read once when
the sheet opens. The field's default is the stored value, or 25.

`presetsWith(custom)` (pure, `sleepTimer.ts`) returns the chips in order: the six durations, the
remembered one inserted in order of length when it is not among them, then «До кінця розділу».

**Why**: the same mechanism as the speed and the skip step, which the listener already knows from
«Запам'ятовується на цьому пристрої.» One number needs no schema or version.

**Rejected**: storing it on the account (FR-004 says the device, and a bedtime habit is per device
as often as not); a list of recent times (the spec asks for the last one).

## R4. Extending is a pure step, applied by the provider, and announced

**Decision**: `extend(timer, minutes, now)` returns a minutes timer with
`remainingMs = min(remaining + minutes × 60 000, MAX_MINUTES × 60 000)`, keeping `since` as it is
(a running timer keeps running, a held one stays held, so FR-005 holds while paused).
`extendToNextChapter(timer)` turns `{ kind: 'chapter', ends: 1 }` into `ends: 2`. The provider
gains `extendSleepTimer(by: 5 | 15 | 'chapter')`, which calls `restoreVolume()` first (an extension
during the fade ends the fade, as choosing another time does in 009 FR-022), applies the step with
`applySleep`, and announces through the existing status region:
`${accessibleName(next, now)}.` («Таймер сну: ще 22 хвилини.», «Таймер сну: до кінця наступного
розділу.»). At the cap, the announcement is «Таймер сну: ще 480 хвилин.» read as it is; the two
buttons get `aria-disabled="true"` once `remaining > MAX − 5 minutes` for «+5 хв» and `> MAX − 15`
for «+15 хв», and the status line adds «Не більше 8 годин.» (clarification 4).

At a chapter's natural end the provider's `ended` handler reads `ends`: with 2 it sets `ends: 1`
and lets the next chapter play as any chapter does; with 1 it holds as 009 FR-016 does. A chapter
the listener moves to by hand does not change `ends` (009 FR-017: the timer follows them). The
offer is hidden on the book's last chapter, where the book's end comes first.

**Why**: the announcement is the one 009's timer did not make for a choice, because the choice
closes the sheet and focus returning to the dock item reads its new name. An extension leaves focus
on the button pressed, so without the announcement nothing would say what changed (FR-003).

**Rejected**: restarting the timer at remaining + 5 as a new `arm` (it would lose `since` and could
start counting a held timer); an unlimited extension (8 hours is the custom row's limit and one
rule is easier to say than two).

## R5. The sheet's layout: a grid of presets, the custom row, the status with its extensions

**Decision**: one `<fieldset>` of radio chips (`ChoiceChip`, unchanged) in a grid of three columns
below 40em and four from 40em; «До кінця розділу» spans the whole last row as it does today. The
remembered chip carries `note="свій"` and the class `chip--own`, whose face stacks the value over
the note. Above the presets, while a timer runs, the status block of 011 gains a row of
`sheet__button`s: «+5 хв», «+15 хв» (minutes) or «До кінця наступного розділу» (chapter). Below
the presets, a second `<fieldset>` with the legend «Свій час» (visible, `sheet__legend`) holds the
custom row and its readout. Full layout and sizes in contracts/ui.md section 1.

Height at 390 by 640, the worst case (a timer running, seven duration chips): grabber and header
64, status 64 plus extensions 52, presets three rows of 44 and the chapter row of 44 with 8 between
(200), the custom legend, row and readout 110, paddings and gaps 64: about 554, under the 640 the
sheet may take there (`max-height: 100dvh`). From 40em the sheet stands above the dock item and its
`max-height` is the room above it; the fixed `SHEET_ROOM` of 440 px in `PlayerSheet.tsx` is
replaced by the sheet's own measured `scrollHeight`, so a sheet taller than the room is centred
instead of scrolling. A Playwright check at 390 by 640 and at 1440 by 900 asserts no scroll
(`scrollHeight <= clientHeight`).

**Focus and keys** (AS6): the sheet opens on the checked chip, or the first chip; arrows move
within the presets (native radios, 011 R5). Tab follows the source order: the close button, then,
while a timer runs, «Вимкнути» and the extensions, then the presets as one stop, then the custom
row («−», the field, «+», «Запустити»).

**Why**: the presets are the one-press path (SC-001) and stay where 011 put them; the custom row is
second because it is the slower path; the extensions are where the running state is already said.

**Rejected**: a slider for the custom time (imprecise to 5 minutes over 8 hours, and a second
control to learn); a second sheet for «Свій час» (one more press, against SC-002).

## R6. The full player opens on a request from the book page, and focus returns to the requester

**Decision**: the expanded state stays `useState` in `Player.tsx`, with every rule it has today
(closed when the book goes, closed on a new address, inert page while it covers). What is added is
a request channel in the provider: `openFullPlayer(opener: HTMLElement | null)` on the context, a
tiny subscribe/emit object (`FullPlayerRequests`) like the progress store. `Player` subscribes in
an effect; a request sets `expanded` to true, records the opener in a ref and marks that focus
should go to the heading. After the expanded render, an effect focuses `.player__heading`, which
gains `tabIndex={-1}` (focus on a heading is announced as the heading's text, AS1).

When the view closes by any route (the toggle, Escape, a new address), an effect keyed on
`expanded` becoming false focuses the recorded opener if it is still connected, then forgets it.
That effect is declared after `useInertPage`, and React runs every passive cleanup of a commit
before any passive setup, so the page's `inert` is already lifted when focus moves; focusing an
inert element would be refused (the same ordering `PlayerSheet` relies on). The Escape handler
stops moving focus to the toggle when an opener is recorded. Opened by the toggle, nothing changes:
no opener, focus stays where 005 left it.

Callers: `ListenControl` calls `player.openFullPlayer(firstButton.current)` right after `act(...)`
and after `player.toggle()` when the press plays (the button read «Відтворити» or «Слухати знову з
початку»), never for «Пауза» or the signed-out disclosure; `startAgain` passes the first button,
because «Слухати з початку» removes itself (FR-007 then returns to the button that stays, the
existing rule of `ListenControl`). `ChapterList` passes the chapter's play button. Nothing else
calls it (FR-008), which is the test: the catalogue's «Продовжити слухати», a note and the media
session leave the view as it was.

AS6: the view's panel shows `problemText(...)` under the heading while `state.problem` is set,
with the same «not live» rule as the bar's line (the provider's region already says it once).

**Why**: the book page and the player are siblings under the provider, so the request must pass
through it; a one-way request keeps the view's rules in the one component that has them, instead of
moving all of them into the provider.

**Rejected**: moving `expanded` into the provider's state (every rule of 005 would move with it and
every consumer of `usePlayer` would re-render on each toggle); a URL parameter («?player=open»), which
would make the address rule close the view it just opened and would add history entries.

## R7. The worn ground: low-frequency wear as a generated bitmap, fine wear as the SVG

**Decision**: `generate-ground-texture.mjs` draws two layers for the same 768 px tile, from the same
seed, and writes three files:

1. **`ground-wear.png`**, 192 by 192 RGBA, shown at 768 px (4× bilinear upscaling, which is
   invisible on features that are 30 px and larger). Two tileable fields from seeded value noise:
   - **Mottling and grime**: fractional Brownian motion of 4 octaves (base period 4 cells over the
     tile, gain 0.5), domain-warped once by a second field so blotches have ragged, not round,
     edges. Above a threshold it becomes grime, drawn in the cut colour with alpha rising to
     `GRIME_MAX`.
   - **Rubbed patches**: a separate fBm at a larger period (2 cells) with a steeper threshold, so a
     few broad patches per tile, drawn in the lip colour with alpha up to `RUB_MAX`.
   Each pixel is one of the two colours (whichever field is stronger there) with its alpha, so
   bilinear filtering blends only in-band colours. Tileability comes from lattice coordinates taken
   modulo the period at every octave, the standard periodic value noise.
2. **`ground-plate.svg`**, the fine wear: the 011 scratches thinned and broken, not removed. The
   lip strokes, which are what reads as «thin white lines», lose most of their weight: lip opacity
   down to about a third of the cut's, lips only on half the long scratches, long scratches broken
   by a seeded `stroke-dasharray` into runs, and their count and the short scratches' density
   weighted by the rub field (more where the plate is rubbed, as wear is). Pits stay; specks
   become finer. Exact numbers are what the owner approves on the canvas (R8).
3. **`ground-light.png`**, 192 by 192 RGBA, for the light (R10): the lip colour at every pixel,
   alpha the rub field normalised to 0 to 1, times `LIGHT_MAX`.

The PNGs are encoded by the script with `node:zlib` (`deflateSync`, and `crc32`, which Node 24 has)
using filter type 1 (Sub) on every row, colour type 6, no colour chunks (no `gAMA`, `iCCP`, `sRGB`),
so every browser reads the bytes as the sRGB values written. Alpha is quantised to 64 levels, which
the eye cannot tell apart at these luminances and which compresses far better. The budget check
moves from the SVG alone to the sum of the three files, still 120 KB (FR-029 of 011).

`ground.css`: `.ground__plate` gets two layers, `url(ground-plate.svg), url(ground-wear.png)`, both
at `768px 768px`, the SVG on top.

**The band, as an argument rather than a hope**: every colour drawn by any layer (`--ground-cut`,
`--ground-grain-hi`, `--watermark-face`) and the flat `--ground` are each, channel by channel,
between `--ground-grain-lo` and `--ground-grain-hi`. Source-over compositing at any alpha is a
per-channel convex combination, so any stack of them stays per channel inside the two, and
luminance, being monotonic in each channel, stays inside the band. Bilinear filtering and
antialiasing are convex combinations too. The band test stays the proof on the rendered page.

**Why**: grime and rubbing are low-frequency fields; vectors draw them badly (hundreds of blurred
ellipses read as polka dots, and an SVG blur filter is rasterised per tile at every device pixel
ratio, slowly), while a small bitmap of a smooth field compresses well and scales cleanly. The
scratches stay vector because hairlines are what a bitmap draws badly.

**Rejected**: `feTurbulence` in the SVG (rendering differs between engines, it is what 011 removed
after the owner disliked it, and its output is not bounded by the band without a colour matrix
whose rounding is the same problem `--ground-cut` was created to avoid); a 2× full-colour bitmap of
the whole tile (over budget, as 011 R1 measured); procedural drawing on a `<canvas>` at runtime
(scripts, a repaint on resize, and nothing without scripts).

## R8. The canvas first, and only the approved numbers are built (SC-004)

**Decision**: the first task of US3 prepares the texture for the owner and blocks the rest of US3
and all of US4. The generator gains a `--preview` mode that writes candidates to
`frontend/scripts/out/` (gitignored) instead of `src/assets`: three variants (light, medium and
heavy wear) as the three files each, and a 1440 by 900 and a 390 by 844 PNG of each composited over
`--ground` with the stamped name, rendered by Playwright from a static page that uses the real CSS.
These go on a new page of the design canvas «vox-lib redesign», «Потерте тло (014)», beside the
current plate, with the light shown as a still at one pointer position. The owner picks a variant
or asks for a change. The approved parameter block is pasted into research.md as «R8 approved» and
into the generator as its constants, and only then is the generator run for real.

**Why**: the spec says words cannot judge a texture; building and tuning against a test that
measures spread would optimise the wrong thing.

## R9. What is measured, and what is judged

**Decision**: the band test and the desktop visibility floor of 1.09 (1st and 99th percentile) in
`contrast.spec.ts` stay unchanged and must pass; the measurement comment is updated with the new
numbers. Mottling raises the spread (more of the gutter is off the flat value), so the floor gets
easier to hold, not harder; it is never lowered. One new test, «no stroke stands out»: in the
gutter at 1440, the share of pixels at or above 90% of the way from `--ground` to
`--ground-grain-hi` in luminance must stay under a ceiling set from the approved render (011's
plate measures well above it, which is the owner's complaint made measurable). «Matches the canvas
at 1440 and 390» is judged by eye against the approved still and recorded in manual-verification.md.

## R10. The light: a moving window onto a fixed lit layer, compositor-only

**Decision**: `GroundLight.tsx`, rendered inside `.ground` by `Ground.tsx`, after the plate and
before the stamp:

```
.ground__lamp           position: absolute; a 480 px square; border-radius 50%; overflow hidden;
                        mask-image: radial-gradient(closest-side, opaque token, transparent);
                        transform: translate3d(x - 240px, y - 240px, 0); opacity 0 or 1
  .ground__lamp-glow    100vw by 100vh; background: url(ground-light.png) 768px tiles from the
                        viewport's origin; transform: translate3d(240px - x, 240px - y, 0)
```

The outer square moves with the pointer, the inner layer moves the opposite way by the same amount,
so the lit texture stays fixed to the viewport, aligned with the plate below it, and only a round
window onto it travels. Both moves are `transform`, the fade is `opacity` with a 400 ms transition:
composited properties, so a pointer move costs a style update and a composite, no layout and no
paint, and the mask is rasterised once because it does not change relative to its own box. Both
elements carry `will-change: transform` only while the light is enabled.

**Where it shows**: on `pointermove` with `pointerType === 'mouse'`, the light is lit when the
event's target matches `GUTTER_TARGETS = 'html, body, #main, .page-column--full'` (the elements
whose own box shows the ground beside the content; the `.ground` itself never receives events).
Over anything else (a column, the header, the footer, the player, a dialog's backdrop) it goes out.
`pointerleave` on the document and `blur` put it out. Every opaque region already covers the ground,
so the window cannot draw over content even when its edge passes under the column.

**At rest**: one `requestAnimationFrame` per pointer move at most (moves coalesce into the next
frame); after 600 ms without a move the opacity goes to 0 and the 400 ms transition ends, after
which nothing is scheduled and `document.getAnimations()` is empty (AS4, SC-005).

**When it is absent**: the component renders the lamp always (so prerendered pages match) and CSS
shows it only inside
`@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and
(prefers-contrast: no-preference) and (forced-colors: none)`, never in `print`; the component checks
the same query with `matchMedia` (the string lives once in `GroundLight.tsx` as `LIGHT_QUERY`, and a
comment in `ground.css` names it) and attaches no listener at all when it does not match, and
re-checks on its `change` event. Under more contrast and forced colours the whole `.ground` is
already `display: none` (003, 011).

**On a slow device** (FR-013, edge case): while lit, the frame intervals of the first 30 animation
frames are recorded; if more than a third exceed 50 ms, the light is dropped for the visit:
listeners removed, lamp hidden, `sessionStorage['voxlib.groundLight'] = 'off'`, read on mount.

**Brightness**: inside the band (clarification 5). The light layer is drawn in the lip colour only,
at alpha up to `LIGHT_MAX`, so the composite is the R7 argument again; the band test is repeated
with the pointer parked in a gutter and the light lit.

**Rejected**: a full-viewport layer whose `mask-position` or a `--x`/`--y` custom property follows
the pointer (both repaint the mask every frame); a `<canvas>` drawing the glow (paint on every move,
and a script-drawn surface on every page); `mix-blend-mode: screen` (unbounded by the band, and a
blend mode forces the layers below into one group that must be repainted under it).

## R11. Testing the light and the timer in the browser suite

**Decision**: Playwright, Chromium desktop as the suite runs. Desktop Chrome emulation matches
`(hover: hover) and (pointer: fine)`; a context with `hasTouch: true, isMobile: true` matches
`(pointer: coarse)` for the touch case; `page.emulateMedia({ reducedMotion, forcedColors, contrast
})` for the others. The light is observed through its computed `opacity` and `transform`, and
through a screenshot for the band. «Nothing redraws at rest» is asserted by an init script that
counts `requestAnimationFrame` calls and by `document.getAnimations().length === 0`, both read one
second after the fade. The slow-device drop is driven by an init script that stalls each frame
(a busy loop inside `requestAnimationFrame`) and asserts the lamp is gone and `sessionStorage` set.
The timer specs extend `player-sleep-timer.spec.ts` and `player-sheets.spec.ts` with the existing
`page.clock` rules (CLAUDE.md: install before navigation, move at most a minute at a time).
