# Feature Specification: Feedback Form

**Feature Branch**: `feature/feedback-form`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "A feedback form, so visitors can send an idea or suggestion, a
request for a book («хочу цю книжку»: title and author, optional), or a bug report. Every message
is stored and also emailed to a recipient address taken from configuration; in development the
email goes to the local mailbox. A mail failure must not lose the message; plan how an unsent
email is retried or flagged. Anyone may send, signed in or not. A reply address is optional; for a
signed-in person, offer their account address. Anti-spam: a hidden field that automated senders
fill in, plus a rate limit; the site already limits account requests per client and this feature
decides whether to share that limit. Decide the page address, where it is linked from (the footer
for sure, probably the search empty state and a bug link), the fields and their limits, the
Ukrainian validation messages, the success state, accessibility per Constitution I (labels,
announced errors, focus), protection against forged submissions for anonymous senders as the
account forms have it, what is stored and for how long (the reply address is personal data),
exclusion from search indexes, and how the owner reads messages (email for now, no administrative
screen unless justified)."

## Clarifications

### Session 2026-12-06

The first three points were answered by the owner on 2026-12-06. Nobody was available to answer
questions in the clarify run, so every other point was settled with a default and is marked as
such for the owner to review.

- Q: How does a message reach the owner, and what happens when mail fails? → A: Every message is
  stored and also emailed to one recipient address taken from configuration; in development the
  email goes to the local development mailbox. A mail failure must not lose the message: the
  stored copy stands, the email is retried, and a message that cannot be delivered is flagged.
  (answered by the owner)
- Q: Who may send, and is a reply address required? → A: Anyone, signed in or not. A reply
  address is optional; a signed-in person is offered their account address. (answered by the
  owner)
- Q: How is automated junk kept out? → A: A hidden field that automated senders fill in, plus a
  rate limit. (answered by the owner)
- Q: How is a signed-in person offered their account address? → A: It is filled into the reply
  field, with a hint saying it is their account address and can be changed or cleared; nothing
  about the account is stored with the message, only the address the person leaves there
  (FR-009, FR-021). A separate opt-in choice was rejected: it adds a control and a decision to a
  short form, and the owner already holds the account address, so filling it in discloses
  nothing new. (default chosen, not asked)
- Q: How long are messages kept? → A: 90 days from receipt, delivered or not, then deleted with
  the reply address (FR-022). Long enough to read an undelivered message from storage and to
  answer a reply thread; short enough that a reply address is not held as a mailing list.
  (default chosen, not asked)
- Q: What is the rate limit, and does it share the account screens' limit? → A: A separate limit
  of 10 messages per network address per hour (FR-027). Shared with the account limit (100
  requests per 15 minutes), one would starve the other: a person locked out of signing in could
  not report it, and a junk sender could spend a classroom's sign-in budget. Ten an hour lets a
  shared school or library connection send several real messages and caps one address's junk at
  240 a day, which the hidden field mostly stops anyway. (default chosen, not asked)
- Q: What is the page's address and heading, and is it in the header? → A: `/feedback`, headed
  «Напишіть нам». It is not added to the header navigation, whose three links 004 and 006 fixed,
  and it carries no breadcrumb trail, as the account screens carry none: it is a task, not a place
  in the catalogue. (default chosen, not asked)
- Q: Where is the form linked from? → A: The footer of every page («Написати нам», and
  «Повідомити про помилку» naming the current page), and a search with no results («Не знайшли
  потрібну книжку? Попросіть її додати», with the term as the title) (FR-030, FR-031). Not the
  header, the book page or the not-found page in this feature. (default chosen, not asked)
- Q: In a book request, which of title and author is optional? → A: The title is required and the
  author is optional; a free comment is optional too. A request with neither title nor author
  tells the owner nothing, and many people remember a title but not its author.
  (default chosen, not asked)
- Q: What are the field limits? → A: Message, comment or description 4000 characters; title 300;
  author 300; page 500; reply address 254 (FR-004). 300 characters holds any real title or
  name, the address limit matches the account forms, and 4000 characters is several minutes of
  speech, ample for a bug report. Over-long text is refused, never cut off,
  because a screen reader user would not notice a silent cut. (default chosen, not asked)
- Q: Which kind is chosen when the page opens? → A: «Ідея чи пропозиція», unless the link that
  opened the page names a kind (FR-002, FR-032). An empty choice would add a refusal to the most
  common path. (default chosen, not asked)
- Q: What happens to a submission that fills the hidden field? → A: It gets the same answer as an
  accepted message and is neither kept nor emailed; the log records only that one was dropped
  (FR-026). Telling it apart would teach the sender to leave the field empty.
  (default chosen, not asked)
- Q: How often is a failed email retried, and when is it flagged? → A: Once at once, then after 5
  minutes, 30 minutes, 2 hours, 6 hours and 24 hours, about 32 hours in all; after the sixth
  failed attempt the message is marked undelivered and an error is logged (FR-017, FR-018). Mail
  is what failed, so the flag is the log and the stored state rather than another email.
  (default chosen, not asked)
- Q: How does the owner read messages? → A: In their mailbox only; no administrative screen in
  this feature (Assumptions). Undelivered messages are read from storage with the query the
  quickstart gives. (default chosen, not asked)
- Q: Does the visitor get an email confirming their message? → A: No (FR-020). The confirmation on
  the page is the acknowledgement; mailing an address any anonymous visitor can type would make
  the site a relay for mail to strangers. (default chosen, not asked)
- Q: Where does focus go? → A: To the page heading on arrival by a link; to the first failing field
  when a submission is refused; to the confirmation heading on success; nowhere on a failure not
  tied to a field, which is announced instead (FR-033, FR-035, FR-036). Choosing a kind never
  moves focus. (default chosen, not asked)
- Q: What does the confirmation say? → A: The heading «Дякуємо! Повідомлення надіслано», then
  either the reply address it may be answered at or that without an address no reply is
  possible, then «Написати ще одне повідомлення» and «Повернутися до каталогу» (FR-011). It never
  promises a reply or that a requested book will be added. (default chosen, not asked)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Send a message and know it arrived (Priority: P1)

A visitor has something to say: an idea for the library, a book they wish it had, or something
that did not work. From the link at the foot of any page they open a page that asks what they are
writing about, offers the three kinds, and shows only the fields that kind needs. They write, may
leave an address for a reply, and send. The page replaces the form with a confirmation that the
message was received and says whether a reply is possible. The owner of the library receives the
message by email a moment later, with the kind in the subject, every field laid out, and a reply
in their mail client addressed to the visitor when the visitor left an address. Nobody needs an
account for any of this.

**Why this priority**: It is the feature. Today a visitor who finds a broken page, wants a book or
has an idea has no way at all to say so, and the owner learns nothing from the people the library
is for. This story alone is a working channel in both directions.

**Independent Test**: Signed out, follow «Написати нам» from the footer with the keyboard alone,
send one message of each kind, and confirm each confirmation is announced and each message
arrives in the development mailbox with the right subject, fields and reply address. Submit an
empty form and an over-long message and confirm each error is announced at its field. Repeat with
a screen reader.

**Acceptance Scenarios**:

1. **Given** any page of the site, **When** a visitor follows «Написати нам» in the footer,
   **Then** the feedback page opens with focus on its heading, and the first Tab reaches the
   choice of what the message is about.
2. **Given** the feedback page opened without a kind in its address, **When** it loads, **Then**
   «Ідея чи пропозиція» is chosen and the fields for an idea are shown.
3. **Given** the visitor chooses «Хочу цю книжку», **When** the choice changes, **Then** fields
   for the book's title (required) and author (optional) appear after the choice, the message
   becomes an optional comment, focus stays on the choice, and nothing is announced except the
   choice itself.
4. **Given** the visitor chooses «Повідомити про помилку», **When** the choice changes, **Then**
   the message field asks what happened and an optional field for the page where it happened
   appears.
5. **Given** a filled form of any kind, **When** the visitor sends it, **Then** the form is
   replaced by a confirmation whose heading receives focus, which says the message was received
   and either that a reply may come to the address they gave or that without an address no reply
   is possible, and which offers to write another message and to return to the catalogue.
6. **Given** a message has been accepted, **When** the owner checks the mailbox named in the
   site's configuration, **Then** one email is there whose subject names the kind (and the book's
   title for a request), whose body lists every field the visitor filled and when the message was
   received, and to which a reply in an ordinary mail client is addressed to the visitor's reply
   address when one was given.
7. **Given** the visitor sends with a required field empty, with a field over its limit, or with
   a reply address that is not an address, **When** the form is refused, **Then** each failure is
   shown next to its field in Ukrainian and tied to it, the field is marked invalid, focus moves
   to the first invalid field, and everything typed stays in the form.
8. **Given** the connection drops or the site cannot take the message, **When** the visitor sends,
   **Then** they are told in Ukrainian that it was not sent and to try again, the announcement does
   not move focus, and everything typed stays in the form.
9. **Given** the visitor activates send twice in quick succession, **When** the message is
   accepted, **Then** exactly one message is kept and exactly one email is sent.
10. **Given** a signed-in person or an anonymous visitor, **When** either sends a message, **Then**
    both are accepted in the same way; being signed in is never required.
11. **Given** a person using only a screen reader and keyboard, **When** they do everything in
    scenarios 1 to 9, **Then** every field and the choice of kind announce their name, whether
    they are required, and any error, and no step needs sight or a pointing device.

---

### User Story 2 - Automated junk does not reach the owner (Priority: P2)

A form that anyone can send without an account will be found by scripts that post advertising
into every form they meet, and by someone who wants to bury the owner's inbox. The form carries a
field that people never see or reach and that such scripts fill in; a submission with it filled is
answered exactly like a real one and then dropped. One network address can send only a limited
number of messages in an hour; past that it is told, in Ukrainian, when it can send again. Neither
defence asks a person to solve a puzzle, and neither makes the account screens harder to use.

**Why this priority**: Without it the channel US1 opens fills with junk within weeks and the owner
stops reading it, which is the same as not having it. It follows US1 because it protects something
that has to exist first.

**Independent Test**: Post a message with the hidden field filled and confirm the answer matches a
real acceptance while nothing is kept and no email is sent. Send messages from one address past
the hourly limit and confirm the refusal and its wording, then confirm signing in from the same
address still works. With a screen reader and the keyboard, confirm the hidden field is never
reached or announced.

**Acceptance Scenarios**:

1. **Given** a submission whose hidden field is filled, **When** it arrives, **Then** the answer is
   indistinguishable from an accepted message, nothing is kept, no email is sent, and the system
   records only that a submission was dropped, without its content.
2. **Given** a person using a screen reader, the keyboard, or both, **When** they move through the
   whole form in any reading or navigation mode, **Then** they never reach and never hear the
   hidden field.
3. **Given** one network address has sent the hourly number of messages, **When** it sends
   another within the hour, **Then** it is refused with a Ukrainian message saying in how many
   minutes it can send again, and everything typed stays in the form.
4. **Given** one network address has used up its hourly messages, **When** a person at that address
   signs in, registers or recovers a password, **Then** those work as before; and when an address
   has used up its account requests, sending a message still works.
5. **Given** any visitor, **When** they send a message, **Then** they are never asked to solve a
   visual, audio or text puzzle to prove they are a person.

---

### User Story 3 - No message is ever lost, and none is kept for ever (Priority: P3)

The owner's mail provider has a bad hour. A visitor sends a message in that hour and sees the
confirmation, because the message was kept before any email was attempted. The site tries the
email again on its own, at growing intervals, and it reaches the owner once mail works again. If
mail stays broken for more than a day, the message is marked undelivered and the system logs an
error naming it, so the owner can read it from the stored copy. Whatever happens to its email,
every kept message, reply address included, is deleted 90 days after it arrived, and the form says
so before anyone sends.

**Why this priority**: The owner asked that a mail failure must not lose a message, and US1 already
keeps every message before mailing it, so nothing is lost even without this story. What this story
adds is that the message still arrives, and that a person's address is not kept longer than it is
needed. It is last among the delivery stories because US1 and US2 are what a visitor meets.

**Independent Test**: With mail delivery broken, send a message, see the confirmation, and confirm
the message is kept and marked as not yet delivered. Restore mail, let the next attempt run, and
confirm exactly one email arrives. Keep mail broken through every attempt and confirm the message
is marked undelivered and an error is logged. Confirm a message received more than 90 days ago is
gone.

**Acceptance Scenarios**:

1. **Given** mail delivery is failing, **When** a visitor sends a message, **Then** they see the
   same confirmation as when it works, and the message is kept and marked as not yet delivered.
2. **Given** a kept message whose email failed, **When** mail delivery works again, **Then** the
   email reaches the owner at the next scheduled attempt and the message is marked delivered.
3. **Given** a message whose email has been sent, **When** later attempts run, **Then** it is never
   sent again.
4. **Given** a message whose email has failed at every scheduled attempt, **When** the last attempt
   fails, **Then** the message is marked undelivered, an error naming the message (but not its
   content or reply address) is logged, and it stays readable in storage until its retention ends.
5. **Given** no recipient address is configured, **When** messages arrive, **Then** they are kept
   and not attempted, a warning is logged, and once an address is configured they are delivered.
6. **Given** a kept message, delivered or not, **When** 90 days have passed since it was received,
   **Then** it is deleted, reply address and all.
7. **Given** the feedback page, **When** a visitor reads it before sending, **Then** it states how
   long messages are kept and that the reply address is used only to reply.

---

### User Story 4 - Ask from where the need arises (Priority: P4)

A visitor searches for a book the library does not have. Below «нічого не знайдено» the results
offer to ask for it, and following that opens the form as a book request with the title already
filled from what they searched for. A visitor who meets a broken page follows «Повідомити про
помилку» in the footer, and the form opens as a bug report with that page already named. A
signed-in person finds their account address already in the reply field, says so, and can change
or clear it.

**Why this priority**: US1 works without any of this, and a visitor can always reach the form from
the footer. These shortcuts make the request arrive with the facts the owner needs, at the moment
the visitor has them, and save a screen reader user retyping what the site already knows.

**Independent Test**: Search for a term with no results, follow the offer, and confirm the form is
a book request titled with the term. From a book page follow «Повідомити про помилку» and confirm
the page field names that book's address. Sign in, open the form and confirm the reply field holds
the account address with a note saying so; clear it, send, and confirm the email has no reply
address.

**Acceptance Scenarios**:

1. **Given** a search with no results, **When** the visitor reads the empty result, **Then** after
   the existing suggestions it offers «Не знайшли потрібну книжку? Попросіть її додати», and
   following it opens the form as «Хочу цю книжку» with the title filled with the search term.
2. **Given** any page, **When** the visitor follows «Повідомити про помилку» in the footer, **Then**
   the form opens as a bug report with the page field filled with the address of the page they
   came from.
3. **Given** an address for the form that names an unknown kind, or a page that is not on this
   site, **When** it opens, **Then** the unknown parts are ignored and the form opens as it would
   without them.
4. **Given** a signed-in person, **When** the form opens, **Then** the reply address holds their
   account address, a hint says it is their account address and can be changed or cleared, and
   whatever they leave there is what is sent.
5. **Given** a signed-in person who has already typed or cleared the reply address, **When** the
   session is read after they did so, **Then** what they typed is never replaced.
6. **Given** a signed-in person sends a message, **When** it is kept, **Then** nothing links it to
   their account; only the reply address they chose to leave identifies them.

---

### Edge Cases

- **The person signs in or out in another tab while the form is open.** The proof that the request
  comes from the site belongs to who was signed in when it was issued; a stale one is renewed and
  the message sent without the person seeing any of it.
- **The session ends while a signed-in person is typing.** Sending does not need a session, so the
  message is accepted; the reply address is whatever is in the field.
- **A long message is pasted.** Nothing is cut off on the way in. A message over the limit is
  refused with the limit and its current length, so the person can shorten it themselves.
- **A line break is pasted into the title, author, page or reply address.** These fields are one
  line; the line break is refused with a message rather than silently joined.
- **The text contains markup, a link, or something that looks like a mail header.** It reaches the
  owner exactly as typed, as text; it cannot add a recipient, change the subject, or format the
  email.
- **A browser's autofill fills the hidden field.** The field has a name and purpose no autofill
  recognises and says, to anyone who somehow reaches it, to leave it empty. If it is filled anyway,
  the message is dropped as junk; that risk is accepted and the dropped submission is counted in
  the log.
- **Many people share one network address** (a school, a library, a mobile carrier). The hourly
  limit is high enough for a classroom to send a few messages each hour and low enough that an
  inbox cannot be flooded from one address.
- **Junk from many addresses at once.** The hourly limit is per address and does not stop it; the
  hidden field does most of the work. A site-wide ceiling or a puzzle is out of scope (see
  Assumptions).
- **The same message is sent twice on purpose.** Both are kept and both are mailed; there is no
  attempt to recognise duplicates.
- **The page is opened with a title, author or page longer than its limit in its address.** The
  value is filled in as given and the usual limit message appears if it is sent unchanged.
- **The owner's mailbox refuses the message** (too large, rejected as spam). That is a failed
  attempt like any other and is retried; a refusal at every attempt ends as undelivered.
- **Email is sent but the site fails before recording it.** The email may be sent a second time on
  the next attempt. A duplicate in the owner's inbox is accepted; a lost message is not.
- **JavaScript is unavailable.** The form needs the page's scripts to send, as the account screens
  do; without them the page offers no way to send. Stated, not solved, in this feature.
- **Narrow screens and zoom.** At 320 pixels wide and at 400% zoom every field and the choice of
  kind fit without horizontal scrolling, and every control keeps the site's touch target size.

## Requirements *(mandatory)*

### Functional Requirements

**The form**

- **FR-001**: The site MUST offer a feedback page at `/feedback`, open to everyone whether signed in
  or not, on which a visitor can send one of three kinds of message: an idea or suggestion
  («Ідея чи пропозиція»), a request for a book («Хочу цю книжку»), or a report that something does
  not work («Повідомити про помилку»).
- **FR-002**: The kind MUST be chosen from one named group of three options, with «Ідея чи
  пропозиція» chosen when the page's address names no kind.
- **FR-003**: Each kind MUST show only its own fields, as follows, with every field's label stating
  whether it is optional:

  | Kind                     | Fields                                                       |
  | ------------------------ | ------------------------------------------------------------ |
  | «Ідея чи пропозиція»     | message (required)                                           |
  | «Хочу цю книжку»         | book title (required), author (optional), comment (optional) |
  | «Повідомити про помилку» | what happened (required), page where it happened (optional)  |
  | every kind               | reply address (optional)                                     |

- **FR-004**: The limits MUST be 4000 characters for a message, comment or description of what
  happened, 300 for a book title, 300 for an author, 500 for a page, and 254 for a reply address,
  counted the same way on the page and on receipt. Text over a limit MUST NOT be cut off; it MUST be
  refused with a message stating the limit.
- **FR-005**: Book title, author, page and reply address MUST be single lines. Spaces at either end
  of any field MUST be ignored, and a field holding only spaces MUST count as empty.
- **FR-006**: A reply address, when given, MUST look like an email address, judged and worded as the
  account forms judge and word it.
- **FR-007**: Every refusal of a field MUST use the Ukrainian wording fixed in the design contract,
  and the same wording MUST be given whether the page or the receiving side found the problem.
- **FR-008**: Fields that do not belong to the chosen kind MUST be neither shown nor sent. Changing
  the kind MUST keep what was typed in the fields the kinds share, and in any field the visitor
  returns to before sending.
- **FR-009**: For a signed-in person the reply field MUST be filled with their account address,
  with a hint saying it is their account address and may be changed or cleared, and MUST NOT be
  overwritten once the person has typed in or cleared the
  field.
- **FR-010**: While a message is being sent, the send control MUST NOT send it again; one message
  typed MUST become at most one message kept.
- **FR-011**: When a message is accepted, the form MUST be replaced by a confirmation that says it
  was received, says whether a reply is possible (naming the reply address when given), and offers
  to write another message and to return to the catalogue.
- **FR-012**: When a message is not accepted for any reason other than a field, the person MUST be
  told in Ukrainian why and what to do, and everything typed MUST stay in the form.
- **FR-013**: A message MUST be accepted, and the confirmation shown, as soon as it is safely kept,
  whether or not its email has been sent.

**Delivery to the owner**

- **FR-014**: Every accepted message MUST be kept, and MUST be emailed to one recipient address set
  in the site's configuration rather than written into the product. In development that address
  MUST lead to the local development mailbox and never to a real one.
- **FR-015**: The email MUST carry the kind, when the message was received, every field the visitor
  filled, and the reply address or a statement that none was given. Its subject MUST name the
  site, the kind, and for a book request the title. A reply from an ordinary mail client MUST be
  addressed to the visitor's reply address when one was given.
- **FR-016**: Everything the visitor typed MUST reach the owner exactly as typed and only as text:
  it MUST NOT add recipients, alter the subject beyond the title it supplies, or be rendered as
  formatting or as links the visitor did not type.
- **FR-017**: When an email cannot be sent, the message MUST stay kept and sending MUST be retried
  automatically at growing intervals for at least 24 hours. A message whose email has been sent
  MUST NOT be sent again by a later attempt.
- **FR-018**: A message whose email has failed at every scheduled attempt MUST be marked undelivered
  and reported as an error in the system's log by an identifier that reveals neither its content nor
  its reply address, and MUST remain readable from storage until its retention ends.
- **FR-019**: When no recipient address is configured, messages MUST still be accepted and kept, no
  attempt MUST be made or counted, a warning MUST be logged, and they MUST be delivered once an
  address is configured and the site has restarted to read it, if still within retention.
- **FR-020**: The site MUST NOT send any email to a visitor's reply address. Replies are the owner's,
  from their own mailbox.

**Privacy**

- **FR-021**: A kept message MUST consist of its kind, the fields of that kind, the reply address if
  one was given, when it was received, and the state of its email. It MUST NOT record the sender's
  account, network address or browser.
- **FR-022**: Every kept message MUST be deleted, reply address included, 90 days after it was
  received, whether or not its email was delivered.
- **FR-023**: Before sending, the page MUST state how long messages are kept and that the reply
  address is used only to reply.
- **FR-024**: Nothing a visitor sends MUST ever be shown to anyone else on the site or included in
  any response the site gives to anyone.
- **FR-025**: The feedback page MUST be kept out of search engine indexes and out of the sitemap, and
  the site's answers to a submission MUST be neither indexed nor cached.

**Junk and forgery**

- **FR-026**: The form MUST contain one field that people never see, never reach by keyboard and
  never hear from a screen reader in any mode, and which tells anyone who reaches it to leave it
  empty. A submission with that field filled MUST receive the same answer as an accepted message
  and MUST be neither kept nor emailed; only the fact that one was dropped MUST be logged.
- **FR-027**: Each network address MUST be limited to 10 messages per hour. A refused submission MUST be told in Ukrainian how many minutes until it can send
  again. This limit and the account screens' limit MUST be counted separately, so that reaching
  one never refuses the other.
- **FR-028**: Sending MUST NOT require solving any visual, audio or text puzzle.
- **FR-029**: Every submission MUST prove it was made from the site's own page, signed in or not, as
  the account forms do; a proof made stale by signing in or out elsewhere MUST be renewed and the
  submission retried once without the person's involvement.

**Ways in**

- **FR-030**: The footer of every page MUST link «Написати нам» to the feedback page, and «Повідомити
  про помилку» to the feedback page as a bug report naming the page the link was followed from.
- **FR-031**: A search with no results MUST offer «Не знайшли потрібну книжку? Попросіть її додати»,
  opening the feedback page as a book request with the title filled with the search term.
- **FR-032**: The feedback page's address MUST be able to choose the kind and fill the title, author
  and page. An unknown kind MUST be ignored, and a page that is not an address on this site MUST be
  ignored.

**Accessibility**

- **FR-033**: Arriving on the feedback page by a link MUST move focus to the page's heading.
- **FR-034**: Every field MUST be a native control with a visible label that matches its accessible
  name; the choice of kind MUST be a named group of native options; hints MUST be tied to their
  field and read before the person types.
- **FR-035**: On a refused submission every failure MUST be shown next to its field and tied to it,
  each failing field MUST be marked invalid, and focus MUST move to the first failing field in
  reading order.
- **FR-036**: Sending, success and failure MUST be announced. Success MUST move focus to the
  confirmation's heading. A failure not tied to a field MUST be announced at once without moving
  focus.
- **FR-037**: The hidden field of FR-026 MUST produce no accessibility violation and no announcement,
  and MUST NOT appear in the tab order or the accessibility tree.
- **FR-038**: The page MUST meet the site's existing contrast, target size, forced colours, reduced
  motion, 320 pixel width and 400% zoom obligations, and every new piece of text MUST be in
  Ukrainian.

### Key Entities

- **Feedback message**: one visitor's submission. Has a kind (idea, book request, bug report), the
  fields of that kind, an optional reply address, and when it was received. Belongs to no account.
  Deleted at the end of its retention.
- **Delivery state**: whether a message's email is waiting, sent, or undelivered; how many attempts
  have been made; and when the next one is due. Part of the message, never shown to visitors.
- **Recipient**: the one address every message is emailed to, held in configuration.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A keyboard-only visitor can go from following «Написати нам» to seeing the confirmation
  in under two minutes for a short message, and a screen reader user completes each of the three
  kinds without sight or a pointing device, in the manual pass on VoiceOver, TalkBack and a desktop
  screen reader.
- **SC-002**: 100% of accepted messages are kept, and each one reaches the owner's mailbox or is
  marked undelivered, with none lost, including messages sent while mail is broken. A message is
  mailed twice only if the site fails between handing it to the mail provider and recording that it
  did (see Edge Cases); in every other case it arrives once.
- **SC-003**: With mail restored after an outage of up to 24 hours, every message accepted during the
  outage reaches the owner at its next scheduled attempt, which is never more than 24 hours after
  mail comes back.
- **SC-004**: For every message with a reply address, replying from an ordinary mail client
  addresses the visitor, in 100% of messages checked.
- **SC-005**: 100% of submissions with the hidden field filled are dropped with an answer
  indistinguishable from acceptance, and no network address can have more messages accepted in an
  hour than FR-027 allows.
- **SC-006**: Automated accessibility checks report zero critical and zero serious violations on the
  feedback page in each of its states (empty, refused with errors, sending, confirmed), signed in
  and signed out, with zero unresolved contrast checks.
- **SC-007**: No kept message is older than the retention period of FR-022 plus one day, checked
  against stored data.
- **SC-008**: From a search with no results, a visitor reaches a book request with the title already
  filled in two activations.
- **SC-009**: The feedback page appears in no sitemap, carries an instruction not to index it, and no
  response to a submission can be cached or indexed.

## Assumptions

- **One recipient.** All messages go to one configured address. Routing kinds to different people
  is a configuration change for later, not a feature here.
- **The owner reads messages in their mailbox.** There is no administrative screen in this feature.
  Reading, searching, replying and archiving are what a mail client already does well for the
  volume a library this size receives, and a screen would need an administrator role the site does
  not have. The stored copy is the safety net for undelivered messages, read directly from storage.
- **No acknowledgement email to the visitor.** Sending mail to an address any anonymous visitor
  types would let anyone use the site to send mail to a stranger. The confirmation on the page is
  the acknowledgement.
- **No attachments or screenshots.** A bug report is text. Uploading files brings storage, scanning
  and privacy questions out of proportion to the gain.
- **No puzzle, and no site-wide ceiling.** A visual or audio puzzle fails the people this library is
  for. A ceiling across all addresses would refuse real visitors during a flood exactly when the
  owner most needs to hear from them. Both are reconsidered only if junk gets past the hidden field
  and the per-address limit in practice.
- **No duplicate detection** and no check of whether a requested book is already in the catalogue.
- **Messages may be in any language.** Only the page and its messages to the visitor are Ukrainian.
- **Without JavaScript the form cannot send**, as for the account screens. Making it work without
  scripts would need a second way of receiving submissions and is out of scope.
- **The owner's own copy is theirs.** Retention here governs what the site keeps; an email in the
  owner's mailbox is kept or deleted by the owner.
- Only confirmed accounts can sign in (002), so the account address offered to a signed-in person
  has been confirmed.
- **Extends a decision from 006.** 006 FR-039 gave the footer two links, to the about page and to
  the font licence. FR-030 adds «Написати нам» and «Повідомити про помилку» to the same list; the
  footer's layout and its line about the library are unchanged.
- **The header is not changed.** Its three navigation links stay as 004 and 006 fixed them; the
  feedback page is reached from the footer, which is on every page, and from search.
