import { clockTime } from './timeInWords.ts'

/**
 * How the site names a chapter and a place in it (016 R1 and R2). A chapter is
 * named by its title and never by a number, because the listener sees titles
 * everywhere else; the one rule for a book of a single chapter (no name, since
 * it would only repeat the book) and the words for a chapter that has gone live
 * here, once, so every text agrees.
 *
 * Pure, with no React and sibling imports spelled with `.ts`, so Node's type
 * stripping runs its unit tests directly.
 */

/** The part of a book this needs: its chapters, in the book's order. */
export type NamedChapters = {
  readonly chapters: readonly { readonly position: number; readonly title: string }[]
}

/** A chapter and a time in it, as the history, the way back and the saved position hold it. */
export type PlaceLike = { readonly chapterPosition: number; readonly offsetSeconds: number }

/** What a chapter the book no longer has is called (016 clarification 2). */
export const GONE_CHAPTER = 'розділ, якого вже немає'

/** Between two pieces of a place as it is drawn. Titles hold commas, so a comma would be ambiguous. */
export const SHOWN_SEPARATOR = ' · '

/** Between two pieces of a place as it is heard: a comma is what speech does with a pause. */
export const HEARD_SEPARATOR = ', '

/** The title of the chapter at `position`, or `GONE_CHAPTER` when the book has none there. */
export function chapterTitle(book: NamedChapters, position: number): string {
  return book.chapters.find((chapter) => chapter.position === position)?.title ?? GONE_CHAPTER
}

/**
 * False exactly when the book has one chapter and this is it (016 clarification
 * 3): naming it would only repeat the book. A chapter that has gone is always named.
 */
export function namesChapter(book: NamedChapters, position: number): boolean {
  return !(book.chapters.length === 1 && book.chapters[0].position === position)
}

/** A place as pieces: the chapter's title and the time, or the time alone. */
export function placePieces(book: NamedChapters, place: PlaceLike): string[] {
  const time = clockTime(place.offsetSeconds)

  return namesChapter(book, place.chapterPosition)
    ? [chapterTitle(book, place.chapterPosition), time]
    : [time]
}

/** «Частина 1, розділ 2 · 5:54», for the eye. */
export function joinShown(pieces: readonly string[]): string {
  return pieces.join(SHOWN_SEPARATOR)
}

/** «Частина 1, розділ 2, 5:54», for the ear and for an accessible name. */
export function joinHeard(pieces: readonly string[]): string {
  return pieces.join(HEARD_SEPARATOR)
}

/** «3 з 8», or null for a book of one chapter or a position the book does not have. */
export function chapterCounter(book: NamedChapters, position: number): string | null {
  const index = book.chapters.findIndex((chapter) => chapter.position === position)

  return book.chapters.length < 2 || index === -1 ? null : `${index + 1} з ${book.chapters.length}`
}
