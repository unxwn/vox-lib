import type { BookDetail } from '../api/catalogue'
import { useLocation } from 'react-router'
import { useSession } from '../account/useSession'
import { chapterAnchorId, chapterFromHash } from '../catalogue/chapterAnchor'
import type { BookProgress, ChapterProgress } from '../catalogue/progress'
import { formatRunningTime } from '../catalogue/runningTime'
import { openedByOf } from '../player/PlayerSheet'
import { usePlayer } from '../player/usePlayer'
import { useHydrated } from '../useHydrated'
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
 * **An even table.** Each row is the start button first, then the title, the
 * progress and the duration, in columns that do not move: the button is an icon
 * with its name in `aria-label`, so no visible label of varying length pushes
 * the title along. The first column exists for every book that can be heard and
 * holds the chapter's number until a listener's play button takes its place
 * (020 R7.4, which supersedes 016 FR-011's "no number column": the column is
 * there for the sake of keeping the titles still). «Зараз грає» and «Ви
 * зупинилися тут» stand in the progress cell, not under the title, so a row is
 * the same height whatever marks it carries (020 R7.5).
 *
 * **Arriving from the history** (016 FR-014, FR-018, FR-019). Every row has an
 * address of its own, `chapter-<position>`, and focusable by script, so a
 * history entry's link can lead to it. The row the address names is marked with
 * a bar at its start, set after hydration from the router's location and not
 * with `:target`, which does not follow `pushState` and would leave the
 * previous row marked as well (016 R11).
 *
 * **Progress, in words as well as drawn** (006 ui section 7, FR-015, FR-016).
 * A chapter heard to the end and the one the person stopped in each carry a
 * bar, hidden from assistive technology, and the same fact as text inside the
 * row, visually hidden: «прослухано», «прослухано 18%». The stopped chapter
 * also says «Ви зупинилися тут» where everyone can see it, in the progress
 * cell, and its row is tinted. A chapter not reached carries nothing, and nor does any row when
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
  // Only once hydrated: the prerendered document has no hash, so reading the
  // location earlier would disagree with it (016 R11).
  const hydrated = useHydrated()
  const { hash } = useLocation()
  const arrived = hydrated ? chapterFromHash(hash) : null

  if (chapters.length === 0) {
    return (
      <p className="chapters__empty">
        Розділи цієї книжки ще не додані. Щойно вони з'являться, ви побачите їх тут.
      </p>
    )
  }

  return (
    // role="list" because the list draws no markers, and WebKit drops the list
    // role from a list with none.
    <ol
      className={book.hasRecording ? 'chapters__list chapters__list--listen' : 'chapters__list'}
      role="list"
    >
      {chapters.map((chapter, index) => {
        const current = canListen && chapter.position === loaded
        const heard = heardPercent(marks?.get(chapter.position))
        const stoppedHere = chapter.position === stopped
        const className = [
          'chapters__item',
          stoppedHere && 'chapters__item--stopped',
          chapter.position === arrived && 'chapters__item--arrived',
        ]
          .filter(Boolean)
          .join(' ')

        return (
          <li
            key={chapter.position}
            id={chapterAnchorId(chapter.position)}
            tabIndex={-1}
            className={className}
            aria-current={current ? 'true' : undefined}
          >
            {canListen && (
              <button
                type="button"
                className="chapters__play arrives"
                aria-label={`Слухати розділ ${chapter.title}`}
                onClick={(event) => {
                  player.unlock()
                  player.start(book, chapter.position, { cause: 'chapter' })
                  // The full player opens, and focus comes back to this button (014 FR-006).
                  player.openFullPlayer(event.currentTarget, openedByOf(event))
                }}
              >
                <ChapterPlayIcon size={18} />
              </button>
            )}
            {/* The column is there for every book that can be heard, so the titles
                are as wide for a visitor as for a listener and nothing rewraps when
                the session says signed in (020 R7.4). The number is the row's place
                in the list as shown, hidden from assistive technology: the list
                already says the position, and the titles carry numbers of their own. */}
            {book.hasRecording && !canListen && (
              <span className="chapters__number" aria-hidden="true">
                {index + 1}
              </span>
            )}
            <span className="chapters__name">
              <span className="chapters__title" lang={language}>
                {chapter.title}
              </span>
              {heard !== null && (
                <span className="visually-hidden">
                  {heard === 100 ? ', прослухано' : `, прослухано ${heard}%`}
                </span>
              )}
            </span>
            {/* The words and the bar share this cell, which has the same height on
                every row, so a row with them is no taller than one without (020
                R7.5). The cell is read, after the title and its hidden share and
                before the duration, exactly where the words were read before; only
                the bar is hidden. The chapter loaded in the player says «Зараз
                грає» instead: it is where the player is, not where the person left
                off. */}
            <span className="chapters__progress">
              {stoppedHere && !current && (
                <span className="chapters__stopped arrives">Ви зупинилися тут</span>
              )}
              {current && <span className="chapters__now">Зараз грає</span>}
              {heard !== null && (
                <span className="chapters__progress-track arrives" aria-hidden="true">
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
