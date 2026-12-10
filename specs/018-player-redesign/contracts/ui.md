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
   - the volume group «Гучність», where offered (015).
5. The dock, `role="group" aria-label="Дії програвача"`: speed slot, timer slot, the note item
   (signed in), «Зберегти», «Крок», «Закрити». Each slot is the item followed, when shown, by its
   reset badge (section 4).
6. The panel: tabs «Розділи», «Нотатки», «Історія», and the selected tab's panel, which scrolls.

Focus order is document order. The heading takes focus on every opening.

## 2. Layout

| Width            | Columns | Cover                                          | Panel width            | Dock rows               |
| ---------------- | ------- | ---------------------------------------------- | ---------------------- | ----------------------- |
| from 80em (1280) | 3       | `clamp(12rem, 40dvh, 28rem)` wide, 2:3         | `--player-panel-wide`  | by container (R6)       |
| 60em to 80em     | 2       | above the stage, height from what is left       | `--player-panel`       | by container            |
| below 60em       | 1       | below «Згорнути», height from what is left      | full width, at bottom  | by container (3 on phones) |

- Three columns: «Згорнути» in a row of its own at the top left; below it cover, controls and panel,
  gaps `--space-8` (48 px), padding `--space-5` (24) at the top and `--space-6` (32) at the sides
  and bottom; cover and controls centred vertically, panel stretched to the full height.
- Two columns: «Згорнути» top left; the cover, stage and dock in a centred column; the panel beside
  them at full height; gap `--space-6` (32 px), padding `--space-4` (16) at the top and
  `--space-5` (24) at the sides and bottom.
- One column: padding `--space-2` at the top and `--space-4` at the sides, gaps `--space-3` (12 px,
  `--space-2` below 45em tall); «Згорнути», cover, stage, dock, then the panel to the bottom edge, top corners
  rounded, no bottom border; the panel shows its tabs and at least one whole row at 375 × 667, two
  at 390 × 844.
- Below 30em tall, any width: the view is in the page's flow after the region, the page scrolls and
  nothing is inert or locked.
- From 30em tall: the view covers the viewport; `<html data-player-open>` locks the page.
- At 1440 × 900, 1280 × 800, 1024 × 768, 390 × 844 and 375 × 667 nothing in the view scrolls but the
  panel's list.

## 3. The backdrop and the scrim

- Behind the view: the cover, `filter: var(--player-backdrop)`, filling the view.
- `.player__stage`: background `var(--player-scrim)`, radius `--radius-lg`, padding `--space-4`
  (`--space-3` below 45em tall), a soft edge in the same token. Nothing else in the view is
  translucent.
- The backdrop's box reaches `--space-12` beyond the view on every side, clipped by the view, so its
  blurred rim is off screen; `aria-hidden`, no pointer events, not selectable.
- Focus inside the view: the site's ring plus a `--ground` halo under it (R7), so the ring keeps 3:1
  over any cover.
- `prefers-contrast: more` and `forced-colors: active`: no backdrop; the view is `--ground`.
- Floors (pixel test): text 4.5, large text 3, icons and the slider 3, over white, yellow and
  magenta covers; a bare patch of backdrop at least 1.5 × `--ground`'s luminance, keeping the hue.

## 4. Reset badges

| Item  | Shown while                  | Name                      | Announced              |
| ----- | ---------------------------- | ------------------------- | ---------------------- |
| speed | the speed is not 1×          | «Скинути швидкість до 1×» | «Швидкість: 1×.»       |
| timer | a timer runs (any kind)      | «Вимкнути таймер сну»     | «Таймер сну вимкнено.» |

- A round button, 26 × 26 (`--dock-reset`), 2 px from the item's right and bottom edges, a × at 14
  px. Fill `--badge-listen-text`, glyph `--ground`, a 2 px `--surface-sunk` ring; hover fill
  `--heading`. Forced colours: `ButtonFace`, `ButtonText`.
- The item keeps an uncovered rectangle of at least 44 × 44.
- In the expanded view only; the bar's speed pill has none.
- After a press: no sheet opens, the change is said once, focus is on the item.

## 5. Sheets

| Opened by                                    | Focus on                                            | Ring drawn |
| -------------------------------------------- | --------------------------------------------------- | ---------- |
| Enter or Space (`click.detail === 0`)         | the control it focuses today (first or chosen option, the note's field, the editor's slider) | yes |
| a mouse, a pen, a finger (`detail >= 1`)      | the sheet's title, `<h2 class="sheet__title" tabindex="-1">` | no |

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

```
[icon] Книжку закрито. Місце збережено: Вступ, 0:02.   [▶ Продовжити слухати] [×]
```

- `<div class="player-closed">`: `<p class="player-closed__text">` the sentence (015, 016),
  `<button class="… primary">` with a play icon and «Продовжити слухати», and `<button
  class="player__button" aria-label="Сховати повідомлення">` with `CloseIcon`.
- With nothing saved: «Книжку закрито.» and the × only.
- Not a live region. The sentence is said once by the player's polite region, as today.
- No timer. It goes on its ×, on Escape inside it, when a book starts, when the address changes,
  and when the account signs out or the session ends.
- «Продовжити слухати»: the book plays from the saved place, the bar is back, the view stays closed,
  focus on the bar's play button.
- × or Escape: focus on the page's main heading (or `#main`).
- Opaque `--surface-raised`, `--border-structural`, `--radius-lg`, fixed `--space-4` above the
  viewport's bottom, centred, at most `min(40rem, 100% - 2 × --space-4)` wide; the buttons wrap
  under the sentence when the row is too narrow. The page's end and the focused element keep clear
  of it (015).
