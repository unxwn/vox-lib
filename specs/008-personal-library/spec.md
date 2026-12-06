# Feature Specification: Personal Library

**Feature Branch**: `feature/personal-library`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Personal library, scope «save + continue listening» (owner decision,
2026-12-06). (1) A «Зберегти» toggle for a signed-in person in two places: on the book page, in the
006 hero beside the listen buttons, and in the expanded player. On the design canvas the toggle sits
in the expanded player's action row: a button with `aria-label="Зберегти в мою бібліотеку"`,
`aria-pressed`, a bookmark icon (`<path d="M6 4h12v17l-6-4-6 4z"/>`, stroke, 24 grid, stroke width
2, round caps and joins) and the visible label «Зберегти». For a signed-out visitor it behaves like
005's listen control: it explains that an account is needed and links to sign in; it is never a
disabled control. (2) A «Моя бібліотека» page, signed in only, with two sections: the saved books,
and the started but unfinished books from the 005 listening positions, most recently listened
first, each with its progress, reusing 006's derived book progress and the book card. Decide whether
finished books appear, the address, and whether it goes in the header or the avatar menu. (3) A
«Продовжити слухати» row on the home page for a signed-in person, showing their started books;
decide whether pressing one resumes from its saved position or opens the book. Signed-out visitors
see the landing page unchanged. Decide the data model, resource-shaped endpoints, ordering and
limits, empty states, what happens when a book stops being published, deleting the account, the
antiforgery renewal rule for the new writes, prerendering (per-user pages, not indexed, rendered in
the browser), and accessibility per Constitution I, including announcing the toggle state."

## Design source

The approved design is the canvas «vox-lib redesign», the same one 006 built to. It draws only one
element of this feature: the «Зберегти» toggle in the expanded player's row of actions, which 006
left out on purpose (006 FR-032). Its markup is quoted in the input above and is the reference for
the icon, the name, the visible label and the pressed state. The book page placement, the library
page and the home page section are not drawn; they are built from parts 006 already made (the book
card, the progress line, the hero's secondary pill button) so they match the canvas by construction.

Other elements in the same row of the canvas, the sleep timer and «Ще дії», stay out of this
feature: the timer is feature 009, and «Ще дії» still has nothing to hold.

## Clarifications

### Session 2026-12-06

Points the owner settled in the brief:

- Q: What is in scope? → A: «Save + continue listening»: the «Зберегти» toggle, the «Моя
  бібліотека» page with saved and started books, and a «Продовжити слухати» section on the home
  page for signed-in people. Signed-out visitors see the landing page unchanged. (answered by the
  owner)
- Q: Where does the toggle appear, and what is it? → A: In the book page's hero beside the listen
  buttons, and in the expanded player's row of actions, built as the canvas draws it: named
  «Зберегти в мою бібліотеку», exposing a pressed state, with the bookmark icon and the visible
  label «Зберегти». (answered by the owner)
- Q: What does a visitor who is not signed in get from the toggle? → A: What 005's listen control
  gives: an explanation that an account is needed, with a link to sign in. Never a disabled
  control. (answered by the owner)
- Q: How are started books shown? → A: From 005's listening positions, most recently listened
  first, each with its progress, using 006's derived book progress and the book card. (answered by
  the owner)

Points settled here with a default, because nobody could be asked in this session:

- Q: At what address does the library live, and where is it linked from? → A: `/library`, linked
  as «Моя бібліотека» from the account menu behind the avatar, above «Вийти», and from the home
  section's «Уся моя бібліотека». Not in the header's main navigation: a link that appears only
  once the session is known would move the search field and the account slot after the page
  settles, which 004 FR-008 forbids. (default chosen, not asked)
- Q: Do finished books appear in the library? → A: Not in «Продовжити слухати», and nowhere else
  unless the person saved them. No shelf of finished books: that is listening history, which 005
  kept out of scope, and saving is how a person keeps a book they finished. (default chosen, not
  asked)
- Q: Which section of the library page comes first? → A: «Продовжити слухати», then «Збережені»:
  the first is what a returning listener acts on, and it matches the home section. (default
  chosen, not asked)
- Q: Does pressing a book in «Продовжити слухати» resume it or open its page? → A: Both are
  offered, as two controls: the title opens the book page, as on every card, and a «Продовжити»
  button resumes playback in place from the saved chapter and point. The same on the library page
  and the home page. Resuming is the point of the section; opening the page stays one tab stop
  away. (default chosen, not asked)
- Q: How many books does the home section show, and where on the page? → A: At most four, one row
  of cards at desktop width, most recently listened first, after the landing page's existing
  content so nothing moves when it arrives, followed by «Уся моя бібліотека». No section, and no
  empty message, when nothing is in progress. (default chosen, not asked)
- Q: Can a book without a recording be saved? → A: Yes. Waiting for a book's audio is one of the
  main reasons to save it; its card says «Аудіо незабаром». (default chosen, not asked)
- Q: What happens to saves and positions when a book stops being published? → A: The book
  disappears from every list and the save is kept, as 005 keeps the position; both come back if
  the book is published again. (default chosen, not asked)
- Q: What happens to saved books when an account is deleted? → A: 002 built no way to delete an
  account and this feature adds none. Saves are removed with their account, and with their book,
  exactly as listening positions are, so a deletion added later needs no extra step. (default
  chosen, not asked)
- Q: When does the toggle change, and what does it show before its state is known? → A: It changes
  at once when pressed and goes back, with a spoken reason, if the change is not stored; a stored
  change is confirmed politely. A press made before the page knows the session or the saved state
  waits, then saves (or explains, for a visitor), and never removes. (default chosen, not asked)
- Q: Where exactly does the toggle go in the player? → A: Only in the expanded view, last in its row
  of actions, after the speed, settings and timer controls (009's timer has
  landed). Not on the compact bar, which 006 keeps to transport, time and speed. (default chosen,
  not asked)
- Q: Does a book that is both started and saved appear twice? → A: Yes, once in each section. Each
  section answers its own question, and hiding a saved book because it is also in progress would
  make «Збережені» look as if the save had been lost. (default chosen, not asked)
- Q: Are the library's lists paged? → A: No. A person's lists cannot be longer than the catalogue,
  which is smaller than one catalogue page; paging them joins the backlog beside the catalogue's own
  twenty-book threshold. (default chosen, not asked)
- Q: Can a book be removed from the library page itself? → A: Not in this feature. The toggle on
  the book page and in the player is the one way to change a save; a remove button on each card,
  and where focus goes when its card disappears, is a later refinement. (default chosen, not asked)
- Q: Where does focus land after signing in from the toggle's explanation? → A: Back on the same
  book page with focus where 005 puts it after sign-in (the listen control, or the title for a book
  with no recording); the toggle is the next control. Nothing is saved automatically. (default
  chosen, not asked)
- Q: Are saves kept while offline and sent later? → A: No. A save with no connection fails at once
  and says so; 005's offline queue stays for positions only. (default chosen, not asked)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Save a book for later (Priority: P1)

A signed-in person finds a book they want to come back to. In the hero of its page, beside the
listen buttons, a «Зберегти» button with a bookmark icon saves it to their library; pressing it
again removes it. The same button sits in the expanded player for the book that is playing, so a
listener who likes what they hear can keep it without leaving the player. The bookmark fills when
the book is saved, a screen reader says whether the button is pressed, and a short message confirms
the change. A visitor who is not signed in finds the same button; pressing it explains, right
there, that saving needs an account and offers to sign in or register.

**Why this priority**: Saving is the one new thing a person can do in this feature, and the
library page and the home section both have less to show without it. It is also usable on its own:
a saved book is kept on the account from the first press, whatever else ships.

**Independent Test**: Sign in, open a book, save it with the keyboard alone, reload, and confirm it
is still shown as saved; open the expanded player on a playing book and confirm the same state and
that changing it there changes the book page. Repeat with a screen reader, confirming the pressed
state and the spoken confirmation. Repeat signed out and confirm the explanation and links.

**Acceptance Scenarios**:

1. **Given** a signed-in person on the page of a published book they have not saved, **When** the
   hero renders, **Then** it shows the «Зберегти» toggle beside the listen controls, not pressed,
   with the outline bookmark, whether or not the book has a recording.
2. **Given** that toggle, **When** the person activates it, **Then** it becomes pressed at once,
   the bookmark fills, focus stays on it, and once the change is stored a polite message says
   «Додано до моєї бібліотеки».
3. **Given** a saved book, **When** the person activates its pressed toggle, **Then** it becomes
   not pressed, the bookmark empties, and a polite message says «Прибрано з моєї бібліотеки».
4. **Given** a saved book, **When** the person reloads the page or opens it on another device
   signed into the same account, **Then** the toggle is shown pressed.
5. **Given** a book loaded in the player and the player expanded, **When** the person reaches its
   row of actions, **Then** the «Зберегти» toggle for that book is there, after the speed and
   settings controls, in the same state the book page shows; changing it in either place changes
   the other at once.
6. **Given** a visitor who is not signed in, **When** they activate «Зберегти» on a book page,
   **Then** an explanation that saving needs an account opens directly after the toggle with links
   to sign in and to register, the toggle is announced as expanded, focus stays on it, and nothing
   is stored. Activating it again closes the explanation.
7. **Given** a visitor who signed in from that explanation, **When** sign-in succeeds, **Then**
   they return to the same book page, and the book is not saved until they press «Зберегти».
8. **Given** a signed-in person whose save cannot be stored (the connection is down, or the book
   has just stopped being published), **When** they activate the toggle, **Then** it returns to its
   previous state and a polite message says the change did not happen and why, in words.
9. **Given** a screen reader user, **When** they reach the toggle, **Then** they hear its name
   «Зберегти в мою бібліотеку», its role as a toggle button, and whether it is pressed, and after
   activating it they hear the new state and the confirmation, without sight.

---

### User Story 2 - My library: what I am listening to, and what I saved (Priority: P2)

A signed-in person opens the account menu in the header and follows «Моя бібліотека». The page
has two sections. «Продовжити слухати» lists the books they have started and not finished, the
most recently listened first, each card showing how much they have heard and where they stopped,
with a button that continues the book right there, from that point. «Збережені» lists the books
they saved, the most recently saved first, as the catalogue shows them. Either section says so
when it is empty and points to the catalogue.

**Why this priority**: The library is where saving pays off and where a person with several books
on the go picks one up again. It builds on the saved books of Story 1 and on the positions 005
already keeps.

**Independent Test**: With an account that has saved two books and is partway through one, open
the library from the account menu with the keyboard alone and confirm both sections, their order,
the progress and stopping chapter shown, and that continuing starts playback at the saved point.
Confirm the empty states with a fresh account, and the signed-out page with no session.

**Acceptance Scenarios**:

1. **Given** a signed-in person on any page, **When** they open the account menu, **Then** it
   holds a «Моя бібліотека» link above «Вийти», and following it opens the library page.
2. **Given** the library page, **When** it renders, **Then** its heading is «Моя бібліотека», and
   it has two sections headed «Продовжити слухати» and «Збережені», in that order.
3. **Given** a person partway through two books, **When** the page renders, **Then**
   «Продовжити слухати» lists both, the more recently listened first, each with its cover, title,
   authors, «Прослухано N%» matching what the book's own page shows, the chapter they stopped in,
   and a «Продовжити» button.
4. **Given** that list, **When** the person activates «Продовжити» on a book, **Then** playback
   of that book starts at the saved chapter and point, without leaving the page, and the button
   becomes the pause control for the playing book.
5. **Given** a person who finished a book, **When** the page renders, **Then** that book is not in
   «Продовжити слухати», and appears in «Збережені» only if they saved it.
6. **Given** a person who saved three books at different times, **When** the page renders, **Then**
   «Збережені» lists all three as book cards, the most recently saved first.
7. **Given** a book that is both started and saved, **When** the page renders, **Then** it appears
   in both sections.
8. **Given** a fresh account, **When** the page renders, **Then** each section says in words that
   it is empty and links to the catalogue.
9. **Given** a visitor who is not signed in, **When** they open the library's address, **Then** the
   page says the library needs an account and links to sign in, returning here, and to register,
   and shows no books.
10. **Given** a signed-in person on the library page, **When** they sign out, **Then** their books
    leave the screen at once and the page says what it says to a signed-out visitor.
11. **Given** a screen reader user on the library page, **When** they move by heading, **Then**
    they reach each section and each book in it by title, and every progress figure and button is
    read in words.

---

### User Story 3 - Continue listening from the home page (Priority: P3)

A signed-in person who comes back to the site lands on the home page. Below its usual content, a
«Продовжити слухати» section shows the books they are in the middle of, the most recently listened
first, with the same progress and «Продовжити» button as the library, and a link to the whole
library. One press and the book they were listening to yesterday picks up where it stopped. A
visitor who is not signed in, or a person who has not started anything, sees the home page exactly
as before.

**Why this priority**: It saves the steps from the home page to the book and its listen control,
which is the most common thing a returning listener does. It comes last because it repeats, on
the home page, what Story 2 already offers on the library page.

**Independent Test**: Signed in with two books partway, open the home page and confirm the section,
its order, its link to the library and that «Продовжити» resumes the first book at its saved point.
Signed out, and signed in with nothing started, confirm the home page is unchanged.

**Acceptance Scenarios**:

1. **Given** a signed-in person partway through at least one book, **When** the home page
   renders, **Then** after its existing content a section headed «Продовжити слухати» lists up to
   four of those books, the most recently listened first, each as in the library, followed by a
   link «Уся моя бібліотека».
2. **Given** a person partway through six books, **When** the home page renders, **Then** it shows
   the four most recently listened, and the library shows all six.
3. **Given** that section, **When** the person activates «Продовжити» on a book, **Then** playback
   starts at the saved chapter and point without leaving the home page.
4. **Given** a signed-in person with no started, unfinished book, **When** the home page renders,
   **Then** it shows no «Продовжити слухати» section and nothing in its place.
5. **Given** a visitor who is not signed in, **When** the home page renders, **Then** it is the
   same page, with the same content and the same tab stops, as before this feature.
6. **Given** the section appears a moment after the page, **When** it arrives, **Then** nothing
   already on screen moves, focus does not move, and nothing is announced on its own.

---

### Edge Cases

- **A book stops being published.** It leaves every list and the home section on the next read.
  Its saved state and listening position are kept, and both come back if it is published again.
  Pressing its toggle in the player while it is unpublished says it is no longer in the catalogue.
- **A saved book loses its recording.** It stays in «Збережені», marked «Аудіо незабаром» as on
  its card in the catalogue, and leaves «Продовжити слухати», as 005 stops offering positions in a
  book with nothing to play.
- **A book or a chapter is removed outright.** Its saves and positions go with it; nothing points
  at it afterwards.
- **The account is removed.** Its saved books go with it. No screen removes an account today
  (002), so this is about the data, not a flow.
- **Saving an already saved book**, from a second tab or device, changes nothing, including when
  it was saved. **Removing a book that is not saved** is not an error.
- **Rapid presses on the toggle.** The book ends in the state of the last press, whatever order
  the stored changes complete in; one confirmation is spoken for the final state, not one per press.
- **Pressing before the state is known.** On a page that has not yet learned whether the person is
  signed in, or whether the book is saved, pressing «Зберегти» waits and then acts on the answer:
  the explanation for a visitor, a save for a signed-in person. It never removes a book whose
  state was not yet shown.
- **The same book in the hero and the player.** Both toggles show one state and change together.
- **The session ends while a page is open.** A press that finds the session over returns the toggle
  to its state, says the session has ended, and from then on the toggle explains that an account is
  needed, as for any signed-out visitor; the library and home section leave the screen when the
  page learns the session has ended.
- **A different person signs in on the same tab.** Nothing of the previous person's library, saved
  states or started books is shown to them, even for a moment.
- **The book in the list is the one loaded in the player.** Its «Продовжити» button pauses and
  resumes the player instead, and its progress follows the player, as the book page does (005
  FR-040, 006 FR-017).
- **Finishing a book while its card is on screen.** The card stays until the page is read again,
  shows it as heard to the end and offers to start it again from the beginning; it is gone from
  «Продовжити слухати» the next time the page is opened.
- **Positions saved offline and not yet sent** (005's queue). The lists show what the server has
  when they are read; a queued position joins them on a later read.
- **A position in a chapter the book no longer has.** That book is not listed as started, the
  same rule 006 applies to the hero's progress.
- **Many books.** Both lists show every book that belongs in them. A person's library cannot hold
  more books than the catalogue, which is smaller than one catalogue page today.
- **Narrow screens and zoom.** At 320 pixels and at 400% zoom the toggle, the cards and the
  «Продовжити» buttons fit without horizontal scrolling and keep touch-sized targets.
- **Forced colours and increased contrast.** The pressed and not pressed bookmark stay
  distinguishable, by shape and by the button's outline, not by colour.

## Requirements *(mandatory)*

### Functional Requirements

**Saving (P1)**

- **FR-001**: A signed-in person MUST be able to save any published book to their library, and to
  remove it again, from a toggle in the book page's hero beside the listen controls, whether or not
  the book has a recording.
- **FR-002**: While a book is loaded in the player, the expanded player MUST offer the same toggle
  for that book, last in its row of actions, after the speed and player settings controls. The
  compact player bar MUST NOT carry it. This reverses 006 FR-032 for this one element; the sleep
  timer and «Ще дії» stay excluded.
- **FR-003**: The toggle MUST be one native control with the bookmark icon from the canvas and the
  visible label «Зберегти». Its accessible name MUST be «Зберегти в мою бібліотеку», and its state
  MUST be exposed as pressed when the book is saved and not pressed when it is not. The visible
  label and the name MUST NOT change with the state. The saved state MUST also be visible as a
  filled bookmark, so it never depends on colour alone.
- **FR-004**: Activating the toggle MUST change its shown state at once, MUST NOT move focus, and
  once the change is stored MUST announce politely «Додано до моєї бібліотеки» or «Прибрано з моєї
  бібліотеки».
- **FR-005**: When a change cannot be stored, the toggle MUST return to the state it had and MUST
  announce politely, in words, that the book was not saved (or not removed) and why: no connection,
  the book is no longer in the catalogue, or the session has ended.
- **FR-006**: Every toggle on screen for the same book MUST show the same state, and a change made
  through one MUST show in the others at once.
- **FR-007**: However quickly the toggle is pressed, the stored state MUST end as the last press
  left it, and only the final state MUST be confirmed aloud.
- **FR-008**: A visitor who is not signed in MUST be offered the same enabled toggle. For them it
  MUST act as a disclosure, as 005 FR-008 defines for the listen control: activating it opens,
  directly after it, an explanation that saving needs an account, with links to sign in and to
  register; exposes its expanded state; leaves focus on it; stores nothing; and closes on a second
  activation. It MUST NOT be rendered disabled.
- **FR-009**: Signing in from that explanation MUST return the person to the page they came from.
  Nothing MUST be saved on their behalf as a result of signing in.
- **FR-010**: While the page does not yet know whether the person is signed in, or whether the book
  is saved, activating the toggle MUST wait for the answer and then act as if it had been known: a
  visitor gets the explanation, and a signed-in person gets the book saved. Such a press MUST NOT
  remove a book.

**Library page (P2)**

- **FR-011**: The library MUST have its own page, «Моя бібліотека», at the address `/library`,
  reachable by a signed-in person from a «Моя бібліотека» link in the account menu in the header,
  above «Вийти», on every page. The header's main navigation MUST NOT change with the session.
- **FR-012**: The page MUST hold two sections, each with its own heading: «Продовжити слухати»,
  the books the person has started and not finished, first; and «Збережені», the books they saved,
  second.
- **FR-013**: «Продовжити слухати» MUST list every published book with a recording in which the
  person has a saved position that is not finished, most recently listened first. Each MUST be
  shown as the book card the catalogue uses, with how much has been heard («Прослухано N%», the
  same figure the book's own page shows for the same position) and the chapter they stopped in.
  The card's title MUST still open the book page, as on every card.
- **FR-014**: Each book in «Продовжити слухати» MUST offer a «Продовжити» control that starts
  playback at the saved chapter and point without leaving the page, and whose accessible name
  begins with its visible text and then says the book, the chapter and the point in words. While
  that book is loaded in the player, the control MUST pause and resume the player, and the
  progress MUST follow the player's position (005 FR-040, 006 FR-017).
- **FR-015**: «Збережені» MUST list every published book the person saved, most recently saved
  first, as the book card the catalogue uses, availability mark included.
- **FR-016**: A book that is both started and saved MUST appear in both sections.
- **FR-017**: A finished book MUST NOT appear in «Продовжити слухати», and MUST appear elsewhere in
  the library only in «Збережені», when the person saved it. There is no list of finished books.
- **FR-018**: Each section MUST say in words when it has no books, and offer a link to the
  catalogue.
- **FR-019**: A visitor who is not signed in MUST be told on that page that the library needs an
  account, with a link to sign in that returns them to the library and a link to register, and
  MUST be shown no books.
- **FR-020**: While the page is being read, it MUST show the site's loading state; when it cannot
  be read, the site's error state with a way to try again.
- **FR-021**: The page MUST NOT be generated ahead of time and MUST be marked as not to be indexed.
- **FR-022**: A person MUST only ever see their own saved books and started books. Nothing about a
  person's library MUST be shown to, or be derivable by, anyone else.

**Home page (P3)**

- **FR-023**: For a signed-in person with at least one book that FR-013 would list, the home page
  MUST show a section headed «Продовжити слухати» with at most four of those books, the most
  recently listened first, each shown and acting as in FR-013 and FR-014, followed by a link
  «Уся моя бібліотека» to the library page. Its «Продовжити» control MUST resume playback in place,
  on the home page, and the card's title MUST open the book page.
- **FR-024**: A signed-in person with no such book MUST see the home page without the section and
  without anything in its place. A visitor who is not signed in MUST see the home page exactly as
  before this feature: the same content, the same document and the same tab stops.
- **FR-025**: The section MUST be placed after the home page's existing content, so that nothing
  already on screen moves when it arrives, and its arrival MUST NOT move focus or be announced.

**Lifecycle**

- **FR-026**: A book that stops being published MUST disappear from every list of this feature,
  while the person's saved state and position for it are kept, so it reappears if the book is
  published again.
- **FR-027**: A saved book whose recording is withdrawn MUST stay in «Збережені», shown as not yet
  listenable, and MUST leave «Продовжити слухати».
- **FR-028**: Removing an account MUST remove its saved books, and removing a book MUST remove every
  save of it.
- **FR-029**: Saving a book that is already saved MUST keep the time it was first saved. Removing a
  book that is not saved MUST succeed and change nothing.
- **FR-030**: Signing out MUST remove the person's saved states, library and home section from the
  screen at once, and a person who signs in afterwards on the same tab MUST never be shown the
  previous person's.

**Accessibility**

- **FR-031**: Every new control MUST be a native control with a visible label or an accessible name
  that begins with its visible text, operable by keyboard alone, and MUST meet the site's existing
  contrast, target size, reduced motion, forced colours, increased contrast, 320 pixel width and
  400% zoom obligations.
- **FR-032**: On the library page and in the home section, each book MUST be an item of a list
  with its title as a heading under the section's heading, so a screen reader user can move
  between sections and books by heading, as on the catalogue.
- **FR-033**: Nothing in this feature MUST announce itself except the toggle's confirmations and
  failures; lists arriving, progress changing and sections appearing MUST be silent.
- **FR-034**: All new interface text MUST be in Ukrainian.

### Key Entities

- **Saved book**: one person's decision to keep one book in their library. Belongs to one account
  and one book, at most one per pair, and records when it was saved. Private to the account.
- **Listening position** (existing, 005): one per person per book; the chapter, the point, whether
  the book is finished, and when it was reached. This feature reads it; it does not change it.
- **Book in progress**: derived, not stored. A published book with a recording, together with the
  person's unfinished position in it and the progress 006 derives from that position.
- **Book card** (existing, 006): one book as the lists show it. Reused here unchanged, with the
  progress and the «Продовжити» control added below it on the cards of books in progress.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A signed-in person saves a book with one activation after reaching the toggle, and in
  100% of attempts the book is in «Збережені» the next time the library is opened, on that device
  and on any other device signed into the same account.
- **SC-002**: From the home page, a signed-in person resumes their most recently listened book with
  one activation after reaching its «Продовжити» control, and playback starts within 30 seconds of
  the point where they stopped, as 005 SC-008 requires of the book page.
- **SC-003**: For every book in «Продовжити слухати», the percentage shown equals the one its own
  book page shows for the same saved position.
- **SC-004**: The existing automated accessibility checks report zero critical and zero serious
  violations and zero undecided colour contrast results on the library page (signed out, empty, and
  with books in both sections), on the home page with the section, and on the book page and the
  expanded player with the toggle in both states.
- **SC-005**: In the manual screen reader pass, a person using VoiceOver on iOS and TalkBack on
  Android can tell, without sight, whether a book is saved, change it, and hear the result, in
  every attempt.
- **SC-006**: For a visitor who is not signed in, the home page's document and its sequence of tab
  stops are identical before and after this feature.
- **SC-007**: In 100% of requests, one account's saved books and books in progress are never
  returned to another account or to a visitor who is not signed in.
- **SC-008**: After a saved and started book is unpublished, it appears in none of that person's
  lists on the next page load, and after it is published again it reappears in both, still saved
  and at the same position.

## Assumptions

- **The library is a list of books, not of copies or shelves.** A book is saved or not; there are
  no named collections, no ordering by hand, and no notes.
- **Saving needs no recording.** A book whose audio is still coming can be saved, which is one of
  the main reasons to save it.
- **Saved states are not kept offline.** A save made with no connection fails and says so; 005's
  offline queue is for positions, which change constantly while listening, and a save is one press
  the person can repeat.
- **«Продовжити слухати» reads 005's positions as they are.** One position per book means a person
  who skipped around sees the simplification 006 already accepted for progress.
- **The library is read when its page opens.** While open it neither reorders nor gains or loses
  books, apart from the book loaded in the player, whose card follows the player. Saving or removing
  a book from the player while the library page is open shows in «Збережені» the next time the
  page is opened; the toggles themselves always agree at once (FR-006).
- **Account removal has no screen.** 002 built none and this feature adds none; FR-028 makes sure
  the data goes with the account when a way to remove one arrives.
- **Personal pages are never prerendered**, as 002 decided for the account screens: whether a
  person is signed in is learned after the page loads.
- 009 (sleep timer) has merged: its timer is in the same row of the expanded player, and
  «Зберегти» goes after it, reusing the row's `.player__pill` look. 007 (feedback form) is on a
  parallel branch and shares nothing with this feature but the migration order.

## Out of Scope

- A shelf of finished books, listening history and statistics.
- Removing a book from the library page itself, sorting or filtering the library, and paging it.
- Named collections, sharing a library, public lists, and any count of how many people saved a book.
- Bookmarks or notes inside a book.
- Saving while offline.
- A screen to remove an account.
- Recommendations drawn from the library (V4 in `docs/ARCHITECTURE.md`).
