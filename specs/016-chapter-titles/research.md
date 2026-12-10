# Research: Chapters Named by Their Titles

Decisions taken while planning, each with what was rejected and why. Numbers are referenced from
plan.md, data-model.md, contracts/ui.md and tasks.md as R1, R2 and so on. The clarifications of
2026-12-10 in spec.md are taken as given here.

## R1. One pure module names chapters, and the position number goes

**Decision**: `frontend/src/player/chapterNames.ts` (new, pure, no React, sibling imports with
`.ts`) replaces `frontend/src/player/chapterNumber.ts`, which is deleted with its last caller. It
takes the book's chapters structurally (`{ chapters: readonly { position; title }[] }`), so it
needs no import of the API types and runs under `node --test`. It answers four questions:

- `chapterTitle(book, position)`: the title, or `GONE_CHAPTER` («розділ, якого вже немає») when the
  book has no chapter at that position (clarification 2).
- `namesChapter(book, position)`: false exactly when the book has one chapter and the position is
  that chapter's (clarification 3); a gone chapter is always named.
- `placePieces(book, place)`: `[title, clock]` or `[clock]`, the clock from `clockTime`.
- `chapterCounter(book, position)`: «3 з 8», or null for a book of one chapter or a position the
  book does not have.

Every caller of `chapterNumberIn` (`HistoryList.tsx`, `usePlayer.ts` `useWayBack`, two places in
`PlayerProvider.tsx`) moves to it; `Player.tsx` takes the counter from it.

**Why**: the three texts that went wrong (history, way back, announcements) all asked one function
for a number. One module for the replacement keeps the one-chapter rule and the gone-chapter words
in one place, and the unit tests prove them once.

**Rejected**: keeping `NumberOf` and passing a title function beside it (two parameters that must
agree); computing names in each component (the one-chapter rule would be written five times).

## R2. A place is shown with a centred dot and heard with a comma

**Decision**: a place is an array of pieces. Shown, the pieces are joined by « · »; heard, by «, ».
Pure helpers `joinShown(pieces)` and `joinHeard(pieces)` live in `chapterNames.ts`. In markup a new
component `frontend/src/components/Separated.tsx` draws the pieces inside one `<span>` with, between
two of them, `<span aria-hidden="true">&nbsp;· </span><span className="visually-hidden-inline">,
</span>`: the pattern of the history's details line, with the comma as inline hidden text drawn at
no size (`font-size: 0`), so neither the wrapping element nor a flex container around it puts a
space before the comma in the accessible name, and the no-break space keeps the dot with the piece
before it. Given the optional `book` the pieces came from, a piece that is one of its chapters'
titles is wrapped in `<span lang={book.language}>`, as a title is everywhere else; a time and
`GONE_CHAPTER` stay in the page's language. A screen reader therefore hears «Частина 1, розділ 2,
5:54» while the eye reads «Частина 1, розділ 2 · 5:54».

**Why**: titles hold commas («Частина 1, розділ 2»), so a comma between title and time is ambiguous
on screen («Частина 1, розділ 2, 40:10»); the owner's own example used the dot. To the ear the
comma is natural and the dot is not: screen readers disagree on whether and how they say U+00B7.

**Rejected**: a dot in plain text everywhere (VoiceOver and NVDA differ on reading it, and it
would reach the announcement too); guillemets around the title («Пауза: «Частина 1, розділ 2»,
5:54»: heavy, and nested quotes inside the continue button's «book title»); commas everywhere (the
ambiguity above); a dash (the project writes none).

## R3. The history's sentences are a lead and pieces

**Decision**: `entryParts(event, book)` in `frontend/src/history/text.ts` returns `{ lead, first,
after }`: `lead` the words before the colon («Слухали», «Пауза», a cause, «Почався», «Таймер сну
зупинив», «Продовжили з іншого пристрою»), `first` the pieces after it, and `after` the pieces after
the arrow or null. The rules (FR-004):

| Kind              | `lead`                           | `first`                         | `after`                                                        |
| ----------------- | -------------------------------- | ------------------------------- | -------------------------------------------------------------- |
| `segment`         | `Слухали`                        | `placePieces(from ?? to)`       | `[clock(to)]` in the same chapter, else `placePieces(to)`       |
| `pause`           | `Пауза`                          | `placePieces(to)`               | null                                                           |
| `jump`            | `CAUSE_TEXT[cause ?? 'slider']`  | `placePieces(from ?? to)`       | `placePieces(to)`                                              |
| `chapterAdvanced` | `Почався`                        | `[chapterTitle(to)]`            | null                                                           |
| `timerStop`       | `Таймер сну зупинив`             | `placePieces(to)`               | null                                                           |
| `continued`       | `Продовжили з іншого пристрою`   | `placePieces(from ?? to)`       | `placePieces(to)` when `from` is not null, else null            |

The list renders `lead`, «: », `<Separated pieces={first} book={book} />`, and for `after` the
existing arrow span, the hidden « до » and `<Separated pieces={after} book={book} />`. There is no
string form of the sentence in the code: the shown text («Слухали: Частина 1, розділ 2 · 0:32 →
5:54») and the heard one, which is the entry link's name («Слухали: Частина 1, розділ 2, 0:32 до
5:54»), come from that markup, and the browser suite asserts the link's real accessible name.

«Почався» always names its chapter, even in a book of one (where it cannot occur): a sentence
«Почався» with nothing after it would say nothing.

**Why**: one shape for every kind keeps the rendering one branch, and with the markup the only
consumer of the parts, the name a test asserts is the name the page builds.

**Rejected**: «Почався розділ «Частина 1, розділ 3»» (the word «розділ» twice), «Наступний розділ:
…» (reads as a control, which the player's next-chapter button already is), «Далі: …» (vague).

## R4. The way back and its announcements

**Decision**: `wayBackPieces(target, currentChapterPosition, book)` in `frontend/src/history/wayBack.ts`
replaces `wayBackText`: `['Повернутися до 27:10', title]` when the target is in another chapter and
`namesChapter` is true, else `['Повернутися до 27:10']`. `offerSentence(target, current, book)` is
`Можна ` + `joinHeard(pieces)` with its first letter lowered + «.». `useWayBack()` returns `{ direction,
pieces }`; `WayBackControl` renders `<Separated pieces={pieces} book={book} />` after its icon, so its name is
«Повернутися до 27:10, Частина 1, розділ 2». `ANNOUNCEMENTS.wayBack` and `ANNOUNCEMENTS.continued`
keep their shapes, called with the book instead of a number function.

**Why**: the owner asked for the time first and the title as what identifies the chapter; «до» then
governs the time, which is grammatical, where «до Частина 1» would not be.

**Rejected**: «Повернутися до: Частина 1, розділ 2 · 27:10» (the colon after «до» reads as a
fragment); naming the chapter even when it is the one playing (today's rule, kept: the listener is
in it).

## R5. The one-chapter rule beyond the history (clarification 3)

**Decision**: the texts that name a place by title already take `namesChapter` too:

- `ListenControl.tsx`: «Продовжити: <title>, <time in words>», or «Продовжити: <time in words>».
- `ContinueCard.tsx`: the name «Продовжити «<book>»: <title>, <time in words>», or «Продовжити
  «<book>»: <time in words>»; the «Ви зупинилися: <title>» line is not rendered for a one-chapter
  book.
- `PlayerProvider.tsx` `close()`: `ANNOUNCEMENTS.closed(place)` takes the heard place
  (`joinHeard(placePieces(book, place))`), giving «Книжку закрито. Місце збережено: 12:05.» in a book of
  one chapter and «… Вступ, 12:05.» otherwise. These texts are plain strings heard and shown alike,
  so they use the comma (R2) as they do today.

**Why**: the owner's rule is "altogether". These texts already use titles, so only the one-chapter
case changes, and nothing in an eight-chapter book moves.

**Rejected**: leaving them (a one-chapter book would say «Продовжити: Повний запис, …» on its page
while its history says «Слухали: 0:32 → 5:54»).

## R6. The counter is «3 з 8», hidden from assistive technology

**Decision**: `ViewPosition` in `Player.tsx` passes `chapterCounter(book, state.chapterPosition)`
to `PositionSlider` as `chapterOf`, now `string | null`; null renders an empty middle `<span>` so
the two times keep their places. The line `.player__times` stays `aria-hidden="true"`
(clarification 4).

**Rejected**: «3-й з 8» (an ordinal adds nothing a sighted listener needs); an accessible «Запис 3
з 8» (a technical word, rejected by the owner); dropping the counter (the owner kept it).

## R7. The number columns go from both lists

**Decision**: `ChapterList.tsx` loses `.chapters__number` and `PlayerChapterList.tsx` loses
`.player__chapter-number`; the grids lose the column (contracts/ui.md section 3). The `role="list"`
on the book page's `<ol>` stays (WebKit drops the role from a list with `list-style: none`), and its
comment is corrected. Titles already wrap (`overflow-wrap: anywhere`) in both lists and in the
expanded heading `.player__heading`; nothing truncates them there. The bar's `.player__chapter` ends
in an ellipsis on purpose (the bar is one row high, and the whole title stays in the accessibility
tree); it is not changed (spec FR-012 and its edge case).

**Why**: the list already gives each item its position to a screen reader («3 of 8»), so the
column was for the eye only, and it is the column that clashes.

## R8. A history entry is a card with a stretched link

**Decision**: the sentence becomes an `<a>` (React Router `Link`) inside `.history-entry__what`, with
class `history-entry__link`. Its `::after` is stretched over the whole entry (`position: absolute;
inset: 0`), the entry is `position: relative`, and «Слухати звідси» is lifted above it with
`position: relative; z-index: 1`, the `BookCard` pattern and its CLAUDE.md gotcha. The focus ring is
the card's (`.history-entry:has(.history-entry__link:focus-visible)`), the link's own outline
colour transparent, as `.book-card` does. Hover: the card's fill goes to `--surface` and the
sentence is underlined. The link is a flex box at least `--target-min` tall, so its own box is a
44-pixel target as `target-size.spec.ts` measures it.

The link's name is its content, which is the heard sentence (R3). No `aria-label`, no hidden tail.

**Why**: a real link keeps everything a link gives (a new tab, the address in the status bar, voice
control's "click link", the screen reader's links list) and costs no script to follow. The stretched
pseudo-element makes the whole card the target without nesting a button inside a link.

**Rejected**: wrapping the `<li>` content in `<a>` (a button inside a link is invalid and breaks
both); a click handler on the `<li>` (not a link to anything, no keyboard stop); a hidden tail such
as «, показати в книжці» (every entry twice as long to hear, the links list repeating one phrase; the
destination says the chapter on arrival).

## R9. The address names the chapter with a fragment

**Decision**: `frontend/src/catalogue/chapterAnchor.ts` (new, pure): `chapterAnchorId(position)` is
`chapter-<position>`; `CHAPTERS_ANCHOR_ID` is `chapters`; `chapterHref(slug, position | null)` is
`/books/<slug>#chapter-<position>`, or `/books/<slug>#chapters` for null; `chapterFromHash(hash)`
returns the position for `#chapter-<positive integer>` and null for anything else. The book page
renders `id={chapterAnchorId(position)}` and `tabIndex={-1}` on every chapter `<li>`, and
`id="chapters"` with `tabIndex={-1}` on the «Розділи» heading, in the prerendered document as well.
The entry's link is `chapterHref(book.slug, positionOrNull)`, the position being `playPlace(event)`'s
chapter when the book has it, null when it does not (clarification 1, FR-021).

**Why**: a fragment is part of the address a listener can copy and reopen, it is resolved by the
browser without scripts (the prerendered rows carry their ids, and a fragment moves the sequential
focus start to a focusable target, as the skip link relies on), and a fragment-only navigation
does not rerun the page's loader in React Router. The position is the key the history stores.

**Rejected**: a query (`?chapter=3`: a different address to prerender, and a search change reruns
the loader); a slug of the title (titles change and can repeat); the list index (the same value
here, but the position is what the data names).

## R10. Arriving: scroll, focus, and the book page's own focus rule

**Decision**: a hook `useChapterArrival()` in `frontend/src/catalogue/useChapterArrival.ts`, called
by `Book` in `frontend/src/routes/book.tsx`. In an effect keyed on `location.key`, and only when
`isArrival(navigationType, location.state)` from `chapterAnchor.ts` holds (a PUSH, or a REPLACE
whose state is `CHAPTER_ARRIVAL`): read `chapterFromHash(location.hash)`; if it is a position, take the
element `chapter-<position>`; if the hash is exactly `#chapters`, take the heading; otherwise do
nothing. On an element: `element.focus({ preventScroll: true })`, then
`element.scrollIntoView({ block: 'center' })` (instant; `ScrollRestoration` has already scrolled it
to the top edge in its layout effect, and centring keeps it clear of the bar at the bottom, whose
height the root's `scroll-padding-bottom` already reserves). The existing arrival effect in `Book`
(focus the heading on PUSH) returns early when the hash names a destination, so the two never race.

A history entry's link carries `state={CHAPTER_ARRIVAL}` because a link to the address the page is
already at (a second entry of the same chapter, or the player's list beside a page that shows the
hash) is a REPLACE in React Router, and without the state it could not be told from any other
replace. Every press of such a link arrives, the repeated one included.

On POP (a first load, back, forward) nothing is focused by script: the browser has scrolled to the
fragment and moved the focus start itself, and taking focus on POP is what the page already
refuses to do.

**Why**: one effect for both cases (from another page, and within the book page): a hash-only
navigation keeps `Book` mounted, so the arrival effect keyed on the slug never reruns, and
`location.key` changes on every navigation.

**Rejected**: smooth scrolling (motion with nothing to say, and FR-020 would need a second path);
focusing the row's listen button (clarification 5).

## R11. The highlight follows the address, set after hydration

**Decision**: `ChapterList` computes `arrived = useHydrated() ? chapterFromHash(useLocation().hash) :
null` and adds `chapters__item--arrived` to that row. Before hydration, and without scripts, no row
is highlighted (the scroll and the focus start still work: R9). CSS (contracts/ui.md section 4): a
4-pixel `border-inline-start` in `--link`, with the row's inline-start padding reduced by 3 pixels
so nothing moves; under forced colours the bar is `CanvasText`. No animation, no transition.

**Why**: `:target` does not follow `history.pushState`, which is how the router navigates, so a
page first loaded at `#chapter-2` and then sent to `#chapter-5` in-site would highlight both. Reading
the location after hydration has one source and no hydration mismatch (the prerendered document has
no hash). The bar is a shape, so the mark is not colour alone; `--link` is in no other row state
(the playing row is edged in `--action` on `--surface-raised`, the stopped row tinted
`--badge-listen`), so the three are distinct and combine. Its contrast against every fill a row can
have is above 3:1 (`--ground` 11.0, `--badge-listen` 8.9, `--surface-raised` 6.8); the pairs are
added to the enforced matrix in `check-design-tokens.mjs` and to
`specs/003-visual-identity/data-model.md`.

**Rejected**: a fade or pulse (calm means still; a pulse repeats, FR-019); an outline (the focus
ring is an outline, and the row is focused at the same time); a background tint alone (colour alone,
and it would fight the stopped tint).

## R12. Following an entry from the full player folds it first

**Decision**: the provider's full-player channel carries two kinds of request:
`FullPlayerRequest = { kind: 'open'; opener: HTMLElement | null } | { kind: 'collapse' }`. The
context gains `collapseFullPlayer()`, which emits `{ kind: 'collapse' }`; `openFullPlayer(opener)`
emits `{ kind: 'open', opener }` as before. `Player.tsx`'s subscriber, on collapse, sets
`returnFocus.current = null` and `focusHeading.current = false` (focus belongs to the destination)
and `setExpanded(false)`. `HistoryList`'s link `onClick` calls `collapseFullPlayer()` for a plain
primary click (no modifier key, `button === 0`), and the `Link` then navigates. On the book page,
where the player is folded, the call changes nothing.

Why the order holds: the click is a discrete event, so the collapse commits at once and the page's
`inert` is lifted in that commit's cleanups; a navigation to another page commits later, when its
loader resolves; a hash-only navigation commits with or after the collapse, and React runs every
passive cleanup before any passive setup, so the destination row is never inert when it is focused.

Why it is needed at all: `Player.tsx` closes the view on an address change, but it compares
`pathname + search`, so a hash-only navigation from the player's tab on the book page itself would
leave the view open over its destination.

**Rejected**: adding the hash to the player's address rule (every in-page fragment, the skip link's
`#main` included, would then close the view); navigating from the provider (the link would stop
being a link).

## R13. The book page's own history section

**Decision**: nothing extra. A hash-only navigation keeps `Book`, `BookHistory` and its «Показати
всю історію» state mounted, does not rerun the loader (FR-022), and R10's effect scrolls up to the
row and focuses it. On a wide screen the history is in the side column beside the chapters, on a
phone below them; both are the same page.

## R14. How it is proved

- Unit (`node --test`): `chapterNames.test.ts` (new), `chapterAnchor.test.ts` (new),
  `historyText.test.ts` and `wayBack.test.ts` (rewritten to the new signatures, with an
  eight-chapter book, a one-chapter book and a gone chapter).
- Browser: `chapter-titles.spec.ts` (new: US1 on the real book, the one-chapter fixture, US2's
  lists at three widths), `history-link.spec.ts` (new: US3, pointer and keyboard, from the player on
  another page and on the book page, from the book page's section, «Слухати звідси» unchanged, the
  gone chapter by a routed history read, a direct load, a load without scripts, reduced motion,
  forced colours, axe), and every existing spec that asserts a number (tasks list them by line).

## R15. What does not change

The API, the stored history, the saved position, the media session (it already names the chapter
by title), notes, the sleep timer's texts («До кінця розділу» names no chapter), «Розділ: <title>»,
«Слухати розділ <title>», the previous and next buttons, and the facts line «8 розділів».
