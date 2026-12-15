import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useSession } from '../account/useSession'
import { readAllNotes, type NotesAcrossBooks } from '../api/notes'
import { CHAPTER_ARRIVAL, chapterHref } from '../catalogue/chapterAnchor'
import { Separated } from '../components/Separated'
import { StatePanel } from '../components/StatePanel'
import { BookCover } from '../history/AllHistory'
import { FailedPanel, SignedOutPanel } from '../library/LibraryStates'
import { usePagedRead } from '../library/usePagedRead'
import { PendingButton, usePendingAction } from '../loading/PendingButton'
import { ListRowsSkeleton } from '../loading/Skeleton'
import { useWaiting } from '../loading/useWaiting'
import { placePieces } from '../player/chapterNames'

type Group = NotesAcrossBooks['items'][number]

/**
 * The notes across books (021 R10, contracts/ui.md §11): a section per book, the
 * book changed last first, each with its notes in book order and the moment of each
 * as a link to its chapter. A snapshot read on arrival and 20 more books on
 * «Показати ще», which appends and moves focus to the first new book. It does not
 * subscribe to `NotesProvider`: a note written a moment ago shows on the next visit, and
 * a book that a note elsewhere moved to the front between two pages is drawn once, where
 * it was first seen.
 */
export function AllNotes({ onRetried }: { onRetried: () => void }) {
  const { session } = useSession()
  const paged = usePagedRead<NotesAcrossBooks, number>(
    (page) => readAllNotes(page ?? 1),
    (page, read) => (page.hasMore ? (read ?? 1) + 1 : null),
  )
  const view = useWaiting(paged.status === 'loading' && session.state !== 'anonymous', {
    announce: 'Завантажуємо нотатки…',
  })
  const more = usePendingAction()
  const [moreFailed, setMoreFailed] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const focusFrom = useRef<number | null>(null)
  const retried = useRef(false)

  // Paged by offset over an order that moves when a note is written elsewhere, so a later
  // page can repeat a book. The first sight of a book wins: the view is a snapshot, and a
  // book that moved to the front shows in its new place on the next visit.
  const seen = new Set<string>()
  const groups: Group[] = paged.pages
    .flatMap((page) => page.items)
    .filter((group) => !seen.has(group.book.slug) && seen.add(group.book.slug))

  // After «Показати ще» the first book that came with it takes focus.
  useEffect(() => {
    if (focusFrom.current !== null) {
      list.current?.querySelectorAll<HTMLElement>('.library-book__link')[focusFrom.current]?.focus()
      focusFrom.current = null
    }
  }, [groups.length])

  useEffect(() => {
    if (retried.current && paged.status !== 'loading') {
      retried.current = false
      onRetried()
    }
  }, [paged.status, onRetried])

  if (session.state === 'anonymous' || paged.status === 'signedOut') {
    return <SignedOutPanel returnTo="/library/notes" />
  }

  if (paged.status === 'loading') {
    return view === 'waiting' ? <ListRowsSkeleton variant="note" count={4} /> : null
  }

  if (paged.status === 'failed') {
    return (
      <FailedPanel
        title="Не вдалося завантажити нотатки."
        onRetry={() => {
          retried.current = true
          paged.retry()
        }}
      />
    )
  }

  if (groups.length === 0) {
    return (
      <StatePanel
        mark="note"
        title="Нотаток поки немає"
        actions={
          <Link className="account-primary" to="/books">
            Перейти до каталогу
          </Link>
        }
      >
        <p>
          Нотатки пишуть у програвачі: натисніть «Нотатка» під час прослуховування, і вона з’явиться
          тут.
        </p>
      </StatePanel>
    )
  }

  return (
    <div className="arrives" ref={list}>
      {groups.map((group) => (
        <BookOfNotes key={group.book.slug} group={group} />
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
              focusFrom.current = groups.length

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

function BookOfNotes({ group }: { group: Group }) {
  const headingId = useId()
  const { book } = group

  return (
    <section className="library-book" aria-labelledby={headingId}>
      <div className="library-book__head">
        <BookCover book={book} />
        <h2 id={headingId} className="library-book__heading">
          <Link
            className="library-book__link"
            to={`/books/${encodeURIComponent(book.slug)}#notes`}
            lang={book.language}
          >
            {book.title}
          </Link>
          <span className="count" aria-hidden="true">
            {group.count}
          </span>
          <span className="visually-hidden-inline">, нотаток: {group.count}</span>
        </h2>
      </div>

      <ol className="library-list">
        {group.notes.map((note) => (
          <li key={note.id} className="library-note">
            <Link
              className="library-note__moment"
              to={chapterHref(book.slug, note.chapterPosition)}
              state={CHAPTER_ARRIVAL}
            >
              <Separated
                pieces={placePieces(book, {
                  chapterPosition: note.chapterPosition,
                  offsetSeconds: note.offsetSeconds,
                })}
                book={book}
              />
            </Link>
            <p className="library-note__text">{note.text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
