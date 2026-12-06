# Email Contract: What the Owner Receives

One email per accepted message, built by `VoxLib.Orchestrator/Feedback/FeedbackMail.cs` and sent
through the existing `IEmailSender`. The owner reads it in an ordinary mail client, quite possibly
with a screen reader, so the plain part is complete on its own and the HTML part adds nothing the
plain part lacks.

## Envelope and headers

| Header     | Value                                                                            |
| ---------- | -------------------------------------------------------------------------------- |
| `From`     | `Smtp:FromName` <`Smtp:FromAddress`>, the site's own sender, as for account mail |
| `To`       | `Feedback:Recipient`                                                             |
| `Reply-To` | the visitor's reply address, only when one was given (FR-015); absent otherwise  |
| `Subject`  | see below                                                                        |

The visitor's address is never `From` (research R3) and never `To`, `Cc` or `Bcc` (FR-020).

## Subject

`{Brand.SiteName} · {kind label}{detail}`

| Kind        | Kind label                 | Detail                                                    |
| ----------- | -------------------------- | --------------------------------------------------------- |
| Idea        | «Ідея чи пропозиція»       | none                                                      |
| BookRequest | «Хочу цю книжку»           | `: {bookTitle}`, cut to 120 characters with «…» if longer |
| Bug         | «Повідомлення про помилку» | none                                                      |

Example: `AUDIO library · Хочу цю книжку: Чорна рада`.

The bug label is the noun «Повідомлення про помилку», not the page's imperative «Повідомити про
помилку»: the page asks the visitor to do something, the subject names what arrived.

The title is the only visitor text in a header. It is one line by rule (contracts/ui.md section 5),
so it cannot begin a second header; MimeKit encodes it.

## Plain text part

Labels in Ukrainian, one per line, a blank line before the message. A field the visitor left
empty, or that the kind does not have, is left out, except the reply line, which is always there.

```text
Нове повідомлення з {SiteName}

Тип: {kind label}
Отримано: {received_at, yyyy-MM-dd HH:mm} UTC
Назва книжки: {bookTitle}              (BookRequest)
Автор: {bookAuthor}                    (BookRequest, if given)
Сторінка: {page}                       (Bug, if given)
Адреса для відповіді: {replyEmail}     or: «Адреса для відповіді: не вказано»
Номер: {id}

{message, as typed, line breaks kept}  (if given)

Щоб відповісти, просто натисніть «Відповісти»: лист піде на адресу відправника.
                                       (only when a reply address was given)
```

`Номер` is the message id, the same identifier the log uses for an undelivered message (FR-018),
so the owner can match a log line or a stored row to an email.

## HTML part

The same content as a `<dl>` of the labelled fields and the message in `<p>` elements, every
visitor value passed through `WebUtility.HtmlEncode` before line breaks become `<br>` (FR-016,
research R4). No images, no styles beyond what a mail client applies by default, no links except
the `mailto:` of the reply address.

## What is never in the email

The visitor's account, network address or browser (none is stored, FR-021); the `extra` field;
any link that would let the reader act on the site.
