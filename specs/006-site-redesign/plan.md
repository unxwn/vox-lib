# Implementation Plan: Site Redesign

**Branch**: `feature/site-redesign` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/006-site-redesign/spec.md`

## Summary

Rebuild the public site's look to the approved canvas without changing what any page does: book
cards in a 2:3 frame for the catalogue, search and author pages; a full-width hero on the book page
with listening progress derived from the 005 position; icon-exact player controls with skip
intervals the listener chooses in a bottom sheet; an icon-only header search and an avatar account
menu; a footer per canvas; and the 003 grain and watermark finally made visible, with running text
moved onto opaque regions so contrast stays provable. The only server change is one boolean on
`BookSummary`. Everything else is frontend: new components, new tokens, restyled CSS, and updated
Playwright specs.

## Technical Context

**Language/Version**: C# on .NET 10 (backend, one contract field); TypeScript 7 with React 19.3
(frontend).

**Primary Dependencies**: ASP.NET Core minimal APIs; React Router 8 in framework mode with
prerendering; plain CSS with design tokens in `frontend/src/styles/tokens.css`. No new dependency on
either side.

**Storage**: none new. Skip intervals in `localStorage` beside the playback rate.

**Testing**: xunit with `WebApplicationFactory<Program>` (endpoint tests); Playwright with
`@axe-core/playwright` (`frontend/tests/a11y`); `node --test` for pure functions
(`frontend/tests/unit`); `check-design-tokens.mjs` in `pnpm lint` for the contrast matrix.

**Target Platform**: evergreen browsers on desktop and phones, with VoiceOver and TalkBack as the
primary assistive technologies; prerendered documents readable without scripts.

**Project Type**: web application (`backend/` + `frontend/`).

**Performance Goals**: no regression in first render: the catalogue stays prerendered with its
availability marks; blurred images use the smallest prepared cover source; no animation except the
skip confirmation and card hover, both off under reduced motion.

**Constraints**: every rule of 003 (contrast floors, decoration never exposed, plain ground under
increased contrast), 004 (one search field, landmark set, session slot rules, addresses), and 005
(player behaviour, media session) still holds except where the spec names a reversal. Ukrainian UI
copy; no em dash introduced in new copy.

**Scale/Scope**: about 14 routes restyled, 5 new components, 2 reworked (header search, session
menu), 1 player module added, 6 tokens added, 1 contract field. Four real books; paging proved by
fixture.

## Constitution Check

_GATE: passes before Phase 0. Re-checked after Phase 1 below._

1. **Accessibility**: yes. Every story is specified for keyboard and screen reader: one tab stop per
   card named by its title; progress in words, not only bars; skip names carry the chosen interval;
   the settings sheet is a native modal dialog with focus containment, Escape and focus return; the
   avatar is a disclosure whose name carries the address; the decoration stays `aria-hidden`. Media
   session uses the chosen intervals (R7). The rising confirmation is decorative and absent under
   reduced motion.
2. **Dependency rule**: yes. The availability rule stays `Book.HasRecording` in `.Model`; `.Api`
   only maps it into the contract, once, in `ToSummary`.
3. **Audio and access**: no path moves audio. `hasRecording` says a recording exists, never where;
   `NoRecordingExposureTests` already allows that word and keeps guarding keys and addresses.
4. **HTTP**: no new routes. The changed resource is `GET /api/books`, `/api/books/search` and
   `/api/authors/{slug}`, already under `/api/` and called by relative path.
5. **Tests**: the backend change is proved by `RecordingAvailabilityTests` extended to the three
   list endpoints. Frontend behaviour changes each name their Playwright spec in
   [quickstart.md](quickstart.md); pure rules have unit tests.
6. **Abstractions**: none of the deferred items is adopted.

### Post-design re-check

Unchanged after Phase 1. Two points examined:

- The hero's text sits over a blurred cover drawn as a background image (by pseudo-elements, as
  built; research R4), which axe reports as incomplete. This is not a relaxation:
  research R4 bounds the backdrop's brightness by construction and replaces axe's "cannot tell"
  with a pixel-sampling spec over the worst possible covers, and `contrast.spec.ts` keeps zero
  incompletes everywhere else. Recorded in Complexity Tracking for visibility, though it is not a
  constitution violation.
- Making the decoration visible could have put texture behind text; R10 moves running text onto an
  opaque content column first, so the 003 obligations are met by structure rather than by keeping
  the texture faint.

## Project Structure

### Documentation (this feature)

```text
specs/006-site-redesign/
├── spec.md
├── plan.md              # this file
├── research.md          # R1 to R16
├── data-model.md        # hasRecording, derived progress, skip intervals, tokens
├── quickstart.md        # how each story and SC is verified
├── contracts/
│   ├── catalogue.yaml   # BookSummary.hasRecording
│   ├── icons.md         # every icon, verbatim from the canvas
│   └── ui.md            # each changed piece: markup, behaviour, measurements
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
backend/
├── src/VoxLib.Api/Book/
│   ├── Contracts/Responses/BookSummary.cs     # + HasRecording
│   └── BookEndpoints.cs                       # ToSummary maps book.HasRecording
└── tests/VoxLib.Api.Tests/Catalogue/
    └── RecordingAvailabilityTests.cs          # + list, search, author responses

frontend/
├── scripts/check-design-tokens.mjs            # new pairs, widened grain band floor
├── src/
│   ├── api/schema.d.ts                        # regenerated (gen:api-types)
│   ├── catalogue/
│   │   ├── progress.ts                        # NEW: bookProgress() (data-model §2)
│   │   └── useSavedPosition.ts                # NEW: one position read per book page (R3)
│   ├── components/
│   │   ├── icons.tsx                          # NEW: every canvas icon (contracts/icons.md)
│   │   ├── BookCard.tsx                       # NEW: card (ui §4); replaces BookList's item
│   │   ├── BookList.tsx                       # renders BookCard grid
│   │   ├── CoverFrame.tsx                     # NEW: 2:3 frame with blurred fill (R5)
│   │   ├── BookHero.tsx                       # NEW: hero (ui §6)
│   │   ├── BookProgress.tsx                   # NEW: «Прослухано N%» (ui §6)
│   │   ├── BookDetailsPanel.tsx               # NEW: «Деталі» (ui §7)
│   │   ├── ChapterList.tsx                    # per-chapter progress, «Ви зупинилися тут»
│   │   ├── ListenControl.tsx                  # takes the saved position as a prop
│   │   ├── HeaderSearch.tsx                   # no submit button, magnifier, phone toggle (R12)
│   │   ├── SessionMenu.tsx                    # avatar disclosure (R13)
│   │   ├── SiteHeader.tsx, SiteFooter.tsx     # canvas layout
│   │   ├── Pagination.tsx, Breadcrumbs.tsx    # restyle only
│   │   └── Ground.tsx                         # unchanged structure; visibility via CSS
│   ├── player/
│   │   ├── skipIntervals.ts                   # NEW: device preference (data-model §3)
│   │   ├── SkipButton.tsx                     # NEW: style A icon + rising confirmation (R9)
│   │   ├── PlayerSettings.tsx                 # NEW: settings dialog (R8)
│   │   ├── PlayerProvider.tsx                 # intervals in state; skip uses them
│   │   ├── mediaSession.ts                    # chosen intervals, seekOffset ignored (R7)
│   │   └── Player.tsx                         # icons from icons.tsx, SkipButton, settings button
│   ├── routes/
│   │   ├── book.tsx                           # hero + two-column body; meta/loader unchanged
│   │   ├── catalogue.tsx, catalogue-page.tsx  # card grid, no count
│   │   ├── search.tsx, author.tsx             # BookCard
│   │   └── (others)                           # new frame only
│   ├── root.tsx                               # main column region
│   └── styles/
│       ├── tokens.css                         # new tokens, widened grain band
│       ├── ground.css                         # visible grain and watermark
│       ├── shell.css                          # header, footer, avatar, column
│       ├── catalogue.css                      # cards, frame, pagination, hero, chapters, details
│       └── player.css                         # icons, skip confirm, settings sheet
└── tests/
    ├── unit/progress.test.ts, unit/skipIntervals.test.ts     # NEW
    └── a11y/
        ├── book-progress.spec.ts               # NEW: hero and chapter progress states
        ├── hero-contrast.spec.ts               # NEW: pixel-sampled hero contrast (R4)
        ├── player-settings.spec.ts             # NEW: sheet, intervals, confirmation, storage
        ├── contrast.spec.ts                    # hero allowance; widened band
        └── catalogue, search, authors, book, shell, header-search, account-sign-out,
            signed-in, player-controls, player-layout, player-media-session, target-size,
            high-contrast specs                  # updated for the new markup
```

**Structure Decision**: the existing web application layout. One contract field in `.Api`, no
change to `.Model`, `.Dal`, `.Orchestrator` or `.Platform`. Frontend components stay in
`components/` (site) and `player/` (player), as 004 and 005 placed them.

## Sequencing notes for tasks

- **Foundation first, shared by every story**: tokens and the lint matrix, `icons.tsx`, the main
  column region in `root.tsx`, and the `hasRecording` field with regenerated types. Stories depend
  on these and on nothing else.
- **Stories are independent after that**: P1 cards (catalogue, search, author), P2 book page, P3
  player, P4 header and footer, P5 ground visibility. P5 touches only `tokens.css`, `ground.css` and
  `contrast.spec.ts`, so it can run in parallel with any other story; P3 touches only `player/` and
  `player.css`.
- **Existing specs break on purpose** in P1 (author links on cards), P4 (submit button, session menu
  shape) and P3 (icons, names stay the same at the default 10). Each story updates the specs its
  markup change breaks, in the same story.
- **Visual check per story**: screenshot at 1440 and 390 px beside the canvas artboard, kept for the
  pull request (SC-001).

## Complexity Tracking

| Item                                                         | Why needed                                                                                                         | Simpler alternative rejected because                                                                     |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Hero text excluded from axe's colour-contrast incompletes, by one selector, replaced by `hero-contrast.spec.ts` | The canvas sets the title over a blurred cover; axe cannot compute contrast over an image and reports incomplete | An opaque panel behind the hero text loses the design; a gradient scrim makes the whole page incomplete |
