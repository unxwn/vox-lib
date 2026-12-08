import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { BookSummary } from '../api/catalogue'
import { bookHref } from '../catalogue/book'
import { formatRunningTime } from '../catalogue/runningTime'
import { AuthorNames } from './AuthorLink'
import { CoverFrame } from './CoverFrame'
import { ClockIcon, PlaySmallIcon } from './icons'

type BookCardProps = {
  book: BookSummary
  /** h2 under a page's h1; h3 where the page already has h2 sections above the list. */
  headingLevel: 2 | 3
  /** Extra class for a variant of the card, such as a book in progress. */
  className?: string
  /**
   * Rendered last inside the card. Anything interactive placed here must sit
   * above the title link's stretched `::after` (`position: relative; z-index:
   * 1`), or a click on it opens the book instead (008 ui section 4).
   */
  children?: ReactNode
}

/**
 * How wide a card's cover is laid out at the widest column, for `sizes`. The
 * grid's tracks are at least 220 px and share a 1240 px column, which puts a
 * desktop card at about 270 px.
 */
const COVER_WIDTH = 270

/**
 * One book in a grid of covers (006 User Story 1, contracts/ui.md section 4),
 * on the catalogue, search results and an author's page alike (FR-009).
 *
 * The title is the only link, and its `::after` is stretched over the whole
 * card, so the card is one tab stop named by the title and a click anywhere on
 * it opens the book (FR-004, research R6). Wrapping the card in the link instead
 * would make its name the whole card's text. Everything else is plain text read
 * after the title: the credits (FR-005, no second link inside the first), the
 * running time and the availability label, which says in words what it means
 * rather than leaving it to the colour or the icon (FR-006).
 *
 * The label is drawn over the cover's top-left corner (011 FR-027, research
 * R9) and is last in reading order, after the running time, so a screen reader
 * hears the title, the authors, the running time and the availability, once
 * each. It is in the DOM after the meta line and not inside the cover's frame
 * for that reason, and is placed by the stylesheet at the same offset from the
 * cover's corner on every card, whatever the cover looks like.
 *
 * The title carries no `lang`: a summary does not say what language the book
 * is in, and guessing would be worse than inheriting the page's.
 */
export function BookCard({ book, headingLevel, className, children }: BookCardProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'

  return (
    <li className={className === undefined ? 'book-card' : `book-card ${className}`}>
      <CoverFrame cover={book.cover} width={COVER_WIDTH} />
      <Heading className="book-card__title">
        <Link to={bookHref(book.slug)}>{book.title}</Link>
      </Heading>
      <p className="book-card__authors">
        <AuthorNames authors={book.authors} />
      </p>
      <p className="book-card__meta">{formatRunningTime(book.totalRunningTimeSeconds)}</p>
      {book.hasRecording ? (
        <p className="book-card__availability book-card__availability--listen">
          <PlaySmallIcon size={12} className="book-card__availability-icon" />
          Можна слухати
        </p>
      ) : (
        <p className="book-card__availability book-card__availability--soon">
          <ClockIcon size={12} className="book-card__availability-icon" />
          Аудіо незабаром
        </p>
      )}
      {children}
    </li>
  )
}
