# Contract: The Expanded Player on One Screen

Every string, element and size the feature shows. Ukrainian strings exactly as written here.
Numbers in pixels are at the default root size (16 px).

## 1. The view, in document order

Inside `<section class="player" aria-label="Програвач" data-expanded>`, after the hidden bar:

1. `<img class="player__backdrop" alt="" aria-hidden="true">`: the cover, decoration (R7).
2. `«Згорнути»`: `<button class="player__collapse" aria-label="Згорнути програвач">`, icon and the
   visible word «Згорнути». No `aria-expanded`.
3. The cover art, `alt=""`, as today.
4. `.player__stage`, on the scrim:
   - `<h2 class="player__heading" tabindex="-1" lang=…>` the chapter's title;
   - the status line when there is a problem, and for `signedOut` the link «Увійти» after it;
   - `<p class="player__byline">` «<book> · <authors>»;
   - the position slider, and under it, hidden from assistive technology, «33:12», «2 з 8» (not for
     a one-chapter book) and «-2:31:44»;
   - the transport: «Попередній розділ: …», «Назад на N секунд», «Пауза» or «Відтворити», the way
     back when offered, «Вперед на N секунд», «Наступний розділ: …»;
   - a row of «Згорнути програвач» with the volume group «Гучність» where offered (015): the pill
     `button.player__chevron` (round 2, section 7), from 60em;
5. The dock, `role="group" aria-label="Дії програвача"`: speed slot, timer slot, the note item
   (signed in), «Зберегти», «Крок», «Закрити». Each slot is the item followed, when shown, by its
   reset badge (section 4).
6. The panel: tabs «Розділи», «Нотатки», «Історія», and the selected tab's panel, which scrolls.
7. The ghost `button.player__ghost` «Згорнути програвач» (from 60em, round 2, section 7), last.

Round 2 (2026-12-11) wraps 3 to 6 in `.player__cluster` and puts a `.player__grabber` (aria-hidden)
first in the layout; below 60em the cluster is `display: contents`.

Focus order is document order. The heading takes focus on every opening.

## 2. Layout

**Round 2 supersedes the table and the three column rules that were here** (the three columns at 80em
and the two at 60em). From 60em the view is one centred cluster, as in the «Редизайн 2» boards:
«Згорнути» at the top left, and under it `.player__cluster`, a grid `[controls 1fr | panel]` in a box
of greatest width `--player-cluster-max` (960px at 1024, 1200 at 1440, 1440 at 2560), centred.

| Width | Box max | Panel | Gap | Cover (2:3) |
| ----- | ------- | ----- | --- | ----------- |
| 1024  | 960     | 340   | 32  | 150 × 225   |
| 1440  | 1200    | 420   | 56  | 220 × 330   |
| 2560  | 1440    | 480   | 72  | 340 × 510   |

Between the boards each is the lower of two straight lines through them (tokens `--player-cluster-*`),
so 1280 and 1920 lie between and no board is missed. The cover stands above the title in the controls'
column, centred, and its row is the one that grows first (up to its own height), so the stage and the
dock are never pushed off a 768 or 900px screen; what is left is shared by two `1fr` rows above and
below the column. The panel is stretched to the cluster's full height. Round 3 (owner): the layout's
bottom padding is `--player-bar`, so the cluster, the panel included, ends above the line where the
bar's top edge would be, and the ghost stands below it in the bar's strip, clear of the panel. Stage and dock are at most `--player-controls-max` (560px).

- Below 60em: one column, as before: «Згорнути», cover, stage, dock, then the panel to the bottom edge, padding
  `--space-2` at the top and `--space-4` at the sides, gaps `--space-3` (12 px, `--space-2` below
  45em tall); top corners rounded, no bottom border; the panel shows its tabs and at least one whole
  row at 375 × 667, two at 390 × 844. The grabber (36 × 4, muted) is at the very top of the view.
- Below 30em tall, any width: the view is in the page's flow after the region, the page scrolls and
  nothing is inert or locked.
- From 30em tall: the view covers the viewport; `<html data-player-open>` locks the page.
- At 1920 × 1080, 1440 × 900, 1280 × 800, 1024 × 768, 390 × 844 and 375 × 667 nothing in the view
  scrolls but the panel's list.

## 3. The backdrop and the glass

- Behind the view: the cover, `filter: var(--player-backdrop)`, filling the view. Round 2:
  `blur(4rem) brightness(0.42) saturate(1.9)`.
- Round 3 (owner): the stage is one card in the cover's own colour at one fixed lightness: its
  `::before` is `--player-glass` (`rgb(44 44 44)`) with `mix-blend-mode: luminosity`, a crisp
  `--radius-lg` edge and a hairline `--player-glass-edge`. It replaces round 2's 28% navy stage
  with soft 46% plates under the text, which showed as separate dark patches on a light cover, and
  a first round 3 try at `backdrop-filter: brightness(0.5)`, which turned a dark cover's card
  black. The sliders bind: 3.17 against 3:1 over magenta. The transport row shows 0.14 to 0.35 of
  the bare backdrop's luminance, which `player-contrast.spec.ts` holds at 0.12, and keeps the
  cover's hue, which it also asserts.
- `.player__stage`: radius `--radius-lg`, padding `--space-4` (`--space-3` below 45em tall), no
  background of its own; its children are `position: relative` above the `::before`. Nothing else in the view is translucent.
- The backdrop's box reaches `--space-12` beyond the view on every side, clipped by the view, so its
  blurred rim is off screen; `aria-hidden`, no pointer events, not selectable.
- Focus inside the view: the site's ring plus a `--ground` halo under it (R7), so the ring keeps 3:1
  over any cover.
- `prefers-contrast: more` and `forced-colors: active`: no backdrop; the view is `--ground`.
- Floors (pixel test): text 4.5, large text 3, icons and the slider 3, over white, yellow and
  magenta covers; a bare patch of backdrop at least 1.5 × `--ground`'s luminance, keeping the hue.

## 4. Reset badges

| Item  | Shown while             | Name                      | Announced              |
| ----- | ----------------------- | ------------------------- | ---------------------- |
| speed | the speed is not 1×     | «Скинути швидкість до 1×» | «Швидкість: 1×.»       |
| timer | a timer runs (any kind) | «Вимкнути таймер сну»     | «Таймер сну вимкнено.» |

- Round 2: a round button, 24 × 24 (`--dock-reset`), laid over the item's upper right corner, `top:
2px; right: 2px`, absolutely positioned, a × at 14 px. Fill `--badge-listen-text`, glyph
  `--ground`, a 2 px `--surface-sunk` ring; hover fill `--heading`. Forced colours: `ButtonFace`,
  `ButtonText`. The item's icon and word do not move when it comes or goes (the 20px shift is gone),
  and an item with a badge has its icon on the line of one without.
- The item keeps an uncovered rectangle of at least 44 × 44.
- In the expanded view only; the bar's speed pill has none.
- After a press: no sheet opens, the change is said once, focus is on the item.

## 5. Sheets

| Opened by                                | Focus on                                                                                     | Ring drawn |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- | ---------- |
| Enter or Space (`click.detail === 0`)    | the control it focuses today (first or chosen option, the note's field, the editor's slider) | yes        |
| a mouse, a pen, a finger (`detail >= 1`) | the sheet's title, `<h2 class="sheet__title" tabindex="-1">`                                 | no         |

Everything else about sheets is unchanged: the close button «Закрити», Escape, the backdrop, focus
back to the opener, above the opener from 40em and from the bottom below it.

### «Свій час»

- One bordered box; inside it, centred as one unit, the digits (20 px is the canvas's size; the
  site's `--text-lg`) and «хв» (`--text-sm`, `--text-muted`, hidden from assistive technology).
- The field: `role="spinbutton"`, named by the legend «Свій час», value text in words (unchanged).
- Valid value: no line under the box. Out of range: «Від 1 хвилини до 8 годин.» under the box in
  `--danger`, the field's description, and the box's border in `--danger`.
- The focus ring is drawn on the box.

## 6. The closing message

**Round 2 replaces the box with a toast** (Sonner, section 8). The old `.player-closed` and its rules
are gone.

```
[check] Книжку закрито. Місце збережено: Вступ, 0:02.   [Продовжити слухати] [x]
```

- `li.toast.toast--closing` in the toast region: the sentence (`.toast__title`, 015, 016), the check
  icon, the action button «Продовжити слухати» (or «Слухати знову з початку» for a finished book),
  and Sonner's close button named «Сховати повідомлення».
- With nothing saved: «Книжку закрито.» and the close button only.
- It stays until dismissed (`duration: Infinity`). The sentence is said once, by the toast region,
  which is polite; the provider no longer announces it.
- It goes on its ×, on Escape inside it, when a book starts, when the address changes, and when the
  account signs out or the session ends (the player clears it from the one place `notice` is cleared).
- «Продовжити слухати»: the book plays from the saved place, the bar is back, the view stays closed,
  focus on the bar's play button (the player leaves the toast first, because Sonner gives focus back
  to what had it before the toast as soon as it leaves).
- × or Escape: focus on the page's main heading (or `#main`).
- The page's end and the focused element keep clear of it (015), measured from the card.

## 7. Collapsing, the swipe and the ghost (round 2)

- «Згорнути програвач» is the name of three controls, all doing what the first does (collapse, focus
  to the bar's toggle): the top left `button.player__collapse`; `button.player__chevron`, an outlined
  pill (chevron icon, the visible word «Згорнути», and a visually hidden « програвач») in one row with
  the volume, alone and centred where there is none, from 60em; and `button.player__ghost`, a 48px
  circle at the view's bottom right, translucent at rest and raised on hover, from 60em. The dock's
  «Закрити» is never beside one. The pill and ghost are not drawn below 60em, where the top left control
  and the swipe are.
- The expanded view is a swipe target on touch below 60em (and from 30em tall): a pointer drag with
  `pointerType === 'touch'` that starts on the cover, the heading, the byline or the top left control
  (these have `touch-action: pan-down pinch-zoom` while the view is at its top, `data-scrolled` unset, so the pinch and the scroll up stay the browser's; a second finger ends the swipe; the transition and transform written are cleared on every end) moves `.player__view` with `transform: translateY()` (never
  `.player`); let go past 25% of the view's height or faster than 0.5px/ms it collapses, else it
  springs back in 200ms. Under reduced motion the view does not follow and does not spring. Drags that
  start in the list, a slider, a sheet or elsewhere are not the view's.
- «2 з 8» is centred under the slider: `.player__times` is a grid `1fr auto 1fr`.
- «Крок перемотки» is `fit-content` wide from 40em, centred over its opener by `translate`; the other
  sheets keep their widths.
- The header navigation's links are 44px pills (`padding: 0 12px`, radius 22px, gap 8px), a
  `--surface` fill on hover, and on the current page that fill with the inset bar in the action colour.

## 8. Toasts (round 2)

One `<Toaster>` (Sonner, `components/Notifications.tsx`) beside the footer, outside `#main`, the header
and the footer, so it is not inert while the view is open and stands above it. Bottom centre, above the
player's bar when there is one; top centre while the view is open from 60em (`html[data-player-open]`),
where it covers no control, and bottom centre on a phone, where it lies over the panel. Region label «Сповіщення», polite. Unstyled by Sonner and drawn by
`toast.css`: a raised card, `--border-control` edge (an `--danger` edge for errors, besides the warning
icon), the action in the accent colour with no underline. Reduced motion: no transition; forced colours:
a `CanvasText` edge.

- «Додано до бібліотеки» (4s, with the link «Відкрити» to `/library`) and «Прибрано з бібліотеки»
  (4s) replace each other (one toast id). The failures of 008 go as error toasts with a close button
  and stay until dismissed. The old status regions of the save toggle are gone.
- The closing message, section 6.
