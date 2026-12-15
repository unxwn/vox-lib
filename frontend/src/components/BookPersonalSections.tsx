import { useState } from 'react'
import type { BookDetail } from '../api/catalogue'
import { BookHistory } from '../history/BookHistory'
import { useBookHistory } from '../history/HistoryProvider'
import type { NoteDraft } from '../notes/noteDraft'
import { BookNotes } from '../notes/BookNotes'
import { useBookNotes } from '../notes/NotesProvider'

/**
 * «Мої нотатки» and «Історія прослуховування», one after the other at the end of
 * the book page's side column, which arrive together (020 R7.6).
 *
 * Each is drawn only once its own read has answered, and the two reads answer at
 * different moments. Whichever came second would be inserted above or beside the
 * first and move it, which the layout shift measure counts. So neither is drawn
 * until both have answered, and once they have, the pair stays drawn: a later
 * change to either (a note added, the history cleared) is the person's own action
 * and goes in place. A visitor, and a listener whose reads have not answered, see
 * nothing here, as before.
 */
export function BookPersonalSections({
  book,
  restore,
  onRestored,
}: {
  book: BookDetail
  restore?: NoteDraft
  onRestored?: () => void
}) {
  const notes = useBookNotes(book.slug)
  const history = useBookHistory(book.slug)
  const answered = notes.status !== 'loading' && history.status !== 'loading'
  const [released, setReleased] = useState(false)

  if (answered && !released) {
    setReleased(true)
  }

  // Not signed in: both sections render nothing themselves, so they are mounted at
  // once and the session's answer needs no extra wait.
  if (notes.signedIn && !released) {
    return null
  }

  return (
    <>
      <BookNotes book={book} restore={restore} onRestored={onRestored} />
      <BookHistory book={book} />
    </>
  )
}
