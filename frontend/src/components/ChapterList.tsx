import type { BookDetail } from '../api/catalogue'
import { useSession } from '../account/useSession'
import type { BookProgress, ChapterProgress } from '../catalogue/progress'
import { formatRunningTime } from '../catalogue/runningTime'
import { usePlayer } from '../player/usePlayer'
import { ChapterPlayIcon } from './icons'

type ChapterListProps = {
  /** The book, for its chapters, its language, and whether it can be listened to. */
  book: BookDetail
  /** How much of it the person has heard, for each row's mark (006 FR-015). */
  progress: BookProgress
}

/** A row's share heard, 0 to 100, or null for a chapter not reached. */
function heardPercent(state: ChapterProgress | undefined): number | null {
  if (state === undefined || state === 'none') {
    return null
  }

  return state === 'complete' ? 100 : state.partial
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
 *
 * **Progress, in words as well as drawn** (006 ui section 7, FR-015, FR-016).
 * A chapter heard to the end and the one the person stopped in each carry a
 * bar, hidden from assistive technology, and the same fact as text inside the
 * row, visually hidden: «прослухано», «прослухано 18%». The stopped chapter
 * also says «Ви зупинилися тут» where everyone can see it, and its row is
 * tinted. A chapter not reached carries nothing, and nor does any row when
 * there is no progress to show.
 */
export function ChapterList({ book, progress }: ChapterListProps) {
  const { session } = useSession()
  const player = usePlayer()
  const { chapters, language } = book
  const canListen = book.hasRecording && session.state === 'signedIn'
  const loaded = player.state.book?.slug === book.slug ? player.state.chapterPosition : undefined
  const marks =
    progress.kind === 'started' || progress.kind === 'finished' ? progress.chapters : undefined
  const stopped = progress.kind === 'started' ? progress.stopped : undefined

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
        const heard = heardPercent(marks?.get(chapter.position))
        const stoppedHere = chapter.position === stopped

        return (
          <li
            key={chapter.position}
            className={stoppedHere ? 'chapters__item chapters__item--stopped' : 'chapters__item'}
            aria-current={current ? 'true' : undefined}
          >
            {canListen && (
              <button
                type="button"
                className="chapters__play"
                aria-label={`Слухати розділ ${chapter.title}`}
                onClick={(event) => {
                  player.unlock()
                  player.start(book, chapter.position, { cause: 'chapter' })
                  // The full player opens, and focus comes back to this button (014 FR-006).
                  player.openFullPlayer(event.currentTarget)
                }}
              >
                <ChapterPlayIcon size={18} />
              </button>
            )}
            <span className="chapters__number" aria-hidden="true">
              {index + 1}
            </span>
            <span className="chapters__name">
              <span className="chapters__title" lang={language}>
                {chapter.title}
              </span>
              {heard !== null && (
                <span className="visually-hidden">
                  {heard === 100 ? ', прослухано' : `, прослухано ${heard}%`}
                </span>
              )}
              {/* The chapter loaded in the player says «Зараз грає» instead: it is
                  where the player is, not where the person left off. */}
              {stoppedHere && !current && (
                <span className="chapters__stopped">Ви зупинилися тут</span>
              )}
              {current && <span className="chapters__now">Зараз грає</span>}
            </span>
            <span className="chapters__progress" aria-hidden="true">
              {heard !== null && (
                <span className="chapters__progress-track">
                  <span className="chapters__progress-fill" style={{ width: `${heard}%` }} />
                </span>
              )}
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
