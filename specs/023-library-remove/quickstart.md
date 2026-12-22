# Quickstart: Removing a book from the library page

## Where

The worktree `.worktrees/feature-library-remove` holds slot 1: API http://localhost:5081, web
http://localhost:5174, database `voxlib_wt1` (`.env.worktree`). Run every command from the worktree
root. The migration applies itself on the API's first start.

```bash
setsid nohup pnpm dev > /tmp/dev-023.log 2>&1 < /dev/null &
until curl -sf localhost:5081/health; do sleep 2; done
curl -s -o /dev/null localhost:5174/            # warm the web server
```

## Seeing it

1. Sign up at http://localhost:5174/register (the mail is in Mailpit, :8025), confirm.
2. Save three books from their pages; play a few seconds of two of them.
3. Open «Моя бібліотека».
   - «Збережені»: press «Прибрати» on the middle card. The card goes, focus is on the next card's
     «Прибрати», the message «… прибрано зі збережених.» shows with «Повернути» and a ring filling
     round the ×. Rest the pointer on it: the ring stops. Tab into it: it stops.
   - Press «Повернути»: the card is back in its place with focus on its «Прибрати».
   - «Продовжити слухати»: «Прибрати» on a card. Open the home page: the book is not in its section.
     Open the book: «Продовжити» still resumes from the same point. Play it: back in the list.
   - Remove a book, go to «Автори» within 8 seconds, press «Повернути» there; back in the library,
     the book is in its place.
4. DevTools → Network → Offline, press «Прибрати»: the card stays, an error message stays until ×.
5. Emulate `prefers-reduced-motion: reduce`: the ring is a still outline and the message still goes
   after 8 seconds.

## Proving it

```bash
dotnet test backend/VoxLib.slnx --filter "FullyQualifiedName~HiddenPositions|FullyQualifiedName~SavedBookRestore"
pnpm --filter frontend test:unit
pnpm --filter frontend exec playwright test tests/a11y/library-remove.spec.ts tests/a11y/undo-toast.spec.ts
pnpm test:a11y:built                       # the whole suite once, at the end
pnpm lint:cs && dotnet test backend/VoxLib.slnx && pnpm format:check && pnpm lint && pnpm build
```

Then screenshots of `/library` at 1440, 1024 and 390, with and without an undo message, and with a
continue card whose «Продовжити» and «Прибрати» share a row.

## The migration by hand

```bash
psql postgresql://voxlib:voxlib@localhost:5432/voxlib_wt1 -c '\d listening_positions' | grep is_hidden
```

Expected: `is_hidden | boolean | not null default false`.

## Manual pass (deferred)

VoiceOver on iOS and TalkBack on Android: remove four books in a row from each section, undo one
from another page. Joins the deferred list in `docs/BACKLOG.md`.
