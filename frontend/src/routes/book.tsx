import { useEffect, useRef } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import type { BookDetail } from '../api/catalogue'
import { loadBook, type BookState } from '../catalogue/book'
import { CHAPTERS_ANCHOR_ID } from '../catalogue/chapterAnchor'
import { arrivalTarget, useChapterArrival } from '../catalogue/useChapterArrival'
import { chaptersInWords } from '../catalogue/facts'
import { bookMeta } from '../catalogue/meta'
import { formatRunningTime } from '../catalogue/runningTime'
import { useBookProgress, useSavedPosition } from '../catalogue/useSavedPosition'
import { BookDetailsPanel } from '../components/BookDetailsPanel'
import { BookHero } from '../components/BookHero'
import { ChapterList } from '../components/ChapterList'
import { BookPersonalSections } from '../components/BookPersonalSections'
import { useNoteDraftRestore } from '../notes/NoteDraftRestore'
import { ErrorState } from '../components/ErrorState'
import { BOOK_WORDS, BookFrame } from '../loading/frames'
import { useFallbackHold } from '../loading/useFallbackWaiting'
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

/**
 * What this page is called in the trail above it, and that a found book is
 * drawn across the whole width: its hero reaches the edges and holds the trail
 * itself (006 ui section 6). A book that is not found, or could not be read,
 * sits in the ordinary column under the ordinary trail.
 */
export const handle = {
  crumb: (data: unknown) => {
    const state = data as BookState | undefined

    return state?.status === 'ok' ? state.book.title : undefined
  },
  // `undefined` is the root's fallback, while the read runs: it draws the band, so the column
  // is full width for it, and a book that is not found then returns to the ordinary one (020 R5).
  fullWidth: (data: unknown) =>
    data === undefined || (data as BookState | undefined)?.status === 'ok',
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
  const held = useFallbackHold(BOOK_WORDS)

  if (held) {
    // The band's frame is for a book that is there: any other answer is drawn in the ordinary
    // column that `handle.fullWidth` gives it, so the face it waits behind is a heading bar.
    return loaderData.status === 'ok' ? (
      <BookFrame view="waiting" />
    ) : (
      <div className="catalogue" aria-hidden="true">
        <span className="skeleton skeleton--heading" />
      </div>
    )
  }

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
  useChapterArrival()
  const listenRef = useRef<HTMLButtonElement>(null)
  const fromSignIn = (location.state as { focus?: string } | null)?.focus === 'listen'
  // Read once here for everything on the page that depends on it (research R3).
  const saved = useSavedPosition(book)
  const progress = useBookProgress(book, saved)
  // A note the end of a session interrupted comes back here after sign-in (013).
  // Its sheet is the one place a draft of a new note can be shown.
  const { sheet, editDraft, onEditRestored } = useNoteDraftRestore(
    book,
    book.hasRecording ? listenRef : headingRef,
  )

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

    // An address that names a chapter hands focus to it instead (016 FR-018).
    if (arrivalTarget(location.hash) !== null) {
      return
    }

    const target = fromSignIn ? (listenRef.current ?? headingRef.current) : headingRef.current

    target?.focus()
  }, [navigationType, book.slug, fromSignIn, location.hash])

  return (
    <div className="book">
      <BookHero
        book={book}
        saved={saved}
        progress={progress}
        headingRef={headingRef}
        listenRef={listenRef}
      />

      {/*
        In reading order (FR-014): the description, the chapters, then the
        details, which a wide screen draws beside the other two. The sections
        carry no name, so they stay out of the landmark list: their headings
        are how a screen reader moves between them.
      */}
      <div className="book__body">
        <div className="book__main">
          <section className="book__about">
            <h2 className="book__section">Про книжку</h2>
            {book.description === null || book.description.trim() === '' ? (
              <p className="book__description book__description--absent">
                Опис цієї книжки ще не додано.
              </p>
            ) : (
              <p className="book__description" lang={book.language}>
                {book.description}
              </p>
            )}
          </section>

          <section className="book__chapters">
            <div className="book__section-head">
              <h2 className="book__section" id={CHAPTERS_ANCHOR_ID} tabIndex={-1}>
                Розділи
              </h2>
              {book.chapterCount > 0 && (
                <p className="book__section-note">
                  {chaptersInWords(book.chapterCount)},{' '}
                  {formatRunningTime(book.totalRunningTimeSeconds)}
                </p>
              )}
            </div>
            <ChapterList book={book} progress={progress} />
          </section>
        </div>

        {/* One column beside the body: the details, then the listener's own notes and history. */}
        <div className="book__side">
          <BookDetailsPanel book={book} />
          <BookPersonalSections
            key={book.slug}
            book={book}
            restore={editDraft}
            onRestored={onEditRestored}
          />
        </div>
      </div>

      {sheet}
    </div>
  )
}
