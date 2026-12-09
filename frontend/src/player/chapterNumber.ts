import type { BookDetail } from '../api/catalogue'

/** A chapter's number in the book, the one «Розділ 2 з 8» under the slider uses. */
export function chapterNumberIn(book: BookDetail): (chapterPosition: number) => number {
  return (chapterPosition) =>
    book.chapters.findIndex((chapter) => chapter.position === chapterPosition) + 1
}
