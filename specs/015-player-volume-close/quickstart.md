# Quickstart: Validating 015

How to prove the feature works. The rules are in contracts/ui.md and data-model.md; this is only
how to run and what to look for.

## Prerequisites

- The dev container, with the database, SeaweedFS and Mailpit up, and the catalogue seeded with
  recordings (005 quickstart).
- `CI=true pnpm install --frozen-lockfile` once.
- `pnpm dev`, started detached, then `curl -s localhost:5080/health` until it answers, then one
  visit to `http://localhost:5173/` before any Playwright run (CLAUDE.md). After a stylesheet
  change, restart it (the `critical.css` cache).

## Automated checks

```bash
pnpm --filter frontend test:unit
pnpm --filter frontend exec playwright test \
  tests/a11y/player-volume.spec.ts tests/a11y/player-close.spec.ts \
  tests/a11y/player-sleep-timer.spec.ts tests/a11y/player-controls.spec.ts \
  tests/a11y/player-layout.spec.ts tests/a11y/target-size.spec.ts
pnpm format:check && pnpm lint && pnpm build
```

Expected: all green. The account specs share one rate limit; restart the API between repeated full
runs (CLAUDE.md).

## By hand

### Volume (US1)

1. On a computer, sign in, open a book, press «Слухати», then Escape. At 1440 wide the bar shows a
   speaker and a slider between the time and «1×». Drag the slider to about half: the book is
   quieter at once, and «50%» shows over the thumb while dragging. Tab away: the percent goes.
2. Press the speaker: silence, the icon gains a cross, and the button's name (DevTools,
   Accessibility) is «Увімкнути звук». Press again: back to 50.
3. Reload, start the book: it plays at 50.
4. Narrow the window below 960 px: the bar loses the volume; open the full player: the row under
   the transport has it, with the percent always shown.
5. In DevTools, device toolbar with a phone (touch): no volume anywhere. A device that ignores
   volume writes (an iPad, also with a trackpad) is proved by `player-volume.spec.ts`, which pins
   `HTMLMediaElement.prototype.volume` in an init script; by hand it needs the real device.
6. Set 40, start a 1 minute sleep timer from «Свій час» with «1», wait for the last ten seconds: the
   sound fades from 40, and after the stop `document.querySelector('audio').volume` is 0.4.
7. Write a note and play its preview: it is as loud as the book.

### Closing (US2)

1. Start a book, listen a minute, open the full player, press «Закрити» (last in the row). The
   player goes, a message at the bottom says «Книжку закрито. Місце збережено: …», focus is on the
   page heading, and the message goes after 6 seconds.
2. The book page now offers «Продовжити: …» at the closed place; press it: the player is back and
   plays from there.
3. On the front page, «Продовжити слухати» shows the book at the closed place.
4. At 390 wide the dock is two rows of three with every word whole; «Закрити» is the last.
5. With a sleep timer running, close: start again, and the timer is off.
