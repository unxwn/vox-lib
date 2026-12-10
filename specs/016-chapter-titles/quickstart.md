# Quickstart: Chapters Named by Their Titles

How to see the feature working and how to prove it. Frontend only: no migration, no reseed.

## Prerequisites

- The dev container with `pnpm dev` running (API on `localhost:5080`, web on `localhost:5173`).
  After a stylesheet change restart it (CLAUDE.md, the `critical.css` cache), and wait for
  `curl -s localhost:5080/health` before opening a page.
- A development database whose «Стратегія і тактика лідерства» has its eight recorded chapters. One
  from before 005 needs the one-time reseed in `specs/005-audio-playback/quickstart.md`.
- A signed-in account (register at `/register`, confirm through Mailpit at `localhost:8025`).

## By hand

1. Open `/books/stratehiia-i-taktyka-liderstva`. «Розділи» shows titles and lengths, no number
   column. Start «Частина 1, розділ 2»; the full player opens; under the slider it says «3 з 8».
   Its «Розділи» tab shows no numbers either, the playing chapter edged.
2. Listen a few seconds, pause, wait two minutes (or play on), open «Історія»: «Пауза: Частина 1,
   розділ 2 · 0:1x» and «Слухали: Частина 1, розділ 2 · 0:00 → 0:1x». Nowhere «розділ 3».
3. From «Нотатки» or the slider, jump to another chapter: the way back reads «Повернутися до 0:1x ·
   Частина 1, розділ 2».
4. Go to `/` with the player playing, expand it, open «Історія», press an entry (not its button):
   the player folds to its bar, the book page opens with the chapter's row centred, edged on its
   inline start in the link colour, and focused (Tab next reaches its play button).
5. Press «Слухати звідси» on an entry: playback moves there, the address does not change.
6. On the book page, in «Історія прослуховування», press an entry: the page moves up to the row
   without reloading.
7. Copy the address (`…#chapter-3`), open it in a new tab: the page opens at the row, highlighted.
   With scripts disabled it opens at the row, not highlighted.
8. With the OS set to reduce motion, repeat 4: nothing animates, the page jumps rather than glides.
9. In Windows High Contrast (or Chromium's forced-colours emulation) the bar on the row is still
   drawn.

## Automated

```bash
pnpm --filter frontend test:unit
pnpm --filter frontend exec playwright test tests/a11y/chapter-titles.spec.ts tests/a11y/history-link.spec.ts
pnpm --filter frontend exec playwright test tests/a11y/listening-history.spec.ts tests/a11y/way-back.spec.ts \
  tests/a11y/history-devices.spec.ts tests/a11y/player-controls.spec.ts tests/a11y/player-media-session.spec.ts \
  tests/a11y/player-recovery.spec.ts tests/a11y/player-sleep-timer.spec.ts tests/a11y/player-close.spec.ts
pnpm format:check && pnpm lint && pnpm build
```

Expected: everything green; `lint` includes `check-design-tokens.mjs`, which now enforces the two
new `--link` pairs.
