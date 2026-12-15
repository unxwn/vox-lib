# Quickstart: Loading Without Jumps

How to see and verify the feature. The commands are the repository's own (CLAUDE.md); the dev
servers must be running (`pnpm dev`, then wait for `curl -s localhost:5080/health` before opening
the web server).

## Automated

```bash
pnpm --filter frontend test:unit                                  # waiting.test.ts among them
pnpm --filter frontend exec playwright test \
  tests/a11y/layout-stability.spec.ts \
  tests/a11y/loading-states.spec.ts                               # this feature's specs
pnpm --filter frontend test:a11y                                  # the whole suite, twice (SC-007)
pnpm format:check && pnpm lint && pnpm build                      # the token check runs in lint
```

Remember the account rate limit (CLAUDE.md): run the whole suite at most twice in a row, or restart
the API between runs.

Expected:

- `layout-stability.spec.ts`: zero layout shift entries on the seven key pages, visitor and
  listener, at 1440 and 390, and on the book page at 1024 (SC-001, SC-002).
- `loading-states.spec.ts`: no skeleton, bar or pending face and no waiting announcement for fast
  answers; for answers held two seconds, each drawn between 300 and 400 ms, announced once, held at
  least 500 ms (SC-003, SC-004); pending boxes identical and focus kept (SC-005); no running
  animation under reduced motion, forced colours or more contrast (SC-006); a cover fades and a
  failed one becomes the placeholder.

## By hand

1. In Chrome's DevTools, Network, set a custom throttling profile with 2000 ms latency, or block
   `/api/account/session` for a moment with a request override.
2. Open `/books/stratehiia-i-taktyka-liderstva` signed in with a saved position: the page is drawn
   at once; two seconds later the offer, «Слухати з початку», the progress, the play buttons and
   «Ви зупинилися тут» fade in; nothing moves (Performance panel: no "Layout shift" in the
   Experience track).
3. Open `/library`: after a third of a second the two sections appear as soft blocks; then the
   books replace them.
4. In the player, open «Історія» for a book read for the first time this visit: three rows of
   blocks, then the history.
5. Follow «Сторінка 2» (with a seeded paging fixture) or any link: the bar runs along the top; the
   current page does not move.
6. Sign out, open `/sign-in`, submit: the button keeps its size, then shows the mark and «Входимо…».
7. Turn on "Emulate CSS prefers-reduced-motion: reduce" in Rendering: blocks still, bar still, mark
   still, no fades. Turn on "forced-colors: active": blocks drawn as outlines, the bar visible.
8. Screen reader: each waiting state is heard once («Завантажуємо вашу бібліотеку…»); nothing is
   heard for a fast page; a pending button keeps its name.

## Screenshots

The last task of tasks.md captures every route at 1440, 1024 and 390 during a held wait and after
it, and compares them with the screens in `.design/020/` (SC-008).
