# Data Model: Chapters Named by Their Titles

Nothing is stored or sent differently. This file describes the client values and pure functions the
feature adds or changes, and the one request channel it widens. Research numbers (R1 and so on) are
in research.md.

## 1. Chapter names (`frontend/src/player/chapterNames.ts`, new, pure)

```ts
/** The part of a book this needs: its chapters, in the book's order. */
export type NamedChapters = {
  readonly chapters: readonly { readonly position: number; readonly title: string }[]
}

/** A chapter and a time in it, as the history, the way back and the saved position hold it. */
export type PlaceLike = { readonly chapterPosition: number; readonly offsetSeconds: number }

export const GONE_CHAPTER = 'розділ, якого вже немає'
export const SHOWN_SEPARATOR = ' · '
export const HEARD_SEPARATOR = ', '

export function chapterTitle(book: NamedChapters, position: number): string
export function namesChapter(book: NamedChapters, position: number): boolean
export function placePieces(book: NamedChapters, place: PlaceLike): string[]
export function joinShown(pieces: readonly string[]): string
export function joinHeard(pieces: readonly string[]): string
export function chapterCounter(book: NamedChapters, position: number): string | null
```

| Function         | Rule                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------ |
| `chapterTitle`   | the title of the chapter at `position`; `GONE_CHAPTER` when the book has none there                     |
| `namesChapter`   | `false` exactly when `chapters.length === 1` and `chapters[0].position === position`; otherwise `true` |
| `placePieces`    | `namesChapter` ? `[chapterTitle, clockTime(offsetSeconds)]` : `[clockTime(offsetSeconds)]`               |
| `joinShown`      | `pieces.join(' · ')`                                                                                   |
| `joinHeard`      | `pieces.join(', ')`                                                                                    |
| `chapterCounter` | `null` for one chapter or a position not in the book; else `` `${index + 1} з ${chapters.length}` ``   |

Imports: `clockTime` from `./timeInWords.ts` only. No React, no enums, no parameter properties.

`frontend/src/player/chapterNumber.ts` is deleted.

## 2. History sentences (`frontend/src/history/text.ts`, changed)

```ts
/** A sentence: the words before the colon, the pieces after it, and those after the arrow. */
export type EntryParts = { lead: string; first: string[]; after: string[] | null }

export function entryParts(event: HistoryEvent, book: NamedChapters): EntryParts
/** «Слухали: Частина 1, розділ 2 · 0:32 → 5:54» */
export function entrySentence(event: HistoryEvent, book: NamedChapters): string
/** «Слухали: Частина 1, розділ 2, 0:32 до 5:54», which is also the entry link's name. */
export function entryHeard(event: HistoryEvent, book: NamedChapters): string
```

`entrySentence` is `` `${lead}: ${joinShown(first)}` `` plus `` ` → ${joinShown(after)}` `` when `after` is
not null; `entryHeard` the same with `joinHeard` and `' до '`. The per-kind rules are research R3's
table. `NumberOf` is removed. `playPlace`, `groupByDay`, `dayHeading`, `whenParts` and `whenLine`
are unchanged.

## 3. The way back (`frontend/src/history/wayBack.ts`, changed)

```ts
export function wayBackPieces(target: Place, currentChapterPosition: number, book: NamedChapters): string[]
export function offerSentence(target: Place, currentChapterPosition: number, book: NamedChapters): string
```

- `wayBackPieces`: `['Повернутися до <clock>']`, with `chapterTitle(book, target.chapterPosition)`
  appended when `target.chapterPosition !== currentChapterPosition` and
  `namesChapter(book, target.chapterPosition)`.
- `offerSentence`: `` `Можна ${lowerFirst(joinHeard(pieces))}.` ``.
- `wayBackText` is removed. The state machine (`jumped`, `used`, `heard`, `cleared`) is unchanged.

The separator helpers are named `joinShown` and `joinHeard`, not `shown` and `heard`, because
`wayBack.ts` already exports a transition `heard(state, deltaMs)`.

`useWayBack()` in `frontend/src/player/usePlayer.ts` returns `{ direction, pieces: string[] } |
null`.

## 4. The chapter address (`frontend/src/catalogue/chapterAnchor.ts`, new, pure)

```ts
export const CHAPTERS_ANCHOR_ID = 'chapters'
export function chapterAnchorId(position: number): string        // 'chapter-3'
export function chapterHref(slug: string, position: number | null): string
                                                                 // '/books/<slug>#chapter-3' or '/books/<slug>#chapters'
export function chapterFromHash(hash: string): number | null     // '#chapter-3' → 3
```

`chapterHref` encodes the slug with `encodeURIComponent`. `chapterFromHash` accepts exactly
`/^#chapter-([1-9]\d*)$/` and returns null for '', '#chapters', '#chapter-0', '#chapter-x',
'#chapter-3a' and anything else. No imports.

## 5. The full player's requests (`frontend/src/player/PlayerProvider.tsx`, changed)

```ts
export type FullPlayerRequest =
  | { kind: 'open'; opener: HTMLElement | null }
  | { kind: 'collapse' }

export type FullPlayerRequestSource = {
  subscribe: (listener: (request: FullPlayerRequest) => void) => () => void
}
```

`FullPlayerRequests.emit(request)` calls every listener. The context gains:

```ts
/** Folds the full player to its bar, owing focus to nobody (016 FR-017). A no-op when folded. */
collapseFullPlayer: () => void
```

and `openFullPlayer(opener)` becomes `fullPlayer.emit({ kind: 'open', opener })`.

## 6. Announcements (`PlayerProvider.tsx` `ANNOUNCEMENTS`, changed)

| Key             | Before                                         | After                                                           |
| --------------- | ---------------------------------------------- | --------------------------------------------------------------- |
| `closed`        | `(chapter, time) => «… Місце збережено: ${chapter}, ${time}.»` | `(place: string) => «Книжку закрито. Місце збережено: ${place}.»`, `place` = `joinHeard(placePieces(book, place))` |
| `wayBack`       | `offerSentence` with a number function          | `offerSentence` with the book                                   |
| `continued`     | unchanged shape                                 | unchanged shape, its argument from the new `offerSentence`       |

## 7. Row state on the book page

| State (on `.chapters__item`)    | Source                                                       | Drawn as                                  |
| ------------------------------- | ------------------------------------------------------------ | ----------------------------------------- |
| `aria-current="true"`           | the row's chapter is loaded in the player (unchanged)        | `--surface-raised`, 1px `--action` edge    |
| `chapters__item--stopped`       | where the person stopped (unchanged)                         | `--badge-listen` tint                     |
| `chapters__item--arrived` (new) | hydrated, and `chapterFromHash(location.hash)` is this row's | 4px `--link` bar at the inline start       |

The three combine; none hides another. The new state goes when the address's hash stops naming the
row.
