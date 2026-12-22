# frontend

React Router 8 in framework mode: catalogue and book pages are prerendered at build time from the
live API, everything else is served by `__spa-fallback.html`. Commands and the dev-server
start-up routine are in the root `CLAUDE.md`.

## Browser suite

- **`pnpm test:a11y:built` targets the production build.** `scripts/test-built.mjs` builds, starts
  its own Development API on :5090 (never 5080), runs Playwright at 6 workers (more flakes the
  timing specs) and stops the API. `VOXLIB_REUSE_BUILD=1` skips the build, `VOXLIB_WORKERS` or
  `--workers` changes the count, extra arguments pass through. Specs tell the targets apart with
  `onBuiltSite` in `support.ts`. A fixture's book never reaches the built catalogue, so open it by
  address (`navigateInSite`); `tests/prerender` ignores `-fixture-` slugs.
- **A fixture book is the newest book while it exists**, so against `pnpm dev` it shows on the home
  page's «Нові надходження»; assert exact shelf contents only `onBuiltSite` (`home-showcase.spec.ts`).
- **Motion is off for the whole suite** (`reducedMotion: 'reduce'` in `playwright.config.ts`). Only
  `motion.spec.ts` opts in, with `emulateMedia({ reducedMotion: 'no-preference' })` and never
  `page.clock`, since a leaving element waits on real animations.
- **`page.clock`:** install before the first navigation and advance at most a minute per step; one
  jump past a recording address's 15-minute life starts a recovery mid-jump. The page's time runs
  ahead of the server's, so two events can tie and sort by id: assert such pairs unordered. Under a
  paused clock clicks hang on rAF waits: focus the control and press Enter.
- **Read spoken text with `heardText` / `heardTexts` from `support.ts`, never `textContent`.**
- **Sessions:** give each test its own (`freshSession` in `session-fixture.ts`); signing in again
  inside a shared stored state leaves the next test a dead cookie. Deleting the session cookie races
  the page's own reads, which may renew it, so repeat until it holds (`endSession`).
- **History specs must flush:** the queue is in `localStorage` and dies with the context. Dispatch
  `pagehide` and wait for `voxlib.pendingHistory` and `voxlib.pendingPositions` to empty before
  closing one (`leave` in `history-devices.spec.ts`). A pause is held back two minutes.
- **Dev server goes stale; restart `pnpm dev`, do not hunt the code**, when: `critical.css` serves
  old CSS (check `curl -s "http://localhost:5173/@react-router/critical.css?pathname=/" | grep <rule>`);
  Vite answers `504 (Outdated Optimize Dep)` after a new import (client routes go blank); or HMR
  loads a module twice (`?t=` query) and module state splits.
- **Pure modules under `node --test` (`src/history/` and the like) only get types stripped:** import
  siblings with `.ts`, no React, no enums, no parameter properties.

## axe and contrast

- **axe reports what it cannot read as `incomplete`, which counts as neither critical nor serious**,
  so a suite counting violations stays green while checking nothing. `contrast.spec.ts` asserts
  zero `color-contrast` incompletes; if it fires, find the cause rather than relaxing it. Causes:
  - a `background-image` behind text, which is any translucent region over the decorated ground;
  - a decorative child's unclipped box past an `overflow: hidden` parent, or a `z-index: -1` layer
    (treated as on top). Blurred cover fills are a `::before` for this reason (axe ignores
    pseudo-elements); order decoration by DOM position;
  - one-character text nodes such as an arrow (`shortTextContent`): draw them as generated content;
  - text inside `<svg>` and absolutely positioned overlays (sheets, the avatar panel, toasts). The
    specs exempt exactly those nodes, inside the overlay's box, and measure them another way.
- **The book hero (`.book-hero`) and the player stage (`.player__stage`) are the only allowed
  incompletes** (`uncheckedContrast()` in `tests/a11y/pages.ts`), each covered by a pixel spec. Do
  not widen the selectors; move new text out or measure it.
- **Under `forced-colors: active` axe's contrast rule is wrong** (it reads `-webkit-text-fill-color`,
  which Chromium leaves at the author's value). `high-contrast.spec.ts` disables it there and proves
  contrast under `prefers-contrast: more`.
- **The ground plate is held visible by a floor in `contrast.spec.ts`.** Strengthen it by changing
  the counts in `scripts/generate-ground-texture.mjs` and rerunning, never by lowering the floor.

## Accessible names

- **`label-content-name-mismatch` compares the name with every visible text node, `aria-hidden`
  ones included.** Changing values (the sleep timer pill) and pending words (`PendingButton`'s
  «Входимо…») are generated content via `data-*` and `::after`. Let content make the name, never an
  `aria-label` that differs from what is drawn.
- **A visually hidden piece adds a space to the name** («27:10 , Частина 1») when it is the
  absolutely positioned `.visually-hidden`, a zero-width `inline-block`, or loose text in a flex
  container. Use `.visually-hidden-inline` inside one wrapping `<span>`, as `Separated` does.
- **Chapters are named only through `src/player/chapterNames.ts`** (titles, the gone-chapter words,
  the one-chapter rule). A place is drawn with « · » and heard with «, ».

## React and React Router

- **A route's `meta` receives `loaderData`, not `data`.** `meta({ data })` silently gets `undefined`
  and only the emitted document is wrong. `useMatches()` renamed the same field.
- **Only the root route's `HydrateFallback` is honoured in SPA mode.** `root.tsx` draws a frame per
  route id (`PendingPage` in `loading/frames.tsx`) after `useHydrated()`; a new route that waits for
  its first read needs a frame there.
- **Every route goes inside the `layout()` in `routes.ts`**, under `routes/page.tsx`, whose
  `ErrorBoundary` keeps the banner and footer; the root's replaces the whole shell.
- **A stylesheet is loaded only by the routes that import it** in production. A shared component
  using `.account-primary` / `.account-secondary` imports `account.css` (as `StatePanel` does).
- **A child's effect runs before its provider's.** A provider read a child triggers on mount must
  take its inputs (the account) as arguments, as `SavedBooksProvider`'s `read` and `press` do.
- **The antiforgery token is bound to the identity**, so it goes stale on sign-in and sign-out. A
  new state-changing call must go through `send` in `src/api/account.ts`, which retries once.
- **The session notice comes from `refresh()`'s transition** in `SessionProvider`; a new personal
  read that gets a 401 only calls `refresh()`.
- **`<dialog>` opened by `showModal()` in an effect ignores React's `autoFocus`.** Focus explicitly
  right after `showModal()`. A live region outside an open modal dialog is inert, so a sheet that
  announces needs its own `role="status"` (`MomentEditor`).
- **An SVG used as an image cannot reach the page's webfonts**; text in SVG must be inline SVG.

## Player

- **Two `<audio>` elements:** the book's, and the moment editor's preview. Nothing that saves or
  reports position may listen to the preview; a new listener in `PlayerProvider` says which element.
- **A start control («Слухати», «Продовжити», a chapter row) opens the full view, focuses its heading
  and makes the page `inert`.** A spec collapses it before clicking on (`collapsePlayer` and friends
  in `tests/a11y/support.ts`) and reads `data-expanded`, not the hidden toggle's `aria-expanded`. A
  card's press does not open the view.
- **`<html data-player-open>` locks the page.** Never `scrollIntoView` inside the view (set
  `scrollTop`), and never put `transform` or `filter` on `.player`, or the fixed view loses the
  viewport as its containing block.
- **The phone view (under 60em, over 30em tall) is a scroll-snap sheet, not a drag** (022).
  `.player__scroller` snaps to `.player__dismiss` (touch only: reaching it folds, and so does a
  release before its midpoint not heading back, `willFold`), `.player__snap` («Плеєр») and `.player__chapters` («Список»); `usePlayerSheet` only reads where it rests and sets
  `data-detent`. No snap area taller than the screen (iOS drops momentum). What is out of reach is
  `inert` and `aria-hidden` (Playwright's `getByRole` ignores `inert`), so a spec that needs the
  controls at «Список» presses the list button first. WebKit cannot run here: the owner checks the
  iPhone by hand (`specs/022-player-sheet/quickstart.md`).
- **A sheet's first focus follows `click.detail`:** keyboard (0) goes to the first option, pointer
  (1+) to the title without a ring (`focusFor` in `PlayerSheet.tsx`). So Playwright `click()` lands
  on the `h2` and `press('Enter')` on the first option. The opener to return to is read at close.
- **Volume is written only by `applyVolume` and the sleep timer fade, both from `chosenGain()`.** The
  control appears only for a fine hovering pointer whose browser passes `probeVolume`; elsewhere the
  gain is 1. iOS ignores volume writes, so the fade reads it back and gives up. Read a range with
  `toHaveValue`. Script-set positions are inline styles, because `check-design-tokens.mjs` requires
  every `var()` to name a token.
- **Closing a book records the place itself** (`closedPlaces`, kept for the visit) because the
  element has unloaded; a spec must navigate in-site (`__reactRouterDataRouter.navigate`) to see it.
- **Toasts (closing notice, session messages) share one Sonner `Toaster` and the options of
  `showClosingToast`**; change one, change both, and they never stand together. Sonner calls
  `onDismiss` for script dismissals too (hence `endedByScript`) and returns focus on blur, so every
  exit goes through `leaveToast()` first. A spec enters a toast by Alt+T or from the last footer
  link and waits for `opacity: 1`.
- **Interactive things inside a stretched-link card** (`BookCard`, history entries) need
  `position: relative; z-index: 1`, and the card draws its focus outline only for the title link.
- **The book hero's buttons have fixed grid places**, so a late session answer moves nothing; a new
  control gets its own place, never a wrap.
- **`:target` does not follow `pushState`**: the chapter rows' arrival mark follows the router hash.

## Motion and loading

- **Every duration and easing is a token** (`check-design-tokens.mjs` rejects literals outside
  `tokens.css`). The motion-off query `(prefers-reduced-motion: reduce), (forced-colors: active),
(prefers-contrast: more)` is repeated in several stylesheets and as `MOTION_OFF_QUERY` in
  `src/motion/motion.ts`; keep every copy identical.
- **A sheet or drawer closes at the press** (`close()`, focus, `inert`, `aria-expanded`); only its
  picture leaves. Wrap it in `<Leaving open={...}>` and call `useLeaving()`, never
  `{open && <Sheet />}`. Reopening mid-exit calls `showModal()` again; a fading hidden panel also
  needs `inert`.
- **No page cross-fades.** Chromium drops pointer input during a view transition; see
  `docs/BACKLOG.md` before trying again.
- **Waiting states use `useWaiting` (300 ms delay, 500 ms minimum) and `Skeleton.tsx` shapes**,
  announce through `WaitingProvider` only, and hold no text or focus.
- **`.arrives` only on content never in a prerendered document**, since its animation also runs on
  first paint (`prerender.spec.ts` checks). Likewise only `RevealImg` covers wait on their plate.
- **Pending buttons are `aria-disabled`, never `disabled`**, which drops focus in Chromium.
- **Without scripts `/search` is empty** (not prerendered). Known limit, not a regression.
