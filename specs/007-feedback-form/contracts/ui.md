# UI Contract: Feedback Form

The page, its copy, its states and the links into it. The wording here is what the browser specs
and the backend validation tests assert; change it here first. All copy is Ukrainian (FR-038) and
uses the typographic apostrophe ’.

## 1. The page

| Item              | Value                                                                       |
| ----------------- | --------------------------------------------------------------------------- |
| Address           | `/feedback`, with optional `kind`, `title`, `author`, `from` (section 4)    |
| Document title    | «Напишіть нам · AUDIO library» (through `SITE_NAME`)                         |
| `robots` meta     | `noindex, nofollow` (FR-025)                                                |
| Prerendered       | no; served by the single-page fallback, absent from `sitemap.xml`           |
| Breadcrumb trail  | none (clarification: a task, not a place)                                   |
| Heading (`h1`)    | «Напишіть нам», `tabIndex={-1}`                                             |

Below the heading, in this order:

1. Intro paragraph: «Поділіться ідеєю, попросіть додати книжку або повідомте, що щось не працює.
   Ми читаємо кожне повідомлення.»
2. The form (section 2).
3. The privacy note, a paragraph directly before the send button inside the form, so it is read
   before sending (FR-023): «Ми зберігаємо повідомлення 90 днів, а потім видаляємо. Адресу для
   відповіді використаємо лише для того, щоб відповісти вам.»

**Focus on arrival** (FR-033): on a `PUSH` navigation the heading is focused once after mount. A
reload or a `POP` (back, forward) leaves focus where the browser puts it.

## 2. The form, in source order

`<form className="account__form feedback__form" method="post" noValidate>`, then:

1. `<fieldset>` with `<legend>` «Про що ви пишете?» and three native radios, `name="kind"`:

   | Value        | Label                     |
   | ------------ | ------------------------- |
   | `idea`       | «Ідея чи пропозиція»      |
   | `book`       | «Хочу цю книжку»          |
   | `bug`        | «Повідомити про помилку»  |

   «Ідея чи пропозиція» is checked unless the address chose another (FR-002). Arrow keys move
   between the options as native radios do. Changing the kind moves no focus and announces nothing
   beyond the radio's own state (US1 scenario 3).

2. The kind's fields (section 3), directly after the fieldset.
3. The reply field (section 3).
4. The hidden field (section 8).
5. The privacy note (section 1).
6. `<div className="account__actions">` with `<button type="submit">` «Надіслати повідомлення».
   While sending it carries `disabled` and its text stays the same; the status region says what is
   happening (section 6).
7. After the form: one `StatusRegion`, always in the document, `tone="status"` while sending and
   `tone="alert"` for a failure not tied to a field.

## 3. Fields

Every field is a `FormField`: a visible `<label>` matching its accessible name, the hint (if any)
before the control and tied by `aria-describedby`, `aria-invalid` and the error after the control
when refused. **No feedback field carries `maxLength`** (FR-004). Optional fields say so in the
label text, and carry `required={false}`; required fields carry `required`.

| Kind    | Field        | Label                                     | Control            | `autoComplete` | Hint                                                         |
| ------- | ------------ | ----------------------------------------- | ------------------ | -------------- | ------------------------------------------------------------ |
| idea    | `message`    | «Ваша ідея чи пропозиція»                 | textarea, 8 rows   | `off`          | «До 4000 символів.»                                          |
| book    | `bookTitle`  | «Назва книжки»                            | text               | `off`          |                                                              |
| book    | `bookAuthor` | «Автор (необов’язково)»                   | text               | `off`          |                                                              |
| book    | `message`    | «Коментар (необов’язково)»                | textarea, 4 rows   | `off`          | «Наприклад, у якому перекладі чи виданні. До 4000 символів.» |
| bug     | `message`    | «Що сталося?»                             | textarea, 8 rows   | `off`          | «Опишіть, що ви робили і що пішло не так. До 4000 символів.» |
| bug     | `page`       | «Сторінка, де це сталося (необов’язково)» | text               | `off`          | «Адреса сторінки або її назва.»                              |
| all     | `replyEmail` | «Адреса для відповіді (необов’язково)»    | `type="email"`     | `email`        | see below                                                    |

The reply field's hint:

- signed out or session unknown: «Залиште адресу, якщо хочете отримати відповідь.»
- signed in and the field holds the account address: «Це адреса вашого облікового запису. Можете
  змінити її або стерти, якщо відповідь не потрібна.»
- signed in and the person has changed the field: the signed-out hint.

`message` is one piece of state shared by the three kinds (its label and hint change with the
kind); `bookTitle`, `bookAuthor` and `page` keep their values while hidden (FR-008).

## 4. Prefill from the address (FR-032)

| Parameter | Effect                                                                          |
| --------- | ------------------------------------------------------------------------------- |
| `kind`    | `idea`, `book` or `bug` checks that kind; any other value is ignored            |
| `title`   | fills `bookTitle` as given; shown once the kind is `book`                       |
| `author`  | fills `bookAuthor` as given                                                     |
| `from`    | fills `page` only if it starts with exactly one `/`, has no `\`, and is not `//…` |

Values are not trimmed or cut on the way in; an over-long one is refused on sending like typed
text. The signed-in prefill (FR-009) fills `replyEmail` with the account address when the session
resolves as signed in and the person has not yet changed the field.

## 5. Validation sentences (FR-007)

Checked on the page before sending and again by the API, with the same sentence. One sentence per
field. `{n}` is the length found.

| Field        | Reason              | Sentence                                                              |
| ------------ | ------------------- | --------------------------------------------------------------------- |
| `kind`       | missing or unknown  | «Оберіть, про що ви пишете.»                                          |
| `message`    | missing (idea)      | «Напишіть вашу ідею чи пропозицію.»                                   |
| `message`    | missing (bug)       | «Опишіть, що сталося.»                                                |
| `message`    | too long            | «Повідомлення задовге: не більше 4000 символів, зараз {n}.»           |
| `message`    | control character   | «Повідомлення містить недопустимі символи.»                           |
| `bookTitle`  | missing             | «Вкажіть назву книжки.»                                               |
| `bookTitle`  | too long            | «Назва задовга: не більше 300 символів, зараз {n}.»                   |
| `bookAuthor` | too long            | «Ім’я автора задовге: не більше 300 символів, зараз {n}.»             |
| `page`       | too long            | «Адреса сторінки задовга: не більше 500 символів, зараз {n}.»         |
| `replyEmail` | too long            | «Адреса задовга: не більше 254 символів.»                             |
| `replyEmail` | not an address      | «Це не схоже на адресу електронної пошти.»                            |
| any one-line | line break, control | «Це поле має бути одним рядком.»                                      |

The two `replyEmail` sentences are the account forms' own (`AccountValidation.Email`, FR-006). The
validation problem's title and detail are the account ones: «Перевірте введені дані», «Деякі поля
заповнено неправильно.»

## 6. States

| Phase        | What is on the page                                                                    |
| ------------ | -------------------------------------------------------------------------------------- |
| `editing`    | the form; field errors if the last attempt was refused; the failure text if it failed  |
| `submitting` | the form, send button `disabled`; status region (polite): «Надсилаємо повідомлення…»   |
| `sent`       | the confirmation only; the form is gone (FR-011)                                       |

**Confirmation** (replaces the intro and form, inside the same page column):

- An `h1` «Дякуємо! Повідомлення надіслано», `tabIndex={-1}`, focused on entering `sent`. It
  replaces the page heading rather than sitting under it, so the page keeps one `h1`.
- One paragraph, chosen by what was sent:
  - with a reply address: «Якщо знадобиться відповідь, ми напишемо на адресу {replyEmail}.»
  - without: «Ви не залишили адреси, тож ми не зможемо відповісти, але повідомлення прочитаємо.»
- For a book request, a paragraph before it: «Ми записали ваше прохання додати книжку
  „{bookTitle}“.»
- Links: «Написати ще одне повідомлення» (a `<button>` that returns to `editing` with an empty
  draft, the default kind, the signed-in prefill reapplied, and focus on the page heading
  «Напишіть нам») and «Повернутися до каталогу» (`/books`).

**Failures not tied to a field** (FR-012), in the alert region, focus left on the send button,
everything typed kept:

| Cause                               | Text                                                                                           |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- |
| `429`                               | the problem's `detail`, as the API words it (contracts/feedback.yaml)                           |
| network, `413`, `5xx`, anything else | «Не вдалося надіслати повідомлення. Перевірте з’єднання та спробуйте ще раз. Ваш текст залишився у формі.» |
| antiforgery refused twice           | as the line above; the first refusal is renewed and retried by `send()` without a word          |

## 7. Focus and announcement rules

| Moment                              | Focus                                   | Announcement                                   |
| ----------------------------------- | --------------------------------------- | ---------------------------------------------- |
| arrival by link                     | the `h1`                                | the heading, by focus                          |
| kind changed                        | stays on the radio                      | none beyond the radio                          |
| send activated                      | stays on the (now disabled) button      | «Надсилаємо повідомлення…», polite             |
| refused with field errors           | the first failing field in source order | the field's label, invalid state and sentence, by focus |
| failed (section 6 table)            | stays on the send button                | the failure text, assertive                    |
| accepted                            | the confirmation `h1`                   | the heading and paragraph, by focus            |
| «Написати ще одне повідомлення»     | the form's `h1`                         | the heading, by focus                          |

Nothing else moves focus or speaks. The session resolving and the signed-in prefill never move
focus or announce.

## 8. The hidden field (FR-026, FR-037)

```html
<div class="feedback__extra" aria-hidden="true">
  <label for="{id}">Не заповнюйте це поле</label>
  <input id="{id}" type="text" name="extra" tabindex="-1" autocomplete="off" />
</div>
```

- Off screen by position, never `display: none`, `visibility: hidden` or `type="hidden"`
  (research R5). One pixel tall with overflow hidden, so it adds no scroll width at 320 px.
- Its value is read from the element when sending, not from React state, so a script that sets
  `.value` directly is caught as well as one that types.
- It never appears in the accessibility tree, the tab order, or any axe result.

## 9. Ways in

**Footer** (every page, FR-030). The footer's `nav` «Додаткові посилання» becomes, in this order:

1. «Про проєкт» → `/about` (unchanged)
2. «Написати нам» → `/feedback`
3. «Повідомити про помилку» → `/feedback?kind=bug&from={current path}`; on `/feedback` itself,
   `/feedback?kind=bug` without `from`
4. «Ліцензія шрифту Fixel» → `/fonts/OFL.txt` (unchanged)

`{current path}` is `location.pathname` URL-encoded, without the query or fragment: a search term
in the query is the visitor's, not the page's. In a prerendered document the link carries that
document's own path. This extends 006 FR-039, which listed two links; the layout of section 11 of
`specs/006-site-redesign/contracts/ui.md` is unchanged and the list wraps as it already does.

**Search with no results** (FR-031). In the existing `state state--empty` block of
`frontend/src/routes/search.tsx`, after the paragraph linking the whole catalogue, one more
paragraph: a link «Не знайшли потрібну книжку? Попросіть її додати» →
`/feedback?kind=book&title={term}` (URL-encoded). Only for zero results, never beside results.

## 10. Layout obligations

- One column, the account screens' width (`.account`), on the page column of 006.
- The fieldset has no visible border of its own beyond what `tokens.css` gives grouped controls; the
  legend is styled as a field label. Radios are at least the site's minimum target size including
  their label (`target-size.spec.ts`).
- Every fill behind text opaque (CLAUDE.md, axe and `background-image`); no new colour outside
  `tokens.css`; visible under `forced-colors: active`; no horizontal scroll at 320 px or at 400%
  zoom; no motion (FR-038).
