import { useEffect, useId, useRef } from 'react'
import type { BookDetail } from '../api/catalogue'
import { NoteList } from './NoteList'
import { useBookNotes } from './NotesProvider'

/**
 * «Мої нотатки» on the book page, after «Деталі» (011 FR-014). Only for a
 * signed-in person who has at least one note on this book: the empty state,
 * and the way to write one, belong to the player's tab (spec clarifications).
 * Nothing is drawn until the session and the read have said so, and nothing is
 * drawn at all for anyone else, so a signed-out page is exactly what it was
 * (FR-021). A note being edited when the session ends keeps the section until
 * the edit is closed (`kept`), and focus then goes to the page.
 */
export function BookNotes({ book }: { book: BookDetail }) {
  const headingId = useId()
  const { signedIn, kept, notes } = useBookNotes(book.slug)
  const shown = (signedIn || kept) && notes.length > 0
  const was = useRef(shown)

  useEffect(() => {
    if (was.current && !shown && document.activeElement === document.body) {
      document.getElementById('main')?.focus()
    }

    was.current = shown
  })

  if (!shown) {
    return null
  }

  return (
    <section className="book-notes" aria-labelledby={headingId}>
      <div className="book-notes__head">
        <h2 id={headingId} className="book-notes__heading">
          Мої нотатки
        </h2>
        <span className="count" aria-hidden="true">
          {notes.length}
        </span>
      </div>

      <NoteList
        book={book}
        notes={notes}
        // The section goes with its last note, so focus goes to the page.
        onEmpty={() => document.getElementById('main')?.focus()}
      />

      <p className="book-notes__hint">
        Нову нотатку можна додати з програвача: вона запам'ятає хвилину, на якій ви її записали.
      </p>
    </section>
  )
}
