# Implementation Plan: The Expanded Player on One Screen

**Branch**: `feature/player-redesign` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/018-player-redesign/spec.md`

## Summary

Frontend only; the API and every stored value are untouched. Five slices on the existing player:

- **US1, one screen** (R1 to R6, R8, R10, R12): the region's `data-expanded` hides the bar in CSS;
  the view becomes a fixed full-viewport layer from 30em tall, laid out in one, two or three
  columns by width (60em and 80em), with the cover sized from what is left, the panel at full height
  with its own scrolling tab panel, and the dock's rows decided by a container query. Every opening
  focuses the view's heading; «Згорнути» and Escape collapse to the opener or the bar's toggle. The
  page behind is inert (as today) and now locked (`<html data-player-open>`), and the body's padding
  is frozen at the bar's height while the view is open.
- **US2, the backdrop** (R7): brighter backdrop tokens, a scrim behind a new `.player__stage` block
  that holds every text on the backdrop, no backdrop under more contrast or forced colours, a
  pixel-sampled contrast spec over white, yellow and magenta covers, and the axe allowance widened
  from `.book-hero` to `.player__stage` and nothing else.
- **US3, reset badges** (R9): a `DockSlot` wrapper and a 26 px `.dock-reset` button for speed and
  timer in the dock only, with announcements and focus back to the item.
- **US4, the closing message** (R14): `close()` returns the book and the place; the message gains
  «Продовжити слухати» (the card's `listen`) and ×, and loses its timer.
- **US5, sheets** (R11, R13): `PlayerSheet` takes `openedBy`, from the opener's `click.detail`, and
  focuses its title after a pointer press; «Свій час» becomes a centred label box with no echo.

## Technical Context

**Language/Version**: TypeScript 7 with React 19, React Router 8, Vite 8 (frontend).

**Primary Dependencies**: none new.

**Storage**: none. No database change, no `localStorage` key.

**Testing**: Playwright with axe (`frontend/tests/a11y`) against the real stack, Chromium only; a
pixel-sampling spec in the manner of `hero-contrast.spec.ts`. No new unit tests: the one small
helper (`openedByOf`) lives beside React in `PlayerSheet.tsx` and is proved by the browser specs.

**Target Platform**: evergreen browsers, phones from 320 px; screen readers VoiceOver and TalkBack.

**Project Type**: web application; this feature is frontend only.

**Performance Goals**: none beyond today's. The backdrop is one blurred image, as today.

**Constraints**: Constitution I (decoration's four conditions for the backdrop); every colour
literal in `tokens.css` only and every `var()` a token (`check-design-tokens.mjs`); no `outline:
none`; every region with text opaque except `.player__stage`, which the pixel spec measures; zero
`color-contrast` incompletes outside `.book-hero` and `.player__stage`; 44 px targets except the
reset badges (24 minimum); no `aria-label` that does not contain the drawn text; no animation (019).

**Scale/Scope**: about 14 frontend files changed (`Player.tsx`, `PlayerProvider.tsx`,
`PlayerSheet.tsx`, `DockItem.tsx`, `SpeedSheet.tsx`, `SleepTimerControl.tsx`,
`PlayerSettings.tsx`, `NoteSheet.tsx`, `MomentEditor.tsx` and its opener, `NotesTab.tsx`,
`PlayerChapterList.tsx`, `player.css`, `tokens.css`, `check-design-tokens.mjs`); 3 new Playwright
spec files and about 17 updated; `support.ts` and `pages.ts` helpers.

## Constitution Check

_Before Phase 0 and again after Phase 1; both pass._

| Question             | Answer |
| -------------------- | ------ |
| 1. Accessibility     | Yes. The bar is `display: none` while the view is open, so nothing invisible is reachable; every opening puts focus on the heading and every collapse returns it; the view keeps the page inert; «Згорнути» is a named button containing its word; the badges are separate named buttons in focus order, announced politely, focus returned to their item, 24 px minimum (WCAG 2.5.8) with the item keeping 44; the message's controls are reachable for as long as needed (no timer, WCAG 2.2.1) and keep clear of focus; sheets after a touch land on their title for VoiceOver and TalkBack and keep today's keyboard behaviour with the ring. The backdrop is decoration and meets all four conditions: what is read sits either on an opaque surface («Згорнути», the dock, the panel, the sheets) or on the scrim, a surface whose contrast over the worst covers the pixel spec proves, as the book hero's has since 006; focus rings carry a dark halo so they keep 3:1 over a yellow cover; it is `alt=""`, `aria-hidden` and not selectable; it is gone under more contrast and forced colours and has no motion; it never flashes. Media session unchanged. |
| 2. Dependency rule   | Not touched: no backend change. |
| 3. Audio and access  | No change: «Продовжити слухати» uses the existing resume path and its signed address. |
| 4. HTTP              | No new routes. |
| 5. Tests             | No endpoint behaviour changes. Every client behaviour names its spec in tasks.md: `player-one-screen.spec.ts`, `player-contrast.spec.ts`, `player-reset.spec.ts`, and additions to `player-close`, `player-sheets`, `player-layout`, `high-contrast` and `target-size`. |
| 6. Abstractions      | None of Principle VII's deferred patterns. `DockSlot` is one small wrapper used twice. |

Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/018-player-redesign/
├── spec.md
├── plan.md              # this file
├── research.md          # R1 to R15
├── data-model.md        # view state, sheet opening, badges, the message, tokens
├── quickstart.md
├── contracts/
│   └── ui.md            # order, layout table, backdrop, badges, sheets, the message
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
frontend/
├── src/
│   ├── player/
│   │   ├── Player.tsx               # US1: bar hidden by state, «Згорнути», focus, lock, padding,
│   │   │                            #      .player__stage, «Увійти» in the view; US4: the message
│   │   ├── PlayerProvider.tsx       # US4: close() returns book and place
│   │   ├── PlayerSheet.tsx          # US5: openedBy, openedByOf, focusable title
│   │   ├── DockItem.tsx             # US3: DockSlot and the badge
│   │   ├── SpeedSheet.tsx           # US3: speed badge; US5: openedBy
│   │   ├── SleepTimerControl.tsx    # US3: timer badge; US5: openedBy, «Свій час»
│   │   ├── PlayerSettings.tsx       # US5: openedBy
│   │   └── PlayerChapterList.tsx    # US1: playing row scrolled into the panel
│   ├── notes/
│   │   ├── NotesTab.tsx             # US1: the panel's flex column and scrolling tab panel
│   │   ├── NoteSheet.tsx            # US5: openedBy
│   │   └── MomentEditor.tsx         # US5: openedBy (and its opener)
│   └── styles/
│       ├── player.css               # US1 to US5
│       └── tokens.css               # data-model.md section 5
├── scripts/
│   └── check-design-tokens.mjs      # US3: the badge's pair
└── tests/a11y/
    ├── player-one-screen.spec.ts    # US1: new
    ├── player-contrast.spec.ts      # US2: new
    ├── player-reset.spec.ts         # US3: new
    ├── support.ts, pages.ts         # helpers and the allowance
    └── (about 17 specs updated)     # research R15
specs/003-visual-identity/data-model.md  # the badge's pair, in prose
CLAUDE.md                                # gotchas changed and added
docs/BACKLOG.md                          # the manual pass row
```

**Structure Decision**: the existing web application layout; frontend only.

## Coordination with 019 (motion)

019 is being specified in parallel and will animate the view's entrance and exit, the sheets and
page transitions. 018 adds no animation and leaves the closing message's existing entrance as it is.
What 018 guarantees, and 019 must keep:

- The bar and the view are separate, always-mounted elements while a book is loaded, shown and
  hidden by the region's `data-expanded` through CSS (R1). An exit animation adds a second state
  (for example `data-closing`) that keeps the view drawn and the bar hidden until it ends, then
  clears `expanded`; nothing in 018's markup has to move for it.
- The view is `position: fixed` inside the fixed region. Animate the view (and the bar), never
  `.player` itself: a `transform`, `filter` or `will-change: transform` on the region makes it the
  containing block of the view, which would then collapse to the region's box.
- Focus moves (heading on open, opener or toggle on close) happen in effects after the state
  changes; an animated exit must not move focus before the bar is displayed again.
- The page lock and `inert` follow `expanded`; during an exit animation they should stay on until
  the view is gone, so nothing behind it is reachable while it still covers the page.

## Phases

- **Phase 0** (research.md): R1 to R15. No open questions remain; the decisions the owner has not
  seen are the spec's twelve clarifications.
- **Phase 1** (data-model.md, contracts/ui.md, quickstart.md): done.
- **Phase 2** (tasks.md): setup, foundational (the test helpers and tokens), US1, US2, US3, US4,
  US5, polish, tests first.

## Risks

- **Seventeen specs read the bar's toggle.** A toggle that is `display: none` does not resolve with
  `getByRole`, so every spec that asserts `aria-expanded="true"` on it fails loudly; tasks.md lists
  each file, and `expandPlayer`/`collapsePlayer` absorb most uses. Specs that clicked the toggle to
  collapse must use «Згорнути» or Escape.
- **Sheets opened by `click()` now focus the title.** Specs that click a dock item and expect focus
  on a chip, the note field or the editor's slider must press Enter instead, or expect the title.
  Searched by `toBeFocused` near a dock click; any missed one fails loudly.
- **Fitting 375 × 667.** The arithmetic leaves the cover about 13 px above its floor, and only with the tighter spacing below 45em tall (R6). If the
  measurement disagrees, tune the floor and the gaps; never hide a control or let the page scroll.
- **The scrim and the pixel test.** The backdrop's brightness and the scrim's opacity pull against
  each other; the hero needed the same tuning (017). Tune tokens until both the contrast floors and
  the brightness and hue checks pass with margin over all three fixtures.
- **The page lock.** `overflow: hidden` on the root is undone by any `scrollIntoView` from inside
  the view (R3); the spec's wheel and scroll position checks catch a regression.
- **A focus ring on the heading.** Chromium and WebKit do not match `:focus-visible` on a heading
  focused by script after a pointer press; if a browser does, the ring shows on the heading, which is
  visible and harmless, and the manual pass records it. Never suppress it with CSS.
- **The dock's container query** replaces two media bands; the rows-of-three test in
  `player-layout.spec.ts` asserts by width and must be rewritten for the new column widths
  (1280: rows of three; 1440 and 1024: one row).

## Complexity Tracking

Empty: no Constitution Check violation.
