# Quickstart: The Phone Player as a Sheet

## Run it

```bash
pnpm dev                                    # API :5080 and web :5173 (CLAUDE.md's dev-server rules)
pnpm --filter frontend test:unit            # detentAt and isFold
pnpm --filter frontend exec playwright test \
  tests/a11y/player-sheet.spec.ts tests/a11y/player-swipe.spec.ts tests/a11y/player-one-screen.spec.ts
pnpm lint && pnpm format:check
pnpm test:a11y:built                        # the whole suite, once, at the end (about 6 minutes)
```

In Chrome's device toolbar (iPhone 12 Pro, 390 × 844, touch), sign in, start a book, open the
expanded player and:

1. Drag down from the empty space beside the cover: the player follows; let go above half the screen
   and it settles back; let go below and it folds into the bar without jumping up first.
2. Flick down a short way: it folds.
3. Push up on the chapter rows: the whole player rises to «Список»; the compact row fades in.
4. Scroll the list; pull down with the list scrolled (the list scrolls back); pull down again from its
   start (the player returns to «Плеєр»).
5. Tab through it with a keyboard, press the list button, press Escape at «Список».
6. Turn on reduced motion in DevTools (Rendering): the list button changes the resting place at once,
   and the cover no longer shrinks.

## The owner's iPhone check (after merge, iOS, Chrome and Safari)

Chromium's touch through CDP is all the browser suite can drive; WebKit on iOS is checked by hand
(research R12). On the iPhone, with a book playing and the expanded player open:

| #   | Do                                                                              | Expect                                                                 |
| --- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1   | Drag down from beside the cover, from the title, from between the transport buttons, from the row of actions | the player follows the finger from every one of them        |
| 2   | Let go slowly near the top                                                      | it settles back up, smoothly                                           |
| 3   | Let go after a long pull, and separately flick down quickly                     | it carries on down from the finger and folds; no jump to the top       |
| 4   | Drag on the position slider                                                     | the slider moves; the player does not                                  |
| 5   | Push up on the visible chapter rows                                            | the whole player rises to «Список» (the list itself does not scroll first) |
| 6   | At «Список», scroll the notes or history down, then pull down                   | the list scrolls back to its start and stops; a second pull returns to «Плеєр» (R4's open risk: if instead the list bounces and the player never moves, report it) |
| 7   | At «Список», flick down hard                                                    | it stops at «Плеєр», never folds in one flick                          |
| 8   | Press the round arrow button at the top right, twice                            | «Список», then «Плеєр»                                                 |
| 9   | With VoiceOver on, find the same button                                          | «Список на весь екран», a toggle, not selected; double tap: selected   |
| 10  | Settings, Accessibility, Motion, Reduce Motion on; repeat 1, 3 and 8            | the finger is still followed; the button changes place at once; the cover does not shrink |
| 11  | Note the iOS version                                                            | iOS 26 and later show the cover shrinking with the finger; earlier ones a fade at the end |

Report each row as passed or failed, with the iOS version; a failure in row 6 has a fallback (research R4).
