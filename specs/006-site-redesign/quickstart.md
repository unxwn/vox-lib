# Quickstart: Verifying the Site Redesign

**Feature**: `specs/006-site-redesign/` | **Date**: 2026-12-06

What to run and what to expect, per user story and success criterion. Shapes live in
[contracts/ui.md](contracts/ui.md), icons in [contracts/icons.md](contracts/icons.md), rules in
[data-model.md](data-model.md).

## Prerequisites

No container rebuild and no reseed: this feature adds no migration and no seed change.

```bash
pnpm dev                                   # API on :5080, web on :5173
until curl -sf localhost:5080/health; do sleep 1; done
curl -s localhost:5173/ > /dev/null        # warm the web server once, after the API answers
```

After any stylesheet change, check the dev server is serving it before running Playwright, and
restart `pnpm dev` if not (CLAUDE.md, critical.css caching):

```bash
curl -s "http://localhost:5173/@react-router/critical.css?pathname=/" | grep -c "book-card"
```

Kill dev servers with a self-excluding pattern and confirm the port is free. Never in the same
command that starts a new `pnpm dev`: the pattern would match that shell and kill it.

```bash
pkill -f 'Vox[L]ib'; pkill -f 'react-[r]outer dev'; ss -ltn | grep -E ':5080|:5173' || echo free
```

## The API change (R1)

```bash
curl -s 'localhost:5080/api/books?page=1' | jq '.items[] | {slug, hasRecording}'
# stratehiia-i-taktyka-liderstva true, every other book false
curl -s -G localhost:5080/api/books --data-urlencode 'q=Стратегія' | jq '.items[0].hasRecording'  # true
curl -s localhost:5080/api/authors/dzhoko-villink | jq '.books[0].hasRecording'      # true
dotnet test backend/VoxLib.slnx --filter "FullyQualifiedName~RecordingAvailability"
```

Regenerate the frontend types from the running API, never by hand:

```bash
pnpm --filter frontend gen:api-types && git diff --stat frontend/src/api/schema.d.ts
```

## Unit rules (progress, skip intervals)

```bash
pnpm --filter frontend test:unit
```

`progress.test.ts` covers every rule in data-model.md section 2, including 1% for a few seconds,
99% just before the end, 100% only when finished, an unknown chapter, and a book with no chapters.
`skipIntervals.test.ts` covers defaults, invalid stored values and storage that throws.

## Story 1: catalogue cards (SC-002, SC-003, SC-005)

Open http://localhost:5173/books at 1440 px and at 390 px.

- Four cards; «Стратегія і тактика лідерства» says «Можна слухати», the rest «Аудіо незабаром».
- Every cover frame is the same size; a non-2:3 cover shows whole over a blurred fill.
- Tab from the header: one stop per card; Enter opens the book; a click on the author text opens
  the book too.
- No filter chips, no count, no pagination (one page). Paging is proved by `paging-fixture.ts`.

```bash
pnpm --filter frontend exec playwright test catalogue.spec.ts search.spec.ts authors.spec.ts
```

## Story 2: book hero and progress (SC-004, SC-005)

Sign in, play «Стратегія і тактика лідерства» into chapter 2 for a minute, pause, reload its page.

- Hero over a blurred backdrop, full width; its content, the body below it and the catalogue's
  heading all start on one line (116 px from the left at 1440).
- «Продовжити: Частина 1, розділ 1, …» and «Слухати з початку».
- «Прослухано N%», where N matches (27:40 + elapsed) ÷ 12:17:34 within one point.
- Chapter 1 complete, chapter 2 partial with «Ви зупинилися тут», chapters 3 to 8 empty.
- Play: the bar and chapter mark move with the player. Sign out: no progress at all.

```bash
pnpm --filter frontend exec playwright test book.spec.ts book-progress.spec.ts hero-contrast.spec.ts
```

`hero-contrast.spec.ts` renders the hero over a white, a saturated yellow and a saturated magenta
cover at 1440 and 390 px and samples the pixels under every text box (research R4).

## Story 3: skip intervals (SC-006, SC-007, SC-009)

In the expanded player: «Налаштування програвача» → choose 15 back, 30 forward → Escape.

- Buttons show 15 and 30 in Fixel; names «Назад на 15 секунд», «Вперед на 30 секунд».
- A press jumps 15 or 30 and shows «−15» or «+30» rising; with reduced motion emulated, nothing.
- Reload: still 15 and 30. Lock-screen skips (Playwright drives `navigator.mediaSession` handlers
  as `player-media-session.spec.ts` already does) jump 15 and 30.
- Keystrokes from the settings button, from the default 10 and 10: Enter (focus lands on the
  checked «назад» choice), Right (15), Tab, Right, Right (30), Escape: six (SC-007).

```bash
pnpm --filter frontend exec playwright test player-settings.spec.ts player-controls.spec.ts player-media-session.spec.ts
```

## Story 4: header, avatar, footer

- Header search: magnifier inside, no button; Enter searches. At 390 px, «Пошук» reveals the field
  with focus; Escape hides it and returns focus. With JavaScript disabled, «Пошук» opens /search,
  which is then an empty shell because it is not prerendered (a known limit, ui section 2).
- Avatar: initial shown; screen reader name includes the address; Enter opens the panel with the
  address and «Вийти»; Escape returns focus to the avatar.

```bash
pnpm --filter frontend exec playwright test shell.spec.ts header-search.spec.ts account-sign-out.spec.ts signed-in.spec.ts
```

## Story 5: the decorated ground (SC-010)

Screenshot http://localhost:5173/books at 1440 px: grain and «AUDIO library» are visible in the
gutters beside the content column and absent behind the cards. On a book page they show in the
gutters beside the body below the hero; the hero itself covers them. Emulate
`prefers-contrast: more`: plain ground.

```bash
pnpm --filter frontend exec playwright test contrast.spec.ts high-contrast.spec.ts
```

`contrast.spec.ts` samples the ground against the widened band, holds the gutters' spread at or
above 1.08:1 on the catalogue and beside a book body, and asserts zero colour-contrast incompletes
outside `.book-hero`.

## Whole suite and CI parity

The API rate-limits the browser suite (100 requests per 15 minutes per client); restart the API
between full runs.

```bash
dotnet format backend/VoxLib.slnx --verify-no-changes
dotnet test backend/VoxLib.slnx
pnpm format:check && pnpm lint && pnpm build
pnpm --filter frontend test:unit
pnpm --filter frontend test:a11y
```

## Canvas comparison (SC-001)

Open the canvas artboards beside the site at 1440 and 390 px and compare element by element; every
player icon is checked against [contracts/icons.md](contracts/icons.md).
