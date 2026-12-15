import { Link } from 'react-router'
import { SearchSuggestions } from '../components/SearchSuggestions'
import { BookList } from '../components/BookList'
import { ErrorState } from '../components/ErrorState'
import { StatePanel } from '../components/StatePanel'
import { Pagination } from '../components/Pagination'
import { loadSearch, searchHref, type SearchState } from '../catalogue/search'
import { SEARCH_WORDS, SearchFrame } from '../loading/frames'
import { useFallbackHold } from '../loading/useFallbackWaiting'
import { SITE_NAME } from '../brand'
import '../styles/catalogue.css'

/**
 * Search runs in the browser and nowhere else.
 *
 * `clientLoader` rather than `loader` is the whole of T060's prerender
 * exclusion: a result set depends on a query string, so there is no fixed
 * document to emit at build time, and listing one page per possible term is not
 * a thing that can be done. FR-012 asks for the catalogue and the book pages to
 * be real documents; it explicitly does not ask that of result pages.
 */
export async function clientLoader({ request }: { request: Request }) {
  return loadSearch(request.url)
}

export function meta() {
  return [
    { title: `Пошук аудіокниг · ${SITE_NAME}` },
    // Result pages are not for indexing: they are one visitor's query, they
    // duplicate content that already has a permanent address in the catalogue,
    // and an indexed one sends a reader to a page that may no longer match.
    { name: 'robots', content: 'noindex, follow' },
  ]
}

export default function SearchRoute({ loaderData }: { loaderData: SearchState }) {
  const held = useFallbackHold(SEARCH_WORDS)

  if (held) {
    return <SearchFrame view="waiting" />
  }

  return (
    <div className="catalogue catalogue--cards">
      <h1 className="catalogue__heading">Пошук аудіокниг</h1>

      {/*
        No form here. The field lives in the banner and is on every page, so a
        second one in the body would give this page two search landmarks and two
        inputs named the same thing, which is precisely what FR-011 forbids. The
        header field carries the current term, so nothing is lost by removing
        this one.
      */}
      <SearchResults state={loaderData} />
    </div>
  )
}

function SearchResults({ state }: { state: SearchState }) {
  if (state.status === 'idle') {
    return (
      <>
        <p className="search__prompt">
          Введіть назву книжки або ім'я автора, щоб знайти її в каталозі.
        </p>
        {/*
          Before anything has been typed, in place of the results. Nothing
          suggests results *while* a visitor types (FR-024): this is a starting
          point, not a typeahead.
        */}
        <SearchSuggestions />
      </>
    )
  }

  if (state.status === 'unavailable') {
    return <ErrorState />
  }

  if (state.status === 'no-such-page') {
    return (
      <StatePanel
        mark="search"
        title="Такої сторінки немає"
        actions={
          <Link className="account-primary" to={searchHref(state.term, 1)}>
            До першої сторінки результатів
          </Link>
        }
      >
        <p>Такої сторінки результатів немає.</p>
      </StatePanel>
    )
  }

  const { term, page } = state
  const first = (page.page - 1) * page.pageSize + 1
  const last = first + page.items.length - 1

  return (
    <>
      {/*
        FR-014. Polite, and deliberately without moving focus: a visitor who has
        just typed is still in the search field, and pulling focus to the results
        would take the keyboard away mid-thought and make refining a term
        painful. The catalogue moves focus on a page change because there the
        visitor followed a link and left the field behind; here they did not.

        Visible as well as announced, so the count is one fact stated once rather
        than a hidden message duplicating a visible one.
      */}
      <p className="catalogue__position" role="status">
        {page.totalCount === 0
          ? `За запитом «${term}» нічого не знайдено`
          : `Знайдено книжок: ${page.totalCount} · сторінка ${page.page} з ${page.pageCount} · показано ${first}–${last}`}
      </p>

      {page.totalCount === 0 ? (
        <StatePanel
          mark="search"
          title="Нічого не знайдено"
          actions={
            <>
              <Link className="account-primary" to="/books">
                Переглянути каталог
              </Link>
              <Link
                className="account-secondary"
                to={`/feedback?kind=book&title=${encodeURIComponent(term)}`}
              >
                Попросіть її додати
              </Link>
            </>
          }
        >
          <p>
            Спробуйте змінити запит: перевірте написання або введіть частину назви чи прізвища
            автора. Не знайшли потрібну книжку? Попросіть її додати.
          </p>
        </StatePanel>
      ) : (
        <BookList books={page.items} headingLevel={2} />
      )}

      <Pagination
        currentPage={page.page}
        pageCount={page.pageCount}
        hrefFor={(number) => searchHref(term, number)}
        label="Сторінки результатів пошуку"
      />
    </>
  )
}
