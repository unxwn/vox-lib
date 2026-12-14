# Tasks: Loading Without Jumps

**Input**: spec.md (with the clarifications of 2026-12-11), plan.md, research.md (R1 to R15),
data-model.md, contracts/loading.md, quickstart.md, and the design screens in `.design/020/`
(published by the owner on the canvas page «Завантаження (020)»).

**Format**: `- [ ] T### [P?] [Story] Description with file path`. [P] means it can run in parallel
with the other [P] tasks of its phase (different files, no unfinished dependency). Tests are written
before the code they test and must be seen to fail first.

**Order**: Phase 1, Phase 2, then US1 to US5, then Polish. Phase 2 blocks every story. The stories
are independent of each other apart from shared stylesheets (`loading.css`, `catalogue.css`), so one
agent does them in this order.

**This feature starts after 018 and 019 are merged.** Every path below is as it is on
`feature/motion` at `76a3ddd` (019 built, its page cross-fade dropped, 018's round 2 under it:
toasts, header pills, the player's cluster; spec Clarifications, the alignment session). Before T001, rebase onto `main` with both
in it. Where a task names a class or a component, it means the
element that plays that role after 018 and 019: re-read the file and apply the task there. Never
undo a decision of 018 (layout, content, focus targets) or of 019 (motions, the off switch).

**Rules for every task**: read CLAUDE.md's Gotchas before touching a stylesheet, the player or a
Playwright spec. No colour literal, duration or easing outside `frontend/src/styles/tokens.css`;
every `var()` names a token (`check-design-tokens.mjs`). No em dashes or double hyphens in prose or
comments. Comments say why, not what, and cite the spec as `020 FR-0xx` and research as `020 R<n>`.
Run a subset of specs with `pnpm --filter frontend exec playwright test <files>`, never
`test:a11y -- <files>`. After a stylesheet change, restart `pnpm dev` before a Playwright run (the
`critical.css` cache): kill by PID, check ports 5080 and 5173 are free, start detached (`setsid
nohup pnpm dev > /tmp/dev.log 2>&1 < /dev/null &`), wait for `curl -s localhost:5080/health`, then one
visit to `http://localhost:5173/`. The account rate limit is 100 requests per 15 minutes: restart
the API between full suite runs. The suite runs with `reducedMotion: 'reduce'` (019); only the
describes this file names opt into `'no-preference'`. Never use `page.clock` to test the 300 and 500
ms rules: measure real time inside the page with `performance.now()`.

**Timing in tests.** A place's wait "begins" when its heading or its panel is in the DOM (the
library's `h1`, a tab's panel, the search page's `h1`), at the click for the bar and a pending button.
Record instants in the page: an init script with a `MutationObserver` on `document` that pushes `{
what, at: performance.now() }` to `window.__waits` when a `.skeleton`, `.nav-progress` or
`[data-pending]` element is added or removed, and a capture-phase `click` listener that pushes the
click. Assert from those numbers, not from Node's clock.

## Phase 1: Setup

- [x] T001 Read `CLAUDE.md` (Gotchas in full), `.specify/memory/constitution.md`, and in
      `specs/020-loading-states/`: spec.md, research.md, data-model.md, contracts/loading.md; open each
      screen in `.design/020/` (or the canvas page «Завантаження (020)»). Read `specs/019-motion/data-model.md`
      sections 1 and 2 and check every 019 token this feature uses exists in
      `frontend/src/styles/tokens.css` with that name (`--duration-*`, `--ease-enter`, `--ease-exit`,
      the off-switch rule, `MOTION_OFF_QUERY` in `frontend/src/motion/motion.ts`); where 019 named one
      differently, use 019's name everywhere below. Read whole: `frontend/src/root.tsx`,
      `frontend/src/components/{SiteHeader,SessionMenu,SiteFooter,BookHero,ListenControl,BookProgress,ChapterList,CoverArt,CoverFrame,SearchSuggestions}.tsx`,
      `frontend/src/library/{SaveToggle,HomeContinue}.tsx`, `frontend/src/routes/{library,catalogue,catalogue-page,search,book,author}.tsx`,
      `frontend/src/history/{HistoryTab,BookHistory,ClearHistory}.tsx`,
      `frontend/src/notes/{NotesTab,BookNotes,NoteSheet,NoteList}.tsx`, the three `<img>` in
      `frontend/src/player/Player.tsx`, `frontend/src/components/StatusRegion.tsx`,
      `frontend/src/components/Notifications.tsx` (018 round 2's toasts, mounted after the footer),
      `frontend/tests/a11y/{support,pages,session-fixture,library-fixture}.ts`
- [x] T002 Baseline: `pnpm lint`, `pnpm --filter frontend test:unit`, and `pnpm --filter frontend
exec playwright test tests/a11y/book.spec.ts tests/a11y/book-progress.spec.ts
tests/a11y/listening-position.spec.ts tests/a11y/library.spec.ts tests/a11y/feedback.spec.ts
tests/a11y/catalogue.spec.ts tests/a11y/search.spec.ts tests/a11y/notes.spec.ts
tests/a11y/listening-history.spec.ts tests/a11y/account-sign-in.spec.ts tests/a11y/contrast.spec.ts`;
      note any failure that exists before this feature (docs/BACKLOG.md lists known flaky ones), so it
      is not mistaken for a regression later
  - Baseline (2026-12-11): lint and 305 unit tests green; of the 200 browser tests 193 passed, 1 failed
    and 6 did not run. The failure exists before this feature: `listening-history.spec.ts:296` ("the sleep
    timer's stop is «Таймер сну зупинив», and not also a pause") reads the link name «Слухали: Вступ, 0:00 до
    0:08» where it expects another.

---

## Phase 2: Foundational

**Purpose**: tokens, the timeline, the hook, the announcer, the shared stylesheet and the test
helpers. Blocks every story.

- [x] T003 In `frontend/src/styles/tokens.css`, inside 019's Motion block, add `--duration-reveal:
200ms`, `--duration-shimmer: 1600ms`, `--duration-spin: 900ms`, `--duration-progress: 8s`,
      `--duration-progress-end: 200ms` and `--ease-linear: linear` (data-model.md section 1), each with a
      one-line comment; inside 019's off-switch rule set the five new durations to `0s`. In the colours
      add `--skeleton: #161f46`, `--skeleton-raised: #2a3870`, `--skeleton-sheen: rgb(240 243 252 / 7%)`
      with a comment that they are decoration with no contrast obligation (020 R14)
- [x] T004 In `frontend/scripts/check-design-tokens.mjs` add to `CONTRAST_FLOORS` the two design
      floors of data-model.md section 1 (`--skeleton` on `--ground` 1.15; `--skeleton-raised` on
      `--surface` 1.15), labelled "design, no standard" like the region floors. Run `pnpm lint`: green
- [x] T005 [P] Write `frontend/tests/unit/waiting.test.ts` (`node:test`, `node:assert/strict`) for the
      table in data-model.md section 2: idle is `done`; `begin` at 0 gives `blank` at 299 and `waiting`
      at 300 (after `tick`); `end` at 250 gives `done` at 250 and `shownAt` stays null; shown at 300,
      `end` at 350 gives `waiting` at 799 and `done` at 800; shown at 300, `end` at 2000 gives `done` at
      2000; `nextChangeAt` returns 300 while blank, `max(E, S + 500)` once ended after being shown, and
      null for idle and for an unended shown wait; a second `begin` after `end` starts again from `blank`.
      Import with the `.ts` extension. Run `pnpm --filter frontend test:unit`: it fails (no module)
- [x] T006 [P] Create `frontend/src/loading/waiting.ts` exactly as data-model.md section 2 (pure, no
      imports, no enums, no parameter properties: CLAUDE.md's `node --test` gotcha). Doc comment cites
      020 R2. T005 passes
- [x] T007 Create `frontend/src/loading/WaitingProvider.tsx` per data-model.md section 4:
      `announceWaiting(text)` sets the region's text; `clearWaiting(text)` empties it only if it still
      says `text`. It renders `{children}` then `<div className="visually-hidden waiting-announcer">
<StatusRegion tone="status">{text}</StatusRegion></div>`. `useWaitingAnnouncer()` throws outside
      the provider, as the other providers' hooks do. In `frontend/src/root.tsx` wrap the
      children of `PlayerProvider` (the banner, `main`, the player, the footer and `<Notifications />`)
      in it, so the region is the last child, after the toasts' region, outside every element
      `useInertPage` marks inert. Leave `<Notifications />` where it is in that order
- [x] T008 Create `frontend/src/loading/useWaiting.ts` per data-model.md section 3: state holds a
      `WaitClock`; an effect applies `begin` or `end` with `performance.now()` when `waiting` changes;
      one `setTimeout` to `nextChangeAt` that applies `tick`; the returned view is `viewAt(clock,
now)`. While `useHydrated()` is false it returns `'blank'` if `waiting`, else `'done'`. With
      `announce`, an effect calls `announceWaiting(announce)` when the view becomes `'waiting'` and
      `clearWaiting(announce)` when it leaves it or on unmount. Clear the timeout on unmount
- [x] T009 Create `frontend/src/styles/loading.css` and import it in `frontend/src/root.tsx` after
      `player.css`. A header comment names 020 and says the motion-off query here must agree with 019's
      in `tokens.css` and `motion.ts`. For now only `.arrives` (research R8: `animation: arrive
var(--duration-reveal) var(--ease-enter) both` and `@keyframes arrive { from { opacity: 0 } }`;
      an animation, never a `transition`, so it does not replace 019's `:where(button, a, ...)`
      transition list in `base.css` on the buttons and links that carry it) and
      `.waiting-announcer` (nothing beyond `.visually-hidden`); each story adds its own section. The
      comments in `tokens.css` (above the off switch) and `motion/motion.ts` list where the off query is
      written (`catalogue.css` besides themselves); add `toast.css`, which 018's round 2 wrote it into
      without naming it, and `loading.css` (research R13)
- [x] T010 Create `frontend/tests/a11y/layout-shift.ts` per research R12: `recordShifts(page)` (init
      script: `PerformanceObserver` on `layout-shift`, `buffered: true`, entries with `value`,
      `hadRecentInput` and each source node as `tag#id.class.class`, on `window.__shifts`),
      `shiftsOf(page)`, `holdPersonalReads(page)` (one held promise for
      `**/api/account/session`, `**/api/account/listening-positions**`, `**/api/account/saved-books**`,
      `**/api/account/notes**`, `**/api/account/listening-history**`, `**/api/search-suggestions**`;
      returns `release()`), `warmFonts(page)` (visit `/about`, await `document.fonts.ready`), and
      `recordWaits(page)` plus `waitsOf(page)` for the timing rule at the top of this file. Check the
      real API paths in `frontend/src/api/*.ts` and use those
- [x] T011 In `frontend/tests/prerender/prerender.spec.ts` add "no prerendered document contains a
      waiting state": for every `index.html` under `build/client` except `__spa-fallback.html`, assert it
      contains none of `skeleton`, `nav-progress`, `data-reveal`, `data-fill`, `data-pending`,
      `arrives` (020 FR-019, plan Risks). It passes today and must keep passing

**Checkpoint**: `pnpm lint` and `pnpm --filter frontend test:unit` green; nothing visible changed.

---

## Phase 3: User Story 1, nothing moves when the site learns who is looking (Priority: P1)

**Goal**: every session-dependent element holds its place from the first paint (FR-001 to FR-012,
FR-033). **Independent test**: `layout-stability.spec.ts`. **Screens**: `Session020`,
`BookBefore020`, `BookAfter020`, `PhoneBook020`.

### Tests first

- [x] T012 [US1] Create `frontend/tests/a11y/layout-stability.spec.ts` (motion default, `reduce`).
      A listener fixture: a fresh session (`freshSession` in `session-fixture.ts`) with a saved position
      in `LONG_CHAPTER` of `library-fixture.ts` (its book) (the book page of
      SC-002: «Частина 1, розділ 1», more than an hour in), that book saved, one note and one history
      entry on it (reuse `library-fixture.ts` and the notes and history helpers the existing specs use).
      For each of `/`, `/books`, the book's page, its author's page, `/authors`, `/library`,
      `/search?q=<a word that finds that book>`, as a visitor and as the listener, at 1440 × 900 and
      390 × 844 (and the book page also at 1024 × 768): `warmFonts`, `recordShifts`, `holdPersonalReads`,
      `goto`, wait for hydration (`waitForHydration` in `support.ts`), wait 1.5 s, `release()`, wait for
      every personal part the page has to be visible (the avatar or «Увійти»; on the book page for the
      listener the offer's words starting «Продовжити», «Слухати з початку», «Прослухано»,
      «Ви зупинилися тут», «Мої нотатки», «Історія прослуховування»; on `/` «Продовжити слухати»), wait
      1 s more, and `expect(await shiftsOf(page), JSON of the sources).toEqual([])`. For `/library` and
      the search the content replaces a skeleton: still zero (R4: a replacement is an insertion, not a
      shift). Run it: it fails on the book page, the banner (at widths where the row is tight), the
      chapter list and `/` (record which in the commit message)
  - Done as written. Two measurement choices, both in `layout-shift.ts`: shifts before the last
    `document.fonts` `loadingdone` (plus 100 ms) are not counted, because a swap from the fallback face
    is the spec's known limit (SC-001 "with the typefaces already available") and Playwright's routing
    switches the browser's cache off, so a warmed font is fetched afresh and swaps after the first
    paint every time; and the account is checked through the slot (`data-session`), which a phone does
    not draw. First run, before the implementation: shifts on the footer, `nav.site-nav`, the search
    field, the book cards' text and the hero (fonts and the kept places).
- [x] T013 [P] [US1] Change the specs that encode the old hero order and the old chapter cell
      (research R7.3, R7.5): in `frontend/tests/a11y/book.spec.ts` the test "«Зберегти» stands right
      after «Слухати»…" becomes "«Зберегти» starts the line under the first listening button, at
      ${width}": the save button's top is greater than or equal to the listen button's bottom, their
      left edges are equal (within 1 px), and the explanations stay under both; in
      `frontend/tests/a11y/listening-position.spec.ts` (about line 546, "In reading order") the Tab after
      the offer reaches «Зберегти», and the next Tab «Слухати з початку»; update the FR-025 comment to
      cite 020 clarification 7; in `frontend/tests/a11y/book-progress.spec.ts` (about line 177) assert
      `aria-hidden="true"` on `.chapters__progress-track` instead of `.chapters__progress`, and add that
      «Ви зупинилися тут» is inside `.chapters__progress`. Also add to `book.spec.ts`: a visitor on a
      book with a recording sees a first column with the numbers 1 to N, each `aria-hidden`, and no
      play button. These fail now

### Implementation

- Also touched: `home-continue.spec.ts` (the last child's class now also carries `arrives`) and
  `save-toggle.spec.ts` (the hero's «Зберегти» is inside the listening area, passed as `beside`).
- [x] T014 [US1] Banner (R7.1): in `frontend/src/components/SiteHeader.tsx` always render the fourth
      `<li>`; signed in it holds the existing `NavLink` with `className` gaining `arrives`, otherwise
      `<span className="site-nav__kept" aria-hidden="true">Моя бібліотека</span>`. In
      `frontend/src/styles/shell.css` style `.site-nav__kept` exactly as `.site-nav a`, the pill of
      018's round 2 (same font size, weight, `display: inline-flex`, `min-height: var(--target-min)`,
      `padding-inline: var(--space-3)`), never its hover or current fill, plus `visibility: hidden`. Check `NavDrawer` (the phone
      menu): if it renders the same list, the kept item must not appear in the drawer's list for a
      visitor; render it only in the banner's row
- [x] T015 [P] [US1] In `frontend/src/components/SessionMenu.tsx` add `arrives` to the class of the
      slot's contents («Увійти» link and the avatar button; not the slot, which is in the first paint).
      In `frontend/src/components/SiteFooter.tsx` add `arrives` to the personal links' items (those that
      depend on the session, lines about 45 and 59)
  - Deviation: in the footer only the signed-in «Моя бібліотека» item takes `arrives`. The signed-out
    pair («Увійти», «Створити обліковий запис») is rendered while the session is still `loading`, so it
    is in every prerendered document, and an animation also runs on a first paint (`prerender.spec.ts`
    would fail).
- [x] T016 [P] [US1] In `frontend/src/styles/shell.css`, on `#main` (about line 785, beside
      `flex: 1 0 auto`) add `min-block-size: 100lvh` with a comment citing 020 FR-005 and R7.6: the
      first screen of every page ends before the footer, so a late section at the end of a page moves
      nothing on screen. Check `page-column.spec.ts` and `shell.spec.ts` still pass (a footer-position
      assertion there may need the page scrolled to the end first; change only how it gets there)
- [x] T017 [US1] Hero (R7.3): in `frontend/src/components/ListenControl.tsx` add the prop `beside?:
ReactNode`. Render order inside `div.listen`: the first button; the explanation (moved up from the
      end, still directly after the button, FR-008 of 005); `{beside}`; then «Слухати з початку» (move
      its comment to say it comes after «Зберегти», 020 clarification 7). Inside the first button wrap
      the text in `<span key={text} className="listen__words arrives">{text}</span>` (the button itself
      keeps `key="listen"` so it is never remounted and focus stays). Add `arrives` to
      `listen__secondary`. In the `listen--absent` branch return `<><p className="listen
listen--absent">…</p>{beside}</>`. In `frontend/src/components/BookHero.tsx` pass `beside={<SaveToggle
slug={book.slug} variant="hero" />}` and remove the separate `SaveToggle`
- [x] T018 [US1] In `frontend/src/styles/catalogue.css` replace the hero's wrapping row (the
      `.book-hero__actions` block and the `display: contents` / `order` rules after it, about lines 971
      to 1005, and their 017 comment) with the grid of research R7.3, keeping every existing visual
      token: `.book-hero__actions .listen:not(.listen--absent)` is `display: grid;
grid-template-columns: auto auto minmax(0, 1fr); column-gap: var(--space-3); row-gap:
var(--space-3)`; `.listen__button` row 1, `grid-column: 1 / -1; justify-self: start`; `.save`
      `display: contents` and `.save__button` row 2 column 1; `.listen__secondary` row 2 column 2;
      `.listen__explanation`, `.save__explanation` row 3, `grid-column: 1 / -1` («Зберегти» has no
      status line since 018's round 2: what a press says is a toast). Give the hero's text column `container: hero-text /
inline-size`. Phone (`max-width: 39.99em`): `.listen__button` `justify-self: stretch`,
      `min-block-size: calc(2 * 1.5em + 2 * var(--space-2) + 2px)`, words may wrap (`white-space:
normal`, `text-align: start`). `@container hero-text (max-width: 24rem)` (research R7.3):
      `.listen:not(.listen--absent)` gets `grid-template-rows: auto auto 3.5rem`, `.listen__secondary`
      moves to row 3 (`justify-self: start`) and the explanations to row 4; measure «Зберегти» plus the
      gap plus «Слухати з початку» at 1024 and keep the threshold above it, so above the threshold they
      always share row 2 on one line each (`white-space: nowrap` on both). The no-recording sentence stays above «Зберегти». Compare with
      `BookBefore020`, `BookAfter020`, `PhoneBook020`
- [x] T019 [US1] Chapters (R7.4, R7.5): in `frontend/src/components/ChapterList.tsx` the list takes
      `chapters__list--listen` when `book.hasRecording`; each row renders the play button when
      `canListen` (gaining `arrives`), else `<span className="chapters__number" aria-hidden="true">{index
  - 1}</span>`(the row's index in the list, not`chapter.position`). Move «Ви зупинилися тут»
(`.chapters__stopped`) and «Зараз грає» (`.chapters__now`) out of `.chapters__name`into`.chapters__progress`, before the track; remove `aria-hidden`from`.chapters__progress`and put
it on`.chapters__progress-track`; the track gains `arrives`. The visually hidden «, прослухано
N%» stays in `.chapters__name`. Update the component's doc comment (the progress paragraph)
- [x] T020 [US1] In `frontend/src/styles/catalogue.css` (chapters, about lines 1374 to 1568):
      `.chapters__number` fills the `play` area, `inline-size` and `block-size` `var(--target-min)`,
      centred, `color: var(--text-muted)`, `font-variant-numeric: tabular-nums`; `.chapters__progress`
      is a column (`display: flex; flex-direction: column; gap: var(--space-1); justify-content:
center`) with `min-block-size` equal to the row's content height on every row of a
      `.chapters__list--listen`, so a row with the words and the track is no taller than one without;
      on a phone it is a row (`flex-direction: row; align-items: center`, the words then the track at
      `flex: 1`). Update the comments that say «under the title». Compare with `BookAfter020` (the
      stopped row at 1440 and 390)
- [x] T021 [P] [US1] Arrivals (R8): add `arrives` to the root element of `BookProgress`'s fill and
      words (not its reserved slot) in `frontend/src/components/BookProgress.tsx`; to the section root
      in `frontend/src/library/HomeContinue.tsx`, `frontend/src/history/BookHistory.tsx`,
      `frontend/src/notes/BookNotes.tsx`, `frontend/src/components/SearchSuggestions.tsx`. Never on an
      element that is in a prerendered document (T011 guards this)
  - Addition: `frontend/src/components/BookPersonalSections.tsx` holds «Мої нотатки» and «Історія
    прослуховування» back until both reads have answered. They are two sections one after the other at
    the end of the side column, and whichever answered second was inserted above or beside the first and
    shifted it (0.0005 on the history at 1440 px, found by `layout-stability.spec.ts`). Neither is a
    skeleton, so a visitor still sees nothing.
- [x] T022 [P] [US1] Typefaces (R11): in `frontend/src/root.tsx` export `links()` returning the two
      `preload` entries for `/fonts/fixel-text.woff2` and `/fonts/fixel-display.woff2` (`as: 'font'`,
      `type: 'font/woff2'`, `crossOrigin: 'anonymous'`); check the paths against `base.css`'s
      `@font-face` rules and the build output. Assert in `prerender.spec.ts` that `build/client/index.html`
      contains both preloads
- [x] T023 [US1] Run `layout-stability.spec.ts`, `book.spec.ts`, `book-progress.spec.ts`,
      `listening-position.spec.ts`, `save-toggle.spec.ts`, `chapter-titles.spec.ts`,
      `history-link.spec.ts`, `home-continue.spec.ts`, `signed-in.spec.ts`, `nav-drawer.spec.ts`,
      `hero-contrast.spec.ts`, `target-size.spec.ts`, `contrast.spec.ts`: all green. A remaining shift is
      fixed by keeping its place, never by a tolerance

**Checkpoint**: zero layout shift entries on the seven pages; the hero reads as the screens.

---

## Phase 4: User Story 2, a part that waits shows the shape of what is coming (Priority: P1)

**Goal**: skeletons after 300 ms, held 500 ms, announced once (FR-013 to FR-021). **Independent
test**: `loading-states.spec.ts`, describe "skeletons". **Screens**: `Library020`,
`PhoneLibrary020`, `Search020`, `Catalogue020`, `PhoneCatalogue020`, `BookSkeleton020`,
`PlayerTabs020`, `MotionOff020`.

### Tests first

- [x] T024 [US2] Create `frontend/tests/a11y/loading-states.spec.ts` with describe "skeletons"
      (motion default). For each place of contracts/loading.md section 1 (library; search opened
      directly; `/books/page/2` with `paging-fixture.ts`; a book and an author not prerendered, from
      `sparse-books-fixture.ts` or a seeded row; the player's «Історія» and «Нотатки» on a first read,
      the view opened with `expandPlayer` from `support.ts`, and closed, if a test must, with
      `collapseButton`, which since 018's round 2 picks the top left control by its class because three
      controls share its name), hold its read 2 s and assert: (a) the heading (or the tab panel) is drawn before the skeleton;
      (b) the skeleton appears 300 to 400 ms after the wait began (`waitsOf`, timing rule above); (c)
      the announcer (`.waiting-announcer [role="status"]`) says the place's words of data-model.md
      section 4 exactly once (sample its text every 50 ms); (d) the skeleton is `aria-hidden`, holds no
      text and no focusable element; (e) after release, the skeleton stays at least 500 ms in total and
      the content replaces it with no frame in which both are present; (f) axe with the usual rules and
      zero `color-contrast` incompletes while the skeleton is drawn (`expectNoBlockingViolations` and
      the incomplete check `contrast.spec.ts` uses). Then the fast case for each: answer at once and
      assert no `.skeleton` was ever added and the announcer was never non-empty (SC-003). And the session never answering (`/api/account/session` aborted): the book page and the banner
      keep the visitor's form in place and no skeleton is ever drawn in them (spec Edge Cases). And one
      failure case: the library's read answering 500 after 1 s shows «Не вдалося завантажити вашу
      бібліотеку.» in the skeleton's place, no earlier than 500 ms after the skeleton appeared (FR-020)
- [x] T025 [P] [US2] In `frontend/tests/a11y/library.spec.ts` "says nothing when the lists arrive"
      (about line 160): the loading locator becomes `page.locator('.skeleton').first()`; the live-texts
      filter excludes the announcer (`.waiting-announcer`) instead of `.state--loading`; the final
      assertion (no live region in `main`) stays as it is. It fails now

### Implementation

- [x] T026 [US2] Create `frontend/src/loading/Skeleton.tsx` with the shapes of research R4
      (`CardGridSkeleton`, `SectionSkeleton`, `ListRowsSkeleton`, `LineSkeleton`, `BookHeroSkeleton`),
      every root `aria-hidden="true"`, no text. `CardGridSkeleton` renders the `.book-grid` list
      element with the same classes the real grid has and `count` items with the card's own wrapper
      classes, inside each a `.skeleton.skeleton--cover` and three `.skeleton.skeleton--line` at 80, 55,
      30 percent. `BookHeroSkeleton` renders inside the hero's own band classes (`.book-hero`,
      `.book-hero__inner`, `.book-hero__body`) so the band, padding and cover size match. Compare every
      shape with its screen
- [x] T027 [US2] In `frontend/src/styles/loading.css` add the skeleton section: `.skeleton {
background-color: var(--skeleton); border-radius: var(--radius-md); overflow: hidden; position:
relative }`; inside a panel (the player's tab panels) `--skeleton-raised`; `--line` height one
      line of `--text-base` (`1lh` or the token the cards use), `--cover` `aspect-ratio: 2 / 3` with
      `--radius-cover`; `.skeleton::after` the sheen: `content: ''; position: absolute; inset: 0;
background: linear-gradient(90deg, transparent, var(--skeleton-sheen), transparent); translate:
-100% 0; animation: skeleton-sheen var(--duration-shimmer) var(--ease-linear) infinite`, keyframes
      to `translate: 100% 0`. Under 019's off query `.skeleton::after { display: none }`; under
      `(forced-colors: active)` `.skeleton { border: 1px solid GrayText }`; under `(prefers-contrast:
more)` `border: 1px solid var(--border-control)`. Compare with `MotionOff020`
- [x] T028 [US2] Library: in `frontend/src/routes/library.tsx` make one wait cover the session and
      the lists (research R4, R2): `Library` holds `const [settled, setSettled] = useState(false)`;
      `Signed` gets `onSettled(settled: boolean)` (called with `false` in the effect that starts a read,
      `true` when the answer for the current attempt is in) and `hold: boolean`. `const view =
useWaiting(session.state === 'loading' || (session.state === 'signedIn' && !settled), { announce:
'Завантажуємо вашу бібліотеку…' })`. Render under the `h1`: `view === 'waiting'` two
      `SectionSkeleton count={4}`; `view === 'blank'` nothing; and `Signed` always mounted for a
      listener (so it keeps reading) but rendering `null` while `hold={view !== 'done'}`. Reset
      `settled` to false when `session.email` changes. Remove both `LoadingState` uses and the import
      if unused. The retry path keeps focusing the heading. The `.arrives` class goes on the two
      sections' wrapper
- [x] T029 [US2] Player tabs: in `frontend/src/history/HistoryTab.tsx` and
      `frontend/src/notes/NotesTab.tsx` replace the loading `<p className="notes-note">` with: `const
view = useWaiting(items.length === 0 && status !== 'ready' && status !== 'failed', { announce:
HISTORY_TEXT.loading })` (notes: «Завантажуємо нотатки…»); `view === 'waiting'` renders
      `ListRowsSkeleton variant="history" | "note" count={3}`, `view === 'blank'` renders an empty
      element of the panel's class, and the failure message keeps its `role="alert"` and renders only
      once the view is `done`. A list already shown is never replaced (the condition is only for an
      empty list). Compare with `PlayerTabs020`
- [x] T030 [US2] Pages read in the browser (R5): export `HydrateFallback` from
      `frontend/src/routes/search.tsx` («Пошук аудіокниг» `h1` with the class the route uses, then after
      `useWaiting(true, { announce: 'Шукаємо книжки…' })` is `waiting` a `LineSkeleton` and
      `CardGridSkeleton count={8}`), `frontend/src/routes/catalogue-page.tsx` («Каталог аудіокниг» `h1`,
      `CardGridSkeleton count={8}`, «Завантажуємо каталог…»), `frontend/src/routes/book.tsx`
      (`BookHeroSkeleton`, «Завантажуємо книжку…») and `frontend/src/routes/author.tsx` (a heading bar,
      `LineSkeleton`, `CardGridSkeleton count={4}`, «Завантажуємо автора…»). Headings in a fallback do
      not take focus. In `book.tsx` change `handle.fullWidth` to `(data) => data === undefined || (data as
BookState).status === 'ok'` with a comment (020 R5). Check the search page keeps the term in the
      header field during the fallback
- [x] T031 [US2] Run `loading-states.spec.ts` (describe "skeletons"), `library.spec.ts`,
      `search.spec.ts`, `catalogue.spec.ts`, `authors.spec.ts`, `notes.spec.ts`,
      `listening-history.spec.ts`, `player-sheets.spec.ts`, `layout-stability.spec.ts`,
      `prerender/prerender.spec.ts` after `pnpm --filter frontend build`: all green
  - Deviation (T030, found by running it): a route's own `HydrateFallback` is ignored for every
    address the build did not prerender. Those are served by `__spa-fallback.html`, which hydrates
    in SPA mode, and React Router honours only the root's fallback there (`routes.js`:
    `!isSpaMode || route.id === 'root'`; `isSpaMode` is true on `/search`, false on `/books`). R5's
    premise was wrong. Done instead: `root.tsx` exports `HydrateFallback`, the same `Shell` as `Root`
    with `PendingPage` (`loading/frames.tsx`) in the page's place, chosen by the pending route's id.
    It renders nothing until hydrated, so the single page document stays what it was. The route
    modules draw the same frames again (`useFallbackHold`, `loading/useFallbackWaiting.ts`) for what
    is left of the minimum when the read answers first, because the fallback goes with its clock the
    moment the loader answers. The shell is drawn twice (fallback, then `Root`); the session read is
    shared by `readSession`, so it is not made twice. The fallback sets its own `<title>`, as `<Meta />`
    has nothing before the data (axe `document-title`). The book's band is asked for by route id
    (`fullWidth` in `HydrateFallback`), because the route's `handle` is not loaded yet.
  - Deviation (T026): `BookHeroSkeleton` takes the trail as a prop and the band is always drawn
    (trail real, body only after the threshold), since the trail does not wait.
  - T024 measures the begin of a page's wait as the last mounting of `.page-column` and allows
    250 to 450 ms: the observer sees the commit after the render that began the wait, and a busy
    machine stretches it. The library, the book and the author are answered by a real book's,
    author's and page one's response (`route.fetch`) for an address the build never saw, so no
    database rows are written.

**Checkpoint**: every waiting place draws its shape, quietly for fast reads.

---

## Phase 5: User Story 3, covers wait on a plate and then fade in (Priority: P2)

**Goal**: FR-030 to FR-032. **Independent test**: `loading-states.spec.ts`, describe "covers".
**Screen**: `Covers020`.

### Tests first

- [x] T032 [US3] In `loading-states.spec.ts` add describe "covers" with `test.use({ reducedMotion:
'no-preference' })`: delay `**/covers/**` (the cover bucket's path as `CoverArt` receives it) by
      1 s; follow a link from `/` to `/books` inside the site; while held, a card's `img.cover-art` has
      `data-reveal="waiting"` and computed `opacity` 0 and its `.cover-frame` shows the plate (no
      broken image: `naturalWidth` 0 and the element is invisible); after release it ends with
      `data-reveal="shown"` and `opacity` 1, and a running `opacity` transition was seen in between.
      Open `/books` directly: no `data-reveal` on any card image. Make one cover answer 404 after an
      in-site navigation: the frame holds `.cover-art--placeholder` and the frame's box is unchanged.
      Under the default (`reduce`): the image goes from waiting to shown with no running transition

### Implementation

- [x] T033 [US3] Create `frontend/src/loading/useReveal.ts`: `useReveal()` returns `{ ref, reveal,
onLoad }` where `reveal` is `undefined` for an element mounted during hydration (`const fades =
useRef(useHydrated()).current`, research R9) and `'waiting' | 'shown'` otherwise; the ref callback
      marks `shown` at once if the image is already `complete` with a `naturalWidth`; `onLoad` marks
      `shown`. In `frontend/src/components/CoverArt.tsx` use it (`data-reveal={reveal}`, merge
      `onLoad`), keep `onError` as it is. In `frontend/src/player/Player.tsx` use it on the bar's
      cover, the backdrop and the art (three `<img>`, research R1 row 20 and R9: the backdrop's image
      inside `.player__backdrop-frame`, the art inside `.player__cluster`; the attribute goes on the
      image, never on the frame that holds the filter)
- [x] T034 [US3] Blurred fills: in `frontend/src/components/CoverFrame.tsx` and
      `frontend/src/components/BookHero.tsx` (the backdrop) add a `useFillReveal(url)` (in
      `useReveal.ts`): for an element mounted after hydration, `data-fill="waiting"` until an `Image()`
      of the smallest source loads, then `"shown"`; a failure leaves `"waiting"` (the plate stays). A
      prerendered element never gets the attribute
- [x] T035 [US3] In `frontend/src/styles/loading.css` add the covers section: `[data-reveal] {
transition: opacity var(--duration-reveal) var(--ease-enter) }`, `[data-reveal='waiting'] {
opacity: 0 }`; `[data-fill]::before { transition: opacity var(--duration-reveal)
var(--ease-enter) }`, `[data-fill='waiting']::before { opacity: 0 }` (check the backdrop's and the
      frame's fill really are their `::before`, catalogue.css about lines 649 to 690 and the hero's
      backdrop rule at about line 844). The frame's own fill is the plate: no change. Run describe "covers",
      `hero-contrast.spec.ts`, `player-contrast.spec.ts`, `book-card-states.spec.ts`, `player.spec.ts`
  - Done with one addition: the player's three images go through a small `RevealImg`
    (`loading/RevealImg.tsx`, keyed by source so another book's cover fades in again), because
    `Player.tsx` cannot call the hook inside its conditional markup. The 404 test fails every
    size of one book's cover, the blurred fill's own request included.

**Checkpoint**: no empty box, no pop; prerendered covers untouched.

---

## Phase 6: User Story 4, a thin bar shows that the next page is on its way (Priority: P2)

**Goal**: FR-022 to FR-025. **Independent test**: `loading-states.spec.ts`, describe "navigation
bar". **Screen**: `NavBar020`.

### Tests first

- [x] T036 [US4] In `loading-states.spec.ts` add describe "navigation bar": delay every
      `**/*.data` request 2 s (the router's per-route data files); from `/books` follow a card's link:
      (a) the current `h1` and the first card keep their boxes while waiting and no element is added to
      `main`; (b) `.nav-progress` appears 300 to 400 ms after the click, `aria-hidden`, at the top edge
      (`top` 0, height 3 px, above the banner: `elementFromPoint` at its middle is the bar or its child
      is not required, check `z-index` stacking by `getComputedStyle`); (c) the announcer says
      «Завантажуємо сторінку…» once; (d) after the page arrives the bar is gone within 500 ms plus
      `--duration-progress-end`, it was shown at least 500 ms, and the new page's heading took focus as
      today; (e) axe with zero `color-contrast` incompletes while the bar is drawn (FR-036). A second link clicked while waiting: one `.nav-progress` throughout. Fast case: no delay,
      ten navigations, never a `.nav-progress`. A hash-only link (a chapter link on a book page): never
      a bar. Back after a navigation, with the delay removed (`page.unroute`), so the browser answers at
      once: no bar (FR-024). And `/books` → «Сторінка 2» with `paging-fixture.ts` and a
      held `.data`: no `.state--loading` and no new text above the grid (FR-023). It fails now

### Implementation

- [x] T037 [US4] Create `frontend/src/loading/NavigationProgress.tsx` per research R6: `useNavigation()`
      and `useLocation()`; `waiting` is true while `navigation.state !== 'idle'` and the target's
      pathname or search differs from the current one; `useWaiting(waiting, { announce: 'Завантажуємо
сторінку…' })`; render `<div className="nav-progress" data-state={...} aria-hidden="true" />`
      while the view is `waiting`, then once with `data-state="ending"` until its `transitionend` (or a
      300 ms timeout), then nothing. Render it in `frontend/src/root.tsx` as the first child inside the
      providers, before the banner
- [x] T038 [US4] In `frontend/src/styles/loading.css` add the bar: `position: fixed;
inset-block-start: 0; inset-inline: 0; block-size: 3px; z-index` above the banner and the player
      (use the existing z-index tokens or values in `shell.css` and `player.css` and go one above the
      highest; Sonner's toast stack keeps its own, higher one and never meets the bar, research R6); `background-color: var(--action)`; `transform-origin: left`; `scale: 0.08 1` with
      `@starting-style`, then `scale: 0.9 1` over `var(--duration-progress) var(--ease-exit)`;
      `[data-state='ending']` `scale: 1 1; opacity: 0` over `var(--duration-progress-end)`;
      `pointer-events: none`. Under 019's off query `scale: 1 1; transition: none`; under
      `forced-colors: active` `background-color: Highlight; forced-color-adjust: none`
- [x] T039 [US4] In `frontend/src/routes/catalogue.tsx` remove `isLoading`, `<LoadingState />` and
      the `useNavigation` import (research R1 row 15). If `LoadingState` has no caller left, delete
      `frontend/src/components/LoadingState.tsx` and its CSS (`.state--loading`) only if nothing else
      uses them. Run describe "navigation bar", `catalogue.spec.ts`, `page-column.spec.ts`, 019's
      `motion.spec.ts`
  - Deviation (T038): the bar's growth uses `--ease-enter`, not `--ease-exit`. `--ease-exit` is
    `cubic-bezier(0.3, 0, 0.8, 0.15)`, slow start and fast end, which makes the bar rush at the end
    of 8 s; R6 says it slows as it goes, which is the other curve.
  - T036 reads the page-two case through the router (`navigate('/books/page/2')`) with the read
    answered by page one's response, instead of `paging-fixture.ts`: that fixture is shared with
    `catalogue.spec.ts` and `search.spec.ts`, which run beside this file, and clearing it here broke
    them. The `LoadingState` component and its caller are gone (it had no other).

**Checkpoint**: following a link never moves the current page; a slow one shows the bar.

---

## Phase 7: User Story 5, a form's button shows that it is working (Priority: P2)

**Goal**: FR-026 to FR-029. **Independent test**: `loading-states.spec.ts`, describe "pending
buttons". **Screen**: `Buttons020`.

### Tests first

- [x] T040 [US5] In `loading-states.spec.ts` add describe "pending buttons": for sign in, register,
      feedback, a new note and clearing the history (the others are covered by T042's run of their own
      specs), hold the request 2 s, press by keyboard (focus the button, Enter) and assert: the box
      (`boundingBox`) is identical before and during, to the pixel; focus stays on it; `aria-disabled`
      is `true` from the press and `data-pending` appears 300 to 400 ms after it; the accessible name
      is the label throughout; the pending words are announced once by the region of
      contracts/loading.md section 4; a second Enter sends nothing (count requests); no visible line of
      progress is added under the form (the form's height is unchanged). Fast case: no `data-pending`
      ever. A refusal after 1 s (sign in with a wrong password): `data-pending` stays at least 500 ms,
      then the label returns and the refusal is announced as today. axe with zero contrast incompletes
      while pending. It fails now
- [x] T041 [P] [US5] In `frontend/tests/a11y/feedback.spec.ts`: lines about 308, 327 and 487,
      `toBeDisabled()` becomes `toHaveAttribute('aria-disabled', 'true')`; the test title "the button is
      disabled" becomes "the button refuses a second press"; the status assertion at about 328 stays
      (the words are still in the region, visually hidden); add that the button is focused. Grep the
      other specs (`account-*.spec.ts`, `notes.spec.ts`, `note-moments.spec.ts`,
      `listening-history.spec.ts`) for `toBeDisabled` or a visible «Входимо…» on these buttons and adapt
      them the same way

### Implementation

- [x] T042 [US5] Create `frontend/src/loading/PendingButton.tsx` per data-model.md section 5 and
      research R10: `PendingButton` renders `<button {...rest} className={`${className}
      pending-button`} aria-label={children} aria-disabled={pending || undefined}
data-pending={shown || undefined} data-pending-label={pendingLabel} onClick={pending ?
preventAndStop : onClick}><span className="pending-button__label">{children}</span></button>`.
      `usePendingAction()` keeps an in-flight ref (the synchronous guard), `pending` state, and a
      `WaitClock` from `waiting.ts` in a ref with one timer, exposing `shown`; `run(work)` returns
      `undefined` at once if in flight, else begins the clock, awaits `work()`, ends the clock, and if
      the face was shown waits until `shownAt + WAIT_MINIMUM_MS` before clearing `pending` and
      resolving with the value. On unmount, clear the timer and resolve without waiting
- [x] T043 [US5] In `frontend/src/styles/loading.css` add the pending section of research R10:
      `.pending-button { display: inline-grid; place-items: center }` (keep each call site's own
      padding and alignment), `.pending-button__label, .pending-button::after { grid-area: 1 / 1 }`,
      `::after { content: attr(data-pending-label); visibility: hidden }`; `[data-pending]
.pending-button__label { visibility: hidden }`, `[data-pending]::after { visibility: visible;
padding-inline-start: calc(1em + var(--space-2)) }`; `[data-pending]::before` the mark: `content:
''; grid-area: 1 / 1; justify-self: start; inline-size: 1em; block-size: 1em; border: 2px solid
currentColor; border-inline-end-color: transparent; border-radius: 50%; animation: pending-turn
var(--duration-spin) var(--ease-linear) infinite`; under 019's off query `animation: none`;
      `[aria-disabled='true']` keeps the button's own colours and `cursor: progress`. Check that the
      widest pending words fit: the button must be as wide as the longer of label and words from the
      first paint (both in one cell), so `Buttons020`'s widths are the result
- [x] T044 [US5] Account and feedback forms: in `frontend/src/routes/sign-in.tsx`,
      `register.tsx`, `forgot-password.tsx`, `reset-password.tsx`, `confirm.tsx` (the resend) and
      `feedback.tsx`, and the resend button `sign-in.tsx` shows after an unconfirmed address, replace `busy` state and `disabled={busy}` with `usePendingAction()` and
      `<PendingButton pending shown pendingLabel>` using the words of contracts/loading.md section 4;
      the submit handlers `return` when `run` resolves `undefined`; inside each form's `StatusRegion` the
      progress paragraph becomes `{action.shown && <p className="visually-hidden">Входимо…</p>}` (each
      form's own words). Keep every other message as it is. In `frontend/src/styles/account.css` the
      `:disabled` look of these buttons is no longer used: remove it only if nothing else is disabled
- [x] T045 [US5] Player actions: `frontend/src/notes/NoteSheet.tsx` save («Зберігаємо…», and a
      visually hidden `StatusRegion` inside the sheet that says the words while `shown`, because a live
      region outside a modal dialog is inert: CLAUDE.md), `frontend/src/notes/NoteList.tsx` save a
      change and confirm a deletion («Зберігаємо…», «Видаляємо…», announced with `player.announce` when
      `shown` becomes true), `frontend/src/history/ClearHistory.tsx` confirm («Очищаємо…», same). Keep
      the existing `busy`/`saving` refs or replace them with the action's guard, not both
- [x] T046 [US5] Run describe "pending buttons", `feedback.spec.ts`, `account-sign-in.spec.ts`,
      `account-register.spec.ts`, `account-recover.spec.ts`, `account-confirm.spec.ts`, `notes.spec.ts`,
      `note-drafts.spec.ts`, `note-moments.spec.ts`, `listening-history.spec.ts`, `target-size.spec.ts`:
      all green
  - Notes: the ghost words carry the mark's padding at rest too, or the button grew by the mark's
    width when the face was drawn (found by the spec). `base.css` gains `.status:has(>
.visually-hidden:only-child) { margin: 0 }`, because a region holding only hidden words got the
    `.status` margin the moment they appeared and moved what lies under it. A sign-in's navigation
    and the account refresh now happen after `run` resolves, so the button is released with them.
    `confirm.tsx`'s resend form gets a `StatusRegion` of its own for the words (the page's regions
    are outside the form); the register page's «Лист не надійшов?» button is not in the contract and
    is unchanged. `NoteList` has two actions (a change and a deletion), each its own
    `usePendingAction`. The `:disabled` rule of `.account__actions button` is removed: nothing is
    disabled any more. `.sheet__button[aria-disabled]` leaves a `.pending-button` alone, which keeps
    its own colours.

**Checkpoint**: every waiting button keeps its box, its focus and its name.

---

## Phase 8: Polish and cross-cutting

- [x] T047 [P] In `loading-states.spec.ts` add describe "motion off": for each of `reducedMotion:
'reduce'`, `forcedColors: 'active'` and `contrast: 'more'`, draw a skeleton (library held), the
      bar (held `.data`), a pending button (sign in held) and a cover fade (in-site link, cover
      held), and assert `document.getAnimations().filter((a) => a.playState === 'running')` is empty at
      each (SC-006); under forced colours a skeleton block has a visible border and the bar a non
      transparent background
- [x] T048 [P] 019's `motion.spec.ts` asks only whether named surfaces animate; confirm it still has
      no site-wide "nothing repeats" assertion (if one was added since, exclude `.skeleton`,
      `.nav-progress` and `.pending-button[data-pending]` citing 020 clarification 8). Add a dated note under 019 FR-010 in `specs/019-motion/spec.md` ("2026-12-11,
      020: three further exceptions, the shimmer, the bar, the pending mark"); a dated note under 005
      FR-025 in `specs/005-audio-playback/spec.md` and beside 017's «Зберегти» rule in
      `specs/017-*/spec.md` naming 020 clarification 7 (the hero's new order)
  - Notes: `motion.spec.ts` has no site-wide "nothing repeats" assertion, so nothing is excluded.
    There is no `specs/017-*` directory, so the 017 half of the note is in the 005 note's text.
- [x] T049 [P] `specs/003-visual-identity/data-model.md`: the two skeleton pairs in prose with
      their measured ratios (`--skeleton` on `--ground` 1.21:1, `--skeleton-raised` on `--surface`
      1.31:1, design floors, no standard)
- [x] T050 [P] `CLAUDE.md` Gotchas: "A waiting state waits 300 ms and holds 500 ms
      (`loading/waiting.ts`); a new place that waits for data uses `useWaiting` and a shape from
      `Skeleton.tsx`, announces through `WaitingProvider`, and never adds its own live region"; "Late
      content gets `.arrives` (an animation, so 019's control transitions survive), and only content
      that is never in a prerendered document, because an animation also runs on a first paint
      (`prerender.spec.ts` checks)"; "A pending button is
      `aria-disabled`, never `disabled` (Chromium drops focus), and its words are generated content
      (`data-pending-label`), so the name stays the label"; "The hero's listening area is a grid: the
      first button alone on row 1, «Зберегти» then «Слухати з початку» on row 2 (020); a new control there
      needs a kept place". Run `pnpm exec prettier --write CLAUDE.md`
- [ ] T051 [P] `docs/BACKLOG.md`: a row for research R15.1 (the shell in `__spa-fallback.html`
      before scripts run, for the library, the account pages, the feedback form and the search), with
      the reason it was left
  - Not done: `docs/BACKLOG.md` holds the owner's own uncommitted edits, and the standing
    instruction was never to edit, stage or commit that file. The row is still to be written: R15.1,
    the shell in `__spa-fallback.html` before scripts run for the library, the account pages, the
    feedback form and the search; left because the root fallback (research R5, corrected) draws only
    after hydration and the static document would need a shell per route.
- [x] T052 Screenshots (SC-008, the owner wants every page looked at): with a script in the scratch
      directory (not committed), capture every route (`/`, `/books`, `/books/page/2` with the paging
      fixture, a book as a visitor and as a listener, an author, `/authors`, `/about`, `/search?q=…`,
      `/library`, `/sign-in`, `/register`, `/forgot-password`, `/feedback`, the full player with «Історія»
      and «Нотатки» open) at 1440, 1024 and 390, twice: during a held wait (skeleton, bar or pending
      face as the place has) and after it. Compare each with its screen in `.design/020/` (the hero's
      two lines, the chapter numbers, the skeleton grids, the bar, the pending buttons, the motion-off
      look) and with the same page before this feature for everything this feature does not touch. Fix
      anything that differs; list in the commit message any deliberate difference from a screen
  - Notes: every route was captured at 1440, 1024 and 390 held and after, and the images were
    looked at. One defect found and fixed: the place kept for «Моя бібліотека» (R7.1) made the
    navigation wider, so at 1024 the visitor's «Увійти» wrapped to a second banner row (125 px
    against 73). The search field's flex basis in `shell.css` is now 10rem, which reserves 64 px
    less before the banner wraps, and `loading-states.spec.ts` asserts the one row. No other
    difference from the screens was noted. The bar was not captured at 390, where the
    banner's links are behind «Меню»; it is the same element at any width.
- [x] T053 Full checks: `dotnet format backend/VoxLib.slnx --verify-no-changes`, `pnpm format:check
&& pnpm lint && pnpm build`, `pnpm --filter frontend test:unit`, then `pnpm --filter frontend
test:a11y` twice in a row with the API restarted before each (the account rate limit): both runs
      green apart from the baseline's known flaky cases (SC-007)
  - Notes: run once with four workers (1291 passed, 1 failed: `player-swipe` «a fast flick folds
    it», which passes alone twice and failed in the ten-worker run too, a load flake) after one
    ten-worker run whose failures differed each time and all passed alone. The API could not be
    restarted between runs (the owner's `dotnet watch`), and no 429 appeared. The suite was not
    run a second time for the budget. Timing specs were hardened: the quick-answer cases warm the
    route's code first, the layout-stability search ignores the shift of its own skeleton being
    replaced by results, and the minimum is asserted at 485 ms for timer granularity.

---

## Phase 9: Review fixes

Found by the review of `feature/motion...feature/loading-states` (2026-12-14). Each was verified by
reading the code; R001 was also confirmed by running `waiting.ts` under Node. Do them in order, run
the specs each one names, then `pnpm --filter frontend test:unit`, `pnpm format:check && pnpm lint
&& pnpm build` and the 020 specs (`loading-states.spec.ts`, `layout-stability.spec.ts`,
`prerender/prerender.spec.ts`) once at the end. Severity: R001 and R002 medium, the rest low.

- [x] R001 [US2] `frontend/src/loading/waiting.ts:56-61`, `end()`: it calls `tick(clock, now)`
      first, so a wait whose data arrives after 300 ms but before the threshold timer has run (the
      timer task is still queued behind the task that delivered the answer) is given `shownAt =
      now` and held for 500 ms although nothing was ever drawn. Confirmed: `end(begin(IDLE, 0),
      301)` returns `{ shownAt: 301, endedAt: 301 }`, `viewAt` says `waiting` until 801. Effects: in
      `PendingButton.tsx:110-120` the timer is cleared, so `shown` never turns true, yet `run`
      waits 500 ms more with the button `aria-disabled` and the answer (navigation, focus,
      announcement) held back with no face on screen, against FR-016 ("a press is never held
      back"); in `useWaiting` a skeleton or the bar is drawn and announced after the content
      arrived, and the content is held behind it (FR-015). Fix: in `end()`, drop the `tick` call and
      decide from `shownAt` alone: `if (clock.shownAt === null) return IDLE; return { ...clock,
      endedAt: now }`. Only the threshold timer (`tick`) may draw a face. Add a case to
      `frontend/tests/unit/waiting.test.ts`: "a wait that ends past the threshold before its face
      was drawn is never drawn": `end(begin(IDLE, 0), 301)` is `IDLE` and `viewAt(..., 301)` is
      `done`. The existing cases keep passing (each draws with `tick` before `end`)
- [x] R002 [US2] `frontend/src/root.tsx:171-209` and `frontend/src/loading/useFallbackWaiting.ts:30-35`:
      the waiting region is remounted when the root's `HydrateFallback` gives way to `Root`. React
      Router renders `<Layout><HydrateFallback/></Layout>` and then `<Layout><Root/></Layout>`
      (`react-router/dist/development/lib/dom/ssr/routes.js:35-38`), so `Layout` persists and
      everything below it, `Shell` and its `WaitingProvider` included, is a new tree. When
      `useFallbackHold` takes over a drawn face it writes the same words into a fresh, empty
      `role="status"` node, which a screen reader announces as new: the place's words are said
      twice (FR-018, SC-004 "announced exactly once"). The comment in `useFallbackHold` ("the region
      is set to what it already says") is wrong. The skeleton spec cannot see it: `instrument`
      polls the text of whatever node matches `.waiting-announcer [role="status"]` every 20 ms, and
      the new node is empty for less than one poll. Fix: render `WaitingProvider` in `Layout`
      around `{children}` (after `<Ground />`, so its region is the last child before
      `<ScrollRestoration />`, still outside `main`, the banner, the footer and the toasts) and
      remove it from `Shell`; update the comments in `WaitingProvider.tsx` (where the region stands)
      and `useFallbackWaiting.ts`. The region is empty in every prerendered document, which
      `prerender.spec.ts` allows. Test: in `instrument` (`frontend/tests/a11y/loading-states.spec.ts:79`)
      keep the first region node in `window.__region` and set `window.__regionReplaced = true` if
      the query later returns a different node; assert it is false at the end of "draws its shape
      after 300 ms" for every place (the book and the author opened directly are the cases that
      fail today)
- [x] R003 [US2] `frontend/src/routes/author.tsx:74` and `frontend/src/routes/book.tsx:97`: the hold
      applies only when `loaderData.status === 'ok'`, so an author or a book that is `unavailable`
      (or `not-found`) replaces the drawn skeleton at once, before the minimum (FR-020, contract
      section 1 "the content (or the place's error state) replaces it in one step" after the
      minimum), while `useFallbackHold` still writes «Завантажуємо автора…» / «Завантажуємо книжку…»
      into the region for the rest of the 500 ms, over a page that already says the read failed.
      `catalogue-page.tsx` and `search.tsx` hold whatever the status. Fix: in `author.tsx` hold for
      every status (`if (held) return <AuthorFrame view="waiting" />`). In `book.tsx` the band frame
      cannot stand in the ordinary column that `handle.fullWidth` gives a non-`ok` book, so while
      held render `<BookFrame view="waiting" />` for `ok` and, for any other status, `<div
      className="catalogue" aria-hidden="true"><span className="skeleton skeleton--heading"
      /></div>`. Test: in `loading-states.spec.ts` "skeletons", open the unlisted author with its
      `/api/authors/<slug>` read held 1 s and then answered `500`: the error state appears no sooner
      than 485 ms after the first skeleton (`__errorAt` against the first `skeleton` added, as the
      library's failure test does) and the announcer says nothing while the error is shown
- [x] R004 [US2] `frontend/src/styles/loading.css:80-111`: the bars that stand for a line of text
      are shorter than that line's box, so the card grid under them starts higher in the skeleton
      than in the content and jumps down when the content replaces it (FR-013 "the same grid,
      widths and heights as the content"; research R4 "a heading bar, the `h2` line height").
      Measured from the stylesheets: the count line (`LineSkeleton`, search and author) is a 1.25rem
      block in a `p` whose real counterpart `.catalogue__position` is one body line, 1rem at 1.6 =
      1.6rem (5.6 px short); the author's heading bar is 2rem against `.catalogue--cards
      .catalogue__heading` at `--text-2xl` × 1.2 = 2.7rem (11.2 px short; 2.1rem on a phone); the
      library's section bar is 1.5rem against `.library__heading` at 1.5rem × 1.3 = 1.95rem (7.2 px
      short per section). Fix without changing the drawn bars: give `.skeleton-line` `display:
      flex; align-items: center; min-block-size: 1.6rem` (check the computed line height of
      `.catalogue__position` first); give `.skeleton--heading` `margin-block: 0.35rem calc(0.35rem +
      var(--space-5))` and, inside the existing `@media (max-width: 39.99em)`, `margin-block: 0.05rem
      calc(0.05rem + var(--space-5))`; give `.skeleton--section-heading` `margin-block: 0.225rem
      calc(0.225rem + var(--space-4))`. Test: in "holds the shape for half a second" for the search,
      the author and the library, record the first `.book-grid`'s `getBoundingClientRect().top`
      while the skeleton is drawn and again once the content is in; they are equal within 0.5 px
- [x] R005 [US1] `frontend/src/routes/book.tsx:212` with `frontend/src/components/BookPersonalSections.tsx:33-37`:
      `released` is component state and `Book` is not keyed, so after one book's sections were
      released, following a link to another book on the same route (a history entry in the
      player's «Історія» for the loaded book links to `/books/<other>#chapter-N`) keeps `released`
      true, and «Мої нотатки» and «Історія прослуховування» of the new book arrive one after the
      other, which is the shift the component exists to prevent. Fix: `<BookPersonalSections
      key={book.slug} ... />` in `book.tsx`. No new spec: the path needs a second book
      with notes and history, which no fixture has; verified by reading
- [x] R006 [US3] `frontend/src/loading/RevealImg.tsx` and `frontend/src/player/Player.tsx:394`,
      `:546`: contract section 5 says a player bar cover and the full player art that fail become
      the placeholder. `RevealImg` has no `onError`, so a failed image stays `data-reveal="waiting"`
      at opacity 0 and the box is empty; tasks.md notes nothing about it. Fix: give `RevealImg` an
      optional `fallback?: ReactNode` prop and a `failed` state set by `onError`; when failed,
      return `fallback ?? null`. It is keyed by source at every call site, so the state resets per
      book. Pass `<span className="player__cover player__cover--placeholder" aria-hidden="true" />`
      at `:394` and `<span className="player__art player__art--placeholder" aria-hidden="true" />`
      at `:546`; the backdrop (`:518`) keeps no fallback (contract: nothing). Test: in
      `loading-states.spec.ts` "covers", with a book loaded in the player and its cover requests
      answered 404, the bar holds `.player__cover--placeholder` and the expanded view holds
      `.player__art--placeholder`
- [ ] R007 [US1] `frontend/src/account/SessionProvider.tsx:102` and the comment at
      `frontend/src/root.tsx` above `HydrateFallback` ("behind a banner that looks the same"): the
      same remount as R002 gives `Root` a new `SessionProvider`, which starts at `loading` and only
      learns the shared answer in its effect. For a listener who opens a book, an author, a search
      or a later catalogue page directly, and whose session answered before the page's read, the
      avatar and «Моя бібліотека» vanish for a frame at the swap and fade in again. Fix: keep the
      settled answer at module level beside `inFlight` (set it when the promise of `readSession`
      or `refreshSession` resolves) and initialise the state with `useState<Session>(() =>
      settled ?? { state: 'loading' })`. A prerendered page's hydration still starts at `loading`,
      because no read has settled before its first render. Correct the `root.tsx` comment
- [ ] R008 [P] `CLAUDE.md:480-484`, the gotcha "the motion-off query is written in three places": it
      is now written in five (`tokens.css`, `catalogue.css`, `toast.css`, `loading.css` and
      `MOTION_OFF_QUERY` in `motion/motion.ts`), as the comments in `tokens.css` and `loading.css`
      already say. Change the heading to "in five places" and list all five; run `pnpm exec
      prettier --write CLAUDE.md`

---

## Dependencies

- Phase 1 before Phase 2; Phase 2 (T003 to T011) before every story.
- US1 (T012 to T023) first: its stability spec is the gate the later stories must keep green.
- US2 (T024 to T031) after US1: `layout-stability.spec.ts` covers `/library` and the search.
- US3, US4, US5 each depend only on Phase 2 and on `loading.css` existing; done in this order by one
  agent because they share `loading.css` and `loading-states.spec.ts`.
- Polish after every story.

## Parallel opportunities

- T005 and T006 (test and module, different files).
- T013 with T014 to T016 (specs and different source files).
- T015, T016, T021, T022 (different files).
- T025 with T026 and T027.
- T041 with T042.
- T047 to T051.

## Implementation strategy

One Sonnet implementation agent, high effort, for the whole feature in this order, with the full
suite run once at the end (T053). US1 and US2 together are the owner's headline request ("some
elements appear only after a while", the bare loading line); if time runs short, ship them with
Phase 2 and continue US3 to US5 in the same branch.
