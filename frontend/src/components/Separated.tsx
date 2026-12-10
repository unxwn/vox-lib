import { Fragment } from 'react'

/** What `Separated` needs of a book to tell which pieces are chapter titles. */
type Titled = {
  readonly language: string
  readonly chapters: readonly { readonly title: string }[]
}

/**
 * Pieces of one text (a chapter's title and a time), drawn apart by a centred
 * dot and heard apart by a comma (016 R2); the dot keeps to the piece before it,
 * so a line never starts with one. Titles hold commas, so a comma
 * between title and time would be ambiguous on screen, while a screen reader
 * reads the comma as the pause it is and reads the dot unpredictably. The
 * comma is the inline kind of hidden text, and the whole is one inline element,
 * so a flex container around it (the way back's button) does not turn each
 * piece into an item of its own, which would put a space before the comma in
 * the accessible name.
 *
 * With the `book` the pieces came from, a piece that is one of its chapters'
 * titles carries the book's language, as a title does everywhere else; a time
 * and the words for a chapter that has gone stay in the page's own.
 */
export function Separated({ pieces, book }: { pieces: readonly string[]; book?: Titled }) {
  return (
    <span>
      {pieces.map((piece, at) => (
        <Fragment key={at}>
          {at > 0 && <span aria-hidden="true">{'\u00a0· '}</span>}
          {at > 0 && <span className="visually-hidden-inline">, </span>}
          {book?.chapters.some((chapter) => chapter.title === piece) ? (
            <span lang={book.language}>{piece}</span>
          ) : (
            piece
          )}
        </Fragment>
      ))}
    </span>
  )
}
