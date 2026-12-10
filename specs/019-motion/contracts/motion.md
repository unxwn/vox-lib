# Contract: Motion

What each surface does on entrance and on exit, with motion allowed, and what is true at the moment
of the press, whatever the motion. Durations and easings are the tokens of data-model.md section 1;
"at once" means in the same task as the press, before the next frame. With motion off (reduced
motion, forced colours or more contrast) every row below is instant, and the "at the press" column
is unchanged. Class names are today's; after 018 lands they mean the element that plays the same
role (research R14).

## 1. Surfaces

| Surface | Entrance (from, to, duration, easing) | Exit (to, duration, easing) | At the press of close | During the exit |
| ------- | ------------------------------------- | --------------------------- | --------------------- | --------------- |
| Full player view (`.player__view`) | `translate: 0 100%` to `0 0`, `--duration-view`, `--ease-enter` | to `translate: 0 100%`, `--duration-view-exit`, `--ease-exit` | `aria-expanded="false"`; page not `inert`; focus where 014 and 018 send it | view `inert`, `data-leaving`, out of the accessibility tree; presses fall through |
| Bar returning (`.player__bar`, 018) | `opacity: 0; translate: 0 var(--rise-small)` to rest, `--duration-panel`, `--ease-enter`; stacked above the leaving view | (does not leave while the player exists) | visible and focusable at once | drawn above the leaving view |
| Full player in a short window (`max-height: 30em`) | none | none | as above | no exit |
| Sheet, phone width (`.sheet`, below 40em) | `translate: 0 100%` to `0 0`, `--duration-sheet`, `--ease-enter` | to `translate: 0 100%`, `--duration-sheet-exit`, `--ease-exit` | `dialog.close()`; focus on the opener; page reachable | `inert`, `data-leaving`, still in the top layer (`overlay`) |
| Sheet above its opener (40em and up) | `opacity: 0; translate: 0 var(--rise-small)` to rest, `--duration-panel`, `--ease-enter` | to `opacity: 0; translate: 0 var(--rise-small)`, `--duration-panel-exit`, `--ease-exit` | as above | as above |
| Sheet centred (`[data-centered]`) | `opacity: 0; scale: 0.96` to rest, `--duration-panel`, `--ease-enter` | to `opacity: 0; scale: 0.96`, `--duration-panel-exit`, `--ease-exit` | as above | as above |
| Sheet backdrop (`.sheet::backdrop`) | `background-color: transparent` to `var(--sheet-backdrop)`, the sheet's duration | back to `transparent`, the sheet's exit duration | not blocking | painted, not hit |
| Navigation drawer (`.nav-drawer`) | `translate: 100% 0` to `0 0`, `--duration-sheet`, `--ease-enter` | to `translate: 100% 0`, `--duration-sheet-exit`, `--ease-exit` | `dialog.close()`; focus on «Меню» | `inert`, `data-leaving`, in the top layer |
| Drawer backdrop | as the sheet backdrop | as the sheet backdrop | | |
| Avatar panel (`.session-menu__panel`) | `opacity: 0; translate: 0 calc(-1 * var(--rise-small))` to rest, `--duration-panel`, `--ease-enter` | the reverse, `--duration-panel-exit`, `--ease-exit` | `hidden`, `inert`; focus as today | painted only, by `display` allow-discrete |
| Closing message (`.player-closed`) | `opacity: 0; translate: 0 var(--rise-small)` to rest, `--duration-panel`, `--ease-enter` | to `opacity: 0; translate: 0 var(--rise-small)`, `--duration-panel-exit`, `--ease-exit`, only when it goes by itself | (it holds no focus when it goes: 018 keeps it while held) | `inert`, `data-leaving` |
| Closing message, listening resumes | | none: gives way at once | | |
| Skip confirmation (`.skip__confirm`) | the keyframes of research R9, `--duration-confirm`, `--ease-enter` | (part of the keyframes) | | `aria-hidden`, `pointer-events: none` |
| Arrival's light (`.chapters__item--arrived`) | keyframes `chapter-arrival` (research R11), `--duration-arrival`, `--ease-state`, started by the hook after the scroll ends | (part of the keyframes) | focus on the row at arrival | |
| Page content (`::view-transition-old(page)`, `::view-transition-new(page)`) | the browser's cross-fade, `--duration-page`, `--ease-state`; the group does not morph | | focus and scroll as today | live page beneath; header, footer, player not captured |

The leaving sheet's exit is skipped (it unmounts at once) where `topLayerExitSupported()` is false;
its entrance runs everywhere `@starting-style` is supported.

## 2. Controls

| Element | Properties that transition (`--duration-state`, `--ease-state`) | Press (`:active`, not `[aria-disabled='true']`) |
| ------- | ---------------------------------------------------------------- | ----------------------------------------------- |
| every `button`, `a`, `summary`, `label.chip`, `[role='tab']` (`:where`, zero specificity, `base.css`) | `color`, `background-color`, `border-color`, `box-shadow`, `filter`, `scale` | none by default |
| `.player__button`, `.sheet__button`, `.dock-item`, `.chip__face`, `.history-entry__play`, `.way-back`, `.continue__button`, `.session-menu__panel button` | as above | `scale: var(--press-scale)` |
| `.chip__face`, `.player-tab`, `.dock-item[aria-pressed='true']` | as above, so check and selection fade | |
| `.chapters__item`, `.player__chapter-button`, `.history-entry` | `background-color`, `border-color`, `box-shadow` | none |
| anything focused | `outline` never transitions | |

Existing component transitions (`.book-card`, `.continue__button`, `.pill-link`) keep their own
property lists and take their values from the tokens.

## 3. The history entry

| State | Background | Edge | Text | Pointer |
| ----- | ---------- | ---- | ---- | ------- |
| resting | `--surface-sunk` | `--border-structural` | as today | hand over the whole entry |
| hovered (not over «Слухати звідси») | `--surface-raised` | `--border-control` | no underline | hand |
| «Слухати звідси» hovered | entry as resting; the pill `--surface` as today | | | hand |
| focused by keyboard | as today: the entry draws the focus ring, at once | | | |

## 4. The arrival's still mark (motion off only)

```css
/* The same query as MOTION_OFF_QUERY in frontend/src/motion/motion.ts and the off switch in tokens.css. */
@media (prefers-reduced-motion: reduce), (forced-colors: active), (prefers-contrast: more) {
  .chapters__item.chapters__item--arrived {
    border-inline-start: 4px solid var(--link);
    padding-inline-start: calc(var(--space-3) - 3px);
  }
}
```

with the phone width's `calc(var(--space-2) - 3px)` inside the same query, and the forced-colours
`CanvasText` rule as today. With motion allowed `.chapters__item--arrived` carries only the paused
`chapter-arrival` animation.

## 5. Unchanged

Every accessible name, every announcement, every focus destination, every `aria-*` state, every
string. Nothing in this feature is read by a screen reader.
