# Contract: Sleep timer interface

**Feature**: `specs/009-sleep-timer/` | **Date**: 2026-12-06

What a person, a keyboard and a screen reader meet. Wording is Ukrainian (FR-027) and is the
contract: the browser specs assert these names. Text in «» is literal; `{…}` is filled in.
Rationale is in [research.md](../research.md), state rules in [data-model.md](../data-model.md).
Colours are named by token (`frontend/src/styles/tokens.css`); no new token is needed.

Every section ends with the requirement ids it satisfies.

## 1. Place in the expanded player

The row of actions under the transport in the expanded view (005 contract section 2, item 12; 006
ui §8), in source order:

| #   | Element                                                             | From     |
| --- | ------------------------------------------------------------------- | -------- |
| 1   | Speed, native `<select>` as a pill                                  | 005, 006 |
| 2   | «Налаштування програвача», icon button                              | 006      |
| 3   | **Sleep timer pill** (section 2)                                    | this     |
| 4   | **Sleep timer menu** (section 3), only while open, directly after 3 | this     |

Feature 008 adds «Зберегти» to this row; it goes after 3 and 4 (plan, merge section). The compact
bar gains nothing, at any width (FR-001). The row already wraps (`flex-wrap: wrap`), so at 320 px
the pill moves to a line of its own rather than scrolling sideways.

FR-001, FR-026.

## 2. The pill

```html
<span class="sleep-timer">
  <!-- position: relative; the menu's anchor -->
  <button
    type="button"
    class="player__pill sleep-timer__button"
    aria-label="Таймер сну: вимкнено"
    aria-haspopup="menu"
    aria-expanded="false"
  >
    <!-- + aria-controls={menuId} while open -->
    <svg …moon… aria-hidden="true" focusable="false" />
    <span class="sleep-timer__face" data-value=" 23:41">Таймер</span>
  </button>
  <!-- the menu, section 3, only while open -->
</span>
```

| Timer                      | Face (visible)                        | `aria-label`                                      |
| -------------------------- | ------------------------------------- | ------------------------------------------------- |
| off                        | «Таймер»                              | «Таймер сну: вимкнено»                            |
| minutes, 60 s or more left | «Таймер {m:ss}» or «Таймер {h:mm:ss}» | «Таймер сну: ще {N} {хвилина / хвилини / хвилин}» |
| minutes, under 60 s left   | «Таймер 0:59» to «Таймер 0:01»        | «Таймер сну: менше хвилини»                       |
| end of chapter             | «Таймер: до кінця розділу»            | «Таймер сну: до кінця розділу»                    |

Rules for the face and the name are in data-model.md section 3.

- **The value is generated content.** Only «Таймер» is text in the button. What follows it («
  23:41», «: до кінця розділу») is in `data-value` and drawn by `.sleep-timer__face::after`
  (`content: attr(data-value)`, `white-space: pre`). axe's `label-content-name-mismatch` (serious)
  reads every visible text node as the label, `aria-hidden` ones included, and asks the name to
  contain it; with the clock as text, the name would have to carry it and change every second
  (research R8). Generated content is neither text to axe nor part of the name, which is the
  `aria-label` and says the same in words. A test reads the face as the text plus `data-value`.
  (Amended during implementation, 2026-12-06.)

- **Look.** The same pill as the speed control (`player__speed-select` today): `min-height:
var(--target-min)`, padding `var(--space-2) var(--space-4)` with room for the icon at the start,
  `--text-sm`, weight 600, `font-variant-numeric: tabular-nums` so the countdown does not jitter,
  `--heading` text on a `--surface` fill with a `--border-control` border, radius
  `var(--target-min)`. The shared look becomes one class, `.player__pill`, applied to the speed
  select and to this button, so the two cannot drift (and 008's «Зберегти» can take it too).
- **Icon.** The moon, 20 px, in `currentColor`, before the face (section 5).
- **Focus.** The site's focus ring, `--focus`, as every player control.
- **While counting**, the face changes once a second and the name once a minute. Nothing about the
  pill is live: no `role="timer"`, no `aria-live`, no `aria-atomic`, inside the player region or
  outside it.
- **While a menu choice is open**, `aria-expanded="true"` and `aria-controls` names the menu.
- **No animation** of any kind, under any motion preference.

FR-002, FR-003, FR-004, FR-024, FR-026.

## 3. The menu

```html
<ul role="menu" id="{menuId}" aria-label="Таймер сну" class="sleep-timer__menu">
  <li role="none">
    <button type="button" role="menuitemradio" aria-checked="true" tabindex="-1">✓ Вимкнено</button>
  </li>
  <li role="none">
    <button type="button" role="menuitemradio" aria-checked="false" tabindex="-1">15 хвилин</button>
  </li>
  <li role="none">
    <button type="button" role="menuitemradio" aria-checked="false" tabindex="-1">30 хвилин</button>
  </li>
  <li role="none">
    <button type="button" role="menuitemradio" aria-checked="false" tabindex="-1">45 хвилин</button>
  </li>
  <li role="none">
    <button type="button" role="menuitemradio" aria-checked="false" tabindex="-1">1 година</button>
  </li>
  <li role="none">
    <button type="button" role="menuitemradio" aria-checked="false" tabindex="-1">
      До кінця розділу
    </button>
  </li>
</ul>
```

- **Names.** Each item's name is its text, exactly as above. The check mark is an `aria-hidden` icon
  (section 5), shown only on the checked item, in a fixed-width slot at the item's start so the
  labels stay aligned; it is what marks the choice by more than colour (FR-005).
- **Look.** `--surface` fill (opaque, so axe measures every item), `--border-control` border, radius
  `--radius-lg`, `--shadow-region`, as the account panel (006 ui §3). Items are full-width, at least
  44 px tall, `--text` at `--text-base`; the checked one is also weight 600 in `--heading`. Hover
  and focus: a `--surface-raised` fill and the `--focus` ring on the focused item. In forced colours
  the check icon and the focus ring carry the state, since fills are dropped.
- **Position.** Absolute, right-aligned to the pill, opening upward above it by default; downward
  when the space above it, inside the expanded view's scroller (or the viewport, in the
  short-viewport layout), is less than the menu's height (research R9). Never wider than the
  viewport less the gutters.
- **Rendered only while open**, so nothing in it is counted or reached while shut.

FR-005, FR-026.

## 4. Keyboard and pointer

| Where     | Key or action                      | Result                                                                                              |
| --------- | ---------------------------------- | --------------------------------------------------------------------------------------------------- |
| pill      | Enter, Space, click                | opens; focus on the checked item                                                                    |
| pill      | ArrowDown, ArrowUp                 | opens; focus on the checked item                                                                    |
| menu item | ArrowDown / ArrowUp                | next / previous item, wrapping from the last to the first and back                                  |
| menu item | Home / End                         | first / last item                                                                                   |
| menu item | Enter, Space, click                | applies the choice (section 6), closes, focus to the pill                                           |
| menu item | Escape                             | closes, focus to the pill, choice unchanged; the event stops there, so the expanded view stays open |
| menu item | Tab, Shift+Tab                     | closes; focus moves on as Tab normally would (Shift+Tab lands on the pill)                          |
| anywhere  | pointer down outside pill and menu | closes; focus is not moved                                                                          |
| pill      | Escape with the menu shut          | unchanged from 005: collapses the expanded view                                                     |

No type-ahead and no single-key shortcuts (005 FR-032). Focus moves only as this table says
(FR-025).

FR-006, FR-007, FR-008, FR-025, SC-001.

## 5. Icons

Added to `frontend/src/components/icons.tsx`, following every rule of 006 contracts/icons.md
(inline, `aria-hidden="true"`, `focusable="false"`, `currentColor`, stroke icons with
`fill="none" stroke-linecap="round" stroke-linejoin="round"`).

| Icon               | Kind   | Markup inside the `<svg viewBox="0 0 24 24">`                   | Size         |
| ------------------ | ------ | --------------------------------------------------------------- | ------------ |
| Sleep timer (moon) | stroke | `<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>` | 20, stroke 2 |
| Check              | stroke | `<path d="M20 6 9 17l-5-5"/>`                                   | 18, stroke 2 |

The moon is the canvas's own (the design brief); the check is Lucide "check", the family the
settings icon already comes from, because the canvas draws no menu.

## 6. Behaviour

- **Choosing a time** sets it to its full length and starts counting at once if audio is playing,
  or when it next plays; the same time chosen again starts over. **«До кінця розділу»** sets the
  chapter choice. **«Вимкнено»** switches it off. None of these is announced: focus is back on the
  pill, which reads its new name (FR-006, FR-024).
- **Counting** happens only while audio is actually playing (data-model section 2).
- **The stop**, for a time: the player pauses as its pause control does and saves the position;
  for the chapter: the next chapter is held at its beginning, paused, and saved there. Either way
  the timer is off afterwards and the live region says «Таймер сну зупинив відтворення.» once
  (FR-010, FR-016). If the menu is open at that moment it stays open and «Вимкнено» becomes the
  checked item; focus does not move.
- **The fade**: the last 10 s before either stop, volume falling as data-model section 4; restored
  after the stop. Under `prefers-reduced-motion: reduce` it is the same (FR-019 to FR-021). Where
  the volume cannot be set, no fade, same moment (FR-023).
- **During the fade**, any of play, pause, skip, seek, previous, next, a chapter start, a speed
  change, from the page or the Media Session, restores the volume, switches the timer off,
  announces «Таймер сну вимкнено.», then does what it always does (FR-022).
- **The end of the book**: 005's finish and «Книжку завершено.» only; the timer is off (FR-012).
- **Sign-out**: the player is cleared and the timer with it. **A reload**: off (FR-014, FR-015).
- **The Media Session** is unchanged: no metadata, action or position mentions the timer.

## 7. Announcements

The provider's one live region (005 contract section 3) gains two rows:

| Event                                                             | Text                              |
| ----------------------------------------------------------------- | --------------------------------- |
| a timer stops playback (a time running out, or the chapter's end) | «Таймер сну зупинив відтворення.» |
| a person's action during the fade switches the timer off          | «Таймер сну вимкнено.»            |

A timer stop at the end of a chapter does not also say «Розділ: {title}» for the chapter it holds.
Choosing anything in the menu, and the countdown, are never announced.

FR-024.

## 8. Amendments to earlier contracts

Made in this feature's implementation, each marked "(amended by 009, 2026-12-06)" in place, as
earlier features amended 005:

| Document                                       | Where                       | Change                                                                                                                                  |
| ---------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `specs/005-audio-playback/contracts/player.md` | section 2, item 12          | the row of actions holds speed, player settings and the sleep timer (009 contracts/ui.md); saving to a library is still a later feature |
| `specs/005-audio-playback/contracts/player.md` | section 3                   | the two rows of section 7 above join the table; "exactly these things" stays true of the amended table                                  |
| `specs/006-site-redesign/contracts/ui.md`      | section 8                   | "No timer, save or «Ще дії» anywhere" becomes "No save or «Ще дії»; the sleep timer is 009's"                                           |
| `specs/006-site-redesign/contracts/icons.md`   | "Not drawn in this feature" | the moon is drawn by 009                                                                                                                |
