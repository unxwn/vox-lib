# Contract: The Timer Sheet, the Full Player's Opening, the Ground and the Light

Names are exact. «…» is visible text; _name_ is the accessible name. Everything not named here is as
011 contracts/ui.md and 009 contracts/ui.md left it.

## 1. The timer sheet «Таймер сну»

### Order in the document

1. Header: the title «Таймер сну» (labels the dialog) and «Закрити» (011).
2. While a timer runs, the status block (011) and, under it, one row of extension buttons.
3. `<fieldset>` with the visually hidden legend «Зупинити через»: the preset chips, native radios.
4. `<fieldset>` with the visible legend «Свій час»: the custom row and its readout.

### Status block and extensions

| Timer running            | Status text                                   | Buttons (`sheet__button`, in order)                     |
| ------------------------ | --------------------------------------------- | ------------------------------------------------------- |
| minutes                  | «Зупиниться через» + «23:41» (011)            | «Вимкнути», «+5 хв», «+15 хв»                           |
| minutes, near 8 hours    | as above, then «Не більше 8 годин.»           | the same; one that would pass 8 hours: `aria-disabled`  |
| chapter, `ends: 1`       | «Зупиниться» + «в кінці розділу» (011)        | «Вимкнути», «До кінця наступного розділу» (not on the last chapter) |
| chapter, `ends: 2`       | «Зупиниться» + «в кінці наступного розділу»   | «Вимкнути»                                              |

The extension buttons' names are their visible text. Pressing one keeps the sheet open and focus on
it, and the status region says «Таймер сну: ще 22 хвилини.» or «Таймер сну: до кінця наступного
розділу.» (R4). «До кінця наступного розділу» goes once pressed; focus then moves to «Вимкнути».
A button with `aria-disabled="true"` stays focusable and does nothing.

### Presets

| Chip                     | Label         | Note under the value | Notes                                    |
| ------------------------ | ------------- | -------------------- | ---------------------------------------- |
| 10, 15, 20, 30, 45 min   | «10 хв» …     |                      |                                          |
| 60 min                   | «1 год»       |                      |                                          |
| the last custom time     | «1 год 35 хв» | «свій»               | in order of length; absent if a preset   |
| chapter                  | «До кінця розділу» |                 | always last, spans the row               |

A chip's name is its label and note («25 хв свій»), as `ChoiceChip` already makes it. Press, tap or
Enter starts it and closes the sheet; arrows and Space only check it (011 R5). The checked chip is
the armed length (`minutes`), not the time left: an extended 20 minute timer keeps «20 хв» checked.

### The custom row

| Element      | Visible            | _name_ / role                                       | Behaviour                                         |
| ------------ | ------------------ | --------------------------------------------------- | ------------------------------------------------- |
| «−»          | a minus icon       | «Менше на 5 хвилин», button                         | previous multiple of 5, not below 1               |
| field        | «25» and «хв»      | «Свій час», spinbutton, value text «25 хвилин»      | digits only; ↑ ↓ ±5 snapped, PgUp PgDn ±60, Home End 1 and 480; Enter starts |
| «+»          | a plus icon        | «Більше на 5 хвилин», button                        | next multiple of 5, not above 480                 |
| «Запустити»  | «Запустити»        | «Запустити», button                                 | starts `arm(minutes)`, remembers it, closes      |
| readout      | «1 год 35 хв»      | the field's description                             | or «Від 1 хвилини до 8 годин.» with `aria-invalid` on the field |

At a limit «−» or «+» gets `aria-disabled="true"` and stays focusable. «Запустити» on an invalid
value moves focus to the field and starts nothing. The default value is the last custom time or 25.

### Layout

| Width          | Presets grid                 | Custom row                                            | Must hold                                  |
| -------------- | ---------------------------- | ----------------------------------------------------- | ------------------------------------------ |
| below 40em     | 3 equal columns; chapter chip spans all 3 | one row: 44 px «−», field `flex: 1` (min 4.5rem), 44 px «+», «Запустити»; readout on the line below | at 390 × 640 with a timer running and 7 durations, no scroll in the sheet; at 320 no sideways scroll |
| from 40em      | 4 equal columns; chapter chip spans all 4 | the same row in `--sheet-width`                      | at 1440 × 900 above the dock item, or centred if taller than the room; no scroll |

Every control is at least `--target-min` (44 px). The custom chip's face stacks the value over
«свій» (`chip--own`), like the speed sheet's `chip--default` but at the chips' normal size. The
field's text is `--text` on `--surface-raised`, its border `--border-control`, as other fields;
`aria-invalid` adds the error border the note field uses (`.note-field[aria-invalid='true']` in
`player.css`), and the readout turns from `--text-muted` to `--danger`. No new colour tokens.

### Keyboard

The sheet opens on the checked chip, or the first. Tab order is the document order above. Escape,
the close button and a press on the backdrop close it and return focus to the dock item (011).

## 2. The full player opening from the book page

### Which controls open it

| Control on the book page                         | Opens the full player | Notes                                     |
| ------------------------------------------------ | --------------------- | ----------------------------------------- |
| «Слухати», «Продовжити: …», «Слухати знову з початку» (first button) | yes  | after the saved position is read, if it is |
| «Відтворити» (this book loaded, paused)          | yes                   | plays on, nothing restarts                 |
| «Пауза» (this book playing)                      | no                    |                                            |
| the first button, signed out                     | no                    | it is the disclosure, as today             |
| «Слухати з початку» (secondary)                  | yes                   | focus returns to the first button          |
| a chapter's play button in the chapter list      | yes                   | focus returns to that button               |
| a note's play, the catalogue, the bar, the media session | no            | FR-008                                     |

### Opening

The view opens in the same event as the start (or as soon as the awaited saved position is read),
whether or not the audio has loaded yet. Focus goes to the view's heading `.player__heading` (the
chapter title, `tabIndex={-1}`). At a short viewport (`max-height: 30em`) the view is in flow, as in
005, and focusing the heading scrolls it into view. A failure while loading is shown under the
heading as the bar shows it, with `problemText`, not live (AS6).

### Closing and focus return

Any close (the toggle «Розгорнути програвач», Escape inside the player, a new address) folds the
view into the bar and leaves playback as it is. When the view was opened from the book page, focus
goes to that control once the page is no longer inert, if it is still in the document; otherwise
005's rule applies (Escape returns focus to the toggle). Opened by the toggle, nothing changes.

## 3. The ground

| Layer (bottom to top)   | What                                                       | Colours                                   |
| ----------------------- | ---------------------------------------------------------- | ----------------------------------------- |
| document fill           | `--ground`                                                 | `--ground`                                |
| `.ground__plate` lower  | `ground-wear.png`: grime and rubbed patches, 768 px tiles  | `--ground-cut`, `--ground-grain-hi`, alpha |
| `.ground__plate` upper  | `ground-plate.svg`: thinned, broken scratches; pits        | the same two                              |
| `.ground__lamp`         | the light (section 4), absent unless enabled               | `--ground-grain-hi`, alpha                |
| `.ground__mark`         | the stamped name (011 R2)                                  | cut, lip, `--watermark-face`              |

Rules:

- Every colour drawn is per channel inside `--ground-grain-lo` and `--ground-grain-hi` (R7); the
  band test in `contrast.spec.ts` passes unchanged, with the light off and with it lit.
- The desktop visibility floor (1.09, 1st and 99th percentile, at 1440) holds on the catalogue and
  beside a book body; the floor is never lowered (CLAUDE.md).
- «No stroke stands out» (R9): the share of gutter pixels near `--ground-grain-hi` stays under the
  ceiling set from the approved render.
- No text has the decoration behind it: the zero-incomplete contrast checks pass unchanged.
- `prefers-contrast: more` and `forced-colors: active`: `.ground` is `display: none` (unchanged).
- The parameters are the ones the owner approved on the canvas page «Потерте тло (014)» (R8), and
  the built ground matches the approved stills at 1440 and 390.

## 4. The light

| Condition                                                                 | Light                 |
| ------------------------------------------------------------------------- | --------------------- |
| `LIGHT_QUERY` matches, mouse moving over a gutter target                  | lit, under the pointer within one frame |
| pointer still for 600 ms, leaves the window, or the window loses focus    | fades out over 400 ms |
| pointer over the column, header, footer, player, a sheet or its backdrop  | out                   |
| touch or pen without hover, `pointer: coarse`, `hover: none`              | absent, no listeners  |
| `prefers-reduced-motion: reduce`, `prefers-contrast: more`, forced colours | absent, no listeners |
| print                                                                     | absent (`@media print`) |
| a slow start (more than 10 of the first 30 lit frames over 50 ms)         | dropped for the visit |

`LIGHT_QUERY` is
`(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and
(prefers-contrast: no-preference) and (forced-colors: none)`. Gutter targets are `html`, `body`,
`#main` and `.page-column--full` themselves (not their descendants). The lamp is a 480 px circle
with a radial falloff; only `transform` and `opacity` change while it moves or fades. With the
pointer still and the fade over, no animation frame is requested and no animation is running.
The lamp and its glow are inside the `aria-hidden` ground and take no pointer events.
