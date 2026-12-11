# Data Model: Loading Without Jumps

Nothing is stored or sent. This file describes the design tokens, the client state and the small
modules the feature adds. Research numbers (R1 and so on) are in research.md.

## 1. Tokens (`frontend/src/styles/tokens.css`)

Added to 019's Motion block, and to its off switch (every duration below becomes `0s` under
`(prefers-reduced-motion: reduce), (forced-colors: active), (prefers-contrast: more)`):

| Token                     | Value    | Used for                                                                 |
| ------------------------- | -------- | ------------------------------------------------------------------------ |
| `--duration-reveal`       | `200ms`  | an arrival's fade (R8), a cover's and a fill's fade (R9)                  |
| `--duration-shimmer`      | `1600ms` | one pass of a skeleton's sheen (R4); slower than one a second (FR-017)   |
| `--duration-spin`         | `900ms`  | one turn of a pending button's mark (R10)                                |
| `--duration-progress`     | `8s`     | the navigation bar growing from 8 to 90 percent (R6)                      |
| `--duration-progress-end` | `200ms`  | the bar completing and fading (R6)                                        |
| `--ease-linear`           | `linear` | the sheen and the mark, which move at an even pace                        |

Easings reused from 019: `--ease-enter` (arrivals, covers), `--ease-exit` (the bar's growth, which
slows towards its end).

Added to the colours (alpha is allowed: none of them is a `--surface*` token, check 2):

| Token               | Value                     | Used for                                                    |
| ------------------- | ------------------------- | ----------------------------------------------------------- |
| `--skeleton`        | `#161f46`                 | a skeleton block on the page column (`--ground`)            |
| `--skeleton-raised` | `#2a3870`                 | a skeleton block on a panel (`--surface`, the player's tabs) |
| `--skeleton-sheen`  | `rgb(240 243 252 / 7%)`   | the band the shimmer moves across a block                   |

They are decoration (Principle I) and carry no contrast obligation. One design floor is added to
`CONTRAST_FLOORS` in `check-design-tokens.mjs`, labelled as having no standard behind it, as the
region floors are: `['--skeleton', '--ground', 1.15, '020, a skeleton block reads as a shape on the
column (design, no standard)']` and `['--skeleton-raised', '--surface', 1.15, '020, the same on a
panel (design, no standard)']`. The same two pairs go, in prose with their measured ratios, into
`specs/003-visual-identity/data-model.md`.

The JavaScript thresholds are not tokens: `WAIT_THRESHOLD_MS = 300` and `WAIT_MINIMUM_MS = 500` in
`frontend/src/loading/waiting.ts`.

## 2. The waiting timeline (`frontend/src/loading/waiting.ts`, pure)

```ts
export const WAIT_THRESHOLD_MS = 300
export const WAIT_MINIMUM_MS = 500

/** What a place draws. */
export type WaitView = 'blank' | 'waiting' | 'done'

/** The three instants a wait is made of, in the clock of `performance.now()`. */
export type WaitClock = {
  readonly startedAt: number | null // the wait began; null: no wait has begun
  readonly shownAt: number | null // the waiting state was drawn; null: not (yet)
  readonly endedAt: number | null // the data arrived; null: still waiting
}

export const IDLE: WaitClock

/** The clock after the place's `waiting` input changed to `waiting` at `now`. */
export function begin(clock: WaitClock, now: number): WaitClock
export function end(clock: WaitClock, now: number): WaitClock

/** The clock after time passed to `now` (records `shownAt` once the threshold is crossed). */
export function tick(clock: WaitClock, now: number): WaitClock

/** What to draw at `now`. */
export function viewAt(clock: WaitClock, now: number): WaitView

/** The next instant at which `viewAt` changes, or null if it will not change by itself. */
export function nextChangeAt(clock: WaitClock, now: number): number | null
```

| From | Event | To | View |
| ---- | ----- | --- | ---- |
| idle (`startedAt` null) | `begin` at t | waiting since t | `blank` until t + 300 |
| waiting, not shown | `tick` past t + 300 | shown at t + 300 | `waiting` |
| waiting, not shown | `end` before t + 300 | idle | `done` (never shown, never announced) |
| shown at S | `end` at E | ended | `waiting` until `max(E, S + 500)`, then `done` |
| ended | `begin` again (a retry) | waiting since the new t | `blank`, and the rows above apply |
| idle | (none) | idle | `done` |

`done` for an idle clock means "nothing to wait for": a place that never waits draws its content.

## 3. The hook (`frontend/src/loading/useWaiting.ts`)

```ts
export function useWaiting(
  waiting: boolean,
  options?: { announce?: string },
): WaitView
```

Holds a `WaitClock` in state, applies `begin`/`end` when `waiting` changes (in an effect), and sets
one timeout for `nextChangeAt`. When the view becomes `waiting` and `announce` is given, it calls
`announceWaiting(announce)`; when it leaves `waiting`, `clearWaiting(announce)`. On the server and
during hydration it returns `'blank'` while `waiting` is true, so a prerendered page never contains a
skeleton (FR-019). Unmounting clears its timeout and its announcement.

## 4. The announcer (`frontend/src/loading/WaitingProvider.tsx`)

```ts
type WaitingContext = {
  announceWaiting(text: string): void
  /** Clears the region only if it still says `text`, so a later wait is not cleared by an earlier. */
  clearWaiting(text: string): void
}
export function WaitingProvider(props: { children: ReactNode }): ReactNode
export function useWaitingAnnouncer(): WaitingContext
```

Renders, after its children, `<div className="visually-hidden waiting-announcer"><StatusRegion
tone="status">{text}</StatusRegion></div>`. Mounted in `root.tsx` inside `PlayerProvider`, wrapping
`SiteHeader`, `main`, `Player`, `SiteFooter` and `Notifications` (018 round 2's toasts), so the
region is a sibling after them and never inside an element `useInertPage` makes inert. Sonner's
own polite region says the toasts; nothing in this feature is a toast (research R3).

The words (spec FR-018, FR-024):

| Place | Words |
| ----- | ----- |
| catalogue page opened directly | «Завантажуємо каталог…» |
| the library | «Завантажуємо вашу бібліотеку…» |
| search results opened directly | «Шукаємо книжки…» |
| a book opened directly, not prerendered | «Завантажуємо книжку…» |
| an author opened directly, not prerendered | «Завантажуємо автора…» |
| the player's «Історія» | «Завантажуємо історію…» (`HISTORY_TEXT.loading`, unchanged) |
| the player's «Нотатки» | «Завантажуємо нотатки…» |
| the navigation bar | «Завантажуємо сторінку…» |

## 5. Pending buttons (`frontend/src/loading/PendingButton.tsx`)

```ts
type PendingButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** True from the press until the answer is handled. */
  pending: boolean
  /** The pending face is drawn (the waiting view of `pending`). */
  shown: boolean
  /** The words of the action in progress, drawn as generated content. */
  pendingLabel: string
  children: string // the label, which is also the accessible name
}

export function PendingButton(props: PendingButtonProps): ReactNode

export function usePendingAction(): {
  pending: boolean
  shown: boolean
  /**
   * Starts `work` and resolves with its value, no earlier than the minimum once the face was shown.
   * While a run is in flight a second call does not start `work` and resolves with `undefined`
   * at once: the guard is a ref, so two submissions in one task are refused (feedback.spec.ts).
   */
  run<T>(work: () => Promise<T>): Promise<T | undefined>
}
```

Attributes on the button:

| State | `aria-label` | `aria-disabled` | `data-pending` | Drawn |
| ----- | ------------ | --------------- | -------------- | ----- |
| resting | the label | absent | absent | the label |
| pressed, under 300 ms | the label | `true` | absent | the label (a second press ignored) |
| pending face | the label | `true` | present | the mark and the pending words, same box |
| answered, holding to the minimum | the label | `true` | present | as above |
| done | the label | absent | absent | the label |

The existing `className` of each call site stays (`.account__actions button`, `.sheet__button`,
`.sheet__button--primary`, `.sheet__button--danger`), so 019's press scale and every colour come
from where they come today; `PendingButton` adds `pending-button`.

## 6. Kept places (summary of research R7)

| Place | Element | Before the answer | After the answer |
| ----- | ------- | ----------------- | ---------------- |
| navigation | 4th `li` of `.site-nav ul` | `span.site-nav__kept`, `visibility: hidden`, `aria-hidden` | `NavLink` «Моя бібліотека», `.arrives` (signed in) |
| account | `.session-menu__slot` | empty, reserved | «Увійти» or the avatar, `.arrives` |
| hero row 1 | `.listen__button` | «Слухати» | the offer's words in `span.arrives` keyed by text |
| hero row 2 | `.save__button`, then `.listen__secondary` | «Зберегти» | «Зберегти», then «Слухати з початку» (`.arrives`) |
| hero progress | `.book-progress` | reserved, empty | track and words, `.arrives` |
| chapter column | `.chapters__list--listen` on every book with a recording | `span.chapters__number` | `button.chapters__play` (`.arrives`) for a listener |
| chapter progress cell | `.chapters__progress` | reserved `min-block-size` | «Ви зупинилися тут», track (`.arrives`) |
| footer and late sections | `#main { min-block-size: 100lvh }` | below the first screen | `.arrives` |

## 7. Attributes the CSS keys on

| Element | Attribute | Set by |
| ------- | --------- | ------ |
| a client-mounted `img.cover-art`, `.player__cover`, `.player__art`, `.player__backdrop` | `data-reveal="waiting" \| "shown"` | `useReveal` |
| a client-mounted `.cover-frame`, `.book-hero__backdrop` | `data-fill="waiting" \| "shown"` | `CoverFrame`, `BookHero` |
| a pending button | `aria-disabled`, `data-pending`, `data-pending-label` | `PendingButton` |
| the navigation bar | `data-state="growing" \| "ending"` | `NavigationProgress` |
| a skeleton | `aria-hidden="true"`, class `.skeleton` and its shape's class | `Skeleton.tsx` |
