# Implementation Plan: The Phone Player as a Sheet

**Branch**: `feature/player-sheet` | **Date**: 2026-12-21 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/022-player-sheet/spec.md`

## Summary

Frontend only; no API, no stored value. On a phone (018's one-column band, under 60em wide and over
30em tall) the expanded player's existing scroller becomes a native, snapping sheet:

- **The sheet** (R3, R5): `.player__scroller` snaps (`y mandatory`) between an empty dismiss area
  (touch devices only) at its top, «Плеєр» (the sheet's top, marked by an empty `.player__snap`) and
  «Список» (the panel, exactly one screen tall under a 60 px head). The phone's own scrolling follows
  the finger, carries the fling and settles; reaching the dismiss area folds the player through the
  same `collapse()` as «Згорнути», so 019's exit and the bar's return are untouched and nothing jumps.
- **The list** (R4): the tab panel is `overflow-y: hidden` at «Плеєр» (a push moves the sheet) and
  `auto` at «Список» (it scrolls by itself; a pull at its start chains to the sheet).
- **The head** (R5, R7): «Згорнути», the grabber and a new toggle «Список на весь екран»
  (`aria-pressed`) at «Плеєр»; the compact row (cover, book, chapter · time, play) and the same toggle
  at «Список». What is under the head is `inert`; focus is rescued to the toggle.
- **Script** (R6): `usePlayerSheet` replaces `useSwipeToCollapse`: band detection, opening placement,
  the resting place from the scroll position, the fold, `moveTo` for the toggle and the intents.
- **Decoration** (R8): with motion on and `animation-timeline` support (Chrome 115, Safari 26), the
  cover shrinks and fades and the compact row fades in with the scroll; otherwise a fade at the resting
  place, instant under 019's switch.
- **Intents** (R7): a pointer press on a tab, or keyboard focus entering the list, moves to «Список».
- **Unchanged** (R11): from 60em and below 30em tall the new wrappers are `display: contents` and the
  new parts are not displayed.

## Technical Context

**Language/Version**: TypeScript 7 with React 19.3, React Router 8.5, Vite 8 (frontend).

**Primary Dependencies**: none new (no gesture or animation library, 019 R1).

**Storage**: none.

**Testing**: Playwright with axe against the real stack, Chromium only, touch through CDP as
`player-swipe.spec.ts` does; `node --test` for the hook's two pure helpers. WebKit cannot run here
(R12); the owner's iPhone pass is in quickstart.md.

**Target Platform**: evergreen browsers; the owner's iPhone in Chrome (WebKit). Scroll snapping and
sticky positioning everywhere; the scroll-linked decoration from Chrome 115 and Safari 26.

**Project Type**: web application; this feature is frontend only.

**Performance Goals**: the sheet's movement is compositor scrolling; the decoration animates only
`opacity` and `scale`; the hook's `scroll` listener reads two numbers and sets state only on a change
of resting place.

**Constraints**: Constitution I; every colour, duration and easing a token (`check-design-tokens.mjs`
checks 1, 5 and 7); no `outline: none`; 44 px targets; the compact row opaque; 018's and 019's rules
(the bar hidden while the view is open, never a `transform` or `filter` on `.player`, the view moved
only by `translate`, focus and `inert` at the press); 60em and up and below 30em tall unchanged.

**Scale/Scope**: frontend files changed: `Player.tsx`, `NotesTab.tsx`, `PlayerChapterList.tsx`,
`player.css`, `tokens.css`; added `usePlayerSheet.ts` and `sheetPosition.ts`; deleted `useSwipeToCollapse.ts`. Tests:
`player-swipe.spec.ts` rewritten, `player-sheet.spec.ts` and `tests/unit/player-sheet.test.ts` new,
`player-one-screen.spec.ts` and any phone spec that crosses resting places updated.

## Constitution Check

_Before Phase 0 and again after Phase 1; both pass._

| Question             | Answer |
| -------------------- | ------ |
| 1. Accessibility     | Yes. The gesture is a convenience: a named toggle with a state (`aria-pressed`) moves between the resting places by pointer, keyboard and screen reader; Escape and «Згорнути» fold as today; intents never act on arrow keys. Only one play button is reachable at a time; what lies under the opaque head is `inert`, and focus that was there moves to the toggle, never to nothing. The compact row is opaque, so axe measures it; every control is 44 px. The scroll-linked effect is decoration meeting the four conditions: never under text at rest (the compact row is fully opaque at «Список»), CSS only and so invisible to assistive technology, `animation: none` under reduced motion, more contrast and forced colours, no flashing. Media session unchanged. |
| 2. Dependency rule   | Not touched: no backend change. |
| 3. Audio and access  | No change. |
| 4. HTTP              | No new routes. |
| 5. Tests             | No endpoint behaviour changes. Every client behaviour names its spec in tasks.md: `player-swipe.spec.ts`, `player-sheet.spec.ts`, `player-one-screen.spec.ts`, and the unit test of `detentAt` and `isFold`. |
| 6. Abstractions      | None of Principle VII's deferred patterns. One hook replaces one hook. |

Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/022-player-sheet/
├── spec.md
├── plan.md              # this file
├── research.md          # R1 to R12, with the WebKit verdicts
├── data-model.md        # the resting place, the hook, the DOM, the tokens
├── quickstart.md        # commands and the owner's iPhone check
├── contracts/
│   └── ui.md            # the two resting places, every CSS rule, names, reach, intents, motion
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
frontend/
├── src/
│   ├── player/
│   │   ├── Player.tsx               # the dismiss area, the sheet wrapper, the head, the compact row,
│   │   │                            # the toggle, the snap marker, inert, focus rescue, intents
│   │   ├── usePlayerSheet.ts        # new (R6)
│   │   ├── sheetPosition.ts         # new: SHEET_QUERY, detentAt, isFold (no imports, unit-tested)
│   │   ├── useSwipeToCollapse.ts    # deleted
│   │   └── PlayerChapterList.tsx    # R9: scroller search, the playing row at the top in the band
│   ├── notes/
│   │   └── NotesTab.tsx             # R7: onWorkWithList from a tab's pointer press and focus in the list
│   └── styles/
│       ├── player.css               # contracts/ui.md section 2; the touch-action rule removed
│       └── tokens.css               # three tokens
└── tests/
    ├── unit/player-sheet.test.ts    # new
    └── a11y/
        ├── player-swipe.spec.ts     # rewritten
        ├── player-sheet.spec.ts     # new
        └── player-one-screen.spec.ts# phones updated
CLAUDE.md                            # a gotcha: the phone player is a scroll-snap sheet
```

**Structure Decision**: the existing web application layout; frontend only.

## Coordination with 018 and 019

- 018's rules hold: the bar is hidden while the view is open; nothing is put on `.player`; the page
  behind is inert and locked; at 60em and below 30em tall the layout is 018's.
- 019's rules hold: the view rises and leaves by `translate` on `.player__view`; the swipe no longer
  writes any style on the view (the old hook's inline `transform` is gone), so 019's exit is never
  disturbed; `usePresence` still decides the view's rendering; focus and `inert` follow `expanded` at
  the press. The fold by swipe calls the same `collapse()`.
- The mix-blend card of the stage (018 round 3) needs nothing isolating between it and the backdrop:
  the backdrop moves into the sheet, and no ancestor of the stage gains `z-index`, `opacity`, `filter`
  or `isolation` (the head's `z-index` is a sibling's).

## Phases

- **Phase 0** (research.md): R1 to R12. No open questions; the decisions the owner has not seen are
  the spec's nine clarifications.
- **Phase 1** (data-model.md, contracts/ui.md, quickstart.md): done.
- **Phase 2** (tasks.md): setup (tokens, unit test), foundational (the hook and the DOM), US1 (the
  sheet and the fold), US2 (the two resting places), US3 (toggle, reach, intents), polish (screenshots,
  CLAUDE.md, the suite).

## Risks

- **iOS chaining from the list to the sheet** (R4) cannot be tested here. If iOS rubber-bands the list
  instead, the head and the toggle still reach «Плеєр». Quickstart row 6.
- **Grid sizing against `max-height`** (R5) may differ between engines; the rows test fails loudly and
  R5 gives the fallback.
- **Phone specs that press a tab, then a control above it** will meet an `inert` control at «Список»
  and time out; tasks.md runs the phone specs and adds a return to «Плеєр» where needed.
- **Chromium's synthetic touch** may hold back more than the platform's usual slop before scrolling;
  the swipe spec measures the follow after the first move that scrolled, not from the touch's start.
- **The first paint at «Плеєр»**: the scroller mounts at 0, the dismiss area's top. The layout effect
  places it before paint and the fold waits for that placement; `player-sheet.spec.ts` asserts the view
  opens at «Плеєр» and is never folded by opening.
- **The page shows above the sheet while it is pulled down.** It is inert and locked, as under any
  phone sheet; the bar returns only at the fold, as 019 has it.

## Complexity Tracking

Empty: no Constitution Check violation.
