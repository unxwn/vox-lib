# Quickstart: Motion

How to see the feature working and how to prove it. Frontend only: no migration, no reseed. 018
must be merged first.

## Prerequisites

- The dev container with `pnpm dev` running (API on `localhost:5080`, web on `localhost:5173`).
  After a stylesheet change restart it (CLAUDE.md, the `critical.css` cache), and wait for
  `curl -s localhost:5080/health` before opening a page.
- A signed-in account and a book with recordings («Стратегія і тактика лідерства»).
- The operating system's "reduce motion" off, to see the motion; on, to see it gone.

## By hand

1. Start a chapter, then press the bar's expand button: the full player rises from the bottom in
   about a third of a second. Press «Згорнути»: it goes down, and the bar fades up at the bottom as
   it goes. Press expand and «Згорнути» quickly in turn: it turns back each time, never jumps.
2. Tab after collapsing: focus is on the bar from the press, never on something invisible.
3. At a phone width (390), open «Швидкість»: the sheet rises from the bottom, the page dims. Press
   the dimmed page: the sheet sinks, focus is back on «Швидкість» at once. At 1440, open «Таймер»
   above the dock: it fades in rising a few pixels.
4. Open «Нотатка», then its moment editor, then close the editor: only the editor leaves.
5. At 390, open «Меню»: the drawer slides in; Escape: it slides out. Sign in, open the avatar
   panel: it fades in under the avatar; Tab out of it: it fades out.
6. Press «Вперед на 10 секунд» once: «+10» rises for about a second, readable. Press three times
   quickly: it ends on «+30».
7. Hover a history entry: it lights like a selected row, no underline. Press one from the player on
   the home page: the player goes down, the book page fades in, glides to the chapter, the row
   lights, holds and fades. Press the same entry again: the light plays again.
8. Follow links between the catalogue, a book and an author: the content cross-fades in about a
   fifth of a second; the header and the player do not.
9. Close the book: the message rises; leave it alone: it sinks and fades.
10. Turn on reduced motion (or Chromium's emulation, or forced colours, or more contrast) and repeat
    1, 3, 6 and 7: everything happens at once, no confirmation rises, the arrival jumps and keeps
    016's still bar.

## Automated

```bash
pnpm --filter frontend exec playwright test tests/a11y/motion.spec.ts
pnpm --filter frontend exec playwright test tests/a11y/history-link.spec.ts tests/a11y/player-close.spec.ts \
  tests/a11y/player-settings.spec.ts tests/a11y/player-sheets.spec.ts tests/a11y/nav-drawer.spec.ts \
  tests/a11y/signed-in.spec.ts tests/a11y/player-full-open.spec.ts tests/a11y/player.spec.ts
pnpm --filter frontend test:a11y
pnpm format:check && pnpm lint && pnpm build
```

Expected: everything green; `lint` includes `check-design-tokens.mjs`, which now rejects a raw
duration or easing outside `tokens.css` and enforces the `--arrival-light` pairs.
