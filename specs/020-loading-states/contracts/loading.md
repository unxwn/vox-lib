# Contract: Loading Without Jumps

What each place shows while it waits, what it keeps, what is announced, and the design screen that
draws it (`.design/020/`, the canvas page «Завантаження (020)»). "Threshold" is 300 ms and
"minimum" 500 ms (data-model.md section 2). "Off" means reduced motion, more contrast or forced
colours (019's off query).

## 1. Places that wait for data (skeletons)

| Place | Wait | Drawn at once | Skeleton after the threshold | Announced | Screen |
| ----- | ---- | ------------- | ---------------------------- | --------- | ------ |
| `/library` | the session, then the two lists | banner, footer, «Моя бібліотека» `h1` | two `SectionSkeleton`s of 4 cards | «Завантажуємо вашу бібліотеку…» | `Library020`, `PhoneLibrary020` |
| `/search?q=…` opened directly | the search (`clientLoader`) | banner with the term in the field, footer, «Пошук аудіокниг» `h1` | `LineSkeleton` (the count line), `CardGridSkeleton` of 8 | «Шукаємо книжки…» | `Search020` |
| `/books/page/N` opened directly | the page (`clientLoader`) | banner, footer, trail, «Каталог аудіокниг» `h1` | `CardGridSkeleton` of 8 | «Завантажуємо каталог…» | `Catalogue020`, `PhoneCatalogue020` |
| `/books/<slug>` not prerendered, opened directly | the book (`clientLoader`) | banner, footer | `BookHeroSkeleton` (full width) | «Завантажуємо книжку…» | `BookSkeleton020` |
| `/authors/<slug>` not prerendered, opened directly | the author (`clientLoader`) | banner, footer, trail | heading bar, `LineSkeleton`, `CardGridSkeleton` of 4 | «Завантажуємо автора…» | `Catalogue020` (same grid) |
| player «Історія», first read for a book | the history | the tabs | `ListRowsSkeleton` history, 3 rows, `--skeleton-raised` | «Завантажуємо історію…» | `PlayerTabs020` |
| player «Нотатки», first read for a book | the notes | the tabs | `ListRowsSkeleton` note, 3 rows | «Завантажуємо нотатки…» | `PlayerTabs020` |

In every row: under the threshold nothing is drawn and nothing announced; once drawn, the
skeleton stays for the minimum, then the content (or the place's error state) replaces it in one
step and its fade (`.arrives`) runs; the skeleton is `aria-hidden`, has no focusable element and no
text; under "off" the shimmer is absent and, in forced colours, each block has a `GrayText` edge
(`MotionOff020`).

## 2. Places kept for the session (no skeleton)

| Place | Kept from the first paint | Arrives (fades in) | Screen |
| ----- | ------------------------- | ------------------ | ------ |
| banner navigation | a hidden 4th item the size of the «Моя бібліотека» pill | the link, for a listener | `Session020` |
| banner account | the slot, `5.25rem` × 44 px | «Увійти» or the avatar | `Session020` |
| hero, line 1 | the first listening button, alone on its line; on a phone full width, two lines tall | the offer's words | `BookBefore020`, `BookAfter020`, `PhoneBook020` |
| hero, line 2 | «Зберегти» at its start | «Слухати з початку» after it | `BookBefore020`, `BookAfter020`, `PhoneBook020` |
| hero, progress | the `1.5rem` line | the bar and «Прослухано N%» | `BookBefore020`, `BookAfter020` |
| chapter list | the first column, numbers | play buttons, for a listener | `BookBefore020`, `BookAfter020`, `PhoneBook020` |
| chapter progress cell | the same height on every row | «Ви зупинилися тут», the bars | `BookBefore020`, `BookAfter020` |
| end of the home page | the footer below the first screen | «Продовжити слухати» | `Session020` |
| book page side column | the footer below the first screen | «Мої нотатки», «Історія прослуховування» | (no new screen: unchanged layout) |
| footer | below the first screen | its personal links | (no new screen) |

Tab order in the hero: the first listening button, its explanation's links when open, «Зберегти»,
its explanation's links when open, «Слухати з початку». A press on the first button or «Зберегти»
before the answer waits for it, as today (005, 008).

## 3. The navigation bar

| Moment | Bar | Page | Announced |
| ------ | --- | ---- | --------- |
| link followed | nothing | the current page, unchanged, usable | nothing |
| 300 ms, still waiting | 3 px at the top edge, `--action`, grows from 8 to 90 percent over `--duration-progress` | unchanged | «Завантажуємо сторінку…», once |
| page ready, bar shown under 500 ms | holds to 500 ms, then completes and fades over `--duration-progress-end` | the new page at once | nothing more |
| page ready, bar shown longer | completes and fades | the new page at once | nothing more |
| a second link while waiting | the same bar continues | | nothing more |
| hash-only change, or a page ready in under 300 ms | never drawn | | nothing |
| off | full width, still; goes at once; `Highlight` in forced colours | | as above |

Screen: `NavBar020`.

## 4. Pending buttons

| Button (file) | Label (name) | Pending words | Announced by | Screen |
| ------------- | ------------ | ------------- | ------------ | ------ |
| sign in (`routes/sign-in.tsx`) | «Увійти» | «Входимо…» | the form's `StatusRegion` | `Buttons020` |
| resend from sign in (`routes/sign-in.tsx`, offered after «Підтвердіть адресу») | «Надіслати лист із підтвердженням ще раз» | «Надсилаємо…» | the form's `StatusRegion` | |
| register (`routes/register.tsx`) | «Створити обліковий запис» | «Створюємо обліковий запис…» | the form's `StatusRegion` | `Buttons020` |
| forgot password (`routes/forgot-password.tsx`) | the button's current label | «Надсилаємо…» | the form's `StatusRegion` | |
| reset password (`routes/reset-password.tsx`) | the button's current label | «Зберігаємо новий пароль…» | the form's `StatusRegion` | |
| resend confirmation (`routes/confirm.tsx`) | «Надіслати новий лист» | «Надсилаємо…» | the page's `StatusRegion` | |
| feedback (`routes/feedback.tsx`) | the send button's label | «Надсилаємо повідомлення…» | the form's `StatusRegion` | `Buttons020` |
| new note (`notes/NoteSheet.tsx`) | the save button's label | «Зберігаємо…» | a new `StatusRegion` inside the sheet | `Buttons020` |
| changed note (`notes/NoteList.tsx`) | «Зберегти» | «Зберігаємо…» | `player.announce` | |
| delete a note (`notes/NoteList.tsx`) | the confirm button's label | «Видаляємо…» | `player.announce` | |
| clear history (`history/ClearHistory.tsx`) | the confirm button's label | «Очищаємо…» | `player.announce` | |

Every row: the box is identical at rest and pending, because from the first paint it is as wide as
the longer of its label and its pending words (so «Увійти» rests a little wider than today); focus stays; `aria-disabled="true"` from the
press; a second press or Enter in a field sends nothing; the mark is still under "off"; the visible
progress line under the account and feedback forms is no longer drawn (its words stay, visually
hidden, in the same region).

## 5. Covers and pictures

| Image | First paint (prerendered) | Mounted in the browser | Fails | Screen |
| ----- | ------------------------- | ---------------------- | ----- | ------ |
| card and hero cover (`CoverArt` in `CoverFrame`) | as it arrives, no fade | plate, then `opacity` 0 to 1 over `--duration-reveal` on load | the no-cover placeholder at once | `Covers020` |
| frame's blurred fill, hero backdrop | as it arrives | `::before` 0 to 1 when the small image has loaded | the plate stays | `Covers020` |
| player bar cover, full player art and backdrop | (never prerendered) | fade on load | the placeholder (art), nothing (backdrop) | |
| off | | at once | | |

## 6. Unchanged

Every accessible name, every focus destination and every announcement made when content arrives;
every page's content once loaded; the prerendered documents (no skeleton, no bar, no hidden image
in them); 019's motions.
