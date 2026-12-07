# Handoff: US1 and US2 done (T001 to T046)

Phases 1 to 4 are built, ticked in tasks.md and committed. Start at T047 (US3).

## Done

- Domain in `VoxLib.Model/Feedback/`, table and store in `VoxLib.Dal/Feedback/`, migration
  `FeedbackMessages` (generated against the current snapshot, after 008's `SavedBooks`).
- `FeedbackMail`, `FeedbackDelivery.AttemptAsync` and `FeedbackIntake.SubmitAsync(draft, extra, ct)` in
  `VoxLib.Orchestrator/Feedback/`. `FeedbackOutcome` is `Accepted`, `Invalid`, `Dropped`.
- `POST /api/feedback` with the antiforgery guard, `NoStoreFilter`, a 32 KB limit and the
  `feedback-by-client` policy (10 an hour, `RateLimit:FeedbackPerClientWindow`). `OnRejected` has one
  feedback branch on top; the account path below it is untouched.
- Page at `/feedback`, `draft.ts`, `api/feedback.ts`, `FormField` with `multiline`, footer link
  «Написати нам». Hidden field and the 429 text are in. No privacy note yet (T050).
- Tests: backend 368 passing in the whole suite; frontend unit 149; Playwright for the feedback specs,
  shell, contrast, target-size, typography, high-contrast and prerender sharing all green.

## Deviations

- `SmtpEmailSender` uses `MailboxAddress.TryParse` for `ReplyTo`, not `Parse`: an address .NET's
  `MailAddress` accepts and MimeKit does not must cost the owner the one-click reply, not the message.
- `FeedbackDelivery` logs a failed attempt by the exception's type name only, never its message, because
  a mail library may build that message from the very reply address (FR-018).
- `FeedbackIntake` swallows an exception from the first delivery attempt (logs an error with the id) so
  the answer never depends on it (FR-013).
- `TightFeedbackLimitFixture` has no collection definition. A fixed window is spent for good, so
  `FeedbackRateLimitTests` builds one fixture per test (`IAsyncLifetime`) instead of sharing one.
- The radios are the player's pattern: the native input laid over the whole row at `opacity: 0`, with a
  drawn `.feedback__mark`. A native radio is 20px and fails `target-size.spec.ts`.
- Subject cut: the title is 119 characters plus «…», so the cut title is 120 in all.

## Surprising

- `dotnet watch` hot reload left the API half-updated after a signature change (MissingMethodException on
  `FeedbackIntake.SubmitAsync`). Restart the API after changing a method signature in Orchestrator.
- `getByLabel` finds the hidden field even though it is `aria-hidden`; use `getByRole('textbox', ...)`
  to ask about the accessibility tree, and `ariaSnapshot()` for the whole of it.
- `FeedbackApiFixture` already sets `Feedback:DeliveryWorker:Enabled=false`, and `FeedbackStore.ClaimDueAsync`
  was checked by hand (claims once, a second call returns nothing); `FeedbackDeliveryTests` should prove it.
- `FeedbackDelivery` has a public constructor over `IFeedbackStore`, `FeedbackMail`, `IEmailSender`,
  `FeedbackRecipient`, `TimeProvider` and a logger; tests get it from `fixture.Services` in a scope.

## Dev servers

`pnpm dev` is running from `/workspaces/vox-lib` (API 5080, web 5173), started detached with its log in
the session scratchpad, on the code as committed. The previous servers on those ports belonged to the
008 worktree and were stopped as instructed. Nothing on 5090 was touched. Mailpit is up on 8025 and
holds a few messages from the browser specs and one `curl` check.
