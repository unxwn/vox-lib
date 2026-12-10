# Tasks: Chapters Named by Their Titles

**Input**: spec.md (with the clarifications of 2026-12-10), plan.md, research.md (R1 to R15),
data-model.md, contracts/ui.md, quickstart.md.

**Format**: `- [ ] T### [P?] [Story] Description with file path`. [P] means it can run in parallel
with the other [P] tasks of its phase (different files, no unfinished dependency). Tests are written
before the code they test and must be seen to fail first.

**Order**: Phase 1, Phase 2, then US1, US2, US3, then Polish. US3 depends on US1 (the link's name is
US1's heard sentence) and touches `ChapterList.tsx` after US2; one agent does them in this order.

**Rules for every task**: read CLAUDE.md's Gotchas before touching the player, a Playwright spec or a
stylesheet. Ukrainian UI strings exactly as contracts/ui.md writes them. No colour literal outside
`frontend/src/styles/tokens.css`; every `var()` names a token. No em dashes or double hyphens in
prose or comments. Match the existing comment style (why, not what; doc comments that cite the spec,
as `FR-0xx` of 016). Pure modules under `frontend/src/player/`, `frontend/src/history/` and
`frontend/src/catalogue/` that a unit test imports use `.ts` sibling imports, no React, no enums, no
parameter properties. Run a subset of specs with `pnpm --filter frontend exec playwright test
<files>`, never `test:a11y -- <files>`. After a stylesheet change, restart `pnpm dev` before a
Playwright run (the `critical.css` cache): kill by PID, check ports 5080 and 5173 are free, start
detached (`setsid nohup pnpm dev > /tmp/dev.log 2>&1 < /dev/null &`), wait for `curl -s
localhost:5080/health`, then one visit to `http://localhost:5173/`. The account rate limit is 100
requests per 15 minutes: restart the API between full suite runs.

**Titles of the eight-chapter book** (`BOOK` in `frontend/tests/a11y/pages.ts`), by position: 1
«Вступ», 2 «Частина 1, розділ 1», 3 «Частина 1, розділ 2», 4 «Частина 1, розділ 3», 5 «Частина 2,
розділ 1», 6 «Частина 2, розділ 2», 7 «Частина 2, розділ 3», 8 «Частина 2, розділ 4». Every
replacement of «розділ <n>» below uses this table.

## Phase 1: Setup

- [x] T001 Read `CLAUDE.md` (Gotchas in full), `.specify/memory/constitution.md`, and in
  `specs/016-chapter-titles/`: spec.md, research.md, data-model.md, contracts/ui.md. Read whole:
  `frontend/src/history/text.ts`, `frontend/src/history/wayBack.ts`,
  `frontend/src/history/HistoryList.tsx`, `frontend/src/player/chapterNumber.ts`,
  `frontend/src/player/WayBackControl.tsx`, `frontend/src/player/PositionSlider.tsx`,
  `frontend/src/player/PlayerChapterList.tsx`, `frontend/src/components/ChapterList.tsx`,
  `frontend/src/routes/book.tsx`; in `frontend/src/player/PlayerProvider.tsx` the
  `FullPlayerRequests` class, `ANNOUNCEMENTS`, `close()` and every `chapterNumberIn` call; in
  `frontend/src/player/Player.tsx` the `fullPlayerRequests` subscription, the return-focus effect
  and `ViewPosition`. Confirm `curl -s localhost:5080/health` answers and `http://localhost:5173/`
  serves; if not, start `pnpm dev` as the rules above say
- [x] T002 Baseline: run `pnpm --filter frontend test:unit` and `pnpm --filter frontend exec
  playwright test tests/a11y/listening-history.spec.ts tests/a11y/way-back.spec.ts
  tests/a11y/history-devices.spec.ts tests/a11y/player-controls.spec.ts`; note any failure that
  exists before this feature (docs/BACKLOG.md lists known flaky ones), so it is not mistaken for a
  regression later

---

## Phase 2: Foundational

**Purpose**: the naming module, the separator component and one spec helper that every story uses.

- [x] T003 Create `frontend/tests/unit/chapterNames.test.ts` (`node:test`, `node:assert/strict`,
  importing from `../../src/player/chapterNames.ts`). Fixtures: `EIGHT` = the eight titles above with
  positions 1 to 8 in book order; `SHUFFLED` = the same chapters listed 3, 1, 2, 4 to 8 (titles are
  found by position, not by index); `ONE` = `{ chapters:
  [{ position: 1, title: 'Повний запис' }] }`. Cases:
  `chapterTitle(EIGHT, 3)` → «Частина 1, розділ 2»; `chapterTitle(SHUFFLED, 3)` the same;
  `chapterTitle(EIGHT, 99)` → «розділ, якого вже немає» and equals `GONE_CHAPTER`;
  `namesChapter(EIGHT, 1)` → true; `namesChapter(ONE, 1)` → false; `namesChapter(ONE, 2)` → true;
  `placePieces(EIGHT, { chapterPosition: 3, offsetSeconds: 354 })` → `['Частина 1, розділ 2',
  '5:54']`; `placePieces(ONE, { chapterPosition: 1, offsetSeconds: 3753 })` → `['1:02:33']`;
  `placePieces(ONE, { chapterPosition: 2, offsetSeconds: 0 })` → `['розділ, якого вже немає',
  '0:00']`; `joinShown(['a', 'b'])` → «a · b»; `joinHeard(['a', 'b'])` → «a, b»; `joinShown(['a'])`
  → «a»; `chapterCounter(EIGHT, 3)` → «3 з 8»; `chapterCounter(EIGHT, 8)` → «8 з 8»;
  `chapterCounter(ONE, 1)` → null; `chapterCounter(EIGHT, 99)` → null; and that no result of any
  function for `EIGHT` matches `/розділ \d/` except the titles themselves (assert
  `placePieces(EIGHT, …)[0]` equals the title exactly). Run `pnpm --filter frontend test:unit`: it
  fails (no module)
- [x] T004 Create `frontend/src/player/chapterNames.ts` exactly as data-model.md section 1: the
  types `NamedChapters` and `PlaceLike`, the constants `GONE_CHAPTER`, `SHOWN_SEPARATOR`,
  `HEARD_SEPARATOR`, and `chapterTitle`, `namesChapter`, `placePieces`, `joinShown`, `joinHeard`,
  `chapterCounter`. Import only `clockTime` from `./timeInWords.ts`. Doc comment at the top citing
  016 R1 and R2 and saying it is pure so Node's type stripping runs its tests. T003 passes
- [x] T005 [P] Create `frontend/src/components/Separated.tsx`: `export function Separated({ pieces,
  book }: { pieces: readonly string[]; book?: Titled })` returning one `<span>` of the pieces with,
  before every piece but the first, `<span aria-hidden="true">&nbsp;· </span><span
  className="visually-hidden-inline">, </span>` (keys by index), and with `book` given, each piece
  that is one of its chapters' titles in `<span lang={book.language}>` (the `book` and the inline
  hidden comma came with the code review, ddb7510). Doc comment: shown with a centred dot, heard with a comma, because titles hold
  commas (016 R2); the history's details line uses the same pair
- [x] T006 [P] In `frontend/tests/a11y/support.ts` add `export async function heardText(locator:
  Locator): Promise<string>`: `locator.evaluate` that clones the element, removes every descendant
  matching `[aria-hidden="true"]`, and returns its `textContent` with `/\s+/g` collapsed to one space
  and trimmed. Doc comment: what a screen reader hears of a text built from `Separated` and the
  history's arrow, so a spec compares words and not the dot or the arrow's generated content

**Checkpoint**: `pnpm --filter frontend test:unit` green; nothing on screen has changed yet.

---

## Phase 3: User Story 1, every place names its chapter by title (Priority: P1)

**Goal**: FR-001 to FR-010: the history, «Слухати звідси», the way back, its announcements, the
counter, and the one-chapter texts name chapters by title or leave them out.

**Independent test**: spec US1: every kind of entry, the way back and its announcement with the
eight-chapter book; a one-chapter book names no chapter; a gone chapter is «розділ, якого вже
немає».

### Tests first

- [x] T007 [P] [US1] Rewrite the entry tests of `frontend/tests/unit/historyText.test.ts` for
  `entryParts(event, book)`, through two local reading aids `entrySentence(event, book)` and
  `entryHeard(event, book)` that join the parts (after the code review, 0bbd0e1, they live in the
  test file only; `text.ts` exports no string form of a sentence).
  Replace `const same = (position) => position` with the `EIGHT` and `ONE` fixtures of T003 (copied
  into this file, typed as `NamedChapters` imported from `../../src/player/chapterNames.ts`). Keep
  `make()` and every test of `playPlace`, `dayHeading`, `groupByDay` and `whenLine` unchanged.
  Cases, each asserting `entrySentence` and `entryHeard`, and `entryParts` where named:
  segment 3:32 → 3:354 (positions:seconds): parts `{ lead: 'Слухали', first: ['Частина 1, розділ 2',
  '0:32'], after: ['5:54'] }`, shown «Слухали: Частина 1, розділ 2 · 0:32 → 5:54», heard «Слухали:
  Частина 1, розділ 2, 0:32 до 5:54»;
  segment 3:2410 → 4:125: shown «Слухали: Частина 1, розділ 2 · 40:10 → Частина 1, розділ 3 ·
  2:05»;
  segment with `from: null`, to 3:354: «Слухали: Частина 1, розділ 2 · 5:54 → 5:54» (from falls back
  to to, as today);
  pause 3:354: «Пауза: Частина 1, розділ 2 · 5:54», parts `after: null`;
  each cause in `CAUSE_TEXT` (loop as today) for a jump 1:130 → 3:20: «<cause>: Вступ · 2:10 →
  Частина 1, розділ 2 · 0:20», and a jump with `cause: null` uses «Перехід повзунком»;
  chapterAdvanced to 4:0: «Почався: Частина 1, розділ 3», parts `{ lead: 'Почався', first:
  ['Частина 1, розділ 3'], after: null }`;
  timerStop 4:1125: «Таймер сну зупинив: Частина 1, розділ 3 · 18:45»;
  continued 1:30 → 2:120: «Продовжили з іншого пристрою: Вступ · 0:30 → Частина 1, розділ 1 ·
  2:00»; continued with `from: null` to 2:120:
  «Продовжили з іншого пристрою: Частина 1, розділ 1 · 2:00»;
  one-chapter book: segment 1:32 → 1:354 «Слухали: 0:32 → 5:54» (heard «Слухали: 0:32 до 5:54»),
  pause «Пауза: 5:54», jump «Перехід повзунком: 0:32 → 5:54»;
  gone chapter: pause 99:354 in `EIGHT` «Пауза: розділ, якого вже немає · 5:54»; pause 2:354 in
  `ONE` «Пауза: розділ, якого вже немає · 5:54»; chapterAdvanced to 99 «Почався: розділ, якого вже
  немає»;
  and a guard test: for every event above built on `EIGHT`, `entrySentence` does not match
  `/(^|[^,] )розділ \d/` (no «розділ <n>» that is not inside a title).
  Run `pnpm --filter frontend test:unit`: it fails
- [x] T008 [P] [US1] In `frontend/tests/unit/wayBack.test.ts` replace the `wayBackText` import with
  `wayBackPieces`, keep `offerSentence`, and rewrite `describe('the words')` with the `EIGHT` and
  `ONE` fixtures: `wayBackPieces(at(3, 1630), 2, EIGHT)` → `['Повернутися до 27:10', 'Частина 1,
  розділ 2']`; `wayBackPieces(at(3, 1630), 3, EIGHT)` → `['Повернутися до 27:10']`;
  `wayBackPieces(at(1, 185), 1, EIGHT)` → `['Повернутися до 3:05']`; `wayBackPieces(at(1, 3723), 4,
  EIGHT)` → `['Повернутися до 1:02:03', 'Вступ']`; `wayBackPieces(at(1, 1630), 1, ONE)` →
  `['Повернутися до 27:10']`; `offerSentence(at(3, 1630), 2, EIGHT)` → «Можна повернутися до 27:10,
  Частина 1, розділ 2.»; `offerSentence(at(3, 1630), 3, EIGHT)` → «Можна повернутися до 27:10.»;
  `offerSentence(at(1, 1630), 1, ONE)` → «Можна повернутися до 27:10.». Leave every state machine
  test as it is. Run it: it fails
- [x] T009 [P] [US1] Create `frontend/tests/a11y/chapter-titles.spec.ts` with US1's tests (US2's
  are added in T019). Serial, one signed-in session for the file as `player-volume.spec.ts` does
  (`STATE = 'test-results/chapter-titles-state.json'`, `beforeAll` with `signIn`, `test.use({
  storageState: STATE })`). Helpers: `player(page)` = `page.getByRole('region', { name:
  'Програвач' })`; `startChapter(page, title)` as in `listening-history.spec.ts` (goto the book,
  `waitForHydration`, wait for `.session-menu__slot[data-session="signedIn"]`, click `Слухати розділ
  <title>` in main, poll the first `audio` not paused, `collapsePlayer`); `listenFor(page,
  seconds)` copied from `listening-history.spec.ts`; `pause(page)` likewise; `openHistory(page)` =
  `expandPlayer(page)`, click the tab «Історія», expect it selected. Tests:
  (a) «a segment and its pause name the chapter by title» : `startChapter(page, 'Частина 1, розділ
  2')`, listen 3 s, pause, `openHistory`; the first `.history-entry__what` has `heardText` matching
  `/^Слухали: Частина 1, розділ 2, 0:0\d до 0:0\d$/`; the first `[aria-hidden="true"]` span inside
  it has `textContent` « · » (the dot that is drawn; the arrow is generated content and has no
  text); the
  entry's «Слухати звідси» button has the accessible name matching `/^Слухати звідси: Частина 1,
  розділ 2, 0:0\d$/`; and `historyPanel` text content (whole tab) does not match
  `/(^|[^,] )розділ \d/`;
  (b) «the counter under the slider is a bare count»: still expanded,
  `player(page).locator('.player__times > span').nth(1)` has text exactly «3 з 8», and
  `.player__times` has `aria-hidden="true"`;
  (c) «the way back names the chapter by title, and is said that way»: from the state of (a) with
  the full player open, select the tab «Розділи» and press the chapter button named «Вступ» (a
  chapter choice is a jump, 012); the way back button `player(page).getByRole('button', { name:
  /^Повернутися до / })` has the accessible name matching `/^Повернутися до 0:0\d, Частина 1, розділ
  2$/`, its `heardText` the same, and its first `[aria-hidden="true"]` span has text « · »; the player's polite region (`page.locator('[aria-live="polite"]').filter({ hasText:
  'Можна повернутися' })`, or the `__said` init-script collector `history-devices.spec.ts` uses)
  says `/^Розділ: Вступ\. Можна повернутися до 0:0\d, Частина 1, розділ 2\.$/`;
  (d) «a one-chapter book names no chapter»: `const book = await seedSingleChapterBook()` in a
  `try` with `clearSingleChapterBook(book)` in `finally`; goto `/books/${book.slug}`, start it with
  `Слухати розділ ${book.chapterTitle}`, listen 3 s, pause, `openHistory`: the first entry's
  `heardText` matches `/^Слухали: 0:0\d до 0:0\d$/` and contains no `book.chapterTitle`; its play
  button is named `/^Слухати звідси: 0:0\d$/`; the middle span of `.player__times` is empty
  (the way back in a one-chapter book is always in the chapter playing, so its rule is proved by
  T008 alone); collapse, reload the book page, and the listen control in main has the
  accessible name starting «Продовжити: » followed by time in words and not containing
  `book.chapterTitle`; then start it, expand, press «Закрити» in the dock, and the closing message
  `.player-closed` reads `/^Книжку закрито\. Місце збережено: 0:0\d\.$/`;
  (e) «a gone chapter is named as gone, with nothing to play»: before `openHistory`, `page.route`
  `**/api/account/listening-history/${BOOK}` (GET only; `route.fallback()` otherwise) to fetch the
  real response (`route.fetch()`), append to `items` one event `{ id: 'gone-016', kind: 'pause',
  cause: null, from: null, to: { chapterPosition: 99, offsetSeconds: 354 }, occurredAt: <now ISO>,
  endedAt: <now ISO>, durationSeconds: null, revision: 0, deviceId: 'elsewhere-016' }` at index 0,
  and `route.fulfill({ response, json })`; reload the book page (signed in), `openHistory`; the
  entry whose `heardText` is «Пауза: розділ, якого вже немає, 5:54» exists and has no button named
  `/^Слухати звідси/`;
  (f) «passes axe with the new texts»: with the history tab open (state of a), `new AxeBuilder({
  page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])` has no violations and the
  `color-contrast` incompletes passed through `uncheckedContrast(page, incomplete)` from `pages.ts`
  are empty; in particular no `label-content-name-mismatch`.
  Run it: it fails
- [x] T010 [US1] Update the existing specs that assert a position number, using the title table at
  the top and `heardText` (T006) where a text is read from the DOM:
  `frontend/tests/a11y/listening-history.spec.ts`: change `newest()` to return `heardText` of each
  `.history-entry__what` (drop its `replace(' до ', ' → ')`); line 241 → `/^Пауза: Вступ, 0:\d\d$/`;
  242 → `/^Слухали: Вступ, 0:00 до 0:\d\d$/`; 285 → `/^Перехід з нотатки: Частина 1, розділ 1,
  2:\d\d до Вступ, 0:2\d$/`; 327 → `/^Слухали: Вступ, 0:00 до 0:\d\d$/`; 328 → `/^Таймер сну
  зупинив: Вступ, \d+:\d\d$/`; the test title at 331 → «an automatic start of the next chapter is
  «Почався: Частина 1, розділ 1»» and 346 → `toContain('Почався: Частина 1, розділ 1')`; 357 →
  `.filter({ has: page.getByRole('link', { name: /^Слухали: Вступ, 0:00 / }) })` (the link exists
  only after US3; until then use `.filter({ hasText: /Слухали: Вступ/ })` and change it in T030);
  359 → `/^Слухати звідси: Вступ, /`; 369 → `/^Перехід з історії: Частина 1, розділ 1, /`.
  `frontend/tests/a11y/way-back.spec.ts`: `parse()` (116 to 127) becomes «Повернутися до 1:02:03,
  Частина 1, розділ 3» as seconds and a title: regex `/^Повернутися до ([\d:]+)(?:, (.+))?$/`,
  returning `{ seconds, chapter: string | null }`, and `offered()` passes `heardText(wayBack(page))`
  instead of `textContent()`; the `.chapter` expectations at 251, 371 (`toBe(2)`) → `toBe('Частина
  1, розділ 1')`; 286, 408, 447 (`toBe(1)`) → `toBe('Вступ')`; 391 (`toBe(3)`) → `toBe('Частина 1,
  розділ 2')`; 428 → `toBe('Частина 1, розділ 1')`; 311 unchanged (`toBeNull()`); 253 →
  `/^Повернутися до \d+:\d\d, Частина 1, розділ 1$/`; 262 → `/^Розділ: Вступ\. Можна повернутися до
  \d+:\d\d, Частина 1, розділ 1\.$/`.
  `frontend/tests/a11y/history-devices.spec.ts`: 284 → `toHaveAccessibleName(/^Повернутися до
  0:3\d, Вступ$/)`; 289 → `/^Продовжено з іншого пристрою\. Можна повернутися до 0:3\d, Вступ\.$/`;
  299 → `expect(await heardText(<that locator>)).toMatch(/^Продовжили з іншого пристрою: Вступ,
  0:3\d до Частина 1, розділ 1, 2:\d\d$/)`; 330 → the same helper and `/^Продовжили з іншого
  пристрою: (Вступ|Частина \d, розділ \d), \d+:\d\d$/`.
  `frontend/tests/a11y/player-media-session.spec.ts`: 377 → `/^Розділ: Частина 1, розділ 2\. Можна
  повернутися до \d+:\d\d, Частина 1, розділ 1\.$/`; 387 → `/^Розділ: Частина 1, розділ 1\. Можна
  повернутися до \d+:\d\d, Частина 1, розділ 2\.$/`.
  `frontend/tests/a11y/player-controls.spec.ts`: 284 →
  `expanded.locator('.player__times > span').nth(1)` `toHaveText('1 з 8')`; 692 → the same with
  «2 з 8»; 717 → `/^Розділ: Частина 1, розділ 1\. Можна повернутися до \d+:\d\d, Вступ\.$/`; 719 →
  `/^Розділ: Вступ\. Можна повернутися до \d+:\d\d, Частина 1, розділ 1\.$/`; 1062 → `…, Вступ\.$/`
  (position 1); 1110 → `…, Вступ\.$/`.
  `frontend/tests/a11y/player-recovery.spec.ts`: 308 → `/^Розділ: Частина 1, розділ 3\. Можна
  повернутися до \d+:\d\d, Вступ\.$/`.
  `frontend/tests/a11y/player-sleep-timer.spec.ts`: 1162 and 1211, `розділ 1\\.$` / `розділ 1\.$`
  at the end → `Вступ\\.$` / `Вступ\.$`.
  Line numbers are from `main` at f9e9a6e; find each by its string if they moved. Then grep
  `frontend/tests` for `/(^|[^,] )розділ (\\d|\d|\(\\d)/` and confirm the only hits left are
  `Слухати розділ ${…}`, `Наступний розділ: …`, `Попередній розділ: …` and the sleep timer's texts.
  These specs fail until T011 to T018 are done

### Implementation

- [x] T011 [US1] In `frontend/src/history/text.ts`: remove `NumberOf` and `place()`; import
  `chapterTitle`, `placePieces`, `joinShown`, `joinHeard` and the type `NamedChapters` from
  `../player/chapterNames.ts`; change `EntryParts` to `{ lead: string; first: string[]; after:
  string[] | null }` and `entryParts(event, book)` to research R3's table (the `segment` same-chapter
  test stays `from.chapterPosition === event.to.chapterPosition`, `after` then `[clockTime(to)]`);
  `entrySentence` and `entryHeard` were added here and removed in the code review (0bbd0e1): the
  list renders from `entryParts` alone, as data-model.md section 2 now says. Update the module doc
  comment (016 R3). T007 passes
- [x] T012 [US1] In `frontend/src/history/wayBack.ts`: replace `wayBackText` with
  `wayBackPieces(target, currentChapterPosition, book: NamedChapters): string[]` and change
  `offerSentence(target, currentChapterPosition, book)` per data-model.md section 3, importing
  `chapterTitle`, `namesChapter`, `joinHeard` and `NamedChapters` from `../player/chapterNames.ts`.
  Update both doc comments to the new examples («Повернутися до 27:10 · Частина 1, розділ 2»,
  «Можна повернутися до 27:10, Частина 1, розділ 2.»). T008 passes
- [x] T013 [US1] In `frontend/src/history/HistoryList.tsx`: remove the `numberOf` memo and the
  `chapterNumberIn` import; render the sentence as `{lead}: <Separated pieces={first} book={book} />` and,
  when `after` is not null, the existing arrow span, the hidden « до » and `<Separated
  pieces={after} book={book} />`;
  name «Слухати звідси» `` `${HISTORY_TEXT.playFrom}: ${joinHeard(placePieces(book,
  place))}` ``. Rewrite the component's doc comment's example to «Частина 1, розділ 2, 27:10 до
  Вступ, 3:05» and drop the sentence about the position number
- [x] T014 [US1] In `frontend/src/player/usePlayer.ts`, `useWayBack()` returns `{ direction, pieces:
  wayBackPieces(offer.target, state.chapterPosition, state.book) }` (drop `chapterNumberIn`); in
  `frontend/src/player/WayBackControl.tsx` render `<Separated pieces={offer.pieces} book={state.book ?? undefined} />` in place of
  `{offer.text}`. Grep `frontend/src` for other readers of `useWayBack().text` and move them to
  `pieces` (`Player.tsx` reads only `!== null`)
- [x] T015 [US1] In `frontend/src/player/PlayerProvider.tsx`: the two `chapterNumberIn(...)`
  arguments to `ANNOUNCEMENTS.wayBack` become the book (`current.book`, `book`); update the doc
  comments of `wayBack` and `continued` to «Можна повернутися до 27:10, Частина 1, розділ 2.» and
  «Продовжено з іншого пристрою. Можна повернутися до 0:30, Вступ.»; `ANNOUNCEMENTS.closed` becomes
  `(place: string) => \`Книжку закрито. Місце збережено: ${place}.\``, and `close()` passes
  `joinHeard(placePieces(<the closing book>, place))` (read how `title` is computed there today and
  use the same book). Remove the `chapterNumberIn` import
- [x] T016 [US1] Counter: in `frontend/src/player/PositionSlider.tsx` type `chapterOf` as `string |
  null` (doc comment «3 з 8», or null for a book of one chapter) and render `<span>{chapterOf ??
  ''}</span>`; in `frontend/src/player/Player.tsx` `ViewPosition` takes `book` and `chapterPosition`
  and passes `chapterCounter(book, chapterPosition)`; the call site passes `book` and
  `state.chapterPosition` instead of `index + 1` and `chapters.length`
- [x] T017 [US1] One-chapter texts (contracts/ui.md section 6): in
  `frontend/src/components/ListenControl.tsx` the continue text is `` `Продовжити:
  ${offer.chapterTitle}, ${elapsedInWords(offer.offsetSeconds)}` `` when `book.chapters.length >
  1`, else `` `Продовжити: ${elapsedInWords(offer.offsetSeconds)}` ``; in
  `frontend/src/library/ContinueCard.tsx` the name drops `${chapterTitle}, ` for a one-chapter book
  and the `.continue__stopped` paragraph is not rendered for one. Use `namesChapter(book,
  position)` from `../player/chapterNames` for both, so the rule is the module's
- [x] T018 [US1] Delete `frontend/src/player/chapterNumber.ts`; `grep -rn "chapterNumber"
  frontend/src` finds nothing. Run `pnpm --filter frontend test:unit`, then `pnpm --filter frontend
  exec playwright test tests/a11y/chapter-titles.spec.ts tests/a11y/listening-history.spec.ts
  tests/a11y/way-back.spec.ts tests/a11y/history-devices.spec.ts tests/a11y/player-controls.spec.ts
  tests/a11y/player-media-session.spec.ts tests/a11y/player-recovery.spec.ts
  tests/a11y/player-sleep-timer.spec.ts tests/a11y/player-close.spec.ts
  tests/a11y/home-continue.spec.ts tests/a11y/library.spec.ts`; fix until green; `pnpm format:check
  && pnpm lint && pnpm build`. Commit `feat(web): name chapters by their titles`

**Checkpoint**: US1 complete and shippable alone.

---

## Phase 4: User Story 2, chapter lists without a number column (Priority: P2)

**Goal**: FR-011 to FR-013.

**Independent test**: spec US2 at 1440, 1024 and 390 pixels wide.

- [x] T019 [US2] Add to `frontend/tests/a11y/chapter-titles.spec.ts` (signed in, as the file is):
  (g) for each viewport 1440 × 900, 1024 × 768, 390 × 844: goto the book page, `waitForHydration`;
  `page.locator('.chapters__number')` has count 0; every `.chapters__item` (8) has no child whose
  trimmed text is only digits (evaluate: `[...li.children].some(c => /^\d+$/.test(c.textContent
  .trim()))` is false for all); the `<ol>` keeps `role="list"` and `getByRole('main').getByRole('list')`
  containing them has 8 `listitem`s; every `.chapters__title` has `scrollWidth <= clientWidth` and
  computed `text-overflow` not `ellipsis`; `document.documentElement.scrollWidth <= innerWidth`;
  (h) the same three viewports with a book started from «Частина 1, розділ 2» and the full player
  expanded on the tab «Розділи»: `.player__chapter-number` count 0; each `.player__chapter-button`
  has exactly two element children (`.player__chapter-title`, `.player__chapter-duration`); the
  button with `aria-current="true"` has the accessible name «Частина 1, розділ 2», and its computed
  `border-top-color` differs from that of a button without `aria-current` (today's highlight
  kept);
  (i) a long title wraps: `page.evaluate` sets the text of the first `.chapters__title` to «Дуже
  довга назва розділу, яка має переноситися на кілька рядків і не обрізатися ніде на сторінці»
  at 390 × 844; its `getClientRects().length` is greater than 1 and `scrollWidth <= clientWidth`;
  and with the full player expanded, the same text set on `.player__heading` gives a height of more
  than one line (`getBoundingClientRect().height` greater than 1.5 times its computed
  `line-height`) and `scrollWidth <= clientWidth`;
  (j) axe at 390 × 844 on the book page and on the expanded player's «Розділи»: no violations, no
  unexplained `color-contrast` incompletes (`uncheckedContrast`).
  Run it: (g) to (i) fail
- [x] T020 [US2] In `frontend/src/components/ChapterList.tsx` remove the `.chapters__number` span
  and the `index` parameter of the map if nothing else uses it; correct the `role="list"` comment
  (the list draws no markers, and WebKit drops the role from a list without them) and the class doc
  comment's "start button first, then the number, the title and the duration" and "The visible number
  is hidden from assistive technology…" sentences. In `frontend/src/styles/catalogue.css` set the
  four grids as contracts/ui.md section 3's table, remove `.chapters__number { grid-area: number }`
  and `.chapters__number` from the shared colour rule (leave `.chapters__duration`), and update the
  table comment above `.chapters__list` and the phone comment ("beside the number")
- [x] T021 [US2] In `frontend/src/player/PlayerChapterList.tsx` remove the `.player__chapter-number`
  span and the map's `index`, and the doc comment's "the number is the list's own" stays true (the
  list still numbers its items for a screen reader); in `frontend/src/styles/player.css`
  `.player__chapter-button` gets `grid-template-columns: minmax(0, 1fr) auto`, its comment "Title and
  duration in fixed columns…", and `.player__chapter-number,` leaves the colour rule. Restart `pnpm
  dev` (stylesheets changed), run `chapter-titles.spec.ts`, `player-layout.spec.ts`,
  `book-progress.spec.ts`, `target-size.spec.ts`, `contrast.spec.ts`; fix until green; `pnpm
  format:check && pnpm lint && pnpm build`. Commit `feat(web): drop the number column from chapter
  lists`

**Checkpoint**: US1 and US2 complete.

---

## Phase 5: User Story 3, a history entry leads to its chapter (Priority: P2)

**Goal**: FR-014 to FR-022.

**Independent test**: spec US3 from the player on another page, from the player on the book page,
from the book page's own section, by pointer and by keyboard; «Слухати звідси» unchanged.

### Tests first

- [x] T022 [P] [US3] Create `frontend/tests/unit/chapterAnchor.test.ts` importing from
  `../../src/catalogue/chapterAnchor.ts`: `chapterAnchorId(3)` → «chapter-3»; `CHAPTERS_ANCHOR_ID`
  → «chapters»; `chapterHref('stratehiia-i-taktyka-liderstva', 3)` →
  «/books/stratehiia-i-taktyka-liderstva#chapter-3»; `chapterHref('a b', null)` → «/books/a%20b#chapters»;
  `chapterFromHash('#chapter-3')` → 3; `'#chapter-12'` → 12; null for `''`, `'#'`, `'#chapters'`,
  `'#chapter-0'`, `'#chapter-03'`, `'#chapter-x'`, `'#chapter-3a'`, `'chapter-3'`, `'#main'`. Run
  it: it fails
- [x] T023 [P] [US3] Create `frontend/tests/a11y/history-link.spec.ts`. Serial, one signed-in
  session for the file (`STATE = 'test-results/history-link-state.json'`) and helpers as T009
  (copy them, plus `heardText`, `expandPlayer`, `collapsePlayer` from `support.ts`). `beforeAll`
  after sign-in: in one page, `startChapter(page, 'Частина 1, розділ 2')`, listen 4 s, pause; that
  makes a segment entry whose play place is in position 3. Constants `ROW = '#chapter-3'`,
  `ENTRY = /^Слухали: Частина 1, розділ 2, 0:00 до 0:0\d$/`. Helper `entryLink(scope)` =
  `scope.getByRole('link', { name: ENTRY }).first()`. Helper `toHome(page)` =
  `page.evaluate(() => (window as any).__reactRouterDataRouter.navigate('/'))` then wait for the
  landing `h1`. Helper `expectArrived(page)`: `expect(page).toHaveURL(new
  RegExp(\`/books/${BOOK}#chapter-3$\`))`; `page.locator(ROW)` has class
  `chapters__item--arrived` and is focused (`toBeFocused()`); its bounding box lies within the
  viewport and above the player bar's top (`page.locator('section[aria-label="Програвач"]
  .player__bar').boundingBox()`); `page.locator('.chapters__item--arrived')` has count 1; the
  player toggle «Розгорнути програвач» has `aria-expanded="false"`; `#main` has no `inert`. Tests:
  (a) «from the full player on another page, the entry folds it and opens the chapter»: goto the
  book, start the book from «Частина 1, розділ 2» again (so the player is loaded), `toHome`,
  `expandPlayer`, tab «Історія», click `entryLink(player)` → `expectArrived`;
  (b) «the same by keyboard»: as (a) but `entryLink(player).focus()` and `page.keyboard.press
  ('Enter')` → `expectArrived`;
  (c) «from the full player on the book page itself»: goto the book page, start playback, expand,
  tab «Історія», set `window.__marker = 1`, click the entry → `expectArrived`, and
  `window.__marker` is still 1 (no reload);
  (d) «from the book page's own history section, without touching playback»: goto the book page,
  start «Частина 1, розділ 2» from its row and `collapsePlayer` (the press opens the full player),
  set `window.__marker = 1`, note `currentTime` of the first `audio`, scroll to
  `getByRole('region', { name: 'Історія прослуховування' })` and click its first entry link
  matching `ENTRY` → `expectArrived`; `window.__marker` is still 1 (no reload), the section is still
  present, the first `audio` is still not paused, the bar still names «Частина 1, розділ 2», and
  `currentTime` is not below the noted value (FR-022);
  (e) ««Слухати звідси» still plays from the place and does not navigate»: on the book page's
  section, press the entry's button named `/^Слухати звідси: Частина 1, розділ 2, 0:0\d$/`; the URL
  stays `/books/${BOOK}` with no hash, `document.querySelector('audio').paused` polls to false, and
  no row has `chapters__item--arrived`; also its box is above the stretched link (an
  `elementFromPoint` at the button's centre returns the button or a descendant);
  (f) «the whole card is the link»: click the entry's `.history-entry__when` line → `expectArrived`;
  (g) «a modified click leaves the player as it was»: expanded on the home page, `entryLink`
  click with `modifiers: ['ControlOrMeta']` while listening for `context.waitForEvent('page')`; the
  new page's URL ends with `#chapter-3`; the original page's toggle still has `aria-expanded="true"`;
  close the new page;
  (h) «opening the address directly highlights the row»: `page.goto(\`/books/${BOOK}#chapter-3\`)`,
  `waitForHydration`; `#chapter-3` has the class and is in the viewport; it is not required to be
  focused (POP);
  (i) «without scripts the address still opens at the row»: a new context `{ storageState: STATE,
  javaScriptEnabled: false }`, goto the same address; `#chapter-3`'s top is within the viewport
  (`boundingBox().y` between 0 and `innerHeight`), and no row has the class;
  (j) «a gone chapter leads to the list's heading»: route the history read as T009 (e), with the
  gone event made a `segment` from 99:0 to 99:354 so its play place is gone; on the book page's
  section the link named «Слухали: розділ, якого вже немає, 0:00 до 5:54» has `href` ending
  `#chapters`; clicking it focuses `#chapters` (the «Розділи» heading), and no row has the class;
  (k) «calm: nothing animates, reduced motion or not»: after (d)'s arrival, `page.locator(ROW)
  .evaluate(el => el.getAnimations().length)` is 0 with `page.emulateMedia({ reducedMotion:
  'no-preference' })` and with `'reduce'`; and `document.documentElement` computed
  `scroll-behavior` is not `smooth`;
  (l) «the mark is a shape, survives forced colours, and combines with the playing row»: start
  «Частина 1, розділ 2» so its row is also `aria-current`, then arrive as (d); the row's computed
  `border-inline-start-width` is `4px` and `border-top-width` is `1px`, and its
  `border-inline-start-color` equals the computed `color` of a probe element styled `color:
  var(--link)` (append, read, remove); then `emulateMedia({ forcedColors: 'active' })`: the width is
  still `4px`, the style `solid`, and the colour not `rgba(0, 0, 0, 0)`;
  (m) «a short window still folds the player»: at 1280 × 400 (the view in flow, the page not
  inert; CLAUDE.md), expand on the home page, «Історія», click the entry → `expectArrived` (the
  `#main` inert check passes trivially; the toggle's `aria-expanded="false"` is the point);
  (n) «the entry and the destination pass axe»: with the player's «Історія» open, and after
  arriving at the row (at 1440 × 900 and 390 × 844): no violations for the wcag tags, and
  `uncheckedContrast(page, incomplete)` empty for `color-contrast`; the entry link's box is at
  least 44 tall and «Слухати звідси» at least 44 × 44; with the link focused by keyboard the entry
  (`.history-entry`) has a computed `outline-style` of `solid`.
  Run it: it fails

### Implementation

- [x] T024 [US3] Create `frontend/src/catalogue/chapterAnchor.ts` per data-model.md section 4 (no
  imports, doc comment citing 016 R9). T022 passes
- [x] T025 [US3] Full-player collapse (data-model.md section 5, research R12) in
  `frontend/src/player/PlayerProvider.tsx`: export `FullPlayerRequest`, change
  `FullPlayerRequestSource` and `FullPlayerRequests` to carry it, `openFullPlayer: (opener) =>
  fullPlayer.emit({ kind: 'open', opener })`, and add `collapseFullPlayer` to the context type (doc
  comment from data-model.md) and value. In `frontend/src/player/Player.tsx` the subscriber
  branches: `open` as today; `collapse` sets `returnFocus.current = null`, `focusHeading.current =
  false`, `setExpanded(false)`. Grep `frontend/src` and `frontend/tests` for `fullPlayerRequests` and
  `openFullPlayer` and confirm no other subscriber needs changing
- [x] T026 [US3] In `frontend/src/components/ChapterList.tsx` every `<li>` gets
  `id={chapterAnchorId(chapter.position)}` and `tabIndex={-1}`; `const hydrated = useHydrated()`
  (from `../useHydrated`), `const { hash } = useLocation()` (react-router), `const arrived = hydrated
  ? chapterFromHash(hash) : null`; the row whose position equals `arrived` adds the class
  `chapters__item--arrived` (build the class list so it combines with `--stopped`). Doc comment
  paragraph: arriving from a history entry (016 FR-018, FR-019, R11), why after hydration and not
  `:target`. In `frontend/src/routes/book.tsx` the «Розділи» `<h2>` gets `id={CHAPTERS_ANCHOR_ID}`
  and `tabIndex={-1}`
- [x] T027 [US3] In `frontend/src/styles/catalogue.css`, after the `aria-current` rule, add the
  `.chapters__item--arrived` rules of contracts/ui.md section 4 (the phone padding inside the
  existing `max-width: 39.99em` block, the forced-colours rule inside the existing forced-colours
  block), with a comment: the mark of a chapter arrived at from the history, a shape not a colour,
  distinct from the playing and stopped rows, still. In `frontend/scripts/check-design-tokens.mjs`
  add to `CONTRAST_FLOORS` `['--link', '--ground', 3, '016 FR-019, the arrival bar on a chapter
  row']` and `['--link', '--badge-listen', 3, '016 FR-019, the arrival bar on the stopped row']`;
  add the same two pairs, with their measured ratios (11.04, 8.92), to the contrast table in
  `specs/003-visual-identity/data-model.md` in its existing format. `pnpm lint` passes
- [x] T028 [US3] Create `frontend/src/catalogue/useChapterArrival.ts`: `export function
  useChapterArrival(): void` per research R10, with `useLocation` and `useNavigationType`; an
  exported helper `arrivalTarget(hash: string): HTMLElement | null` returning
  `document.getElementById(chapterAnchorId(n))` for `chapterFromHash(hash) === n`, the
  `CHAPTERS_ANCHOR_ID` element for exactly `#chapters`, else null; the effect, keyed on
  `location.key`, does nothing unless `isArrival(navigationType, location.state)` (a PUSH, or a REPLACE
  carrying `CHAPTER_ARRIVAL`, added in the code review, ddb7510) and `arrivalTarget` returns an
  element, then `focus({ preventScroll: true })` and `scrollIntoView({ block: 'center' })`. In
  `frontend/src/routes/book.tsx` call `useChapterArrival()` in `Book`, and make the existing
  arrival effect return early when `arrivalTarget(location.hash) !== null` (add `location.hash` to
  its dependencies). Comment the early return: the destination takes focus instead (016 FR-018)
- [x] T029 [US3] The entry as a link (contracts/ui.md section 2, research R8): in
  `frontend/src/history/HistoryList.tsx` wrap the sentence's content in `<Link
  className="history-entry__link" to={chapterHref(book.slug, playable ? place.chapterPosition :
  null)} state={CHAPTER_ARRIVAL} onClick={follow}>`, where `follow(event)` calls `player.collapseFullPlayer()` only when
  `event.button === 0` and no `metaKey`, `ctrlKey`, `shiftKey` or `altKey`; take `collapseFullPlayer`
  from `usePlayer()`. Extend the doc comment: the whole entry is a link to the chapter on the book
  page (016 FR-014 to FR-017), stretched over the card, with «Слухати звідси» above it. In
  `frontend/src/styles/player.css` apply the style table of contracts/ui.md section 2 next to the
  existing `.history-entry` rules (the forced-colours line inside the existing forced-colours block
  of that section), with comments as `.book-card` has
- [x] T030 [US3] In `frontend/tests/a11y/listening-history.spec.ts` change the temporary filter from
  T010 (line 357) to `.filter({ has: page.getByRole('link', { name: /^Слухали: Вступ, 0:00 / }) })`.
  Restart `pnpm dev`; run `pnpm --filter frontend test:unit` and `pnpm --filter frontend exec
  playwright test tests/a11y/history-link.spec.ts tests/a11y/chapter-titles.spec.ts
  tests/a11y/listening-history.spec.ts tests/a11y/history-devices.spec.ts
  tests/a11y/player-full-open.spec.ts tests/a11y/book.spec.ts tests/a11y/target-size.spec.ts
  tests/a11y/contrast.spec.ts tests/a11y/high-contrast.spec.ts tests/a11y/signed-in.spec.ts`; fix
  until green; `pnpm format:check && pnpm lint && pnpm build`. Commit `feat(web): lead from a history
  entry to its chapter`

**Checkpoint**: all three stories complete.

---

## Phase 6: Polish and cross-cutting

- [x] T031 [P] Update `CLAUDE.md` Gotchas with one entry: a chapter is named only through
  `frontend/src/player/chapterNames.ts` (title, gone words, the one-chapter rule), and a place is
  shown with « · » and heard with «, » through `Separated`, so a spec reads such text with
  `heardText` from `support.ts`, never `textContent`; the book page's chapter rows carry
  `id="chapter-<position>"`, the highlight follows the router's hash after hydration because
  `:target` does not follow `pushState`, and a history entry is a stretched link with «Слухати
  звідси» lifted (the `BookCard` gotcha applies). Then `pnpm exec prettier --write CLAUDE.md` and
  `pnpm exec prettier --check CLAUDE.md`
- [x] T032 [P] Create `specs/016-chapter-titles/manual-verification.md` in the style of
  `specs/015-player-volume-close/manual-verification.md`: VoiceOver on macOS with Safari, VoiceOver
  on iOS and TalkBack on Android: a history entry heard as «Слухали: Частина 1, розділ 2, 0:32 до
  5:54» (the dot not read), the way back's name and its announcement, the link in the rotor's links
  list, arriving on the row (the row read whole, the next swipe or Tab reaching «Слухати розділ …»),
  and the counter not read. In `docs/BACKLOG.md` add a row `| 016 chapter titles | \`specs/016-
  chapter-titles/manual-verification.md\`: VoiceOver, TalkBack |` to the deferred table, then
  `pnpm exec prettier --write docs/BACKLOG.md`
- [x] T033 Run the full checks once: `dotnet format backend/VoxLib.slnx --verify-no-changes`,
  `dotnet test backend/VoxLib.slnx`, `pnpm --filter frontend test:unit`, `pnpm format:check && pnpm
  lint && pnpm build`, and the whole browser suite `pnpm --filter frontend test:a11y` (restart the
  API first: the account rate limit is in memory). Fix anything this feature broke; record anything
  T002 found already failing
- [x] T034 Screenshots, checked by eye (owner rule): write a throwaway Playwright script under
  `frontend/test-results/016-screens/` (gitignored, never committed) that, signed in as in
  `session-fixture.ts` with some history in the eight-chapter book (listen to «Частина 1, розділ 2»
  and «Вступ», jump once with the slider), captures at 1440 × 900, 1024 × 768 and 390 × 844, full
  page: the book page (chapter list with the playing row, the stopped row, and the history section);
  the book page arrived at `#chapter-3` (the bar on the row, with the row also playing and,
  separately, not playing); the expanded player with «Розділи» (no numbers, the playing chapter, the
  counter «3 з 8»); the expanded player with «Історія» (entries with « · » and the arrow, hovered
  and keyboard focused); the bar with the way back offered for another chapter; and a one-chapter
  fixture book's expanded player (no counter) and history. Open every image and look for overlap,
  clipping, misalignment, a word cut short, a title not wrapping, a row whose content moved when
  the bar appeared, colour that leaves the roles. Fix what is wrong and capture again. List in
  `manual-verification.md` the date, the widths and "checked by eye, nothing wrong" or what was
  fixed
- [x] T035 Tick every task here, and commit `docs(web): record the 016 verification`

---

## Dependencies

- T001, T002 before everything.
- Foundational: T003 → T004; T005, T006 beside them. All before US1.
- US1: T007, T008, T009, T010 before T011 to T017; T011 → T013; T012 → T014 → T015; T016, T017 after
  T004; T018 last.
- US2 after US1 (T019 extends T009's file): T019 → T020, T021; T021 last.
- US3 after US2 (`ChapterList.tsx`, `catalogue.css` again): T022, T023 first; T024 → T026 → T028;
  T025 before T029; T027 after T026; T030 last.
- Polish after the three stories; T033 before T034; T035 last.

## Parallel examples

- Foundational: T005 and T006 beside T003 and T004.
- US1: T007, T008 and T009 together (three test files); T016 and T017 together after T011 to T015.
- US3: T022 and T023 together; T025 beside T024.
- Polish: T031 and T032 together.

## Implementation strategy

1. **MVP**: Phases 1 and 2 and US1: every place names its chapter; shippable alone.
2. **Then** US2 (the lists) and US3 (the link), in the same branch and pull request.
3. Polish, the full run and the screenshots before the feature is called done.
