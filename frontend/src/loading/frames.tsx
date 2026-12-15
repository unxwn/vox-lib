import { useLocation, useMatches } from 'react-router'
import { SITE_NAME } from '../brand'
import { breadcrumbsFor } from '../catalogue/breadcrumbs'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { BookHeroSkeleton, CardGridSkeleton, LineSkeleton } from './Skeleton'
import { useFallbackWaiting } from './useFallbackWaiting'
import type { WaitView } from './waiting'

/**
 * The frames of the pages whose own read runs in the browser (020 R5): what each
 * draws at once, and its shapes once the threshold has passed. A page draws the
 * same frame twice: here, while its read runs behind the root's fallback, and in
 * the route itself for what is left of the minimum if the read answered first.
 */

export const SEARCH_WORDS = 'Шукаємо книжки…'
export const CATALOGUE_WORDS = 'Завантажуємо каталог…'
export const BOOK_WORDS = 'Завантажуємо книжку…'
export const AUTHOR_WORDS = 'Завантажуємо автора…'

export function SearchFrame({ view }: { view: WaitView }) {
  return (
    <div className="catalogue catalogue--cards">
      <h1 className="catalogue__heading">Пошук аудіокниг</h1>

      {view === 'waiting' && (
        <>
          <LineSkeleton width="13.75rem" />
          <CardGridSkeleton count={8} />
        </>
      )}
    </div>
  )
}

export function CatalogueFrame({ view }: { view: WaitView }) {
  return (
    <div className="catalogue catalogue--cards">
      <h1 className="catalogue__heading">Каталог аудіокниг</h1>

      {view === 'waiting' && <CardGridSkeleton count={8} />}
    </div>
  )
}

/** The name is not known yet, so nothing is drawn for it before the threshold. */
export function AuthorFrame({ view }: { view: WaitView }) {
  return (
    <div className="catalogue catalogue--cards">
      {view === 'waiting' && (
        <>
          <span className="skeleton skeleton--heading" aria-hidden="true" />
          <LineSkeleton width="11rem" />
          <CardGridSkeleton count={4} />
        </>
      )}
    </div>
  )
}

/** The band, with the trail that does not wait; its body is a shape after the threshold. */
export function BookFrame({ view }: { view: WaitView }) {
  const { pathname } = useLocation()

  return (
    <BookHeroSkeleton
      trail={<Breadcrumbs trail={breadcrumbsFor(pathname, '…')} />}
      shapes={view === 'waiting'}
    />
  )
}

/**
 * The frame, and a title for the document: `<Meta />` has nothing to say until the
 * route's data is in, and a page without a title fails axe's `document-title`.
 */
function Pending({
  words,
  title,
  frame: Frame,
}: {
  words: string
  title: string
  frame: (props: { view: WaitView }) => React.ReactNode
}) {
  const view = useFallbackWaiting(words)

  return (
    <>
      <title>{`${title} · ${SITE_NAME}`}</title>
      <Frame view={view} />
    </>
  )
}

/**
 * What the root draws in the page's place while the route's `clientLoader` runs
 * on a first load. Only the root's `HydrateFallback` is honoured for an address
 * the build did not prerender, because such an address is served by the single
 * page document, which hydrates in the router's SPA mode, where a route's own
 * fallback is ignored (react-router `routes.js`, `!isSpaMode || route.id === 'root'`).
 * A route that is not one of these has nothing to show but the shell.
 */
export function PendingPage() {
  const matches = useMatches()

  switch (matches.at(-1)?.id) {
    case 'routes/search':
      return <Pending words={SEARCH_WORDS} title="Пошук аудіокниг" frame={SearchFrame} />
    case 'routes/catalogue-page':
      return <Pending words={CATALOGUE_WORDS} title="Каталог аудіокниг" frame={CatalogueFrame} />
    case 'routes/book':
      return <Pending words={BOOK_WORDS} title="Книжка" frame={BookFrame} />
    case 'routes/author':
      return <Pending words={AUTHOR_WORDS} title="Автор" frame={AuthorFrame} />
    default:
      return null
  }
}
