import { Fragment } from 'react'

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
 */
export function Separated({ pieces }: { pieces: readonly string[] }) {
  return (
    <span>
      {pieces.map((piece, at) => (
        <Fragment key={at}>
          {at > 0 && <span aria-hidden="true">{'\u00a0· '}</span>}
          {at > 0 && <span className="visually-hidden-inline">, </span>}
          {piece}
        </Fragment>
      ))}
    </span>
  )
}
