import { useId, useState } from 'react'
import type { BookDetail } from '../api/catalogue'
import { ClearHistory } from './ClearHistory'
import { HistoryList } from './HistoryList'
import { useBookHistory } from './HistoryProvider'
import { HISTORY_TEXT, showAllText } from './messages'

/** How many entries the section shows before the disclosure. */
const LATEST = 5

/**
 * «Історія прослуховування» on the book page, after «Мої нотатки» (012
 * contracts/ui.md section 3). Only for a signed-in person with at least one
 * entry, once the session and the read have said so: nothing is drawn for
 * anyone else, nor while it loads, nor when it fails, so a visitor's page is
 * what it was and nothing in it shifts when this arrives. It shows the latest
 * five entries and, past that, a disclosure for the rest in place. Clearing
 * ends with the section going and focus going to the page, as `BookNotes` does
 * when its last note goes.
 */
export function BookHistory({ book }: { book: BookDetail }) {
  const headingId = useId()
  const listId = useId()
  const { signedIn, status, items, deviceId } = useBookHistory(book.slug)
  const [all, setAll] = useState(false)

  if (!signedIn || status !== 'ready' || items.length === 0) {
    return null
  }

  const more = items.length > LATEST
  const shown = all ? items : items.slice(0, LATEST)

  return (
    <section className="book-history arrives" aria-labelledby={headingId}>
      <div className="book-notes__head">
        <h2 id={headingId} className="book-notes__heading">
          {HISTORY_TEXT.sectionHeading}
        </h2>
      </div>

      <div id={listId}>
        <HistoryList
          book={book}
          events={shown}
          isOtherDevice={(event) => deviceId !== null && event.deviceId !== deviceId}
        />
      </div>

      {more && (
        <button
          type="button"
          className="sheet__button book-history__more"
          aria-expanded={all}
          aria-controls={listId}
          onClick={() => setAll((previous) => !previous)}
        >
          {all ? HISTORY_TEXT.collapse : showAllText(items.length)}
        </button>
      )}

      <ClearHistory
        slug={book.slug}
        // The section goes with the last entry, so focus goes to the page.
        onCleared={() => document.getElementById('main')?.focus()}
      />
    </section>
  )
}
