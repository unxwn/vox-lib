# Implementation Plan: Volume on Computers, and Closing the Current Book

**Branch**: `feature/player-volume-close` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/015-player-volume-close/spec.md`

## Summary

Two frontend slices on the existing stack; the API is untouched.

- **US1, volume** (R1 to R6, R12): a pure module `volume.ts` holds the choice (a level from 5 to 100
  and a mute flag; the slider at 0 is muted with the level kept), its words and its storage
  (`voxlib.volume`). The provider gains a `VolumeStore` that knows whether the control is offered (a
  hovering fine pointer, and a probe that the browser honours volume writes), applies the chosen
  gain to both audio elements, and lets the sleep timer fade from it and back to it. A
  `VolumeControl` (speaker button and native range in a group «Гучність») sits in the bar from 60em
  and in its own row of the expanded view.
- **US2, closing** (R7 to R11): the dock gains a sixth item «Закрити», and on phones becomes rows of
  three. The provider gains `close()`, which saves the place as leaving the page does, records the
  pause in the history, and unloads through `unload()`, now shared with `clear()`. The closed place
  wins over reads for the rest of the visit (book page, continue card, card badge). `Player` moves
  focus to the page's `h1` and shows a six-second message.

The two stories touch the same files (`PlayerProvider.tsx`, `Player.tsx`, `player.css`) in
different functions, and are independent in behaviour.

## Technical Context

**Language/Version**: TypeScript 7 with React 19, React Router 8, Vite 8 (frontend).

**Primary Dependencies**: none new.

**Storage**: browser `localStorage` (`voxlib.volume`). No database change.

**Testing**: `node --test` unit tests (`frontend/tests/unit`), Playwright with axe
(`frontend/tests/a11y`) against the real stack.

**Target Platform**: evergreen browsers, phones from 320 px; the volume only on devices with a
hovering fine pointer whose browser honours volume writes.

**Project Type**: web application; this feature is frontend only.

**Performance Goals**: a slider drag re-renders only the volume controls (the store pattern of
`SleepTimerStore`), never the book page.

**Constraints**: Constitution I; every colour literal in `tokens.css` only
(`check-design-tokens.mjs`); every region that holds text opaque; the zero-incomplete contrast
checks unchanged; no control drawn twice (Player.tsx's rule); 44 px targets; the sleep timer's 009
and 014 behaviour unchanged except for the base of the fade.

**Scale/Scope**: about 14 frontend files changed or added; 2 new Playwright spec files and 3
extended; 1 new unit test file.

## Constitution Check

_Before Phase 0 and again after Phase 1; both pass._

| Question                    | Answer |
| --------------------------- | ------ |
| 1. Accessibility            | Yes. A native range with value text in words and a button named for its action, in a named group; no shortcuts and no global keys; the closing said once through the existing polite region and shown in an opaque message that never covers focus; focus moved to the page's heading; 44 px targets; axe on every new state, including a phone context and a context where volume writes are refused. Media session: the close resets it, so the lock screen loses the book. No decoration. |
| 2. Dependency rule          | Not touched: no backend change. Client rules stay in pure modules (`volume.ts`) and the provider, not in components. |
| 3. Audio and access         | No change: no new audio path, no caching, no new URL. Closing drops the signed address with the rest. |
| 4. HTTP                     | No new routes. The close's save is the existing `PUT` of the listening position. |
| 5. Tests                    | No endpoint behaviour changes. Every client behaviour names its test in tasks.md: `volume.test.ts`, `player-volume.spec.ts`, `player-close.spec.ts`, the fade tests in `player-sleep-timer.spec.ts`, and the dock layout tests. |
| 6. Abstractions             | None of Principle VII's deferred patterns. `VolumeStore` is the subscribe and read pair the provider already uses three times. |

Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/015-player-volume-close/
├── spec.md
├── plan.md              # this file
├── research.md          # R1 to R12
├── data-model.md        # the volume choice, the stores, closing
├── quickstart.md
├── contracts/
│   └── ui.md            # the volume control, «Закрити», the message, icons
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
frontend/
├── src/
│   ├── components/
│   │   ├── icons.tsx                  # US1: VolumeIcon, VolumeMutedIcon
│   │   └── BookCard.tsx               # US2: the badge prefers the closed place
│   ├── catalogue/
│   │   └── useSavedPosition.ts        # US2: prefers the closed place
│   ├── library/
│   │   └── ContinueCard.tsx           # US2: prefers the closed place
│   ├── player/
│   │   ├── volume.ts                  # US1: new, pure
│   │   ├── VolumeControl.tsx          # US1: new
│   │   ├── usePlayer.ts               # US1: useVolume
│   │   ├── PlayerProvider.tsx         # US1: VolumeStore, apply, fade base; US2: close, unload, closed places
│   │   └── Player.tsx                 # US1: the bar and view controls; US2: «Закрити», focus, message
│   └── styles/
│       └── player.css                 # US1: .volume*; US2: dock rows, .player-closed
└── tests/
    ├── unit/
    │   └── volume.test.ts             # US1: new
    └── a11y/
        ├── player-volume.spec.ts      # US1: new
        ├── player-close.spec.ts       # US2: new
        ├── player-sleep-timer.spec.ts # US1: the fade from a chosen volume
        ├── player-controls.spec.ts    # US1, US2: the bar's slider, six dock items
        └── player-layout.spec.ts      # US1, US2: the bar at 60em, the dock's rows
CLAUDE.md                              # gotchas learnt
docs/BACKLOG.md                        # the two items struck out
```

**Structure Decision**: the existing web application layout; frontend only.

## Phases

- **Phase 0** (research.md): R1 to R12. No open questions remain; the five decisions the owner has
  not seen are recorded as clarifications in spec.md.
- **Phase 1** (data-model.md, contracts/ui.md, quickstart.md): done.
- **Phase 2** (tasks.md): setup, US1, US2, polish, each story tests first.

## Risks

- **The design artboards differ from the arithmetic.** If PhoneClose015 draws six items in one row
  at 390, the words cannot fit (research R7's table); two rows of three is what the plan builds, and
  the owner sees it in the screenshots before the feature is called done.
- **Existing specs assume five dock items and no slider in the bar.** At the default desktop
  viewport (1280) the bar now holds a slider; specs that count sliders or dock buttons are updated
  in tasks, and nothing else they assert changes.
- **axe and the bar's bubble.** A short aria-hidden text node over the bar's top edge may come back
  `incomplete` (CLAUDE.md, `shortTextContent`, `bgOverlap`); if it does, it is drawn as generated
  content and its pair measured from computed style, never allowed by a wider exemption.
- **Closing races a save.** Handled by R9; the close spec asserts the book page offers the closed
  place immediately, before the save could have landed, by delaying the save's route.

## Complexity Tracking

Empty: no Constitution Check violation.
