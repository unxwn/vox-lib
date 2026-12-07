# Manual verification: Feedback Form

**Feature**: `specs/007-feedback-form/` | **Date**: 2026-12-07

What no suite decides. Everything else in this feature is checked by `dotnet test`,
`pnpm --filter frontend test:unit` and `pnpm --filter frontend test:a11y`; these three passes are
here because a machine can confirm the mechanism and not the outcome. They are the manual passes in
[quickstart.md](./quickstart.md#manual-passes), and they are task T068.

**What to do.** Run each pass on the devices its table names, then fill in the **Result** cell for
that row: what happened, in a sentence, and the date. Leave a cell empty rather than guessing.

**Which devices.** A real iPhone with iOS Safari, a real Android phone with Chrome, and one desktop
browser. A simulator or an emulator does not count: screen reader behaviour and AutoFill are exactly
what they fake.

**Setup.** After `pnpm dev`, with Mailpit at http://localhost:8025 collecting what the form sends.
Open the site from the phones over the local network or a tunnel. Pass 2 needs a mailbox you can
reply from, so set `Feedback:Recipient` for the API to that address and make the development mail
settings reach a real provider for the pass.

## 1. Screen readers (SC-001, SC-006)

**Why it is not automated.** `feedback.spec.ts` runs axe in every state, signed in and out, and
asserts names, roles, focus and the polite and alert regions. Whether a person who cannot see the
screen can do everything is a judgement only a screen reader user makes.

For each of the three kinds, without sight or a pointing device: arrive from the footer link and hear
the heading, choose the kind, fill the fields, send, and hear the confirmation. Then send an empty
form and hear the first error at its field. In browse mode, read the whole page and confirm the
hidden field is never reached and its label «Не заповнюйте це поле» is never read.

| Platform | How                                                         | Result |
| -------- | ----------------------------------------------------------- | ------ |
| iOS      | VoiceOver, Safari                                           |        |
| Android  | TalkBack, Chrome                                            |        |
| Desktop  | NVDA with Firefox or Chrome, or macOS VoiceOver with Safari |        |

## 2. Reply from a real mailbox (SC-004)

**Why it is not automated.** `FeedbackSubmissionTests` and `feedback-mail.spec.ts` prove the message
carries `Reply-To`. Whether a real mail client turns that into a reply addressed to the visitor is
decided by the client.

Send a message with a reply address you control from a second mailbox. In the owner's mailbox, press
reply and read the recipient of the draft.

| Mail client | Reply addressed to the visitor | Subject readable | Result |
| ----------- | ------------------------------ | ---------------- | ------ |
|             |                                |                  |        |

## 3. AutoFill and the hidden field (research R5)

**Why it is not automated.** The hidden field is named `extra` and has `autocomplete="off"` so no
engine maps it to anything, but how Safari AutoFill treats an off-screen field is the platform's.

On iOS Safari with a contact card that has a homepage, company and nickname, fill the form with
AutoFill and send. Check in Mailpit or the table that the message arrived and was not dropped.

| Platform   | Message arrived | Hidden field stayed empty | Result |
| ---------- | --------------- | ------------------------- | ------ |
| iOS Safari |                 |                           |        |
