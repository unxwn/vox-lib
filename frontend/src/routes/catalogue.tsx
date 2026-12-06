import { useEffect, useRef } from 'react'
import { useLocation, useNavigate, useNavigation } from 'react-router'
import type { PagedBooks } from '../api/catalogue'
import { catalogueMeta } from '../catalogue/meta'
import { loadCataloguePage, type CatalogueState } from '../catalogue/page'
import { BookList } from '../components/BookList'
import { EmptyState } from '../components/EmptyState'
import { ErrorState } from '../components/ErrorState'
import { LoadingState } from '../components/LoadingState'
import { Pagination } from '../components/Pagination'
import '../styles/catalogue.css'

export async function loader() {
  return loadCataloguePage(undefined)
}

export function meta() {
  return catalogueMeta(1)
}

export default function CatalogueRoute({ loaderData }: { loaderData: CatalogueState }) {
  return <Catalogue state={loaderData} />
}

/**
 * The history entry the catalogue was last shown for, or null before it has
 * been shown in this session.
 *
 * It lives outside the component on purpose. Page one and the later pages are
 * separate route modules, so moving between them unmounts one and mounts the
 * other, and anything held in a ref is born fresh each time. A per-component
 * "is this the first render" flag would therefore be true on every page change
 * and focus would never move.
 *
 * It is an entry rather than a boolean because the effect below can run more
 * than once for one arrival (React 19.3 was seen to run it twice while
 * hydrating the dev server's page). A boolean counted the second run as a page
 * change and took focus on arrival; the same entry seen twice is recognisably
 * not one.
 */
let catalogueShownFor: string | null = null

export function Catalogue({ state }: { state: CatalogueState }) {
  const navigation = useNavigation()
  const navigate = useNavigate()
  const location = useLocation()
  const headingRef = useRef<HTMLHeadingElement>(null)

  // FR-019. Without this, following a pagination link leaves focus on the link
  // that no longer exists and a screen reader user restarts from the page
  // furniture, several tab stops away from the books they asked for. Arriving
  // fresh is excluded: nothing has moved yet, and taking focus on arrival would
  // be its own defect.
  useEffect(() => {
    const previous = catalogueShownFor
    catalogueShownFor = location.key

    if (previous === null || previous === location.key) {
      return
    }

    headingRef.current?.focus()
  }, [location.key])

  const isLoading = navigation.state === 'loading'

  return (
    <div className="catalogue catalogue--cards">
      <h1 ref={headingRef} tabIndex={-1} className="catalogue__heading">
        Каталог аудіокниг
      </h1>

      {state.status === 'unavailable' && (
        <ErrorState onRetry={() => void navigate('.', { replace: true })} />
      )}

      {state.status === 'no-such-page' && <EmptyState reason="no-such-page" />}

      {state.status === 'ok' && <CatalogueResults page={state.page} isLoading={isLoading} />}
    </div>
  )
}

function CatalogueResults({ page, isLoading }: { page: PagedBooks; isLoading: boolean }) {
  const first = (page.page - 1) * page.pageSize + 1
  const last = first + page.items.length - 1

  return (
    <>
      {/*
        The announcement without the visible line (006 FR-007: no book count
        above the grid). FR-014 of 004 still wants the position announced
        whenever the displayed set changes, so the same text stays in a polite
        region that only a screen reader hears.
      */}
      <p className="visually-hidden" role="status">
        {page.totalCount === 0
          ? 'Наразі жодної книжки'
          : `Сторінка ${page.page} з ${page.pageCount} · книжки ${first}–${last} з ${page.totalCount}`}
      </p>

      {isLoading && <LoadingState />}

      {page.items.length === 0 ? (
        <EmptyState reason="catalogue-is-empty" />
      ) : (
        <BookList books={page.items} headingLevel={2} />
      )}

      <Pagination currentPage={page.page} pageCount={page.pageCount} />
    </>
  )
}
