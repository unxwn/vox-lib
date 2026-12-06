# Quickstart: Verifying the Sleep Timer

**Feature**: `specs/009-sleep-timer/` | **Date**: 2026-12-06

What to run and what to expect, per user story and success criterion. Shapes live in
[contracts/ui.md](contracts/ui.md), rules in [data-model.md](data-model.md), reasons in
[research.md](research.md).

## Prerequisites

No container rebuild, no reseed, no migration, no API change. The development catalogue's
«Стратегія і тактика лідерства» (eight chapters, «Вступ» 27:40 first) is the book for every check.

```bash
pnpm dev                                   # API on :5080, web on :5173
until curl -sf localhost:5080/health; do sleep 1; done
curl -s localhost:5173/ > /dev/null        # warm the web server once, after the API answers
```

After a stylesheet change, confirm the dev server serves it before running Playwright, and
restart `pnpm dev` if not (CLAUDE.md, critical.css caching):

```bash
curl -s "http://localhost:5173/@react-router/critical.css?pathname=/" | grep -c "sleep-timer"
```

Kill dev servers with a self-excluding pattern, never in the same command that starts a new one:

```bash
pkill -f 'Vox[L]ib'; pkill -f 'react-[r]outer dev'; ss -ltn | grep -E ':5080|:5173' || echo free
```

The API rate-limits account requests from the browser suite's one address; restart the API between
full `test:a11y` runs (CLAUDE.md).

## Unit rules

```bash
pnpm --filter frontend test:unit
```

`sleepTimer.test.ts` covers data-model.md sections 2 to 4: arming each choice, running and holding
(remaining time unchanged while held, falling while running), re-arming the same time starts over,
`due` at exactly zero and never before, every face and name in the section 3 table including the
boundaries (30:00, 29:59.4, 1:00.0, 0:59.9, 0:00.2, the hour), the plural forms for 1, 2, 5, 11,
21, 24 and 60, and `fadeGain` at 10, 7.5, 5, 2.5 and 0 seconds and beyond both ends.

## Story 1: stop after a chosen time (SC-001, SC-002, SC-006, SC-007)

By hand, signed in, at 1440 px and at 390 px:

1. Start «Вступ», expand the player. The row reads speed, settings, then «Таймер» with a moon.
2. Tab to it: a screen reader says «Таймер сну: вимкнено», menu button, collapsed.
3. Enter: six items, «Вимкнено» checked and focused. ArrowDown twice, Enter: the menu closes, focus
   is on the pill, which reads «Таймер 30:00» and is named «Таймер сну: ще 30 хвилин».
4. Pause: the countdown stops. Play: it counts on.
5. Follow three links in the header and come back: the countdown carried on.
6. Escape inside the menu closes only the menu; the expanded view stays open.

Automated:

```bash
pnpm --filter frontend exec playwright test player-sleep-timer.spec.ts
```

The 15-minute stop runs under `page.clock` (research R3): the clock is installed before the first
navigation, the timer set, and the clock moved a minute at a time to 14:50, then a second at a time.
Expected: still playing at 14:59, paused at 15:00 to 15:01, one PUT whose `offsetSeconds` is the
element's `currentTime` at the pause floored, the live region said «Таймер сну зупинив
відтворення.» exactly once, focus did not move, and the pill reads «Таймер» again.

## Story 2: stop at the end of the chapter (SC-004)

By hand: in «Вступ», move to about 27:25, choose «До кінця розділу». The pill reads «Таймер: до
кінця розділу». At 27:40 the voice fades and stops; «Частина 1, розділ 1» is shown in the bar,
paused, and is not heard. The screen reader says «Таймер сну зупинив відтворення.» and not
«Розділ: …». Open the book page in another browser signed in as the same person: «Продовжити:
Частина 1, розділ 1, 0 секунд». Press play: the new
chapter plays from its beginning.

On the last chapter, the same choice ends with «Книжку завершено.» only.

Automated in the same spec, in real time with `playNearTheEnd` a few seconds before the end.

## Story 3: a gentle stop (SC-005)

By hand with headphones: let a timer reach its last ten seconds; the reading fades steadily to
silence, then the play button reads «Відтворити». Press it: full volume. Repeat, and during the
fade press skip back: the volume is back at once, the pill reads «Таймер», and «Таймер сну
вимкнено.» is announced. Repeat with the lock screen's skip.

With the system set to reduce motion, the fade is the same.

Automated in the same spec: `audio.volume` read at 10, 7.5, 5 and 2.5 seconds before the stop
under the clock falls in that order and is back to 1 after the pause; an action during the fade
restores it; under an init script that pins `volume` at 1, the stop comes at the same moment with
no fade.

## Layout and accessibility regressions

```bash
pnpm --filter frontend exec playwright test player-controls.spec.ts player-layout.spec.ts \
  player-media-session.spec.ts player-settings.spec.ts listening-position.spec.ts
```

- `player-controls.spec.ts` "later features" loop no longer forbids `/таймер/` and `/сну/`; it still
  forbids saving, «Ще дії» and «Меню» until 008 lands.
- The pill and every open menu item are at least 44 by 44; the menu fits 320 px; forced colours
  keep the moon, the check and the focus ring; axe reports zero contrast incompletes with the menu
  open, since its fill is opaque.

## Whole suite and CI parity

```bash
dotnet format backend/VoxLib.slnx --verify-no-changes   # unchanged, for parity
dotnet test backend/VoxLib.slnx                          # unchanged, for parity
pnpm format:check && pnpm lint && pnpm build
pnpm --filter frontend test:unit
# restart the API, then:
pnpm --filter frontend test:a11y
```

## Manual passes

Recorded in `specs/009-sleep-timer/manual-verification.md` and deferred, with the other features'
passes, to the end-of-roadmap screen reader session in `docs/BACKLOG.md`. A simulator does not count
for either pass.

1. **Locked screen (SC-003).** iPhone with iOS Safari and an Android phone with Chrome, the
   development storage reachable from the phone (005 manual-verification.md, setup). Set 15
   minutes, lock the screen, wait. Record when playback actually stopped. Pass: within one minute
   after the due time. Record also whether the fade was heard (expected: not on iOS, research R5).
2. **Screen readers (SC-006).** VoiceOver on iOS and TalkBack on Android: every acceptance
   scenario of User Stories 1 and 2 without sight. Check that the pill is announced as a menu
   button with its state, that each item says whether it is chosen, that the countdown is never
   read on its own, and that the stop is announced once.
