# Quickstart: Verifying the Feedback Form

**Feature**: `specs/007-feedback-form/` | **Date**: 2026-12-06

How to run this feature and how each success criterion is proved. Shapes and wording live in the
contracts; this file says what to run and what to expect.

## Prerequisites

No container rebuild. Mailpit already runs beside the database (`docker-compose.yml`, with
`network_mode: service:db`, see CLAUDE.md). The API applies the `FeedbackMessages` migration on its
next start.

```bash
pnpm dev                                   # API on :5080, web on :5173
curl -s localhost:5080/health              # wait for this before opening any page (CLAUDE.md)
open http://localhost:8025                 # Mailpit: every development email lands here
```

`appsettings.Development.json` sets `Feedback:Recipient` to `feedback@vox-lib.local` and raises
`RateLimit:FeedbackPerClientWindow` for the browser suite. Neither is set in `appsettings.json`:
production must configure the recipient, and until it does the API logs
`Feedback:Recipient is not configured; feedback is stored and not emailed.` at startup.

## Send one by hand

```bash
TOKEN=$(curl -s -c /tmp/jar -b /tmp/jar localhost:5080/api/account/antiforgery-token -o /dev/null \
  && awk '$6=="XSRF-TOKEN"{print $7}' /tmp/jar)
curl -s -i -b /tmp/jar -H "X-XSRF-TOKEN: $TOKEN" -H 'Content-Type: application/json' \
  -d '{"kind":"bookRequest","bookTitle":"Чорна рада","replyEmail":"reader@example.com"}' \
  localhost:5080/api/feedback
# HTTP/1.1 202 Accepted, Cache-Control: no-store, X-Robots-Tag: noindex
curl -s 'localhost:8025/api/v1/search?query=subject:%22Чорна%20рада%22' | jq '.messages[0] | {Subject, ReplyTo}'
# "AUDIO library · Хочу цю книжку: Чорна рада", ReplyTo: reader@example.com
```

Junk is answered the same and goes nowhere:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -b /tmp/jar -H "X-XSRF-TOKEN: $TOKEN" \
  -H 'Content-Type: application/json' -d '{"kind":"idea","message":"spam","extra":"x"}' \
  localhost:5080/api/feedback                                         # 202
```

The body limit is Kestrel's, so it is checked here rather than in an endpoint test (research R12):

```bash
head -c 40000 /dev/zero | tr '\0' a | jq -Rs '{kind:"idea",message:.}' | \
  curl -s -o /dev/null -w '%{http_code}\n' -b /tmp/jar -H "X-XSRF-TOKEN: $TOKEN" \
  -H 'Content-Type: application/json' --data-binary @- localhost:5080/api/feedback   # 413
```

## Read the stored copy

There is no administrative screen (research R10). The owner, or whoever runs the server, reads the
table directly:

```bash
psql postgresql://voxlib:voxlib@localhost:5432/voxlib -c "
  SELECT id, kind, received_at, delivery_state, delivery_attempts, book_title, reply_email,
         left(message, 80) AS message
    FROM feedback_messages
   WHERE delivery_state <> 'Sent'
   ORDER BY received_at"
```

`psql` is not in the dev container image; the same query runs through `node -e` with `pg` from
`frontend/`, as the 005 quickstart reseed does. To send an undelivered message again after fixing
mail:

```sql
UPDATE feedback_messages
   SET delivery_state = 'Pending', delivery_attempts = 0, next_attempt_at = now()
 WHERE id = '<id from the log>';
```

## Mail outage, by hand

Mailpit runs in a container the dev container cannot stop (there is no `docker` inside it), so
simulate the outage from the API's side: restart `pnpm dev` with `Smtp__Port=1` in its environment,
which refuses every connection. Send a message from the page and see the confirmation. The row is
`Pending` with `delivery_attempts = 1` and `next_attempt_at` five minutes on, and the API log shows
one `Warning` naming the message id and `SocketException`, and nothing with the message's text or
reply address. Restart `pnpm dev` without the variable, then bring the row due instead of waiting:

```sql
UPDATE feedback_messages SET next_attempt_at = now() - interval '1 minute' WHERE id = '<id>';
```

Within a minute the worker's next tick sends the email and the row is `Sent` with
`delivery_attempts = 2`. Mailpit then holds exactly one copy.

## How each success criterion is proved

| SC     | Automated proof                                                                                                                                                                   | Manual proof                  |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| SC-001 | `feedback.spec.ts`: each kind sent by keyboard alone, focus and announcements as contracts/ui.md section 7                                                                        | screen reader pass, each kind |
| SC-002 | `FeedbackDeliveryTests`: stored before the attempt, one email per message, retried, `Undelivered` after six                                                                       | mail outage above             |
| SC-003 | `FeedbackDeliveryTests`: a message failed in the request is sent by the next due pass once the sender works                                                                       | mail outage above             |
| SC-004 | `FeedbackSubmissionTests` (`ReplyTo` on the recorded message); `feedback-mail.spec.ts` (Mailpit's `ReplyTo`)                                                                      | reply from a real mail client |
| SC-005 | `FeedbackJunkTests` (hidden field), `FeedbackRateLimitTests` (11th refused, account endpoints unaffected)                                                                         |                               |
| SC-006 | `feedback.spec.ts` axe in every state, signed in and out; `/feedback` in `pages.ts` for contrast and target size                                                                  | screen reader pass            |
| SC-007 | `FeedbackRetentionTests`: rows received 90 days and a minute ago are deleted by one pass, a day younger kept                                                                      |                               |
| SC-008 | `feedback-entry.spec.ts`: zero-result search, one activation of the offer, title filled                                                                                           |                               |
| SC-009 | `FeedbackSubmissionTests` (headers on every status); `feedback.spec.ts` (`robots` meta); `tests/prerender/sharing.spec.ts` (no `/feedback` in `sitemap.xml`, no emitted document) |                               |

## Manual passes

Deferred with the other features' passes to the end, on real devices (docs/BACKLOG.md), and
recorded in `manual-verification.md`:

1. **Screen readers** (SC-001, SC-006): VoiceOver on iOS Safari, TalkBack on Android Chrome, NVDA or
   VoiceOver on a desktop. For each kind: arrive from the footer, hear the heading, choose the
   kind, fill and send, hear the confirmation. Send an empty form and hear the first error at its
   field. In browse mode, read the whole page and confirm the hidden field is never reached.
2. **Reply** (SC-004): from the owner's real mailbox, reply to a development message with a reply
   address and confirm the reply is addressed to the visitor.
3. **Autofill**: on iOS Safari with a contact card that has a homepage, company and nickname, fill
   the form with AutoFill and confirm the hidden field stays empty (research R5).

## Full checks

```bash
dotnet format backend/VoxLib.slnx --verify-no-changes
dotnet test backend/VoxLib.slnx
pnpm --filter frontend test:unit
pnpm format:check && pnpm lint && pnpm build
pnpm --filter frontend test:a11y           # on a freshly restarted API (in-memory rate limiters)
```
