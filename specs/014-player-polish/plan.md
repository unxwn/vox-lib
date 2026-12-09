# Implementation Plan: A Quicker Sleep Timer, the Full Player on «Слухати», and a Worn Ground

**Branch**: `feature/player-polish` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/014-player-polish/spec.md`

## Summary

Four frontend slices on the existing stack; the API is untouched.

- **US1, the timer** (R1 to R5): `sleepTimer.ts` stops being a fixed list of four lengths and holds
  any length from 1 minute to 8 hours. The sheet built in 011 gains seven presets (with the last
  custom time among them), a «Свій час» row (an APG spinbutton between «−» and «+», and
  «Запустити»), and extensions on a running timer («+5 хв», «+15 хв», «До кінця наступного
  розділу»). The last custom time lives in `localStorage` like the speed.
- **US2, the full player** (R6): the provider gains a one-way request, `openFullPlayer(opener)`,
  that only the book page's start controls call. `Player` keeps its expanded state and its 005
  rules; it opens on a request, focuses the view's heading, and gives focus back to the requester
  on close, after the page's `inert` is lifted.
- **US3, the worn ground** (R7 to R9): the generator adds a low-frequency wear bitmap (grime in the
  cut colour, rubbed patches in the lip colour, from tileable fBm value noise) under a thinned,
  broken version of the scratches. Everything stays within the band by construction. Blocked on the
  owner's approval of the texture on the design canvas (SC-004), which is the story's first task.
- **US4, the light** (R10): a 480 px window onto a fixed lit layer, moved with `transform` and faded
  with `opacity`, lit only over the gutters, only for a hovering fine pointer without reduced
  motion, more contrast or forced colours, dropped for the visit on a slow device. Depends on US3's
  light map.

US1 and US2 are independent of each other and of US3 and US4.

## Technical Context

**Language/Version**: TypeScript 7 with React 19, React Router 8, Vite 8 (frontend); Node 24 for the
generator script.

**Primary Dependencies**: none new. `node:zlib` (`deflateSync`, `crc32`) for the PNGs.

**Storage**: browser `localStorage` (`voxlib.sleepTimerCustomMinutes`) and `sessionStorage`
(`voxlib.groundLight`). No database change.

**Testing**: `node --test` unit tests (`frontend/tests/unit`), Playwright with axe
(`frontend/tests/a11y`) against the real stack.

**Target Platform**: evergreen browsers, phones from 320 px; the light only on devices with a
hovering fine pointer.

**Project Type**: web application; this feature is frontend only.

**Performance Goals**: the light follows within one frame and costs no frame at rest (SC-005); the
decoration's first-load bytes stay at or under 120 KB (011 FR-029).

**Constraints**: Constitution I; every colour literal in `tokens.css` only
(`check-design-tokens.mjs`); every region that holds text opaque; the ground's band, its desktop
floor of 1.09 and the zero-incomplete contrast checks unchanged (CLAUDE.md gotchas); the texture is
built only to parameters the owner approved (SC-004).

**Scale/Scope**: about 14 frontend files changed or added, 2 new Playwright spec files, 4 extended;
3 generated assets.

## Constitution Check

_Before Phase 0 and again after Phase 1; both pass._

| Question                    | Answer                                                                                                                                                                                                                                                           |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Accessibility            | Yes. Native radios, buttons and an APG spinbutton with value text in words; the extension announced through the one polite region; focus moved to a heading and returned to the control pressed; the decoration and the light `aria-hidden`, gone under more contrast, forced colours and reduced motion; axe on every new state. Media session unchanged. |
| 2. Dependency rule          | Not touched: no backend change. Client rules stay in pure modules (`sleepTimer.ts`, `customSleepMinutes.ts`), not in components.                                                                                                                                  |
| 3. Audio and access         | No change: no new audio path, no caching, no new URL.                                                                                                                                                                                                             |
| 4. HTTP                     | No new routes.                                                                                                                                                                                                                                                   |
| 5. Tests                    | No endpoint behaviour changes. Every client behaviour names its test: unit tests for the timer rules and storage, Playwright specs for the sheet, the opening rule, the ground and the light (tasks.md).                                                           |
| 6. Abstractions             | None of Principle VII's deferred patterns. `FullPlayerRequests` is a subscribe and emit pair, the same shape as the progress and timer stores already in the provider.                                                                                             |

Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/014-player-polish/
├── spec.md
├── plan.md              # this file
├── research.md          # R1 to R11
├── data-model.md        # client state, storage keys, generated assets
├── quickstart.md
├── contracts/
│   └── ui.md            # the timer sheet, the opening rule, the ground, the light
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
frontend/
├── scripts/
│   ├── generate-ground-texture.mjs     # US3: wear fields, PNG encoder, thinned scratches, --preview
│   └── out/                            # US3: preview candidates, gitignored
├── src/
│   ├── assets/
│   │   ├── ground-plate.svg            # US3: regenerated
│   │   ├── ground-wear.png             # US3: new
│   │   └── ground-light.png            # US3: new, used by US4
│   ├── components/
│   │   ├── Ground.tsx                  # US4: renders GroundLight
│   │   ├── GroundLight.tsx             # US4: new
│   │   ├── ListenControl.tsx           # US2: requests the full player
│   │   ├── ChapterList.tsx             # US2: requests the full player
│   │   └── icons.tsx                   # US1: MinusIcon, PlusIcon
│   ├── player/
│   │   ├── sleepTimer.ts               # US1: any length, presets, extend, steps
│   │   ├── customSleepMinutes.ts       # US1: new
│   │   ├── SleepTimerControl.tsx       # US1: presets, custom row, extensions
│   │   ├── PlayerSheet.tsx             # US1: placement measured from the sheet's height
│   │   ├── PlayerProvider.tsx          # US1: extendSleepTimer, chapter ends; US2: openFullPlayer
│   │   └── Player.tsx                  # US2: request, heading focus, focus return, problem in view
│   └── styles/
│       ├── player.css                  # US1: timer grid, custom row, chip--own
│       └── ground.css                  # US3: wear layer; US4: lamp
└── tests/
    ├── unit/
    │   ├── sleepTimer.test.ts          # US1: extended
    │   └── customSleepMinutes.test.ts  # US1: new
    └── a11y/
        ├── player-sleep-timer.spec.ts  # US1: extended
        ├── player-sheets.spec.ts       # US1: timer layout and keys
        ├── player-full-open.spec.ts    # US2: new
        ├── contrast.spec.ts            # US3: no bright strokes, band with the light lit (US4)
        ├── high-contrast.spec.ts       # US3: unchanged, must pass
        └── ground-light.spec.ts        # US4: new
.gitignore                              # US3: frontend/scripts/out/
```

**Structure Decision**: the existing web application layout; frontend only.

## Phases

- **Phase 0** (research.md): R1 to R11. No open questions remain; the five decisions the owner has
  not seen are recorded as clarifications in spec.md, marked to confirm.
- **Phase 1** (data-model.md, contracts/ui.md, quickstart.md): done.
- **Phase 2** (tasks.md): one story per phase, US1 and US2 first and independent; US3 opens with the
  canvas approval task that blocks the rest of US3 and all of US4.

## Risks

- **The owner rejects every candidate on the canvas.** US3 and US4 wait; US1 and US2 ship alone.
  The PR can go out without US3 and US4 if the owner prefers.
- **The wear raises the gutter's lightest pixels above the band.** Impossible by construction (R7),
  and the band test catches a rendering surprise.
- **Chromium raster cost of the 100vw by 100vh glow layer** on a large screen. It is rasterised once
  and only while the light is enabled; the slow-device drop covers the rest.
- **The timer sheet grows past the room above the dock at 1440 by 900.** R5 replaces the fixed
  `SHEET_ROOM` with the measured height, so it is centred rather than scrolled.

## Complexity Tracking

Empty: no Constitution Check violation.
