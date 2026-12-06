# Implementation Plan: Feedback Form

**Branch**: `feature/feedback-form` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/007-feedback-form/spec.md`

## Summary

Give visitors a way to write to the library. A page at `/feedback` offers three kinds of message
(an idea, a book request, a bug report), open to everyone, with an optional reply address that a
signed-in person finds already filled. `POST /api/feedback` stores the message first, then makes one
bounded attempt to email it to a recipient from configuration with the visitor as `Reply-To`, and
answers `202` whatever mail did. A background worker retries failed emails on a schedule of about 32
hours, marks the rest undelivered with an error in the log, and deletes every message 90 days after
it arrived. Junk is met by a hidden field that drops a submission silently and by a separate
per-address limit of 10 messages an hour. The footer and a search with no results link in, with
the kind and the facts already filled.

Four things found in Phase 0 shape the plan more than the requirement list does.

**The rate limiter's rejection handler speaks for accounts only.** `OnRejected` in `Program.cs`
writes «Забагато спроб» with the whole account window as `Retry-After`, deliberately, so a refusal
looks like a lockout. A second policy beside it would answer feedback senders in account wording
with a false wait. The handler gains one branch keyed on the endpoint's policy name, and the
account path is left byte for byte as it is (research R6).

**Sending inside the request could hold the confirmation for two minutes.** The account flows send
inside the request, and MailKit's default timeout is two minutes. Here the message is committed
first and the one inline attempt has its own 10-second budget, so the confirmation never waits on
an outage, which is the case FR-013 exists for (research R1).

**`EmailMessage` cannot carry a reply address.** One optional last parameter and one line in
`SmtpEmailSender` give the owner a one-click reply; every account message compiles unchanged
(research R3).

**A migration on a parallel branch.** 008 is adding migrations too, and both branches rewrite
`VoxLibDbContextModelSnapshot.cs`. The second to merge must delete and regenerate its own migration
after rebasing, never hand-merge the snapshot (research R13).

Decisions the owner may want to look at before tasks (all recorded as defaults in the spec's
Clarifications):

- 10 messages per address per hour, separate from the account limit (R6).
- Six attempts over about 32 hours, then `Undelivered` and an error log line; no alert email (R2).
- 90 days' retention for every message, delivered or not (R9).
- No administrative screen; undelivered messages are read with the SQL in the quickstart (R10).
- The visitor never receives an email from the site (FR-020).

## Technical Context

**Language/Version**: C# on .NET 10 for `backend/`; TypeScript 7.0 on Node 24 for `frontend/`.

**Primary Dependencies**: No new package on either side. MailKit and MimeKit, already in
`VoxLib.Platform`, send; ASP.NET Core's rate limiter, antiforgery and `BackgroundService` do the
rest. React 19.3, React Router 8.5, Vite 8.3 unchanged.

**Storage**: PostgreSQL, one migration adding `feedback_messages` with two indexes and no foreign
keys. Nothing on the device.

**Testing**: xunit with `WebApplicationFactory<Program>` and real PostgreSQL for submission,
validation, junk, rate limit, antiforgery, delivery and retention; focused unit tests for
`FeedbackRules` and `DeliverySchedule` in the same project. Playwright with `@axe-core/playwright`
for the page, the hidden field, the ways in, and one end-to-end spec reading Mailpit's HTTP API.
`node --test` for the page's rules and prefill. Manual screen reader, reply and autofill passes,
deferred with the other features' (docs/BACKLOG.md).

**Target Platform**: The same origin as the rest of the site; iOS Safari with VoiceOver and Android
Chrome with TalkBack decide whether the form is done. The owner's ordinary mail client reads the
email.

**Project Type**: Web application, `backend/` and `frontend/`.

**Performance Goals**: The confirmation within a second when mail works and within about 10 seconds
when the provider hangs (the inline attempt's bound). The worker's tick is one indexed claim that
usually returns nothing and one indexed delete that usually removes nothing.

**Constraints**: Nothing a visitor sends is served to anyone (FR-024). No account id, IP or user
agent stored (FR-021), and no visitor text or reply address in any log line (R9). No puzzle (FR-028).
The account rate limit and its rejection answer unchanged. Every response `no-store` and
`noindex`. Zero critical and zero serious axe violations and zero `color-contrast` incompletes on
the page in every state. All copy Ukrainian. No visual value outside `tokens.css`.

**Scale/Scope**: One API operation. One table and one migration. One domain entity with a state
machine of three states, a rules class and a schedule. Two orchestrator services and one mail
wording class. One hosted worker. One new route, one new folder `src/feedback/`, `FormField`
extended for a textarea, two existing components changed (footer, search results). Eight backend
test classes (one of them unit tests), four new browser specs, one unit test file. Expected volume:
a handful of messages a week.

No unresolved unknowns remain. Phase 0 is recorded in [research.md](./research.md).

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

Evaluated against the six gates in `.specify/memory/constitution.md`.

**1. Accessibility.** PASS. Every field is a `FormField`: native control, visible label equal to its
accessible name, hint and error tied by `aria-describedby`, `aria-invalid` on refusal. The kind is a
`fieldset` with a `legend` and native radios. Focus has one rule per moment
([contracts/ui.md](./contracts/ui.md) section 7): heading on arrival, first failing field on
refusal, confirmation heading on success, unmoved on a failure, which the alert region speaks. The
hidden field is `aria-hidden` with `tabindex="-1"`, out of the tree and the tab order, and passes
axe's `aria-hidden-focus` (R5). Nothing is cut off silently, because a screen reader user would not
notice (no `maxLength`). No playback is involved, so the media session clause does not apply.

**2. Dependency rule.** PASS. `VoxLib.Model/Feedback/` holds the entity, its rules, the schedule,
the store interface and the recipient value, and references nothing. `FeedbackMessage.Receive`
refuses an invalid message and `RecordAttempt` owns every state change, so the rules travel with
the entity (Principle VII's own example). `VoxLib.Orchestrator/Feedback/` holds intake, delivery
and the mail wording. `VoxLib.Dal/Feedback/` holds the DAO and store, `VoxLib.Platform` gains only
the `Reply-To` line, and `VoxLib.Api` names `.Dal` and `.Platform` only in `Program.cs`. The
handler parses, calls `FeedbackIntake` and shapes the answer; the worker is a timer around
`FeedbackDelivery`.

**3. Audio and access.** PASS, not engaged. No audio path is touched, no address is issued, and no
service worker is added.

**4. HTTP.** PASS. `POST /api/feedback` creates a message in the feedback collection under `/api/`;
no read is mapped (FR-024). The page calls it by relative path through `send()`. The response
carries `X-Robots-Tag: noindex` through `NoStoreFilter`, and the page carries `noindex` and stays out
of the prerender list and the sitemap. The page's own document is the single-page fallback, which
the static host serves without per-route headers, so its `noindex` is the `robots` meta, exactly as
for the account screens (002 FR-028); an `X-Robots-Tag` header on that document belongs with the
production host's configuration from `frontend/site-rules.ts`, which does not exist yet
(docs/ARCHITECTURE.md, "Two rules the application cannot enforce"). Principle IV's intent holds:
the page is never indexable, and `robots.txt` is not what protects it.

**5. Tests.** PASS. Every requirement names its proof in [quickstart.md](./quickstart.md) and in the
test list below. The absences are tested as absences: no email for junk, no stored account id, no
visitor text in logs, no second email after `Sent`, the account limit untouched by feedback.

**6. Abstractions.** PASS. Nothing from Principle VII's deferred list is adopted. The background
worker is not on that list, but it is the API's first long-running service, so it is recorded in
Complexity Tracking for visibility rather than as a violation.

### Post-design re-check

All six gates still pass. Four places where the design reads a requirement rather than satisfying
its words literally, recorded so `/speckit-analyze` and the reviewer meet them as decisions:

**FR-017 "not sent again" against a crash after sending.** If the process dies after the provider
accepts an email and before `Sent` is written, the lease expires and the email goes again. The spec's
edge case accepts a duplicate over a loss; exactly-once delivery over SMTP does not exist (R2).

**FR-019 "delivered once an address is configured".** Configuration is read at startup, so "once
configured" means after the API restarts with the address set; the next worker tick then sends the
backlog.

**FR-021 "MUST NOT record the sender's network address".** The rate limiter partitions by address
in memory for one window, which is not a record of the message. Nothing about the address reaches
the table or the log.

**SC-003 "within one retry interval of mail coming back".** True for any outage that ends before
the sixth attempt (about 32 hours). A message whose last attempt fell inside the outage is
`Undelivered` and needs the quickstart's re-queue; the spec's 24-hour bound is inside that window.

## Project Structure

### Documentation (this feature)

```text
specs/007-feedback-form/
├── spec.md
├── plan.md                    # this file
├── research.md                # R1 to R14
├── data-model.md              # table, entity, rules, state machine, wire, page state
├── quickstart.md              # setup, curl, SQL, outage walk, SC table, manual passes
├── contracts/
│   ├── feedback.yaml          # POST /api/feedback (OpenAPI 3.1)
│   ├── ui.md                  # page, fields, sentences, states, focus, hidden field, ways in
│   └── email.md               # what the owner receives
├── checklists/requirements.md
└── tasks.md                   # /speckit-tasks
```

### Source Code (repository root)

```text
backend/src/
├── VoxLib.Model/
│   ├── Feedback/                                 # new
│   │   ├── FeedbackKind.cs, DeliveryState.cs
│   │   ├── FeedbackDraft.cs, FeedbackProblem.cs  # + FeedbackField, FeedbackProblemReason
│   │   ├── FeedbackRules.cs                      # limits and Check
│   │   ├── DeliverySchedule.cs                   # delays, lease, attempts, retention
│   │   ├── FeedbackMessage.cs                    # Receive, RecordAttempt, IsExpired
│   │   ├── FeedbackRecipient.cs
│   │   └── IFeedbackStore.cs
│   └── Messaging/IEmailSender.cs                 # EmailMessage + ReplyTo
├── VoxLib.Orchestrator/Feedback/                 # new
│   ├── FeedbackIntake.cs                         # junk check, Receive, store, first attempt
│   ├── FeedbackDelivery.cs                       # one attempt, due pass, retention pass
│   └── FeedbackMail.cs                           # contracts/email.md
├── VoxLib.Dal/
│   ├── Feedback/FeedbackMessageDao.cs            # new
│   ├── Feedback/FeedbackStore.cs                 # new; claim is one statement (R2)
│   ├── Persistence/VoxLibDbContext.cs            # + mapping
│   └── Persistence/Migrations/*_FeedbackMessages.cs
├── VoxLib.Platform/Email/SmtpEmailSender.cs      # + Reply-To
└── VoxLib.Api/
    ├── Feedback/                                 # new
    │   ├── FeedbackEndpoints.cs                  # POST /api/feedback
    │   ├── FeedbackDefaults.cs                   # policy name, 10 per hour, body limit
    │   ├── FeedbackValidation.cs                 # reasons to Ukrainian (contracts/ui.md §5)
    │   ├── FeedbackProblems.cs                   # TooManyMessages
    │   ├── FeedbackDeliveryWorker.cs             # BackgroundService
    │   └── Contracts/Requests/FeedbackRequest.cs
    ├── Program.cs                                # registrations, policy, OnRejected branch, worker
    └── appsettings.json, appsettings.Development.json   # + Feedback, + RateLimit value

backend/tests/VoxLib.Api.Tests/
├── Feedback/FeedbackSubmissionTests.cs           # 202, stored, mailed, headers, no read, no account
├── Feedback/FeedbackValidationTests.cs           # every sentence, ignored fields, account wording
├── Feedback/FeedbackJunkTests.cs                 # hidden field: 202, nothing stored or sent
├── Feedback/FeedbackRateLimitTests.cs            # 11th refused, Retry-After, accounts unaffected
├── Feedback/FeedbackAntiforgeryTests.cs          # missing, stale after sign-in, fresh
├── Feedback/FeedbackDeliveryTests.cs             # outage, retry, claim, undelivered, unconfigured
├── Feedback/FeedbackRetentionTests.cs            # 90 days
├── Feedback/FeedbackRulesTests.cs                # unit: rules and schedule
└── Infrastructure/
    ├── FeedbackApiFixture.cs                     # recipient, worker off, limit raised, logs captured
    ├── TightFeedbackLimitFixture.cs              # feedback 3, account 5
    ├── FlakyMailFeedbackFixture.cs               # SwitchableEmailSender installed
    ├── UnconfiguredRecipientFixture.cs           # Feedback:Recipient empty
    ├── SwitchableEmailSender.cs
    └── CapturingLoggerProvider.cs                # what was logged, for the no-content assertions

frontend/
├── src/feedback/draft.ts                         # new: kinds, readPrefill, check, toRequest
├── src/api/feedback.ts                           # new: sendFeedback through send()
├── src/api/schema.d.ts                           # regenerated
├── src/routes/feedback.tsx                       # new
├── src/routes.ts                                 # + feedback
├── src/components/FormField.tsx                  # + multiline
├── src/components/SiteFooter.tsx                 # + two links
├── src/routes/search.tsx                         # + offer on zero results
├── src/styles/feedback.css, src/styles/tokens.css
├── tests/a11y/feedback.spec.ts                   # US1: kinds, states, focus, axe
├── tests/a11y/feedback-junk.spec.ts              # US2: hidden field, 429 wording
├── tests/a11y/feedback-entry.spec.ts             # US4: footer, search, prefill, signed in
├── tests/a11y/feedback-mail.spec.ts              # end to end through Mailpit
├── tests/a11y/pages.ts                           # + /feedback
├── tests/a11y/shell.spec.ts                      # footer links
├── tests/prerender/sharing.spec.ts               # /feedback absent from the sitemap
└── tests/unit/feedbackDraft.test.ts

CLAUDE.md                                         # gotchas: recipient, worker off in tests, snapshot
docs/ARCHITECTURE.md                              # folder layout, first background service
docs/BACKLOG.md                                   # 007 out of next features, its manual pass in
```

**Structure Decision**: The existing five-project backend and the existing frontend, unchanged in
shape. Feedback is a new feature folder in each backend project (`Feedback/`), beside `Book/`,
`Account/` and `Listening/`, because it belongs to none of them: it is open to anonymous visitors,
so it is not an account resource, and it is not about the catalogue. `NoStoreFilter` is reused from
`VoxLib.Api/Listening/` where it lives; moving it to a shared folder is a refactor for another
change. On the frontend, the pure rules are in `src/feedback/` so Node's test runner can import
them, and the page follows `register.tsx`'s shape.

## Risks for the implementer

- **Migration and snapshot on parallel branches** (R13). Generate `FeedbackMessages` as late as the
  tests allow; if `main` gained a migration since this branch was cut, delete this one with its
  snapshot change, rebase, and generate it again. Never hand-merge
  `VoxLibDbContextModelSnapshot.cs`. Check the new `Up` creates only `feedback_messages` and its two
  indexes.
- **Other shared files** that a parallel branch is likely to touch too: `Program.cs` (the rate
  limiter block in particular), `appsettings*.json`, `SiteFooter.tsx`, `pages.ts`, `schema.d.ts`
  (regenerate rather than merge), `CLAUDE.md` and `docs/BACKLOG.md`.
- **The worker in tests.** It must be off in every fixture that does not test it
  (`Feedback:DeliveryWorker:Enabled=false`), or a test asserting `Pending` races a tick.
- **The account rejection answer must not change.** `RateLimitTests` and `LockoutTests` already
  pin it; run them after touching `OnRejected`.
- **Client address behind a proxy.** `RemoteIpAddress` is the proxy's address once one exists, which
  merges every visitor into one budget for both policies. Forwarded headers belong to the first
  production deployment; recorded, not solved (R6).
- **The development rate limit.** Raise `RateLimit:FeedbackPerClientWindow` in
  `appsettings.Development.json`, or a second run of the browser suite meets `429` and looks like a
  broken form, as CLAUDE.md already warns for the account limit.

## Complexity Tracking

No constitution violations. One item recorded for visibility:

| Item                                                          | Why it is needed                                                                                                     | Simpler alternative rejected because                                                                                                       |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `FeedbackDeliveryWorker`, the API's first `BackgroundService` | FR-017 promises retries for at least 24 hours, and FR-022 deletion on time; both need something that runs on a clock | retrying on the next submission or at startup ties delivery to unrelated events; a quiet week would leave a message unsent for a week (R1) |
