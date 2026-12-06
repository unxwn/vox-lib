import type { ListeningPositionEntry } from '../api/listening'
import { BookCard } from '../components/BookCard'
import { BookProgress } from '../components/BookProgress'
import { PauseIcon, PlayIcon } from '../components/icons'
import { nameWithBook } from '../components/ListenControl'
import { useBookProgress, type SavedPosition } from '../catalogue/useSavedPosition'
import { elapsedInWords } from '../player/timeInWords'
import { usePlayer } from '../player/usePlayer'

type ContinueCardProps = {
  entry: ListeningPositionEntry
  /** h2 under a page's h1; h3 where the page already has h2 sections above the list. */
  headingLevel: 2 | 3
}

/**
 * A book in progress: 006's card with where the person stopped, how far they
 * are, and the button that carries on from there (008 ui section 4).
 *
 * The item already holds the whole book and the position, so pressing resumes
 * in the press's own turn with no request before it (005 research R5), and
 * never navigates. While the book is loaded in the player, the player's state
 * is what the card shows, so the figure follows it and the button is the
 * player's own play and pause.
 *
 * The button sits above the title link's stretched `::after`, so two things on
 * the card are reachable by keyboard, the title and this button, and a click on
 * the button is its own.
 */
export function ContinueCard({ entry, headingLevel }: ContinueCardProps) {
  const { book, position } = entry
  const player = usePlayer()
  const loadedHere = player.state.book?.slug === book.slug

  // The item is a read the page already made, so progress takes it as one: the
  // book page's rule, from the position, or from the player while it is loaded.
  const saved: SavedPosition = {
    status: 'ready',
    position,
    read: async () => ({ ok: true, value: position }),
  }
  const progress = useBookProgress(book, saved)

  const chapterPosition = loadedHere ? player.state.chapterPosition : position.chapterPosition
  const chapterTitle = book.chapters.find((chapter) => chapter.position === chapterPosition)?.title

  const finishedHere = loadedHere ? player.state.status === 'finished' : position.finished
  const text = loadedHere
    ? player.state.playing
      ? 'Пауза'
      : finishedHere
        ? 'Слухати знову з початку'
        : 'Відтворити'
    : finishedHere
      ? 'Слухати знову з початку'
      : 'Продовжити'

  const name =
    text === 'Продовжити' && chapterTitle !== undefined
      ? `Продовжити «${book.title}»: ${chapterTitle}, ${elapsedInWords(position.offsetSeconds)}`
      : nameWithBook(text, book)

  function press() {
    // First, inside the gesture: nothing below waits, but the order is the
    // rule everywhere playback starts.
    player.unlock()

    if (loadedHere) {
      player.toggle()
    } else if (position.finished) {
      player.start(book, book.chapters[0].position)
    } else {
      player.resume(book, position.chapterPosition, position.offsetSeconds)
    }
  }

  return (
    <BookCard book={book} headingLevel={headingLevel} className="book-card--continue">
      <div className="continue">
        <BookProgress progress={progress} />

        {chapterTitle !== undefined && (
          <p className="continue__stopped">
            Ви зупинилися: <span lang={book.language}>{chapterTitle}</span>
          </p>
        )}

        <button type="button" className="continue__button" aria-label={name} onClick={press}>
          {text === 'Пауза' ? (
            <PauseIcon size={18} className="continue__icon" />
          ) : (
            <PlayIcon size={18} className="continue__icon" />
          )}
          {text}
        </button>
      </div>
    </BookCard>
  )
}
