# Research: Loading Without Jumps

Decisions taken while planning, each with what was rejected and why, referenced from plan.md,
data-model.md, contracts/loading.md and tasks.md as R1, R2 and so on. The clarifications of
2026-12-11 in spec.md are taken as given. Code was read on `feature/player-redesign` (018) as it
stands on 2026-12-11, checked again on `feature/motion` once 019 was built (its tokens and
`motion.ts` as they are, its page cross-fade dropped), and checked a third time on `feature/motion`
at `76a3ddd`, after 018's round 2 (toasts, header pills, the player's cluster) went under 019. Line
numbers are `76a3ddd`'s, and every task names the role as well. There the player's three images are
at `Player.tsx:393` (the bar's cover), `:516` (the backdrop) and `:538` (the art). Versions from the
installed packages:
React 19.3.1, React Router 8.5.3, Vite 8.4, Playwright 1.65.2.

## R1. The audit: everything that arrives late or moves

How a page is drawn today. Every catalogue page (`/`, `/books`, `/books/<slug>`, `/authors`,
`/authors/<slug>`, `/about`) is prerendered with `ssr: false` (`react-router.config.ts`), so its
first paint is the same for everyone and knows nothing about the session. Hydration then mounts
`SessionProvider` (`account/SessionProvider.tsx:102`, initial state `loading`), which reads the
session after load; every personal read (saved position, saved books, notes, history, positions in
progress) waits for that answer and then makes its own request. Pages that are not prerendered
(`/library`, `/search`, the account pages, `/feedback`, `/books/page/N`) are served by
`__spa-fallback.html`, whose body is the decorated ground and nothing else until the scripts run.

Each row is one element that appears late or moves something. "Fix" names the requirement and the
research item that decides how; "Out" names the reason it is not changed.

| # | Where (file:line on 018) | What happens today | Why | Decision |
| - | ------------------------ | ------------------ | --- | -------- |
| 1 | `components/SiteHeader.tsx:70` | «Моя бібліотека» is appended to the navigation when the session says signed in. | The `<li>` is rendered only for `signedIn`. Between 40em and the width where the row is tight, the search field (`flex: 1 1 14rem`, `margin-inline-start: auto`) shrinks and its start edge moves; where the row wraps, the banner grows and the whole page moves down. | Fix: FR-006, R7.1. A kept `<li>` from the first paint, invisible and hidden from assistive technology until signed in. |
| 2 | `components/SessionMenu.tsx:157` | The account slot is empty, then «Увійти» or the avatar. | Already reserved (`.session-menu__slot`, `min-width: 5.25rem`, `min-height: var(--target-min)`, `shell.css:252`). | Fix (small): FR-003, R8. The arrival fades in; geometry unchanged and now measured by SC-001. |
| 3 | `components/SiteFooter.tsx:45` and `:59` | The footer's links change between «Моя бібліотека» and «Увійти», «Створити обліковий запис». | Session-dependent; the footer is docked to the bottom of a short page (`#main { flex: 1 0 auto }`, `shell.css:785`), so on a short page it is on the first screen and its list can rewrap. | Fix: FR-005, FR-011, R7.6. The first screen ends before the footer; the links fade in. |
| 4 | `components/ListenControl.tsx:140`, `:145` | «Слухати» becomes «Продовжити: Частина 1, розділ 1, 33 хвилини» (or «Слухати знову з початку») when the position arrives. | The offer is known only after the session and then the position read. The wider button pushes «Зберегти» along its row (`.book-hero__actions`, flex-wrap, `catalogue.css:973`) or onto a new line. | Fix: FR-007, R7.3. The first button has a line to itself; the words change in place with a fade. |
| 5 | `components/ListenControl.tsx:265` | «Слухати з початку» appears beside the offer. | Same read; it joins the same wrapping row, between the offer and «Зберегти». | Fix: FR-007, R7.3. It appears after «Зберегти» on the second line, where nothing follows it. |
| 6 | `components/BookHero.tsx:113`, `components/BookProgress.tsx` | «Прослухано N%» and its bar fill in. | Already a reserved slot (006, `.book-progress { min-height: 1.5rem }`). | Fix (small): FR-010, R8. The fill and words fade in. |
| 7 | `components/ChapterList.tsx:72` | Play buttons appear in front of every chapter when the session says signed in. | `canListen` adds the `chapters__list--listen` class, which adds a 52px column (`catalogue.css:1398`); every title column narrows and long titles rewrap, so every row below can move. | Fix: FR-008, R7.4. The column exists for every book that can be heard; it holds the chapter's number until a listener's play button takes its place. |
| 8 | `components/ChapterList.tsx:144` | «Ви зупинилися тут» appears under the stopped chapter's title. | `.chapters__name` is a flex column; one more line makes that row taller and moves every row below it. | Fix: FR-009, R7.5. The words move to the progress cell, which already has the room. |
| 9 | `components/ChapterList.tsx:137`, `:150` | The visually hidden «, прослухано N%» and the chapter bars appear. | Inside fixed cells; no size change. | Fix (small): R8. The bars fade in. |
| 10 | `library/HomeContinue.tsx:27`, `:47` | «Продовжити слухати» appears at the end of the home page. | Session, then a read; rendered only when there are entries (008 FR-024: nothing for a visitor). On a short page it pushes the docked footer down. | Fix: FR-005, FR-011, R7.6. Footer below the first screen; the section fades in. No skeleton (clarification 3). |
| 11 | `history/BookHistory.tsx:28`, `notes/BookNotes.tsx:43` | «Історія прослуховування» and «Мої нотатки» appear under the details. | Session, then reads. At the end of the side column; they move nothing beside them, and only the footer below. | Fix: FR-011, R7.6, R8. Fade in; footer already below the fold on a book page. |
| 12 | `components/SearchSuggestions.tsx:22` | «Спробуйте пошукати» appears on `/search` with no term. | Read in the browser; at the end of the content. | Fix: FR-011, R8. Fade in. |
| 13 | `routes/library.tsx:58`, `:142` | One grey sentence, «Завантажуємо вашу бібліотеку…», then two sections of a different size. | `LoadingState` while the session and then the two lists are read. | Fix: FR-013, R4, R2. A skeleton of the two sections after 300 ms. |
| 14 | `history/HistoryTab.tsx:23`, `notes/NotesTab.tsx:210` | «Завантажуємо історію…» / «Завантажуємо нотатки…» as a line, then the list. | Read on the tab's first selection for a book. The line is not even a live region. | Fix: FR-013, FR-018, R4. Three skeleton rows after 300 ms, announced. |
| 15 | `routes/catalogue.tsx:102` | Following «Сторінка 2», a `LoadingState` line is inserted above the grid, pushing the books down, while the next page is read. | `isLoading && <LoadingState />` on `navigation.state === 'loading'`. | Fix: FR-023, FR-022, R6. Removed; the bar at the top shows the wait. |
| 16 | `routes/search.tsx:19`, `routes/catalogue-page.tsx:25`, `routes/book.tsx:39`, `routes/author.tsx:23` | Opening a search address, a later catalogue page, or a book or author not prerendered, directly: the window shows only the ground until the read answers, banner and footer included. | These routes have a `clientLoader` that must run on hydration, and no route has a `HydrateFallback`. React Router then renders nothing at all for the whole tree (`react-router/dist/development/lib/hooks.js:772`, "No `HydrateFallback` element provided", which renders `null` at the root match). | Fix: FR-021, FR-013, R5. A `HydrateFallback` per route: the shell draws at once and the page's skeleton follows. |
| 17 | `components/CoverArt.tsx:51` | A cover's frame is a dark box, then the blurred fill pops in, then the sharp cover pops in. | `.cover-frame` holds a 2:3 box (no shift), but nothing marks the wait and nothing eases the arrival. | Fix: FR-030, FR-031, R9. A plate, the fill when its small image has arrived, the cover fading in (client-mounted only). |
| 18 | `components/CoverArt.tsx:63` | A failed cover is replaced by the placeholder. | Already designed (FR-046 of 004). | Keep: FR-032. Verified by a test. |
| 19 | `components/BookHero.tsx:67` | The hero's blurred backdrop pops in. | `background-image` on a zero-size box, drawn by `::before`; cannot report its load. | Fix: R9. Same treatment as the cover frame's fill. |
| 20 | `player/Player.tsx:393`, `:516`, `:538` | The bar's cover, the full player's backdrop and art pop in when a book is opened. | Plain `<img>` with no load handling. | Fix: FR-031, R9. Fade in on load. |
| 21 | `routes/sign-in.tsx:141`, `:150` and the same pair in `register.tsx:151,158`, `forgot-password.tsx:104,111`, `reset-password.tsx:129,136`, `feedback.tsx:456,463`, `confirm.tsx:151` | The button turns grey and disabled; a line («Входимо…») appears under the form and goes. | `disabled` while busy; the progress paragraph inside the visible `StatusRegion`. The line grows and shrinks the page, and `disabled` on the focused button makes Chromium move focus to the body. | Fix: FR-026 to FR-028, R10. |
| 22 | `notes/NoteSheet.tsx:266`, `notes/NoteList.tsx:223` and `:299`, `history/ClearHistory.tsx:53` | Saving a note, saving a change, confirming a deletion, confirming the history's clearing: nothing visible happens until the answer. | `busy` refs guard double presses but nothing is shown. | Fix: FR-026, R10. Same pending button. |
| 23 | `styles/base.css:21`, `:29` | The two typefaces swap in from the metric-matched fallback. | `font-display: swap`; no preload, so on a first visit the request starts only when the stylesheet is parsed. Vertical metrics match (`base.css:37`), advance widths do not, so a line can rewrap. | Fix: FR-033, R11. Preload both faces. A swap on a slow first visit remains (spec Assumptions). |
| 24 | `components/BookCard.tsx:118` | After hydration, on a fine pointer, the badge gains its action word. | The two words share one grid cell (`catalogue.css:320`); the pill is absolutely placed at the cover's corner, so nothing else can move. | Keep: FR-012. Measured by SC-001. |
| 25 | `components/BookCard.tsx:96` | The card of the book loaded in the player is ringed and says «Зараз звучить». | Player state, known at render on an in-site page; the ring is an outline. | Keep: FR-012. Measured. |
| 26 | `routes/feedback.tsx:125` | The reply address fills in when the session says signed in. | A field's value; no size change. | Keep. |
| 27 | `components/HeaderSearch.tsx:189` | The field's example words start rotating once suggestions arrive. | A placeholder; no size change. | Out (spec Out of Scope). |
| 28 | `routes/confirm.tsx` | «Підтверджуємо адресу…» until the request answers. | The page is that message; the heading changes in place. | Out (spec Out of Scope). |
| 29 | `__spa-fallback.html` (build output) | Account pages, the library, the feedback form and the search: the first paint is the ground alone, until the scripts run. | The fallback document is rendered in SPA mode with the root's default `HydrateFallback` (`@react-router/dev`, `X-React-Router-SPA-Mode`), which is empty. | Out: R15.1. |
| 30 | `components/Ground.tsx` | The ground's texture arrives after the first paint. | A decorative background image behind opaque regions. | Out: decoration; nothing moves and nothing is read on it. |
| 31 | `player/PlayerProvider.tsx` (status `loading`) | Opening a book, the player has no visible "buffering" sign. | Audio is a separate concern (005, 014). | Out (spec Out of Scope: faster loading, not playback). |
| 32 | Player tab counts (`NotesTab`, `HistoryTab` badges) | A count badge appears in a tab when its list is read. | The tabs are `flex: 1 1 0`, equal widths. | Keep: no size change. |
| 33 | `components/Notifications.tsx` (018 round 2) | A toast (a saved book, the closing message) appears over the page, and while the closing toast stands the page's end is padded so it can scroll clear of it. | Sonner's stack is `position: fixed`; the padding is added at the end of `body` by `useKeepClearOfToast` (`Player.tsx:732`), after a press. | Keep: an overlay moves nothing, and the padding follows an input and moves nothing above it. «Зберегти» has no status line of its own any more, which R7.3 uses. |

## R2. The waiting timeline: 300 ms before, 500 ms at least, in one pure module

**Decision**: one pure module, `frontend/src/loading/waiting.ts`, decides what a place shows from
three instants (when the wait began, when the waiting state was shown, when the wait ended) and the
clock; one hook, `frontend/src/loading/useWaiting.ts`, drives it with timers. Constants
`WAIT_THRESHOLD_MS = 300` and `WAIT_MINIMUM_MS = 500`. The module imports nothing and uses no
syntax that emits code, so `node --test` runs its unit test directly (CLAUDE.md, history modules).

Three views: `blank` (waiting, under the threshold: the kept area is empty), `waiting` (the
skeleton, bar or pending face), `done` (the content). A wait that ends before the threshold goes
from `blank` to `done` and is never announced. A wait shown at time S that ends at E shows `done`
at `max(E, S + 500)`. The hook returns the view and nothing else; places render from it, so the
content, its announcement and any focus its arrival moves are released together (clarification 6),
because all three are rendered by the content.

**Why these numbers**: 300 ms is about where a delay starts to be noticed without a sign, and
below the 400 ms people read as "slow"; most reads on a good connection are well under it, so most
people never see a skeleton (spec Assumptions). 500 ms is long enough that a skeleton or a spinner
is seen as a state and not as a flicker, and short enough that holding back content that arrived
early costs at most half a second, only on a wait that was already slow.

**Rejected**: a CSS `animation-delay` on the skeleton (it would still be in the accessibility tree
and the announcement could not wait with it, and the minimum cannot be done in CSS); React's
`useDeferredValue` or Suspense with `startTransition` (they delay rendering, not showing, and give
no minimum); a different pair per place (one rule is one thing to test, SC-003 and SC-004).

## R3. One announcer for waits

**Decision**: `frontend/src/loading/WaitingProvider.tsx` renders one visually hidden
`StatusRegion tone="status"` (class `waiting-announcer`) as the last child inside
`PlayerProvider` in `root.tsx`, after the footer and `<Notifications />`, and offers `announceWaiting(text)` and `clearWaiting(text)` through context.
`useWaiting(waiting, { announce })` calls `announceWaiting` when its view becomes `waiting` and
`clearWaiting` when it leaves it. The region is outside `main`, outside the header and outside the
footer, so `useInertPage` in `player/Player.tsx:993` never makes it inert, and the player's tabs
can announce through it while the full player is open.

Two exceptions keep the announcement where it is today: a pending button announces through the
region its form already uses (the account forms' and the feedback form's `StatusRegion`; a sheet's
own `role="status"` region, because a live region outside a modal `<dialog>` is inert while it is
open, CLAUDE.md); and the player's actions that already call `player.announce` for their result
use the same function for their pending words.

**Why**: a live region added at the moment it has something to say is often missed (the reason
`StatusRegion` exists); one region that is always there and changes its words is reliable, adds no
landmark and no live region to any page, and keeps `library.spec.ts`'s "no live region in main"
true. Clearing it announces nothing.

Since 018's round 2 a second polite region stands outside `main`: Sonner's `section
aria-label="Сповіщення"` (`components/Notifications.tsx`), which says the toasts. A wait is not
made a toast: a toast is a visible card on a timer of its own, while a waiting place already shows
its wait as a skeleton, a bar or a pending face, so the announcer stays the one region for waits and
nothing here calls `toast()`.

**Rejected**: a `role="status"` inside every skeleton (added at the moment it speaks, and a dozen
regions on a page with several waits); `player.announce` for everything (it exists only inside the
player's provider and belongs to playback).

## R4. Skeletons: CSS blocks, a shimmer in a pseudo-element

**Decision**: `frontend/src/loading/Skeleton.tsx` exports a small set of shapes built from one
block element, each `aria-hidden="true"` with no text:

- `CardGridSkeleton({ count })`: the `.book-grid` with `count` cards, each a 2:3 cover block
  (`--radius-cover`) and three lines at 80, 55 and 30 percent (title, credits, running time), using
  the card's own gaps, so the grid lays out exactly as the cards will at every width.
- `SectionSkeleton({ count })`: a heading bar (40 percent, the `h2` line height) above a card grid;
  the library uses two.
- `ListRowsSkeleton({ count, variant })`: `history` rows (a line and a shorter line beside a pill)
  and `note` rows (a pill, a line, two text lines), in the tab's padding.
- `LineSkeleton({ width })`: one text-height bar (the search count line, an author's count line).
- `BookHeroSkeleton()`: the hero band with a 280 px (200 px on a phone) cover block, two title
  bars, a credits bar, a facts bar, a 56 px pill and a second-line pill.

The block (`.skeleton`) is an opaque fill, `--skeleton` on the ground and `--skeleton-raised` on a
panel, with `--radius-md` (or the shape's own radius). The shimmer is the block's `::after`: a
band of `--skeleton-sheen` that travels from start to end with `translate`, one pass per
`--duration-shimmer` (1.6 s), `overflow: hidden` on the block. Under 019's off query
(`(prefers-reduced-motion: reduce), (forced-colors: active), (prefers-contrast: more)`) the
`::after` is `display: none`, so the blocks stand still. Under `forced-colors: active` each block
draws `1px solid GrayText`, because a forced palette paints every background as `Canvas`; under
`prefers-contrast: more` it draws `1px solid var(--border-control)`.

**Why a pseudo-element**: axe stops at the first `background-image` it meets behind text and reports
the result as incomplete (CLAUDE.md); a gradient on the block itself would be one. axe ignores
pseudo-elements, and a skeleton holds no text, so the shimmer can be a gradient. The announcement's
text is in the announcer outside `main` (R3), never over a block.

**Why these shapes**: the content's own grid and gaps, so the step from skeleton to content changes
what is drawn inside each box and not where the boxes are. Where the count is unknown (the
library's sections), the skeleton shows one row of cards (four), the commonest case.

**Rejected**: a skeleton library such as `react-loading-skeleton` (a dependency for twenty lines of
CSS; its shimmer is a background gradient on the element, the axe problem above); a pulsing
opacity (it fades the block itself, so axe would measure nothing differently but a pulse reads as
an alarm more than a shimmer); real headings inside the library's skeleton (the second section's
heading would move if the first section's content is taller than one row; a heading bar is part of
the skeleton and is replaced with it).

## R5. Pages read in the browser draw their frame at once: `HydrateFallback`

**Decision**: `search.tsx`, `catalogue-page.tsx`, `book.tsx` and `author.tsx` each export a
`HydrateFallback`. React Router renders it in the route's place inside the root (whose providers,
banner, footer and player are therefore already there) for as long as the route's `clientLoader`
runs on hydration. Each draws the page's real heading where the heading is fixed («Пошук
аудіокниг», «Каталог аудіокниг») and the skeleton under it after 300 ms (`useWaiting(true)`):
`LineSkeleton` and `CardGridSkeleton` for the search and a catalogue page, `BookHeroSkeleton` for a
book, a heading bar, `LineSkeleton` and `CardGridSkeleton` for an author.

The book page's `handle.fullWidth` becomes `data === undefined || data.status === 'ok'`, so the
column is full width while the fallback stands and the hero skeleton fills the band as the hero
will; a `not-found` or `unavailable` answer then returns to the column, as it does today.

A `HydrateFallback` does not change prerendering: a prerendered book or author has its data at
hydration (its `clientLoader` has no `hydrate` flag and the route has a `loader`, so
`shouldHydrateRouteLoader` is false, `react-router/dist/development/lib/dom/ssr/routes.js:301`),
and the fallback never renders there. `isSpaModeEnabled` is false because prerendering is on
(`@react-router/dev/dist/vite.js:2452`), so route-level fallbacks are honoured.

**Why**: finding 16 of R1: without any `HydrateFallback`, these addresses show the bare ground,
banner and footer included, until the read answers.

**Rejected**: a root `HydrateFallback` (R15.1); turning the `clientLoader`s into components that
read in an effect (it loses the router's data flow, the retry through `navigate('.')` and the
`meta` that reads `loaderData`).

## R6. In-site navigation: the page stays, a bar shows the wait

**Decision**: `frontend/src/loading/NavigationProgress.tsx`, rendered first inside the providers in
`root.tsx`, reads `useNavigation()`. The wait is `navigation.state !== 'idle'` and
`navigation.location.pathname !== location.pathname || navigation.location.search !==
location.search` (a hash-only change is never a wait). `useWaiting(wait, { announce: 'Завантажуємо
сторінку…' })`. While the view is `waiting` the bar is drawn: `position: fixed; inset-block-start:
0; inset-inline: 0; block-size: 3px; z-index` above the banner and the player's bar, `aria-hidden`,
`pointer-events: none`, `--action` on whatever is beneath (the banner is `--surface-chrome`: 3:1,
an existing pair). It grows with `scale: 0.08 1` to `0.9 1` over `--duration-progress` (8 s,
`--ease-exit`, so it slows as it goes), from the inline start (`transform-origin: left`, flipped for
`dir="rtl"` though the site has none). When the navigation ends, the view stays `waiting` until the
minimum, then a `data-state="ending"` class runs `scale: 1 1` and `opacity: 0` over
`--duration-progress-end` (200 ms) and the bar unmounts on `transitionend` (or after 300 ms).

The bar never gates the page: the router commits the new page whenever its data is in, and the
bar's minimum only keeps the bar itself on screen (FR-016, FR-024).

Sonner's toast stack (018 round 2) keeps its own `z-index`, above every value in `shell.css` and
`player.css`. It never shares a pixel with the bar: it stands `var(--space-4)` from the bottom edge,
or from the top edge while the expanded view is open at 60em and wider, so the bar's three pixels
are "above everything" it can meet.

`routes/catalogue.tsx` loses `isLoading`, the `LoadingState` and its `useNavigation` import (R1,
finding 15).

Under 019's off query the bar is `scale: 1 1`, still, and goes at once; under `forced-colors:
active` it is `background-color: Highlight` with `forced-color-adjust: none`, so a forced palette
cannot remove it.

**Interplay with 019**: 019 planned a page cross-fade and dropped it (its User Story 6, recorded in
`docs/BACKLOG.md`), so the new page replaces the old one at once when its data is in; the bar's
end is the only motion of a navigation. If a cross-fade comes back, it captures the page column
only and the bar, outside it, stays live above both pictures.

**Why**: clarification 1. Every catalogue, book and author page is prerendered and its `.data` file
is static, so the wait is almost always under the threshold; keeping the current page still is
what the owner asked for ("nothing jumps"), and it keeps focus and scroll as they are.

**Rejected**: route-level skeletons during navigation (React Router's `defer`/`Await`, or rendering
the target's fallback from `navigation.location`): a skeleton would flash on most navigations and
then be replaced by the page; NProgress or another bar library (a dependency for one element).

## R7. Kept places

### R7.1 «Моя бібліотека» in the banner

`SiteHeader` always renders the fourth `<li>`. Signed in, it holds the `NavLink`, with the arrival
class (R8). Otherwise it holds `<span className="site-nav__kept" aria-hidden="true">Моя
бібліотека</span>`, styled exactly as `.site-nav a`, which 018's round 2 made a pill (`display:
inline-flex`, `font-size: var(--text-sm)`, `min-height: var(--target-min)`, `padding-inline:
var(--space-3)`, `border-radius: calc(var(--target-min) / 2)`, in a list whose gap is
`var(--space-2)`), and `visibility: hidden`. It never draws the pill's fill: it is neither hovered
nor current. `visibility: hidden`
takes it out of the accessibility tree and the tab ring; `aria-hidden` says so to any reader that
does not follow CSS. The `<li>` keeps no list semantics of its own for a visitor (a hidden item is
not counted). The text is the same words in the same face, so the kept width is exact.

**Rejected**: rendering the link and hiding it (a hidden link in the DOM is one `visibility` rule
away from being a phantom tab stop); a fixed `min-width` (a guess that is wrong in a fallback face).

### R7.2 The account slot

Unchanged geometry (`.session-menu__slot`); the avatar and «Увійти» take the arrival class.

### R7.3 The book page's listening area

The DOM order becomes: the first listening button, the listening explanation (hidden until opened),
«Зберегти» with its explanation, then «Слухати з початку». «Зберегти» has had no status line since
018's round 2 (`SaveToggle.tsx`, `catalogue.css`): what a press says is a toast, so it takes no row
here. `ListenControl` takes a new
`beside` prop (a `ReactNode`) that it renders after the explanation and before the second choice;
`BookHero` passes `<SaveToggle slug variant="hero" />` there and no longer renders it beside the
control.

`.book-hero__actions` becomes a grid:

```text
grid-template-columns: auto auto minmax(0, 1fr)
row 1: the first listening button, grid-column 1 / -1, justify-self start
row 2: «Зберегти» (column 1), «Слухати з початку» (column 2)
row 3: the explanations, grid-column 1 / -1
```

placed with explicit `grid-row` and `grid-column` per class, so the hidden explanation between the
button and «Зберегти» in the DOM does not take a row until it is shown (as 017's `order: 1` did).
The hero's text column gets `container: hero-text / inline-size`. On a phone (`max-width: 39.99em`)
the first button is `justify-self: stretch` and `min-block-size: calc(2 * 1.5em + 2 * var(--space-2)
+ 2px)` (two lines of its own words), and its words may wrap. Where the hero-text container is
narrower than `24rem` (every phone, and the narrow band where the cover still sits beside the text),
«Слухати з початку» moves to row 3, and row 3 is an explicit track, `grid-template-rows: auto auto
3.5rem`, so it is kept on every book that can be heard and the button appears without moving
anything; the explanations then take row 4. `24rem` is chosen with room to spare: «Зберегти» and
«Слухати з початку» with their gap measure about 22rem in Fixel, and more in the fallback face, in
which a tighter threshold wrapped the second button onto two lines (seen while drawing
`PhoneBook020`). The implementer measures the pair in the browser and keeps the threshold above it.

The book with no recording keeps its sentence above «Зберегти» (`.listen--absent`), unchanged.

Tests that encode the old order change (tasks.md): `book.spec.ts:174` ("«Зберегти» stands right
after «Слухати»") becomes "«Зберегти» starts the line under «Слухати»", and
`listening-position.spec.ts:546` ("the offer, then the other choice") becomes the offer, «Зберегти»,
then the other choice.

**Why**: clarification 7 and FR-007. Any layout that keeps «Зберегти» on the first button's line has
it pushed along when the offer lengthens; any layout that puts «Слухати з початку» before «Зберегти»
on the second line has «Зберегти» pushed along when it appears. Putting the button that appears
last at the end of the last line is the only order in which nothing has to move, without leaving a
reserved hole for visitors.

**Rejected**: reserving a hole for «Слухати з початку» before «Зберегти» for everyone (a gap of about
200 px beside «Зберегти» for every visitor); a CSS `order` that draws «Зберегти» first while the DOM
keeps the old order (the eye and the tab key would disagree); shortening the offer to «Продовжити»
with the place on another line (it changes 005's and 016's accessible names, which half the player
specs assert).

### R7.4 The chapter list's first column

`ChapterList` adds `chapters__list--listen` whenever `book.hasRecording` (not `canListen`). Each row
renders either the play button (`canListen`) or `<span className="chapters__number"
aria-hidden="true">{index + 1}</span>` in the same grid area (`play`), a 44 px box with the number
centred in `--text-muted`, `font-variant-numeric: tabular-nums`. The number is the row's place in
the list as shown, not the chapter's `position`. The play button takes the arrival class.

**Why**: clarification 2; the earlier design of the book page (canvas, Book2) showed numbers in this
place.

### R7.5 «Ви зупинилися тут»

It moves out of `.chapters__name` into `.chapters__progress`, before the track. The cell loses its
`aria-hidden` and the track gains it, so the words are read exactly where they were read before
(after the title and its visually hidden share, before the duration). On a wide row the cell is a
column (the words, then the 4 px track: about 26 px, inside the row's 44 px); on a phone the cell
is a row (the words, then the track, `flex: 1`), which stays under the duration's line height. The
cell has the same `min-block-size` on every row of a book that can be heard, so a row is the same
height whatever marks it carries.

«Зараз грає» (`.chapters__now`), which takes the stopped words' place on the row loaded in the player,
moves with them for the same reason: on a book page reached while a book plays it is known at
render, but the player's state also arrives after hydration on a reload, and under the title it
would grow the row.

`book-progress.spec.ts:177` asserts `aria-hidden` on `.chapters__progress`; it moves to
`.chapters__progress-track`.

### R7.6 Late sections and the footer

`#main` gains `min-block-size: 100lvh` in `shell.css`, so the footer always begins below the first
screen (the largest viewport, so a phone whose toolbar retracts still does not reveal it). A short
page then scrolls to its footer; a long page is unchanged. «Продовжити слухати» on the home page,
the book page's notes and history, the search suggestions and the footer's links take the arrival
class (R8). The landing keeps rendering nothing for a visitor (008 FR-024).

**Rejected**: reserving the home page's section (a hole for every visitor); a skeleton for it
(clarification 3); a session hint stored on the device and applied before the first paint by an
inline script (it would make the first paint depend on a guess, a wrong guess moves the page the
other way, and the prerendered document would no longer be the same for everyone).

## R8. Arrivals fade in, and only things that were never in the first paint

**Decision**: one class in `frontend/src/styles/loading.css`, an animation rather than a transition:

```css
.arrives {
  animation: arrive var(--duration-reveal) var(--ease-enter) both;
}

@keyframes arrive {
  from {
    opacity: 0;
  }
}
```

An animation, because 019 gives every `button` and `a` a `transition` of its state colours and its
press scale (`base.css`, a `:where` rule): a `transition` shorthand on `.arrives` would replace that
list on the play buttons, «Слухати з початку», «Увійти» and the avatar, and their hover and press
would stop easing. An animation adds to the element's transitions instead. 019's off switch makes
`--duration-reveal` 0s, so the animation ends at once and is never `running`.

A CSS animation starts with an element's first style, including the first paint of a page, so the
class goes only on elements that are never in a prerendered document: the account slot's contents,
the kept navigation link, the listening button's words (a `<span key={text}>` inside the button, so
a change of offer remounts the words and fades them; the button itself is never remounted, so
focus stays), «Слухати з початку», the progress fill and words, the chapter marks and play
buttons, «Продовжити слухати», the book page's notes and history, the search suggestions, the
footer's personal links, and every place's content when it replaces a skeleton. 019's off switch
makes `--duration-reveal` 0s.

**Why**: the clarifications keep arrivals in kept places; the fade makes a late arrival read as
arriving rather than as a flicker, without moving anything. Opacity only, never `translate`, so the
measure of FR-034 stays at zero.

**Rejected**: fading the whole page on hydration (the prerendered page would flash); a fade on the
listening button itself (remounting it would drop focus, ListenControl's first rule).

## R9. Covers

**Decision**: `CoverArt` decides once, at mount, whether it may fade: `const fades =
useRef(useHydrated()).current` is `false` for an image that was in the prerendered document (it
mounted during hydration) and `true` for one mounted afterwards. A fading image renders with
`data-reveal="waiting"` (`opacity: 0`) and switches to `data-reveal="shown"` in `onLoad`, with
`transition: opacity var(--duration-reveal) var(--ease-enter)`. If the image is already `complete`
with a `naturalWidth` when the ref attaches (a cached image), it is shown at once. `onError` keeps
today's replacement by the placeholder, which is never faded.

The blurred fill (`CoverFrame`, `BookHero`'s backdrop) cannot report a load, because it is a CSS
background on a pseudo-element. For a client-mounted frame, `CoverFrame` and `BookHero` start an
`Image()` for the smallest source in an effect; until it loads the element has
`data-fill="waiting"`, which sets the `::before`'s `opacity: 0`, and on load `data-fill="shown"`
fades it in. A prerendered frame never gets the attribute, so without scripts and on first paint
nothing is hidden.

The frame's own fill (`--surface-sunk`) is the plate; nothing changes in the placeholder for a book
with no cover.

The player's three images (`Player.tsx:393`, `:516`, `:538`) take the same `data-reveal` handling
through a small `useReveal()` hook shared with `CoverArt` (`frontend/src/loading/useReveal.ts`).
Since 018's round 2 the backdrop `<img>` sits inside `.player__backdrop-frame`, which carries the
blur and brightness filter, so the fade's `opacity` goes on the image and never on the frame.

**Interplay with 019**: none. 019 dropped its page cross-fade, which would have waited for the new
page's images to decode; a navigation now commits at once and each cover fades in on `load`.

**Why**: a book has no known colour (spec Assumptions), so the plate is neutral and the blurred
fill is the first sign of the cover; fading only what the browser mounts keeps prerendered pages
working without scripts (FR-031).

**Rejected**: a dominant colour per cover (a backend and storage change; spec Out of Scope); `img {
opacity: 0 }` until a load class for every image (without scripts every cover would be invisible);
`decoding="async"` and `content-visibility` tricks (they do not mark the wait).

## R10. Pending buttons

**Decision**: `frontend/src/loading/PendingButton.tsx`:

```tsx
<PendingButton type="submit" pending={pending} pendingLabel="Входимо…">Увійти</PendingButton>
```

renders a native `<button>` with `aria-label` equal to its label (always, so the name never
changes), `aria-disabled="true"` while `pending` (never `disabled`: Chromium moves focus off a
focused button that becomes disabled, and a disabled button leaves the tab ring), a `data-pending`
attribute while the waiting view is `waiting`, and a `data-pending-label` attribute. The click and
the form's `onSubmit` are ignored while `pending` (the components' existing `busy` guards stay and
are joined by an `aria-disabled` check in the form's handler).

Drawing, in `loading.css`: the button is `display: inline-grid`; its label `<span
className="pending-button__label">` and its `::after` (content `attr(data-pending-label)`) share
`grid-area: 1 / 1`, so the button is as wide as the longer of the two from the first paint; at rest
the `::after` is `visibility: hidden`; with `[data-pending]` the label is `visibility: hidden` and
the `::after` visible, preceded by a `::before` mark (a 1em ring of `currentColor` with one open
quarter, `border-radius: 50%`, turning once per `--duration-spin`, 0.9 s, `--ease-linear`). The
button keeps its own colours while pending (it is working, not unavailable), so the account forms'
`:disabled` look is no longer used by these buttons.

The words are generated content and the name is the `aria-label`, so axe's
`label-content-name-mismatch`, which compares the name with every visible text node, sees only the
hidden label (CLAUDE.md, the sleep timer pill uses the same means).

`usePendingAction()` (same module) returns `{ pending, shown, run }`: `run(() => promise)` sets `pending`,
drives `useWaiting(pending)` and resolves with the promise's value no earlier than the minimum when
the pending face was shown (R2), so the code after `await run(...)` (navigation, announcement,
focus) is released with the button.

The pending words are announced once, when `view` becomes `waiting`, by the region each form
already uses: the account and feedback forms render them inside their existing `StatusRegion`
wrapped in `.visually-hidden` (the visible line is gone, FR-028); `NoteSheet` gains a visually hidden
`StatusRegion` inside its dialog; `NoteList`'s and `ClearHistory`'s buttons use `player.announce`.

The words: «Входимо…» (sign in), «Створюємо обліковий запис…» (register), «Надсилаємо…» (forgot
password, resend confirmation), «Зберігаємо новий пароль…» (reset password), «Надсилаємо
повідомлення…» (feedback), «Зберігаємо…» (a new note, a changed note), «Видаляємо…» (a note),
«Очищаємо…» (the history).

**Why**: FR-026 to FR-029 and the clarification; a constant name and a kept focus mean a screen
reader user hears the pending words once from the status region and never a renamed button.

**Rejected**: changing the button's text node (the name changes under focus and is announced a
second time); `disabled` (focus is lost); an overlay spinner without words (the words are what a
person without the motion reads; FR-029).

## R11. Typefaces requested first

**Decision**: `root.tsx` exports `links()` with two preloads, `{ rel: 'preload', href:
'/fonts/fixel-text.woff2', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' }` and the same
for `fixel-display.woff2`. React Router's `<Links />` puts them in every document, prerendered and
fallback alike. `font-display: swap` stays.

**Why**: finding 23 of R1; both faces are used on the first screen of every page (the wordmark is
the display face).

**Rejected**: `font-display: optional` (a first visit would keep the fallback face for the whole
page view, which the owner would see as the wrong typeface); inlining the fonts (two variable faces
in the HTML of every page).

## R12. Measuring the jumps in the browser suite

**Decision**: `frontend/tests/a11y/layout-shift.ts` exports:

- `recordShifts(page)`: an init script that starts a `PerformanceObserver` for `layout-shift` with
  `buffered: true` and stores every entry's `value`, `hadRecentInput` and its sources' nodes (as a
  short selector: tag, id, classes) on `window.__shifts`.
- `shiftsOf(page)`: the stored entries without `hadRecentInput`.
- `holdPersonalReads(page)`: routes `**/api/account/session`, `**/api/account/listening-positions**`,
  `**/api/account/saved-books**`, `**/api/account/notes**`, `**/api/account/listening-history**` and
  `**/api/search-suggestions` behind one promise and returns `release()`.
- `warmFonts(page)`: visits `/about` once and waits for `document.fonts.ready`, so the measured page
  finds both faces in the context's cache (spec SC-001, "with the typefaces already available").

`frontend/tests/a11y/layout-stability.spec.ts` opens each key page (FR-034) as a visitor and as a
listener (with a saved position in `LONG_CHAPTER`, a saved book, a note, a history entry, so every
personal part has something to show), at 1440 and 390 (and 1024 for the book page, SC-002), holds
the reads, waits for hydration, releases after 1.5 s, waits until each personal part is visible and
1 s more, and asserts `shiftsOf(page)` is empty, printing the sources if not.

**Why**: the browser's own measure is what "nothing moves" means, it includes everything (a test of
named boxes misses the box nobody named), and it reports which node moved.

**Rejected**: comparing `boundingBox()` of chosen elements only (kept for the hero, where the
test also names the button, but not as the gate); visual diffs (they flag every legitimate content
change).

## R13. Building on 018 and 019

- **Tokens**: 019's Motion block in `tokens.css` gains `--duration-reveal: 200ms`,
  `--duration-shimmer: 1600ms`, `--duration-spin: 900ms`, `--duration-progress: 8s`,
  `--duration-progress-end: 200ms` and `--ease-linear: linear`; the off switch sets the five new
  durations to `0s`. The colours block gains `--skeleton`, `--skeleton-raised` and
  `--skeleton-sheen` (data-model.md section 1). `check-design-tokens.mjs` needs no new check; its
  check 7 (019) already rejects a raw duration or easing outside `tokens.css`, which is why
  `linear` becomes a token.
- **The off query**: `loading.css` repeats `MOTION_OFF_QUERY` where the motion-off look differs (the
  shimmer gone, the bar full and still, the mark still). 019's comments in `tokens.css` and
  `motion.ts` say the query is written in three places that must agree (`tokens.css`, `motion.ts`,
  `catalogue.css`); 018's round 2 wrote it a fourth time in `toast.css` without naming it there.
  The comments gain both `toast.css` and this file.
- **019 FR-010** ("no motion repeats by itself, except the playing indicator") gains three
  exceptions (spec clarification 8); 019's motion spec, if it asserts the absence of repeating
  animations site-wide, excludes `.skeleton`, `.nav-progress` and `[data-pending]`.
- **The suite's default**: 019 runs the browser suite with `reducedMotion: 'reduce'`; this feature's
  stability and waiting specs run under that default (nothing moves, so the measure is exact), and
  one describe in `loading-states.spec.ts` opts into `'no-preference'` to prove the shimmer, the bar
  and the mark run and that covers fade.
- **018's player**: the tab panels and the three images are in `Player.tsx` and the tab
  components as 018 left them; tasks name the roles, not only the lines. Round 2 rebuilt the view
  as one centred cluster from 60em, but the tab panels are still `NotesTab.tsx`'s three
  `role="tabpanel"` elements inside `.player__chapters` on `--surface`, so `--skeleton-raised` still
  sits on `--surface`, and `HistoryTab` and `NotesTab` still draw their loading line as
  `<p className="notes-note">`.
- **018's round 2 elsewhere**: the toasts (R3, R6, R1 row 33), the header's pills (R7.1),
  «Зберегти» without a status line (R7.3) and the backdrop's frame (R9). `--rise-confirm` and the
  player's cluster tokens are not used here.

## R14. Constitution: what is decoration here

The shimmer, the bar's growth, the pending mark's turn and every fade (arrivals, covers) are
decoration in the sense of Principle I: none carries information that is not also given in words
(the waiting announcement, the pending words, the content itself); none lies under text that is
being read (the shimmer is inside blocks with no text; the bar is three pixels at the top edge
above the banner's padding; the mark sits beside the words, not under them; a fade is of the content
itself, and the suite measures only resting states, 019 R13); all are hidden from assistive
technology; all stop under reduced motion, more contrast and forced colours (R13); none flashes
(the fastest repetition is the mark at 0.9 s a turn, a shape and not a flash).

## R15. Decided against, for the record

1. **A shell in the fallback document before scripts run** (R1, finding 29). A root
   `HydrateFallback` is what React Router renders into `__spa-fallback.html`; a static banner and
   footer there would be replaced on hydration by the real ones (which read the session and the
   player), and React would have to reconcile two different trees, or the fallback would have to
   duplicate the banner and footer without their providers. The pages concerned are personal or
   task pages reached mostly from inside the site, where the shell is already drawn; the gap lasts
   while the scripts load, which `modulepreload` already shortens. Recorded in `docs/BACKLOG.md`
   by the last task.
2. **A session hint on the device** (R7.6).
3. **Skeleton pages during navigation** (R6).
4. **A colour per cover** (R9).
5. **Optimistic offers** (showing «Продовжити» from a position cached on the device before the
   read): a cached position from another device's session is exactly the wrong offer 012 warns
   about.
