import { useCallback, useEffect, useId, useRef, useState, type MouseEvent, type Ref } from 'react'
import { Link } from 'react-router'
import type { BookDetail } from '../api/catalogue'
import { listeningPosition, type ListeningPosition } from '../api/listening'
import { readSession, useSession } from '../account/useSession'
import { elapsedInWords } from '../player/timeInWords'
import { usePlayer } from '../player/usePlayer'

type ListenControlProps = {
  book: BookDetail
  /** The area's first button, for the book page to focus on arriving from sign-in. */
  buttonRef?: Ref<HTMLButtonElement>
}

/** What the saved position offers: contracts/player.md sections 1 and 7. */
type Offer =
  | { kind: 'start' }
  | { kind: 'continue'; chapterPosition: number; offsetSeconds: number; chapterTitle: string }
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
      }
}

/** The saved position's offer, or null when it cannot be read. */
async function readOffer(book: BookDetail): Promise<Offer | null> {
  const result = await listeningPosition(book.slug)

  return result.ok ? offerFor(book, result.value) : null
}

/**
 * A listening button's accessible name: its visible text, word for word, then
 * the book it acts on. Beginning with the visible text is what lets a voice
 * control user say what they see (WCAG 2.5.3); the book is what tells a screen
 * reader user, who may meet the button out of context, what it will play.
 */
function nameWithBook(text: string, book: BookDetail): string {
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
 */
export function ListenControl({ book, buttonRef }: ListenControlProps) {
  const { session } = useSession()
  const player = usePlayer()
  const [open, setOpen] = useState(false)
  const explanationId = useId()
  const firstButton = useRef<HTMLButtonElement | null>(null)
  /**
   * The offer read for a book, kept with its slug so another book's is never
   * shown. Null when it could not be read.
   */
  const [saved, setSaved] = useState<{ slug: string; offer: Offer | null } | null>(null)
  /** The latest read, in flight or done, so a press that comes before it lands can wait for it. */
  const reading = useRef<{ slug: string; offer: Promise<Offer | null> } | null>(null)

  const loadedHere = player.state.book?.slug === book.slug
  const signedIn = session.state === 'signedIn'

  // Read only for somebody signed in, on a book that can be listened to and is
  // not loaded in the player, where the player's own state applies (FR-040).
  // Read again whenever that becomes true, so returning to the book after
  // listening to another one offers where this one was left.
  const reads = signedIn && book.hasRecording && !loadedHere

  // An offer read before is not shown again once it may be stale: the read
  // that follows replaces it, and «Слухати» stands in until it lands.
  if (!reads && saved !== null) {
    setSaved(null)
  }

  useEffect(() => {
    if (!reads) {
      return
    }

    let cancelled = false
    const offer = readOffer(book)

    reading.current = { slug: book.slug, offer }

    void offer.then((read) => {
      if (!cancelled) {
        setSaved({ slug: book.slug, offer: read })
      }
    })

    return () => {
      cancelled = true
    }
  }, [reads, book])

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
    return <p className="listen listen--absent">Аудіо для цієї книжки ще немає.</p>
  }

  // Until it has been read, when it cannot be, and for anybody not signed in,
  // the offer is a start.
  const offer = (signedIn && saved?.slug === book.slug ? saved.offer : null) ?? START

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
      ? `Продовжити: ${offer.chapterTitle}, ${elapsedInWords(offer.offsetSeconds)}`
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
      player.resume(book, chosen.chapterPosition, chosen.offsetSeconds)
    } else {
      startFromBeginning()
    }
  }

  async function activate() {
    if (loadedHere) {
      player.toggle()
      return
    }

    // Pressed before the saved position has been read, this waits for it, as
    // an early press waits for the session below: acting on the «Слухати» it
    // stands in for would start the book over and save that over where the
    // person had got to.
    if (signedIn) {
      player.unlock()
      act(await (reading.current?.slug === book.slug ? reading.current.offer : readOffer(book)))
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
        act(await readOffer(book))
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

    if (hadFocus) {
      firstButton.current?.focus()
    }
  }

  const disclosure = !signedIn && !loadedHere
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
        onClick={() => void activate()}
      >
        {/* Decorative: the text beside it says what it does. */}
        <svg className="listen__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            fill="currentColor"
            d={text === 'Пауза' ? 'M6 5h4v14H6zm8 0h4v14h-4z' : 'M8 5v14l11-7z'}
          />
        </svg>
        {text}
      </button>

      {/* FR-025: the other choice, right after the offer to continue. */}
      {!loadedHere && offer.kind === 'continue' && (
        <button
          type="button"
          className="listen__secondary"
          aria-label={nameWithBook(startText, book)}
          onClick={startAgain}
        >
          {startText}
        </button>
      )}

      {/* Directly after the button, so the next Tab reaches its links (FR-008). */}
      <div id={explanationId} className="listen__explanation" hidden={!disclosure || !open}>
        <p>Щоб слухати, увійдіть або створіть обліковий запис.</p>
        <p className="listen__links">
          <Link to={`/sign-in?returnTo=/books/${book.slug}`}>Увійти</Link>
          <Link to="/register">Створити обліковий запис</Link>
        </p>
      </div>
    </div>
  )
}
