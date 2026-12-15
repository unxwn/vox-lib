import type { BookProgress as Progress } from '../catalogue/progress'

/**
 * How much of the book the person has heard, in the hero (006 ui section 6,
 * FR-012, FR-013).
 *
 * The words are what is read: «Прослухано 27%». The bar beside them draws the
 * same figure and is hidden from assistive technology, because a bar announced
 * on its own says nothing a screen reader user can use (FR-012).
 *
 * The slot is always there on a book that can be listened to, empty when there
 * is nothing to show: signed out, not started, a position the book does not
 * have, or the answer not in yet. The hero's text sits on its bottom edge, so a
 * slot that appeared only once the position arrived would move the title and
 * the listen buttons up under the reader's eyes (spec edge case on loading).
 */
export function BookProgress({ progress }: { progress: Progress }) {
  const shown = progress.kind === 'started' || progress.kind === 'finished'

  return (
    <div className="book-progress">
      {shown && (
        <>
          <span className="book-progress__track arrives" aria-hidden="true">
            <span className="book-progress__fill" style={{ width: `${progress.percent}%` }} />
          </span>
          <span className="book-progress__text arrives">Прослухано {progress.percent}%</span>
        </>
      )}
    </div>
  )
}
