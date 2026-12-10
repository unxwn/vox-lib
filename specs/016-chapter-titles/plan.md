# Implementation Plan: Chapters Named by Their Titles

**Branch**: `feature/chapter-titles` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/016-chapter-titles/spec.md`

## Summary

Three frontend slices on the existing stack; the API and every stored value are untouched (the book
detail the client already holds carries every chapter's title).

- **US1, names** (R1 to R6): a pure module `chapterNames.ts` names a chapter by its title, leaves it
  out of a place in a one-chapter book, names a gone chapter «розділ, якого вже немає», and gives
  the counter «3 з 8». The history's sentences and the way back become a lead and pieces, shown
  with « · » and heard with «, » through a small `Separated` component. `chapterNumber.ts` goes.
- **US2, lists** (R7): the number column leaves the book page's and the player's chapter lists.
- **US3, the entry as a link** (R8 to R13): each history entry's sentence is a `Link`, stretched over
  the card, to `/books/<slug>#chapter-<position>`; «Слухати звідси» is lifted above it. The book
  page's rows carry ids and `tabIndex={-1}`; `useChapterArrival` focuses and centres the row on a
  PUSH, or on a REPLACE carrying the link's `CHAPTER_ARRIVAL` state (never on POP); the row is marked `chapters__item--arrived` from the hash after hydration; the provider's
  full-player channel gains a collapse request the link sends first.

## Technical Context

**Language/Version**: TypeScript 7 with React 19, React Router 8, Vite 8 (frontend).

**Primary Dependencies**: none new.

**Storage**: none. No database change, no `localStorage` key.

**Testing**: `node --test` unit tests (`frontend/tests/unit`), Playwright with axe
(`frontend/tests/a11y`) against the real stack, the single-chapter fixture for a one-chapter book.

**Target Platform**: evergreen browsers, phones from 320 px; screen readers VoiceOver and TalkBack.

**Project Type**: web application; this feature is frontend only.

**Performance Goals**: none beyond today's; the names are computed per render from a list of at
most a few dozen chapters.

**Constraints**: Constitution I; every colour literal in `tokens.css` only
(`check-design-tokens.mjs`); every region with text opaque; zero `color-contrast` incompletes
outside the book hero; 44 px targets; no `aria-label` that differs from drawn text; pure modules
under `history/` and `player/` that unit tests import use `.ts` sibling imports and no emitting
syntax (CLAUDE.md).

**Scale/Scope**: about 16 frontend files changed, 4 added (`chapterNames.ts`, `chapterAnchor.ts`,
`useChapterArrival.ts`, `Separated.tsx`), 1 deleted (`chapterNumber.ts`); 2 new unit test files and
2 rewritten; 2 new Playwright spec files and 7 updated.

## Constitution Check

_Before Phase 0 and again after Phase 1; both pass._

| Question                    | Answer |
| --------------------------- | ------ |
| 1. Accessibility            | Yes. Every place is heard with commas through visually hidden text, never an `aria-label` that differs from what is drawn; the entry is a real link named by its sentence and the play button keeps its name pattern; on arrival focus moves to the row (or the list's heading), which a screen reader reads whole; the highlight is a shape, not colour alone, survives forced colours, and never moves; the counter stays hidden as today. Announcements (the way back, continuing, closing) keep the one polite region. Media session unchanged (it already names chapters by title). No decoration. |
| 2. Dependency rule          | Not touched: no backend change. The naming rules live in pure modules, not in components. |
| 3. Audio and access         | No change: no audio path, no URL, no caching. |
| 4. HTTP                     | No new routes. The link is a page address with a fragment, called by relative path. |
| 5. Tests                    | No endpoint behaviour changes. Every client behaviour names its test in tasks.md: `chapterNames.test.ts`, `chapterAnchor.test.ts`, `historyText.test.ts`, `wayBack.test.ts`, `chapter-titles.spec.ts`, `history-link.spec.ts`, and the updated specs. |
| 6. Abstractions             | None of Principle VII's deferred patterns. The full-player channel gains a second request kind on the one class it already is. |

Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/016-chapter-titles/
├── spec.md
├── plan.md              # this file
├── research.md          # R1 to R15
├── data-model.md        # names, sentences, the way back, the address, the channel
├── quickstart.md
├── contracts/
│   └── ui.md            # every string, the entry, the lists, arriving, the way back
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
frontend/
├── src/
│   ├── player/
│   │   ├── chapterNames.ts            # US1: new, pure
│   │   ├── chapterNumber.ts           # US1: deleted
│   │   ├── usePlayer.ts               # US1: useWayBack returns pieces
│   │   ├── WayBackControl.tsx         # US1: renders pieces
│   │   ├── Player.tsx                 # US1: counter; US3: the collapse request
│   │   ├── PositionSlider.tsx         # US1: chapterOf may be null
│   │   ├── PlayerProvider.tsx         # US1: announcements by title; US3: FullPlayerRequest, collapseFullPlayer
│   │   └── PlayerChapterList.tsx      # US2: no number
│   ├── history/
│   │   ├── text.ts                    # US1: lead and pieces
│   │   ├── wayBack.ts                 # US1: wayBackPieces, offerSentence by book
│   │   └── HistoryList.tsx            # US1: pieces; US3: the link, the lifted button
│   ├── catalogue/
│   │   ├── chapterAnchor.ts           # US3: new, pure
│   │   └── useChapterArrival.ts       # US3: new
│   ├── components/
│   │   ├── Separated.tsx              # US1: new
│   │   ├── ChapterList.tsx            # US2: no number; US3: ids, tabIndex, the arrived mark
│   │   └── ListenControl.tsx          # US1: one-chapter «Продовжити»
│   ├── library/
│   │   └── ContinueCard.tsx           # US1: one-chapter name and line
│   ├── routes/
│   │   └── book.tsx                   # US3: the heading's id, useChapterArrival, the arrival effect's early return
│   └── styles/
│       ├── catalogue.css              # US2: grids; US3: the arrived mark
│       └── player.css                 # US2: the player's grid; US3: the entry link
├── scripts/
│   └── check-design-tokens.mjs        # US3: two --link pairs
└── tests/
    ├── unit/
    │   ├── chapterNames.test.ts       # US1: new
    │   ├── chapterAnchor.test.ts      # US3: new
    │   ├── historyText.test.ts        # US1: rewritten
    │   └── wayBack.test.ts            # US1: the text tests rewritten
    └── a11y/
        ├── chapter-titles.spec.ts     # US1, US2: new
        ├── history-link.spec.ts       # US3: new
        └── (7 specs updated)          # listening-history, way-back, history-devices, player-controls,
                                       # player-media-session, player-recovery, player-sleep-timer
specs/003-visual-identity/data-model.md  # the two pairs, in prose
CLAUDE.md                              # gotchas learnt
docs/BACKLOG.md                        # the manual pass row
```

**Structure Decision**: the existing web application layout; frontend only.

## Phases

- **Phase 0** (research.md): R1 to R15. No open questions remain; the five decisions the owner has
  not seen are the spec's clarifications.
- **Phase 1** (data-model.md, contracts/ui.md, quickstart.md): done.
- **Phase 2** (tasks.md): setup, foundational (the pure modules), US1, US2, US3, polish, tests
  first.

## Risks

- **Many specs assert today's numbers.** Tasks list every line found by grep (research R14); a spec
  missed there fails loudly with «розділ 1» in its expectation, never silently.
- **The hidden comma and the name.** If a browser computes the link's name without the visually
  hidden comma's space, the names would read «розділ 2,0:32»; the specs assert exact names, so this
  shows at once. The details line has used the same markup since 012 without it.
- **`ScrollRestoration` and our centring.** Both scroll on a PUSH with a hash; ours runs after, in a
  passive effect, and wins. If a future change makes the router scroll later, the row would sit at
  the top edge, still in view; the spec asserts "in view", not "centred".
- **A focusable `<li>`.** `tabIndex={-1}` keeps it out of the Tab order and out of
  `target-size.spec.ts`'s selector; axe has no rule against it. The site's `:focus-visible` ring
  draws on it when focus came from the keyboard.
- **The collapse and the inert page.** Proved by the spec that follows an entry from the player on
  the book page itself, where no address-change rule would close the view.

## Complexity Tracking

Empty: no Constitution Check violation.
