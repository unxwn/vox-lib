# Phase 0 Research: Feedback Form

**Feature**: `specs/007-feedback-form/` | **Date**: 2026-12-06

Every unknown in the plan's Technical Context is resolved below. Four findings come from reading
what this repository already does rather than from documentation, and each one shapes the design:

- The rate limiter's rejection handler is global and writes the account problem
  («Забагато спроб», with a `Retry-After` of the whole account window) for every refusal. A second
  policy added beside it would answer a feedback sender with the account wording unless the
  handler learns which policy refused the request (R6).
- `EmailMessage` has no reply address, and `SmtpEmailSender` sets only `From` and `To`. The owner's
  one-click reply (FR-015) needs one optional field on the record and one line in the sender (R3).
- MailKit's `SmtpClient.Timeout` defaults to two minutes. Sending inside the request, as the account
  flows do, would hold a visitor's confirmation for up to two minutes whenever the mail provider
  hangs, which is exactly the outage FR-013 is about (R1).
- `specs/` is listed in `.prettierignore`, so `prettier --write` leaves feature documents as written;
  tables in these documents are aligned by hand.

## R1. Delivery: store first, one bounded attempt in the request, retries in the background

**Decision**: The endpoint stores the message with delivery state `pending` and a lease on its next
attempt, then makes **one** attempt to email it, bounded at 10 seconds by a cancellation token of
its own, and answers `202 Accepted` whatever that attempt did. A hosted `BackgroundService`
(`FeedbackDeliveryWorker`) wakes every minute, claims messages whose next attempt is due, tries
each once, and deletes messages past retention (R9). All rules (what is due, what follows a
failure, when to give up) live in `VoxLib.Model` and `VoxLib.Orchestrator`; the worker is a timer
and a scope.

**Rationale**:

- **Storing first is what makes FR-013 true by construction.** Once the row is committed the
  message cannot be lost by anything mail does, so the confirmation can be shown before mail is
  known to have worked. The order "send, then store" would lose the message on a crash between
  the two and would make the confirmation depend on the provider.
- **One attempt in the request keeps the normal case immediate.** With mail working, the owner has
  the message within a second of the visitor pressing send, and the backend tests can assert the
  email right after the response, without polling a background loop.
- **Bounded, and not on the request's token.** MailKit's default timeout is two minutes; 10 seconds
  is several times a healthy provider's handshake and short enough that the confirmation never
  waits on an outage. The request's own `CancellationToken` is not used: a visitor closing the tab
  must not cancel a send that is already half done, and the lease (R2) covers a process that dies
  mid-send.
- **A worker rather than "retry on the next submission" or "retry at startup".** Both alternatives
  tie delivery to unrelated events: a quiet week would leave a message undelivered for a week. The
  retry schedule the spec promises (at least 24 hours, FR-017) needs something that runs on time.

**Alternatives considered**:

- *Send only, as the account flows do (`MessageDelivery.TryAsync`).* Right for account mail, where
  the person can ask for the message again; wrong here, where nobody can resend a visitor's words.
- *Enqueue only and let the worker send everything.* Simpler request path, but every message would
  wait up to a minute and every endpoint test would need to drive the worker.
- *Hangfire, Quartz.NET, a message broker.* Each is a dependency and a second persistence model for
  one table polled once a minute. Rejected under Principle VII.
- *PostgreSQL `LISTEN/NOTIFY`.* Removes the poll but not the need for a timer (retries are
  scheduled in the future), so it adds a mechanism without removing one.

## R2. Retry schedule, claiming, and why duplicates are possible but loss is not

**Decision**: Six attempts in all: the one in the request, then 5 minutes, 30 minutes, 2 hours,
6 hours and 24 hours after the previous failure, about 32.5 hours in total (FR-017 asks for at
least 24). The sixth failure marks the message `undelivered` and logs an error with its id
(FR-018). The schedule is `DeliverySchedule` in `VoxLib.Model/Feedback/`.

A message is **claimed** before it is attempted by one conditional statement that moves its
`next_attempt_at` forward by the lease (below) only if it is still due and still `pending`:

```sql
UPDATE feedback_messages
   SET next_attempt_at = @now + @lease
 WHERE id IN (SELECT id FROM feedback_messages
               WHERE delivery_state = 'pending' AND next_attempt_at <= @now
               ORDER BY next_attempt_at
               LIMIT @batch
               FOR UPDATE SKIP LOCKED)
RETURNING *;
```

The request claims its own message at insert time (`next_attempt_at = received_at + lease`), so the
worker cannot pick up a message the request is still sending. After each attempt the outcome is
written by `FeedbackMessage.RecordAttempt(succeeded, now)`: `sent` with `sent_at`, or one more
attempt with `next_attempt_at` from the schedule, or `undelivered`.

**Rationale**: Today one instance runs (the startup migration comment in `Program.cs` says so), but
a claim costs one statement and makes a second instance, or the request and the worker racing,
harmless. `SKIP LOCKED` keeps two workers from waiting on each other.

**Duplicates are accepted, loss is not.** If the email is handed to the provider and the process
dies before `sent` is written, the lease expires and the message is sent again. The spec's edge case
says so. Exactly-once delivery over SMTP does not exist, and a duplicate in the owner's inbox costs
nothing.

**The lease covers the whole batch.** A pass sends its messages one after another, each for up to
the 10 second attempt budget, so the lease is `BatchSize x AttemptBudget + 1 minute` (both constants
live next to it in `DeliverySchedule`). The write that records an attempt is conditional on the row
still holding the claim (`next_attempt_at` unchanged), so a pass that did overrun cannot turn a
message another instance has sent back into a pending one.

**Unconfigured recipient** (FR-019): the worker's pass returns before claiming anything and the
request's own attempt returns before writing anything, so nothing is counted, nothing moves towards
`undelivered`, and the log stays quiet: a warning at startup and one when each message arrives, and
none from the passes that follow. The messages stay due; when the address is configured and the API
restarts, the next tick delivers them.

## R3. The owner's email: recipient, sender, reply address

**Decision**:

- Recipient from configuration, `Feedback:Recipient`, read once in `Program.cs` into a
  `FeedbackRecipient` value (the `SiteAddress` pattern). Empty in `appsettings.json`; in
  `appsettings.Development.json` it is `feedback@vox-lib.local`, which only Mailpit receives
  (Mailpit accepts every recipient and delivers none).
- `From` stays the site's own address (`Smtp:FromAddress`). The visitor's address is never the
  sender: a message "from" an address the site does not own fails SPF and DMARC at the owner's
  provider and would be filed as spam or refused.
- The visitor's address becomes `Reply-To`. `EmailMessage` gains an optional last parameter,
  `string? ReplyTo = null`, so the five existing call sites compile unchanged; `SmtpEmailSender`
  adds `mail.ReplyTo.Add(MailboxAddress.Parse(message.ReplyTo))` when it is present.
- Wording in `VoxLib.Orchestrator/Feedback/FeedbackMail.cs`, as `AccountMessages` holds the account
  wording: the format is [contracts/email.md](./contracts/email.md).
- Received time in UTC, labelled «UTC». A Kyiv time needs the time zone database in the production
  image, which a slim image may not carry; the owner's mail client shows its own local time from
  the `Date` header anyway.

**Alternatives considered**: a per-kind recipient (Assumptions: one recipient); an HTML-only email
(the account mail already sends both parts, and a plain part is what a screen reader mail client
often reads).

## R4. Visitor text in an email: encoding, headers, single lines

**Decision**:

- The HTML part HTML-encodes every visitor value (`WebUtility.HtmlEncode`) and only then turns the
  message's line breaks into `<br>`, so markup, scripts and links arrive as text (FR-016). The
  plain part carries values as they are.
- Single-line fields (title, author, page, reply address) refuse any control character, line breaks
  included, with «Це поле має бути одним рядком.» The only visitor value in a header is the title in
  the subject; with no line break in it, it cannot start a new header, and MimeKit encodes non-ASCII
  subjects per RFC 2047 regardless. The reply address is parsed by `MailAddress.TryCreate` before it
  is stored and by `MailboxAddress.Parse` when it is sent.
- The message field accepts line breaks and tabs and refuses other control characters; `\r\n` and
  `\r` are normalised to `\n` before length is counted, so a pasted Windows text is not penalised.
- The subject's title is cut to 120 characters with «…» **in the subject only**; the full title is
  in the body. This is the one place text is shortened, and it is not the visitor's copy.

**Rationale**: the email is the only place visitor text is rendered, and the owner's mail client is
the only reader. Encoding at that one boundary is sufficient and is tested by sending
`<script>`, `<a href>` and a `Bcc:` line and asserting the stored and mailed bodies.

## R5. The hidden field

**Decision**:

- Name `extra` in the form and in the JSON body; label «Не заповнюйте це поле». No autofill engine
  maps `extra` to anything. `website`, `url`, `homepage`, `company` and `nickname` were rejected
  because Safari fills them from the contact card, and Safari with VoiceOver is the primary
  audience.
- Markup: a wrapper `<div class="feedback__extra" aria-hidden="true">` holding a `<label>` and an
  `<input type="text" name="extra" tabindex="-1" autocomplete="off">`. The wrapper is moved off
  screen (`position: absolute; inset-inline-start: -10000px; block-size: 1px; overflow: hidden`),
  **not** `display: none` and not `type="hidden"`, because scripts that fill forms commonly skip
  both. `aria-hidden` removes it from the accessibility tree in every mode, browse mode included;
  `tabindex="-1"` keeps it out of the tab order, which is what axe's `aria-hidden-focus` rule
  requires of a focusable element inside an `aria-hidden` subtree (it passes
  `focusable-not-tabbable`).
- Outcome (FR-026): `FeedbackIntake` sees a non-empty `extra` before validating anything else and
  returns `Dropped`; the handler answers `202` with the same headers and empty body as an accepted
  message. One `Information` log line, "Dropped a feedback submission that filled the hidden
  field.", without content. The rate limit (R6) has already counted the request.
- Validation runs **after** the hidden-field check, so a junk submission that is also malformed
  still gets `202`. Otherwise a script could tell the two apart by sending an invalid form.

**Alternatives considered**: a minimum time between page load and submission (punishes fast
assistive-technology users and autofill, and needs a signed timestamp to be meaningful); any
puzzle (FR-028); a third-party service such as Turnstile (a script from another origin on a page
that collects personal data, and a puzzle fallback that fails this audience).

**What the field does not stop**: a script that posts JSON straight to `/api/feedback` after
fetching an antiforgery token. That is the rate limit's job. Note that the form has no `action`
and submits only through the page's script, so a crawler that submits HTML forms without running
scripts never reaches the API at all.

## R6. The rate limit: a second policy, and a rejection handler that knows which one refused

**Decision**: A separate fixed-window policy, `FeedbackDefaults.ByClientPolicy =
"feedback-by-client"`, partitioned like the account one by `RemoteIpAddress`, with
`FeedbackDefaults.MessagesPerClientWindow = 10` and `ClientWindow = 1 hour`, configurable as
`RateLimit:FeedbackPerClientWindow` so tests can raise or lower it (the development value is
raised, as the account one is, for the browser suite). Only `POST /api/feedback` carries it; the
antiforgery token request it depends on stays unlimited, as it is today.

`options.OnRejected` gains one branch at its top: when the rejected endpoint's
`EnableRateLimitingAttribute.PolicyName` is the feedback policy, it writes
`FeedbackProblems.TooManyMessages(retryAfter)` and a `Retry-After` header, where `retryAfter` is the
lease's `MetadataName.RetryAfter` (the time left in this window), falling back to the whole window.
Every other rejection takes the existing account path unchanged, byte for byte, because the account
path's uniform `Retry-After` is deliberate (it must look like a lockout, 002 FR-005).

**Rationale**:

- **Separate budgets** (clarification): sharing would let a junk sender spend a school's sign-in
  budget and would stop a person locked out of signing in from reporting it.
- **10 an hour**: see the clarification. The fixed window is the cheapest limiter and the one the
  account policy already uses; a sliding window would smooth the edge and is not worth a second
  limiter type.
- **Retry-After from the lease** is honest for feedback (the person is told the real wait, FR-027),
  and nothing about it needs to be indistinguishable from anything else.

**Accepted: a refused antiforgery token spends a permit.** The limiter runs before the endpoint
filter that checks the token, so the refused request counts, and `send()` retries once, so a stale
token (after signing in or out in another tab) costs two of the ten hourly permits for that message.
Counting only requests that passed the check would mean taking permits by hand inside the filter and
rebuilding the rejection path, for a case that needs a sign-in change between loading the form and
sending it. Not changed; the account path is untouched either way.

**Caveat recorded, not solved**: behind a reverse proxy, `RemoteIpAddress` is the proxy and every
visitor shares one budget. That is already true of the account limit, and the fix (forwarded
headers with a known proxy list) belongs to the first production deployment, which does not exist
yet. Recorded in the plan's risks.

## R7. Forgery protection for anonymous senders

**Decision**: Reuse what the account forms use, unchanged. The endpoint carries `AntiforgeryGuard`;
the page sends through `send()` in `frontend/src/api/account.ts`, which fetches a token when the
`XSRF-TOKEN` cookie is absent, echoes it in `X-XSRF-TOKEN`, and on the antiforgery problem renews
the token and retries once (FR-029).

**Rationale**: `GET /api/account/antiforgery-token` already serves anonymous callers, by design
("signing in is itself a target"). The CLAUDE.md gotcha (a token is bound to the identity it was
issued to) applies here exactly as to account writes: a visitor who signs in in another tab holds
an anonymous token that the API now refuses. `send()` handles that, which is why the feedback client
must go through it and must not call `fetch` itself. The backend test for this is the one 005 wrote
for positions, repeated for `/api/feedback`: a token fetched anonymously, then a sign-in on the same
jar, then a post with the stale token answers the antiforgery problem, and a fresh token succeeds.

`SameSite=Strict` on both the session and the antiforgery cookie already keeps a cross-site form
from carrying either. The guard is still required: Principle-level consistency with every other
state-changing endpoint, and a defence if a cookie attribute is ever relaxed.

## R8. Validation: rules once in the model, wording once per language boundary

**Decision**:

- `VoxLib.Model/Feedback/FeedbackRules.cs` holds the limits and `Check(FeedbackDraft)`, returning a
  list of `FeedbackProblem(Field, Reason, Limit?, Length?)`. `FeedbackMessage.Receive(draft, now)`
  calls it and refuses to construct an invalid message, so a second caller (an administrative tool,
  an import) cannot store one (Principle VII).
- `VoxLib.Api/Feedback/FeedbackValidation.cs` maps each `Reason` to the Ukrainian sentence in
  [contracts/ui.md](./contracts/ui.md) section 5 and returns a validation problem keyed by the
  wire field names (`kind`, `message`, `bookTitle`, `bookAuthor`, `page`, `replyEmail`), the shape
  `AccountValidation` already produces and `FormField` already shows.
- `frontend/src/feedback/draft.ts` mirrors the rules and the same sentences for checking before
  sending, as the register page states the password policy before sending. The sentences are
  asserted on both sides against the contract table: by `FeedbackValidationTests` for the server
  and by `feedbackDraft.test.ts` for the page.
- **Counting**: both sides count UTF-16 code units after trimming and newline normalisation
  (`string.Length` in C#, `.length` in TypeScript), so the page and the server always agree
  (FR-004). An emoji counts as two; at a 4000 limit nobody meets the difference.
- **Reply address**: the same three outcomes and the same sentences as `AccountValidation.Email`
  (empty is allowed here; over 254; not an address). The sentences are copied into
  `FeedbackValidation` rather than shared, and a test asserts they equal the account wording for
  the same input, which keeps FR-006 true without refactoring 002's validation.
- **Fields of another kind** are ignored on receipt, not refused: the page never sends them
  (FR-008), and refusing would turn a harmless client mistake into a lost message.
- **Unknown or missing kind** is a field error on `kind`, «Оберіть, про що ви пишете.» For that to
  be reachable, the request binds `kind` as a string and the endpoint parses it: bound as the enum,
  an unknown name would fail JSON binding with a bare `400` before the handler ran.

## R9. Privacy and retention

**Decision**:

- Stored columns are exactly those in [data-model.md](./data-model.md): kind, the kind's fields,
  reply address, received time, delivery state. No account id, no IP address, no user agent
  (FR-021). The rate limiter's partition key lives only in the limiter's memory for one window.
- **No log line ever carries visitor text or a reply address.** Logs carry the message id, the
  kind and the outcome. This extends the rule `MessageDelivery` already states for account mail.
- Retention: `DeliverySchedule.RetentionPeriod = 90 days`. Each worker tick runs
  `DELETE FROM feedback_messages WHERE received_at < @now - interval '90 days'` on the
  `received_at` index. A tick every minute is far more often than needed and costs one indexed
  delete that usually removes nothing; it keeps the worker one loop with no second schedule.
- The page states the period and the use of the address before sending (FR-023), worded in
  [contracts/ui.md](./contracts/ui.md).

## R10. How the owner reads messages, and why there is no administrative screen

**Decision**: Email only. The stored copy is read with SQL when needed; the queries for "every
message not yet delivered" and "everything from the last week" are in
[quickstart.md](./quickstart.md).

**Rationale**: an administrative screen needs an administrator: a role or claim, a way to grant it,
an authorization policy, and pages that meet Principle I. None exists (the only claim policies are
`SignedIn` and `VerifiedBeneficiary`), and building that subsystem to read a handful of messages a
week, which a mail client already reads, searches, answers and archives, is the kind of
abstraction Principle VII says to earn first. It is earned when the owner wants to triage, tag or
count requests, or when undelivered messages stop being rare.

## R11. The page

**Decision**:

- Route `feedback` in `frontend/src/routes.ts`, served by the single-page fallback, **not
  prerendered**: `scripts/catalogue-paths.mjs` lists catalogue addresses only, so the route stays out
  of the build's documents and out of `sitemap.xml` with no change there. `meta` returns the title
  «Напишіть нам · AUDIO library» and `robots: noindex, nofollow`, as the account screens do (FR-025).
- **No breadcrumb trail**: `breadcrumbsFor` returns `[]` for any first segment missing from
  `TOP_LEVEL`, so leaving `feedback` out of that table is the whole of it (clarification).
- **Focus on arrival** (FR-033): the heading has `tabIndex={-1}` and is focused on mount when the
  navigation was a `PUSH`, as `catalogue.tsx` does for page changes. Without it, a person who
  followed the footer link stays focused on the footer, which persists across routes.
- **Prefill** (FR-032): `readPrefill(URLSearchParams)` in `frontend/src/feedback/draft.ts` maps
  `kind=idea|book|bug` to the three kinds, copies `title` and `author`, and accepts `from` only when
  it is a same-site path: one leading `/`, not `//`, no `\`, the rule `returnPath` in `sign-in.tsx`
  already applies. The short address tokens (`book`, not `bookRequest`) are for links people see.
- **Signed-in prefill** (FR-009): the reply field's value is filled from `useSession()` when the
  session resolves as signed in, **only if** the person has not touched the field. A `touched` flag
  set on the first `onChange` is the guard; an empty string is not enough, because clearing the
  field is a choice.
- **Kind switch** (FR-008): one `<fieldset>` with a `<legend>` and three native radios. Fields of the
  other kinds are unmounted, and their values stay in component state until sending, so switching
  back restores them. Nothing is announced and focus stays on the radio (US1 scenario 3).
- **Native form**: `<form method="post" noValidate onSubmit=…>`. `method="post"` with no `action`
  is a guard: if a script fails after hydration and the browser submits natively, the message goes
  in a request body, never into an address bar, history or access log as a query string would.
- **Textarea**: `FormField` gains `multiline` (a `<textarea rows="8">`), with the same label, hint,
  `aria-invalid` and `aria-describedby` wiring. No `maxLength` on any feedback field, so nothing is
  ever cut off (FR-004); the account forms keep theirs.
- **States and focus** (FR-035, FR-036): `editing`, `submitting`, `sent`. On a refused submission,
  the field errors are set and the first failing field in DOM order is focused after render. On
  `sent`, the confirmation heading is focused with `useFocusOnChange`. On a failure not tied to a
  field, `StatusRegion tone="alert"` speaks and focus stays on the send button.
- Styles in `frontend/src/styles/feedback.css`, reusing `.field`, `.account__form` and
  `.account__actions` from `account.css` for the fields and actions so the form matches the account
  screens; every new value comes from `tokens.css` (`check-design-tokens.mjs`).

**Alternatives considered**: prerendering `/feedback` with the form and enhancing it (would need an
endpoint that reads form posts, a second antiforgery path, and server-rendered errors; out of
scope per the spec's assumption); a modal dialog form from the footer (a page is easier to reach,
link and announce than a dialog over an unrelated page).

## R12. Request size

**Decision**: `POST /api/feedback` carries `RequestSizeLimitAttribute(32 * 1024)` as metadata. The
largest valid body is under 20 KB (4000 UTF-16 characters as UTF-8 is at most 12 KB, plus the
short fields), and Kestrel's default of 30 MB would let one request hold 30 MB of memory while
JSON binding reads it.

**Verification**: `TestServer` does not enforce `MaxRequestBodySize`, so no endpoint test can prove
the limit. The quickstart proves it against Kestrel with `curl` (a 40 KB body answers `413`), and
the endpoint tests prove the validation limits, which are what the visitor meets.

## R13. Migrations on parallel branches

**Decision**: One migration, `FeedbackMessages`, generated with
`dotnet ef migrations add FeedbackMessages --project backend/src/VoxLib.Dal` (no
`--startup-project`, per CLAUDE.md), creating one table and two indexes and touching nothing
existing.

**The risk**: another feature (008) is adding migrations on a parallel branch. Two branches that
each add a migration both rewrite `VoxLibDbContextModelSnapshot.cs`, and the second to merge
conflicts there. Hand-merging the snapshot is how a model and its migrations drift apart silently.
The procedure, written into tasks.md and the PR's test plan: whichever branch merges second rebases
onto `main`, **deletes its own migration and its snapshot changes, and generates the migration
again**, then checks the new `Up` creates only its own table. The migration's timestamp then sorts
after the other branch's, and EF applies pending migrations in id order either way. The migration
task is placed as late in the backend work as its tests allow, so a rebase before merge costs one
regenerate.

## R14. How it is tested

**Decision**:

- **Endpoint tests** (Principle VI) in `backend/tests/VoxLib.Api.Tests/Feedback/` over a
  `FeedbackApiFixture` that extends `AccountApiFixture` (its `RecordingEmailSender` and cookie jar)
  and sets `Feedback:Recipient`, raises `RateLimit:FeedbackPerClientWindow`, and sets
  `Feedback:DeliveryWorker:Enabled` to `false`, so no timer runs during a test and every delivery
  pass is driven by the test calling `FeedbackDelivery.DeliverDueAsync()` from `Services`.
- **No fake clock.** Schedules and retention are tested by writing `next_attempt_at` or
  `received_at` into the past through the fixture's `ReadAsync` database access, then driving one
  pass. That keeps `TimeProvider.System` in the application and needs no new test package.
- **A switchable sender** (`SwitchableEmailSender` in `Infrastructure/`) that fails until told to
  work, for US3; `FailingEmailSender` already exists for the always-broken case.
- **Focused unit tests** for `FeedbackRules` and `DeliverySchedule`, which are pure and have enough
  branches to earn them, in the same test project (it references `VoxLib.Model` through the API).
- **Browser specs** in `frontend/tests/a11y/`: the form, its states and axe; the hidden field; the
  ways in; and one end-to-end spec that reads the email back from Mailpit's HTTP API
  (`http://localhost:8025/api/v1/search?query=…`), which is the only check that the development
  mail path and the `Reply-To` header work for real. Each test writes a unique token into its
  message so parallel runs and earlier messages never confuse the search.
- **`pages.ts`** gains `/feedback`, which puts the page under the contrast, target size, typography
  and high contrast specs with no new code (FR-038).
- **Unit**: `frontend/tests/unit/feedbackDraft.test.ts` under `node --test`, for the rules, the
  sentences and `readPrefill`.
