# Contract: The Phone Player as a Sheet

What an implementer builds, exactly. "The band" is `SHEET_QUERY`, `(max-width: 59.99em) and
(min-height: 30.01em)`: every rule here sits inside `@media (max-width: 59.99em) and (min-height:
30.01em)` in `frontend/src/styles/player.css` unless it says otherwise. Sizes are at the default root
size (1rem = 16 px). R numbers are research.md's.

## 1. The two resting places

### «Плеєр» (`data-detent="player"`), the sheet's top at the screen's top

| Top to bottom        | What shows                                                                                   | Size                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Head                 | grabber (centred, 36 × 4 at `--space-1` from the top), «Згорнути» (left), the list button (right), transparent | `--player-compact` (60) tall                                         |
| Cover                | as today, centred                                                                            | between `--player-art-floor` (80) and `--player-art-max` (264) tall  |
| Controls             | stage (heading, byline, slider and times, transport, volume) and the dock, as today          | as today                                                             |
| Panel (top)          | tabs, then the first rows of the list                                                        | its top at `100dvh - --player-sheet-peek` when the cover can give way |
| Hidden               | the compact row (opacity 0, `inert`)                                                         |                                                                      |

Rows shown (SC-002): 390 × 844 tabs + 2 whole rows + 22 px of the third; 390 × 664 and 375 × 667 tabs +
1 whole row; 320 × 568 the panel below the edge.

### «Список» (`data-detent="list"`), scrolled to the end

| Top to bottom | What shows                                                                                                         | Size                                       |
| ------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Head          | the compact row, opaque `--surface-raised` with a 1 px `--border-structural` bottom edge: cover, book, chapter · time, play or pause; the list button at the right | `--player-compact` (60) tall, full width   |
| Panel         | tabs, then the list scrolling by itself to the bottom edge                                                         | `100dvh - --player-compact`                |
| Hidden        | «Згорнути», the grabber (opacity 0, `inert`); the cover and the controls (scrolled under the head, `inert`)        |                                            |

## 2. CSS in the band

| Selector                                         | Declarations                                                                                                                                                                                                                                                                     |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.player__view`                                  | `background-color: transparent`                                                                                                                                                                                                                                                  |
| `.player__scroller`                              | `scroll-snap-type: y mandatory` (keeps `overflow-y: auto; overscroll-behavior: contain`)                                                                                                                                                                                         |
| `.player__dismiss`                               | `display: none`; inside `@media (pointer: coarse)`: `display: block; height: 100%; scroll-snap-align: start`                                                                                                                                                                    |
| `.player__sheet`                                 | `display: block; position: relative; background-color: var(--ground)`                                                                                                                                                                                                            |
| `.player__backdrop-frame`                        | `position: sticky; top: 0; height: 100dvh; margin-bottom: -100dvh` (keeps `overflow: hidden`)                                                                                                                                                                                    |
| `.player__layout`                                | `grid-template-rows: var(--player-compact) minmax(var(--player-art-floor), var(--player-art-max)) max-content calc(100dvh - var(--player-compact)); height: auto; max-height: calc(200dvh - var(--player-sheet-peek) - var(--player-compact)); min-height: min-content; padding: 0 var(--space-4); timeline-scope: --player-panel` (gaps as today) |
| `.player__head`                                  | `position: sticky; top: 0; z-index: 1; grid-row: 1; display: grid; grid-template-columns: var(--space-4) minmax(0, 1fr) var(--target-min) var(--space-4); align-items: center; margin-inline: calc(-1 * var(--space-4))`                                                       |
| `.player__head > .player__collapse`              | `grid-area: 1 / 2; justify-self: start; transition: opacity var(--duration-panel) var(--ease-state)`                                                                                                                                                                            |
| `.player__compact`                               | `grid-area: 1 / 1 / 2 / -1; align-self: stretch; display: grid; grid-template-columns: var(--player-compact-cover) minmax(0, 1fr) var(--player-play); align-items: center; column-gap: var(--space-3); padding-inline: var(--space-4) calc(var(--space-4) + var(--target-min) + var(--space-2)); background-color: var(--surface-raised); border-bottom: 1px solid var(--border-structural); opacity: 0; transition: opacity var(--duration-panel) var(--ease-state)` |
| `.player__compact-cover`                         | `width: var(--player-compact-cover); aspect-ratio: 2 / 3; object-fit: cover; border-radius: var(--radius-sm)`                                                                                                                                                                    |
| `.player__compact-book`, `.player__compact-chapter` | `margin: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis`; book `color: var(--heading); font-size: var(--text-sm); font-weight: 600`; chapter `color: var(--text-muted); font-size: var(--text-xs)`                                                         |
| `.player__list-toggle`                           | `grid-area: 1 / 3; position: relative; display: inline-flex; align-items: center; justify-content: center; width: var(--target-min); height: var(--target-min); padding: 0; color: var(--heading); background-color: var(--surface-sunk); border: 1px solid var(--border-control); border-radius: 50%; cursor: pointer`; hover `background-color: var(--surface)` |
| `.player__view[data-detent='list'] .player__compact` | `opacity: 1`                                                                                                                                                                                                                                                             |
| `.player__view[data-detent='list'] .player__head > .player__collapse`, `... .player__grabber` | `opacity: 0`                                                                                                                                                                                                  |
| `.player__snap`                                  | `display: block; grid-row: 1 / 4; grid-column: 1; scroll-snap-align: start; scroll-snap-stop: always; pointer-events: none`                                                                                                                                                       |
| `.player__art`                                   | `grid-row: 2; grid-column: 1` (and `align-self: center`)                                                                                                                                                                                                                         |
| `.player__controls`                              | `grid-row: 3; grid-column: 1`                                                                                                                                                                                                                                                    |
| `.player__chapters`                              | `grid-row: 4; grid-column: 1; height: calc(100dvh - var(--player-compact)); padding-top: var(--space-2); scroll-snap-align: start; scroll-margin-top: var(--player-compact); view-timeline: --player-panel block`                                                              |
| `.player__chapters .player-tabs`                 | `margin-bottom: var(--space-2)`                                                                                                                                                                                                                                                  |
| `.player__chapters > [role='tabpanel']`, `.player__chapters > .player__chapter-list` | `overflow-y: hidden; overscroll-behavior-y: auto`                                                                                                                                                             |
| `.player__view[data-detent='list'] .player__chapters > [role='tabpanel']`, `... > .player__chapter-list` | `overflow-y: auto`                                                                                                                                                                         |
| forced colours: `.player__list-toggle`, `.player__compact` | toggle `border-color: ButtonText; color: ButtonText`; compact `border-bottom-color: CanvasText`                                                                                                                                                                       |

Outside the band (no media query): `.player__sheet, .player__head { display: contents }`;
`.player__dismiss, .player__snap, .player__compact, .player__list-toggle { display: none }`;
`.player__backdrop-frame` keeps `position: absolute; inset: 0; overflow: hidden`.

In the band also: `.player__slider { touch-action: pan-x pinch-zoom; }`, so a vertical drag on the position
slider moves neither the slider nor the sheet (FR-008); `pan-x` and `pinch-zoom` are supported in Safari
13 and later, unlike `pan-down` (research R2).

Removed: the `touch-action: pan-down pinch-zoom` rule and every `[data-scrolled]` selector.

### The decoration (R8)

```css
@supports (animation-timeline: view()) {
  @media (max-width: 59.99em) and (min-height: 30.01em) {
    .player__compact,
    .player__head > .player__collapse,
    .player__art {
      animation-duration: auto;
      animation-timing-function: var(--ease-linear);
      animation-fill-mode: both;
      animation-timeline: --player-panel;
      animation-range: cover var(--player-sheet-peek) cover calc(100dvh - var(--player-compact));
    }
    .player__compact { animation-name: player-compact-in; }
    .player__head > .player__collapse { animation-name: player-collapse-out; }
    .player__art { animation-name: player-art-give-way; transform-origin: 50% 0; }
  }
}

/* The same query as MOTION_OFF_QUERY in frontend/src/motion/motion.ts and the off switch in tokens.css. */
@media (prefers-reduced-motion: reduce), (forced-colors: active), (prefers-contrast: more) {
  .player__compact,
  .player__head > .player__collapse,
  .player__art {
    animation: none;
  }
}
```

Keyframes: `player-compact-in { from { opacity: 0 } to { opacity: 1 } }`, `player-collapse-out { to {
opacity: 0 } }`, `player-art-give-way { to { opacity: 0; scale: 0.6 } }`. `animation-name` is set
after the longhands so a shorthand never resets the timeline.

## 3. Strings and names

| Element                    | Name                                                  | State                                  |
| -------------------------- | ----------------------------------------------------- | -------------------------------------- |
| `.player__list-toggle`     | `aria-label="Список на весь екран"`                   | `aria-pressed="false"` at «Плеєр», `"true"` at «Список» |
| compact play               | `Відтворити` / `Пауза` (as every play button)         |                                        |
| compact chapter line       | text: `{chapter title}`, then `<span aria-hidden="true"> · {clockTime(elapsed)}</span>` |                      |
| compact cover              | `alt=""`                                              |                                        |
| `.player__dismiss`, `.player__snap` | `aria-hidden="true"`, empty                 |                                        |

## 4. Reach at each resting place (band only)

| Element                                  | «Плеєр»   | «Список»  |
| ---------------------------------------- | --------- | --------- |
| `.player__collapse`                      | reachable | `inert`   |
| `.player__art` | nothing to reach (`alt=""`, not focusable) | the same |
| `.player__controls` (stage and dock)     | reachable | `inert`   |
| `.player__compact`                       | `inert`   | reachable |
| `.player__list-toggle`                   | reachable | reachable |
| tabs and the list                        | reachable | reachable |

Keyboard order at «Плеєр»: «Згорнути», the list button, then today's order (slider, transport, volume,
dock, tabs, list). At «Список»: the compact play, the list button, the tabs, the list.

Focus rescue: when the resting place is about to change and `document.activeElement` is inside a part
that becomes `inert`, `Player` calls `listToggle.current.focus({ preventScroll: true })` first.

## 5. Intents (band only, from «Плеєр» only)

| Event                                                                                       | Effect              |
| ------------------------------------------------------------------------------------------- | ------------------- |
| a tab's `click` with `openedByOf(event) === 'pointer'`                                      | `moveTo('list')`    |
| `focus` (bubbling) on `.player__chapters` whose target is inside the selected tab panel or `.player__chapter-list` and `matches(':focus-visible')` | `moveTo('list')` |
| arrow keys, Home, End among the tabs; a press on a chapter, a note, a history entry          | nothing             |

## 6. Motion

| Path                                   | Motion allowed                                        | Motion off (019 switch)            |
| -------------------------------------- | ----------------------------------------------------- | ---------------------------------- |
| finger drag and release                | the platform's scroll and snap                        | the same (clarification 6)         |
| list button, intents                   | `scrollTo({ behavior: 'smooth' })`                    | `scrollTo({ behavior: 'instant' })` |
| compact row, «Згорнути», cover         | scroll-linked (section 2) where supported, else a `--duration-panel` fade at the resting place | instant at the resting place; cover not animated |
| the view's rising and folding (019)    | unchanged                                             | unchanged                          |
