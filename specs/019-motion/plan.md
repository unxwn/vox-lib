# Implementation Plan: Motion

**Branch**: `feature/motion` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/019-motion/spec.md`

## Summary

Frontend only, built on top of 018 (the player redesign), which is merged first. No library: CSS
transitions and keyframes, `@starting-style` and `transition-behavior: allow-discrete` for
entrances and exits, the View Transitions API through React's `<ViewTransition>` for the page fade.

- **Foundation** (R1 to R4, R13): a Motion block of tokens in `tokens.css` with one switch that sets
  every duration to `0s` under reduced motion, forced colours or more contrast; a seventh check in
  `check-design-tokens.mjs` that rejects a raw duration or easing outside `tokens.css`;
  `frontend/src/motion/motion.ts` (is motion allowed) and `frontend/src/motion/presence.tsx`
  (`usePresence`, `<Leaving>`, `useLeaving`: keep a closed element mounted, `inert`, until its own
  animations finish); the Playwright suite runs with `reducedMotion: 'reduce'`, and a new
  `motion.spec.ts` runs with motion on.
- **US1, full player** (R6): the view's rendering follows `usePresence(expanded)`; every focus and
  `inert` effect keeps following `expanded`, so they happen at the press. The view slides on
  `translate`; the bar returns above it.
- **US2, sheets and menus** (R5, R7): `PlayerSheet` and `NavDrawer` close their dialog, go `inert`
  and give focus back the moment `leaving` turns true; CSS keeps the picture in the top layer for
  the exit. Callers wrap their sheet in `<Leaving open>` instead of `{open && ...}`. The avatar
  panel adds `inert` beside `hidden` and exits by a discrete `display` transition.
- **US3, the history and the arrival** (R11): a selected-row hover; the entry's press makes the
  router's own hash scroll glide; the hook centres the row smoothly and, once the scroll ends,
  plays the row's `chapter-arrival` light. 016's still bar moves inside the motion-off query.
- **US4, skip** (R9): one second, held then faded, rising 1.5em; repeated presses show the sum.
- **US5, controls and the closing message** (R8, R10): one zero-specificity transition rule in
  `base.css`, a press scale on compact buttons, tokens for every existing transition; the message
  leaves through `usePresence`.
- **US6, pages** (R12): `<ViewTransition name="page">` round the page column, no fade when only the
  hash or search changes, and a measured gate: if the fade holds the page back by more than 50 ms
  it is removed.

## Technical Context

**Language/Version**: TypeScript 7 with React 19.3, React Router 8.5, Vite 8 (frontend).

**Primary Dependencies**: none new. React's `ViewTransition` export (19.3) is already installed.

**Storage**: none.

**Testing**: Playwright with axe (`frontend/tests/a11y`) against the real stack, now with
`reducedMotion: 'reduce'` by default; a new `motion.spec.ts` with motion on; `pnpm lint` running the
token check.

**Target Platform**: evergreen browsers. Full exits need `overlay` transitions (Chromium today);
elsewhere sheet exits are instant and entrances still run. Screen readers VoiceOver and TalkBack.

**Project Type**: web application; this feature is frontend only.

**Performance Goals**: every animated property is `opacity`, `translate`, `scale`, a colour or a
shadow; no layout property animates. The page fade adds no more than 50 ms before the new page's
focus (FR-028, SC-009).

**Constraints**: Constitution I (decoration's four conditions); every colour literal and now every
duration and easing in `tokens.css` only; every region with text opaque at rest (a fade passes
through translucency only while motion is on, which the suite never measures); zero
`color-contrast` incompletes outside the book hero; 44 px targets (the press scale of 0.97 applies only
while a button is held, and `target-size.spec.ts` measures at rest); no change to any
accessible name, announcement or focus destination.

**Scale/Scope**: about 20 frontend files changed after 018, 3 added (`motion/motion.ts`,
`motion/presence.tsx`, `tests/a11y/motion.spec.ts`); 3 specs adjusted for the default; the token
check gains one check and five pairs.

## Constitution Check

_Before Phase 0 and again after Phase 1; both pass._

| Question | Answer |
| -------- | ------ |
| 1. Accessibility | Yes. Every motion is decoration (spec FR-001) and meets Principle I's four conditions: it never lies under text being read (a sheet fades only while it is arriving or already closed and inert; the arrival's light keeps every pair in the matrix, R11); it is CSS, invisible to assistive technology; one switch turns all of it off under reduced motion, forced colours and more contrast (R2); nothing flashes, and the only repetition is the existing playing indicator. Focus, `inert`, `aria-expanded`, announcements and modality change at the press, never at the end of a motion (R4 to R6); a leaving element is `inert`, so it is out of the accessibility tree and hit testing. Media session untouched. Text in an entering or leaving surface passes through partial opacity for at most 200 ms (260 to 320 ms for the full player, which holds no text being read during its slide); WCAG's contrast applies to content at rest, every resting state keeps its pairs, and the suite measures only resting states (R13). |
| 2. Dependency rule | Not touched: no backend change. |
| 3. Audio and access | No change. |
| 4. HTTP | No new routes. |
| 5. Tests | No endpoint behaviour changes. Every client behaviour names its test in tasks.md: `motion.spec.ts` (each surface, with motion on and off), the adjusted `history-link.spec.ts`, `player-close.spec.ts` and `player-settings.spec.ts`, and the whole suite with motion off. |
| 6. Abstractions | None of Principle VII's deferred patterns. `usePresence` is used by five surfaces (the view, the message, five sheets through `PlayerSheet`, the drawer), which earns it. |

Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/019-motion/
├── spec.md
├── plan.md              # this file
├── research.md          # R1 to R15
├── data-model.md        # tokens, the switch, presence, the skip sum, the arrival, the boundary
├── quickstart.md
├── manual-verification.md
├── contracts/
│   └── motion.md        # every surface's entrance, exit and state at the press
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

Paths as they are today; 018 will have changed the starred files first.

```text
frontend/
├── playwright.config.ts                 # reducedMotion: 'reduce' by default
├── scripts/
│   └── check-design-tokens.mjs          # check 7; five --arrival-light pairs
├── src/
│   ├── motion/
│   │   ├── motion.ts                    # new
│   │   └── presence.tsx                 # new
│   ├── root.tsx                         # US6: the page boundary
│   ├── player/
│   │   ├── Player.tsx               *   # US1: the view's presence; US5: the message's presence
│   │   ├── PlayerSheet.tsx          *   # US2: leaving, close at once, focus back at once
│   │   ├── SpeedSheet.tsx           *   # US2: <Leaving>
│   │   ├── SleepTimerControl.tsx    *   # US2: <Leaving>
│   │   ├── PlayerSettings.tsx       *   # US2: <Leaving>
│   │   └── SkipButton.tsx               # US4: the sum, useMotionAllowed
│   ├── notes/
│   │   ├── NoteSheet.tsx                # US2: <Leaving> (the note and its moment editor)
│   │   └── NoteList.tsx                 # US2: <Leaving> (the moment editor)
│   ├── components/
│   │   ├── NavDrawer.tsx                # US2: leaving
│   │   ├── MenuButton.tsx               # US2: <Leaving>
│   │   └── SessionMenu.tsx              # US2: inert beside hidden
│   ├── history/
│   │   └── HistoryList.tsx              # US3: the glide flag on press
│   ├── catalogue/
│   │   └── useChapterArrival.ts         # US3: smooth centring, the light after the scroll
│   └── styles/
│       ├── tokens.css                   # the Motion block, the switch, --arrival-light
│       ├── base.css                     # US5: the controls' rule; US6: ::view-transition rules
│       ├── player.css               *   # US1 view and bar; US2 sheets; US3 entry hover; US4 confirm; US5 message, tabs, dock, chips
│       ├── shell.css                    # US2: drawer, avatar panel
│       └── catalogue.css                # US3: light and still mark; US5: tokens for existing transitions
└── tests/a11y/
    ├── motion.spec.ts                   # new
    ├── history-link.spec.ts             # the "calm" test rewritten
    ├── player-close.spec.ts             # opts in to motion where it proves the entrance
    └── player-settings.spec.ts          # opts in to motion for the confirmations; the sum
specs/003-visual-identity/data-model.md  # the --arrival-light pairs, in prose
CLAUDE.md                                # gotchas learnt
docs/BACKLOG.md                          # the manual pass row
```

**Structure Decision**: the existing web application layout; frontend only. A new
`frontend/src/motion/` directory holds the two modules every surface shares, beside `player/`,
`history/` and `catalogue/`.

## Coordination with 018

018 is implemented and merged before this feature starts (research R14). The tasks therefore begin
by re-reading the starred files as 018 left them: the bar and the view as separate elements, the bar
hidden while expanded, «Згорнути», the dock's reset badges, a pointer-opened sheet focusing its
heading, and the closing message that waits while held and offers «Продовжити слухати». Every task
names the role of the element ("the full player's view", "the bar") as well as today's class; where
018 renamed a class, the task applies to the renamed one. Nothing in 019 changes a decision 018 made
about layout, content or focus.

## Phases

- **Phase 0** (research.md): R1 to R15. No open questions remain; the five decisions the owner has
  not seen are the spec's clarifications.
- **Phase 1** (data-model.md, contracts/motion.md, quickstart.md, manual-verification.md): done.
- **Phase 2** (tasks.md): setup, foundational (tokens, check, modules, the suite's default), then
  US1, US2, US3, US4, US5, US6 in that order, then polish; tests first in each story.

## Risks

- **A leaving element stuck in the page.** If a `finished` promise never settles, the 600 ms
  fallback unmounts it; if motion is off, nothing waits at all. `motion.spec.ts` asserts that each
  surface is gone after its exit, and the whole suite runs with motion off.
- **Focus returned to something still covered.** Only a leaving surface may cover a focused element,
  and only for its exit (FR-005); the bar is stacked above the leaving view so the commonest case is
  never covered. The motion spec checks the bar's control is visible (`elementFromPoint` at its
  centre is the control or inside it) straight after collapse.
- **The suite's default hides motion bugs.** It is meant to; `motion.spec.ts` exists for them. A new
  spec that needs motion opts in explicitly.
- **React's view transition waits for images.** Up to 500 ms for covers in view (R12). Measured in
  T039 of tasks.md; over 50 ms, US6 is removed.
- **Router and arrival scrolling.** The router scrolls to the hash in its own layout effect; the
  inline `scroll-behavior` makes that glide, and the hook's later call takes over. If a future
  router version stops scrolling to the hash, the hook's call alone still glides to the centre.
- **Safari and Firefox.** No `overlay` transition: sheet and drawer exits are instant there by
  design (R5). Entrances, the view's slide, the panel, the message, the confirmation, the light and
  the controls work in all three.
- **018 lands differently than its design.** Tasks name roles; the first task re-reads the files.

## Complexity Tracking

Empty: no Constitution Check violation.
