# Quickstart: Verifying the Personal Library

**Feature**: `specs/008-personal-library/` | **Date**: 2026-12-06

What to run and what to expect, per user story and success criterion. Shapes live in
[contracts/library.yaml](contracts/library.yaml) and [contracts/ui.md](contracts/ui.md), rules in
[data-model.md](data-model.md).

## Prerequisites

No container rebuild and no reseed. The one migration, `SavedBooks`, applies itself when the API
starts.

```bash
pnpm dev                                   # API on :5080, web on :5173
until curl -sf localhost:5080/health; do sleep 1; done
curl -s localhost:5173/ > /dev/null        # warm the web server once, after the API answers
```

Kill dev servers with a self-excluding pattern and confirm the ports are free, never in the same
command that starts a new `pnpm dev` (CLAUDE.md):

```bash
pkill -f 'Vox[L]ib'; pkill -f 'react-[r]outer dev'; ss -ltn | grep -E ':5080|:5173' || echo free
```

After a stylesheet change, check the dev server serves it before running Playwright, and restart
`pnpm dev` if not (CLAUDE.md, critical.css caching):

```bash
curl -s "http://localhost:5173/@react-router/critical.css?pathname=/" | grep -c "save__button"
```

### If 007 merged first: regenerate the migration

Both features add a migration and both change the model snapshot (research R12). After rebasing
onto a `main` that holds 007's migration:

```bash
git checkout origin/main -- backend/src/VoxLib.Dal/Persistence/Migrations/VoxLibDbContextModelSnapshot.cs
rm backend/src/VoxLib.Dal/Persistence/Migrations/*_SavedBooks.cs backend/src/VoxLib.Dal/Persistence/Migrations/*_SavedBooks.Designer.cs
dotnet tool restore && dotnet ef migrations add SavedBooks --project backend/src/VoxLib.Dal
```

The development database is shared by every worktree in the container. If it already applied the
old `SavedBooks` id, clear it before restarting the API, or the new id creates the table twice:

```bash
(cd frontend && node -e "
const { Client } = require('pg')
const c = new Client({ connectionString: 'postgresql://voxlib:voxlib@localhost:5432/voxlib' })
c.connect()
  .then(() => c.query('DROP TABLE IF EXISTS saved_books'))
  .then(() => c.query('DELETE FROM \"__EFMigrationsHistory\" WHERE \"MigrationId\" LIKE \\'%_SavedBooks\\''))
  .then(() => c.end())")
```

## The API (R2, R3)

The endpoint tests are the proof; by hand, with a signed-in browser's cookies, the shapes are:

```bash
dotnet test backend/VoxLib.slnx --filter "FullyQualifiedName~SavedBook|FullyQualifiedName~ListeningPositionList|FullyQualifiedName~NoAudioExposure"
curl -si localhost:5080/api/account/saved-books | head -1                       # 401 without a session
curl -si localhost:5080/api/account/listening-positions?limit=0 | head -1       # 401 without a session
```

Regenerate the frontend types from the running API, never by hand:

```bash
pnpm --filter frontend gen:api-types && git diff --stat frontend/src/api/schema.d.ts
```

The diff adds `SavedBook`, `SavedBooks`, `ListeningPositionEntry`, `ListeningPositionList` and the
five operations, and changes nothing else.

## Unit rule (latest intent wins)

```bash
pnpm --filter frontend test:unit
```

`savedIntent.test.ts` covers one press, a press while sending, three presses before the first
answer (one request in flight at a time, final state the third press), a failure that reverts to
the confirmed state, and an answer arriving for a previous identity.

## Story 1: the toggle (SC-001, SC-004, SC-005)

Sign in, open http://localhost:5173/books/stratehiia-i-taktyka-liderstva.

- Beside «Слухати», «Зберегти» with an outline bookmark. A screen reader says «Зберегти в мою
  бібліотеку, кнопка-перемикач, не натиснуто» (wording varies by reader).
- Enter: the bookmark fills, focus stays, «Додано до моєї бібліотеки» is announced. Reload: still
  pressed. Enter again: «Прибрано з моєї бібліотеки».
- Start playing, expand the player: «Зберегти» is last in the row of actions, in the same state.
  Change it there, collapse: the hero shows the change.
- A book with no recording: the toggle is there after «Аудіо для цієї книжки незабаром.».
- Sign out, press «Зберегти»: the explanation opens after it with «Увійти» and «Створити обліковий
  запис»; nothing is saved. «Увійти», sign in: back on the book; press «Зберегти» at once, with no
  reload: it saves (the stale antiforgery token is renewed, research R5).
- Offline (DevTools), press: the bookmark returns to how it was and the failure sentence is
  announced.

```bash
pnpm --filter frontend exec playwright test save-toggle.spec.ts player-controls.spec.ts player-layout.spec.ts
```

## Story 2: the library page (SC-001, SC-003, SC-004, SC-007)

With the account from Story 1: save two books, play «Стратегія і тактика лідерства» into chapter 2
for a minute, pause. Open the avatar menu: «Моя бібліотека» sits above «Вийти».

- `/library`: «Головна › Моя бібліотека», h1, «Продовжити слухати» with the one book, «Прослухано
  N%» equal to its book page's figure, «Ви зупинилися: Частина 1, розділ 1», «Продовжити».
  «Збережені» with both saved books, the later one first.
- «Продовжити»: playback starts at the saved point, the page stays, the button becomes «Пауза».
- Let the last chapter end (or report `finished: true` through the position API): reopen
  `/library`; the book is gone from «Продовжити слухати».
- A fresh account: both empty sentences with «Перейти до каталогу». Signed out: the explanation
  and links, no books.
- A second account never sees the first one's books (endpoint tests, SC-007).

```bash
pnpm --filter frontend exec playwright test library.spec.ts signed-in.spec.ts contrast.spec.ts target-size.spec.ts high-contrast.spec.ts
```

## Story 3: the home page section (SC-002, SC-006)

- Signed out, http://localhost:5173/: the same page as before; `home-continue.spec.ts` compares the
  tab stops with a baseline, and `prerender.spec.ts` checks the emitted landing document has no
  «Продовжити слухати».
- Signed in with nothing started: no section.
- Signed in with books in progress: after the «Про проєкт» link, «Продовжити слухати» with up to
  four cards, newest first, and «Уся моя бібліотека». Nothing above it moved. The development
  catalogue has one recorded book, so the cap of four is proved by `ListeningPositionListTests`
  and by `home-continue.spec.ts` asserting the request asks for `limit=4`.
- «Продовжити» resumes in place, within 30 seconds of the saved point.

```bash
pnpm --filter frontend build && pnpm --filter frontend exec playwright test prerender/prerender.spec.ts
pnpm --filter frontend exec playwright test home-continue.spec.ts landing.spec.ts
```

## Unpublishing (SC-008)

Proved by `SavedBookLifecycleTests` and `ListeningPositionListTests` (set the book's publication
state to draft through the fixture, read, set it back, read). By hand: set
`books.publication_state` of a saved and started book to `'Draft'`, reload `/library` (gone from
both sections), set it back to `'Published'` and reload (back in both, same `savedAt`, same
position).

## Success criteria

| SC     | Proved by                                                                                          |
| ------ | -------------------------------------------------------------------------------------------------- |
| SC-001 | `SavedBookTests` (round trip, second client of the same account); `save-toggle.spec.ts`; `library.spec.ts` |
| SC-002 | `home-continue.spec.ts` (resume offset within 30 s of the seeded position)                          |
| SC-003 | `library.spec.ts` (card figure equals the book page's for the same seeded position)                 |
| SC-004 | axe and contrast assertions in `save-toggle.spec.ts`, `library.spec.ts`, `home-continue.spec.ts`; `/library` in `pages.ts` |
| SC-005 | manual pass, deferred with the others (`docs/BACKLOG.md`)                                           |
| SC-006 | `prerender.spec.ts` (landing document); `home-continue.spec.ts` (tab stops signed out)              |
| SC-007 | `SavedBookTests`, `ListeningPositionListTests` (two accounts); `NoAudioExposureTests`               |
| SC-008 | `SavedBookLifecycleTests`, `ListeningPositionListTests` (draft, then published again)               |

## Whole suite and CI parity

The API rate-limits the browser suite (100 requests per 15 minutes per client), and every new spec
signs in; restart the API between full runs.

```bash
dotnet format backend/VoxLib.slnx --verify-no-changes
dotnet test backend/VoxLib.slnx
pnpm format:check && pnpm lint && pnpm build
pnpm --filter frontend test:unit
pnpm --filter frontend test:a11y
```

## Manual pass

VoiceOver on iOS and TalkBack on Android, signed out and signed in: Story 1 scenarios 2, 3, 6 and 9,
Story 2 scenarios 1, 4 and 11, Story 3 scenario 3. Recorded in `manual-verification.md` when the
deferred passes are done (`docs/BACKLOG.md`).
