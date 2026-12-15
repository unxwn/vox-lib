import {
  useCallback,
  useId,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { Link } from 'react-router'
import type { BookDetail } from '../api/catalogue'
import type { ListeningPosition, PositionResult } from '../api/listening'
import { readSession, useSession } from '../account/useSession'
import type { SavedPosition } from '../catalogue/useSavedPosition'
import { namesChapter } from '../player/chapterNames'
import { elapsedInWords } from '../player/timeInWords'
import { openedByOf, type SheetOpening } from '../player/PlayerSheet'
import { usePlayer } from '../player/usePlayer'
import { PauseIcon, PlayIcon } from './icons'

type ListenControlProps = {
  book: BookDetail
  /**
   * The saved position, read once by the book page for everything on it that
   * depends on it (006 research R3), rather than by this control for itself.
   */
  saved: SavedPosition
  /** The area's first button, for the book page to focus on arriving from sign-in. */
  buttonRef?: Ref<HTMLButtonElement>
  /**
   * What stands on the second line, after the first button and its explanation
   * and before «Слухати з початку» (020 clarification 7). The book page passes
   * «Зберегти», so the control that arrives last, «Слухати з початку», is at
   * the end of the last line and nothing has to move for it.
   */
  beside?: ReactNode
}

/** What the saved position offers: contracts/player.md sections 1 and 7. */
type Offer =
  | { kind: 'start' }
  | {
      kind: 'continue'
      chapterPosition: number
      offsetSeconds: number
      chapterTitle: string
      /** The device that saved the position (012 research R10). */
      savedBy: string | null
    }
  | { kind: 'again' }

const START: Offer = { kind: 'start' }

/**
 * The offer a saved position makes in this book. No position, or one in a
 * chapter the book no longer has, offers only a start (spec edge case).
 */
function offerFor(book: BookDetail, position: ListeningPosition | null): Offer {
  if (position === null) {
    return START
  }

  if (position.finished) {
    return { kind: 'again' }
  }

  const chapter = book.chapters.find((candidate) => candidate.position === position.chapterPosition)

  return chapter === undefined
    ? START
    : {
        kind: 'continue',
        chapterPosition: chapter.position,
        offsetSeconds: position.offsetSeconds,
        chapterTitle: chapter.title,
        savedBy: position.deviceId ?? null,
      }
}

/** A read's offer, or null when the position could not be read. */
function offerOf(book: BookDetail, result: PositionResult): Offer | null {
  return result.ok ? offerFor(book, result.value) : null
}

/**
 * A listening button's accessible name: its visible text, word for word, then
 * the book it acts on. Beginning with the visible text is what lets a voice
 * control user say what they see (WCAG 2.5.3); the book is what tells a screen
 * reader user, who may meet the button out of context, what it will play.
 */
export function nameWithBook(text: string, book: BookDetail): string {
  return `${text} «${book.title}»`
}

function assign(ref: Ref<HTMLButtonElement> | undefined, element: HTMLButtonElement | null) {
  if (typeof ref === 'function') {
    ref(element)
  } else if (ref) {
    ref.current = element
  }
}

/**
 * The book page's listening area: contracts/player.md section 1.
 *
 * **The first button is one element in every state.** Only its name,
 * `aria-expanded` and `aria-controls` change, so a focused button that turns
 * from «Слухати» into «Пауза», from the disclosure into «Слухати» when the
 * session resolves, or from «Продовжити: …» into «Пауза» when it is activated,
 * keeps focus. Rendering a different button per state would drop focus to the
 * body each time.
 *
 * «Слухати з початку» is the one element this area removes. It goes when the
 * book is loaded in the player, which activating it does, and if it had focus
 * then, focus goes back to the first button.
 *
 * Nothing else here takes focus on its own, the offer appearing included
 * (P3 scenario 9); the book page does that once, on arriving from sign-in.
 *
 * **A press that starts or resumes this book opens the full player** (014
 * FR-006): «Слухати», «Продовжити: …», «Слухати знову з початку», «Слухати з
 * початку» and «Відтворити». «Пауза» opens nothing, and the signed-out
 * disclosure is not a start. The player takes focus to its heading and gives it
 * back to the first button when it closes (FR-007), which supersedes 005
 * FR-031 for these presses only: focus stays on this button when nothing else
 * has asked for the view.
 */
export function ListenControl({ book, saved, buttonRef, beside }: ListenControlProps) {
  const { session } = useSession()
  const player = usePlayer()
  const [open, setOpen] = useState(false)
  const explanationId = useId()
  const firstButton = useRef<HTMLButtonElement | null>(null)

  const loadedHere = player.state.book?.slug === book.slug
  const signedIn = session.state === 'signedIn'

  const setFirstButton = useCallback(
    (element: HTMLButtonElement | null) => {
      firstButton.current = element
      assign(buttonRef, element)
    },
    [buttonRef],
  )

  // FR-007: no control at all, for anyone. Not a disabled one either, which
  // would invite a listener to hunt for a way to enable it.
  if (!book.hasRecording) {
    return (
      <>
        <p className="listen listen--absent">Аудіо для цієї книжки незабаром.</p>
        {beside}
      </>
    )
  }

  // Until it has been read, when it cannot be, and for anybody not signed in,
  // the offer is a start. The page reads only when that is worth doing, so a
  // position here is always this book's and never a stale one.
  const offer = signedIn && saved.status === 'ready' ? offerFor(book, saved.position) : START

  // An unknown session is treated as anonymous until it resolves (scenario 7).
  // A finished book loaded in the player is offered from the beginning, which
  // is what playing it does (FR-026).
  const text = loadedHere
    ? player.state.playing
      ? 'Пауза'
      : player.state.status === 'finished'
        ? 'Слухати знову з початку'
        : 'Відтворити'
    : offer.kind === 'continue'
      ? // A book of one chapter does not name it (016 FR-009).
        namesChapter(book, offer.chapterPosition)
        ? `Продовжити: ${offer.chapterTitle}, ${elapsedInWords(offer.offsetSeconds)}`
        : `Продовжити: ${elapsedInWords(offer.offsetSeconds)}`
      : offer.kind === 'again'
        ? 'Слухати знову з початку'
        : 'Слухати'

  function startFromBeginning() {
    player.start(book, book.chapters[0].position)
  }

  function act(chosen: Offer | null) {
    if (chosen === null) {
      // The saved position could not be read, so it may be anywhere. Playback
      // starts from the beginning, as the button offered, but without the
      // report a start makes at once: newer than anything saved, it would
      // replace a position nobody has seen with one nobody has listened to.
      // A resume from 0 is exactly that start. What the person then listens
      // to is saved as usual, because it is now the most recent listening.
      player.resume(book, book.chapters[0].position, 0)
    } else if (chosen.kind === 'continue') {
      player.resume(book, chosen.chapterPosition, chosen.offsetSeconds, {
        savedBy: chosen.savedBy,
      })
    } else {
      startFromBeginning()
    }
  }

  async function activate(openedBy: SheetOpening) {
    if (loadedHere) {
      // «Пауза» pauses and opens nothing; «Відтворити» and «Слухати знову з
      // початку» play on, and open the view.
      const plays = text !== 'Пауза'

      player.toggle()

      if (plays) {
        player.openFullPlayer(firstButton.current, openedBy)
      }

      return
    }

    // Pressed before the saved position has been read, this waits for it, as
    // an early press waits for the session below: acting on the «Слухати» it
    // stands in for would start the book over and save that over where the
    // person had got to.
    if (signedIn) {
      player.unlock()
      act(offerOf(book, await saved.read()))
      player.openFullPlayer(firstButton.current, openedBy)
      return
    }

    // While the session is unknown, wait for it and act on the answer. Never
    // fetch audio for somebody who turns out to be anonymous. The unlock comes
    // first, inside the gesture: after the await it would be too late to count.
    // A person who turns out to be signed in gets what the button would have
    // offered them, so an early press never restarts a book they had started.
    if (session.state === 'loading') {
      player.unlock()

      if ((await readSession()).state === 'signedIn') {
        act(offerOf(book, await saved.read()))
        player.openFullPlayer(firstButton.current, openedBy)
        return
      }
    }

    setOpen((previous) => !previous)
  }

  function startAgain(event: MouseEvent<HTMLButtonElement>) {
    // This button goes as soon as the book is loaded, which is now. Focus it
    // had goes back to the first button, by then «Пауза».
    const hadFocus = document.activeElement === event.currentTarget

    player.unlock()
    startFromBeginning()
    player.openFullPlayer(firstButton.current, openedByOf(event))

    if (hadFocus) {
      firstButton.current?.focus()
    }
  }

  const disclosure = !signedIn && !loadedHere
  // Only the saved offer's words fade: «Слухати» is in the prerendered document,
  // and a press's change («Пауза», «Відтворити») happens at the press.
  const fades = !loadedHere && offer.kind !== 'start'
  const startText = 'Слухати з початку'

  return (
    <div className="listen">
      <button
        key="listen"
        ref={setFirstButton}
        type="button"
        className="listen__button"
        aria-label={nameWithBook(text, book)}
        aria-expanded={disclosure ? open : undefined}
        aria-controls={disclosure ? explanationId : undefined}
        onClick={(event) => void activate(openedByOf(event))}
      >
        {/* Decorative: the text beside it says what it does. */}
        {text === 'Пауза' ? (
          <PauseIcon size={20} className="listen__icon" />
        ) : (
          <PlayIcon size={20} className="listen__icon" />
        )}
        {/*
          Keyed by the words, so a new offer remounts the span and fades it in while
          the button itself stays the one element, and with it the focus (020 R8).
          Nothing is faded on a first paint: the span is only keyed, and `arrives`
          would also run there, so it goes on only once the words are the person's.
        */}
        <span key={text} className={fades ? 'listen__words arrives' : 'listen__words'}>
          {text}
        </span>
      </button>

      {/* Directly after the button, so the next Tab reaches its links (FR-008). */}
      <div id={explanationId} className="listen__explanation" hidden={!disclosure || !open}>
        <p>Щоб слухати, увійдіть або створіть обліковий запис.</p>
        <p className="listen__links">
          <Link to={`/sign-in?returnTo=/books/${book.slug}`}>Увійти</Link>
          <Link to="/register">Створити обліковий запис</Link>
        </p>
      </div>

      {beside}

      {/* The other choice, after «Зберегти» (005 FR-025 as 020 clarification 7 amended
          it): the one control that arrives late stands where nothing follows it. */}
      {!loadedHere && offer.kind === 'continue' && (
        <button
          type="button"
          className="listen__secondary arrives"
          aria-label={nameWithBook(startText, book)}
          onClick={startAgain}
        >
          {startText}
        </button>
      )}
    </div>
  )
}
