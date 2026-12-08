# Quickstart: Listening History and a Way Back

How to see the feature work and prove it. Behaviour is defined in contracts/ui.md and
contracts/listening-history.md; this page only says how to check it.

## Prerequisites

```bash
dotnet tool restore
dotnet ef database update --project backend/src/VoxLib.Dal   # applies ListeningHistory
```

Start `pnpm dev` detached (CLAUDE.md), wait until `curl -s localhost:5080/health` answers, then open
http://localhost:5173 once before running browser specs. Check that port 5080 is served by the new
build: `curl -s -o /dev/null -w '%{http_code}' localhost:5080/api/account/listening-history/x`
answers 401, not 404.

If the development database predates 005's reseed, the book has no recordings; reseed as
`specs/005-audio-playback/quickstart.md` describes.

## 1. The way back (US1)

1. Sign in, open «Стратегія і тактика лідерства», listen to the second chapter for a while.
2. Expand the player, «Нотатки», write a note, then choose a chapter further on and play from the
   note. Expected: «Повернутися до …, розділ …» under the transport, said once by the screen reader;
   Tab from play reaches it.
3. Press it. Expected: playback returns to the earlier place within a second; the control now
   offers the way forward.
4. Keep playing for a minute. Expected: it goes, silently.
5. Press skip back and forward, use the slider's arrow keys. Expected: no offer.
6. At 320px and 1440px, collapsed and expanded: the control is one line under the transport, never
   covers page text, and the page can scroll to its end above the taller bar.

## 2. The history (US2)

1. Play a chapter for a few minutes, pause for more than two minutes, play, jump from a note, let
   the sleep timer (5 minutes) stop playback.
2. Expanded player, «Історія». Expected, newest first under «Сьогодні»: the timer stop, a segment,
   the jump with «Перехід з нотатки», a segment, the pause, a segment. No entry every 15 seconds.
3. Pause and resume at once: no new entries.
4. Offline: in the browser's devtools set the network offline, play and jump, then back online.
   Expected: the entries appear once each; `select count(*), count(distinct id) from
   listening_events` in the database gives equal numbers.

## 3. Devices and clearing (US3)

1. In a second browser profile sign in to the same account, open the book. Expected: the first
   profile's entries, each marked «на іншому пристрої».
2. Press «Продовжити» on the book page in the second profile after the first profile listened
   further. Expected: a «Продовжили з іншого пристрою» entry, and, if this profile had listened
   before, a way back to its own last place.
3. The book page shows «Історія прослуховування» with five entries and «Показати всю історію (N)».
4. «Очистити історію цієї книжки» → «Очистити». Expected: empty in both profiles after reopening;
   the position and notes unchanged.
5. A second account sees no history of the first (also proved by the backend tests).

## 4. Privacy and headers

```bash
curl -si localhost:5080/api/account/listening-history/stratehiia-i-taktyka-liderstva | head -5
```

Expected: `401` with `Cache-Control: no-store`.

## Checks

```bash
dotnet format backend/VoxLib.slnx --verify-no-changes
dotnet test backend/VoxLib.slnx
pnpm format:check && pnpm lint && pnpm build
pnpm --filter frontend test:unit
pnpm --filter frontend exec playwright test tests/a11y/way-back.spec.ts tests/a11y/listening-history.spec.ts tests/a11y/history-devices.spec.ts
pnpm --filter frontend test:a11y
```
