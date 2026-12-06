# Implementation Plan: Sleep Timer

**Branch**: `feature/sleep-timer` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/009-sleep-timer/spec.md`

## Summary

A sleep timer in the expanded player: a «Таймер» pill with a moon, opening a six-item menu (off,
15, 30, 45 minutes, an hour, the end of the chapter). A timer of minutes counts only while audio
plays, on a monotonic deadline that is correct whenever it is checked, and at zero pauses through
the player's own pause path, so the position is saved exactly as on any pause. The chapter choice
is decided in the existing `ended` handler: instead of auto-advancing, the next chapter is held at
its beginning, paused and saved. The last 10 seconds before either stop fade the element's volume
on a square curve and restore it afterwards; any action by the person during the fade cancels the
timer. Two polite announcements join the player's list. **Frontend only: no API change, no new
endpoint, nothing stored on the server, the device or the account.** The pure rules live in one
node-testable module; the browser specs move time with Playwright's clock.

## Technical Context

**Language/Version**: TypeScript 7 with React 19.3 (frontend only). No C# change.

**Primary Dependencies**: React Router 8 in framework mode; plain CSS with design tokens. No new
dependency.

**Storage**: none. The timer is state in `PlayerProvider`, per tab, gone on reload (FR-014).

**Testing**: `node --test` for the pure rules (`frontend/tests/unit/sleepTimer.test.ts`);
Playwright with `@axe-core/playwright` (`frontend/tests/a11y/player-sleep-timer.spec.ts` and
updates to existing player specs), using `page.clock` as `listening-position.spec.ts` already
does; manual passes on real phones for the locked screen and screen readers.

**Target Platform**: evergreen browsers on desktop and phones; VoiceOver on iOS and TalkBack on
Android as the primary assistive technologies. iOS Safari does not let a page set media volume,
so there the stop has no fade (FR-023, research R5).

**Project Type**: web application (`backend/` + `frontend/`); only `frontend/` changes.

**Performance Goals**: the countdown re-renders only the pill, at most once a second (research
R10); the timer's interval exists only while a timer of minutes is running; nothing runs while
the timer is off.

**Constraints**: every rule of 005 (one audio element, no `crossorigin`, address lifecycle, saves,
focus never moved by the player, one live region saying only listed texts) and of 006 (icons,
tokens, row of actions, 44 px targets, forced colours) still holds, apart from the two amendments
the spec names (006 FR-032; 005's announcement list). Ukrainian UI copy; no em dash in new copy.

**Scale/Scope**: 1 pure module, 1 component, 2 icons, changes to `PlayerProvider`, `Player.tsx`,
`usePlayer.ts` and `player.css`; 1 new unit test file, 1 new browser spec, 2 existing specs
changed (`player-controls`, `player-layout`); 3 earlier contract documents amended in place.

## Constitution Check

_GATE: passes before Phase 0. Re-checked after Phase 1 below._

1. **Accessibility**: yes. The control is a native button with a name that says the timer's state
   and that it opens a menu; the menu is native buttons with `menuitemradio` and `aria-checked`,
   fully keyboard operable (research R7, contracts/ui.md section 4). The stop and the fade
   cancellation are announced through the existing `aria-live="polite"` region; the countdown is
   never announced and the name changes at most once a minute (R8). Nothing moves focus. Media
   Session: unchanged handlers and metadata; lock-screen and headphone actions behave as on the
   page, and during the fade they cancel the timer exactly as page actions do (R6).
2. **Dependency rule**: yes, trivially. No backend change; no rule moves into an endpoint.
3. **Audio and access**: no path moves audio bytes, issues an address or caches audio. The fade
   uses the element's own `volume`; Web Audio, which would need `crossorigin` and CORS on storage,
   is rejected (R5). Cueing the next chapter uses 005's address lifecycle unchanged.
4. **HTTP**: no new routes. The only requests are 005's existing position saves.
5. **Tests**: no endpoint behaviour changes, so no endpoint test is owed. Every frontend behaviour
   names its proof in research R11 and [quickstart.md](quickstart.md): unit tests for the pure
   rules, `player-sleep-timer.spec.ts` for the behaviour, existing specs for layout and
   accessibility, and manual passes for what no suite decides (the locked screen, real screen
   readers).
6. **Abstractions**: none of the deferred items is adopted.

### Post-design re-check

Unchanged after Phase 1. Three points examined:

- The menu is a hand-written ARIA pattern rather than a native control. The native options were
  each disqualified by a requirement (a `<select>` cannot restart the chosen time; a radio group
  arms every value it passes), and the pattern is built from native buttons, so Principle I's
  "semantic HTML, no interactive `div`" holds. Recorded in Complexity Tracking for visibility.
- The fade cannot work on iOS, the platform much of the audience uses. This is a platform limit,
  not a design choice, and the spec states the fallback (FR-023); the alternative that would fade
  on iOS breaks Principle III's storage arrangement (R5).
- Background timing on a locked phone is not fully under the page's control. The design is
  correct whenever the page runs (a deadline, not a tick count), and SC-003 is a manual pass with a
  stated bound rather than an automated claim.

## Project Structure

### Documentation (this feature)

```text
specs/009-sleep-timer/
├── spec.md
├── plan.md                    # this file
├── research.md                # R1 to R12
├── data-model.md              # timer state, transitions, names, fade curve
├── quickstart.md              # how each story and SC is verified
├── contracts/
│   └── ui.md                  # pill, menu, keyboard, icons, announcements, amendments
├── checklists/requirements.md
├── manual-verification.md     # written in Polish (T026), filled in at the end-of-roadmap passes
└── tasks.md                   # /speckit-tasks
```

### Source Code (repository root)

```text
frontend/
├── src/
│   ├── components/
│   │   └── icons.tsx                    # + MoonIcon, CheckIcon (contracts/ui.md §5)
│   ├── player/
│   │   ├── sleepTimer.ts                # NEW: pure rules (data-model §1 to §4), no React
│   │   ├── SleepTimerControl.tsx        # NEW: pill + menu (contracts/ui.md §2 to §4)
│   │   ├── PlayerProvider.tsx           # timer instance and store, element events, tick,
│   │   │                                #   stop via pause(), chapter cue in onEnded,
│   │   │                                #   switchTo options, wrapped actions, clear(),
│   │   │                                #   ANNOUNCEMENTS + 2
│   │   ├── usePlayer.ts                 # + useSleepTimer()
│   │   └── Player.tsx                   # SleepTimerControl after PlayerSettings in the row;
│   │                                    #   FR-032 comment updated; speed select gets .player__pill
│   └── styles/
│       └── player.css                   # .player__pill shared with speed; .sleep-timer*
└── tests/
    ├── unit/sleepTimer.test.ts          # NEW
    └── a11y/
        ├── player-sleep-timer.spec.ts   # NEW: US1 to US3
        ├── player-controls.spec.ts      # FR-032 loop: drop /таймер/ and /сну/
        ├── player-layout.spec.ts        # pill and open menu: 44 px, axe contrast, forced
        │                                #   colours and more contrast, 320 px
        └── player-media-session.spec.ts # unchanged; must still pass

specs/005-audio-playback/contracts/player.md   # amended: §2 item 12, §3 announcements
specs/006-site-redesign/contracts/ui.md        # amended: §8
specs/006-site-redesign/contracts/icons.md     # amended: "Not drawn in this feature"
docs/BACKLOG.md                                # sleep timer struck; 009 joins the manual passes
```

**Structure Decision**: the existing web application layout, frontend only. The pure rules sit in
`player/` beside `skipIntervals.ts` and `timeInWords.ts`, which they follow in style (no React,
node-testable). The control sits in `player/` beside `PlayerSettings.tsx`. No change to `backend/`.

## Sequencing notes for tasks

- **Foundation first**: the pure module with its unit tests, the two icons, and the provider
  plumbing (store, element events, tick, `switchTo` options) that every story needs. The control
  itself belongs to US1, the chapter cue to US2, the fade and the wrapped actions to US3.
- **Story order is real**: US2 and US3 reuse the control and the stop announcement from US1. US2 and
  US3 are independent of each other.
- **One existing spec breaks on purpose**: `player-controls.spec.ts` forbids any control named
  for a timer (006 FR-032). US1 changes that loop in the same story that adds the control.
- **Earlier contracts are amended in the story that makes them untrue**: 005 §2 item 12, 006 ui §8
  and icons.md in US1; 005 §3 in US1 for the stop announcement and in US3 for «Таймер сну
  вимкнено.»

## Merging beside feature 008

Feature 008 (personal library) adds «Зберегти» to the same row of actions on
`feature/personal-library`, cut from the same `feature/site-redesign` commit as this branch. Both
will merge into `main` through their own pull requests; `main`'s ruleset requires a branch to be
up to date before merging, so the second one rebases onto `main` after the first lands. Expected
conflicts and their resolution:

| File                                                                                                                          | Both branches                                                                       | Resolution                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `frontend/src/player/Player.tsx`                                                                                              | add a child to `.player__actions` and rewrite the FR-032 comment above it           | keep both children: speed, settings, timer, then «Зберегти»; the comment names only «Ще дії» as still excluded                  |
| `frontend/tests/a11y/player-controls.spec.ts`                                                                                 | each removes its own words from the "later features" loop                           | the loop keeps only `/ще дії/` and `/меню/`, and checks that `/меню/` matches neither new control's name                        |
| `frontend/src/components/icons.tsx`                                                                                           | each adds an icon export (moon and check here, bookmark there)                      | keep all; order as in contracts/icons.md                                                                                        |
| `frontend/src/styles/player.css`                                                                                              | each may style a pill in the row                                                    | one `.player__pill` (this feature introduces it, contracts/ui.md §2); «Зберегти» uses it rather than a second copy of the rules |
| `frontend/src/player/PlayerProvider.tsx`                                                                                      | `ANNOUNCEMENTS` and `PlayerContextValue` may both grow                              | keep both sets of additions                                                                                                     |
| `specs/005-audio-playback/contracts/player.md` §2 item 12, `specs/006-site-redesign/contracts/ui.md` §8, `contracts/icons.md` | both amend the same sentence about later features                                   | one sentence naming both features as amending it                                                                                |
| `docs/BACKLOG.md`                                                                                                             | each strikes its own line under "Product: next features" and adds a manual-pass row | keep both edits                                                                                                                 |

After the second rebase, run `player-controls.spec.ts` and `player-layout.spec.ts` (320 px: the row
now holds four controls, and the timer's longest face is «Таймер: до кінця розділу») before
pushing, and take a 390 px screenshot of the expanded player for the
pull request.

## Complexity Tracking

| Item                                                                                    | Why needed                                                                                           | Simpler alternative rejected because                                                                                                                  |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hand-written menu keyboard handling (roving focus over six native buttons), research R7 | The canvas marks the control as a menu, and one gesture to choose must apply, close and return focus | A native `<select>` cannot restart the chosen time (no `change` on the same value); a radio group in a sheet arms every value the arrows pass through |
