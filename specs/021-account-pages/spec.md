# Feature Specification: Account Pages and Small Windows

**Feature Branch**: `feature/account-pages`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: the owner's request (2026-12-11, in Ukrainian originally). "Design nice
registration, sign-in and email confirmation pages, the form to write a complaint, idea or wish, and
the menu when I press the avatar top right should open a nice little window with a nice library
button. And the same for every small thing like that. Design it in the canvas, everything as it
should be, perfect." With it, the agreed scope: sign-in, registration with show and hide password,
clear inline validation and password guidance, "check your mail" after registration, the
confirmation page and its states, forgot password and new password, signed-out and session-ended
messages; the feedback form with its kind chosen as chips «Скарга / Ідея / Побажання» and a sent
state; the avatar panel with a round avatar with initials and the address at the top, a big
full-width «Моя бібліотека», quick links to listening history and notes, «Написати нам», and
«Вийти» set apart at the bottom, on a wide screen and on a phone; and every other small surface
(404, error page, empty and error states, status lines, the drawer's account part) brought to the
same quality. Accessibility stays where it is.

## Why

The account screens were built in 002 for correctness and have not been touched since the site was
redesigned twice. They are a wide panel with a heading, two bare fields and a button, and every
outcome (sent, confirmed, expired, changed) is a paragraph of text under a heading. They work, and
they are the first thing a new listener does on the site, so they are where the site looks least
finished. The avatar's panel is a line of grey text, one link and one button, with nothing that
says it is the person's own corner of the site. The feedback form's kind is a column of radio
buttons. The 404 and the empty and error states are each a box of text in a different shape.

The owner wants these to look as deliberate as the player now does, and wants the panel to be the
way into the person's own things: their books, what they listened to, what they noted. Listening
history and notes exist only inside one book today, so a quick link to "my history" has nowhere to
lead; this feature gives both a place in the library.

None of this may cost what the screens already do for the people this library is for: every field
is named, every refusal says which field and why, every outcome is announced and moves focus to
itself, every target is large enough, and nothing depends on colour alone.

## Clarifications

### Session 2026-12-11

Answered by the specifying agent on the owner's behalf from the agreed scope and the codebase (the
owner was not available).

- Q: The owner named the feedback kinds «Скарга / Ідея / Побажання», but the form has three other
  kinds today (an idea, a book request, a problem report), which the owner's mailbox already sorts
  by. New kinds, or new names for the existing ones? → A: New names for the existing three, in
  this order and with a one-line description each: «Ідея» (how to make the library better) is the
  idea; «Побажання» (a book you want to hear here) is the book request; «Скарга» (something does not
  work or works wrong) is the problem report. Reason: the three cover what the owner listed, the
  stored messages and the mail the owner receives keep their meaning, and links that open the form
  with a kind keep working. «Ідея» stays first and chosen by default, as today.
- Q: Listening history and notes exist only per book. Where do the panel's quick links lead? → A:
  To two new views of «Моя бібліотека», «Історія» and «Нотатки», each at its own address beside the
  existing view, which becomes «Книжки». History is a list across every book, newest first; notes
  are grouped by book. Both are read-only and lead into the book page, where notes are written and
  history is cleared. Reason: the library is the person's own place already, its views are one
  press from the panel and the drawer, and editing stays where it is today so nothing is built
  twice.
- Q: On a phone the drawer holds the site's sections and, at its bottom, the account. Where do the
  panel's items go there? → A: The account moves to the top of the drawer as a card with the same
  items as the panel (avatar and address, «Моя бібліотека», history, notes), the sections follow
  without their own «Моя бібліотека», then «Написати нам» and «Повідомити про помилку», and «Вийти»
  is last, set apart at the bottom. Signed out, the card at the top offers «Увійти» and «Створити
  обліковий запис». Reason: the person's own things come first in both presentations, and the
  action that ends the session is last in both.
- Q: Where do the "you signed out" and "your session ended" messages appear? → A: In the place and
  shape of the message after closing a book (015, 018): above the bottom edge of the screen, above
  the player's bar when there is one, with a way onward and a way to dismiss it, until dismissed, a
  link is followed, or the person signs in. Reason: one shape for a site message, which the listener
  already knows; and a message that pushed the page down a moment after it loaded would move what
  the person is reading.
- Q: Should registration ask for the password twice? → A: No. The password can be shown, which
  catches a typing mistake better than typing it twice, and every extra field costs a screen reader
  user a stop.
- Q: What does an account screen show to somebody already signed in (a bookmarked sign-in page, a
  second tab)? → A: Sign-in and registration say who is signed in and offer «Моя бібліотека» and
  «Увійти з іншою адресою», which shows the form. Reason: today the form is shown and signing in
  over a session is refused and retried behind the person's back, which works but never tells them
  they were signed in already.
- Q: Initials from an address that has no name in it? → A: Up to two letters: the first letter of
  the part before «@», and the first letter after the first dot, underscore or hyphen in that part
  if there is one («olena.koval@…» gives «OK», «listener1@…» gives «L»), in capitals. The same
  letters in the banner's avatar, the panel and the drawer.

Five further questions from the coverage scan, answered on the owner's behalf.

- Q: How does the site learn that a session ended without the person signing out: does it check
  on a timer, or only when it asks for something anyway? → A: Only when a request the page makes
  anyway (a personal read, a save, a recording address) finds the session gone. No polling: a
  timer would wake the server for nothing and would announce an ending nobody had acted on.
- Q: Should «Вийти» be coloured as a warning to set it apart? → A: No. It is set apart by its place
  (last), a rule above it and its icon; its text is the ordinary text colour. The danger colour
  means a failure on this site and nothing else, and signing out is not one.
- Q: Three chips «Ідея», «Побажання», «Скарга» in one row: what happens on the narrowest phone? →
  A: They stay in one row from 360 pixels up; narrower, they wrap onto two rows. The text never
  shrinks and a chip never truncates its word.
- Q: What do the initials show when the part before «@» starts with a digit or a symbol? → A: The
  first letter or digit found in it; if there is none, the first character of the address. The
  letters are drawn in capitals but the avatar's name is the address, so nothing reads the letters.
- Q: How many quick links may the panel grow to before it needs its own page? → A: Exactly the
  items in FR-021 now. A new item in a later feature goes into the same rows and must keep the
  panel within one screen at 1024 by 768; anything beyond that is a page in the library, not a row
  in the panel.

### Session 2026-12-11, alignment with 018 and 019 round 2

The specification was written against `feature/motion` before the owner's round 2 of 018 and 019
went under it (`76a3ddd`). Checked against that code:

- The message after closing a book is a toast now (Sonner, bottom centre, above the player's bar
  when there is one, at the top while the full player is open on a wide screen; an icon, the
  sentence, «Продовжити слухати» and «Сховати повідомлення»; it stays until dismissed; said by the
  toast region). So «Ви вийшли» and «Сеанс завершився» are toasts in the same stack, with the same
  look and behaviour, which is what "the place and shape of the message after closing a book"
  means now (FR-036). Their way onward is a link and is drawn as a toast's link.
- What a press of «Зберегти» says is a toast too, so 008's «Сеанс завершився. Увійдіть, щоб
  зберігати книжки.» would stand in the same stack as the session-ended message, saying the same
  thing twice. The session-ended message replaces it (FR-035, FR-036); every other saved-book
  toast stays as 018 has it.
- The banner's navigation links are pills. The avatar, its reserved box, the panel under it and
  the phone drawer are unchanged by that, and so is everything this feature asks of them.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The avatar opens the person's own corner (Priority: P1)

A signed-in listener presses the round avatar at the top right. A small window opens under it:
their avatar and address at the top, a large «Моя бібліотека» button across its width, links to
their listening history and their notes, «Написати нам», and «Вийти» at the bottom, apart from the
rest. On a phone the same things are at the top of the menu drawer.

**Why this priority**: it is the owner's first and most specific request, and it is on every page.

**Independent Test**: sign in, open the panel by pointer and by keyboard at 1440 and 1024 pixels,
and the drawer at 390; follow each item; close the panel by every means; check names, order, focus
return and contrast. Needs Story 2 for the history and notes links to lead somewhere.

**Acceptance Scenarios**:

1. **Given** a signed-in listener, **When** they look at the banner, **Then** the avatar shows their
   initials and its name says it is their account and gives the address.
2. **Given** the avatar, **When** it is pressed, **Then** a panel opens below it holding, in this
   order: the avatar and the address under «Ви увійшли як», «Моя бібліотека» as a full-width primary
   button, «Історія прослуховування» and «Мої нотатки», a rule, «Написати нам», a rule, and «Вийти».
3. **Given** the open panel, **When** the listener presses Escape, clicks elsewhere, tabs out of it
   or follows a link in it, **Then** it closes as it does today and focus goes where it goes today.
4. **Given** the listener is on one of the pages the panel names, **When** they open the panel,
   **Then** that item is marked as the current page.
5. **Given** a phone, **When** a signed-in listener opens «Меню», **Then** the drawer starts with
   the account card (avatar, address, «Моя бібліотека», history, notes), then the sections, then the
   secondary links, and ends with «Вийти» apart at the bottom.
6. **Given** a phone, **When** a signed-out visitor opens «Меню», **Then** the drawer starts with a
   card offering «Увійти» and «Створити обліковий запис».
7. **Given** «Вийти» in the panel or the drawer, **When** it is pressed, **Then** the person is
   signed out as today and told so (Story 6).

---

### User Story 2 - History and notes across books (Priority: P1)

From the panel the listener opens «Історія прослуховування» and sees what they listened to across
all their books, newest first, grouped by day; each entry leads to the chapter in its book. From
«Мої нотатки» they see all their notes, grouped by book, each leading to its moment's chapter.

**Why this priority**: without it the panel's quick links have nowhere to lead.

**Independent Test**: with a seeded account that listened to two books and wrote notes in both,
open both views; check order, grouping, links, the empty state, the signed-out state, a failed read,
and that another account's entries never appear.

**Acceptance Scenarios**:

1. **Given** a signed-in listener, **When** they open «Моя бібліотека», **Then** the page offers
   three views, «Книжки», «Історія» and «Нотатки», as links with the current one marked, and
   «Книжки» is what the library showed until now.
2. **Given** history in two books, **When** the listener opens «Історія», **Then** the entries of
   both books are listed together, newest first, under day headings («Сьогодні», «Вчора», a date),
   each naming its book, what happened in the words the book's own history uses, and when.
3. **Given** an entry, **When** it is followed, **Then** the book's page opens at that chapter as an
   arrival at a chapter does (016).
4. **Given** more entries than one screenful, **When** the listener presses «Показати ще», **Then**
   the next ones are added below and focus goes to the first entry added.
5. **Given** notes in two books, **When** the listener opens «Нотатки», **Then** the notes are
   grouped by book, the book whose note was written or changed most recently first, each group
   headed by the book's title and its number of notes, the notes in book order with their moment
   and text.
6. **Given** a note, **When** its moment is followed, **Then** the book's page opens at that
   chapter; **When** the group's title is followed, **Then** the book's page opens at its notes.
7. **Given** a listener with no history or no notes, **When** they open that view, **Then** it says
   what will appear there and offers the catalogue.
8. **Given** a signed-out visitor, **When** they open either view's address, **Then** they see the
   library's signed-out state with «Увійти» returning them to that view.

---

### User Story 3 - Sign in and create an account (Priority: P1)

A visitor opens «Увійти». A calm card asks for the address and the password, the password can be
shown, «Забули пароль?» is right under it, and a mistake is named next to its field. A new visitor
creates an account on a card that states the password rule before they type, shows how close they
are to it as they type, and then tells them to check their mail, with the address they gave.

**Why this priority**: it is the first thing a new listener does, and the owner named it first.

**Independent Test**: register, sign in, fail to sign in, and sign in with an unconfirmed address,
by keyboard and by screen reader, at 1440 and 390; check every message and focus move.

**Acceptance Scenarios**:

1. **Given** the sign-in card, **When** the visitor presses «Показати пароль», **Then** the password
   is shown in plain text, the control says it is pressed, and pressing it again hides it; the
   field keeps focus position and content.
2. **Given** a wrong password, **When** the visitor submits, **Then** a message at the top of the
   form says the combination was not recognised, is announced at once, and the password field
   is emptied while the address stays.
3. **Given** the correct password of an unconfirmed address, **When** the visitor submits, **Then**
   the message says the address must be confirmed first and offers «Надіслати лист ще раз»; after
   it is pressed the message says a new letter was sent.
4. **Given** the registration card, **When** the visitor reaches the password field, **Then** the
   rule is stated before they type, and as they type a mark beside it changes from unmet to met
   with words, not colour alone; the number of characters still needed is visible.
5. **Given** a malformed address, **When** the visitor leaves the field, **Then** the field is
   marked and its reason is shown under it; **When** they correct it, **Then** the reason goes as
   soon as the address is well formed.
6. **Given** a form with rejected fields, **When** the visitor submits, **Then** nothing is sent and
   focus goes to the first rejected field, whose reason is read with it.
7. **Given** a successful registration, **When** the answer arrives, **Then** the card becomes
   «Перевірте пошту», naming the address, saying how long the link lasts, offering one resend and
   «Змінити адресу», which returns to the form with the address kept.
8. **Given** a signed-in person, **When** they open the sign-in or registration address, **Then**
   the card says who is signed in and offers «Моя бібліотека» and «Увійти з іншою адресою».

---

### User Story 4 - Confirm the address and get back in (Priority: P1)

The person follows the link in their letter and lands on a page that says, with a clear mark, that
the address is confirmed and offers «Увійти». A used, expired or broken link says what happened and
offers a new letter on the spot. A forgotten password is one address away from a new one, and the
new-password card states the rule and shows the password like registration does.

**Why this priority**: confirming is on the path to every first sign-in, and recovery is the only
way back into a locked account.

**Independent Test**: follow a fresh link, the same link again, an expired link and a truncated
link; request recovery and set a new password; check every outcome's heading, mark, text, action,
announcement and focus.

**Acceptance Scenarios**:

1. **Given** a fresh link, **When** it is followed, **Then** the page shows progress, then «Адресу
   підтверджено» with a success mark and «Увійти» as the primary action, with focus on the heading.
2. **Given** a link already used for a confirmed address, **When** it is followed, **Then** the page
   says the address is already confirmed, without an error mark, and offers «Увійти».
3. **Given** an expired or used link, **When** it is followed, **Then** the page says the link no
   longer works, why links stop working, and offers an address field and «Надіслати новий лист» on
   the same page.
4. **Given** a link with its parts missing, **When** it is opened, **Then** no request is made and
   the page says the link is incomplete and offers a new letter.
5. **Given** a server that cannot be reached, **When** the link is followed, **Then** the page says
   so and offers «Спробувати ще раз», which tries the same link again.
6. **Given** «Забули пароль?», **When** the person submits an address, **Then** the card becomes
   «Перевірте пошту», worded so that it does not reveal whether the address has an account.
7. **Given** a recovery link, **When** the person sets a password, **Then** the card shows the same
   rule, marks and show control as registration and then «Пароль змінено» with «Увійти».

---

### User Story 5 - Write to us (Priority: P2)

A listener opens «Написати нам». The kind is three chips in a row, «Ідея», «Побажання», «Скарга»,
with a line under them saying what the chosen kind is for; the fields below change with it. After
sending, a card thanks them, says what was received and whether a reply is possible, and offers
another message.

**Why this priority**: named by the owner; the form works today, so this is a redesign of a working
flow.

**Independent Test**: send each kind by keyboard and pointer at 1440 and 390; open the form from the
footer's problem link and from a search with no results; check the chips' names, state and keys.

**Acceptance Scenarios**:

1. **Given** the form, **When** it opens, **Then** «Ідея» is chosen and the chips are one group
   named «Про що ви пишете?», chosen with arrow keys as one stop in the tab order.
2. **Given** a chip, **When** it is chosen, **Then** its look changes by shape as well as colour,
   the line under the group describes it, and the fields of that kind appear with what was typed
   for it before.
3. **Given** «Повідомити про помилку» in the footer, **When** it is followed, **Then** the form opens
   with «Скарга» chosen and the page recorded as today.
4. **Given** a sent message, **When** the answer arrives, **Then** a card with a success mark says
   «Дякуємо! Повідомлення надіслано», names what was received for its kind, says whether a reply is
   possible, and offers «Написати ще одне повідомлення» and «Повернутися до каталогу».
5. **Given** everything 007 promised (prefilled kinds and titles, the account address as reply
   address, the hidden trap field, the refusals and failures, focus rules), **When** the redesigned
   form is used, **Then** each still holds.

---

### User Story 6 - The site says when the session changed (Priority: P2)

After «Вийти» a short message says the person is signed out and offers «Увійти знову». When the site
finds the session has ended without the person signing out, a message says so and offers «Увійти»,
which brings them back to the page they were on.

**Why this priority**: today signing out is announced but shown only as a line of text in the
banner, and a session that ended is told only by the feature that tripped over it.

**Independent Test**: sign out from the panel and from the drawer; end the session from another
browser and then act on the page; check the messages, their actions, dismissal and announcements.

**Acceptance Scenarios**:

1. **Given** a signed-in person, **When** they sign out, **Then** «Ви вийшли з облікового запису.»
   appears with «Увійти знову» and «Сховати повідомлення», and is announced politely.
2. **Given** a session that ended elsewhere, **When** the page next learns it, **Then** «Сеанс
   завершився. Увійдіть знову, щоб продовжити.» appears with «Увійти» and «Сховати повідомлення».
3. **Given** «Увійти» in that message, **When** it is followed and the person signs in, **Then** they
   return to the page they were on, and the sign-in card says why they are there.
4. **Given** either message, **When** it is dismissed, a link is followed, or the person signs in,
   **Then** it goes, and focus, if it was in it, goes to the page's main heading.

---

### User Story 7 - Every small surface at the same quality (Priority: P3)

A wrong address, a page that fails, an empty list, a list that could not load: each says what
happened in one recognisable shape, with a mark, a short title, a sentence and a way onward.

**Why this priority**: each is rare, but together they are what the site looks like when something
goes wrong, and the owner asked for "every small thing".

**Independent Test**: open an unknown address, an unknown book, a page that throws, an empty
library, a search with no results, and each list with the server unreachable; compare each with its
screen on the canvas.

**Acceptance Scenarios**:

1. **Given** an unknown address, **When** it is opened, **Then** the page says «Сторінку не
   знайдено», offers the search field, «До каталогу» and «На головну», and shows a large «404» that
   is decoration.
2. **Given** an unexpected failure while a page is shown, **When** it happens, **Then** the banner
   and footer stay and the content says «Щось пішло не так», offers «Оновити сторінку» and «На
   головну», and links «Повідомити про помилку» with the page recorded.
3. **Given** any empty, error or signed-out state on the site, **When** it is shown, **Then** it has
   a mark that says what kind of state it is, a short title, its sentence and its actions in one
   shape shared by all of them.

---

### Edge Cases

- An address too long for the panel or the card: it wraps at any character and never widens the
  panel past the screen or clips.
- The panel opened on a short or narrow window: it scrolls inside itself rather than running off
  the screen, and never covers the avatar that closes it.
- A password manager fills the fields: the show control, the guidance marks and the inline checks
  follow the filled values.
- The password shown, then the form submitted: the password is hidden again before the request, so
  it is not left on screen in the check-mail card or after a failure.
- The policy cannot be read: the guidance says a password must be long enough, as today, and the
  server's refusal names the rule.
- A resend pressed twice quickly: one request; the server's own limit still applies and its refusal
  is shown in the same message box.
- The session ends while the avatar panel or the drawer is open: it closes as today and the
  session-ended message appears.
- Signing out on the library's history or notes view: the view becomes the signed-out state.
- History or notes of a book that has since been withdrawn: its entries are not listed.
- A note whose chapter has gone: its moment is named as 016 names a gone chapter and leads to the
  book page without a chapter.
- Both a session message and the closing message of a book would show: the newer replaces the
  older; they never stack. The saved-book toast that says the session ended is replaced by the
  session-ended message.
- Forced colours, more contrast and reduced motion: every mark keeps its shape, chips keep a
  visible checked state, and nothing moves (019).
- Scripts off: the account screens, the feedback form and the library views are not prerendered
  today and stay so; the 404 keeps working without scripts.

## Requirements *(mandatory)*

### Functional Requirements

**Account screens: shared shape (US3, US4)**

- **FR-001**: Sign-in, registration, check mail, confirmation, forgot password and new password
  MUST share one card: centred in the content column, no wider than a comfortable form width, with
  a heading, one line saying what the screen is for, the form, the primary action across the card's
  width, and the other ways onward below a rule. At phone width the card takes the column's width.
- **FR-002**: Every outcome of those screens (sent, confirmed, already confirmed, expired,
  incomplete, unreachable, changed, signed in already) MUST use one outcome shape: a round mark that
  says by its drawing whether it is success, mail, information or a problem, the heading, the text,
  one primary action and secondary links. The mark is decoration; the heading says the outcome.
- **FR-003**: A failure of the form as a whole (not recognised, not confirmed, locked, too many
  requests, unreachable, session not kept) MUST appear in one message box at the top of the form,
  with a problem mark and its words, announced at once, without moving focus. Its actions (such as
  «Надіслати лист ще раз») MUST be inside the box.
- **FR-004**: A rejected field MUST show its reason directly under it, marked by a word and a mark
  as well as by colour, tied to the field so it is read with it, as 002 FR-031 requires.
- **FR-005**: Every password field on these screens MUST have a show and hide control inside the
  field's box, named «Показати пароль», whose pressed state is exposed and whose look changes with
  it; it MUST NOT take focus away from the field's position in the tab order (field, then control).
  The password MUST be hidden again whenever the form is submitted.
- **FR-006**: The password rule MUST be stated before typing as a list of the requirements the
  server states (today: at least 12 characters, any language), each with a mark that changes from
  unmet to met as the person types and a word that says which, plus the number of characters still
  needed while the length is short. The changes MUST NOT be announced on every keystroke; the list
  is read with the field.
- **FR-007**: The address field MUST be checked when the person leaves it, if it is not empty, and
  a malformed address named under it; a shown reason MUST go as soon as the field becomes valid
  while typing. A password shorter than the rule MUST be named on leaving the field only on
  registration and new password, never on sign-in.
- **FR-008**: Submitting with any rejected field MUST send nothing and move focus to the first
  rejected field.
- **FR-009**: While a request is made, the primary button MUST show the pending state 020 defines
  and the progress MUST be announced politely as today; a second activation MUST make no second
  request.

**Sign in (US3)**

- **FR-010**: Sign-in MUST hold the address, the password with its show control, «Забули пароль?»
  under the password at the card's end side, the primary «Увійти», and, below a rule, «Ще не маєте
  облікового запису?» with «Створити обліковий запис». The tab order MUST be that reading order.
- **FR-011**: A sign-in that is not recognised MUST keep the address and empty the password.
- **FR-012**: When sign-in was opened with a page to return to, the card MUST say why in one line:
  «Увійдіть, щоб продовжити.», or, when opened from the session-ended message, «Сеанс завершився.
  Увійдіть знову, щоб продовжити.».
- **FR-013**: Sign-in and registration opened by a signed-in person MUST show, in the outcome shape,
  «Ви вже увійшли» with the address, «Моя бібліотека» as primary, and «Увійти з іншою адресою»,
  which shows the form; signing in from it behaves as today (the old session is ended first).

**Register and check mail (US3)**

- **FR-014**: Registration MUST hold the address, the password with its show control and rule, and
  the primary «Створити обліковий запис», and below a rule «Уже маєте обліковий запис?» with
  «Увійти». On a wide screen, a panel beside the card MUST say in three short points what an account
  gives (listening, the place kept across devices, notes and history); at phone width it follows the
  card.
- **FR-015**: After registering, the card MUST become «Перевірте пошту» in the outcome shape with a
  mail mark: the address in bold, what to press in the letter, that the link lasts 24 hours and works
  once, «Лист не надійшов?» with a hint to look in spam and «Надіслати ще раз» (once per visit, then a
  sentence that it was sent), «Змінити адресу», which returns to the form with the address kept and
  the password empty, and «Перейти до входу». Focus MUST move to its heading.

**Confirm (US4)**

- **FR-016**: The confirmation page MUST show, in the outcome shape, one of: working (progress,
  announced politely), confirmed (success, primary «Увійти»), already confirmed (information,
  primary «Увійти»), expired or used (problem, why links stop working, address field and «Надіслати
  новий лист»), incomplete (problem, made without a request when the link lacks its parts, same
  resend), unreachable (problem, «Спробувати ще раз» repeating the same confirmation). Focus MUST
  follow the outcome to its heading, as today.
- **FR-017**: A resend from the confirmation page MUST answer the same way whether or not the
  address has an unconfirmed account (002 FR-005).

**Recover (US4)**

- **FR-018**: Forgot password MUST hold the address and «Надіслати посилання», with «Згадали
  пароль? Увійти» below a rule; its sent state MUST be «Перевірте пошту» with a mail mark, worded as
  today so as not to reveal whether the address has an account, with «Надіслати ще раз» once and
  «Повернутися до входу».
- **FR-019**: New password MUST hold one password field with its show control and rule, and
  «Встановити пароль»; its outcomes MUST be «Пароль змінено» (success, primary «Увійти», saying that
  other sessions were ended), and «Посилання більше не дійсне» (problem, primary «Надіслати нове
  посилання»), the latter also without a request when the link lacks its parts.

**Avatar panel and drawer (US1)**

- **FR-020**: The banner's avatar MUST show the person's initials by the rule in Clarifications,
  keep its current name, size and reserved slot, and stay the last stop of the banner.
- **FR-021**: The panel MUST hold, in order: the avatar again (decoration) with «Ви увійшли як» and
  the full address; «Моя бібліотека» as a primary button across the panel's width; «Історія
  прослуховування» and «Мої нотатки» as rows with icons; a rule; «Написати нам»; a rule; «Вийти» as a
  row with an icon, last, in the ordinary text colour (never the danger colour). The item for the
  page that is open MUST be marked current. The panel MUST fit within one screen at 1024 by 768.
- **FR-022**: The panel MUST keep every behaviour it has today (opening, Escape, a click elsewhere,
  tabbing out, following a link, the session ending, focus return, sign-out by a button in a form)
  and the entrance and exit of 019.
- **FR-023**: The panel MUST NOT be wider than the screen less its margins, MUST wrap the address at
  any character, and MUST scroll inside itself when the window is too short for it.
- **FR-024**: The phone drawer MUST start, under its own top row, with the account card: signed in,
  the avatar and address, «Моя бібліотека» as primary, «Історія прослуховування» and «Мої нотатки»;
  signed out, one line on what an account gives, «Увійти» as primary and «Створити обліковий запис».
  The sections follow without «Моя бібліотека», then «Написати нам» and «Повідомити про помилку»;
  signed in, «Вийти» MUST be last, at the bottom, set apart. The drawer keeps every behaviour of 011
  and 019.

**Library views (US2)**

- **FR-025**: «Моя бібліотека» MUST offer three views at their own addresses, «Книжки» (what the
  library shows today), «Історія» and «Нотатки», reached by a navigation of three links under the
  heading with the current one marked. Each view has its own document title, is personal and not
  indexed, and moves focus as the library does today on arrival.
- **FR-026**: «Історія» MUST list the signed-in person's listening history across all listed books
  of the last 90 days, newest first, under day headings, each entry naming its book (with a small
  cover), what happened in the words of 012, the time, and «на іншому пристрої» where 012 says so.
  Each entry MUST lead to its book's page at the chapter it names. It MUST show the newest 50 and
  offer «Показати ще» for the next 50.
- **FR-027**: «Нотатки» MUST list the person's notes grouped by book, the group with the most
  recently written or changed note first, each group headed by the book's title (leading to the
  book page's notes) with a small cover and the number of notes, its notes in book order showing
  the moment in 016's words and the text. Each moment MUST lead to its chapter on the book page.
  It MUST show 20 books at a time and offer «Показати ще».
- **FR-028**: Both views MUST show only the signed-in person's own entries, MUST have an empty
  state, a signed-out state (as the library's, returning to the view after sign-in), and an error
  state with «Спробувати ще раз», all in the shape of FR-038. They MUST NOT offer editing or clearing;
  that stays on the book page and in the player.

**Feedback (US5)**

- **FR-029**: The feedback form MUST present its kind as three chips in one row, «Ідея»,
  «Побажання», «Скарга», behaving as one group of choices named «Про що ви пишете?» (one tab stop,
  arrow keys move the choice), with a checked mark drawn by shape as well as colour, and under the
  group one line describing the chosen kind: «Як зробити бібліотеку кращою.», «Книжка, яку ви хочете
  тут почути.», «Щось не працює або працює не так.». The chips MUST stay in one row from 360 pixels
  wide and wrap onto two rows below that, never shrinking or truncating their words.
- **FR-030**: «Ідея» MUST send what the idea kind sends today, «Побажання» the book request and
  «Скарга» the problem report; the labels of the book request's title field MUST read «Яку книжку ви
  хочете почути?». Addresses that open the form with a kind MUST keep working.
- **FR-031**: The form MUST sit in a card as wide as a comfortable reading measure, with its
  heading, intro, chips, the kind's fields, the reply address, the privacy note and «Надіслати
  повідомлення» across the card's width on a phone.
- **FR-032**: The sent state MUST use the outcome shape with a success mark: «Дякуємо! Повідомлення
  надіслано», a sentence naming what was received for the kind («Ми отримали вашу ідею.», «Ми
  записали ваше побажання: „<назва>“.», «Ми отримали вашу скаргу й розберемося.»), the reply sentence
  of today, «Написати ще одне повідомлення» as primary and «Повернутися до каталогу».
- **FR-033**: Every behaviour of 007 MUST hold unchanged.

**Session messages (US6)**

- **FR-034**: After a sign-out that succeeded, from the panel or the drawer, the site MUST show
  «Ви вийшли з облікового запису.» with «Увійти знову» and «Сховати повідомлення», announced
  politely once.
- **FR-035**: When a request the page makes anyway (a personal read, a save, a recording address)
  finds that the session it had has ended without the person signing out, the site MUST show «Сеанс завершився. Увійдіть знову, щоб продовжити.» with «Увійти» (returning to the page
  that is open) and «Сховати повідомлення», announced politely once. Feature messages of 008, 012,
  013 and 018 stay as they are, except 008's «Сеанс завершився. Увійдіть, щоб зберігати книжки.»,
  which this message replaces (FR-036).
- **FR-036**: Both messages MUST take the place and shape of the message after closing a book (015,
  018: a toast since 018's round 2, in the site's one toast stack), MUST never stack with it, with
  each other or with the saved-book toast that says the session ended (the newest replaces the
  older), and MUST go when
  dismissed, when a link is followed or when the person signs in; focus inside a message that goes
  MUST move to the page's main heading.

**Small surfaces (US7)**

- **FR-037**: The not-found page (and a book or author not found) MUST show a large «404» as
  decoration, «<Що> не знайдено», a sentence, «До каталогу» as primary, «На головну», and
  the search suggestions it offers today («Спробуйте пошукати»).
- **FR-038**: Every empty, error and signed-out state listed in research.md MUST share one shape: a
  round mark (empty, problem or account), a short title, the existing sentence, and its actions as
  pill buttons, the retry being one. Their words stay unless research.md names a change.
- **FR-039**: An unexpected failure while rendering a page MUST show, inside the site's banner and
  footer, «Щось пішло не так», a sentence, «Оновити сторінку» as primary, «На головну», and
  «Повідомити про помилку» leading to the feedback form with «Скарга» chosen and the page recorded.
- **FR-040**: Loading states MUST be 020's: the account and feedback buttons keep 020's pending
  state, and the new history and notes views wait the way 020 makes the library wait; sheets, the player's messages and the note
  session message (013) MUST be left as 018 and 013 have them.

**Accessibility and the bar (all stories)**

- **FR-041**: Every changed screen and state MUST keep 0 critical and serious findings of the site's automated accessibility check, 0
  unchecked contrast results beyond the allowances the project already records, every target at least 44 by
  44 pixels, visible focus on every stop, and no sideways scroll at 320 pixels.
- **FR-042**: Every mark, avatar copy and decorative numeral MUST be hidden from assistive
  technology; every icon-only control MUST have a name; no accessible name may differ from the text
  drawn.
- **FR-043**: Under forced colours every checked chip, current item, met rule and message box MUST
  stay distinguishable; under reduced motion, more contrast and forced colours nothing in this
  feature moves (019).
- **FR-044**: The screens MUST match the screens on the canvas page «Акаунт і вікна (021)» at 1440,
  1024 and 390 pixels, except where this specification and the canvas disagree, where this
  specification wins and the canvas is corrected.

### Key Entities

- **Account card**: the person's own block (avatar, address, library, history, notes) shown in the
  avatar panel and at the top of the phone drawer.
- **Outcome**: the single shape of a screen's result: mark kind, heading, text, primary action,
  secondary links.
- **State**: the single shape of an empty, error or signed-out region: mark kind, title, sentence,
  actions.
- **Site message**: a short message about the session or the player, shown as a toast, one at a
  time, above the bottom of the screen (at its top while the full player is open on a wide screen).
- **History entry across books**: an event of 012 with the book it belongs to.
- **Notes of a book**: a book with the person's notes on it and the time of the newest change.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every screen and state named in this specification shows 0 critical or serious automated
  accessibility findings and 0 unchecked contrast results beyond the listed allowances, at 1440, 1024 and 390
  pixels, signed in and signed out.
- **SC-002**: A keyboard alone completes registration, confirmation, sign-in, opening the panel,
  reaching each of its items and signing out, with focus visible at every stop and never left on
  the page body.
- **SC-003**: From any page, a signed-in listener reaches their library, their history or their
  notes in 2 presses on a wide screen and 3 on a phone.
- **SC-004**: The password rule is visible before typing on every screen that sets a password, and
  the number of characters still needed is correct after every keystroke.
- **SC-005**: 100 percent of field rejections are shown next to their field and read with it; 0
  form-level failures are shown anywhere but the message box.
- **SC-006**: Nothing scrolls sideways at 320 pixels in any state of any screen in this
  specification.
- **SC-007**: The history view lists entries of every book the person listened to in the last 90
  days and 0 entries of any other account; the notes view lists every note of the person on listed
  books and none of anyone else's.
- **SC-008**: Every existing browser and API test of 002, 007, 008 and 011's drawer passes after
  only its selectors and changed wording are updated.
- **SC-009**: The owner, comparing each built screen with its canvas screen at 1440, 1024 and 390,
  finds no difference beyond those this specification records.

## Assumptions

- The password rule, link lifetimes, limits, lockout and every server answer are 002's and do not
  change; the screens read the rule from where they read it today.
- Feedback kinds, their fields and limits are 007's; only their names and presentation change.
- Motion is 019's (the panel's and drawer's entrances, chip and button transitions); pending
  buttons, skeletons and reserved places are 020's. This feature adds no motion and no loading state
  of its own.
- The message after closing a book (015, 018), a toast since 018's round 2, is the shape and place
  the session messages take.
- The listening history across books and the notes across books need the server to answer for all
  of a person's books at once, which it does not today; the plan states this gap.
- Avatars carry no picture: there is no profile and no upload.
- Out of scope: changing the address or password from inside the account, deleting the account,
  sign-in by link or by another provider, editing notes or clearing history from the library views,
  the about page, the landing page and the player.
