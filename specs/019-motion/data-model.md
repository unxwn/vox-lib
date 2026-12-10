# Data Model: Motion

Nothing is stored or sent. This file describes the design tokens, the client state and the small
modules the feature adds. Research numbers (R1 and so on) are in research.md.

## 1. The motion set (`frontend/src/styles/tokens.css`, a new "Motion" block)

| Token                    | Value                             | Used for                                                                     |
| ------------------------ | --------------------------------- | ---------------------------------------------------------------------------- |
| `--duration-state`       | `150ms`                           | hover, press, check, selection: colour, background, edge, shadow, press scale |
| `--duration-panel`       | `200ms`                           | entrance of the avatar panel, a sheet above its opener, the closing message, the bar's return |
| `--duration-panel-exit`  | `150ms`                           | their exits                                                                  |
| `--duration-sheet`       | `260ms`                           | entrance of a phone sheet and of the drawer                                  |
| `--duration-sheet-exit`  | `200ms`                           | their exits                                                                  |
| `--duration-view`        | `320ms`                           | the full player rising                                                       |
| `--duration-view-exit`   | `260ms`                           | the full player going down                                                   |
| `--duration-page`        | `200ms`                           | the page cross-fade                                                          |
| `--duration-confirm`     | `1000ms`                          | the skip confirmation                                                        |
| `--duration-arrival`     | `3300ms`                          | the arrival's light (0.3 s in, 1.5 s hold, 1.5 s out)                        |
| `--duration-pulse`       | `900ms`                           | the catalogue's playing indicator (today's raw value, moved)                 |
| `--ease-enter`           | `cubic-bezier(0.05, 0.7, 0.1, 1)` | something arriving: fast start, long settle                                  |
| `--ease-exit`            | `cubic-bezier(0.3, 0, 0.8, 0.15)` | something leaving: slow start, fast end                                      |
| `--ease-state`           | `cubic-bezier(0.2, 0, 0, 1)`      | a change in place, the page fade, the arrival's light                         |
| `--ease-pulse`           | `ease-in-out`                     | the playing indicator (today's raw value, moved)                             |
| `--rise-small`           | `0.5rem`                          | the distance a sheet above its opener, the avatar panel, the message and the bar travel |
| `--rise-confirm`         | `1.5em`                           | the skip confirmation's rise                                                 |
| `--press-scale`          | `0.97`                            | a compact button while pressed                                               |
| `--arrival-light`        | a colour, chosen by the matrix    | the arrival's fill (R11)                                                     |

`--arrival-light` is a colour role and lives with the colours; it must give at least 4.5:1 to
`--text`, `--text-muted`, `--heading` and `--badge-listen-text`, and at least 3:1 to `--link`.
Those five pairs go into `CONTRAST_FLOORS` in `check-design-tokens.mjs` and, in prose with measured
ratios, into `specs/003-visual-identity/data-model.md`.

### The off switch

Directly after the block, and nowhere else for timing:

```css
@media (prefers-reduced-motion: reduce), (forced-colors: active), (prefers-contrast: more) {
  :root {
    --duration-state: 0s;
    --duration-panel: 0s;
    --duration-panel-exit: 0s;
    --duration-sheet: 0s;
    --duration-sheet-exit: 0s;
    --duration-view: 0s;
    --duration-view-exit: 0s;
    --duration-page: 0s;
    --duration-confirm: 0s;
    --duration-arrival: 0s;
    --duration-pulse: 0s;
  }
}
```

The same query string is `MOTION_OFF_QUERY` in `frontend/src/motion/motion.ts` and appears in
`catalogue.css` for the arrival's still mark; a comment at each of the three places names the
other two.

## 2. Is motion allowed (`frontend/src/motion/motion.ts`, new)

```ts
export const MOTION_OFF_QUERY =
  '(prefers-reduced-motion: reduce), (forced-colors: active), (prefers-contrast: more)'

/** False on the server, where nothing may move before the browser has said so. */
export function motionAllowed(): boolean

/** Follows MOTION_OFF_QUERY live; the server snapshot is false. */
export function useMotionAllowed(): boolean

/** True where a closed dialog can stay in the top layer for its exit (`overlay` transitions). */
export function topLayerExitSupported(): boolean
```

`SkipButton.tsx`'s `useReducedMotion`, `subscribeToMotion` and `REDUCED_MOTION` are removed in
favour of `useMotionAllowed`.

## 3. Leaving elements (`frontend/src/motion/presence.tsx`, new)

```ts
export type Presence = {
  /** Rendered: open, or leaving. */
  present: boolean
  /** Closed, and still painted for its exit. */
  leaving: boolean
}

export function usePresence(open: boolean, element: RefObject<HTMLElement | null>): Presence

export function Leaving(props: { open: boolean; children: ReactNode }): ReactNode

export function useLeaving(): {
  leaving: boolean
  /** Attach to the element whose own animations the exit waits for. */
  exitRef: RefCallback<HTMLElement>
}

/** The longest an exit is waited for, whatever its animations say. */
export const EXIT_FALLBACK_MS = 600
```

States of one element:

| State     | `present` | `leaving` | Element                                              | Entered by                          |
| --------- | --------- | --------- | ---------------------------------------------------- | ----------------------------------- |
| closed    | false     | false     | not rendered                                         | exit settled, or `open` false with motion off |
| open      | true      | false     | rendered, usable; entrance runs from `@starting-style` | `open` true                         |
| leaving   | true      | true      | rendered, `inert`, `data-leaving`, exit runs         | `open` false with motion allowed    |

Transitions: closed to open on `open` true; open to leaving on `open` false when motion is allowed
and the element exists; leaving to open on `open` true, where a dialog calls `showModal()` again
because it was closed at the start of its exit (R5); open to closed on `open` false when motion is not allowed (same render);
the pending wait is then ignored (generation counter incremented); leaving to closed when every animation with `effect.target === element` has settled
(`Promise.allSettled` over `finished`), or none exists, or `EXIT_FALLBACK_MS` has passed.

## 4. Attributes the CSS keys on

| Element                  | Open                          | Leaving                                         | Owner          |
| ------------------------ | ----------------------------- | ----------------------------------------------- | -------------- |
| a sheet (`<dialog>`)     | `[open]`                      | not `[open]`, `inert`, `data-leaving`           | `PlayerSheet`  |
| the drawer (`<dialog>`)  | `[open]`                      | not `[open]`, `inert`, `data-leaving`           | `NavDrawer`    |
| the full player's view   | not `[hidden]`                | `inert`, `data-leaving`                         | `Player`       |
| the player region        |                               | `data-view-leaving` (the bar stacks above the view) | `Player`   |
| the closing message      | rendered                      | `inert`, `data-leaving`                         | `Player`       |
| the avatar panel         | not `[hidden]`                | `[hidden]`, `inert` (no presence, R7)           | `SessionMenu`  |
| a chapter row            | `.chapters__item--arrived` from the hash | (no leaving; its light is an animation, section 6) | `ChapterList` |

## 5. The skip confirmation (`frontend/src/player/SkipButton.tsx`, changed)

```ts
const [presses, setPresses] = useState(0)        // the key: a new press restarts the animation
const [total, setTotal] = useState<number | null>(null)  // null: nothing showing
```

| Event                                   | `total` becomes          | Shown            |
| --------------------------------------- | ------------------------ | ---------------- |
| press, nothing showing                  | `seconds`                | «+10» / «−10»    |
| press, confirmation showing             | `total + seconds`        | «+20», «+30» …   |
| the confirmation's `animationend`       | `null`                   | nothing          |
| motion not allowed                      | unchanged by presses     | nothing rendered |

The interval is the button's `seconds` at the press (the skip step can change between presses; the
sum adds what each press actually skipped).

## 6. The arrival (`frontend/src/catalogue/useChapterArrival.ts` and `HistoryList.tsx`, changed)

| Step                       | Motion allowed                                                                        | Motion off (unchanged from 016)            |
| -------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------ |
| entry pressed              | `documentElement.style.scrollBehavior = 'smooth'`, then the collapse request and the navigation (016) | the collapse request and the navigation    |
| router's hash scroll       | glides (inline style)                                                                  | jumps                                      |
| the hook, on arrival       | focus with `preventScroll`; `scrollIntoView({ block: 'center', behavior: 'smooth' })`; clear the inline `scrollBehavior` | focus with `preventScroll`; `scrollIntoView({ block: 'center' })` |
| after the scroll ends      | `chapter-arrival` animation on the row: `currentTime = 0`, `play()`                    | nothing                                    |
| the row's look             | its own, with the light passing over it once                                          | 016's still bar while the hash names it    |

"The scroll ends": the first of `scrollend` on `window`, 1000 ms, or at once when
`Math.abs(rowCentre - viewportCentre) < 2` before scrolling.

## 7. The page boundary (`frontend/src/root.tsx`, changed)

```tsx
<main id="main" tabIndex={-1}>
  <ViewTransition name="page" update={pageChanged ? 'page' : 'none'}>
    <div className={...page-column...}>
      ...
    </div>
  </ViewTransition>
</main>
```

`pageChanged` is `shownPath.current !== pathname`, with `shownPath` a ref assigned in a
`useLayoutEffect` keyed on `pathname` (R12).
