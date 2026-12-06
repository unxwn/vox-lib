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

| Token                 | Starting value | Pairs added to the matrix (floor)                                                   |
| --------------------- | -------------- | ----------------------------------------------------------------------------------- |
| `--surface-chrome`    | `#0b1330`      | `--text`, `--text-muted`, `--heading`, `--link` on it (4.5); `--focus` on it (3)    |
| `--surface-sunk`      | `#0d1534`      | `--text`, `--text-muted` on it (4.5); `--border-control` against it (3)             |
| `--badge-listen`      | `#221f4a`      | `--badge-listen-text` on it (4.5)                                                   |
| `--badge-listen-text` | `#cbb8ff`      | on `--ground` (4.5), on `--badge-listen` (4.5)                                      |
| `--badge-soon`        | `#191f3a`      | `--text-muted` on it (4.5)                                                          |
| `--track`             | `#272e48`      | `--action` against it (3), the filled part of a progress bar reading as distinct   |
| `--hero-scrim`        | `rgb(7 13 34 / 60%)` | not a surface (alpha allowed); hero contrast proven by `hero-contrast.spec.ts`  |
| `--ground-grain-lo`, `--ground-grain-hi` | widened (research R10) | the existing "grain reading as texture" floor raised; "on ground" rows recomputed |
