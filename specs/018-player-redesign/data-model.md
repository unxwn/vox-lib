# Data Model: The Expanded Player on One Screen

Nothing is stored and nothing reaches the API. This file records the client state the feature
adds or changes, its transitions, and the tokens. Section numbers are referenced from tasks.md.

## 1. The expanded view (`frontend/src/player/Player.tsx`)

| Field                  | Type                  | Meaning                                                              |
| ---------------------- | --------------------- | -------------------------------------------------------------------- |
| `expanded`             | `boolean`             | The view is open. Unchanged; still the one source of the open state. |
| `returnFocus` (ref)    | `HTMLElement \| null` | The start control that asked for the view (014), or null.            |
| `focusHeading` (ref)   | `boolean`             | Focus is owed to the view's heading after the next expanded commit.  |

Derived, never stored:

- `data-expanded` on `.player`: present while `expanded`. CSS hides `.player__bar` from it (R1).
- `data-player-open` on `<html>`: present while `expanded` and the viewport is at least 30em tall
  (R3). Set and removed by `useLockPageScroll`, whose cleanup always removes it.
- The page's `inert`: as today (`useInertPage`, same condition as the lock).
- The body's bottom padding and the root's scroll padding: the bar's height, not updated while
  `expanded` (R2).

### Transitions

| From   | Event                                              | To     | Focus after                                    |
| ------ | -------------------------------------------------- | ------ | ---------------------------------------------- |
| closed | the bar's «Розгорнути програвач»                   | open   | the view's heading (new: was the toggle)       |
| closed | `fullPlayerRequests` `open` (a start control)      | open   | the view's heading (unchanged)                 |
| open   | «Згорнути програвач», or Escape inside the view    | closed | `returnFocus` if connected, else the toggle    |
| open   | `fullPlayerRequests` `collapse` (a history link)   | closed | the link's destination (unchanged, 016 R12)    |
| open   | the address changes                                | closed | wherever the navigation puts it (unchanged)    |
| open   | «Закрити книжку»                                   | none   | the page's main heading (unchanged, 015)       |
| open   | sign-out (the book goes)                           | none   | unchanged                                      |

## 2. A sheet's opening (`frontend/src/player/PlayerSheet.tsx`)

```ts
export type SheetOpening = 'keyboard' | 'pointer'

/** Enter and Space fire `click` with `detail` 0; any pointer, a touch included, with 1 or more. */
export function openedByOf(event: { detail: number }): SheetOpening
```

Each opener's state changes from `open: boolean` to `opening: SheetOpening | null` (null when shut),
and passes it to `PlayerSheet` as `openedBy` (optional, default `'keyboard'`, today's behaviour).
`PlayerSheet` focuses `initialFocus` for `'keyboard'` and its title (`tabIndex={-1}`) for
`'pointer'`; nothing else in it changes.

Openers: `SpeedControl` (dock item and bar pill, `SpeedSheet.tsx`), `SleepTimerControl`,
`SkipStepControl` (`PlayerSettings.tsx`), the note's `compose(opener, restored?, openedBy?)` in
`NoteSheet.tsx` (called by `NoteDockItem` and the notes tab's button; a restored draft passes
nothing), and `MomentButton`'s `onPress` (`NoteSheet.tsx`, `NoteList.tsx`), which opens
`MomentEditor` and now receives the click event.

## 3. The reset badge (`frontend/src/player/DockItem.tsx`)

```ts
type Reset = { name: string; onReset: () => void }

/** A dock item with room for a reset badge at its lower right corner (018 R9). */
export function DockSlot(props: DockItemProps & { reset?: Reset }): JSX.Element
```

| Item  | Badge while          | `name`                   | `onReset`                                                       |
| ----- | -------------------- | ------------------------ | --------------------------------------------------------------- |
| speed | `state.rate !== 1`   | «Скинути швидкість до 1×» | `setRate(1)`, `announce('Швидкість: 1×.')`, focus the item       |
| timer | `choice !== 'off'`   | «Вимкнути таймер сну»     | `setSleepTimer('off')`, `announce(ANNOUNCEMENTS.sleepTimerOff)`, focus the item |

A badge that unmounts while it holds focus (the timer ends by itself) moves focus to its item.

## 4. The closing message (`Player.tsx`, `PlayerProvider.tsx`)

```ts
// PlayerProvider: close() returns, or null when nothing was loaded
type CloseOutcome = { text: string; book: BookDetail; place: ListeningPosition | null }

// Player
type Notice = { text: string; book: BookDetail; place: ListeningPosition | null; key: number }
```

| Event                                              | Effect on `notice`            | Focus                              |
| -------------------------------------------------- | ----------------------------- | ---------------------------------- |
| «Закрити книжку»                                   | set                           | the page's main heading (015)      |
| «Продовжити слухати»                               | cleared (the book starts)     | the bar's play button              |
| × or Escape inside the message                     | cleared                       | the page's main heading            |
| any book starts                                    | cleared                       | unchanged                          |
| the address changes                                | cleared                       | unchanged (the navigation's)       |
| `closedPlace(book.slug)` turns null while `place` was not null (sign-out, session ended) | cleared | the main heading if focus was inside |
| time passing                                       | nothing (no timer)            |                                    |

«Продовжити слухати» is drawn only while `place !== null` and `closedPlace(book.slug) !== null`.

## 5. Tokens (`frontend/src/styles/tokens.css`)

| Token                   | Value (starting point)                          | Use                                         |
| ----------------------- | ----------------------------------------------- | ------------------------------------------- |
| `--player-backdrop`     | `blur(3rem) saturate(220%) brightness(80%)`     | changed: the view's backdrop filter (R7)    |
| `--player-scrim`        | `rgb(7 13 34 / 72%)`                            | new: under `.player__stage` (R7)            |
| `--player-art-floor`    | `5rem`                                          | new: the cover's least height, 1 and 2 columns |
| `--player-art-max`      | `16.5rem`                                       | new: the cover's greatest height, 1 and 2 columns |
| `--player-panel`        | `21.25rem`                                      | new: the panel's width in two columns       |
| `--player-panel-wide`   | `25rem`                                         | new: the panel's width in three columns     |
| `--player-panel-peek`   | the tab list plus one row, from their tokens    | new: the panel's least height on a phone    |
| `--dock-reset`          | `1.625rem`                                      | new: the reset badge's size (26 px)         |

Removed if nothing else reads them after the change: `--player-art`, `--player-art-narrow`,
`--player-chapters`. The backdrop and scrim values are tuned against the pixel test (R7); the
test's floors are never lowered.

New constrained pair in `frontend/scripts/check-design-tokens.mjs` and in
`specs/003-visual-identity/data-model.md`: `--ground` on `--badge-listen-text`, floor 3, the reset
badge's glyph.
