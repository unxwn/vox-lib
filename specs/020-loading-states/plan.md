# Implementation Plan: Loading Without Jumps

**Branch**: `feature/loading-states` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/020-loading-states/spec.md`

## Summary

Frontend only, built on top of 018 (the player redesign) and 019 (motion), which are merged first.
No library: CSS for every shape and motion, a one-shot opacity animation for arrivals, React Router's own
`HydrateFallback` and `useNavigation`, and one small pure module for the timing.

- **Foundation** (R2, R3, R13): tokens for the new durations and the three skeleton colours, added
  to 019's Motion block and its off switch; `frontend/src/loading/waiting.ts` (the 300 ms / 500 ms
  timeline, pure, unit tested), `useWaiting.ts` (drives it), `WaitingProvider.tsx` (one hidden
  status region for every wait, outside anything the player makes inert); `loading.css` (the
  `.arrives` fade, skeleton blocks and shimmer, the bar, the pending face); the test helpers that
  hold the personal reads back and record layout shifts (R12).
- **US1, nothing moves** (R7, R8, R11): a kept «Моя бібліотека» item in the banner; the book hero's
  listening area as a three-row grid (the first button alone, then «Зберегти» and «Слухати з
  початку»), with `ListenControl` rendering «Зберегти» through a new `beside` prop; the chapter
  list's first column for every book that can be heard, holding numbers until play buttons arrive;
  «Ви зупинилися тут» moved into the progress cell; `#main { min-block-size: 100lvh }` so the footer
  starts below the first screen; `.arrives` on every late element; the two typefaces preloaded.
- **US2, skeletons** (R4, R5): `Skeleton.tsx` shapes; the library and the player's two tabs drawn
  from `useWaiting`; a `HydrateFallback` for search, a later catalogue page, a book and an author,
  which also fixes today's empty window on those addresses.
- **US3, covers** (R9): `useReveal` fades a client-mounted cover, the player's three pictures, the
  frame's blurred fill and the hero backdrop; prerendered images are never hidden.
- **US4, the bar** (R6): `NavigationProgress` in `root.tsx`; the catalogue's loading line goes.
- **US5, pending buttons** (R10): `PendingButton` and `usePendingAction` in ten places; the visible
  progress lines under the forms go, their words stay in the same status regions.
- **Measurement** (R12): `layout-stability.spec.ts` (zero layout shift entries) and
  `loading-states.spec.ts` (thresholds, announcements, minimums, pending boxes, motion off).

## Technical Context

**Language/Version**: TypeScript 7 with React 19.3, React Router 8.5, Vite 8 (frontend).

**Primary Dependencies**: none new.

**Storage**: none.

**Testing**: `node --test` for `waiting.ts` (`tests/unit/waiting.test.ts`); Playwright with axe
(`frontend/tests/a11y`) against the real stack, under 019's default `reducedMotion: 'reduce'`, with
one describe opting into motion; `pnpm lint` running the token check (019's check 7 rejects raw
durations and easings; two new design floors).

**Target Platform**: evergreen browsers. CSS animations, `@starting-style` (only for the bar's
first frame: Chromium, Safari, Firefox 129+; where it is missing the bar starts at its middle). `lvh` units everywhere current. Screen
readers VoiceOver and TalkBack.

**Project Type**: web application; this feature is frontend only.

**Performance Goals**: cumulative layout shift 0 on the seven key pages with the personal reads
held back (SC-001, SC-002); a waiting state drawn between 300 and 400 ms (SC-004); every animated
property is `opacity`, `scale` or `translate`, never a layout property.

**Constraints**: Constitution I (decoration's four conditions, R14); every colour, duration and
easing as a token in `tokens.css`; no text over a skeleton or the bar; zero `color-contrast`
incompletes outside the book hero and the player stage; no change to any accessible name, focus
destination or arrival announcement (FR-004), except the hero's tab order, which follows its new
visual order (clarification 7); prerendered documents unchanged (no skeleton, bar or hidden image).

**Scale/Scope**: about 30 frontend files changed, 9 added (`loading/` 7 modules, `loading.css`,
two specs, one test helper, one unit test); 5 existing specs adjusted; one new prose pair set in
003's data model; one backlog row.

## Constitution Check

_Before Phase 0 and again after Phase 1; both pass._

| Question | Answer |
| -------- | ------ |
| 1. Accessibility | Yes. Every new state is operable and heard: a waiting state is announced once, politely, from one region that is never inert (R3); a skeleton is `aria-hidden`, holds no text and takes no focus (FR-019); a pending button keeps its accessible name (`aria-label`), its focus and its place in the tab ring, uses `aria-disabled` rather than `disabled`, and its words are announced by the region that already speaks for its form (R10). The kept «Моя бібліотека» is `visibility: hidden` and `aria-hidden` until it is a link (R7.1). The chapter numbers are `aria-hidden`; the stopped words are read where they were read before (R7.5). The hero's new tab order matches its visual order (R7.3). The shimmer, the bar's growth, the mark's turn and every fade are decoration and meet Principle I's four conditions (R14): none carries information that is not also in words; none lies under text being read; all are hidden from assistive technology; all stop under reduced motion, forced colours and more contrast through 019's switch; none flashes (the fastest is one turn in 0.9 s). Media session untouched. |
| 2. Dependency rule | Not touched: no backend change. |
| 3. Audio and access | No change. |
| 4. HTTP | No new routes. The suite holds existing `/api/...` reads back with `page.route`; nothing calls an absolute address. |
| 5. Tests | No endpoint behaviour changes. Every client behaviour names its test in tasks.md: `waiting.test.ts` (the timeline), `layout-stability.spec.ts` (FR-001, FR-034), `loading-states.spec.ts` (FR-013 to FR-033), the adjusted `library.spec.ts`, `feedback.spec.ts`, `book.spec.ts`, `book-progress.spec.ts` and `listening-position.spec.ts`, and the whole suite twice (SC-007). |
| 6. Abstractions | None of Principle VII's deferred patterns. `useWaiting` serves eighteen places (seven skeletons, the bar, ten buttons through `usePendingAction`), `useReveal` four images, `PendingButton` ten buttons, which earns each. |

## Project Structure

### Documentation (this feature)

```text
specs/020-loading-states/
├── spec.md
├── plan.md              # this file
├── research.md          # R1 (the audit) to R15
├── data-model.md        # tokens, the timeline, the hook, the announcer, pending buttons, kept places
├── quickstart.md
├── contracts/
│   └── loading.md       # every place: what it keeps, what it shows, what it says, its screen
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks
.design/020/             # the design screens (git-excluded; the owner publishes them to the canvas)
```

### Source Code (repository root)

Paths as they are on `feature/motion` (018 and 019 built); starred files were changed by 018 or 019.

```text
frontend/
├── scripts/
│   └── check-design-tokens.mjs          # two design floors for the skeleton colours
├── src/
│   ├── loading/                         # new directory
│   │   ├── waiting.ts                   # new: the pure timeline (R2)
│   │   ├── useWaiting.ts                # new: the hook (R2)
│   │   ├── WaitingProvider.tsx          # new: the announcer (R3)
│   │   ├── Skeleton.tsx                 # new: the shapes (R4)
│   │   ├── NavigationProgress.tsx       # new: the bar (R6)
│   │   ├── PendingButton.tsx            # new: the button and usePendingAction (R10)
│   │   └── useReveal.ts                 # new: covers and pictures (R9)
│   ├── root.tsx                     *   # links() preloads; WaitingProvider; NavigationProgress
│   ├── routes/
│   │   ├── catalogue.tsx                # the loading line removed (R6)
│   │   ├── catalogue-page.tsx           # HydrateFallback (R5)
│   │   ├── search.tsx                   # HydrateFallback (R5)
│   │   ├── book.tsx                     # HydrateFallback; handle.fullWidth (R5)
│   │   ├── author.tsx                   # HydrateFallback (R5)
│   │   ├── library.tsx                  # skeleton sections (R4)
│   │   ├── sign-in.tsx, register.tsx, forgot-password.tsx,
│   │   │   reset-password.tsx, confirm.tsx, feedback.tsx   # PendingButton (R10)
│   ├── components/
│   │   ├── SiteHeader.tsx               # the kept item (R7.1)
│   │   ├── SessionMenu.tsx          *   # .arrives on the slot's contents
│   │   ├── SiteFooter.tsx               # .arrives on the personal links
│   │   ├── BookHero.tsx                 # SaveToggle through beside; backdrop data-fill (R7.3, R9)
│   │   ├── ListenControl.tsx            # beside prop; words in a keyed span (R7.3, R8)
│   │   ├── BookProgress.tsx             # .arrives (R8)
│   │   ├── ChapterList.tsx              # the column for everyone; numbers; the stopped words moved (R7.4, R7.5)
│   │   ├── CoverArt.tsx                 # useReveal (R9)
│   │   ├── CoverFrame.tsx               # data-fill (R9)
│   │   └── SearchSuggestions.tsx        # .arrives
│   ├── library/
│   │   └── HomeContinue.tsx             # .arrives
│   ├── history/
│   │   ├── BookHistory.tsx              # .arrives
│   │   ├── HistoryTab.tsx           *   # ListRowsSkeleton (R4)
│   │   └── ClearHistory.tsx         *   # PendingButton (R10)
│   ├── notes/
│   │   ├── BookNotes.tsx                # .arrives
│   │   ├── NotesTab.tsx             *   # ListRowsSkeleton (R4)
│   │   ├── NoteSheet.tsx            *   # PendingButton; its own status region (R10)
│   │   └── NoteList.tsx             *   # PendingButton twice (R10)
│   ├── player/
│   │   └── Player.tsx               *   # useReveal on the three pictures (R9)
│   └── styles/
│       ├── tokens.css               *   # durations, --ease-linear, skeleton colours, off switch
│       ├── loading.css                  # new: arrivals, skeletons, the bar, pending, covers
│       ├── shell.css                *   # #main min-block-size; the kept item
│       ├── catalogue.css            *   # hero grid; chapter number and progress cell
│       └── account.css                  # the busy line no longer drawn
└── tests/
    ├── unit/
    │   └── waiting.test.ts              # new
    └── a11y/
        ├── layout-shift.ts              # new: recordShifts, shiftsOf, holdPersonalReads, warmFonts
        ├── layout-stability.spec.ts     # new
        ├── loading-states.spec.ts       # new
        ├── library.spec.ts              # the loading filter becomes the skeleton
        ├── feedback.spec.ts             # pending: aria-disabled, words hidden but heard
        ├── book.spec.ts                 # «Зберегти» starts the second line
        ├── book-progress.spec.ts        # aria-hidden moves to the track
        └── listening-position.spec.ts   # tab order: offer, «Зберегти», other choice
specs/003-visual-identity/data-model.md  # the skeleton pairs, in prose
specs/019-motion/spec.md                 # FR-010's three new exceptions, a dated note
CLAUDE.md                                # gotchas learnt
docs/BACKLOG.md                          # R15.1, the fallback document's shell
```

**Structure Decision**: the existing web application layout; frontend only. A new
`frontend/src/loading/` directory holds the modules every waiting place shares, beside 019's
`motion/`.

## Coordination with 018 and 019

Both are implemented and merged before this feature starts. 018 owns the player's layout, its tabs
and its sheets; 019 owns the Motion tokens, the off switch (`MOTION_OFF_QUERY`), presence for sheets
and the controls' transitions in `base.css`; it dropped its page cross-fade (User Story 6,
`docs/BACKLOG.md`), so nothing here builds on one. The first task re-reads the starred files as they are on `main` and maps
every class this plan names to the one that exists; tasks name roles ("the history tab's panel",
"the note sheet's save button") as well as classes.

Points of contact, decided here so the implementer does not have to:

- **018's round 2** (under 019 since `76a3ddd`): the saved-book messages and the closing message
  are Sonner toasts in `<Notifications />`, a sibling after the footer, so the announcer is mounted
  around it too and stays the one region for waits (R3); «Зберегти» lost its status line, so the
  hero's third row holds the explanations only (R7.3); the header's links are pills, whose
  measurements the kept «Моя бібліотека» copies (R7.1); the view is one centred cluster, with the
  tabs and their panel unchanged (R13); the bar meets no toast (R6).
- **Tokens.** 020's durations go inside 019's Motion block and inside the same off-switch rule; no
  second switch.
- **019 FR-010** (one repeating motion) gains three exceptions: the shimmer, the bar, the mark
  (clarification 8). A dated note goes into 019's spec. 019's `motion.spec.ts` asks only whether
  named surfaces animate, never whether anything repeats site-wide, so it needs no change.
- **019 FR-002** (state changes at the press, never at the end of a motion) is untouched: the 500 ms
  minimum is a wait for data, not a motion, and a press is never held back (clarification 6).
- **No page cross-fade.** 019 dropped it; a navigation commits the new page at once, the bar's end
  is its only motion (R6), and covers fade on `load` (R9).
- **The controls' transitions.** 019's `:where(button, a, ...)` rule in `base.css` eases every
  control's colours and press; `.arrives` is therefore an animation, never a `transition`, so it
  does not replace that list (R8). A pending button is `aria-disabled`, which 019's press scale
  already skips.
- **Sheets.** `NoteSheet` is wrapped in 019's `<Leaving>`; its new status region lives inside the
  dialog and leaves with it.

## Phases

- **Phase 0** (research.md): R1 to R15. No open questions remain; the decisions the owner has not
  seen are the spec's clarifications, made on the owner's behalf.
- **Phase 1** (data-model.md, contracts/loading.md, quickstart.md, the design screens): done.
- **Phase 2** (tasks.md): setup, foundational (tokens, the timeline, the hook, the announcer,
  `loading.css`, the test helpers), then US1, US2, US3, US4, US5 in that order, then polish (the
  whole suite twice, the screenshots of every route at 1440, 1024 and 390 against `.design/020/`);
  tests first in each story.

## Risks

- **A layout shift the audit missed.** `layout-stability.spec.ts` measures the browser's own layout
  shift entries, which include every node; a failure names the node that moved. A shift found there
  is fixed by keeping its place, never by raising the tolerance, which is zero.
- **The minimum feels like a delay.** It applies only to a wait that was already longer than 300 ms
  and adds at most 500 ms. If the owner finds it slow, the constant is one line in `waiting.ts`.
- **The hero's order breaks memory.** Listeners used to «Зберегти» beside «Слухати» find it on the
  line below. Recorded as an amendment to 005 FR-025 and 017 (clarification 7); the screens show it.
- **An arrival's animation on first paint.** An `.arrives` element that is in a prerendered document
  would fade on every load; the class is only on elements that never are (R8). A
  fade moves nothing, so the stability spec cannot see a mistake here; `prerender.spec.ts` therefore
  asserts that no prerendered document under `frontend/build/client` contains `arrives`,
  `skeleton`, `nav-progress`, `data-reveal`, `data-fill` or `data-pending`.
- **The router's `HydrateFallback` changes in a minor version.** Its behaviour is read from the
  installed 8.5.3 (R5); `loading-states.spec.ts` opens each of the four addresses directly and
  asserts the banner is drawn before the read answers.
- **The suite's rate limit.** The new specs sign in; they reuse `session-fixture.ts`'s stored states
  and add at most two sign-ins per worker, inside the 100 per 15 minutes the suite already shares.
- **019 lands differently than its design.** The first task re-reads the files; token names come
  from 019's data model and are checked against `tokens.css` before use.

## Complexity Tracking

Empty: no Constitution Check violation.
