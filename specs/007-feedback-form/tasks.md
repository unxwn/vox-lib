---
description: 'Task list for 007-feedback-form'
---

# Tasks: Feedback Form

**Input**: Design documents from `/specs/007-feedback-form/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Included, and not optional here. The constitution's fifth gate requires every
requirement to name what proves it, and [quickstart.md](./quickstart.md) maps every success
criterion to a named test class or spec. Every test task below is one the quickstart or the plan's
test list names.

**Organization**: Grouped by user story in the spec's priority order (P1 send a message, P2 junk,
P3 delivery and retention, P4 ways in), so each story can be built, tested and stopped at on its
own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: Which user story the task serves (US1 to US4)
- Every task names the exact file it touches

## Path Conventions

Web app, as `plan.md` fixes it: `backend/src/VoxLib.{Model,Orchestrator,Dal,Platform,Api}/`,
`backend/tests/VoxLib.Api.Tests/`, `frontend/src/`, `frontend/tests/`. Run every command from the
repository root; the package manager is pnpm.

## Reading the sequence

Three splits are deliberate:

- **`FeedbackIntake` is built in US1 and extended in US2.** US1 receives, stores and attempts; US2
  puts the hidden-field check in front of all of it. Before US2 the `extra` property is bound and
  ignored.
- **`FeedbackDelivery` makes one attempt in US1 and gains its passes in US3.** US1's message is
  already safe the moment it is stored (FR-013); US3 adds the due pass, the retention pass and the
  worker that runs them. Between the two, a failed email stays `Pending` with its next attempt
  scheduled, and nothing is lost.
- **The privacy note arrives with retention (US3), not with the form (US1)**, because the page must
  not promise 90 days before anything deletes at 90 days. Stopping after US1 or US2 ships a form
  without the note; that is a known, temporary gap, not an oversight.

The migration is generated in the foundational phase because every endpoint test needs the table,
but see the note on T011 before merging.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Configuration the rest reads.

- [x] T001 Add the `Feedback` section to `backend/src/VoxLib.Api/appsettings.json` (`Recipient` empty, `DeliveryWorker:Enabled` true) and to `backend/src/VoxLib.Api/appsettings.Development.json` (`Recipient` `feedback@vox-lib.local`, which only Mailpit receives), and add `RateLimit:FeedbackPerClientWindow` `100000` to the development file beside the account value, with a `//` note in the same style saying why (research R6, plan risks)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The domain, its table and its store, the reply address on outgoing mail, and the test
fixture. Nothing here is visible to a visitor.

**CRITICAL**: No user story work can begin until this phase is complete.

- [x] T002 [P] Create `backend/src/VoxLib.Model/Feedback/FeedbackKind.cs` (`Idea`, `BookRequest`, `Bug`), `DeliveryState.cs` (`Pending`, `Sent`, `Undelivered`), `FeedbackDraft.cs` and `FeedbackProblem.cs` with `FeedbackField` and `FeedbackProblemReason`, per section 2 of [data-model.md](./data-model.md)
- [x] T003 Create `backend/src/VoxLib.Model/Feedback/FeedbackRules.cs` (FR-004, FR-005): the five public limit constants and `Check(FeedbackDraft)` applying the rules table of [data-model.md](./data-model.md) after normalisation (trim; `\r\n` and `\r` to `\n` in the message; whitespace-only to null), at most one problem per field, lengths in UTF-16 code units, the reply address judged by `MailAddress.TryCreate`, fields of another kind ignored (research R8)
- [x] T004 [P] Create `backend/src/VoxLib.Model/Feedback/DeliverySchedule.cs`: delays 5 min, 30 min, 2 h, 6 h, 24 h; `Lease` 2 min; `MaxAttempts` 6; `RetentionPeriod` 90 days; `NextAttemptAfter(attemptsMade)` (research R2)
- [x] T005 Create `backend/src/VoxLib.Model/Feedback/FeedbackMessage.cs` with `Receive(draft, now)` (refuses an invalid draft, keeps only the kind's fields, starts `Pending` with `NextAttemptAt = now + Lease`), `RecordAttempt(succeeded, now)` per the state diagram in [data-model.md](./data-model.md), `PostponeUnconfigured(now)` (no attempt counted, `NextAttemptAt = now + Lease`), and `IsExpired(now)`. Every state change goes through these methods (Principle VII)
- [x] T006 [P] Create `backend/src/VoxLib.Model/Feedback/IFeedbackStore.cs` (`AddAsync`, `ClaimDueAsync`, `SaveDeliveryAsync`, `DeleteReceivedBeforeAsync`) and `FeedbackRecipient.cs` (`Address`, `IsConfigured`)
- [x] T007 [P] Add `string? ReplyTo = null` as the last parameter of `EmailMessage` in `backend/src/VoxLib.Model/Messaging/IEmailSender.cs`, and in `backend/src/VoxLib.Platform/Email/SmtpEmailSender.cs` add `mail.ReplyTo.Add(MailboxAddress.Parse(message.ReplyTo))` when it is present. No existing call site changes (research R3)
- [x] T008 [P] Create `backend/src/VoxLib.Dal/Feedback/FeedbackMessageDao.cs` with the columns of section 1 of [data-model.md](./data-model.md), and the mapping to and from `FeedbackMessage` beside it (one mapping, DAO to domain, in `.Dal`)
- [x] T009 Configure `feedback_messages` in `backend/src/VoxLib.Dal/Persistence/VoxLibDbContext.cs`: snake_case columns, `kind` and `delivery_state` through `HasConversion<string>()`, lengths as the table gives, `ix_feedback_messages_due` on `next_attempt_at` filtered `delivery_state = 'Pending'`, `ix_feedback_messages_received_at`, and a `DbSet<FeedbackMessageDao>`
- [x] T010 Create `backend/src/VoxLib.Dal/Feedback/FeedbackStore.cs` implementing `IFeedbackStore`: `ClaimDueAsync` as the single `UPDATE … WHERE id IN (SELECT … FOR UPDATE SKIP LOCKED) RETURNING *` of research R2, parameterised; `SaveDeliveryAsync` writing only the four delivery columns; `DeleteReceivedBeforeAsync` as one `DELETE` returning the count
- [x] T011 Generate the migration with `dotnet tool restore && dotnet ef migrations add FeedbackMessages --project backend/src/VoxLib.Dal` (no `--startup-project`, CLAUDE.md) into `backend/src/VoxLib.Dal/Persistence/Migrations/`, and check its `Up` creates only `feedback_messages` and its two indexes. **Before merging**: if `main` has gained a migration since this branch was cut (feature 008 adds some), delete this migration and its change to `VoxLibDbContextModelSnapshot.cs`, rebase, and generate it again; never hand-merge the snapshot (research R13)
- [x] T012 Register `IFeedbackStore` and a `FeedbackRecipient` built from `Feedback:Recipient` in `backend/src/VoxLib.Api/Program.cs`, and log `Feedback:Recipient is not configured; feedback is stored and not emailed.` as a warning at startup when it is empty (FR-019)
- [x] T013 [P] Create `backend/tests/VoxLib.Api.Tests/Infrastructure/CapturingLoggerProvider.cs` (keeps every log entry's level, message and exception) and `backend/tests/VoxLib.Api.Tests/Infrastructure/FeedbackApiFixture.cs` extending `AccountApiFixture`: calls the base `ConfigureHost`, sets `Feedback:Recipient` to `owner@feedback.test`, `Feedback:DeliveryWorker:Enabled` to `false` and `RateLimit:FeedbackPerClientWindow` to `100000`, installs the capturing provider, with a collection definition; plus helpers to read `feedback_messages` rows through `ReadAsync`
- [x] T014 [P] Create `backend/tests/VoxLib.Api.Tests/Feedback/FeedbackRulesTests.cs`, focused unit tests of `FeedbackRules.Check` (each row of the rules table at, below and above its limit; whitespace-only as empty; CRLF counted as one; a line break in each one-line field; the other kind's fields ignored) and of `DeliverySchedule` and `FeedbackMessage.RecordAttempt` (each delay, `Undelivered` on the sixth failure, `Sent` final, `PostponeUnconfigured` counting nothing)

**Checkpoint**: A valid message can be built, stored, claimed and deleted; mail can carry a reply
address. User stories can begin.

---

## Phase 3: User Story 1 - Send a message and know it arrived (Priority: P1) 🎯 MVP

**Goal**: Anyone can open `/feedback` from the footer, send an idea, a book request or a bug report,
see a confirmation, and the owner receives the email with a working reply.

**Independent Test**: Signed out, follow «Написати нам» with the keyboard alone, send one message
of each kind, hear each confirmation, and find each email in Mailpit with the right subject, fields
and `Reply-To`. Send an empty form and an over-long message and hear each error at its field.

### Backend for User Story 1

- [x] T015 [P] [US1] Create `backend/src/VoxLib.Orchestrator/Feedback/FeedbackMail.cs` building the `EmailMessage` of [contracts/email.md](./contracts/email.md): subject with the 120-character title cut, plain part with every label, `Номер` line and the reply hint, HTML part with every visitor value through `WebUtility.HtmlEncode` before line breaks become `<br>`, `ReplyTo` only when given (FR-015, FR-016, research R4)
- [x] T016 [US1] Create `backend/src/VoxLib.Orchestrator/Feedback/FeedbackDelivery.cs` with `AttemptAsync(FeedbackMessage, CancellationToken)`, emailing the configured recipient (FR-014): when the recipient is not configured, `PostponeUnconfigured` and a warning naming the id; otherwise send `FeedbackMail`'s message under a 10-second `CancellationTokenSource` of its own, `RecordAttempt` with the outcome, `SaveDeliveryAsync`, a `Warning` naming the id on failure and an `Error` naming the id on `Undelivered`. No log line carries visitor text or a reply address (FR-017, FR-018, research R1, R9)
- [x] T017 [US1] Create `backend/src/VoxLib.Orchestrator/Feedback/FeedbackIntake.cs` with `SubmitAsync(FeedbackDraft, CancellationToken)` returning `Accepted` or `Invalid(IReadOnlyList<FeedbackProblem>)`: `FeedbackRules.Check`, then `FeedbackMessage.Receive` with `TimeProvider`'s now, `AddAsync`, then `FeedbackDelivery.AttemptAsync` with `CancellationToken.None` (research R1: the visitor closing the tab must not cancel a half-done send). The answer never depends on the attempt (FR-013)
- [x] T018 [P] [US1] Create `backend/src/VoxLib.Api/Feedback/Contracts/Requests/FeedbackRequest.cs` per [contracts/feedback.yaml](./contracts/feedback.yaml), every property nullable, and `kind` a `string?`, **not** `FeedbackKind?`: the camelCase enum converter would refuse an unknown name with a bare `400` before the handler, losing the field sentence (FR-007, data-model.md section 4)
- [x] T019 [P] [US1] Create `backend/src/VoxLib.Api/Feedback/FeedbackValidation.cs` mapping each `FeedbackProblem` to the sentence in section 5 of [contracts/ui.md](./contracts/ui.md), keyed by the wire field name, as a validation problem titled «Перевірте введені дані» with detail «Деякі поля заповнено неправильно.» (FR-007). Limits read from `FeedbackRules`, never restated
- [x] T020 [P] [US1] Create `backend/src/VoxLib.Api/Feedback/FeedbackDefaults.cs` with `MaxRequestBodyBytes = 32 * 1024` (research R12)
- [x] T021 [US1] Create `backend/src/VoxLib.Api/Feedback/FeedbackEndpoints.cs` mapping `POST /api/feedback`: `AllowAnonymous`, `AntiforgeryGuard`, `NoStoreFilter` (from `VoxLib.Api.Listening`), `RequestSizeLimitAttribute(FeedbackDefaults.MaxRequestBodyBytes)` as metadata; builds a `FeedbackDraft` from the request, parsing `kind` case-sensitively against `idea`, `bookRequest` and `bug` (anything else is a null kind, which the rules report as `Missing` with the one sentence «Оберіть, про що ви пишете.»), calls `FeedbackIntake`, answers `202` with no body or the validation problem. No GET is mapped (FR-024)
- [x] T022 [US1] Register `FeedbackMail`, `FeedbackDelivery` and `FeedbackIntake` and call `MapFeedbackEndpoints()` in `backend/src/VoxLib.Api/Program.cs`
- [x] T023 [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Feedback/FeedbackSubmissionTests.cs` on `FeedbackApiFixture`: each kind answers `202` with no body, is stored with only its kind's fields and `Sent`, and produces exactly one email to `owner@feedback.test` with the subject of [contracts/email.md](./contracts/email.md) and `ReplyTo` equal to the reply address (or null without one) (SC-004); no email to the reply address ever (FR-020); a message containing `<script>`, `<a href="…">` and a `Bcc: x@y` line arrives HTML-encoded in the HTML part and adds no recipient (FR-016); `Cache-Control: no-store` and `X-Robots-Tag: noindex` on `202` and on `400` (SC-009); `GET /api/feedback` answers `405` (FR-024); the row has no column for an account, address or browser (FR-021)
- [x] T024 [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Feedback/FeedbackValidationTests.cs`: every row of section 5 of [contracts/ui.md](./contracts/ui.md) produces exactly its sentence under its field key; a field of another kind is ignored and not stored; the two `replyEmail` sentences equal what `POST /api/account/registrations` answers for the same address (FR-006); nothing is stored and nothing is sent for a refused message
- [x] T025 [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Feedback/FeedbackAntiforgeryTests.cs`: no header answers the antiforgery problem; a token fetched anonymously and then used after signing in on the same jar answers the antiforgery problem; a fresh token after that succeeds; an anonymous visitor with an anonymous token succeeds (FR-029, research R7)

### Frontend for User Story 1

- [x] T026 [US1] Once T022 is in and the API is running, regenerate `frontend/src/api/schema.d.ts` with `pnpm --filter frontend gen:api-types`
- [x] T027 [P] [US1] Create `frontend/src/feedback/draft.ts`: the three kinds and their address tokens (`idea`, `book`, `bug`) and wire names, the limits, `check(draft)` returning one sentence per field from section 5 of [contracts/ui.md](./contracts/ui.md) with the same normalisation and counting as the server (research R8), and `toRequest(draft, extra)` sending only the chosen kind's fields. Pure, no React, importable by Node's type stripping
- [x] T028 [P] [US1] Create `frontend/tests/unit/feedbackDraft.test.ts` with `node:test`: every sentence of section 5, limits at and over, whitespace-only as empty, CRLF counted as one, `toRequest` leaving out the other kinds' fields
- [x] T029 [P] [US1] Create `frontend/src/api/feedback.ts` with `sendFeedback(request)` calling `send('/api/feedback', 'POST', request)` from `frontend/src/api/account.ts`, never `fetch` directly, so the token renewal and single retry apply (CLAUDE.md antiforgery gotcha, FR-029). Relative path only
- [x] T030 [P] [US1] Extend `frontend/src/components/FormField.tsx` with `multiline` and `rows`, rendering a `<textarea>` with the same label, hint, `aria-invalid` and `aria-describedby` wiring, and an optional `inputRef` so a page can focus a field. Existing callers unchanged
- [x] T031 [US1] Add `route('feedback', 'routes/feedback.tsx')` to `frontend/src/routes.ts` before the catch-all, and create `frontend/src/routes/feedback.tsx` per sections 1, 2, 3, 6 and 7 of [contracts/ui.md](./contracts/ui.md): `meta` with the title and `noindex, nofollow`; the heading focused on a `PUSH` arrival (FR-033); the kind `fieldset` with «Ідея чи пропозиція» checked (FR-001, FR-002); each kind's fields with the labels and hints of section 3, every one a `FormField` (FR-003, FR-034), unmounted when hidden with their values kept in state (FR-008); `<form method="post" noValidate>`; on send, `check` first and, on errors, focus on the first failing field in source order (FR-035); `submitting` with the button disabled, a ref that refuses a second submit before the re-render lands, and «Надсилаємо повідомлення…» in the polite region (FR-010, FR-036); server field errors shown the same way; network and server failures in the alert region with focus left on the button and the text kept (FR-012), including an `invalid` result whose `errors` are empty, which is what `send()` returns when the antiforgery check refuses twice and must not leave the page silent; `sent` replacing the form with the confirmation, its heading focused, and «Написати ще одне повідомлення» returning to an empty form with focus on «Напишіть нам» (FR-011). No breadcrumb entry is added to `frontend/src/catalogue/breadcrumbs.ts`
- [x] T032 [P] [US1] Create `frontend/src/styles/feedback.css`, imported by `feedback.tsx` with `account.css`: the fieldset and legend as section 10 of [contracts/ui.md](./contracts/ui.md) describes, radios with their labels at the site's minimum target size, the textarea on the `.field__input` look, opaque fills, nothing outside `tokens.css` (add any new value there first; `check-design-tokens.mjs` refuses it anywhere else), no horizontal scroll at 320 px, visible under `forced-colors: active` (FR-038)
- [x] T033 [P] [US1] Add «Написати нам» → `/feedback` after «Про проєкт» in `frontend/src/components/SiteFooter.tsx` (FR-030, first half; section 9 of [contracts/ui.md](./contracts/ui.md))

### Tests for User Story 1

- [x] T034 [P] [US1] Create `frontend/tests/a11y/feedback.spec.ts` covering US1's acceptance scenarios: from the footer link, focus lands on «Напишіть нам» and the first Tab reaches the kind group; «Ідея чи пропозиція» checked; switching to each kind shows its fields with the labels of section 3, keeps focus on the radio, and switching back restores typed values; each kind sent by keyboard alone reaches the confirmation with focus on its heading and the right paragraph with and without a reply address; an empty send focuses the first failing field, which has `aria-invalid="true"` and its sentence in its description; a 4001-character message is refused with «… зараз 4001.» and nothing is cut; a double activation of send makes exactly one `POST /api/feedback` (FR-010, intercepted with `page.route` counting); a network failure (`route.abort`) and a `500` each show the failure text in the alert region with focus on the button and the text kept; the document has `robots` `noindex, nofollow` and no breadcrumb navigation; no `iframe` and no script from another origin on the page (FR-028); at a 320 px wide viewport, in `editing` with every error shown and in `sent`, `document.documentElement.scrollWidth` does not exceed the viewport, which is also what 400% zoom of a 1280 px window comes to (FR-038); axe zero critical and zero serious in `editing`, `editing` with errors, `submitting` and `sent`, signed out and signed in (SC-006). Reuse `support.ts` and `session-fixture.ts`
- [x] T035 [P] [US1] Add `{ name: 'the feedback page', path: '/feedback', settled: 'h1' }` to `PAGES_IN_SCOPE` in `frontend/tests/a11y/pages.ts`, which puts the page under `contrast.spec.ts` (zero `color-contrast` incompletes), `target-size.spec.ts`, `typography.spec.ts` and `high-contrast.spec.ts` (FR-038); and extend the footer test in `frontend/tests/a11y/shell.spec.ts` to expect «Написати нам»
- [x] T036 [P] [US1] Create `frontend/tests/a11y/feedback-mail.spec.ts`: send a book request with a unique token in the title and a reply address from the page, then poll `http://localhost:8025/api/v1/search?query=…` for at most 10 s and assert the subject, the `To` of `feedback@vox-lib.local`, the `ReplyTo`, and the token in the text body (SC-004, end to end through the development mail path)
- [x] T037 [P] [US1] Extend `frontend/tests/prerender/sharing.spec.ts` to assert `/feedback` is neither an emitted document nor listed in `sitemap.xml` (FR-025, SC-009)

**Checkpoint**: A visitor can write to the owner and the owner can reply. This is the MVP; it is
worth stopping at only once US2 follows soon, because the form is open to scripts until then.

---

## Phase 4: User Story 2 - Automated junk does not reach the owner (Priority: P2)

**Goal**: The hidden field drops junk silently, and each address can send 10 messages an hour,
counted apart from the account limit.

**Independent Test**: Post with `extra` filled and confirm `202`, nothing stored, nothing sent.
Send eleven messages from one address and confirm the eleventh is refused with the minutes to wait,
while signing in still works. With a screen reader and the keyboard, never meet the hidden field.

### Implementation for User Story 2

- [ ] T038 [US2] Extend `backend/src/VoxLib.Orchestrator/Feedback/FeedbackIntake.cs`: `SubmitAsync` takes the `extra` value and, when it is not empty after trimming, returns `Dropped` **before** any validation, storing and sending nothing, with one `Information` line «Dropped a feedback submission that filled the hidden field.» and no content (FR-026, research R5)
- [ ] T039 [US2] Map `Dropped` in `backend/src/VoxLib.Api/Feedback/FeedbackEndpoints.cs` to exactly the `202` an accepted message gets, same headers, no body
- [ ] T040 [US2] Add the rate limit: `ByClientPolicy = "feedback-by-client"`, `MessagesPerClientWindow = 10` and `ClientWindow = 1 hour` in `backend/src/VoxLib.Api/Feedback/FeedbackDefaults.cs`; the fixed-window policy partitioned by `RemoteIpAddress` and sized from `RateLimit:FeedbackPerClientWindow` in `backend/src/VoxLib.Api/Program.cs`; `RequireRateLimiting` on the endpoint only, not on the antiforgery token request (FR-027, research R6)
- [ ] T041 [US2] Create `backend/src/VoxLib.Api/Feedback/FeedbackProblems.cs` with `TooManyMessages(retryAfter)` as [contracts/feedback.yaml](./contracts/feedback.yaml) words it (minutes rounded up), and add one branch at the top of `options.OnRejected` in `backend/src/VoxLib.Api/Program.cs`: when the endpoint's `EnableRateLimitingAttribute.PolicyName` is the feedback policy, write that problem and `Retry-After` from the lease's `MetadataName.RetryAfter`, falling back to the window. The account path below it is left exactly as it is
- [ ] T042 [US2] Add the hidden field of section 8 of [contracts/ui.md](./contracts/ui.md) to `frontend/src/routes/feedback.tsx` and its off-screen rule to `frontend/src/styles/feedback.css`; read its value from the element (a ref) when sending and pass it to `toRequest` as `extra`
- [ ] T043 [US2] Show a `429`'s `detail` in the alert region of `frontend/src/routes/feedback.tsx`, focus left on the button and the text kept (US2 scenario 3)

### Tests for User Story 2

- [ ] T044 [P] [US2] Create `backend/tests/VoxLib.Api.Tests/Feedback/FeedbackJunkTests.cs`: `extra` filled on a valid message and on an invalid one both answer `202` with the same headers and empty body as a real acceptance; no row, no email; exactly one `Information` entry saying a submission was dropped, carrying none of the submitted text (from `CapturingLoggerProvider`, T013); an `extra` of only spaces is treated as empty and the message is accepted
- [ ] T045 [P] [US2] Create `backend/tests/VoxLib.Api.Tests/Infrastructure/TightFeedbackLimitFixture.cs` (feedback limit 3, account limit 5, as `TightRateLimitFixture` has it) and `backend/tests/VoxLib.Api.Tests/Feedback/FeedbackRateLimitTests.cs`: the fourth message in the window answers `429` with «Забагато повідомлень», a `Retry-After` between 1 and 3600, and a detail naming whole minutes; junk submissions count toward the limit; after the feedback limit is reached, `POST /api/account/session` still answers as it would; and the other way round, after the account limit is reached, a message is still accepted (US2 scenario 4). Then run the existing `RateLimitTests` and `LockoutTests` unchanged to prove the account answer did not move (FR-027, SC-005)
- [ ] T046 [P] [US2] Create `frontend/tests/a11y/feedback-junk.spec.ts`: Tab and Shift+Tab through the whole page never focus `[name="extra"]`; the accessibility snapshot of `main` contains no «Не заповнюйте це поле»; axe reports nothing for it; the field adds no horizontal scroll at 320 px; filling it with `page.evaluate` and sending shows the normal confirmation and no message with the test's token reaches Mailpit; a `429` fulfilled by `page.route` shows its `detail` in the alert region with focus on the send button and the text kept (FR-026, FR-037)

**Checkpoint**: The form is safe to leave open to the internet.

---

## Phase 5: User Story 3 - No message is ever lost, and none is kept for ever (Priority: P3)

**Goal**: Failed emails are retried on schedule, undelivered ones are flagged, every message is
deleted after 90 days, and the page says so.

**Independent Test**: With mail broken, send and see the confirmation; the row is `Pending`. Restore
mail, drive one pass, and exactly one email arrives. Keep mail broken through six attempts and see
`Undelivered` and an error. A row received 91 days ago is gone after one pass.

### Implementation for User Story 3

- [ ] T047 [US3] Add `DeliverDueAsync(CancellationToken)` (claim a batch with `ClaimDueAsync(now, DeliverySchedule.Lease, 20)`, `AttemptAsync` each in turn) and `ForgetExpiredAsync(CancellationToken)` (`DeleteReceivedBeforeAsync(now - RetentionPeriod)`, logging the count when it is not zero) to `backend/src/VoxLib.Orchestrator/Feedback/FeedbackDelivery.cs` (FR-017, FR-022)
- [ ] T048 [US3] Create `backend/src/VoxLib.Api/Feedback/FeedbackDeliveryWorker.cs`, a `BackgroundService` with a one-minute `PeriodicTimer` on `TimeProvider` that, each tick, opens a scope and calls `DeliverDueAsync` then `ForgetExpiredAsync`, logging and surviving any exception so one bad tick never stops the loop
- [ ] T049 [US3] Register the worker with `AddHostedService` in `backend/src/VoxLib.Api/Program.cs` only when `Feedback:DeliveryWorker:Enabled` is not `false`
- [ ] T050 [US3] Add the privacy note of section 1 of [contracts/ui.md](./contracts/ui.md) before the send button in `frontend/src/routes/feedback.tsx`, and assert its text in `frontend/tests/a11y/feedback.spec.ts` (FR-023)

### Tests for User Story 3

- [ ] T051 [P] [US3] Create `backend/tests/VoxLib.Api.Tests/Infrastructure/SwitchableEmailSender.cs` (fails until `Works = true`, records what it sent), `backend/tests/VoxLib.Api.Tests/Infrastructure/FlakyMailFeedbackFixture.cs` (a `FeedbackApiFixture` with the switchable sender installed in place of the recording one) and `backend/tests/VoxLib.Api.Tests/Infrastructure/UnconfiguredRecipientFixture.cs` (a `FeedbackApiFixture` with `Feedback:Recipient` empty), each with its collection definition
- [ ] T052 [US3] Create `backend/tests/VoxLib.Api.Tests/Feedback/FeedbackDeliveryTests.cs`: with the sender failing, the visitor gets `202` and the row is `Pending`, one attempt, next attempt about 5 minutes on (US3 scenario 1); with `next_attempt_at` written into the past and the sender working, one `DeliverDueAsync` sends exactly one email and marks `Sent` (SC-003); a second pass sends nothing (FR-017); a row whose lease has not ended is not claimed; two concurrent `DeliverDueAsync` calls send one email; six failed attempts leave `Undelivered` with an `Error` naming the id and no visitor text in any captured log line (FR-018, research R9); with no recipient configured, messages are accepted, stay `Pending` with zero attempts, and a warning is logged (FR-019)
- [ ] T053 [P] [US3] Create `backend/tests/VoxLib.Api.Tests/Feedback/FeedbackRetentionTests.cs`: rows received 90 days and one minute ago in each of the three states are deleted by one `ForgetExpiredAsync`, a row received 89 days ago is kept (FR-022, SC-007)

**Checkpoint**: The owner can rely on hearing every message, and nothing personal outlives its
purpose.

---

## Phase 6: User Story 4 - Ask from where the need arises (Priority: P4)

**Goal**: The search empty state and the footer bug link open the form with the facts filled, and a
signed-in person finds their address offered.

**Independent Test**: Search for a missing book and follow the offer to a titled book request; from
a book page follow «Повідомити про помилку» to a bug report naming that page; sign in and find the
account address in the reply field with its hint; clear it and send without a reply address.

### Implementation for User Story 4

- [ ] T054 [P] [US4] Add `readPrefill(URLSearchParams)` to `frontend/src/feedback/draft.ts` per section 4 of [contracts/ui.md](./contracts/ui.md) (unknown `kind` ignored; `from` only as a same-site path, the `returnPath` rule of `sign-in.tsx`), and cover it in `frontend/tests/unit/feedbackDraft.test.ts`
- [ ] T055 [US4] In `frontend/src/routes/feedback.tsx`, apply `readPrefill` to the initial draft, and fill `replyEmail` from `useSession()` when the session resolves as signed in and the field has not been changed (`replyTouched`), with the hints of section 3 of [contracts/ui.md](./contracts/ui.md); neither moves focus nor announces (FR-009, FR-032)
- [ ] T056 [P] [US4] Add «Повідомити про помилку» → `/feedback?kind=bug&from={encoded pathname}` (without `from` on `/feedback` itself) to `frontend/src/components/SiteFooter.tsx`, reading the path with `useLocation` (FR-030)
- [ ] T057 [P] [US4] Add the paragraph with «Не знайшли потрібну книжку? Попросіть її додати» → `/feedback?kind=book&title={encoded term}` after the catalogue link in the zero-results block of `frontend/src/routes/search.tsx` (FR-031)

### Tests for User Story 4

- [ ] T058 [P] [US4] Create `frontend/tests/a11y/feedback-entry.spec.ts`: a search with no results offers the link and one activation opens a book request with the term as the title (SC-008); the offer is absent when there are results; «Повідомити про помилку» from a book page opens a bug report whose page field holds that path, and from `/search?q=x` holds `/search` without the query; `?kind=nonsense` and `?from=//evil.example` are ignored; signed in (via `session-fixture.ts`), the reply field holds the account address with its hint, a cleared field stays cleared after the session resolves, and the confirmation then says no reply is possible; a page that signs in on another page of the same context after loading the form still sends successfully (the stale token is renewed, FR-029); axe zero critical and zero serious on each prefilled state; extend the footer test in `frontend/tests/a11y/shell.spec.ts` to expect «Повідомити про помилку» with its `from`
- [ ] T059 [P] [US4] Extend `backend/tests/VoxLib.Api.Tests/Feedback/FeedbackSubmissionTests.cs` with a signed-in sender: the stored row and the email carry only the reply address the request gave, and nothing else identifies the account (US4 scenario 6, FR-021)

**Checkpoint**: All four stories work independently and together.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T060 [P] Add to `CLAUDE.md` the gotchas this feature creates: production must set `Feedback:Recipient` or messages are stored and never mailed; `Feedback:DeliveryWorker:Enabled=false` in every test fixture that does not test the worker; the feedback rate limit is in memory and separate from the account one, and the development value is raised for the browser suite; a migration on a parallel branch is regenerated after rebasing, never merged in the snapshot (research R13). Then run `pnpm exec prettier --write CLAUDE.md`
- [ ] T061 [P] Update `docs/ARCHITECTURE.md`: the `Feedback/` lines in section 9's folder layout, and a short note that `FeedbackDeliveryWorker` is the API's first background service and why it is a timer rather than a queue (research R1)
- [ ] T062 [P] Update `docs/BACKLOG.md`: remove «007 feedback form» from the next features, and add a 007 row to the deferred manual passes table (the passes of T063)
- [ ] T063 [P] Write `specs/007-feedback-form/manual-verification.md` in the form `005-audio-playback` used, with a result per platform for the three manual passes in [quickstart.md](./quickstart.md): screen readers (SC-001, SC-006), reply from a real mailbox (SC-004), Safari AutoFill and the hidden field (research R5)
- [ ] T064 Run the CI parity set from the repository root: `dotnet format backend/VoxLib.slnx --verify-no-changes`, `dotnet test backend/VoxLib.slnx`, `pnpm --filter frontend test:unit`, `pnpm format:check && pnpm lint && pnpm build`
- [ ] T065 Run `pnpm --filter frontend test:a11y` in full on a freshly restarted API (both limiters are in memory, CLAUDE.md) and confirm zero critical and zero serious violations and zero `color-contrast` incompletes, signed in and signed out
- [ ] T066 Walk [quickstart.md](./quickstart.md) end to end: the `curl` send and junk checks, the `413` for a 40 KB body (research R12), the stored-copy query, and the mail outage by stopping and starting Mailpit; correct anything it gets wrong
- [ ] T067 Before opening the pull request, repeat the T011 check against the current `main`: if a migration landed there, regenerate this one after rebasing, and rerun `dotnet test`
- [ ] T068 Carry out the manual passes recorded in T063 on real devices and fill in their results (deferred to the end with the other features' passes, docs/BACKLOG.md)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none
- **Foundational (Phase 2)**: Setup. **Blocks every story**
- **US1 (Phase 3)**: Foundational. The MVP
- **US2 (Phase 4)**: US1, because it extends `FeedbackIntake`, the endpoint and the page
- **US3 (Phase 5)**: US1 (`FeedbackDelivery.AttemptAsync` and the page). Independent of US2
- **US4 (Phase 6)**: US1 (the page and `draft.ts`). Independent of US2 and US3
- **Polish (Phase 7)**: everything above it

### Within Each User Story

- Backend: model, then orchestrator, then contracts and endpoint, then `Program.cs`, then tests
- Frontend: regenerate `schema.d.ts` after an API shape change, before the code that reads it;
  `draft.ts` before the route; styles after what they style

### Parallel Opportunities

- **Foundational**: T002, T004, T006, T007 and T008 together; then T013 and T014 alongside T009 to
  T012
- **US1 backend**: T015, T018, T019 and T020 together; T023, T024 and T025 together once T022 is in
- **US1 frontend**: T027, T028, T029, T030, T032 and T033 together after T026; T034 to T037
  together after T031
- **US2**: T044, T045 and T046 together once T038 to T043 are in
- **US3**: T051 alongside T047 to T050; T053 alongside T052
- **US4**: T054, T056 and T057 together; T058 and T059 together
- **Across stories**: with US1 done, US3's backend (T047 to T049) and US4's frontend (T054 to T057)
  touch different files and can proceed alongside US2
- **Polish**: T060 to T063 together

---

## Parallel Example: User Story 1

```bash
# The independent backend pieces, together:
Task: "Create backend/src/VoxLib.Orchestrator/Feedback/FeedbackMail.cs"
Task: "Create backend/src/VoxLib.Api/Feedback/Contracts/Requests/FeedbackRequest.cs"
Task: "Create backend/src/VoxLib.Api/Feedback/FeedbackValidation.cs"
Task: "Create backend/src/VoxLib.Api/Feedback/FeedbackDefaults.cs"

# Then the three endpoint test classes, together:
Task: "Create backend/tests/VoxLib.Api.Tests/Feedback/FeedbackSubmissionTests.cs"
Task: "Create backend/tests/VoxLib.Api.Tests/Feedback/FeedbackValidationTests.cs"
Task: "Create backend/tests/VoxLib.Api.Tests/Feedback/FeedbackAntiforgeryTests.cs"

# Once schema.d.ts is regenerated, the page-side pieces, together:
Task: "Create frontend/src/feedback/draft.ts"
Task: "Create frontend/tests/unit/feedbackDraft.test.ts"
Task: "Create frontend/src/api/feedback.ts"
Task: "Extend frontend/src/components/FormField.tsx with multiline"
Task: "Create frontend/src/styles/feedback.css"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1 and Phase 2: configuration, domain, table, store, reply address, fixture
2. Phase 3: US1
3. **Stop and validate**: the three endpoint test classes and `FeedbackRulesTests` green, and
   `feedback.spec.ts`, `feedback-mail.spec.ts` and the `pages.ts` specs green. A visitor can write
   to the owner and the owner can reply

### Incremental Delivery

1. US1, sending, is the MVP, but should not be deployed to the open internet without US2
2. US2 closes the form to scripts
3. US3 makes delivery survive an outage and makes the 90-day promise true, and adds the sentence
   that makes it
4. US4 puts the form where the need arises

### Where to push back

The plan names four readings in its post-design check. The one most likely to matter in practice is
the duplicate after a crash between sending and recording (FR-017): if the owner ever sees doubled
emails, the cause is the provider accepting a message the site then failed to record, and the fix
is a provider-side idempotency key, not a change to the schedule.

---

## Notes

- `[P]` means a different file and no dependency on an unfinished task
- Commit after each task or logical group; the branch is squashed on merge
- Every new piece of interface copy is Ukrainian, and the contract's wording is what the browser
  specs and the validation tests assert (FR-007, FR-038)
- No visual value is written outside `tokens.css`
- The form's region and the confirmation sit on the opaque page column; any new surface behind
  text must be opaque too, or contrast checks turn incomplete and the suite stays green while
  checking nothing
- `react-router dev` caches `critical.css` across stylesheet changes, and a new import can bring
  `504 (Outdated Optimize Dep)`. Both are a dev-server restart
- After restarting `pnpm dev`, wait for `curl -s localhost:5080/health` before opening a page
