import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useSession } from '../account/useSession'
import { readAllHistory, type AllHistoryPage } from '../api/history'
import type { BookDetail } from '../api/catalogue'
import { CHAPTER_ARRIVAL, chapterHref } from '../catalogue/chapterAnchor'
import { CoverArt } from '../components/CoverArt'
import { Separated } from '../components/Separated'
import { StatePanel } from '../components/StatePanel'
import { FailedPanel, SignedOutPanel } from '../library/LibraryStates'
import { usePagedRead } from '../library/usePagedRead'
import { PendingButton, usePendingAction } from '../loading/PendingButton'
import { ListRowsSkeleton } from '../loading/Skeleton'
import { useWaiting } from '../loading/useWaiting'
import { deviceIdFor } from './device'
import { HISTORY_TEXT } from './messages'
import { entryParts, groupByDay, playPlace, whenParts } from './text'

/**
 * The history across books (021 R10, contracts/ui.md §11): the listener's days of
 * listening, newest first, each entry a stretched link to its chapter on the
 * book's page. A snapshot read on arrival and a page at a time on «Показати ще»,
 * which appends and moves focus to the first new entry. It does not subscribe to
 * `HistoryProvider`: what was heard a moment ago shows on the next visit.
 */
export function AllHistory({ onRetried }: { onRetried: () => void }) {
  const { session } = useSession()
  const paged = usePagedRead<AllHistoryPage, string>(readAllHistory, (page) => page.next)
  const view = useWaiting(paged.status === 'loading' && session.state !== 'anonymous', {
    announce: 'Завантажуємо історію…',
  })
  const more = usePendingAction()
  const [moreFailed, setMoreFailed] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const focusFrom = useRef<number | null>(null)
  const retried = useRef(false)

  const events = useMemo(() => paged.pages.flatMap((page) => page.items), [paged.pages])
  const books = useMemo(
    () => new Map(paged.pages.flatMap((page) => page.books).map((book) => [book.slug, book])),
    [paged.pages],
  )
  const slugs = useMemo(
    () => new Map(events.map((item) => [item.event.id, item.bookSlug])),
    [events],
  )
  const groups = useMemo(
    () =>
      paged.status === 'ready'
        ? groupByDay(
            events.map((item) => item.event),
            new Date(),
          )
        : [],
    [events, paged.status],
  )

  // After «Показати ще» the first entry that came with it takes focus, so a
  // keyboard does not have to find its way down from the button that went.
  useEffect(() => {
    if (focusFrom.current !== null) {
      list.current
        ?.querySelectorAll<HTMLElement>('.library-entry__link')
        [focusFrom.current]?.focus()
      focusFrom.current = null
    }
  }, [events.length])

  // The failed state's button is gone once the answer is in, whatever it came to, and with
  // it the focus: the page's heading takes it (SC-002), as in the books view.
  useEffect(() => {
    if (retried.current && paged.status !== 'loading') {
      retried.current = false
      onRetried()
    }
  }, [paged.status, onRetried])

  if (session.state === 'anonymous' || paged.status === 'signedOut') {
    return <SignedOutPanel returnTo="/library/history" />
  }

  if (paged.status === 'loading') {
    return view === 'waiting' ? <ListRowsSkeleton variant="history" count={6} /> : null
  }

  if (paged.status === 'failed') {
    return (
      <FailedPanel
        title="Не вдалося завантажити історію."
        onRetry={() => {
          retried.current = true
          paged.retry()
        }}
      />
    )
  }

  if (events.length === 0) {
    return (
      <StatePanel
        mark="history"
        title="Історія порожня"
        actions={
          <Link className="account-primary" to="/books">
            Перейти до каталогу
          </Link>
        }
      >
        <p>Тут з’явиться, що й коли ви слухали: на цьому пристрої та на інших.</p>
      </StatePanel>
    )
  }

  const device = session.state === 'signedIn' ? deviceIdFor(session.email) : null

  return (
    <div className="arrives" ref={list}>
      {groups.map((group) => (
        <HistoryDay key={group.key} heading={group.heading}>
          {group.events.map((event) => {
            const book = books.get(slugs.get(event.id) ?? '')

            if (book === undefined) {
              return null
            }

            const { lead, first, after } = entryParts(event, book)
            const place = playPlace(event)
            const playable = book.chapters.some(
              (chapter) => chapter.position === place.chapterPosition,
            )
            const parts = whenParts(event, device !== null && event.deviceId !== device)

            return (
              <li key={event.id} className="library-entry">
                <BookCover book={book} />
                <div className="library-entry__body">
                  <p className="library-entry__title">
                    <Link
                      className="library-entry__link"
                      to={chapterHref(book.slug, playable ? place.chapterPosition : null)}
                      state={CHAPTER_ARRIVAL}
                      lang={book.language}
                    >
                      {book.title}
                    </Link>
                  </p>
                  <p className="library-entry__what">
                    {lead}: <Separated pieces={first} book={book} />
                    {after !== null && (
                      <>
                        <span className="library-entry__arrow" aria-hidden="true" />
                        <span className="visually-hidden">{HISTORY_TEXT.to}</span>
                        <Separated pieces={after} book={book} />
                      </>
                    )}
                  </p>
                  <p className="library-entry__when">
                    {parts.map((part, at) => (
                      <Fragment key={at}>
                        {at > 0 && <span aria-hidden="true"> · </span>}
                        {at > 0 && <span className="visually-hidden">, </span>}
                        {part}
                      </Fragment>
                    ))}
                  </p>
                </div>
              </li>
            )
          })}
        </HistoryDay>
      ))}

      {paged.hasMore && (
        <div className="library-more">
          <PendingButton
            type="button"
            className="account-secondary"
            pending={more.pending}
            shown={more.shown}
            pendingLabel="Завантажуємо…"
            onClick={async () => {
              setMoreFailed(false)
              focusFrom.current = events.length

              const added = await more.run(paged.more)

              if (added === false) {
                focusFrom.current = null
                setMoreFailed(true)
              }
            }}
          >
            Показати ще
          </PendingButton>
          {moreFailed && <p role="alert">Не вдалося завантажити ще. Спробуйте ще раз.</p>}
        </div>
      )}
    </div>
  )
}

/** A cover at the size of a row, decoration: the title beside it names the book. */
export function BookCover({ book }: { book: BookDetail }) {
  return (
    <span className="library-cover" aria-hidden="true">
      <CoverArt cover={book.cover} width={80} />
    </span>
  )
}

function HistoryDay({ heading, children }: { heading: string; children: React.ReactNode }) {
  const id = useId()

  return (
    <section className="library-day" aria-labelledby={id}>
      <h2 id={id} className="library-day__heading">
        {heading}
      </h2>
      <ol className="library-list">{children}</ol>
    </section>
  )
}
