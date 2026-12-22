# Quickstart: Home Page as a Showcase

Run from the worktree (`.worktrees/feature-home-showcase`, slot 2: API on 5082, web on 5175,
database `voxlib_wt2`). Read every port below as the slot's own.

## 1. The API

```bash
pnpm api            # applies AddRecommendedPlace and syncs the seed on start
curl -s localhost:5082/api/showcase | jq '{r: [.recommended[].slug], n: [.newArrivals[].slug]}'
```

Expected with the shipped marks (research R10):

```json
{
  "r": ["stratehiia-i-taktyka-liderstva", "shchodennyk-sotnyka-ustyma-yak-kozaky-kavkaz-voiuvaly"],
  "n": ["yevhen-konovalets-oda-vozhdyzmu", "liudyna-na-perekhresti-rozdumy-pro-ekzystentsiinyi-intelekt"]
}
```

A fixture book left by a browser run would lead `n`; restarting the API withdraws it.

## 2. A refused source

Give two books `"recommendedPlace": 1` in `books.json` and start the API: it stops with
`The books '…' and '…' share the recommended place 1.` and the database is unchanged. Put the file
back.

## 3. The page

```bash
pnpm dev            # wait for curl -s localhost:5082/health, then open http://localhost:5175/
```

- Below the two buttons: «Радимо послухати» with two cards, then «Нові надходження» with two cards
  and «Увесь каталог» at the end of its heading row.
- Tab from «Про проєкт» lands on «Стратегія і тактика лідерства».
- Sign in as a listener with a book in progress: «Продовжити слухати» appears after the second
  shelf and nothing above it moves.
- With scripts disabled in the browser, reload: both shelves are there and every link works.

## 4. The built document

```bash
pnpm test:a11y:built   # the whole browser suite against the production build, about 6 minutes
grep -c 'landing__shelf' frontend/build/client/index.html   # 2
```

To run only the new and touched specs against the built site after one full run:
`VOXLIB_REUSE_BUILD=1 pnpm test:a11y:built tests/a11y/home-showcase.spec.ts tests/a11y/home-continue.spec.ts tests/prerender/prerender.spec.ts`.

## 5. The build refuses a missing showcase (FR-019)

Temporarily make `GET /api/showcase` answer 500 (for example, throw in the handler), run
`pnpm --filter frontend build`, and confirm it fails while prerendering `/`. Revert. If it does not
fail, apply research R6's fallback.

## 6. Screens

Screenshot `/` at 1440, 1024 and 390 pixels wide, signed out and signed in with a book in progress,
and look at each: no overlap, clipped text or sideways scrolling; the shelves read as the catalogue's
cards under the continue section's heading style (SC-007).
