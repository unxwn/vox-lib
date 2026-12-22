import { useId } from 'react'
import { Link } from 'react-router'
import type { LandingShelf } from '../catalogue/landingShelves'
import { BookList } from './BookList'
import { PaginationNextIcon } from './icons'

/**
 * One shelf of the home page: a region named by its heading, the catalogue's
 * own cards under it, and on the last shelf shown the way to the whole
 * catalogue (024 FR-010, FR-011, FR-015).
 *
 * It is in the prerendered document, so it carries no `.arrives`, no live
 * region and no focus code: nothing on it announces or takes focus on its own
 * (FR-016). The heading row is the one «Продовжити слухати» uses (FR-017).
 */
export function Shelf({ title, books, withCatalogueLink }: LandingShelf) {
  const headingId = useId()

  return (
    <section className="landing__shelf" aria-labelledby={headingId}>
      <div className="landing__shelf-head">
        <h2 id={headingId}>{title}</h2>
        {withCatalogueLink ? (
          <Link className="pill-link" to="/books">
            Увесь каталог
            <PaginationNextIcon size={16} className="pill-link__icon" />
          </Link>
        ) : null}
      </div>
      <BookList books={books} headingLevel={3} />
    </section>
  )
}
