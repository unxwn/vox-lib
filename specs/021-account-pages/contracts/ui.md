# UI Contract: Account Pages and Small Windows

What each screen holds, in reading order (which is the tab order), with its exact Ukrainian words,
where focus goes and what is announced. The screens on the canvas page «Акаунт і вікна (021)» draw
the same; where they differ, this file wins (spec FR-044). Canvas files are in `.design/021/` until
the owner publishes them under `project/`.

Conventions: **primary** is a pill in `--action` with `--on-action` text, the width of its card
below 40em and of its content above unless a section says "full width"; **secondary** is a pill
with a `--border-control` edge on the card's fill; a **row** is a 44px-tall link or button with an
icon at the start. Every target is at least 44 by 44.

## 1. The account card (`AccountScreen`), shared

`<div class="account-screen">` in the content column, centred, `--account-card` wide, on
`--surface` with `--border-structural` and `--radius-lg` and `--shadow-region`; padding
`--space-6` (wide) and `--space-5` (phone). Inside: `h1.account-screen__heading` (`--text-xl`,
`--font-display`), `p.account-screen__intro` (muted), the form, then
`div.account-screen__after` drawn below a `--border-structural` rule, holding a line of text and
its link or button.

Canvas: `SignIn021`, `Register021`, `PhoneSignIn021`, `PhoneRegister021`.

## 2. Fields

- Label above the field, `--text`, weight 600. Hint under the label, muted, `--text-sm`.
- Input (`.field__input`), restyled for every form on the site: 3rem tall, `--surface-sunk` fill (was
  `--surface-raised`), `--border-control` edge, `--radius-lg` (was `--radius-sm`); rejected as today
  (2px `--danger` edge). Plus, for a password, `.field__control` with the reveal button
  inside the end of the box: 44 by 44, transparent, `--text-muted` icon, `--text` when pressed;
  `aria-label="Показати пароль"`, `aria-pressed="false|true"`, `EyeIcon` / `EyeOffIcon`.
- Error under the field: `WarningIcon` (16px, `aria-hidden`) and «Помилка: <reason>» in `--danger`,
  weight 600 (the «Помилка: » prefix stays as today's `::before`).
- Password rule (`PasswordRule`), under the hint and above the field, `id` in the field's
  `aria-describedby` after the error and the hint:

  ```text
  ○ Щонайменше 12 символів · ще 4 символи      (unmet: empty circle, muted text)
  ✓ Щонайменше 12 символів                      (met: filled violet circle with a check)
  ```

  Each item ends with a visually hidden «, виконано» or «, ще не виконано». The «ще N …» piece is
  drawn only while N > 0. Under `forced-colors: active` the met circle is `CanvasText` filled.

Reasons (exact):

| Check | Sentence |
| --- | --- |
| address malformed, on leaving | Перевірте адресу: вона має виглядати як name@example.com. |
| address empty, on submit | Вкажіть адресу електронної пошти. |
| password empty, on submit | Вкажіть пароль. |
| password short, on leaving (register, reset) | Пароль закороткий: потрібно ще N символів. |

The server's own sentences still win when it answers `invalid` (002).

## 3. Form message (`FormMessage`)

`role="alert"`, always present, first child of the form. With content it is a box:
`--surface-raised` fill, `--danger` 1px edge, `--radius-md`, a `WarningIcon` in `--danger` at the
start, the sentence in `--text`, and its actions under the sentence as secondary pills. Without
content it draws nothing. A visually hidden `StatusRegion tone="status"` beside it carries progress
(«Входимо…», «Створюємо обліковий запис…», «Надсилаємо…», «Зберігаємо новий пароль…»).

## 4. Sign-in (`/sign-in`)

1. `h1` «Вхід»
2. Intro, one of: «Увійдіть, щоб слухати аудіокниги й продовжувати з того місця, де зупинилися.»
   (no `returnTo`); «Увійдіть, щоб продовжити.» (`returnTo`); «Сеанс завершився. Увійдіть знову,
   щоб продовжити.» (`reason=expired`).
3. Form message (§3).
4. «Адреса електронної пошти» (`autocomplete="username"`, focused on arrival as today).
5. «Пароль» with reveal (`autocomplete="current-password"`).
6. «Забули пароль?», a link at the end side under the password field.
7. Primary «Увійти», full width.
8. After the rule: «Ще не маєте облікового запису?» and secondary «Створити обліковий запис»
   (carries `returnTo` through).

Failures into the box: not recognised (password emptied, address kept); not confirmed (the API's
sentence, then secondary «Надіслати лист ще раз»; after it, the box says «Ми надіслали новий лист
із посиланням для підтвердження. Перевірте також теку «Спам».»); too many attempts (the API's
sentence with the time); session not kept (today's sentence); unreachable («Не вдалося зв’язатися
із сервером. Перевірте з’єднання та спробуйте ще раз.»).

Signed in on arrival (§8 outcome, mark `info`): «Ви вже увійшли», «Ви увійшли як <address>.»,
primary «Моя бібліотека», secondary button «Увійти з іншою адресою» (shows the form, focus to the
address field).

Canvas: `SignIn021` (context line, desktop), `PhoneSignIn021` (not confirmed, with resend).

## 5. Registration (`/register`) and check mail

1. `h1` «Створити обліковий запис»
2. Intro «Обліковий запис потрібен, щоб слухати. Каталог відкритий для всіх і без нього.»
3. Form message.
4. «Адреса електронної пошти» (`autocomplete="username"`, focused on arrival).
5. «Пароль» with reveal and rule (`autocomplete="new-password"`).
6. Primary «Створити обліковий запис», full width.
7. After the rule: «Уже маєте обліковий запис?» and secondary «Увійти».

Aside (`aside` slot, `aria-labelledby` its heading), beside the card at 64em and wider, after it
below: `h2` «Що дає обліковий запис» and three items with icons (`PlayIcon`, `ClockIcon`,
`NoteIcon`): «Слухати будь-яку книжку з каталогу.», «Продовжувати з того самого місця на
телефоні й комп’ютері.», «Записувати нотатки до моментів і бачити історію прослуховування.»

Check mail (outcome, mark `mail`, focus on `h1`): `h1` «Перевірте пошту»; «Ми надіслали лист на
**<address>**.»; «Натисніть у ньому «Підтвердити адресу». Посилання діє 24 години й спрацює один
раз.»; primary «Перейти до входу»; then a sub-block `h2` «Лист не надійшов?» with «Перевірте теку
«Спам» або «Промоакції».», secondary button «Надіслати ще раз» (after it: polite «Ми надіслали лист
ще раз.» and the button goes) and link «Змінити адресу» (back to the form, address kept, password
empty, focus to the address field).

Signed in on arrival: as sign-in's.

Canvas: `Register021` (address error, rule unmet with «ще 4 символи», aside), `PhoneRegister021`
(password shown, rule met), `CheckMail021`.

## 6. Confirmation (`/confirm?account=…&token=…`)

One outcome at a time, focus on its `h1` when it changes (today's `useFocusOnChange`):

| Phase | Mark | `h1` | Text | Actions |
| --- | --- | --- | --- | --- |
| working | none (a progress ring, `aria-hidden`) | Підтверджуємо адресу… | Зачекайте, будь ласка. (polite) | none |
| confirmed | success | Адресу підтверджено | Тепер можна увійти й слухати. | primary «Увійти» |
| alreadyConfirmed | info | Адресу вже підтверджено | Цю адресу підтвердили раніше. Можна одразу входити. | primary «Увійти» |
| expired | problem | Посилання більше не дійсне | Посилання діє 24 години й спрацьовує лише один раз. Попросіть новий лист. | resend form |
| incomplete | problem | Посилання неповне | Схоже, посилання скопіювалося не повністю. Відкрийте лист і натисніть кнопку в ньому ще раз або попросіть новий лист. | resend form |
| unavailable | problem | Не вдалося підтвердити адресу | Не вдалося зв’язатися із сервером. Перевірте з’єднання. | primary «Спробувати ще раз» |

Problem texts are in an alert region, the others polite (today's split). Resend form: «Адреса
електронної пошти», primary «Надіслати новий лист»; after: «Якщо для цієї адреси є непідтверджений
обліковий запис, ми надіслали новий лист із посиланням.» (polite). Every outcome has the secondary
link «Повернутися до каталогу».

Canvas: `Confirm021` (all six).

## 7. Forgot and new password

Forgot (`/forgot-password`): `h1` «Відновлення доступу»; intro «Вкажіть адресу свого облікового
запису, і ми надішлемо посилання для нового пароля.»; form message; address; primary «Надіслати
посилання»; after the rule «Згадали пароль?» and «Увійти». Sent (mark `mail`): «Перевірте пошту»,
«Якщо для адреси **<address>** є обліковий запис, ми надіслали лист із посиланням для нового пароля.
Посилання діє 24 години й спрацює один раз.», primary «Повернутися до входу», secondary «Надіслати
ще раз» once.

New password (`/reset-password`): `h1` «Новий пароль»; intro «Придумайте новий пароль для свого
облікового запису.»; form message; «Новий пароль» with reveal and rule (focused on arrival);
primary «Встановити пароль». Outcomes: «Пароль змінено» (success; «Тепер можна увійти з новим
паролем. Усі сеанси на інших пристроях завершено.»; primary «Увійти»); «Посилання більше не дійсне»
and «Посилання неповне» (problem; primary «Надіслати нове посилання» to `/forgot-password`).

Canvas: `Recover021` (forgot, sent, new password with rule met, changed, not valid).

## 8. Outcome (`Outcome`), shared

Centred in the card: the mark (§R2 of research), `h1` (or `h2` inside a page that has its own `h1`:
the feedback sent state keeps `h1`), the text (`--text`, centred, at most two short paragraphs), the
primary action full width, then secondary links centred, each its own 44px line.

## 9. Avatar panel (`SessionMenu`)

Banner: the avatar shows `initialsOf(email)`; name «Обліковий запис: <address>» (unchanged);
`aria-expanded`, `aria-controls` (unchanged).

Panel, `--avatar-panel` wide, `--surface`, `--border-control`, `--radius-lg`, `--shadow-region`,
padding `--space-3`, under the avatar at its end:

1. `.session-menu__who`: avatar copy (`aria-hidden`, `--avatar-large`, `--badge-listen` fill,
   `--badge-listen-text` letters), then «Ви увійшли як» (muted, `--text-xs`) over the address
   (`--text`, `--text-sm`, `overflow-wrap: anywhere`).
2. `AccountLinks` (`<ul>`): «Моя бібліотека» primary, full width, `LibraryIcon`; «Історія
   прослуховування» row, `HistoryIcon`; «Мої нотатки» row, `NoteIcon`. Rows: `--text`, hover
   `--surface-raised`; current (`aria-current="page"`): `--badge-listen` fill, `--badge-listen-text`,
   and a 3px inline-start bar in `--action` (a shape, not colour alone).
3. Rule.
4. «Написати нам» row, `MailIcon`, to `/feedback`.
5. Rule.
6. A form whose submit button is the row «Вийти», `SignOutIcon`, `--text`.

Height: at most the viewport less the banner and `--space-4`; scrolls inside. Mechanics as today
(spec FR-022).

Canvas: `Panel021` (open over the library's history view at 1440).

## 10. Phone drawer (`NavDrawer`)

Top row as today (brand, «Закрити меню»). Then:

- Signed in: the account card (`--surface`, `--border-structural`, `--radius-lg`): avatar copy and
  the address, then `AccountLinks` (the same three). Signed out: «Увійдіть, щоб слухати книжки й
  зберігати, де ви зупинилися.», primary «Увійти», secondary «Створити обліковий запис».
- Sections (`nav` «Меню сайту»): «Каталог», «Автори», «Про проєкт».
- Rule; «Написати нам», «Повідомити про помилку».
- Signed in: at the bottom (`margin-top: auto`) after a rule, the sign-out form with the row «Вийти».

Canvas: `PhoneMenu021` (signed in), `PhoneMenuOut021` (signed out).

## 11. Library views

Heading `h1` «Моя бібліотека» (unchanged, focus on PUSH as today). Under it `nav` «Розділи
бібліотеки»: three links «Книжки», «Історія», «Нотатки» drawn as one segmented bar (`--surface-sunk`
track, the current one `--surface-raised` with `--heading` text and `aria-current="page"`; under
forced colours the current one gets a `Highlight` outline). Document titles: «Моя бібліотека ·
<site>», «Історія прослуховування · Моя бібліотека · <site>», «Мої нотатки · Моя бібліотека ·
<site>». Trails: «Головна › Моя бібліотека», «… › Історія», «… › Нотатки».

History: `h2` per day («Сьогодні», «Вчора», «5 грудня»), an `<ol>` of entries; each entry a row
card (`--surface`) with a 40px cover (`aria-hidden`), the book title (`--heading`, the stretched
link to `/books/<slug>#chapter-<n>`), the entry text from 012 (`entryParts`, through `Separated`),
and the time line (`whenLine`). «Показати ще» secondary under the list. Empty: `StatePanel` mark
`history`, «Історія порожня», «Тут з’явиться, що й коли ви слухали: на цьому пристрої та на інших.»,
action «Перейти до каталогу».

Notes: a `section` per book, `h2` the book title as a link to `/books/<slug>#notes` with the count
badge (`aria-hidden`; the link's name is the title, the count is said by a visually hidden «,
нотаток: N» outside the link, never an `aria-label`), a 40px cover; an `<ol>` of notes, each with
the moment as a pill link («Розділ 3 · 12:40», heard «Розділ 3, 12:40», to the chapter) and the text.
«Показати ще» under the list. Empty (mark `note`): «Нотаток поки немає», «Нотатки пишуть у програвачі: натисніть
«Нотатка» під час прослуховування, і вона з’явиться тут.», «Перейти до каталогу».

Signed out (both): `StatePanel` mark `account`, «Увійдіть, щоб побачити свою бібліотеку», the
library's sentence, «Увійти» (to `/sign-in?returnTo=<view>`) and «Створити обліковий запис».
Failed: mark `problem`, «Не вдалося завантажити історію.» / «Не вдалося завантажити нотатки.»,
«Схоже, немає зв’язку із сервером.», secondary «Спробувати ще раз» (focus to the `h1` after).

Canvas: `Panel021` (history behind the panel), `LibraryNotes021`, `PhoneLibraryHistory021`.

## 12. Feedback

Card `--feedback-card` wide, as §1. `h1` «Напишіть нам» (focus on PUSH as today); intro
«Поділіться ідеєю, попросіть книжку або розкажіть, що не так. Ми читаємо кожне повідомлення.»

Kind group: `fieldset` with `legend` «Про що ви пишете?», `aria-describedby` the description line.
Three chips in a row (radios laid over them): «Ідея», «Побажання», «Скарга»; checked: `--action`
fill, `--on-action` text, a `CheckIcon` before the word; unchecked: `--surface-sunk`, edge
`--border-control`, `--text`. Chip inline padding `--space-3` (`--space-2` before the check), gap
`--space-2`, so the three fit one row at 360px with the card padding of a phone (`--space-4`). Description under the chips, muted: the chosen kind's line (data-model).

Fields by kind as 007, with the book request's title label «Яку книжку ви хочете почути?». Reply
address, privacy note, then primary «Надіслати повідомлення» (full width below 40em). Form message
and progress as §3.

Sent (outcome, mark `success`, `h1` focused): «Дякуємо! Повідомлення надіслано»; one of «Ми
отримали вашу ідею.», «Ми записали ваше побажання: „<назва>“.», «Ми отримали вашу скаргу й
розберемося.»; the reply sentence of 007; primary «Написати ще одне повідомлення»; secondary
«Повернутися до каталогу».

Canvas: `Feedback021` (idea), `PhoneFeedback021` (Побажання), `PhoneFeedbackSent021`.

## 13. Site message (`SiteMessage`)

A toast through the site's one Sonner `Toaster` (`components/Notifications.tsx`), with the closing
toast's look and behaviour (018 round 2; research R9): the `.toast` card of `toast.css`
(`--surface-raised`, `--border-control` edge, `--radius-lg`, `--shadow-region`, at least
`--toast-width-min` and at most `--toast-width` wide), class `toast--session`; bottom centre, above
the bar when there is one, at the top while the expanded view is open at 60em and wider; it enters
and leaves as every toast does, and appears and goes at once with motion off. Content in the
toast's order: an icon (20px, `aria-hidden`; `SignOutIcon` for signed out, `ClockIcon` for an ended
session), the sentence (`.toast__title`, `--heading`, `--text-sm`), the action as a link in the
toast's link look (`.toast__link`: `--badge-listen-text`, weight 600, no underline, 44px tall, as
the saved-book toast's «Відкрити»), and «Сховати повідомлення» (the Toaster's close button,
`CloseIcon`, 44 by 44, last in the row). The link and the × stay together: where the row cannot
hold them beside the sentence (a phone), they go to a second line together, at its end, as the
closing toast's button and × do (`.toast--session .toast__content` a basis of `14rem`, and
`.toast--session .toast__link` `margin-inline-start: auto`, in `toast.css`).

| Notice | Text | Action |
| --- | --- | --- |
| signedOut | Ви вийшли з облікового запису. | «Увійти знову» to `/sign-in` |
| expired | Сеанс завершився. Увійдіть знову, щоб продовжити. | «Увійти» to `/sign-in?returnTo=<here>&reason=expired` |

It stays until it goes (no timer), and goes on «Сховати повідомлення», on Escape inside it, on a
change of address and on sign-in; after the first two, focus that was in it moves to the main
heading. It is said once by the toast region (`section aria-label="Сповіщення"`, polite), which is
never inert; it has no live region of its own. It replaces the closing toast and the saved-book
toast that says the session ended, and a closing toast replaces it (spec FR-036).

Canvas: `Messages021`.

## 14. Not found, error, states

Not found: inline SVG «404» (`aria-hidden`, `--text-numeral`), `h1` «Сторінку не знайдено» (or
«Книжку не знайдено», «Автора не знайдено»), «Можливо, посилання застаріло або сторінку
перенесли.», primary «До каталогу», secondary «На головну», then today's «Спробуйте пошукати»
suggestions.

Error page: `StatePanel` mark `problem` as the page body, `h1` «Щось пішло не так», «Сторінка не
відкрилася через помилку на нашому боці. Спробуйте оновити її.», primary button «Оновити
сторінку», secondary «На головну», row link «Повідомити про помилку».

`StatePanel`: `--surface` card, `--radius-lg`, centred content up to `--measure-prose`, the mark,
`h2.state__title` (or the given level), the sentence(s), actions in a wrapping row. Titles for the
existing states:

| State | Title |
| --- | --- |
| catalogue empty | Каталог поки порожній |
| catalogue page that does not exist | Такої сторінки немає |
| any load error | the existing first sentence, e.g. «Не вдалося завантажити каталог.» |
| search page that does not exist | Такої сторінки немає |
| search with no results (mark `search`) | Нічого не знайдено | (actions: «Переглянути каталог», «Попросіть її додати» to the book request)
| library signed out | Увійдіть, щоб побачити свою бібліотеку |
| library section empty | Поки порожньо |

Canvas: `NotFound021`, `States021`.
