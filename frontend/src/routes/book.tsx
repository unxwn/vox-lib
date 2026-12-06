import { useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router'
import type { BookDetail } from '../api/catalogue'
import { loadBook, type BookState } from '../catalogue/book'
import { bookMeta } from '../catalogue/meta'
import { formatRunningTime } from '../catalogue/runningTime'
import { AuthorLinks } from '../components/AuthorLink'
import { ChapterList } from '../components/ChapterList'
import { CoverArt } from '../components/CoverArt'
import { ErrorState } from '../components/ErrorState'
import { ListenControl } from '../components/ListenControl'
import { NotFound } from './not-found'
import { SITE_NAME } from '../brand'
import '../styles/catalogue.css'

export async function loader({ params }: { params: { slug?: string } }) {
  return loadBook(params.slug)
}

/**
 * The same read, in the browser, for an address the build did not prerender.
 *
 * Only published books are prerendered, so only they have a .data file to load
 * from. A slug that is unknown, or that belongs to an unpublished book, has
 * none, and asking for one yields a bare 404 that the router cannot turn into
 * route data: the page then dies with "Application Error" instead of saying the
 * book was not found, which is precisely the case FR-011 exists for.
 *
 * So the prerendered data is used when it is there, and the API is asked
 * directly when it is not. The answer is the same either way, because the API
 * does not distinguish an unpublished book from an absent one.
 */
export async function clientLoader({
  params,
  serverLoader,
}: {
  params: { slug?: string }
  serverLoader: () => Promise<unknown>
}): Promise<BookState> {
  try {
    return (await serverLoader()) as BookState
  } catch {
    return loadBook(params.slug)
  }
}

/** What this page is called in the trail above it. */
export const handle = {
  crumb: (data: unknown) => {
    const state = data as BookState | undefined

    return state?.status === 'ok' ? state.book.title : undefined
  },
}

/**
 * `loaderData`, not `data`. React Router names this argument `loaderData`, and
 * reading a `data` that is never passed meant `status !== 'ok'` was true on
 * every render: every emitted book document carried the title "Книжку не
 * знайдено" and the generic description, whatever book it was actually about.
 * Nothing on screen showed it, because the page body reads its own loader data.
 */
export function meta({ loaderData: data }: { loaderData?: BookState }) {
  if (data?.status !== 'ok') {
    return [{ title: `Книжку не знайдено · ${SITE_NAME}` }]
  }

  // The largest prepared width, where there is one: a preview card wants the
  // biggest image available, and it is the only consumer that does.
  const cover = data.book.cover?.sources.reduce((largest, source) =>
    source.width >= largest.width ? source : largest,
  )

  return bookMeta(data.book.title, data.book.description, data.book.slug, cover?.url)
}

export default function BookRoute({ loaderData }: { loaderData: BookState }) {
  const navigate = useNavigate()

  if (loaderData.status === 'not-found') {
    return <NotFound what="Книжку" />
  }

  if (loaderData.status === 'unavailable') {
    return (
      <div className="catalogue">
        <h1 className="catalogue__heading">Книжка</h1>
        <ErrorState onRetry={() => void navigate('.', { replace: true })} />
      </div>
    )
  }

  return <Book book={loaderData.book} />
}

function Book({ book }: { book: BookDetail }) {
  const navigationType = useNavigationType()
  const location = useLocation()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const listenRef = useRef<HTMLButtonElement>(null)
  const fromSignIn = (location.state as { focus?: string } | null)?.focus === 'listen'

  // FR-019 applied to arriving at a book. Following a link from the catalogue
  // replaces the whole page without moving the keyboard, so focus would be left
  // on a link that no longer exists and a screen reader user would restart from
  // the page furniture rather than at the book they asked for.
  //
  // Only on PUSH, which is a link followed inside the application. A first load
  // and a back or forward step both arrive as POP, and on those nothing has
  // moved yet: taking focus there would be its own defect, and would fight the
  // browser over restoring the previous position.
  //
  // Arriving from sign-in, which was entered from this page's listening area,
  // focus returns to that area instead (FR-009). A book with no recording has
  // no button there, and the heading takes it as usual.
  useEffect(() => {
    if (navigationType !== 'PUSH') {
      return
    }

    const target = fromSignIn ? (listenRef.current ?? headingRef.current) : headingRef.current

    target?.focus()
  }, [navigationType, book.slug, fromSignIn])

  return (
    <div className="catalogue book">
      {/*
        The book's own language, declared on the content that is in it rather
        than on the document. The interface around it stays Ukrainian, so a
        screen reader reads the furniture in one voice and an English title in
        another, which is what FR-018 asks for.
      */}
      <div className="book__summary">
        <CoverArt cover={book.cover} width={192} />

        <div className="book__intro">
          <h1 ref={headingRef} tabIndex={-1} className="catalogue__heading" lang={book.language}>
            {book.title}
          </h1>

          <p className="book__authors">
            <span className="book__label">Автор:</span>{' '}
            <span lang={book.language}>
              <AuthorLinks authors={book.authors} />
            </span>
          </p>

          <dl className="book__facts">
            <div>
              <dt>Розділів</dt>
              <dd>{book.chapterCount}</dd>
            </div>
            <div>
              <dt>Загальна тривалість</dt>
              <dd>{formatRunningTime(book.totalRunningTimeSeconds)}</dd>
            </div>
            {/*
              Only when there is one. No book in the catalogue records an
              озвучувач yet, so this branch renders for nothing today and is
              proved by a fixture rather than by the seed — which is the honest
              state of FR-040 in this feature, and why the field is worth adding
              now rather than pretending it is exercised.
            */}
            {book.narrator !== null && book.narrator !== undefined && (
              <div>
                <dt>Озвучує</dt>
                <dd>{book.narrator}</dd>
              </div>
            )}
          </dl>

          {/*
            Where 004 had a sentence saying an account is needed, and since
            the design canvas, directly after the title, author and facts, so
            the one thing a person came to do is beside the cover rather than
            after the chapter list (contracts/player.md section 1). Whatever
            does not depend on who is looking is prerendered: the sentence for
            a book with no recording, and the «Слухати» disclosure, which is
            what an unknown session shows.
          */}
          <ListenControl book={book} buttonRef={listenRef} />
        </div>
      </div>

      <h2 className="book__section">Опис</h2>
      {book.description === null || book.description.trim() === '' ? (
        <p className="book__description book__description--absent">
          Опис цієї книжки ще не додано.
        </p>
      ) : (
        <p className="book__description" lang={book.language}>
          {book.description}
        </p>
      )}

      <h2 className="book__section">Розділи</h2>
      <ChapterList book={book} />

      <p>
        <Link to="/books">Повернутися до каталогу аудіокниг</Link>
      </p>
    </div>
  )
}
