# Manual verification: Audio Playback

**Feature**: `specs/005-audio-playback/` | **Date**: 2026-12-05

What no suite decides. Everything else in this feature is checked by `dotnet test`,
`pnpm --filter frontend test:unit` and `pnpm --filter frontend test:a11y`; these five passes are
here because a machine can confirm the mechanism and not the outcome. They are the five manual
passes in [quickstart.md](./quickstart.md#manual-passes), and they are task T082.

**What to do.** Run each pass on the devices its table names, then fill in the **Result** cell
for that row: what happened, in a sentence, and the date. Leave a cell empty rather than
guessing. After the passes, record the two readings at the end of this file, because both are
decided by what the passes found.

**Which devices.** A real iPhone with iOS Safari, a real Android phone with Chrome, and one
desktop browser. A simulator or an emulator does not count for passes 2 to 5: lock screens,
headphone buttons, `playbackRate` limits and Safari's mid-stream requests are exactly what they
fake. Headphones with a play/pause button, wired or Bluetooth, are needed for pass 2.

**Setup.** On a freshly rebuilt container, after `pnpm dev`, with the one-time reseed in the
quickstart done if the API warns about it. Open the site from the phones over the local network
or a tunnel, sign in with an account of your own, and use «Стратегія і тактика лідерства», the
one book with recordings. Its stand-in recordings speak an English marker at every minute naming
the chapter and the minute, so progress can be checked by ear.

**A phone cannot reach development storage as configured.** The API signs recording addresses
for `Audio:ServiceUrl`, which is `http://localhost:9000` in development, and covers come from
`Covers:PublicBaseUrl` on the same host; on a phone, `localhost` is the phone. Before the phone
passes, make storage reachable from the phone and point both settings at that address (for
example with `Audio__ServiceUrl` and `Covers__PublicBaseUrl` set for the API), or the player will
fail on its first request and the passes will measure nothing.

## 1. Screen readers (SC-006)

**Why it is not automated.** `player.spec.ts` and `player-controls.spec.ts` run axe signed in and
signed out with the player present, and assert names, roles, focus and the absence of a live
region announcing time. Whether a person who cannot see the screen can actually do everything is
a judgement only a screen reader user makes.

Walk every acceptance scenario of User Stories 1 and 2 in [spec.md](./spec.md) without sight or
a pointing device. Check in particular:

- a focused position slider is silent while audio plays (research R14), and arrows move it by
  10 seconds with the new point read in words;
- «Пауза» and «Відтворити» are understood as the player's state, not only as what the button
  will do (FR-029, see the first reading below);
- «Розгорнути програвач» says whether the view is open, and while it is open the page behind it
  cannot be reached;
- previous and next on the first and last chapter say why they do nothing, and focus stays on
  them;
- the speed select announces the new speed when it changes;
- an anonymous visitor is told an account is needed, and after signing in lands back on the
  book's listen control.

| Platform | How                                   | Result |
| -------- | ------------------------------------- | ------ |
| iOS      | VoiceOver, Safari                     |        |
| Android  | TalkBack, Chrome                      |        |
| Desktop  | NVDA with Firefox or Chrome, or macOS VoiceOver with Safari |        |

## 2. Lock screen and headphones (SC-007)

**Why it is not automated.** `player-media-session.spec.ts` invokes every Media Session handler
and checks the metadata. What a lock screen chooses to show from that, and whether headphone
buttons reach the page at all, is decided by the platform (research R15).

Start a chapter, lock the screen or switch away, and use the controls the platform offers. Then
use the headphones' button for play and pause, and the next and previous gestures if they have
them.

| Platform        | Play | Pause | Skip back | Skip forward | Previous | Next | Position | Book title | Cover | Headphones | Result |
| --------------- | ---- | ----- | --------- | ------------ | -------- | ---- | -------- | ---------- | ----- | ---------- | ------ |
| iOS Safari      |      |       |           |              |          |      |          |            |       |            |        |
| Android Chrome  |      |       |           |              |          |      |          |            |       |            |        |
| Desktop browser |      |       |           |              |          |      |          |            |       |            |        |

Write `shown`, `not shown` or `works`/`does not work` in each cell. iOS is expected to show the
10-second skips rather than previous and next (FR-019 reading in the plan). If the book title is
missing on a platform, research R15 moves it into `artist`; if the cover is missing, the fix is a
JPEG width.

## 3. Speed on iOS (research R16)

**Why it is not automated.** iOS Safari's ceiling for `playbackRate` with pitch preserved is not
documented, and Chromium, where the suite runs, plays far beyond 3×.

Play a chapter at 2,5× and then at 3×. Record whether speech is audible and whether its pitch is
natural. If iOS mutes or clamps above 2×, FR-018's range becomes a platform statement (plan,
post-design check).

| Platform   | Speed | Audible | Pitch natural | Result |
| ---------- | ----- | ------- | ------------- | ------ |
| iOS Safari | 2,5×  |         |               |        |
| iOS Safari | 3×    |         |               |        |

## 4. Recovery on iOS Safari (research R4)

**Why it is not automated.** `player-recovery.spec.ts` forces a storage `403` mid-play and an
expired grant, and proves the player resumes at the same point within a second. Chromium reads a
chapter through one long response, so it rarely meets an expired address at all; Safari issues
further range requests as it buffers, and whether its recovery can be heard is the open question.

With Safari's Web Inspector from a Mac, or a proxy, play a chapter past the fifteen-minute life
of its address without pausing, until Safari opens a new range request and storage answers
`403`. Record whether the recovery is audible: a gap, a repeated phrase, or nothing.

| Platform   | Expiry reached mid-play | Recovery audible | Result |
| ---------- | ----------------------- | ---------------- | ------ |
| iOS Safari |                         |                  |        |

## 5. The longest chapter end to end (SC-004)

**Why it is not automated.** The suite proves recovery at a point; it does not sit through three
hours with a pause in the middle.

Signed in, play «Частина 1, розділ 1» (3:04:56) from the start to the end with a one-hour pause
in the middle, taking no action other than pausing and resuming. The minute markers make the
position checkable by ear after the pause.

| Platform        | Reached the end | Resumed at the paused point | Interruptions heard | Result |
| --------------- | --------------- | --------------------------- | ------------------- | ------ |
| iOS Safari      |                 |                             |                     |        |
| Android Chrome  |                 |                             |                     |        |
| Desktop browser |                 |                             |                     |        |

## The two readings

The plan's post-design check records two places where the design reads the spec rather than
meeting its words literally, and leaves both to be decided here.

**«Пауза»/«Відтворити» as state (FR-029).** The play/pause button exposes state through its
name and sets no `aria-pressed` (research R14). If pass 1 finds the changing name unclear, the
alternative is a constant «Відтворення» with `aria-pressed`, and only one of the two.

Outcome:

**The residual rebuffer on recovery.** A browser that opens a new range request after its address
expired gets one recovery, at the cost of a short rebuffer. If pass 4 finds it audible on iOS,
the fallback in research R4, a stable API address answering `302` to a fresh signature, is a
change to `RecordingAccess` and `ListeningEndpoints`, not to the player's shape.

Outcome:
