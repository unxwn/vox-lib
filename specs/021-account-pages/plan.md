# Implementation Plan: Account Pages and Small Windows

**Branch**: `feature/account-pages` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/021-account-pages/spec.md`

## Summary

Mostly frontend, built on 018 (player), 019 (motion) and 020 (loading without jumps), which merge
first. One backend addition: two read endpoints for history and notes across books, which the
avatar panel's quick links need (research R8).

- **Shared shapes** (R1, R2, R14): `AccountScreen` (the card), `Outcome` (a result with a mark),
  `StatePanel` (empty, error, signed out), `FormMessage` (the form's alert box), seven size tokens,
  six icons. Marks are decorative inline SVG.
- **Fields** (R3, R4): `FormField` gains a reveal control and a rule slot; `PasswordRule` reads the
  policy the API states; `fieldChecks.ts` and `initials.ts` are pure and unit-tested.
- **US1, panel and drawer** (R7): `AccountLinks` shared by `SessionMenu` and `NavDrawer`; the
  panel's content and look change, its mechanics (and 019's presence and `inert`) do not; the
  drawer's account card moves to the top and «Вийти» to the bottom.
- **US2, library views** (R8, R10): `/library/history` and `/library/notes` with `LibraryNav`;
  `GET /api/account/listening-history` and `GET /api/account/notes` through Model, Dal,
  Orchestrator and Api; `BookNotes` gets an `id` to land on.
- **US3, US4, account screens** (R5, R6): every account route redrawn in the shared shapes, with
  the context line, the signed-in outcome, the incomplete link and the retry.
- **US5, feedback** (R11): chips over the same radios, new labels, the sent outcome.
- **US6, site message** (R9): `SessionProvider` derives `notice` from its own refresh; `SiteMessage`
  shows it as a toast with the closing toast's look, place and behaviour (018 round 2); the two
  banner status lines go.
- **US7, small surfaces** (R12, R13): the 404 numeral, a layout route with an `ErrorBoundary`, and
  every state in research R12's table moved onto `StatePanel`.

## Technical Context

**Language/Version**: TypeScript 7 with React 19.3, React Router 8.5, Vite 8 (frontend); C# on
.NET 10, ASP.NET Core minimal APIs, EF Core with PostgreSQL (backend).

**Primary Dependencies**: none new.

**Storage**: PostgreSQL; no schema change (reads over `listening_events`, `book_notes`, `books`).

**Testing**: xunit with `WebApplicationFactory<Program>` (API); `node --test` for pure modules;
Playwright with axe against the real stack (`frontend/tests/a11y`), which since 019 runs with
reduced motion.

**Target Platform**: evergreen browsers; VoiceOver on iOS and macOS, TalkBack, NVDA.

**Project Type**: web application (backend + frontend).

**Performance Goals**: each new read answers in one round trip with at most three queries (events
or book groups, their books, and for notes the notes of those books); the panel opens in the same
frame as today (no new request on opening).

**Constraints**: every colour, size and duration from `tokens.css` (`check-design-tokens.mjs`);
every region with text opaque; no new motion (019 owns it); no new loading state (020 owns it);
the panel's reserved slot and last place in the banner (002, 011); no text node in a decorative
mark; no `aria-label` that differs from the drawn text.

**Scale/Scope**: 6 account routes, 1 feedback route, 2 new library routes, 2 shared header
components, 1 layout route, about 14 browser specs touched or added, 2 API test classes, 2 unit
tests; 18 canvas screens.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Question | Before research | After design |
| --- | --- | --- |
| 1. Accessibility | Yes. Every screen keeps 002's field wiring (label, `aria-invalid`, `aria-describedby` with the error first), live regions present from the first render, focus to the outcome's heading, the panel's disclosure mechanics. New controls are native (`button` with `aria-pressed` for the reveal, radios under the chips, links for the library views). Marks, the avatar copy and the 404 numeral are decoration: inline SVG or `aria-hidden` with no text the eye reads as content, never under text, hidden from AT, still under the three modes (019 owns motion), no flashing. No playback change, so media session is untouched. | Yes. R2 puts every mark in SVG with no text node; R3 keeps the rule out of live regions; R7 keeps the disclosure pattern; R9's message is said once by the toast region, which is never inert, and has focus rules; contracts/ui.md names every target at 44px and every forced-colours state. |
| 2. Dependency rule | Yes. The two reads add store methods to interfaces in `.Model`, queries in `.Dal`, use cases in `.Orchestrator`, endpoints and contracts in `.Api`; nothing in the handlers but parse, ask, map. | Yes (data-model §1, contracts/api.md). |
| 3. Audio and access | No audio path changes. The history view links to book pages; nothing hands out a recording address. | Unchanged. |
| 4. HTTP | Yes. `GET /api/account/listening-history` and `GET /api/account/notes` are resources under `/api/account/`, called by relative path through the existing clients. | Yes. |
| 5. Tests | Yes. `ListeningHistoryAcrossBooksTests` and `NotesAcrossBooksTests` prove the reads end to end; every screen change has a browser spec (research R15). | Yes (contracts/api.md "Tests that prove it", tasks). |
| 6. Abstractions | None of Principle VII's deferred items. One layout route for the error boundary (R13) is the framework's own mechanism, not a new abstraction. | Unchanged. |

No violations; Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/021-account-pages/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── api.md
│   └── ui.md
├── checklists/requirements.md
└── tasks.md
```

Design screens: `.design/021/*.dc.html`, `.design/021/a21.css` and
`.design/021/canvas-additions.json` (not committed; `.design/` is excluded from git). The owner
publishes them to the canvas page «Акаунт і вікна (021)».

### Source Code (repository root)

```text
backend/
├── src/VoxLib.Model/
│   ├── History/HistoryCursor.cs                     # US2: new
│   ├── History/IListeningHistoryStore.cs            # US2: ListAcrossBooksAsync
│   ├── History/HistoryLimits.cs                     # US2: PageAcrossBooks = 50
│   ├── Notes/BookWithNotes.cs                       # US2: new
│   ├── Notes/INoteStore.cs                          # US2: ListBooksWithNotesAsync, ListForBooksAsync
│   └── Notes/NoteLimits.cs                          # US2: BooksPerPage = 20
├── src/VoxLib.Dal/
│   ├── History/ListeningHistoryStore.cs             # US2: the query
│   └── Notes/BookNoteStore.cs                       # US2: the two queries
├── src/VoxLib.Orchestrator/
│   ├── History/ListeningHistory.cs                  # US2: ListAcrossBooksAsync + outcome
│   └── Notes/BookNotes.cs                           # US2: ListAcrossBooksAsync + outcome
├── src/VoxLib.Api/
│   ├── History/ListeningHistoryEndpoints.cs         # US2: GET /api/account/listening-history
│   ├── History/HistoryCursorText.cs                 # US2: cursor encode/parse
│   ├── History/Contracts/Responses/ListeningHistoryAcrossBooks.cs   # US2
│   ├── Notes/NotesEndpoints.cs                      # US2: GET /api/account/notes
│   └── Notes/Contracts/Responses/NotesAcrossBooks.cs                # US2
└── tests/VoxLib.Api.Tests/
    ├── History/ListeningHistoryAcrossBooksTests.cs  # US2
    └── Notes/NotesAcrossBooksTests.cs               # US2

frontend/
├── src/
│   ├── routes.ts                                    # US2 routes, US7 layout route
│   ├── root.tsx                                     # US6 SiteMessage after Notifications, US7 bare ErrorBoundary
│   ├── routes/
│   │   ├── page.tsx                                 # US7: new layout route with ErrorBoundary
│   │   ├── sign-in.tsx, register.tsx                # US3
│   │   ├── confirm.tsx, forgot-password.tsx, reset-password.tsx   # US4
│   │   ├── feedback.tsx                             # US5
│   │   ├── library.tsx                              # US2: LibraryNav, StatePanel
│   │   ├── library-history.tsx, library-notes.tsx   # US2: new
│   │   ├── not-found.tsx                            # US7
│   │   └── catalogue.tsx, book.tsx, authors.tsx, author.tsx, search.tsx   # US7: states
│   ├── account/
│   │   ├── AccountScreen.tsx, Outcome.tsx, FormMessage.tsx, PasswordRule.tsx   # shared: new
│   │   ├── AccountLinks.tsx                         # US1: new
│   │   ├── initials.ts, fieldChecks.ts              # shared: new, pure
│   │   ├── SessionProvider.tsx, useSignOut.ts       # US6: notice, cause
│   ├── components/
│   │   ├── FormField.tsx                            # reveal, rule
│   │   ├── SessionMenu.tsx, NavDrawer.tsx, MenuButton.tsx   # US1, US6
│   │   ├── StatePanel.tsx, RouteError.tsx, SiteMessage.tsx, focusMainHeading.ts   # new
│   │   ├── useKeepClearOfToast.ts                   # moved from Player.tsx, takes the toast's selector (R9)
│   │   ├── EmptyState.tsx, ErrorState.tsx           # US7: wrappers over StatePanel
│   │   └── icons.tsx                                # six icons
│   ├── library/LibraryNav.tsx                       # US2: new
│   ├── history/AllHistory.tsx                       # US2: new
│   ├── notes/AllNotes.tsx, notes/BookNotes.tsx      # US2: new list; id="notes"
│   ├── api/history.ts, api/notes.ts, api/schema.d.ts   # US2: reads, regenerated types
│   ├── catalogue/breadcrumbs.ts                     # US2: trails
│   ├── feedback/draft.ts                            # US5: labels, descriptions
│   ├── player/Player.tsx                            # US6: drop its notice for a session notice, end the session notice on a close; import focusMainHeading and useKeepClearOfToast
│   └── styles/
│       ├── tokens.css                               # seven size tokens
│       ├── base.css                                 # `label.feedback__option` joins 019's state transition list
│       ├── account.css                              # card, fields, outcome, form message, rule
│       ├── feedback.css                             # chips
│       ├── shell.css                                # panel, drawer card
│       ├── catalogue.css                            # StatePanel, library nav and views, 404
│       └── toast.css                                # two `.toast--session` rules: the link and the × wrap together
└── tests/
    ├── unit/initials.test.ts, unit/fieldChecks.test.ts, unit/feedbackDraft.test.ts
    └── a11y/ (see research R15; plus `motion.spec.ts`: the panel tab-out)
```

**Structure Decision**: the existing web application layout. New account pieces go in
`frontend/src/account/` beside the session code; new site-wide pieces in `components/`; the
library views' lists beside their per-book counterparts in `history/` and `notes/`.

## Phases and order

1. **Foundation** (blocks everything): tokens, icons, `StatePanel`, `Outcome`, `AccountScreen`,
   `FormMessage`, `FormField` reveal and rule, `PasswordRule`, `fieldChecks.ts`, `initials.ts`,
   `focusMainHeading.ts`, their unit tests.
2. **US2 backend** before US1's links go live: the two reads with their API tests, then the
   regenerated types.
3. **US2 frontend and US1** together (the panel's quick links need the views): library views,
   `AccountLinks`, `SessionMenu`, `NavDrawer`.
4. **US3, US4**: the account routes.
5. **US5**: feedback.
6. **US6**: session notice and `SiteMessage`.
7. **US7**: layout route and error page, 404, the states.
8. **Polish**: pages list for the suite, the full test run once, CLAUDE.md gotchas if any, the
   screenshot pass at 1440, 1024 and 390.

## Risks

- **The panel's tests are many and specific** (`signed-in.spec.ts`: order, focus, click elsewhere,
  the `elmPartiallyObscuring` allowance). Keep the DOM structure of the slot, the button and the
  `[hidden]` panel; change only what is inside the panel. The allowance stays scoped to the panel's
  text nodes.
- **019 is built** (`feature/motion` at `76a3ddd`, with 018's round 2 under it): the panel fades
  (`hidden` plus `inert`), the drawer leaves through `<Leaving>` and `useLeaving()`, and the closing
  message is a Sonner toast whose motion `toast.css` stills under the off query. Keep every one of
  those mechanisms; do not reintroduce `{open && ...}` or remove `inert`. `SiteMessage` shows a
  toast with the closing toast's options, adds two layout rules to `toast.css` and no motion (R9,
  R16). `motion.spec.ts` tabs out of the
  panel by a fixed count that the new panel breaks; fix the test as R16 says, not the panel. The
  page cross-fade is not built (dropped from 019), so nothing here assumes a route transition.
- **020 must be merged first**: the account and feedback buttons are 020's `PendingButton`s and
  the new views wait with 020's `useWaiting` and `ListRowsSkeleton` (R16). Read 020's final code,
  not only its plan, before T-tasks that touch those buttons.
- **The session notice could fire on a sign-in page reload** where the read finds nobody: it only
  fires on a `signedIn` to `anonymous` change within one page view, never on the first read.
- **The rate limiter**: new account specs must not sign in through the form in loops; use
  `session-fixture.ts`.
- **Layout route and `useMatches`**: the root reads `handle.crumb` and `handle.fullWidth` with
  `some`/`reduce`, so a match without a handle is harmless; check `book.tsx`'s full-width hero still
  applies.

## Complexity Tracking

None.
