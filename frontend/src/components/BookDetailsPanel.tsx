import { useId } from 'react'
import type { BookDetail } from '../api/catalogue'
import { shownLanguage } from '../catalogue/facts'
import { formatRunningTime } from '../catalogue/runningTime'
import { AuthorLinks } from './AuthorLink'

/**
 * «Деталі», beside the chapters on a wide screen and after them on a phone
 * (006 ui section 7, FR-018).
 *
 * A description list, because each line is a name and its value, and that is
 * what a screen reader then announces them as. The narrator's line is there
 * only when the book records one: no book in the catalogue does yet, and an
 * empty «Озвучує» would claim something nobody has said.
 *
 * Named by its heading, so it is told apart in a screen reader's landmark list.
 */
export function BookDetailsPanel({ book }: { book: BookDetail }) {
  const headingId = useId()
  const narrator = book.narrator ?? null
  const language = shownLanguage(book.language)

  return (
    <aside className="book-details" aria-labelledby={headingId}>
      <h2 id={headingId} className="book-details__heading">
        Деталі
      </h2>
      <dl className="book-details__list">
        <div>
          <dt>Автор</dt>
          <dd>
            <AuthorLinks authors={book.authors} lang={book.language} />
          </dd>
        </div>
        <div>
          <dt>Тривалість</dt>
          <dd>{formatRunningTime(book.totalRunningTimeSeconds)}</dd>
        </div>
        <div>
          <dt>Розділів</dt>
          <dd>{book.chapterCount}</dd>
        </div>
        {/* Only for a book not in Ukrainian, as on the facts line (017). */}
        {language !== null && (
          <div>
            <dt>Мова</dt>
            <dd>{language}</dd>
          </div>
        )}
        {narrator !== null && (
          <div>
            <dt>Озвучує</dt>
            <dd>{narrator}</dd>
          </div>
        )}
      </dl>
    </aside>
  )
}
