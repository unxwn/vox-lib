# Contract: New and Changed Controls

Names are exact. «…» is visible text; *name* is the accessible name.

## Dock (expanded player)

| Item       | Visible word                 | *name*                                                                       | Opens            |
| ---------- | ---------------------------- | ---------------------------------------------------------------------------- | ---------------- |
| Speed      | «1×», «1,25×» …              | «Швидкість: 1,25×»                                                           | speed sheet      |
| Timer      | «Таймер» or «23:41»          | «Таймер сну: вимкнено» or 009's running wording («…залишилося 23 хвилини»)   | timer sheet      |
| Note (US2) | «Нотатка»                    | «Нотатка»                                                                     | note sheet       |
| Save       | «Зберегти» / «Збережено»     | «Зберегти в мою бібліотеку» / «Збережено в моїй бібліотеці»; `aria-pressed`  | (toggle)         |
| Skip step  | «Крок»                       | «Крок перемотки: назад 10 секунд, вперед 30 секунд»                          | skip-step sheet  |

Items that open a sheet carry `aria-haspopup="dialog"` and `aria-expanded`. Save keeps
`aria-pressed`, and in the dock is never a disclosure: it carries no `aria-expanded` or
`aria-controls`, even when the session has ended under the player, because the explanation it
would point at belongs to the hero.

- The skip-step word is «Крок», not «Перемотка», because the name has to contain the visible word
  (WCAG 2.5.3, axe's `label-content-name-mismatch`) and «Крок перемотки» does not contain
  «Перемотка» (a different case ending).
- The note item's word and name are both just «Нотатка». A name that carried the moment
  («додати на 33:12») would change every second, and a screen reader would say it again each
  time. The moment is shown in the sheet, captured once.
- Save's word says the state, as the other items' do, and its name contains the word it shows:
  «Зберегти» / «Зберегти в мою бібліотеку», then «Збережено» / «Збережено в моїй бібліотеці».

## Sheets

| Sheet     | Title (heading, labels the dialog) | Content                                                                  | Closes on choice |
| --------- | ---------------------------------- | ------------------------------------------------------------------------ | ---------------- |
| Speed     | «Швидкість»                        | radios 0,5× … 2×; «Запам'ятовується на цьому пристрої.»                  | pointer or Enter |
| Timer     | «Таймер сну»                       | running: «Зупиниться через» + time + «Вимкнути»; radios 15 хв, 30 хв, 45 хв, 1 год, До кінця розділу | pointer or Enter |
| Skip step | «Крок перемотки»                   | fieldsets «Назад», «Вперед», radios 5 с, 10 с, 15 с, 30 с                | no               |
| Note      | «Нотатка»                          | moment and chapter, textarea (label «Текст нотатки»), hint, «Зберегти нотатку», «Скасувати» | on save or cancel |

Every sheet: a close button *«Закрити»*; Escape and a press on the backdrop close; focus returns
to the opener. Initial focus: the checked radio (speed, timer, skip step's «Назад» group), the
textarea (note).

## Player chapter panel (signed in)

Tablist *«Розділи і нотатки»*, tabs «Розділи» and «Нотатки» (+ count badge, *«Нотатки 3»*).
Arrow keys move between tabs; the selected tab's panel follows.

## A note in a list

- Moment button: visible «▶ 48:31», *«Слухати з 48:31, Частина 1, розділ 1»*.
- «Змінити»: icon button, *«Змінити нотатку на 48:31»*. In edit: textarea *«Текст нотатки»*,
  «Зберегти», «Скасувати».
- «Видалити»: icon button, *«Видалити нотатку на 48:31»*. Confirm in place: «Видалити нотатку?»,
  «Видалити», «Скасувати»; focus moves to «Скасувати» when the question appears.
- Announcements (polite): «Нотатку збережено», «Нотатку змінено», «Нотатку видалено».
- Empty tab: «Запишіть думку, цитату чи завдання. Нотатка запам'ятає хвилину, і звідти можна
  буде слухати знову.» and a primary «Записати нотатку». The current moment, «на 33:12», is plain
  text beside the button, not inside it and not live, for the reason the dock item's name carries
  none. The same button and moment head the list when there are notes.
- A note's own text carries no `lang` (it is the person's, in any language); the chapter title
  carries the book's.
- A session that ends while a note is being written or edited does not take the sheet or the
  edit away: the save fails with «Сеанс завершився. Увійдіть, щоб записувати нотатки.» and the text
  stays. The dock item, the tab bar and the book section go when that is closed.
- A note that was deleted elsewhere while it was edited: «Цієї нотатки вже немає.» is announced
  politely and focus moves to a neighbouring note, as after a removal.

## Book page

Section heading «Мої нотатки» (h2) with the count, after «Деталі» in the side column; the list
as above; the line «Нову нотатку можна додати з програвача: вона запам'ятає хвилину, на якій ви
її записали.»

## Phone header and drawer

- Header: wordmark link, «Пошук» (006's toggle), «Меню»: *«Меню»*, `aria-haspopup="dialog"`,
  `aria-expanded`. Without scripts: a link «Меню» to `#site-map` (the footer's navigation).
- Drawer: a `<dialog>` labelled *«Меню»*; close button *«Закрити меню»*; one `<nav>` *«Меню
  сайту»* holding the section links (current one `aria-current="page"`), a rule, then «Написати
  нам» and «Повідомити про помилку» (one navigation, not two: the secondary links are part of
  the same site menu); account block (group *«Ваш обліковий запис»*): address text and «Вийти»,
  or «Увійти» and «Створити обліковий запис». «Вийти» announces «Ви вийшли» only when the
  session did end; a failed request closes the drawer and says nothing of success.
- Without scripts every destination of the drawer is in the footer's site map (`#site-map`),
  including «Увійти» and «Створити обліковий запис» for anyone not known to be signed in, which
  is the prerendered page.

## Desktop navigation

«Каталог», «Автори», «Про проєкт», then «Моя бібліотека» (signed in).

## Cover label

`<p class="book-card__availability">` after the meta line, text «Можна слухати» or «Аудіо
незабаром», its glyph `aria-hidden`.
