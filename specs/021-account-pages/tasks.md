# Tasks: Account Pages and Small Windows

**Input**: spec.md (with the clarifications of 2026-12-11), plan.md, research.md (R1 to R16),
data-model.md, contracts/api.md, contracts/ui.md, quickstart.md.

**Format**: `- [ ] T### [P?] [Story] Description with file path`. [P] means it can run in parallel
with the other [P] tasks of its phase (different files, no unfinished dependency). Tests are written
before the code they test and must be seen to fail first.

**Order**: Phase 1, Phase 2, then US2's backend (Phase 3), US2's frontend with US1 (Phases 4 and 5,
because the panel's quick links lead to the new views), US3 and US4 (Phases 6 and 7), US5, US6,
US7, then Polish. Phase 2 blocks every story.

**This feature starts after 020 is merged.** 018 and 019 are already built (`feature/motion` at
`76a3ddd`, with the owner's round 2 of 018 under 019: toasts, header pills, the player's cluster;
spec Clarifications, the alignment session). Before T001, rebase onto `main` with 018, 019 and 020
in it. Every path and line below is that tree's; 020 moves some lines, so each task names the element as well: re-read the file
and apply the task to that element. Never undo a decision of 018, 019 or 020 (presence and `inert`,
`<Leaving>`, `PendingButton`, skeletons, reserved slots).

**The screens**: the canvas page «Акаунт і вікна (021)» of the design artifact
`22962089-f5b1-4a48-b618-aee12f6b5ee2` (files `project/<Name>021.dc.html` and `project/a21.css`;
read them with the claude-artifacts `read_file` tool, never publish or edit the artifact). Each task
names its screen. `contracts/ui.md` wins wherever it and a screen differ (FR-044); the canvas's
`a21.css` literals are the screens' sketch, the implementation uses tokens only.

**Rules for every task**: read CLAUDE.md's Gotchas before touching a Playwright spec, the session,
the antiforgery calls or a stylesheet. No colour literal and no duration or easing outside
`frontend/src/styles/tokens.css`; every `var()` names a token (`frontend/scripts/check-design-tokens.mjs`).
No new `transition`, `animation` or keyframe (019 owns motion, R16). No em dashes or double hyphens
in prose or comments. Comments say why, cite the spec as `021 FR-0xx` and research as `021 R<n>`.
A state-changing call goes through `send` in `frontend/src/api/account.ts`. Run a subset of specs
with `pnpm --filter frontend exec playwright test <files>`, never `test:a11y -- <files>`. After a
stylesheet change, restart `pnpm dev` before a Playwright run (the `critical.css` cache): kill by
PID, check ports 5080 and 5173 are free, start detached (`setsid nohup pnpm dev > /tmp/dev.log 2>&1
< /dev/null &`), wait for `curl -s localhost:5080/health`, then one visit to
`http://localhost:5173/`. The account rate limit is 100 requests per 15 minutes per address: new
specs sign in through `session-fixture.ts`'s stored states (`freshSession` where a test signs in
again), never through the form in a loop, and the API is restarted before a full run.

## Phase 1: Setup

- [x] T001 Read `CLAUDE.md` (Gotchas in full), `.specify/memory/constitution.md`, and in
  `specs/021-account-pages/`: spec.md, research.md, data-model.md, contracts/api.md,
  contracts/ui.md, quickstart.md. Read `specs/020-loading-states/research.md` R4 and R10 and the
  built `frontend/src/loading/PendingButton.tsx`, `frontend/src/loading/Skeleton.tsx`,
  `frontend/src/loading/useWaiting.ts`. Read whole: `frontend/src/components/SessionMenu.tsx`,
  `frontend/src/components/NavDrawer.tsx`, `frontend/src/components/MenuButton.tsx`,
  `frontend/src/components/FormField.tsx`, `frontend/src/components/StatusRegion.tsx`,
  `frontend/src/components/EmptyState.tsx`, `frontend/src/components/ErrorState.tsx`,
  `frontend/src/account/SessionProvider.tsx`, `frontend/src/account/useSignOut.ts`,
  `frontend/src/account/usePasswordPolicy.ts`, every route in `frontend/src/routes/` named in
  research R12, `frontend/src/player/Player.tsx` (the closing toast: `closeBook`,
  `showClosingToast`, `useKeepClearOfToast`, `leaveToast`, `focusMainHeading`),
  `frontend/src/components/Notifications.tsx`, `frontend/src/library/savedToasts.tsx`,
  `frontend/src/styles/toast.css`,
  `frontend/src/motion/presence.tsx`, `frontend/src/styles/base.css`, `frontend/src/styles/shell.css`,
  `frontend/src/styles/account.css`, `frontend/src/styles/feedback.css`, and the specs
  `frontend/tests/a11y/signed-in.spec.ts`, `nav-drawer.spec.ts`, `motion.spec.ts` (the avatar panel
  tests), `player-close.spec.ts` (the closing toast's tests), `session-fixture.ts`, `pages.ts`. Read every
  `*021.dc.html` screen listed in contracts/ui.md
- [x] T002 Baseline: with the API restarted, run `pnpm --filter frontend test:a11y` once and
  `dotnet test backend/VoxLib.slnx` once; note any failing test by name in the pull request's test
  plan as the baseline, so later failures are told apart from it

## Phase 2: Foundational (blocks every story)

- [x] T003 [P] Tokens (R14) in `frontend/src/styles/tokens.css`, in the size section with a comment
  each: `--account-card: 28rem`, `--feedback-card: 40rem`, `--avatar-panel: 20rem`,
  `--avatar-large: 3.5rem`, `--mark-size: 3.5rem`, `--cover-thumb: 2.5rem`, `--text-numeral: 7.5rem`.
  Register them wherever `check-design-tokens.mjs` lists size tokens, if it does
- [x] T004 [P] Icons (R14) in `frontend/src/components/icons.tsx`: `EyeIcon`, `EyeOffIcon`,
  `SignOutIcon` (a door with an arrow leaving it), `EnvelopeOpenIcon`, `BookOpenIcon`,
  `PersonIcon`, drawn like the existing ones (24 viewBox, `stroke="currentColor"`, stroke 2, round
  caps and joins, `aria-hidden`, `focusable="false"`, the same `size` and `className` props). Copy
  the paths of the canvas screens' `eye`, `eyeoff`, `signout`, `mail`, `book`, `person` icons
- [x] T005 [P] Write `frontend/tests/unit/initials.test.ts` (fails first): `olena.koval@ukr.net`
  gives `OK`; `ivan@x.ua` gives `I`; `олена_коваль@ukr.net` gives `ОК`; `7days@x` gives `7`;
  `_@x` gives `_`; `a.b.c@x` gives `AB`; `no-at-sign` gives `NA`; an empty string gives an empty
  string; `ґ.є@x` gives `ҐЄ`. Then `frontend/src/account/initials.ts` with `initialsOf(email)` by
  data-model §3 (`/[\p{L}\p{N}]/u`, `toLocaleUpperCase('uk')`); no React, no emitted syntax, sibling
  imports with `.ts`
- [x] T006 [P] Write `frontend/tests/unit/fieldChecks.test.ts` (fails first): `checkAddress('')` is
  undefined, `checkAddress('a@')` is «Перевірте адресу: вона має виглядати як name@example.com.»,
  `checkAddress('a@b')` is undefined (the same plain rule as `feedback/draft.ts`'s `ADDRESS`);
  `passwordShortBy('12345678', 12)` is 4, `passwordShortBy('', 12)` is 12, and a 12-letter Cyrillic
  phrase is 0; `symbolsWord` for 1, 2, 4, 5, 11, 12, 21, 22, 25 gives `1 символ`, `2 символи`,
  `4 символи`, `5 символів`, `11 символів`, `12 символів`, `21 символ`, `22 символи`, `25 символів`.
  Then `frontend/src/account/fieldChecks.ts` (import `ADDRESS` from `../feedback/draft.ts` only if
  that module stays free of React; otherwise repeat the expression with a comment naming it)
- [x] T007 `FormField` (R3) in `frontend/src/components/FormField.tsx`: optional `reveal` (wraps the
  input in `.field__control`, adds a `type="button"` `.field__reveal` after it with
  `aria-label="Показати пароль"`, `aria-pressed`, `EyeIcon` or `EyeOffIcon`; toggles the input's
  `type`; focus stays where it is) with `revealed` and `onReveal` props so the route can hide it on
  submit; optional `rule?: ReactNode` rendered after the hint and before the control, with its own
  id appended to `aria-describedby` after the error and the hint; the error line gains a
  `WarningIcon` (16px, `aria-hidden`) before «Помилка: …». Keep every existing prop and the order
  error, hint in `aria-describedby`
- [x] T008 Field look (contracts/ui.md §2) in `frontend/src/styles/account.css`: `.field__input`
  `min-height: 3rem`, `background-color: var(--surface-sunk)`, `border-radius: var(--radius-lg)`
  (every form on the site gets it, the feedback textarea included); `.field__control` (relative),
  the input's end padding for the reveal, `.field__reveal` (44 by 44, transparent, `--text-muted`,
  `--text` when `[aria-pressed='true']`, the focus ring as every button); the error line as a flex
  row with the icon. Screens: `SignIn021`, `Register021`
- [x] T009 `PasswordRule` (R3) in `frontend/src/account/PasswordRule.tsx` and its CSS in
  `frontend/src/styles/account.css`: built from `usePasswordPolicy()`'s policy, a `<ul
  class="password-rule" id>` with one item per requirement (today: «Щонайменше 12 символів»), the
  mark (an empty circle with a `--border-control` edge when unmet; a filled `--action` circle with
  `CheckIcon` in `--on-action` when met; `CanvasText` fill under `forced-colors: active`), the
  visually hidden «, виконано» or «, ще не виконано», and while short « · ще N символів» with
  `symbolsWord`, the dot `aria-hidden`. A second item, muted: «Підійде будь-яка мова, зокрема
  українська.». Not a live region (FR-006). Props: `value`, `id`. Screens: `Register021` (unmet),
  `PhoneRegister021` (met)
- [x] T010 [P] `FormMessage` (R4) in `frontend/src/account/FormMessage.tsx` and CSS in
  `account.css`: always rendered, `role="alert"`; with children it draws the box of contracts/ui.md
  §3 (`--surface-raised`, 1px `--danger` edge, `--radius-md`, `WarningIcon` in `--danger`, the
  sentence in `--text`, an `actions` slot under it); empty, `:empty` draws nothing and takes no
  space. Screen: `PhoneSignIn021`
- [x] T011 [P] `AccountScreen` (R1) in `frontend/src/account/AccountScreen.tsx` and CSS
  `.account-screen` in `account.css`: props `heading`, `headingRef`, `intro`, `children`, `after`,
  `aside`; the card of contracts/ui.md §1 (`--account-card` wide, `--surface`,
  `--border-structural`, `--radius-lg`, `--shadow-region`, padding `--space-6`, `--space-5` below
  40em); `after` below a `--border-structural` rule, centred; `aside` beside the card from 64em,
  after it below; the primary button of a form full width. Screens: `SignIn021`, `Register021`
- [x] T012 [P] `Outcome` (R1, contracts/ui.md §8) in `frontend/src/account/Outcome.tsx` and CSS in
  `account.css`: `mark` (`success | mail | info | problem | working`), `heading`, `headingRef`,
  `headingLevel` (default 1), `children`, `primary`, `secondary`; the mark is a `--mark-size` circle
  (`--badge-listen` with the icon in `--badge-listen-text`; `problem` is `--surface-raised` with a
  `--danger` edge and `WarningIcon` in `--danger`; `working` is an `aria-hidden` still arc of a ring drawn in SVG,
  never animated: 021 adds no motion, R16), `aria-hidden`, no text node. Screens: `CheckMail021`,
  `Confirm021`
- [x] T013 [P] `StatePanel` (R1, contracts/ui.md §14) in `frontend/src/components/StatePanel.tsx`
  and CSS in `frontend/src/styles/catalogue.css` beside `.state`: `mark` (`empty | problem |
  account | search | history | note`), `title`, `titleLevel` (default 2), `children`, `actions`,
  `role` (passed to the sentence's wrapper, so `ErrorState`'s `alert` survives); `--surface` card,
  `--radius-lg`, centred, content at most `--measure-prose`, actions a wrapping row of pills. Then
  make `frontend/src/components/EmptyState.tsx` and `ErrorState.tsx` thin wrappers over it with
  their props unchanged. Screen: `States021`
- [x] T014 [P] Move `focusMainHeading` and `leaveToast`, which it calls first, from
  `frontend/src/player/Player.tsx` (lines 853 to 887) to `frontend/src/components/focusMainHeading.ts`
  (both exported), and `useKeepClearOfToast` (lines 732 to 786) to
  `frontend/src/components/useKeepClearOfToast.ts` with the toast card's selector as a second
  argument (`'.toast--closing'` from `Player`); import them in `Player.tsx`; no behaviour change
- [x] T015 Run `pnpm --filter frontend test:unit`, `pnpm lint`, `pnpm build`, and the existing
  account specs (`account-sign-in`, `account-register`, `account-confirm`, `account-recover`,
  `feedback`): only the field look has changed, so they pass as before (fix selectors only if a
  test reads a class this phase renamed, which none should)

## Phase 3: User Story 2, history and notes across books: the API (Priority: P1)

**Goal**: the two reads of contracts/api.md. **Independent test**: the two API test files pass.

- [x] T016 [P] [US2] Write `backend/tests/VoxLib.Api.Tests/History/ListeningHistoryAcrossBooksTests.cs`
  with the seven cases of contracts/api.md, built on the fixture and helpers in `History/History.cs`
  and `ListeningHistoryApiTests.cs` (signed-in client, recording events, publishing and
  withdrawing a book). They fail (404) before the endpoint exists
- [x] T017 [P] [US2] Write `backend/tests/VoxLib.Api.Tests/Notes/NotesAcrossBooksTests.cs` with the
  five cases of contracts/api.md, built on `Notes/Notes.cs` and `NotesApiTests.cs`
- [x] T018 [US2] Model: `backend/src/VoxLib.Model/History/HistoryCursor.cs` (record, data-model §1);
  `ListAcrossBooksAsync(Guid accountId, DateTimeOffset since, HistoryCursor? before, int take,
  CancellationToken)` on `IListeningHistoryStore.cs`; `HistoryLimits.PageAcrossBooks = 50` in
  `HistoryLimits.cs`; `backend/src/VoxLib.Model/Notes/BookWithNotes.cs` (record);
  `ListBooksWithNotesAsync` and `ListForBooksAsync` on `INoteStore.cs`; `NoteLimits.BooksPerPage =
  20` in `NoteLimits.cs`. Doc comments say the order and the published-only rule
- [x] T019 [US2] Dal: implement the three queries in `backend/src/VoxLib.Dal/History/ListeningHistoryStore.cs`
  and `backend/src/VoxLib.Dal/Notes/BookNoteStore.cs`, joined to books in the published status (as
  the per-book reads decide it), ordered exactly as data-model §1 says, the cursor condition
  `EndedAt < c.EndedAt || (EndedAt == c.EndedAt && Id < c.Id)`; no migration
- [x] T020 [US2] Orchestrator: `ListHistoryAcrossBooksOutcome` and
  `ListeningHistory.ListAcrossBooksAsync(Listener, HistoryCursor?, CancellationToken)` in
  `backend/src/VoxLib.Orchestrator/History/ListeningHistory.cs`; `ListNotesAcrossBooksOutcome`,
  `NotesOfBook` and `BookNotes.ListAcrossBooksAsync(Listener, int page, CancellationToken)` in
  `backend/src/VoxLib.Orchestrator/Notes/BookNotes.cs`; each reads one more than a page to decide
  `Next` or `HasMore`, resolves books through `IBookRepository.FindByIdsAsync` and drops rows whose
  book did not come back
- [x] T021 [US2] Api: in `backend/src/VoxLib.Api/History/ListeningHistoryEndpoints.cs` a new group
  `/api/account/listening-history` (no `{bookSlug}`) with `GET` named `ListListeningHistoryAcrossBooks`,
  the signed-in policy, `NoStoreFilter`, the same rate-limit exemption as the per-book group;
  `HistoryCursorText` (encode and parse base64url `<ticks>:<id>`, a 400 problem `invalid-cursor`
  on anything else) beside it; response `ListeningHistoryAcrossBooks` in
  `History/Contracts/Responses/` with `items` (`bookSlug`, `event`), `books` (`BookDetail` through
  `BookEndpoints.ToDetail`), `next`. In `backend/src/VoxLib.Api/Notes/NotesEndpoints.cs` a group
  `/api/account/notes` with `GET` named `ListNotesAcrossBooks` (`page` 1-based, default 1, below 1
  a 400 validation problem) and `NotesAcrossBooks` in `Notes/Contracts/Responses/`. Make sure the
  new groups' routes do not shadow `/{bookSlug}` (a slug is never empty)
- [x] T022 [US2] Run `dotnet test backend/VoxLib.slnx --filter "FullyQualifiedName~AcrossBooks"`
  until green, then `dotnet format backend/VoxLib.slnx`. Then the query-plan check of
  quickstart.md against the development database; record the result in the pull request
- [x] T023 [US2] Regenerate `frontend/src/api/schema.d.ts` with `pnpm --filter frontend
  gen:api-types` (API running), then add `readAllHistory(cursor?: string)` to
  `frontend/src/api/history.ts` and `readAllNotes(page: number)` to `frontend/src/api/notes.ts`,
  each returning the module's existing `ListRead` shape (`signedOut` on 401, `failed` otherwise)

## Phase 4: User Story 2, history and notes across books: the views (Priority: P1)

**Goal**: «Моя бібліотека» has three views (FR-025 to FR-028). **Independent test**:
`library-views.spec.ts`.

- [x] T024 [US2] Write `frontend/tests/a11y/library-views.spec.ts` (fails first), signed in through
  `session-fixture.ts`, with history and notes seeded by the API (record events and create notes on
  two books through the same calls `listening-history.spec.ts` and `notes.spec.ts` use): the nav
  «Розділи бібліотеки» with «Книжки», «Історія», «Нотатки» and the current one `aria-current="page"`;
  `/library/history` lists both books newest first under «Сьогодні» with their titles, and
  following an entry lands on `/books/<slug>#chapter-<n>`; `/library/notes` shows two groups, the
  book with the latest change first, each `h2` link's name the title alone and the count heard as
  «, нотаток: N» (read with `heardText`), a moment link leading to its chapter; document titles
  of contracts/ui.md §11; the trail; signed out (fresh context) shows «Увійдіть, щоб побачити свою
  бібліотеку» whose «Увійти» carries `returnTo` the view; a routed 500 for each read shows the
  failed state and «Спробувати ще раз» reads again; an account with nothing shows the empty
  states; axe with no critical or serious finding and no unchecked contrast at 1440 and 390; no
  sideways scroll at 320; and, with both reads routed to a two-page answer (the first with `next`
  or `hasMore: true`), «Показати ще» appends the second page and focuses its first new entry, and is
  gone when nothing is left
- [x] T025 [US2] Routes in `frontend/src/routes.ts`: `route('library/history',
  'routes/library-history.tsx')` and `route('library/notes', 'routes/library-notes.tsx')` beside
  `library` (not prerendered: leave `frontend/scripts/catalogue-paths.mjs` alone). Trails in
  `frontend/src/catalogue/breadcrumbs.ts`: «Головна › Моя бібліотека › Історія» and «… › Нотатки»
- [x] T026 [US2] `LibraryNav` in `frontend/src/library/LibraryNav.tsx` and CSS in `catalogue.css`
  (contracts/ui.md §11): a `nav` «Розділи бібліотеки» of three `NavLink`s (`end` on `/library`)
  with `LibraryIcon`, `HistoryIcon`, `NoteIcon`; the segmented look (`--surface-sunk` track, the
  current one `--surface-raised` with `--heading` text, a `Highlight` outline under forced
  colours); render it under the `h1` in `frontend/src/routes/library.tsx`. Screens: `Panel021`,
  `LibraryNotes021`, `PhoneLibraryHistory021`
- [x] T027 [US2] History view: `frontend/src/history/AllHistory.tsx` and
  `frontend/src/routes/library-history.tsx` (R10, contracts/ui.md §11): the shared `h1` «Моя
  бібліотека» with the library's focus-on-arrival, `LibraryNav`, then the list read by
  `readAllHistory`; `groupByDay` and `entryParts`/`whenLine` from `history/text.ts` with each
  event's book from `books`; each entry a `--surface` row with a `--cover-thumb` cover
  (`aria-hidden`, empty `alt`), the title as the stretched link to `/books/<slug>#chapter-<n>`
  (lift nothing above it; the `BookCard` gotcha applies if a control is ever added), the entry text
  through `Separated` with the book's `lang`, and the time line; `isOtherDevice` as `HistoryTab`
  decides it. While the first read is `waiting`, 020's `ListRowsSkeleton({ count: 6, variant:
  'history' })` with `useWaiting(..., { announce: 'Завантажуємо історію…' })`; «Показати ще» a
  020 `PendingButton` («Завантажуємо…») that appends and focuses the first new entry. Empty,
  signed-out and failed states through `StatePanel` with the words of contracts/ui.md §11. A
  `signedOut` read calls `refresh()`. Screens: `Panel021`, `PhoneLibraryHistory021`, `States021`
- [x] T028 [US2] Notes view: `frontend/src/notes/AllNotes.tsx` and
  `frontend/src/routes/library-notes.tsx` (R10, contracts/ui.md §11): a `section` per book
  (`aria-labelledby` its `h2`), the `h2` a link to `/books/<slug>#notes` holding the title only,
  the `.count` badge `aria-hidden` and a visually hidden «, нотаток: N» outside the link (never an
  `aria-label`), a `--cover-thumb` cover; an `<ol>` of notes, each with its moment as a pill link
  to `/books/<slug>#chapter-<n>` worded by `placePieces` and `Separated` and the text; the
  skeleton, pending «Показати ще» (20 more books) and states as T027. In
  `frontend/src/notes/BookNotes.tsx` give the section `id="notes"` and `tabIndex={-1}`. Screen:
  `LibraryNotes021`
- [x] T029 [US2] Document titles and `meta` for both routes (contracts/ui.md §11, read `loaderData`
  never `data` per the gotcha), then run `library-views.spec.ts` and `library.spec.ts` until green

## Phase 5: User Story 1, the avatar opens the person's own corner (Priority: P1)

**Goal**: FR-020 to FR-024. **Independent test**: `account-panel.spec.ts` and the updated
`signed-in.spec.ts` and `nav-drawer.spec.ts`.

- [x] T030 [US1] Write `frontend/tests/a11y/account-panel.spec.ts` (fails first): at 1440 and at
  1024 by 768, the avatar shows `initialsOf(<the fixture's address>)`; the panel's tab order is «Моя бібліотека», «Історія прослуховування», «Мої
  нотатки», «Написати нам», «Вийти»; on `/library/history` «Історія прослуховування» is
  `aria-current="page"` and «Моя бібліотека» is not; the whole panel's box is inside the viewport
  at 1024 by 768; a 60-character address wraps inside the panel and nothing scrolls sideways at
  320; with the window 500px tall the panel scrolls inside itself; «Вийти»'s colour equals `--text`;
  following each quick link closes the panel and lands on its view; from a book page, the library,
  the history and the notes are each reached in two presses at 1440 (avatar, item) and three at 390
  («Меню», item, counted as presses) (SC-003); axe with the panel open, with
  `signed-in.spec.ts`'s `elmPartiallyObscuring` allowance and the panel's pairs measured from
  computed style as that spec does
- [x] T031 [US1] `AccountLinks` (R7) in `frontend/src/account/AccountLinks.tsx` and CSS in
  `shell.css`: a `<ul>` of «Моя бібліотека» (`NavLink` to `/library`, `end`, `.account-links__primary`,
  full width, `LibraryIcon`), «Історія прослуховування» (`/library/history`, `HistoryIcon`), «Мої
  нотатки» (`/library/notes`, `NoteIcon`) as `.account-links__row`s; current: `--badge-listen` fill,
  `--badge-listen-text`, a 3px inline-start bar in `--action`; prop `onFollow(to)`
- [x] T032 [US1] `SessionMenu` (R7, contracts/ui.md §9) in `frontend/src/components/SessionMenu.tsx`:
  the avatar's letters become `initialsOf(session.email)` (name, size and slot unchanged); inside
  the existing `.session-menu__panel` (keep `id`, `hidden={!open}`, `inert={!open}` and every
  listener) render `.session-menu__who` (avatar copy `aria-hidden`, «Ви увійшли як», the address),
  `AccountLinks` with `onFollow` doing what today's «Моя бібліотека» link does (close; focus the
  avatar when the target is the open page), a rule, «Написати нам» (`MailIcon`, `Link` to
  `/feedback`, closes the panel), a rule, the existing sign-out form whose button becomes a row
  with `SignOutIcon`. Remove the «Ви вийшли» `StatusRegion` (lines 224 to 226) and the state that
  feeds it: US6 replaces it. CSS in `shell.css`: `--avatar-panel` wide, `max-width: calc(100vw -
  2 * var(--space-4))`, `max-height` the viewport less the banner and `--space-4`, `overflow-y:
  auto`, `overflow-wrap: anywhere` on the address. Screen: `Panel021`
- [x] T033 [US1] Update `frontend/tests/a11y/signed-in.spec.ts` for the new panel (its order, its
  names, the removed «Ви вийшли» region now asserted by US6's spec) and `motion.spec.ts`'s «fades
  in, and is out of reach at once while it fades out»: tab out by pressing Tab until focus is
  outside `.session-menu__panel`, at most six presses, instead of a fixed three (R16). Change
  selectors and wording only
- [x] T034 [US1] `NavDrawer` (R7, contracts/ui.md §10) in `frontend/src/components/NavDrawer.tsx`:
  move `.nav-drawer__account` directly under `.nav-drawer__top`; signed in, the who row with the
  avatar copy (`initialsOf`) and the address, then `AccountLinks` with `onFollow={follow}`; signed
  out, «Увійдіть, щоб слухати книжки й зберігати, де ви зупинилися.», `Увійти` primary,
  `Створити обліковий запис`; remove the `/library` `DrawerLink` (lines 234 to 238); move the
  sign-out form to a new `.nav-drawer__end` after the «more» list, as a row with `SignOutIcon`.
  Keep `useLeaving()`, `follow`, focus return, the width watcher and the form's one-request guard.
  In `frontend/src/components/MenuButton.tsx` remove the «Ви вийшли» region (lines 65 to 69) and
  its state. CSS in `shell.css`: the account card (`--surface`, `--border-structural`,
  `--radius-lg`), `.nav-drawer__end` (`margin-top: auto`, a rule above). Screens: `PhoneMenu021`,
  `PhoneMenuOut021`
- [x] T035 [US1] Update `frontend/tests/a11y/nav-drawer.spec.ts` for the new order (account card
  first, «Вийти» last) and assert «Моя бібліотека» is no longer among the sections; run
  `account-panel`, `signed-in`, `nav-drawer`, `motion` and `shell` specs until green

## Phase 6: User Story 3, sign in and create an account (Priority: P1)

**Goal**: FR-001 to FR-015. **Independent test**: `password-field.spec.ts` and the updated
`account-sign-in` and `account-register` specs.

- [x] T036 [US3] Write `frontend/tests/a11y/password-field.spec.ts` (fails first) on `/register`
  and `/reset-password?account=<guid>&token=x`: «Показати пароль» follows the field in tab order,
  pressing it shows the text and sets `aria-pressed="true"` with focus kept on it; the rule reads
  «ще 12 символів» before typing and «ще 4 символи» after eight characters, and is met at twelve
  Cyrillic letters; the field's `aria-describedby` holds the error id first, then the hint, then
  the rule; leaving the address as `a@` shows the reason under it, typing a valid one removes it
  at once; leaving a short password names it on these two screens and never on `/sign-in`;
  submitting with a rejected field sends nothing (count requests to `/api/account`) and focuses
  it; the password is hidden again after a submit. Use no sign-in (no rate limit spent)
- [x] T037 [US3] Sign-in (contracts/ui.md §4) in `frontend/src/routes/sign-in.tsx`:
  `AccountScreen`, the intro chosen by `reason` and `returnTo`, `FormMessage` holding every
  form-level failure with «Надіслати лист ще раз» inside it, `FormField` with `reveal` for the
  password, «Забули пароль?» under it at the end side, the 020 `PendingButton` «Увійти» full width,
  the `after` block with «Створити обліковий запис» (carrying `returnTo`); checks on leave for the
  address only; the signed-in outcome (R5): while the session is `loading` show the form, switch to
  `Outcome` mark `info` only if the session says `signedIn` before anything was typed; «Увійти з
  іншою адресою» shows the form and focuses the address. Screens: `SignIn021`, `PhoneSignIn021`
- [x] T038 [US3] Registration and check mail (contracts/ui.md §5) in
  `frontend/src/routes/register.tsx`: `AccountScreen` with the aside, `FormMessage`, the address
  with checks on leave, the password with `reveal` and `PasswordRule`, the `PendingButton`; the
  sent state as `Outcome` mark `mail` with the «Лист не надійшов?» block, one resend, «Змінити
  адресу» back to the form (address kept, password empty, focus on the address); the signed-in
  outcome as T037. Screens: `Register021`, `PhoneRegister021`, `CheckMail021`
- [x] T039 [US3] Update `account-sign-in.spec.ts` and `account-register.spec.ts` for the new words
  and structure (the failure now inside the box, the button full width, «Змінити адресу»); add a
  test for `?reason=expired` and `?returnTo=/library` intro lines and one for the signed-in
  outcome (stored state, no form sign-in). Run them with `password-field.spec.ts` until green

## Phase 7: User Story 4, confirm the address and get back in (Priority: P1)

**Goal**: FR-016 to FR-019. **Independent test**: the updated `account-confirm` and
`account-recover` specs.

- [x] T040 [US4] Confirmation (contracts/ui.md §6, R6) in `frontend/src/routes/confirm.tsx`: a
  missing or non-GUID `account` or a missing `token` is `incomplete` with no request; every phase
  in `AccountScreen` with `Outcome` by the table; the progress ring for `working`; the resend form
  with `FormField` and a `PendingButton`; «Спробувати ще раз» on `unavailable` bumps an `attempt`
  counter the confirming effect depends on; «Повернутися до каталогу» under each; problem texts in
  an alert region, the others polite, focus to the `h1` on each change (`useFocusOnChange`).
  Screen: `Confirm021`
- [x] T041 [US4] Forgot and new password (contracts/ui.md §7) in
  `frontend/src/routes/forgot-password.tsx` and `frontend/src/routes/reset-password.tsx`:
  `AccountScreen`, `FormMessage`, the sent state as `Outcome` mark `mail` with one resend; the new
  password with `reveal`, `PasswordRule` and checks on leave; `incomplete` without a request; the
  outcomes «Пароль змінено» and «Посилання більше не дійсне» / «Посилання неповне». Screen:
  `Recover021`
- [x] T042 [US4] Update `account-confirm.spec.ts` and `account-recover.spec.ts` for the new words;
  add `incomplete` (no request made, read from `page.on('request')`) and the retry on
  `unavailable` (route the confirm call to fail once, then pass). Run until green

## Phase 8: User Story 5, write to us (Priority: P2)

**Goal**: FR-029 to FR-033. **Independent test**: the updated `feedback` specs.

- [x] T043 [US5] Update `frontend/tests/unit/feedbackDraft.test.ts` for `KINDS` labels «Ідея»,
  «Побажання», «Скарга» and their `description`s (fails first), then change `KINDS` in
  `frontend/src/feedback/draft.ts` (data-model's table). `WIRE_KIND`, URL tokens, fields and limits
  unchanged
- [x] T044 [US5] Feedback form (contracts/ui.md §12, R11) in `frontend/src/routes/feedback.tsx` and
  `frontend/src/styles/feedback.css`: the card at `--feedback-card` (an `AccountScreen` variant or a
  `.feedback-screen` with the same rules), the intro of §12; the fieldset «Про що ви пишете?» with
  `aria-describedby` the description line; each `label.feedback__option` a pill over its native
  radio (`--target-min` tall, inline padding `--space-3`, `--space-2` before the check, gap
  `--space-2`; checked by `:has(:checked)`: `--action` fill, `--on-action` text, `CheckIcon`;
  `:focus-visible` ring on the label via `:has(:focus-visible)`; forced colours: checked drawn
  `Highlight`); the book request's title label «Яку книжку ви хочете почути?»; the `PendingButton`
  full width below 40em. In `frontend/src/styles/base.css` add `label.feedback__option` to 019's
  `:where(button, a, summary, label.chip, [role='tab'])` list (R16), nothing else. Screens:
  `Feedback021`, `PhoneFeedback021`
- [x] T045 [US5] Sent state (FR-032) in `feedback.tsx`: `Outcome` mark `success`, `h1` «Дякуємо!
  Повідомлення надіслано» focused, the kind's sentence («Ми отримали вашу ідею.», «Ми записали ваше
  побажання: „<назва>“.», «Ми отримали вашу скаргу й розберемося.»), today's reply sentence, primary
  «Написати ще одне повідомлення», secondary «Повернутися до каталогу», inside the existing
  `StatusRegion` as today. Screen: `PhoneFeedbackSent021`
- [x] T046 [US5] Update `feedback.spec.ts` and `feedback-entry.spec.ts` (labels, sentences); add:
  arrow keys move the choice and the description changes; at 360 the three chips share one top and
  at 320 they wrap without truncation (compare `scrollWidth` and `clientWidth` of each label);
  `?kind=book&title=…` still opens «Побажання» with the title filled. Run the three feedback specs
  until green

## Phase 9: User Story 6, the site says when the session changed (Priority: P2)

**Goal**: FR-034 to FR-036. **Independent test**: `site-message.spec.ts`.

- [x] T047 [US6] Write `frontend/tests/a11y/site-message.spec.ts` (fails first), each test with its
  own session (`freshSession`): sign out from the panel at 1440 and from the drawer at 390 shows
  one `.toast--session` card «Ви вийшли з облікового запису.» (its `.toast__title`), inside the
  polite toast region (`section[aria-live="polite"]` named «Сповіщення», as `player-close.spec.ts`
  asserts it), with an icon, «Увійти знову» as a link to `/sign-in` and «Сховати повідомлення»;
  it is still there after two minutes (`page.clock`, moved a minute at a time, as
  `player-close.spec.ts` does: no timer); deleting the session cookie and then pressing «Зберегти»
  on a book shows «Сеанс завершився. Увійдіть знову, щоб продовжити.» whose «Увійти» carries
  `returnTo` the book and `reason=expired`, and no saved-book toast stands beside it (one
  `[data-sonner-toast]` without `data-removed="true"`); with a book in the bar the card's bottom is
  above the bar's top; never two at once: close a book, then end the session, and only the session
  toast remains; end the session with the player still up, then close the book, and only the
  closing toast remains; Escape, «Сховати повідомлення», following a link and signing in each
  remove it, and after Escape or «Сховати повідомлення» focus is on the main `h1`, also when the
  toast was entered by Tab from the last footer link and by Alt+T (the four cases
  `player-close.spec.ts` runs for the closing toast); no toast on a first visit that finds nobody
  signed in. Motion: with `reducedMotion: 'no-preference'` the live card's `transitionDuration` is
  not `0s`, under the suite's default it is `0s` with no animation (as `player-close.spec.ts`'s
  «appears without motion when motion is reduced»). Axe once the card's `opacity` is 1, with the
  `elmPartiallyObscured` allowance for `.toast--session` nodes only and its pair measured from
  computed style, as `player-close.spec.ts` does for the closing toast
- [x] T048 [US6] Session notice (R9, data-model §2) in `frontend/src/account/SessionProvider.tsx`:
  `notice`, `dismissNotice`, `refresh({ cause })` with the transition table; in
  `frontend/src/account/useSignOut.ts` pass `cause: 'signOut'`. No timer and no new request
- [x] T049 [US6] `SiteMessage` in `frontend/src/components/SiteMessage.tsx`, rendered in
  `frontend/src/root.tsx` right after `<Notifications />`; it renders nothing and shows the notice
  as a toast (R9, contracts/ui.md §13) with the closing toast's options: `toast(text, options)`
  with an `id` of `session-` and the time (one per message), `duration: Infinity`, `closeButton:
  true`, the icon (`SignOutIcon` or `ClockIcon` at 20px with `player__icon`), `classNames: { toast:
  'toast--session' }`, as `action` a `<Link className="toast__link">` with the words and address of
  contracts/ui.md §13, and `onDismiss`. For `expired` it first dismisses the
  saved-book toast (`toast.dismiss('saved-book')`). When `notice` becomes `null` it dismisses its
  own toast, marking that dismissal so `onDismiss` tells it from the × (as `endClosingToast` in
  `Player.tsx` does). The × and Escape inside `.toast--session` (a document `keydown` listener while
  a notice stands, as `Player`'s for `.toast--closing`) call `dismissNotice()` and then
  `focusMainHeading()`. A change of `location.key` after the notice appeared calls `dismissNotice()`
  (compare the key held when it appeared, so a read failing during a navigation keeps its message).
  While a notice stands, `useKeepClearOfToast(true, '.toast--session')`. Screen: `Messages021`
- [x] T050 [US6] In `frontend/src/player/Player.tsx`: drop the closing notice when a session notice
  appears (beside the rule for a book that starts again, which already ends the closing toast
  through the `notice` effect), and in `closeBook` call `dismissNotice()` before `showClosingToast`
  when a session notice stands (spec FR-036). In `frontend/src/styles/toast.css` add the two
  `.toast--session` rules of R9 (the content's basis `14rem`, the link's `margin-inline-start:
  auto`) so the link and the × wrap together; the card, the link and the close button are
  otherwise drawn as they are (no new motion, R16). Screen: `Messages021` (the phone)
- [x] T051 [US6] Update the tests that read the old «Ви вийшли» regions: `account-sign-out.spec.ts`
  (the toast replaces the banner's region), `nav-drawer.spec.ts` (about lines 394 and 411,
  `getByRole('status')` filtered by «Ви вийшли» becomes the `.toast--session` card) and
  `library.spec.ts` (about line 449, the sentence was inside the «Обліковий запис» navigation;
  it is now the toast's). Run `site-message`, `account-sign-out`, `nav-drawer`, `library`,
  `player-close`, `save-toggle` and `motion` specs until green

## Phase 10: User Story 7, every small surface at the same quality (Priority: P3)

**Goal**: FR-037 to FR-039 and research R12. **Independent test**: `error-page.spec.ts` and the
updated `addresses`, `library`, `search`, `catalogue` specs.

- [x] T052 [US7] Write `frontend/tests/a11y/error-page.spec.ts` (fails first): a route made to throw
  with no product code, by `page.route` answering the dev server's request for one route module
  (`**/src/routes/about.tsx*`) with a module whose default export throws while rendering, then
  navigating to `/about` inside the site, shows the banner, the footer, `h1` «Щось
  пішло не так», «Оновити сторінку», «На головну» and «Повідомити про помилку» leading to
  `/feedback?kind=bug&page=…`; axe clean; and `/no-such-page` shows the 404 of contracts/ui.md §14
  with the numeral `aria-hidden` inside an `<svg>`
- [x] T053 [US7] Error page (R13): `frontend/src/routes/page.tsx` (a pathless layout rendering
  `<Outlet />`, exporting `ErrorBoundary` that renders `NotFound` for a 404 response and
  `RouteError` otherwise); wrap every route in
  `frontend/src/routes.ts` in `layout('routes/page.tsx', [...])`, the catch-all included;
  `frontend/src/components/RouteError.tsx` (a `StatePanel` mark `problem`, `titleLevel` 1, the words
  of §14, «Оновити сторінку» calling `location.reload()`, `reportBugHref(pathname)`); a bare
  `ErrorBoundary` in `frontend/src/root.tsx` with plain HTML and the same words. Check the
  prerender still emits every page (`pnpm build`, compare the list of emitted documents with
  before) and that `useMatches` users ignore the new match. Screen: `States021` (1)
- [x] T054 [US7] Not found (FR-037) in `frontend/src/routes/not-found.tsx`: the inline SVG «404»
  (`aria-hidden`, `<text>` in `--font-display`, `--action` fill, `--text-numeral`), `h1` «<what> не знайдено», «Можливо, посилання застаріло або
  сторінку перенесли.», primary «До каталогу» (`CatalogueIcon`), secondary «На головну», then
  today's `SearchSuggestions` (each suggestion a secondary pill). `book.tsx` and `author.tsx` keep
  passing `what`. Screen: `NotFound021`
- [x] T055 [US7] The states of research R12 through `StatePanel`, words unchanged except the titles
  of contracts/ui.md §14: `routes/catalogue.tsx` (error, page that does not exist, empty),
  `routes/book.tsx`, `routes/authors.tsx`, `routes/author.tsx`, `routes/search.tsx` (error, page
  that does not exist, no results with «Переглянути каталог» and «Попросіть її додати»),
  `routes/library.tsx` (signed out with mark `account`, «Увійти» to `/sign-in?returnTo=/library`
  and «Створити обліковий запис»; section empty; error). Retry buttons stay buttons. Screen:
  `States021`
- [x] T056 [US7] Update `addresses.spec.ts`, `library.spec.ts`, `search.spec.ts`,
  `catalogue.spec.ts`, `authors.spec.ts` and `book.spec.ts` for changed titles and structure only;
  run them with `error-page.spec.ts` until green

## Phase 11: Polish and cross-cutting

- [x] T057 [P] `frontend/tests/a11y/pages.ts`: add every new screen state to `PAGES_IN_SCOPE`
  (`/library/history`, `/library/notes`, the check-mail outcome, each confirmation outcome that can
  be reached without mail, the 404) so `contrast.spec.ts`, `high-contrast.spec.ts`, `target-size.spec.ts` and
  `typography.spec.ts` cover them; in `frontend/tests/a11y/page-column.spec.ts` add a describe that
  opens each of the account, feedback, library view and 404 entries at 320 by 640 and asserts
  `document.documentElement.scrollWidth <= clientWidth` (FR-041, SC-006); run those specs
- [x] T058 [P] Forced colours and more contrast (FR-043): in `high-contrast.spec.ts` add the checked
  chip, the current panel row, the met rule and the session toast (`.toast--session`, its edge
  `CanvasText` as `toast.css` draws every toast) under `forced-colors: active` (each drawn with a
  system colour edge or fill) and `prefers-contrast: more`
- [x] T059 Screenshots, and look at each one (the owner wants every page looked at). With motion
  off, take full-page screenshots at 1440, 1024 and 390 of: `/sign-in` (plain, with
  `?reason=expired`, with the not-confirmed box), `/register` (empty, with an address error and the
  rule unmet, after submit), `/confirm` (each of the six outcomes, by routed responses),
  `/forgot-password` (form, sent), `/reset-password` (form with rule met, changed, not valid,
  incomplete), `/feedback` (each kind chosen, sent), `/library`, `/library/history`,
  `/library/notes` (signed in with entries, empty, signed out, failed), the avatar panel open on
  each library view, the drawer at 390 signed in and signed out, the two session toasts (with and
  without the bar, and at the top with the expanded view open at 1440), `/no-such-page`, the error page, the catalogue, search with no results and a
  book page (to see nothing else moved). Compare each with its canvas screen and contracts/ui.md;
  check the banner, the footer, the column's edges, wrapping, overlaps, the 44px targets and that
  nothing scrolls sideways at 320. Fix every difference, then take them again. Keep the images out
  of the repository
- [x] T060 [P] `CLAUDE.md` Gotchas, only what this feature taught: one entry for "the session
  notice is derived from `refresh()`'s transition, so a new personal read that gets a 401 only has
  to call `refresh()`; the session messages are toasts shown by `SiteMessage` with the closing
  toast's options (`showClosingToast`), so a change to one is a change to both, and they never
  stand together"; one for "every route sits under the pathless
  `routes/page.tsx`, whose `ErrorBoundary` keeps the shell; a root `ErrorBoundary` would replace
  it". Run `pnpm exec prettier --write CLAUDE.md`
- [x] T061 Full checks: `dotnet format backend/VoxLib.slnx --verify-no-changes`, `dotnet test
  backend/VoxLib.slnx`, `pnpm format:check && pnpm lint && pnpm build`, `pnpm --filter frontend
  test:unit`, then `pnpm --filter frontend test:a11y` once with the API restarted before it: green
  apart from the baseline of T002 (SC-008)

## Phase 12: Review fixes

**Goal**: the eight findings of the code review of 021, each with the test it names.

- [X] R001 [medium] `frontend/src/components/useKeepClearOfToast.ts:55-61`, used by
  `frontend/src/components/SiteMessage.tsx:142`. The session toast can stand over a page whose
  player bar is showing (site-message.spec.ts "with a book in the bar the message stands above the
  bar" proves they coexist). While a book is in the bar, `useKeepContentAboveTheBar`
  (`frontend/src/player/Player.tsx:843-879`) owns `body.style.paddingBottom` and
  `documentElement.style.scrollPaddingBottom`. When the session toast goes (×, Escape, a new
  address, sign-in), this hook's cleanup writes `''` to both, and the bar's hook only writes them
  again on a resize of the bar or of the window. So after the message is dismissed, the end of the
  page (the footer and its links) sits under the fixed bar and a focused element can be scrolled
  beneath it (WCAG 2.4.11), until the window is resized. Before 021 the hook ran only when
  `book === null`, so the two never met. Fix: in the cleanup of `useKeepClearOfToast`, after
  resetting the two styles, call `window.dispatchEvent(new Event('resize'))` so the bar's own
  listener writes its room back at once; and in `update()`, when `card === null`, return without
  writing (so a toast that has not mounted yet does not clear the bar's room either). Test: in
  `site-message.spec.ts`, extend the "with a book in the bar" test: dismiss the message with
  «Сховати повідомлення», then assert `document.body.style.paddingBottom` is not `''` and that
  the footer's last link, scrolled into view, ends above the bar's top.

- [X] R002 [medium] `frontend/src/history/AllHistory.tsx:69-75` and
  `frontend/src/notes/AllNotes.tsx:50-55`. «Спробувати ще раз» unmounts the failed panel (its
  button had focus) and focus is given back to the `h1` only when the new read ends in `ready`. A
  retry that fails again re-renders the failed panel with focus left on the body, so the keyboard
  user starts again from the top of the document (SC-002: focus never left on the page body;
  contracts/ui.md section 11: focus to the `h1` after). `routes/library.tsx:146-149` calls
  `onRetried()` whatever the retried read came to, so the two new views differ from the view they
  copy. Fix: in both effects, change the condition to
  `retried.current && paged.status !== 'loading'` (ready, failed or signedOut), reset
  `retried.current` and call `onRetried()`. Test: in `library-views.spec.ts`, add to the failed
  read loop a case where the route fails twice: press «Спробувати ще раз», wait for the failed
  heading again, assert the `h1` «Моя бібліотека» is focused.

- [X] R003 [low] `backend/src/VoxLib.Api/Notes/NotesEndpoints.cs:48` with
  `backend/src/VoxLib.Orchestrator/Notes/BookNotes.cs:146`. Only `page < 1` is refused, and
  `(page - 1) * NoteLimits.BooksPerPage` is unchecked `int` arithmetic: any page above 107374183
  overflows (`page=2147483647` gives a skip of -40), so PostgreSQL refuses a negative `OFFSET` and
  the request is a 500 instead of the contract's "a page past the end is 200 with `items: []`".
  Fix: in the endpoint, treat `page > int.MaxValue / NoteLimits.BooksPerPage` as past the end and
  return `200` with `new NotesAcrossBooksResponse([], false)` without calling the orchestrator (or
  refuse it with the same validation problem as `page < 1`; pick one and write it into
  contracts/api.md). Test: in `NotesAcrossBooksTests.cs`, `?page=2147483647` answers 200 with no
  items and `hasMore: false` (or 400, matching the choice). The catalogue's `PageRequest.Skip`
  has the same arithmetic; it predates 021, so leave it and mention it in tasks.md (it is still unfixed: `PageRequest.Skip`, 004).

- [X] R004 [low] `frontend/src/notes/AllNotes.tsx:40` and `:99`. The notes across books are paged
  by offset over an order that changes whenever a note is written or edited (`LatestChange`). A
  note changed on another device or tab between page 1 and «Показати ще» moves its book to the
  front, so page 2 starts one book early and repeats the last book of page 1: the same section is
  drawn twice and React sees two children with the key `group.book.slug`. Fix: when flattening
  `paged.pages`, keep only the first group for each `book.slug` (a `Set` of seen slugs), and
  compute `focusFrom` against that deduplicated list. A book that moved to the front is then not
  shown until the next visit, which matches the view being a snapshot (usePagedRead's comment);
  say so in the component's doc comment. Test: in the notes «Показати ще» spec, make the routed
  page 2 repeat one group of page 1 and assert `.library-book` counts it once.

- [X] R005 [low] `frontend/src/routes/sign-in.tsx:74`, `frontend/src/routes/register.tsx:76`,
  `frontend/src/routes/reset-password.tsx:59`. `fields.hide()` runs only inside `action.run`,
  after `fields.validate()` has passed. A submit that the page refuses (empty or malformed address,
  short password) returns early with the password still shown as text, while focus moves to the
  first rejected field. FR-005 says the password is hidden again whenever the form is submitted,
  and data-model section 2 says `revealed` is false "at the start of every submit". Fix: in each of
  the three `submit` functions call `fields.hide()` as the first statement after
  `event.preventDefault()` (it can stay inside `action.run` too, or be removed from there). Test:
  in `password-field.spec.ts` "registration": fill a valid password, press «Показати пароль», type
  `not-an-address` in the address, submit, assert the password field's `type` is `password` and
  the reveal button's `aria-pressed` is `false`.

- [X] R006 [low] `frontend/src/routes/library.tsx:203-215` (`Nothing`) with
  `frontend/src/components/StatePanel.tsx:62`. Each section of «Книжки» is an `h2`
  («Продовжити слухати», «Збережені»), and its empty state is now a `StatePanel` whose title is
  also an `h2` («Поки порожньо»), so the outline reads four sibling sections instead of two with
  a state under each; a screen reader's heading list offers «Поки порожньо» twice as if it were a
  section of the library. `ContinueListening` and `BookList` in the same sections are already
  given `headingLevel={3}` for this reason. Fix: widen `titleLevel` in `StatePanel` to
  `1 | 2 | 3` (render `h3` for 3), pass `titleLevel={3}` from `Nothing`, and update
  `library.spec.ts` so the `h2` list is `[STARTED, SAVED]` again and the two «Поки порожньо» are
  asserted as level 3.

- [X] R007 [low] `frontend/src/routes/forgot-password.tsx:100-106`. «Надіслати ще раз» in the sent
  state (new in 021, FR-018) ignores a failed answer: on a network failure or a 429 the button
  simply returns to idle and nothing is said, so the person cannot tell whether a second letter
  went. Fix: keep a `resendFailure` state; when `again` is defined and not `ok`, set it to
  `again.reason === 'tooManyAttempts' ? again.detail : 'Не вдалося надіслати лист ще раз. Перевірте з’єднання та спробуйте ще раз.'`
  and render it as a `<p>` inside a `StatusRegion tone="alert"` in the outcome's text, under the
  existing sentence; clear it at the start of the next press. Test: in
  `account-recover.spec.ts`, route the second `recovery-requests` POST to a 500 and assert the
  alert sentence and that «Надіслати ще раз» is still offered.

- [X] R008 [low] `frontend/src/components/SessionMenu.tsx:251-264`. FR-021: "The item for the page
  that is open MUST be marked current." The panel's three places are `NavLink`s with
  `aria-current="page"`, but «Написати нам» is a plain `Link`, so on `/feedback` no item is
  marked current although the panel lists that page. tasks.md T032 does not record this as a
  choice. Fix: make it a `NavLink` (it then carries `aria-current="page"` on `/feedback`) and give
  `.session-menu__row[aria-current='page']` in `shell.css` the same current look as
  `.account-links__row[aria-current='page']` (fill, text colour and the inline-start bar, also
  under forced colours). Test: in `account-panel.spec.ts` "marks the page it is on", open the
  panel on `/feedback` and assert «Написати нам» has `aria-current="page"` and no other item does.

---

## Dependencies

- Phase 1 before Phase 2; Phase 2 (T003 to T015) before every story.
- US2's API (T016 to T023) before US2's views (T024 to T029); the views before US1's quick links
  are tested (T030 needs `/library/history`).
- US1 (T030 to T035) after T029.
- US3 (T036 to T039) and US4 (T040 to T042) depend only on Phase 2; US4's resend uses T007 and
  T012 as US3 does.
- US5 (T043 to T046) depends only on Phase 2 (T008, T012).
- US6 (T047 to T051) after US1: it replaces the «Ви вийшли» regions US1 removes, and its tests sign
  out from the new panel and drawer.
- US7 (T052 to T056) depends only on Phase 2 (T013).
- Polish after every story.

## Parallel opportunities

- T003, T004, T005, T006 (different files); T010 to T014 once T007 is done.
- T016 with T017.
- Within a story, a test file and an unrelated route can be written side by side, but one agent
  doing them in order is the plan.
- T057, T058, T060.

## Implementation strategy

One Sonnet implementation agent, high effort, for the whole feature in this order, with the full
suite once at the end (T061); two if the work is split, one for Phases 1 to 5 (foundation, the API
and the library views, the panel and drawer) and one for Phases 6 to 11, the second starting from
the first's merged branch. The panel, the drawer and the views (US1 and US2) are the owner's
headline; with Phase 2 they ship on their own if time runs short, and US3 to US7 continue on the
same branch.
