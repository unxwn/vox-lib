# Implementation Plan: Site Redesign 2 and Book Notes

**Branch**: `feature/site-redesign-2` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

## Summary

Four slices on the existing stack. US1 replaces the expanded player's mismatched action row with
one dock and one sheet component (R4 to R6, R13). US2 adds private notes on a book: a new server
slice (`book_notes` table, `/api/account/notes/{bookSlug}`) and client pieces in the player and on
the book page (R11, R12). US3 moves phone navigation into a modal drawer and adds «Моя бібліотека»
to the desktop navigation (R7, R8). US4 moves the availability label onto covers, replaces the
grain with a generated scratched-metal tile, stamps the watermark, themes scrollbars and trims the
hero (R1 to R3, R9, R10). The design source is the canvas page «Редизайн 2».

## Technical Context

**Language/Version**: C# on .NET 10 (API), TypeScript 7 with React 19, React Router 8 and Vite 8
(frontend)

**Primary Dependencies**: ASP.NET Core minimal APIs, EF Core with Npgsql, Vite. No new packages on
either side.

**Storage**: PostgreSQL, one new table `book_notes` (data-model.md); browser `localStorage`
unchanged except the speed clamp.

**Testing**: xunit with `WebApplicationFactory<Program>` (backend), Playwright with axe
(`frontend/tests/a11y`), `node --test` (`frontend/tests/unit`).

**Target Platform**: modern evergreen browsers, phones from 320px.

**Project Type**: web application (backend + frontend).

**Performance Goals**: decoration ≤ 120 KB on first load (FR-029); no layout shift when the
session resolves (FR-026).

**Constraints**: Constitution I (accessibility) and II (dependency rule); `tokens.css` is the only
file with colour literals (`check-design-tokens.mjs`); every region that holds text is opaque
(axe, CLAUDE.md); one PR, no new branch (spec clarification).

**Scale/Scope**: about 25 frontend files touched or added, one backend vertical slice, about 10
browser spec files updated and 3 added.

## Constitution Check

| Principle                         | How this plan meets it                                                                 |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| I. Accessibility is the product   | Native `<dialog>`, radios, buttons and links; names that state state; polite announcements for note changes; axe on every new state (drawer, each sheet, notes lists) |
| II. Dependency rule               | Notes: Model types and `INoteStore` in `.Model`, rules in `.Orchestrator`, EF in `.Dal`, contracts and mapping in `.Api`; handlers only parse and map |
| III onward (as written in the constitution) | No change in how tests, CI and storage are done; one migration generated with the documented `dotnet ef` invocation |

No violations; Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/011-site-redesign-2/
├── spec.md
├── plan.md            # this file
├── research.md        # R1 to R13
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── notes.md       # HTTP contract
│   └── ui.md          # names, labels and keyboard behaviour of every new control
├── checklists/requirements.md
└── tasks.md
```

### Source code (repository root)

```text
backend/src/
├── VoxLib.Model/Notes/            BookNote.cs, INoteStore.cs, NoteLimits.cs
├── VoxLib.Orchestrator/Notes/     BookNotes.cs (+ outcome enums)
├── VoxLib.Dal/Notes/              BookNoteDao.cs, BookNoteStore.cs
├── VoxLib.Dal/Persistence/        VoxLibDbContext (config), Migrations/<ts>_BookNotes.*
└── VoxLib.Api/Notes/              NotesEndpoints.cs, Contracts/Requests/*, Contracts/Responses/*
backend/tests/VoxLib.Api.Tests/Notes/   NotesApiTests.cs (+ fixture reuse from Library)

frontend/
├── scripts/generate-ground-texture.mjs        new (R1)
├── src/assets/ground-plate.svg                generated, committed
├── src/styles/tokens.css                      3 new tokens
├── src/styles/ground.css                      texture + stamped watermark classes
├── src/styles/base.css                        scrollbars
├── src/styles/shell.css                       phone header, drawer, nav link
├── src/styles/catalogue.css                   cover label, hero
├── src/styles/player.css                      dock, sheet, tabs, notes
├── src/components/Ground.tsx                  three-layer watermark, new tile size
├── src/components/SiteHeader.tsx              menu control, library link
├── src/components/NavDrawer.tsx               new
├── src/components/SiteFooter.tsx              site-map links (no-script menu target)
├── src/components/BookCard.tsx                availability label
├── src/components/BookHero.tsx                no eyebrow, comma facts
├── src/player/Player.tsx                      dock, tabs, bar speed button
├── src/player/PlayerSheet.tsx                 new
├── src/player/SpeedSheet.tsx                  new
├── src/player/PlayerSettings.tsx              → skip-step sheet content
├── src/player/SleepTimerControl.tsx           → dock item + timer sheet
├── src/player/playbackRate.ts                 7 rates, clamp
├── src/player/PlayerProvider.tsx              pauseForNote / resumeAfterNote
├── src/library/SaveToggle.tsx                 variant "dock"
├── src/api/notes.ts                           new
├── src/api/schema.d.ts                        regenerated
└── src/notes/                                 NotesProvider, NoteSheet, NoteList, NotesTab, BookNotes
frontend/tests/
├── unit/playbackRate.test.ts                  new or extended
└── a11y/                                      player-sheets.spec.ts (new), notes.spec.ts (new),
                                               nav-drawer.spec.ts (new); updates listed in tasks.md
```

## Approach by slice

### US1, player actions

1. `playbackRate.ts`: seven rates and the clamp (R13), unit test first.
2. `PlayerSheet` (R4) with its CSS: fixed placement above the opener at ≥ 40em, bottom sheet
   below; backdrop click closes; focus initial element after `showModal()`.
3. `SpeedSheet`, timer sheet, skip-step sheet as `PlayerSheet` children with native radio chips
   (R5). Closing rules per R5.
4. The dock (R6) in `Player.tsx`, replacing `.player__actions`; `SaveToggle variant="dock"`.
5. The bar's speed control becomes a button opening `SpeedSheet` anchored above it.
6. Update `player-settings.spec.ts`, `player-sleep-timer.spec.ts`, `player-controls.spec.ts` (no
   3×), `player-layout.spec.ts` (one row at 320/390/768/1440, equal heights: SC-001) and add
   `player-sheets.spec.ts` (keyboard, focus return, Escape, backdrop, axe on each open sheet).

### US2, notes

1. Backend slice (R11) with tests first: CRUD, ordering, validation, limit, privacy across two
   accounts, 401 with no-store, antiforgery, unknown book and chapter.
2. Migration `BookNotes`; `pnpm gen:api-types` with the API running.
3. Client (R12): API module, provider, composer sheet with pause and resume, dock item, tabs in
   the chapter panel, list with edit and delete, book page section.
4. `notes.spec.ts`: two notes at different moments, reload, book page, play from a note, edit,
   delete with confirm, empty state, signed out shows nothing, a second account sees none, axe
   on the composer, the tab and the book section.

### US3, navigation

1. `NavDrawer` (R7) and the phone header; footer site-map links; the library link (R8).
2. Update `shell.spec.ts`, `header-search.spec.ts`, `signed-in.spec.ts`, `target-size.spec.ts`
   where they assert the old phone header; add `nav-drawer.spec.ts` (open, trap, Escape, outside
   press, link closes, signed in and out, widen closes, no-script link target, axe open).

### US4, catalogue, ground, scrollbar, hero

1. `generate-ground-texture.mjs` and the SVG (R1); `ground.css` and `Ground.tsx` (R2); tokens.
2. `contrast.spec.ts`: keep the band test, move the visibility test to 1st/99th (R3), recalibrate
   the floor from a measurement and record it.
3. Cover label (R9) and its spec assertions (`catalogue.spec.ts`, `library.spec.ts`,
   `search.spec.ts` where they read the meta line): same offset on every card (SC-006).
4. Scrollbars (R10), hero (R11 of the spec: FR-031) and `book.spec.ts` / `hero-contrast.spec.ts`.

## Order and agents

US1 and US4 first (frontend only, they touch the same stylesheets), then US3, then US2 (it builds
on the dock and the sheet). Two implementation agents, run one after the other because they share
the dev servers and the API rate limiter: agent A does US1, US4 and US3; agent B does US2. Each
runs the full checks once at the end (CLAUDE.md CI section).

## Risks

- `contrast.spec.ts` floors are calibrated numbers; record the measured value next to the new
  floor so the next change knows its margin.
- The `react-router dev` server caches `critical.css` (CLAUDE.md): restart it before trusting a
  style failure.
- `schema.d.ts` regeneration needs the API on 5080 with the new endpoints; a stale `dotnet watch`
  serves old code (CLAUDE.md, port check).
- The shared rate limiter: notes and library are outside it, but sign-ins in new specs count;
  reuse the session state files the player specs use.
