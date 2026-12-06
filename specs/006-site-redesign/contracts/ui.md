# Contract: Interface

What each changed piece of the interface renders, how it behaves, and the canvas measurements it is
built to. Colours are named by token ([data-model.md](../data-model.md), section 4); the canvas's
own values are given in brackets where they decide a new token. Icons are in [icons.md](icons.md).

Every section ends with the requirement ids it satisfies, so tasks and tests can cite them.

## 1. Page frame and ground

```text
┌ ground: grain + «AUDIO library» watermark, visible ─────────────────────────┐
│ ┌ header: --surface-chrome, full width, opaque ────────────────────────────┐ │
│ └──────────────────────────────────────────────────────────────────────────┘ │
│   gutter    ┌ main column: --ground, opaque, max 1240 px ┐    gutter        │
│ (decoration │  page content                              │  (decoration     │
│   visible)  └────────────────────────────────────────────┘    visible)      │
│ ┌ footer: --surface-chrome, full width, opaque ────────────────────────────┐ │
│ └──────────────────────────────────────────────────────────────────────────┘ │
│ ┌ player bar (when loaded) ────────────────────────────────────────────────┐ │
└─────────────────────────────────────────────────────────────────────────────┘
```

- The main column is a region in the 003 sense: opaque `--ground` fill, so axe stops there and no
  running text sits on the decoration (FR-044a). The book hero is full width and covers the gutters
  with its own backdrop and opaque `--ground` fill (section 6). Below it the page column is left
  unfilled on that page only, and the book body is the column instead: max `--content-max`, opaque
  `--ground`, with the decoration visible in the gutters beside it as on every other page
  (section 7, `contrast.spec.ts` «is visible in the gutters beside a book page body»).
- One inset for every page: the trail, the card pages' headings, the hero's content and the book
  body all start `--space-4` inside the 1240 px column (116 px from the left at 1440).
- Gaps between regions (above and below the main column's content, between footer and bar) show
  the decoration.
- Decoration unchanged in kind: `aria-hidden`, `user-select: none`, motionless, removed under
  `prefers-contrast: more` and `forced-colors: active`. Only its visibility changes (research R10).

FR-044, FR-044a, SC-010.

## 2. Header

Desktop (canvas «Каталог (десктоп)»): one row, `padding: 14px 32px`, gap 32 px, bottom border
`--border-structural`. In order: wordmark link «AUDIO library» (Fixel Display 700, 22 px,
`--heading`); nav «Каталог», «Автори», «Про проєкт» (15 px, gap 24 px, current page `--heading` with
a 2 px `--action` underline drawn as `inset` box-shadow, and `aria-current="page"`); search field
(flex 1, max 520 px, pushed right); account slot.

Search field: 44 px tall, radius 22 px, `--surface-sunk` fill, `--border-control` border, text 16 px
(never below, iOS zoom), padding-left 44 px for the magnifier at left 15 px, `--text-muted`
placeholder. A visible-to-screen-readers label stays. No submit button. Enter submits by GET to
`/search` as today.

Phone (below `40em`): the row wraps, in source order, so the lines read in the order a keyboard
walks them (004 FR-010; no `order`, no grid placement). The wordmark first; then the three nav
links, wrapping as 004 requires; then a line holding the «Пошук» control (44 px square, magnifier
22) and the account slot at its end, kept together by a `.site-header__tools` wrapper that has no
box on wide screens (`display: contents`). Where a line has room for the next group, the next group
joins it (at 390 px that is three lines; from about 600 px the whole bar is one). The search field
is hidden until revealed; revealed, it opens on that last line between «Пошук» and the account.

_Changed in implementation (US4):_ the canvas puts «Пошук» and the account on the wordmark's line
and the nav on a second line. That puts two controls before the navigation on screen and after it
in the tab ring, which 004 FR-010 and the header's existing no-`order` rule forbid, and the reserved
account slot (FR-038) is too wide for «Пошук» and the account to share the nav's line at 390 px.
Moving them up is a CSS-only change if the owner prefers the canvas over the reading order.

The «Пошук» control is `<a href="/search" aria-label="Пошук">`; with scripts, activating it reveals
the field and focuses it and sets `aria-expanded="true"` on it (`aria-expanded` and
`aria-controls` appear only once scripts run, because before that it is a plain link); Escape in
the field, or the field losing focus while empty, hides it. Escape returns focus to the control;
losing focus returns it only when focus would otherwise land nowhere, so Tab moves on normally. On
`/search` the field is revealed from the first render.

_Without scripts:_ «Пошук» goes to `/search`, the same place the field's GET submission goes.
`/search` is deliberately not prerendered (`scripts/catalogue-paths.mjs`), so with no scripts that
page renders an empty shell however it is reached; the field being open there is verified with
scripts.

FR-033, FR-034, FR-040, FR-041.

## 3. Account slot

Signed in: a 44 px round button (`--surface-raised` fill, `--border-control` border, `--heading`
text, 600 weight) showing the first character of the address uppercased. _Changed in
implementation (US4):_ 44 rather than the canvas's 40, because 44 is the target floor every
control on the site keeps.
`aria-label="Обліковий запис: listener1@example.org"`, `aria-expanded`, `aria-controls` → the panel.
Activated, a panel opens below it aligned right: `--surface` fill, `--border-control` border, radius
`--radius-lg`, `--shadow-region`, holding the address as text and the «Вийти» button (unchanged
behaviour and status messages). Closes on Escape, outside click, or after «Вийти»; Escape and outside
click return focus to the avatar, except that a click on another control leaves focus on that
control. Tabbing out of the panel also closes it, so it never covers the control focus moved to.
`hidden` while closed. axe cannot finish contrast for text in the open panel (it overlaps both the
banner and the page below, so its samples disagree: `elmPartiallyObscuring`), so
`signed-in.spec.ts` measures the panel's text pairs from computed style instead.

Signed out: unchanged single «Увійти» link. Loading: unchanged reserved empty slot. The
`<nav aria-label="Обліковий запис">` landmark is present in all three.

FR-035 to FR-038.

## 4. Book card

```html
<li class="book-card">
  <div class="cover-frame" style="background-image: url(smallest)">  <!-- 2:3, radius 10 px, shadow -->
    <!-- ::before draws the fill: blur(22px) brightness(.55) saturate(1.2), cover, scaled 1.15.
         A pseudo-element, not an <img>: a scaled img's box overlaps the title and axe
         then reports its contrast as unchecked (bgOverlap). -->
    <img class="cover-frame__image" alt="">                     <!-- contain -->
  </div>
  <h2 class="book-card__title"><a href="/books/slug">Title</a></h2>  <!-- ::after covers the card -->
  <p class="book-card__authors">Name, Name</p>
  <p class="book-card__meta">12 год 18 хв <span class="mark mark--listen">Можна слухати</span></p>
</li>
```

- Grid: `repeat(auto-fill, minmax(220px, 1fr))`, gap 40 px rows, 32 px columns; on phones two
  columns, gap 24 px by 16 px.
- Title Fixel Display 600, 17 px (15 on phone), `--heading`; authors 14 px `--text-muted`; meta
  13 px `--text-muted`. Text wraps, never truncates.
- Mark: pill, 12 px, 600, padding 3 by 10 px. «Можна слухати» with the small play icon on
  `--badge-listen` in `--badge-listen-text`; «Аудіо незабаром» on `--badge-soon` in
  `--text-muted`. Shown at every width.
- The card is `position: relative`; the title link's `::after` has `inset: 0`. Focus: the card shows
  a 3 px `--focus` outline via `:focus-within`. Hover: `--badge-listen` tint background and, only
  without reduced motion, a 3 px lift.
- Heading level: `h2` on the catalogue and search pages (under the page's `h1`), `h3` on an author
  page if that page already has `h2` sections; the component takes the level as a prop.
- Used by the catalogue, search results and an author's page. No author links inside.

FR-001 to FR-009.

## 5. Pagination

Centred under the grid, 56 px above. «Попередня» and «Наступна» as pills with chevrons (next one
outlined in `--border-control`), page numbers as 44 px round links, current page filled `--action`
with `--on-action` text and `aria-current="page"`, an ellipsis `aria-hidden`. Disabled ends are not
links. Not rendered for one page. Behaviour and addresses are 004's, unchanged.

FR-007.

## 6. Book hero

```text
┌ section.book-hero (full width, border-bottom) ───────────────────────────────┐
│ div.book-hero__backdrop  (aria-hidden, the hero's own box; smallest cover    │
│   as background-image at size 0 0)                                           │
│   ::before  the image, cover, scale 1.2, --player-backdrop filter            │
│   ::after   the scrim, --hero-scrim, solid colour, no gradient               │
│ ┌ inner, max 1240 px, padding 16 (the trail's inset, section 1) ────────────┐ │
│ │ breadcrumbs                                                               │ │
│ │ ┌ cover 280 px, 2:3 ┐  «Аудіокнига» label                                 │ │
│ │ │                   │  h1 title, Fixel Display 700, 52 px (32 on phone)  │ │
│ │ │                   │  authors as links, 18 px                           │ │
│ │ │                   │  12 год 18 хв · 8 розділів · Українська            │ │
│ │ │                   │  [ListenControl]                                   │ │
│ │ └───────────────────┘  [BookProgress]                                    │ │
│ └───────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────┘
```

- Nothing in the hero's stack extends outside the hero's box: the hero clips (`overflow: hidden`),
  the enlarged image is a pseudo-element, and the backdrop is ordered under the content by tree
  order with no z-index (research R4 says why each matters to axe). Under
  `prefers-contrast: more` and `forced-colors: active` the backdrop is not rendered.
- The trail is the hero's first line. The route's handle says `fullWidth` (a function of the loader
  data, true only for a found book), and the page frame then leaves out its own trail and its width
  limit, so the trail is drawn once.
- Grid `280px minmax(0, 1fr)`, gap 48 px, **aligned to the top** (the canvas aligns to the bottom:
  bottom-aligned, the saved position arriving and wrapping «Слухати з початку» onto a second line
  moved the title and the first listen button up the page, which the loading edge case forbids);
  below `40em` the cover (200 px) stacks above the text.
- No cover: the placeholder in the frame, and no backdrop at all (the plain ground).
- Facts line: `--text-muted`, 15 px, items separated by `·` marked `aria-hidden`. The language is
  the language's Ukrainian name.
- Listen buttons: primary 56 px tall, radius 28 px, `--action` fill; secondary the same size,
  outlined in `--border-control` on an opaque `--surface-chrome` fill so axe can measure it. All 005
  ListenControl states unchanged in behaviour.
- `BookProgress`: a 4 px track (`--track`) with an `--action` fill, max 520 px wide, `aria-hidden`,
  and beside it the text «Прослухано N%» in `--text-muted` 14 px, which is what a screen reader
  reads. Reserved height while the saved position is being read; absent for signed-out visitors and
  for a book not started. The slot is reserved on every book with a recording, whoever is looking,
  so nothing moves when the answer arrives.
- «Аудіокнига» is a decorative label, `aria-hidden`.
- The `h1` keeps `lang={book.language}` and `tabIndex={-1}` focus handling from today.

FR-010 to FR-013, FR-019.

## 7. Below the hero

Two columns at desktop, `minmax(0, 1fr) 320px`, gap 56 px, max 1240 px; one column on phones with the
details panel after the chapters. The body is this page's content column: an opaque `--ground`
region, inline padding `--space-4` like the hero above it, with the decoration visible in the
gutters beside it and in the gap above the footer (section 1, FR-044a). _Changed in polish:_ it was
first drawn edge to edge on a filled page column, which hid the decoration on the whole page.

- «Про книжку»: `h2` Fixel Display 24 px; description 17 px, line-height 1.65, max `--measure-prose`.
- «Розділи»: `h2` and, right-aligned, «8 розділів, 12 год 18 хв» in `--text-muted`. Rows: grid
  `52px 40px minmax(0,1fr) 160px 96px` (play, number, title, progress, duration), radius 12 px; the
  stopped chapter's row on a `--badge-listen` tint. Progress cell: 4 px bar, `aria-hidden`; the
  row also carries visually hidden text «прослухано» (complete) or «прослухано N%» (stopped
  chapter), and the stopped chapter shows visible «Ви зупинилися тут» in `--badge-listen-text`
  13 px under the title. The 005 «Зараз грає» mark for the loaded chapter stays, and takes the
  place of «Ви зупинилися тут» on that row: while the book is loaded, the progress follows the
  player (FR-017), so the stopped chapter is the playing one. Phone: the bar moves under the title,
  the duration keeps its column.
- The two sections carry no accessible name, so they add no landmarks; their `h2`s are how a screen
  reader moves between them.
- «Деталі»: `aside` named by its `h2` (`aria-labelledby`) on `--surface`, `--border-structural` border, radius 16 px, padding 24 px; `h2`
  18 px; a `dl` of Автор (links), Тривалість, Розділів, Мова, and Озвучує only when present.

FR-014 to FR-018.

## 8. Player bar (variant B) and expanded player

Layout as 005 built it; the canvas variant B is what it already is. Changes: every icon from
icons.md; skip buttons are `SkipButton` (section 9); the bar's speed pill keeps the native select.
The expanded view's controls row gains the settings button immediately after the speed pill. No
save or «Ще дії» anywhere; the sleep timer is 009's (amended by 009, 2026-12-06).

FR-020, FR-024, FR-025, FR-031, FR-032.

## 9. Skip button

```html
<span class="skip">
  <button type="button" class="player__button" aria-label="Назад на 15 секунд">
    <svg …>…<text class="skip-icon__number">15</text></svg>
  </button>
  <span class="skip__confirm" aria-hidden="true" key={presses}>−15</span>   <!-- only without reduced motion -->
</span>
```

- Name: «Назад на N секунд» / «Вперед на N секунд», N the chosen interval.
- Confirmation: «−N» (U+2212) or «+N», 16 px 700 `--heading`, starting over the button and rising
  about 12 px while fading out over 600 ms. Each press remounts it, and it is removed when its
  animation ends; at rest it is `opacity: 0`, so it cannot stay on screen if the animation does
  not run. Pointer, touch and keyboard presses show it; lock-screen and headphone skips do not
  (nothing on screen was pressed). Not rendered at all under `prefers-reduced-motion: reduce`.
- The number is SVG `<text>`, which axe never measures (it counts the `<svg>` behind it as an
  image). `player-layout.spec.ts` takes exactly that node out of its zero-incomplete assertion
  and measures its painted fill against the fill behind it at 4.5:1 instead; the token lint
  holds `--heading` at 4.5 on `--surface-raised` and `--surface` (amended in US3).

FR-021 to FR-023, FR-028.

## 10. Player settings sheet

```html
<button type="button" class="player__button" aria-label="Налаштування програвача"
        aria-haspopup="dialog" aria-expanded="false">⚙</button>

<dialog class="player-settings" aria-labelledby="player-settings-title">
  <h2 id="player-settings-title">Налаштування програвача</h2>
  <button type="button" aria-label="Закрити налаштування">✕</button>
  <fieldset><legend>Крок перемотки назад</legend>  5 с · 10 с · 15 с · 30 с  (radios)</fieldset>
  <fieldset><legend>Крок перемотки вперед</legend> 5 с · 10 с · 15 с · 30 с  (radios)</fieldset>
</dialog>
```

- Opened with `showModal()`. Bottom sheet: fixed to the viewport bottom, radius 20 px on the top
  corners, `--surface` fill, `--border-control` top border, padding 8 by 16 px. Full width on phones,
  centred and capped at 480 px on wide screens.
- Choices: four equal columns; each label is a 44 px tall target holding a 32 px pill
  (`--border-control` outline, 13 px); the checked one is `--action` with `--on-action` text 600.
  Native radios, visually hidden but focusable, focus ring `--focus` on the pill.
- On open, focus lands on the checked choice of «Крок перемотки назад», so the first arrow key
  already changes it (SC-007: six keystrokes for both groups). This is what `autofocus` would
  do; it is done by focusing that radio right after `showModal()`, because React handles
  `autoFocus` itself, before the dialog is shown, and does not write the attribute.
- The dialog is rendered only while open, so none of its controls exists, to be counted or
  reached, while it is shut. Escape inside it is stopped from reaching the player region, which
  would otherwise collapse the expanded view with the same key.
- Its `::backdrop` is `--sheet-backdrop`. The radios are unpainted (`opacity: 0`) and stretched
  over the whole 44 px label rather than visually hidden, so each radio's own box is the target.
  In forced colours the checked pill keeps a 3 px `Highlight` edge, since fills are dropped.
- Choosing applies at once and is written to the device. Escape (native `cancel`) and the close
  button close it; focus returns to the settings button; `aria-expanded` follows.
- Speed is not in the sheet.

FR-025 to FR-030.

## 11. Footer

Full width, `--surface-chrome`, top border `--border-structural`, padding 36 by 32 px (32 by 16
below `40em`), `--text-sm` (15 px; the scale has no 14 px step) `--text-muted`, two ends with
`space-between`, wrapping: «AUDIO library, бібліотека українських
аудіокниг» and a `nav` with «Про проєкт» and «Ліцензія шрифту Fixel» (the OFL file). Links in
`--text-muted`, underlined.

FR-039, FR-046.
