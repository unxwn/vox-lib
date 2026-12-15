# Quickstart: Validating 018

How to see the feature working and how to prove it. CLAUDE.md's Gotchas apply throughout, in
particular the ones about restarting `pnpm dev` after a stylesheet change and waiting for the API
before the web server.

## Prerequisites

- The dev container with the stack up: `curl -s localhost:5080/health` answers and
  `http://localhost:5173/` serves.
- An account (the browser suite's `session-fixture.ts` creates one), and the eight-chapter book
  («Стратегія і тактика лідерства», `BOOK` in `frontend/tests/a11y/pages.ts`).

## Automated checks

```bash
pnpm --filter frontend test:unit
pnpm --filter frontend exec playwright test tests/a11y/player-one-screen.spec.ts \
  tests/a11y/player-contrast.spec.ts tests/a11y/player-reset.spec.ts \
  tests/a11y/player-close.spec.ts tests/a11y/player-sheets.spec.ts \
  tests/a11y/player-layout.spec.ts tests/a11y/high-contrast.spec.ts
pnpm format:check && pnpm lint && pnpm build
pnpm --filter frontend test:a11y   # the whole suite, once, after restarting the API
```

## By hand

### One screen (US1)

1. Sign in, open the eight-chapter book, press «Слухати». The full player opens with focus on its
   heading, and there is no bar under it.
2. At 1440 × 900: cover, controls and panel side by side; nothing scrolls but the chapter list.
   Turn the wheel over the cover: the page behind does not move.
3. Narrow the window to 1100, then 900, then 600 pixels: two columns, then one; focus and the
   selected tab stay.
4. Press «Згорнути»: the bar is back and focus returns to «Слухати». Open from the bar's chevron and
   press Escape: focus is on the chevron.
5. In the device toolbar at 390 × 844 and 375 × 667: one column, the dock in rows of three, the panel's
   tabs and at least one chapter row at the bottom.

### The backdrop (US2)

1. Open the player for each book in the catalogue: the background shows the cover's colours.
2. Emulate `prefers-contrast: more` and forced colours in DevTools: the background is the plain
   ground.

### Reset badges (US3)

1. Set 1,5× from the speed sheet: a × appears on the speed item. Press it: 1×, no sheet, focus on
   the item. Set a timer: a × on the timer item; Tab from the timer item reaches it; Enter switches
   the timer off.

### Continue after closing (US4)

1. Press «Закрити»: the message stays with «Продовжити слухати» and ×, a minute later too.
2. Press «Продовжити слухати»: playback resumes at the saved place, the bar is back, the full view
   is not.
3. Close again and press Escape inside the message: it goes, focus is on the page's heading.

### Sheets (US5)

1. Click «Таймер»: no yellow ring anywhere in the sheet. Close it, focus the item with Tab and press
   Enter: the first option has the ring.
2. «Свій час» shows «25 хв» centred, once.
