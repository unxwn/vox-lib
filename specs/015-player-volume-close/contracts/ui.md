# Contract: The Volume Control, the Close Item, and the Closing Message

Names are exact. «…» is visible text; _name_ is the accessible name. Everything not named here is as
014 contracts/ui.md and 011 contracts/ui.md left it. Design source: canvas page «Гучність і
закриття (015)», artboards Volume015Bar, Player015, PhoneClose015.

## 1. The volume control

### When it exists

| Condition                                                                      | Bar (not expanded)        | Expanded view |
| ------------------------------------------------------------------------------ | ------------------------- | ------------- |
| fine pointer that hovers, writes honoured, width from 60em                     | yes                       | yes           |
| the same, width below 60em                                                     | no (`display: none`)      | yes           |
| the expanded view open                                                         | no (not rendered)         | yes           |
| coarse pointer or no hover (phone, touch tablet)                               | no                        | no            |
| writes not honoured (the probe failed, or a later write read back wrong)       | no                        | no            |

Never rendered twice: the bar's exists only while the view is closed, the view's only while open.

### Elements, in document order

| Element        | Visible                          | _name_ / role                                   | Behaviour                                                        |
| -------------- | -------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------- |
| group          | nothing of its own               | «Гучність», `role="group"`                      | holds the two below                                              |
| speaker button | `VolumeIcon` or `VolumeMutedIcon` | «Вимкнути звук» / «Увімкнути звук», button     | flips mute; name is the action, no `aria-pressed`               |
| slider         | native range                     | «Рівень гучності», slider, `aria-valuetext` «60 відсотків» | 0 to 100, step 5; arrows ±5, Home 0, End 100; any move unmutes, 0 mutes |
| bar: bubble    | «60%» above the thumb            | `aria-hidden="true"`                            | `visibility: visible` only while the slider has focus            |
| view: value    | «60%» after the slider           | `aria-hidden="true"`                            | always shown                                                     |

Icon rule: `VolumeMutedIcon` exactly when the slider shows 0 (muted), `VolumeIcon` otherwise; the
button's name changes in the same render. The muted slider shows 0 and says «0 відсотків».

### Layout and colours

| Variant | Where                                                                          | Sizes                                                                                     |
| ------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| bar     | `.player__aside`, after `.player__clock`, before `.player__rate`               | button 44 × 44 (icon 22); slider `width: 6rem`, `min-height: var(--target-min)`; gap `--space-2` |
| view    | `.player__panel`, after `.player__transport--large`, before `.player-dock`     | row `max-width: 24rem`, `width: 100%`, centred; button 44 (icon 24); slider `flex: 1`; value `min-width: 3.5em`, right-aligned, `--text-muted`, `--text-sm`, tabular figures |

- The slider: `accent-color: var(--action)`, as `.player__slider`.
- The bar's bubble: `--heading` on `--surface`, `1px solid var(--border-control)`, `--radius-md`,
  `--text-xs` weight 600, tabular figures, padding `--space-1` `--space-2`, `position: absolute`,
  `bottom: calc(100% + var(--space-1))`, `left` from `--volume-fraction` (0 to 1) so it sits over the
  thumb, `translateX(-50%)`, `pointer-events: none`, `white-space: nowrap`. The pairs are the speed
  pill's own, already inside the contrast matrix.
- `forced-colors: active`: the bubble gets `border-color: CanvasText`; nothing else changes.
- No new colour tokens; no literal outside `tokens.css`.

### What it does to sound

The chosen level applies at once to the book and to the note preview. Where the control does not
exist the volume is full (1). The sleep timer's fade runs from the chosen level and ends on it
exactly. A change during the fade ends the timer, «Таймер сну вимкнено.» is said once, and the new
level stands.

## 2. «Закрити» in the dock

| Position                | Visible                          | _name_           | Attributes                                   |
| ----------------------- | -------------------------------- | ---------------- | -------------------------------------------- |
| the dock's last item    | `CloseIcon` (22) over «Закрити»  | «Закрити книжку» | `type="button"`, no `aria-pressed`, no `aria-haspopup` |

Dock order: «Швидкість», «Таймер», «Нотатка» (signed in only), «Зберегти», «Крок», «Закрити».

| Width        | Dock layout                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------- |
| from 40em    | one row of equal items, `.player-dock` `max-width: 32rem`, except from 60em to 70em (below)   |
| below 40em, and from 60em to 70em | rows of three equal items (`flex: 0 0 calc((100% - 2 * 2px) / 3)`), centred, `row-gap: var(--space-1)`; six items are 3 + 3, five are 3 + 2. The second range is where the view is two columns and the panel (455 to 529 px) is narrower than the six items need (found in the screenshots: at 1024 «Збережено» was cut) |

Must hold at 320, 390, 768 and 1440: every word whole (`scrollWidth <= clientWidth`) with the book
saved («Збережено») and with the timer's longest word («До кінця»); every item at least 44 px tall
and inside the dock; items equal in width within 1.5 px.

## 3. Closing

### What a press does

In one press, with no confirmation: playback stops; the place is saved (queued on the device, then
sent); the sleep timer is off; the way back is gone; a preview stops; the recording is unloaded; the
lock screen and system controls lose the book; the player (bar and view) is removed.

### What is said and shown

| Session    | Announcement (provider's polite region) and message text            |
| ---------- | ------------------------------------------------------------------- |
| signed in  | «Книжку закрито. Місце збережено: {chapter title}, {clock time}.»   |
| ended      | «Книжку закрито.»                                                   |

`{clock time}` is `clockTime(offsetSeconds)`: «12:05», «1:02:33».

The message, `<p class="player-closed">`:

- fixed, `bottom: var(--space-4)`, centred, `max-width: min(30rem, calc(100% - 2 * var(--space-4)))`;
- `--text` on `--surface-raised`, `1px solid var(--border-structural)`, `--radius-lg`,
  `--shadow-region`, padding `--space-3` `--space-4`, `--text-sm`, `z-index: 1`;
- no controls, not live, not `aria-hidden`;
- removed 6 s after it appears, or at once when a book loads;
- while shown, the document's `scroll-padding-bottom` and the body's `padding-bottom` are its height
  (the bar's own rule), so nothing focused is under it;
- fades in over 200 ms only under `prefers-reduced-motion: no-preference`; no exit animation.

### Focus

After the press, focus is on the first `h1` inside `#main` (given `tabindex="-1"` if it had none),
or on `#main`. Not on the control that opened the view (014 FR-007 does not apply to this close).

### Coming back

| Where                                   | Offers                                         | Press                                      |
| --------------------------------------- | ---------------------------------------------- | ------------------------------------------ |
| the book page's first button            | «Продовжити: {chapter}, {time in words}»       | resumes there and opens the full player (014) |
| a «Продовжити слухати» card             | «Продовжити», «Ви зупинилися: {chapter}»       | resumes there; the bar appears, folded     |
| another card's badge                    | its continue word                              | resumes there                              |
| a chapter in the book page's list       | that chapter                                   | starts it, opens the full player           |

The place offered is the closed place until the book is played again or the listener signs out.

## 4. Icons

Stroke icons on the 24 unit grid, the conventions of 006 contracts/icons.md (`fill="none"
stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"`, stroke 2). This table is
their canvas.

| Icon                       | Component         | Markup inside the `<svg>`                                                                  | Sizes          |
| -------------------------- | ----------------- | ------------------------------------------------------------------------------------------ | -------------- |
| Volume (Lucide "volume-2") | `VolumeIcon`      | `<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>` | bar 22, view 24 |
| Muted (Lucide "volume-x")  | `VolumeMutedIcon` | `<path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>`              | bar 22, view 24 |
| Close                      | `CloseIcon`       | as 006                                                                                     | dock 22        |
