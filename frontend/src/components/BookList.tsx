import type { ReactNode } from 'react'
import type { BookSummary } from '../api/catalogue'
import { BookCard } from './BookCard'

/**
 * A grid of book cards, as the catalogue, a search and an author's page show
 * them.
 *
 * One component rather than the same markup in three routes, because this is
 * exactly the part that must not drift (006 FR-009): one link per book, named
 * by its title, with the credits as plain text beside it. The credits are links
 * on the book page and the author pages instead, where they are not inside
 * another link.
 *
 * The library page gives each card a control of its own through `renderExtra`, with the class
 * that says so; the catalogue, a search and an author's page pass neither (023).
 */
export function BookList({
  books,
  headingLevel,
  cardClassName,
  renderExtra,
}: {
  books: readonly BookSummary[]
  headingLevel: 2 | 3
  cardClassName?: string
  /** Rendered last inside each card. It has to sit above the title link's stretched `::after`. */
  renderExtra?: (book: BookSummary) => ReactNode
}) {
  return (
    <ul className="book-grid">
      {books.map((book) => (
        <BookCard key={book.slug} book={book} headingLevel={headingLevel} className={cardClassName}>
          {renderExtra?.(book)}
        </BookCard>
      ))}
    </ul>
  )
}
