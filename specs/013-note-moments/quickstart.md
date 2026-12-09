# Quickstart: Validating Note Moments and Drafts

## Prerequisites

- The dev container, with the database, SeaweedFS and Mailpit up, and a development database
  whose «Стратегія і тактика лідерства» has recordings (CLAUDE.md: reseed per
  `specs/005-audio-playback/quickstart.md` if the book offers no way to listen).
- No migration is needed for this feature.
- `pnpm dev` started detached, `curl -s localhost:5080/health` answering, the web server warmed
  with one visit (CLAUDE.md).

## Automated checks

```bash
dotnet test backend/VoxLib.slnx --filter "FullyQualifiedName~Notes"
pnpm --filter frontend test:unit
pnpm --filter frontend exec playwright test tests/a11y/note-moments.spec.ts tests/a11y/note-drafts.spec.ts tests/a11y/notes.spec.ts
```

Then the full gate, as CI runs it:

```bash
dotnet format backend/VoxLib.slnx --verify-no-changes
dotnet test backend/VoxLib.slnx
pnpm format:check && pnpm lint && pnpm build
pnpm --filter frontend test:a11y
```

Run the browser suite once, not repeatedly: the account rate limit counts every sign-in from the
shared client address (CLAUDE.md); restart the API to reset it.

## The API by hand

With a signed-in browser's cookies and antiforgery token (as in
`specs/011-site-redesign-2/quickstart.md`):

1. `PUT /api/account/notes/{slug}/{id}` with `{ "chapterPosition": 1, "offsetSeconds": 760,
   "text": "…" }` → 200; `GET` lists the note under chapter 1, `createdAt` unchanged.
2. The same with `"chapterPosition": 99` → 400, `errors.chapterPosition`; the note is unchanged.
3. The same with only `{ "text": "…" }` → 400 naming `chapterPosition` and `offsetSeconds`.

## By hand in a browser (what tests cannot see)

1. **Preview leaves the place alone.** Play chapter 2 to about 5:00, open «Нотатка», open the
   moment, press «−15 с», then «Прослухати». Three seconds play from 4:45 and stop. Close the editor
   and the sheet: playback resumes at 5:00. In the network panel, no `PUT
   /api/account/listening-positions/…` carries an offset from the preview.
2. **Lock screen** (Android Chrome or iOS Safari): after a preview, the media notification shows the
   book, paused, not a three-second clip. Pressing play there plays the book from its place and
   stops any preview.
3. **iOS**: «Прослухати» plays on the first press after the page loads (the preview element is
   unlocked inside the press).
4. **Screen reader** (VoiceOver and TalkBack): in the editor, a nudge says «Момент: …» once; moving
   the slider says only its value; the chapter choice says «Розділ …, з початку».
5. **Draft round trip**: write a note, sign out in another tab, press «Зберегти нотатку»; the
   message takes focus. Press «Увійти і зберегти», sign in: the book page opens with the sheet, the
   text and the moment restored, and nothing saved. Close the tab instead, and the draft is gone.
6. **Clipboard**: «Скопіювати текст» puts the text on the clipboard in Chrome, Firefox and Safari;
   with clipboard permission denied (Chrome site settings), the field's text is selected and the
   refusal sentence is shown.
7. **Forced colours** (Windows high contrast or Chrome's emulation): every editor control has a
   visible boundary and the slider's thumb is visible.
