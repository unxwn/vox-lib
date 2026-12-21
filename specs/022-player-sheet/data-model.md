# Data Model: The Phone Player as a Sheet

Nothing is stored and no API changes. This file fixes the client state, the hook's contract, the DOM
the CSS keys on, and the tokens. R numbers are research.md's.

## 1. The resting place (detent)

| Value      | Meaning                                                       | Scroll position (`.player__scroller`)            |
| ---------- | ------------------------------------------------------------- | ------------------------------------------------ |
| `'player'` | «Плеєр»: the full controls, the tabs and the first rows       | `sheetTop` = `.player__sheet.offsetTop` (0 or the dismiss area's height) |
| `'list'`   | «Список»: the compact row, the tabs, the list to the bottom   | `listTop` = `scrollHeight - clientHeight`        |

Folded is not a value: reaching `scrollTop <= 1` with a dismiss area folds the player through
`collapse()`, and the view unmounts as it does for «Згорнути».

Transitions:

| From       | Event                                                                 | To                       |
| ---------- | --------------------------------------------------------------------- | ------------------------ |
| (closed)   | the view opens in the band                                            | `'player'`, `scrollTop = sheetTop` before paint |
| `'player'` | scroll passes the midpoint of `sheetTop` and `listTop`                | `'list'`                 |
| `'list'`   | scroll comes back before the midpoint                                 | `'player'`               |
| any        | `moveTo(d)` (the list button, an intent)                              | `d` at once; scrolling follows |
| `'player'` | `scrollTop <= 1` with a dismiss area, after the opening placement     | folded (`collapse()`)    |
| any        | leaving the band (resize to 60em, below 30em tall)                    | none: attributes removed |
| any        | the view closes by any route                                          | none; next open is `'player'` |

While a `moveTo` scroll is under way, the midpoint rule is suspended until `|scrollTop - target| <= 1`
or a `pointerdown`, `wheel` or `keydown` on the scroller, so the state does not flicker back during
the glide.

## 2. `usePlayerSheet` (new, `frontend/src/player/usePlayerSheet.ts`)

```ts
export type Detent = 'player' | 'list'

/** The one-column, full-screen player: 018's phone layout band. */
export const SHEET_QUERY = '(max-width: 59.99em) and (min-height: 30.01em)'

export function usePlayerSheet(options: {
  scroller: RefObject<HTMLElement | null> // .player__scroller
  active: boolean                         // a book is loaded and the view is expanded
  onCollapse: () => void                  // Player's collapse(), read through a ref
  onChange?: (next: Detent, previous: Detent) => void // called before the state changes
}): {
  inBand: boolean      // SHEET_QUERY matches (false on the server)
  detent: Detent       // 'player' when not in the band
  moveTo: (detent: Detent) => void // no-op outside the band
}
```

- `inBand` from `useSyncExternalStore` on `matchMedia(SHEET_QUERY)`.
- Placement: a `useLayoutEffect` on `[active, inBand]` sets `scrollTop = sheetTop` and marks the
  sheet placed; a fold is never taken before that.
- Listeners on the scroller: `scroll` (passive), and `pointerdown`, `wheel`, `keydown` (passive) to
  end a pending `moveTo` wait; `resize` on `window` re-reads positions.
- `moveTo`: `scroller.scrollTo({ top, behavior: motionAllowed() ? 'smooth' : 'instant' })` with
  `motionAllowed` from `frontend/src/motion/motion.ts` (019's one question).
- Pure helpers, in `frontend/src/player/sheetPosition.ts` (no imports, so `node --test` can load it without
  React; tested by `frontend/tests/unit/player-sheet.test.ts`):
  `detentAt(scrollTop, sheetTop, listTop): Detent` (midpoint rule, `'list'` at or past the midpoint)
  and `isFold(scrollTop, sheetTop, placed): boolean` (`placed && sheetTop > 0 && scrollTop <= 1`).

`useSwipeToCollapse.ts` is deleted.

## 3. The DOM the CSS keys on

```text
section.player[data-expanded]
└── div.player__view[data-detent="player"|"list"]   (data-detent only in the band)
    ├── div.player__scroller
    │   ├── div.player__dismiss[aria-hidden]          (new; shown in the band with a coarse pointer)
    │   └── div.player__sheet                          (new wrapper; display: contents outside the band)
    │       ├── div.player__backdrop-frame[aria-hidden] (moved here from the view)
    │       └── div.player__layout
    │           ├── div.player__head                   (new; display: contents outside the band)
    │           │   ├── span.player__grabber[aria-hidden]   (moved in)
    │           │   ├── button.player__collapse              (moved in; inert at 'list')
    │           │   ├── div.player__compact                  (new; inert at 'player')
    │           │   │   ├── img.player__compact-cover[alt=""] (or placeholder span)
    │           │   │   ├── div.player__compact-titles
    │           │   │   │   ├── p.player__compact-book[lang]
    │           │   │   │   └── p.player__compact-chapter[lang] + span[aria-hidden] time
    │           │   │   └── button.player__button.player__button--play (Відтворити/Пауза)
    │           │   └── button.player__list-toggle[aria-pressed]  (new)
    │           ├── span.player__snap[aria-hidden]     (new; grid-row 1 / 4: the head, cover and controls rows)
    │           └── div.player__cluster
    │               ├── img.player__art                (alt=""; nothing to make inert)
    │               ├── div.player__controls           (inert at 'list')
    │               └── div.player__chapters           (the panel; snap area for 'list')
    │                   ├── div.player-tabs[role=tablist]
    │                   └── div[role=tabpanel] (overflow hidden at 'player', auto at 'list')
    └── button.player__ghost                           (unchanged)
```

`inert` and `data-detent` are set only while `inBand` is true.

## 4. Tokens (`frontend/src/styles/tokens.css`, player block)

| Token                    | Value                                                                                                                                                 | Use                                         |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `--player-compact`       | `3.75rem` (60 px)                                                                                                                                     | the head's height at both resting places    |
| `--player-compact-cover` | `2rem` (32 by 48)                                                                                                                                     | the compact row's cover width               |
| `--player-sheet-peek`    | `calc(var(--space-2) + 1px + var(--target-min) + 2 * var(--space-1) + 2px + var(--space-2) + 2.5 * (var(--target-min) + var(--space-1)))` (191 px) | the panel's head and 2.5 rows at «Плеєр»    |

Existing tokens used: `--player-art-floor`, `--player-art-max`, `--player-play`, `--target-min`,
`--surface-raised`, `--surface-sunk`, `--border-structural`, `--border-control`, `--heading`,
`--text-muted`, `--ground`, `--duration-panel`, `--ease-state`, `--ease-linear`, `--space-*`,
`--radius-*`. No colour is added, so the contrast matrix in `check-design-tokens.mjs` is unchanged.
