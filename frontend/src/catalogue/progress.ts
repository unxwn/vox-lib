/**
 * How much of a book a person has heard, derived from the one position 005
 * keeps for them (006 data-model.md section 2, research R2).
 *
 * Nothing here is stored. The share heard and each chapter's state are a
 * function of the position and the chapter running times the book page already
 * has, so the hero, the chapter list and the player can never disagree about
 * them: they all ask this.
 *
 * Pure, with no React and no imports, so Node's type stripping runs its unit
 * tests directly (tests/unit/progress.test.ts).
 */

/** The part of a book this needs: its chapters, in any order. */
export type ProgressBook = {
  readonly chapters: readonly { readonly position: number; readonly runningTimeSeconds: number }[]
}

/**
 * A point in the book: the saved position, or, while the book is loaded in the
 * player, the player's chapter and elapsed time (FR-017).
 */
export type ProgressPoint = {
  readonly chapterPosition: number
  readonly offsetSeconds: number
  readonly finished: boolean
}

/** One chapter: heard to the end, heard in part (a percentage), or not reached. */
export type ChapterProgress = 'complete' | { readonly partial: number } | 'none'

export type BookProgress =
  /** Nothing to show: signed out, not started, still being read, or a book with no running time. */
  | { readonly kind: 'none' }
  /** The position names a chapter the book does not have. Shown as nothing, never as a wrong figure. */
  | { readonly kind: 'unknown' }
  | {
      readonly kind: 'started'
      readonly percent: number
      readonly chapters: ReadonlyMap<number, ChapterProgress>
      /** The chapter that says «Ви зупинилися тут». */
      readonly stopped: number
    }
  | {
      readonly kind: 'finished'
      readonly percent: 100
      readonly chapters: ReadonlyMap<number, ChapterProgress>
    }

const NONE: BookProgress = { kind: 'none' }

/**
 * A share as a whole percentage for a book or chapter that is not finished: at
 * least 1, because a person who has heard a few seconds has begun, and at most
 * 99, because only a finished book reads 100 (FR-012).
 */
function percentOf(heard: number, total: number): number {
  const share = total > 0 ? heard / total : 0

  return Math.max(1, Math.min(99, Math.round(share * 100)))
}

export function bookProgress(book: ProgressBook, point: ProgressPoint | null): BookProgress {
  if (point === null) {
    return NONE
  }

  // In the order 005 plays them, whatever order they arrived in.
  const chapters = [...book.chapters].sort((a, b) => a.position - b.position)
  const total = chapters.reduce((sum, chapter) => sum + chapter.runningTimeSeconds, 0)

  if (total <= 0) {
    return NONE
  }

  if (point.finished) {
    return {
      kind: 'finished',
      percent: 100,
      chapters: new Map(chapters.map((chapter) => [chapter.position, 'complete' as const])),
    }
  }

  const index = chapters.findIndex((chapter) => chapter.position === point.chapterPosition)

  if (index === -1) {
    return { kind: 'unknown' }
  }

  const stopped = chapters[index]
  const offset = Math.min(Math.max(point.offsetSeconds, 0), stopped.runningTimeSeconds)
  const before = chapters
    .slice(0, index)
    .reduce((sum, chapter) => sum + chapter.runningTimeSeconds, 0)

  return {
    kind: 'started',
    percent: percentOf(before + offset, total),
    stopped: stopped.position,
    chapters: new Map(
      chapters.map((chapter, at): [number, ChapterProgress] => [
        chapter.position,
        at < index
          ? 'complete'
          : at === index
            ? { partial: percentOf(offset, chapter.runningTimeSeconds) }
            : 'none',
      ]),
    ),
  }
}
