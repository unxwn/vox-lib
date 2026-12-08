# Contract: The Moment Editor, the Session-Ended Message and the Restored Draft

Names are exact. «…» is visible text; _name_ is the accessible name. Every string is in
`frontend/src/notes/messages.ts`. Nothing here sets an `aria-label` that differs from what is drawn
(CLAUDE.md, `label-content-name-mismatch`); names come from content unless stated.

## 1. The moment button

Where: the note sheet, in place of 011's plain `.note-where` line; and a note's edit (in the
player's notes tab and under «Мої нотатки»), above the text field.

| Part      | Content                                                                                       |
| --------- | --------------------------------------------------------------------------------------------- |
| Drawn     | the time in the clock style (`.count--time`), «·» (`aria-hidden`), the chapter title (`lang` of the book), a small pencil icon (`aria-hidden`) |
| Name      | «Змінити момент: 33:12 Частина 1, розділ 1» from content: a visually hidden «Змінити момент:» before the time |
| Attributes| `type="button"`, `aria-haspopup="dialog"`, `aria-expanded` while the editor is open            |
| Disabled  | never; on a book without a recording the editor opens with the chapter fixed (C2)            |

The chapter is named by its title, as everywhere else on the site, not by «Розділ 4»: titles such
as «Вступ» carry no number. The name changes only when the moment does, never with playback.

## 2. The editor: layout

A `PlayerSheet` titled **«Момент нотатки»** (the heading labels the dialog), with the usual
«Закрити» button in its head.

**Phone (below 40em)**: rises from the bottom over the note sheet (or over the page, in an edit on
the book page), full width, the backdrop dimming what is behind. Controls stack in one column:

```text
┌──────────────────────────────────────────┐
│ Момент нотатки                    [  ✕  ]│
│ Розділ  [ Частина 1, розділ 1        ▾ ] │
│                                          │
│              33:02  з 45:10              │  readout, aria-hidden
│ ├───────────────●──────────────────────┤ │  slider, full width
│ [ −15 с ] [ −5 с ] [ +5 с ] [ +15 с ]    │  group «Зсунути момент»
│ Час у розділі [ 33:02        ]           │
│ Наприклад, 32:50 або 1:02:30.            │  hint / refusal
│ [ Поточна позиція ] [ ▶ Прослухати ]     │
│ (reason, when «Прослухати» is not available)
│ [   Готово   ]  [ Скасувати ]            │
└──────────────────────────────────────────┘
```

**Desktop (40em and wider)**: the same content as a popover standing above the moment button,
centred on it and kept inside the viewport (`PlayerSheet`'s wide placement, research R2); centred
in the viewport when there is too little room above. Width 26rem. Nudge buttons on one row; the
time field and «Поточна позиція», «Прослухати» on one row; «Готово» and «Скасувати» at the bottom
right as in every sheet.

Every control is at least 44 by 44 CSS pixels (`target-size.spec.ts`'s bar), the dialog is opaque
(`--surface`), colours come from `tokens.css` only, and in forced colours every control keeps a
visible border and the slider's thumb is drawn in `Highlight`.

## 3. The editor: controls, in tab order

| # | Control                | Kind                                | Visible                                   | _name_ / description                                                  |
| - | ---------------------- | ----------------------------------- | ----------------------------------------- | --------------------------------------------------------------------- |
| 1 | Close                  | button (sheet head)                 | ✕                                         | «Закрити»                                                             |
| 2 | Chapter                | native `<select>`                   | label «Розділ», chapter titles            | «Розділ»; options carry the book's `lang`                            |
| 3 | Slider                 | `<input type="range">`, step 5      | track and thumb                           | «Момент у розділі»; `aria-valuetext` «33 хвилини 2 секунди з 45 хвилин 10 секунд» (`positionInWords`) |
| 4 | Nudges                 | `role="group"` of four buttons      | «−15 с», «−5 с», «+5 с», «+15 с»          | group «Зсунути момент»; each button's name is its visible text        |
| 5 | Time field             | `<input type="text">`               | label «Час у розділі», hint below         | «Час у розділі»; `aria-describedby` the hint, or the refusal and the hint |
| 6 | «Поточна позиція»      | button                              | «Поточна позиція»                         | same; only drawn when the player holds this book                      |
| 7 | «Прослухати»           | button                              | ▶ icon + «Прослухати»                     | same; `aria-disabled="true"` with `aria-describedby` the reason when unavailable |
| 8 | «Готово»               | button, primary                     | «Готово»                                  | same                                                                  |
| 9 | «Скасувати»            | button                              | «Скасувати»                               | same                                                                  |

- The readout «33:02 з 45:10» is `aria-hidden`: the slider's value text says the same.
- **Initial focus**: the slider (US1 scenario 1).
- On a book without a recording (C2): the chapter `<select>` is `disabled` and described by «У
  книжки зараз немає запису, тож розділ змінити не можна.»; «Прослухати» is unavailable with «У
  книжки зараз немає запису.» The slider spans the catalogue length.
- «Прослухати» is `aria-disabled`, not `disabled`, so it stays focusable and its reason is heard.
  Pressing it while unavailable does nothing and moves nothing.

## 4. Keyboard map

| Where           | Key                               | Effect                                                              |
| --------------- | --------------------------------- | ------------------------------------------------------------------- |
| Slider          | ← or ↓                            | −5 s                                                                |
| Slider          | → or ↑                            | +5 s                                                                |
| Slider          | Shift + ← ↓ / Shift + → ↑         | −15 s / +15 s                                                       |
| Slider          | Page Down / Page Up               | −60 s / +60 s                                                       |
| Slider          | Home / End                        | the chapter's start (0:00) / its end                                |
| Time field      | Enter                             | applies the typed time; does not close the editor or press «Готово» |
| Time field      | Tab away (blur)                   | applies the typed time                                              |
| Chapter         | the select's own keys             | choosing applies at once: moment 0:00 of that chapter               |
| Anywhere        | Escape                            | as «Скасувати»: only the editor closes, not the note sheet beneath  |
| Buttons         | Enter or Space                    | their action                                                        |

Every move stops at 0:00 and at the chapter's end, never crossing into another chapter (FR-003).

## 5. Announcements and messages

Inside the editor, a `role="status"` region (`aria-live="polite"`, `aria-atomic="true"`) present
from the first render (research R3). The slider adds nothing to it (C5).

| After                        | The editor's status region says                     |
| ---------------------------- | --------------------------------------------------- |
| A nudge, a valid typed time  | «Момент: 33 хвилини 2 секунди»                       |
| A chapter chosen             | «Розділ Вступ, з початку»                            |
| «Поточна позиція»            | «Момент: Частина 1, розділ 1, 33 хвилини 12 секунд»  |
| A nudge that changes nothing (already at 0:00 or the end) | «Момент: 0 секунд» or the end, so the press is not silent |

Next to the time field, `role="alert"`, and the field `aria-invalid`:

| Refusal                    | Sentence                                                              |
| -------------------------- | --------------------------------------------------------------------- |
| Not a time                 | «Напишіть час як 32:50 або 1:02:30.»                                  |
| Past the chapter's end     | «У цьому розділі немає такого часу: він триває 45:10.»                |

Next to «Прослухати», plain text referenced by `aria-describedby`:

| State                                    | Sentence                                                      |
| ---------------------------------------- | ------------------------------------------------------------- |
| Player loading or recovering             | «Програвач ще завантажується. Спробуйте за мить.»             |
| Player failed                            | «Програвач зараз не може відтворювати.»                       |
| Player signed out, or the preview's grant answered 401 | «Сеанс завершився. Увійдіть, щоб слухати.»      |
| No recording                             | «У книжки зараз немає запису.»                                |
| Grant failed: network                    | «Немає зв’язку. Спробуйте ще раз.»                            |
| Grant failed: unavailable or not found   | «Аудіо зараз недоступне. Спробуйте пізніше.»                  |

## 6. Focus

- Opening the editor: focus to the slider.
- «Готово», «Скасувати», Escape, «Закрити», a backdrop press: the editor closes and focus returns
  to the moment button (`PlayerSheet`'s opener), whose name now carries the new moment after
  «Готово» or the old one after the others (FR-006).
- A preview never moves focus.
- Closing the editor stops a preview that is still playing.

## 7. The note sheet and the edit, around the editor

- The sheet's or edit's moment is what «Готово» left; saving sends it (POST or PUT).
- «Зберегти нотатку» and «Зберегти» behave as in 011 otherwise: «Нотатку збережено» / «Нотатку
  змінено» in the player's region after the sheet or edit closes.
- A moved note takes its place in book order at once, in the player's tab and on the book page
  (FR-009); after «Зберегти» focus returns to that note's «Змінити», wherever it now is.
- `noChapter` (research R9): «Цього розділу вже немає в книжці. Оберіть інший розділ.» beside the
  field (`role="alert"`), focus to the moment button, the book reread for the editor's list.

## 8. The session-ended message (FR-010 to FR-014)

Replaces 011's «Сеанс завершився. Увійдіть, щоб записувати нотатки.» in the note sheet and in an
edit, when a save answers `signedOut`.

```text
┌──────────────────────────────────────────────────┐
│ ⚠ Сеанс завершився, тож нотатку не збережено.     │  role="alert", tabindex="-1", focused
│   Текст лишився на цьому пристрої.               │
│   [ Увійти і зберегти ]  [ Скопіювати текст ]    │
│   (copy result line)                             │  role="status"
└──────────────────────────────────────────────────┘
   textarea (text kept, editable)
   [ Зберегти нотатку ] [ Скасувати ]
```

| Element                  | Kind                    | Behaviour                                                                     |
| ------------------------ | ----------------------- | ----------------------------------------------------------------------------- |
| The message              | `<div role="alert" tabindex="-1">` with the two sentences | Receives focus when it appears (US4 scenario 1). Drawn above the field, in the warning style used for problems |
| «Увійти і зберегти»      | link (`<a>`), styled as a primary sheet button | `href="/sign-in?returnTo=/books/{slug}"`. On press: write the draft, close the sheet or edit without resuming playback, follow the link |
| «Скопіювати текст»       | button                  | Copies inside the press (research R10). Result in the status line below it   |
| Copy succeeded           | status line             | «Текст скопійовано»                                                           |
| Copy refused             | status line             | «Браузер не дозволив скопіювати. Текст виділено, скопіюйте його самі.»; focus to the field, all its text selected |

- The text field, the moment button and «Зберегти нотатку» stay: once the session is back (signed
  in elsewhere), pressing save simply works and drops the draft.
- «Скасувати», Escape and «Закрити» close and drop the draft (C3).
- The message stays until the next save attempt or the close.
- The draft is rewritten on every change to the text or the moment while the message is shown.

## 9. The restored draft (FR-011, FR-012)

On the book page, after signing in as the draft's account (research R8):

| Draft                        | What opens                              | Focus      | Line shown and described by the field                         |
| ---------------------------- | --------------------------------------- | ---------- | ------------------------------------------------------------- |
| New note                     | the note sheet, from the book page      | the field  | «Нотатку відновлено. Її ще не збережено.»                       |
| Edit, note still listed      | that note's edit under «Мої нотатки»    | the field  | «Нотатку відновлено. Її ще не збережено.»                       |
| Edit, note no longer listed  | the note sheet, as a new note           | the field  | «Цієї нотатки вже немає, тож текст відкрито як нову нотатку.» |

- The text and the moment are the draft's. Nothing is saved until the person presses save.
- The restored sheet's opener is the book page's listening control (or the heading, on a book
  without a recording), so closing it leaves focus where 002 puts it on return from sign-in.
- The sheet pauses playback as any note sheet does (011 FR-011); after sign-in nothing is playing,
  so normally there is nothing to pause.
- A different account signing in: the draft is removed before anything renders it; nothing is
  shown or said.
