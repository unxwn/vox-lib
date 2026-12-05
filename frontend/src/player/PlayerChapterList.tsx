import { useId } from 'react'
import type { BookDetail } from '../api/catalogue'
import { formatRunningTime } from '../catalogue/runningTime'

type PlayerChapterListProps = {
  book: BookDetail
  /** The chapter loaded in the player. */
  current: number
  onStart: (position: number) => void
}

/**
 * Every chapter of the book in the player, in the expanded view
 * (contracts/player.md section 2, element 12a, and FR-039).
 *
 * One button per chapter, named by its title alone; the duration is its
 * description and the number is the list's own, so a screen reader hears
 * «Вступ, кнопка, 28 хв» rather than a run of digits first. The loaded one says
 * so with `aria-current`. Starting one plays it from its beginning, and the
 * view stays open: nothing here moves focus (FR-031).
 */
export function PlayerChapterList({ book, current, onStart }: PlayerChapterListProps) {
  const id = useId()

  return (
    <div className="player__chapters">
      <h2 className="player__chapters-heading">Розділи книжки</h2>
      <ol className="player__chapter-list">
        {book.chapters.map((chapter, index) => (
          <li key={chapter.position}>
            <button
              type="button"
              className="player__chapter-button"
              aria-current={chapter.position === current ? 'true' : undefined}
              aria-describedby={`${id}-${chapter.position}`}
              onClick={() => onStart(chapter.position)}
            >
              <span className="player__chapter-number" aria-hidden="true">
                {index + 1}
              </span>
              <span className="player__chapter-title" lang={book.language}>
                {chapter.title}
              </span>
              <span
                id={`${id}-${chapter.position}`}
                className="player__chapter-duration"
                aria-hidden="true"
              >
                {formatRunningTime(chapter.runningTimeSeconds)}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
