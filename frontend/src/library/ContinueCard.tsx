import type { ListeningPositionEntry } from '../api/listening'
import { BookCard } from '../components/BookCard'
import { BookProgress } from '../components/BookProgress'
import { PauseIcon, PlayIcon } from '../components/icons'
import { nameWithBook } from '../components/ListenControl'
import { useBookProgress, type SavedPosition } from '../catalogue/useSavedPosition'
import { RemoveButton } from './RemoveButton'
import { listen, listenKind, type ListenKind } from './listenAction'
import { namesChapter } from '../player/chapterNames'
import { elapsedInWords } from '../player/timeInWords'
import { usePlayer } from '../player/usePlayer'

/** The card has room for the whole phrase; the badge on other cards does not. */
const KIND_TEXT: Record<ListenKind, string> = {
  pause: 'Пауза',
  play: 'Відтворити',
  again: 'Слухати знову з початку',
  continue: 'Продовжити',
  start: 'Слухати',
}

type ContinueCardProps = {
  entry: ListeningPositionEntry
  /** h2 under a page's h1; h3 where the page already has h2 sections above the list. */
  headingLevel: 2 | 3
  /**
   * Takes the book off «Продовжити слухати» (023). Given, the card carries «Прибрати» beside
   * «Продовжити»; the home page gives none (FR-005).
   */
  onRemove?: () => Promise<void>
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
export function ContinueCard({ entry, headingLevel, onRemove }: ContinueCardProps) {
  const { book } = entry
  const player = usePlayer()
  // A book closed in this visit continues from where it was closed, which is
  // newer than the list this card was read with (015 FR-017).
  const position = player.closedPlace(book.slug) ?? entry.position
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
  const found = book.chapters.find((chapter) => chapter.position === chapterPosition)?.title
  // A book of one chapter does not name it (016 FR-009).
  const chapterTitle = namesChapter(book, chapterPosition) ? found : undefined

  const kind = listenKind(loadedHere, player.state, position)
  const text = KIND_TEXT[kind]

  // The offset is read where the chapter is: from the player while the book is
  // loaded, as `useBookProgress` above already re-renders the card to follow it.
  const elapsed = elapsedInWords(
    loadedHere ? player.progress.read().elapsed : position.offsetSeconds,
  )
  const name =
    text === 'Продовжити' && found !== undefined
      ? `Продовжити «${book.title}»: ${chapterTitle === undefined ? '' : `${chapterTitle}, `}${elapsed}`
      : nameWithBook(text, book)

  function press() {
    listen(player, book, loadedHere, position)
  }

  return (
    <BookCard book={book} headingLevel={headingLevel} className="book-card--continue" badge="label">
      <div className="continue">
        <BookProgress progress={progress} />

        {chapterTitle !== undefined && (
          <p className="continue__stopped">
            Ви зупинилися: <span lang={book.language}>{chapterTitle}</span>
          </p>
        )}

        <div className="continue__actions">
          <button type="button" className="continue__button" aria-label={name} onClick={press}>
            {text === 'Пауза' ? (
              <PauseIcon size={18} className="continue__icon" />
            ) : (
              <PlayIcon size={18} className="continue__icon" />
            )}
            {text}
          </button>

          {onRemove !== undefined && (
            <RemoveButton title={book.title} list="started" onRemove={onRemove} />
          )}
        </div>
      </div>
    </BookCard>
  )
}
