# Manual verification: Sleep Timer

**Feature**: `specs/009-sleep-timer/` | **Date**: 2026-12-06

What no suite decides. Everything else in this feature is checked by
`pnpm --filter frontend test:unit` and `pnpm --filter frontend test:a11y`; these two passes are the
manual passes in [quickstart.md](./quickstart.md#manual-passes), and they are deferred with the
other features' passes to the end-of-roadmap session in `docs/BACKLOG.md`.

**What to do.** Run each pass on the devices its table names, then fill in the **Result** cell for
that row: what happened, in a sentence, and the date. Leave a cell empty rather than guessing. A
simulator or an emulator does not count for either pass.

**Setup.** As in [005's manual verification](../005-audio-playback/manual-verification.md): a
freshly rebuilt container after `pnpm dev`, the phones on the same network or a tunnel, and an
account of your own. Use «Стратегія і тактика лідерства», the one book with recordings; its
stand-in recordings speak an English marker at every minute, so the position can be checked by ear.

**A phone cannot reach development storage as configured.** The API signs recording addresses for
`Audio:ServiceUrl`, which is `http://localhost:9000` in development, and covers come from
`Covers:PublicBaseUrl` on the same host; on a phone, `localhost` is the phone. Before pass 1, make
storage reachable from the phone and point both settings at that address (for example with
`Audio__ServiceUrl` and `Covers__PublicBaseUrl` set for the API), or the player will fail on its
first request and the pass will measure nothing.

## 1. Locked screen (SC-003)

**Why it is not automated.** The suite moves a fake clock in Chromium. Whether a phone with its
screen locked wakes the page late, throttles its timers, or never runs them is the platform's
decision, and the page keeps no timer of its own that survives that: the stop rides on the audio
element's own events (research R2).

Sign in, start a chapter, open the expanded player, choose «15 хвилин», lock the screen and wait.
Record when playback actually stopped, counted from the moment the timer was due. Pass: within one
minute after it. Record also whether the fade was heard in the last ten seconds. It is expected
not to be on iOS, where Safari ignores `volume` (research R5).

| Platform       | Stopped how long after due | Within a minute | Fade heard | Result |
| -------------- | -------------------------- | --------------- | ---------- | ------ |
| iOS Safari     |                            |                 |            |        |
| Android Chrome |                            |                 |            |        |

## 2. Screen readers (SC-006)

**Why it is not automated.** `player-sleep-timer.spec.ts` runs axe with the menu open and closed
and asserts names, roles, focus and what the live region says. Whether a person who cannot see the
screen can set, check and trust the timer is a judgement only a screen reader user makes.

Walk every acceptance scenario of User Stories 1 and 2 in [spec.md](./spec.md) without sight or a
pointing device. Check in particular:

- the pill is announced as a menu button, with its state («Таймер сну: ще 14 хвилин»);
- each item says whether it is chosen;
- the countdown is never read on its own while the timer runs;
- the stop is announced once, «Таймер сну зупинив відтворення.», and under «До кінця розділу» the
  next chapter's title is not announced;
- after the stop, focus is where it was.

| Platform | How                                                         | Result |
| -------- | ----------------------------------------------------------- | ------ |
| iOS      | VoiceOver, Safari                                           |        |
| Android  | TalkBack, Chrome                                            |        |
| Desktop  | NVDA with Firefox or Chrome, or macOS VoiceOver with Safari |        |
