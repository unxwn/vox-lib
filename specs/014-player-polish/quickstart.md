# Quickstart: Validating 014

How to prove the feature works. The rules are in contracts/ui.md and data-model.md; this is only
how to run and what to look for.

## Prerequisites

- The dev container, with the database, SeaweedFS and Mailpit up, and the catalogue seeded with
  recordings (005 quickstart). A development database from before 005 needs the reseed there.
- `CI=true pnpm install --frozen-lockfile` once.
- `pnpm dev`, started detached, then `curl -s localhost:5080/health` until it answers, then one
  visit to `http://localhost:5173/` before any Playwright run (CLAUDE.md).

## Automated checks

```bash
pnpm --filter frontend test:unit
pnpm --filter frontend exec playwright test \
  tests/a11y/player-sleep-timer.spec.ts tests/a11y/player-sheets.spec.ts \
  tests/a11y/player-full-open.spec.ts tests/a11y/contrast.spec.ts \
  tests/a11y/high-contrast.spec.ts tests/a11y/ground-light.spec.ts
pnpm format:check && pnpm lint && pnpm build
```

Expected: all green. The account specs share one rate limit; restart the API between repeated full
runs (CLAUDE.md).

## By hand

### The timer (US1)

1. Sign in, open a book, press «Слухати», open «Таймер». Seven presets are on screen at 390 by 640
   without scrolling. Press «20 хв»: the sheet closes, the dock reads about «20:00».
2. Open it again: «+5 хв» and «+15 хв» are under the status. Press «+15 хв»: the sheet stays, the
   time grows by 15 minutes, and a screen reader says «Таймер сну: ще 35 хвилин.»
3. In «Свій час» type «95»: the line below reads «1 год 35 хв». Press «Запустити». Reopen: «1 год
   35 хв» with «свій» is among the presets.
4. Type «0» and «481»: the line reads «Від 1 хвилини до 8 годин.» and «Запустити» starts nothing.
5. Choose «До кінця розділу», reopen, press «До кінця наступного розділу»: the stop comes at the end
   of the next chapter, not this one.

### The full player (US2)

1. On a book page at 1440 and at 390, press «Слухати»: the full player opens, focus on the chapter
   heading. Escape: the bar remains, audio plays on, focus is back on the button (now «Пауза»).
2. Press a chapter's play button in the list: the same, focus back on that button.
3. From the catalogue's «Продовжити слухати» the player stays folded.

### The ground and the light (US3, US4)

1. At 1440, compare the gutters with the approved still on the canvas page «Потерте тло (014)»:
   uneven tone, grime, rubbed patches, no bright lines. The same at 390 in the gaps above and below
   the column.
2. Move the mouse over a gutter: a soft light follows, stronger on the rubbed patches; it fades when
   the mouse stops and never shows over the column, the header, the footer or the player.
3. In DevTools, Rendering: emulate `prefers-reduced-motion: reduce`, then `prefers-contrast: more`,
   then forced colours, then print media: no light in any of them. With touch emulation: none.
4. Performance panel: record five seconds with the mouse still over a gutter after the fade. No
   animation frames, no paints.

### Regenerating the texture

```bash
node frontend/scripts/generate-ground-texture.mjs            # writes src/assets, checks the budget
node frontend/scripts/generate-ground-texture.mjs --preview  # writes candidates to scripts/out
```

A diff in the three asset files with no change in the script's constants means the script itself
changed; the output is deterministic.
