import { Link } from 'react-router'
import { CatalogueIcon } from '../components/icons'
import { SearchSuggestions } from '../components/SearchSuggestions'
import { notFoundMeta } from '../catalogue/meta'
import '../styles/account.css'
import '../styles/catalogue.css'

export function meta() {
  return notFoundMeta()
}

/**
 * What is shown when an address matches nothing.
 *
 * FR-011 asks for more than the status code: it has to name what could not be
 * found and offer a way onward, so a visitor who followed a stale link is not
 * left at a dead end. Exported separately from the route because a book's own
 * page renders it too, for a slug that is unknown or unpublished.
 */
export function NotFound({ what = 'Сторінку' }: { what?: string }) {
  return (
    <div className="page-state">
      <div className="state state--empty not-found">
        {/*
          Decoration: inline SVG and not an image, so the page's own webfont draws it, and
          `aria-hidden`, so the heading below is what is read (021 FR-037).
        */}
        <svg
          className="not-found__numeral"
          viewBox="0 0 240 128"
          aria-hidden="true"
          focusable="false"
        >
          <text x="120" y="64" textAnchor="middle" dominantBaseline="central">
            404
          </text>
        </svg>
        <h1 className="state__title" tabIndex={-1}>
          {what} не знайдено
        </h1>
        <p>Можливо, посилання застаріло або сторінку перенесли.</p>
        <div className="state__actions">
          <Link className="account-primary" to="/books">
            <CatalogueIcon size={20} />
            До каталогу
          </Link>
          <Link className="account-secondary" to="/">
            На головну
          </Link>
        </div>
      </div>

      {/*
        A way to look for what was wanted is worth more here than a way back to
        somewhere the visitor was never trying to go (FR-021).
      */}
      <SearchSuggestions />
    </div>
  )
}

export default function NotFoundRoute() {
  return <NotFound />
}
