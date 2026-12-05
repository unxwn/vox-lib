import type { BookDetail } from '../api/catalogue'
import { useSession } from '../account/useSession'
import { formatRunningTime } from '../catalogue/runningTime'
import { usePlayer } from '../player/usePlayer'

type ChapterListProps = {
  /** The book, for its chapters, its language, and whether it can be listened to. */
  book: BookDetail
}

/**
 * A book's chapters, as a real list.
 *
 * A list is what makes this navigable rather than merely readable: a screen
 * reader announces "list, 12 items" on entry and lets its user jump from one
 * item to the next, so the shape of the book is available without reading all
 * of it. Rendering the same rows as a stack of divs would lose the count and
 * the jumping both, which is most of what SC-001 is asking for.
 *
 * When a book has no chapters yet, this says so in a sentence rather than
 * leaving an empty list behind: an empty region announces itself as "list, 0
 * items", which sounds like a page that failed to load.
 *
 * For a signed-in person on a book that can be listened to, each chapter can be
 * started from its beginning, and the one loaded in the player says so in
 * words as well as in `aria-current` (contracts/player.md section 1).
 *
 * **An even table.** Each row is the start button first, then the number, the
 * title and the duration, in columns that do not move: the button is an icon
 * with its name in `aria-label`, so no visible label of varying length pushes
 * the title along, and «Зараз грає» goes under the title rather than beside
 * it. The visible number is hidden from assistive technology, because the list
 * already gives each item its position.
 */
export function ChapterList({ book }: ChapterListProps) {
  const { session } = useSession()
  const player = usePlayer()
  const { chapters, language } = book
  const canListen = book.hasRecording && session.state === 'signedIn'
  const loaded = player.state.book?.slug === book.slug ? player.state.chapterPosition : undefined

  if (chapters.length === 0) {
    return (
      <p className="chapters__empty">
        Розділи цієї книжки ще не додані. Щойно вони з'являться, ви побачите їх тут.
      </p>
    )
  }

  return (
    // role="list" because the numbers are drawn here rather than as markers,
    // and WebKit drops the list role from a list with no markers.
    <ol
      className={canListen ? 'chapters__list chapters__list--listen' : 'chapters__list'}
      role="list"
    >
      {chapters.map((chapter, index) => {
        const current = canListen && chapter.position === loaded

        return (
          <li
            key={chapter.position}
            className="chapters__item"
            aria-current={current ? 'true' : undefined}
          >
            {canListen && (
              <button
                type="button"
                className="chapters__play"
                aria-label={`Слухати розділ ${chapter.title}`}
                onClick={() => {
                  player.unlock()
                  player.start(book, chapter.position)
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path fill="currentColor" d="M8 5v14l11-7z" />
                </svg>
              </button>
            )}
            <span className="chapters__number" aria-hidden="true">
              {index + 1}
            </span>
            <span className="chapters__name">
              <span className="chapters__title" lang={language}>
                {chapter.title}
              </span>
              {current && <span className="chapters__now">Зараз грає</span>}
            </span>
            <span className="chapters__duration">
              {formatRunningTime(chapter.runningTimeSeconds)}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
