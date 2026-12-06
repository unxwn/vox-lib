# Data Model: Site Redesign

Nothing new is stored on the server. One field joins a wire contract, one derived value is
computed on the client, and one preference is kept on the device.

## 1. BookSummary gains `hasRecording` (wire contract)

| Field          | Type    | Source                                     | Rule                                                        |
| -------------- | ------- | ------------------------------------------ | ----------------------------------------------------------- |
| `hasRecording` | boolean | `Book.HasRecording` in `VoxLib.Model`      | true when the book has chapters and every chapter is recorded |

- Mapped once, in `BookEndpoints.ToSummary`, which the catalogue, search and author responses all
  use. Same value `BookDetail.hasRecording` already carries for the same book.
- Domain and persistence unchanged: the rule exists, and every list query already loads chapters.
- Contract: [contracts/catalogue.yaml](contracts/catalogue.yaml).

## 2. Book progress (derived on the client)

Input: a `BookDetail` (chapters with `position` and `runningTimeSeconds`) and a position, which is
either the saved `ListeningPosition` (`chapterPosition`, `offsetSeconds`, `finished`) or, while the
book is loaded in the player, the player's current chapter and elapsed seconds.

Output:

```text
BookProgress =
  | { kind: 'none' }                                    no position: signed out, not started,
                                                          or still being read
  | { kind: 'unknown' }                                 the position names a chapter the book
                                                          does not have: render nothing
  | { kind: 'started', percent, chapters, stopped }
  | { kind: 'finished', percent: 100, chapters }

chapters: Map<chapterPosition, ChapterProgress>
ChapterProgress = 'complete' | { partial: percent } | 'none'
stopped: chapterPosition                                 the chapter that says «Ви зупинилися тут»
```

Rules (unit-tested in `frontend/tests/unit/progress.test.ts`):

- Heard seconds = sum of running times of chapters ordered before the stopped chapter + the offset,
  with the offset clamped to `[0, that chapter's running time]`.
- Book percent = heard ÷ total running time. `0 < share < 1` → `max(1, min(99, round(share × 100)))`.
  Exactly 0 (a saved position at the very start) is still `started` with 1%: the person has begun.
  `finished: true` → 100, every chapter `complete`, no `stopped`.
- Chapter states: before the stopped chapter `complete`; the stopped chapter `{ partial }` with the
  same rounding applied to offset ÷ its running time; after it `none`.
- A total running time of 0 (no chapters) → `none`.
- Ordering is by chapter `position`, the same flat list 005 plays through.

Not stored anywhere; recomputed on every render from inputs that are already present.

## 3. Skip intervals (device preference)

| Key                          | Value                           | Default               |
| ---------------------------- | ------------------------------- | --------------------- |
| `voxlib.skipIntervals`       | JSON `{"back":15,"forward":30}` | `{back:10,forward:10}` |

- Each value must be one of `5, 10, 15, 30`; any other stored value, unparsable JSON, a missing key
  or storage that throws falls back to 10 for that side. Writing never throws (caught, applied to
  the session anyway), exactly as `voxlib.playbackRate`.
- Not tied to the account and not sent to the server.
- Read once when the player provider mounts; written on every change in the settings sheet.

Unit-tested in `frontend/tests/unit/skipIntervals.test.ts` (parse and fallback rules).

## 4. Design tokens added

Opaque values flattened from the canvas's translucent fills over `--ground`; the final hex values
are computed and recorded, with measured ratios, by the token task, and every pair that carries
text joins the enforced matrix in `frontend/scripts/check-design-tokens.mjs`.

| Token                 | Starting value | Final value | Flattened from (over `--ground` `#070d22`)       | Pairs in the matrix, measured (floor)                                                                                                   |
| --------------------- | -------------- | ----------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `--surface-chrome`    | `#0b1330`      | `#0b1330`   | opaque on the canvas                             | `--text` 14.94, `--text-muted` 9.31, `--heading` 16.46, `--link` 10.46 on it (4.5); `--focus` 11.87, `--action` 5.06, `--border-control` 5.12 on it (3)  |
| `--surface-sunk`      | `#0d1534`      | `#0d1534`   | opaque on the canvas                             | `--text` 14.64, `--text-muted` 9.13 on it (4.5); `--border-control` 5.01 against it (3)                                                  |
| `--badge-listen`      | `#221f4a`      | `#201f47`   | `rgb(147 112 240 / 18%)`, the violet of `--action` | `--badge-listen-text` 8.78 on it (4.5); on it as the card hover tint, `--heading` 14.04, `--text` 12.74, `--text-muted` 7.94 (4.5)                                                                                               |
| `--badge-listen-text` | `#cbb8ff`      | `#cbb8ff`   | opaque on the canvas                             | on `--ground` 10.86 (4.5), on `--badge-listen` 8.78 (4.5)                                                                               |
| `--badge-soon`        | `#191f3a`      | `#1b2238`   | `rgb(175 184 220 / 12%)`, the grey of `--text-muted` | `--text-muted` 8.04 on it (4.5)                                                                                                      |
| `--track`             | `#272e48`      | `#2a2f41`   | `rgb(255 255 255 / 14%)`                         | `--action` 3.68 against it (3)                                                                                                          |
| `--hero-scrim`        | `rgb(7 13 34 / 60%)` | `rgb(7 13 34 / 60%)` | not flattened: a layer, not a surface   | none in the matrix (alpha allowed); hero contrast proven by `hero-contrast.spec.ts`                                                     |
| `--sheet-backdrop`    | (US3, T039)    | `rgb(7 13 34 / 60%)` | not flattened: the player settings sheet's `::backdrop` | none (alpha allowed, carries no text) |
| `--content-max`       | (T007)         | `1240px`    | not a colour                                     | none                                                                                                                                    |
| `--ground-grain-lo`, `--ground-grain-hi` | widened (research R10) | set by T047 | not flattened | the existing "grain reading as texture" floor raised; "on ground" rows recomputed |

US3 added two rows for existing tokens: the skip number is 7px text inside an inline SVG, so
`--heading` is held to 4.5 on `--surface-raised` (the bar, 10.70) and on `--surface` (the expanded
view's panel and a hovered button, 13.06). axe cannot measure text inside an SVG, so
`player-layout.spec.ts` checks the rendered pair instead.

The contracts do not quote the canvas's rgba for the two marks, so the source colours above are the
site's own roles at the canvas's stated alpha (violet 18%, grey 12%): `--action` for the violet and
`--text-muted` for the grey. The starting values imply sources very close to both. Measured ratios
are WCAG 2.x, recomputed by `check-design-tokens.mjs` on every `pnpm lint`.
