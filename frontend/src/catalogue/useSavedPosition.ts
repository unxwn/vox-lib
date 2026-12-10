import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { BookDetail } from '../api/catalogue'
import { listeningPosition, type ListeningPosition, type PositionResult } from '../api/listening'
import { useSession } from '../account/useSession'
import { usePlayer } from '../player/usePlayer'
import { bookProgress, type BookProgress } from './progress'

/**
 * The signed-in person's saved position in one book, read once for the whole
 * book page (006 research R3). The listen control, the hero's progress and the
 * chapter list all take it from here, so they agree with each other (spec
 * scenario 2.8) and the page asks the API once rather than three times.
 */
export type SavedPosition = {
  /**
   * `idle`: nothing is read, because nobody is signed in, the book has no
   * recording, or the book is loaded in the player, whose own state applies.
   * `loading`: the read is in flight. `ready`: answered, `position` being null
   * when nothing is saved. `failed`: it could not be read.
   */
  readonly status: 'idle' | 'loading' | 'ready' | 'failed'
  readonly position: ListeningPosition | null
  /**
   * The read for this book: the one in flight or done, or a new one when there
   * is none. For a press that comes before the answer has landed, which has to
   * wait for it rather than act on the «Слухати» standing in for it.
   */
  readonly read: () => Promise<PositionResult>
}

/**
 * The rules are the ones ListenControl applied when it read for itself (005
 * FR-040): read only for somebody signed in, on a book that can be listened to
 * and is not loaded in the player; read again whenever that becomes true, so
 * returning to the book after listening to another one shows where this one was
 * left; and never show another book's answer. A book that was closed in this
 * visit is the exception: it is not read at all, and the place it was closed at
 * is the answer until it is played again or the person signs out (015 FR-017).
 */
export function useSavedPosition(book: BookDetail): SavedPosition {
  const { session } = useSession()
  const player = usePlayer()
  const [answer, setAnswer] = useState<{ slug: string; result: PositionResult } | null>(null)
  /** The latest read, in flight or done, so a press before it lands can wait for it. */
  const reading = useRef<{ slug: string; result: Promise<PositionResult> } | null>(null)

  const loadedHere = player.state.book?.slug === book.slug
  // A book closed in this visit is offered at the place it was closed at, not
  // at what a read finds, which may be the save before it (015 FR-017).
  const closed = player.closedPlace(book.slug)
  const reads = session.state === 'signedIn' && book.hasRecording && !loadedHere && closed === null

  // An answer read before is not shown again once it may be stale: the read
  // that follows replaces it.
  if (!reads && answer !== null) {
    setAnswer(null)
  }

  useEffect(() => {
    if (!reads) {
      return
    }

    let cancelled = false
    const result = listeningPosition(book.slug)

    reading.current = { slug: book.slug, result }

    void result.then((read) => {
      if (!cancelled) {
        setAnswer({ slug: book.slug, result: read })
      }
    })

    return () => {
      cancelled = true
      reading.current = null
    }
  }, [reads, book.slug])

  const read = useCallback(
    () =>
      reading.current?.slug === book.slug ? reading.current.result : listeningPosition(book.slug),
    [book.slug],
  )

  if (closed !== null && session.state === 'signedIn' && !loadedHere) {
    return { status: 'ready', position: closed, read: async () => ({ ok: true, value: closed }) }
  }

  if (!reads) {
    return { status: 'idle', position: null, read }
  }

  if (answer === null || answer.slug !== book.slug) {
    return { status: 'loading', position: null, read }
  }

  return answer.result.ok
    ? { status: 'ready', position: answer.result.value, read }
    : { status: 'failed', position: null, read }
}

/**
 * How much of the book has been heard: from the saved position, or, while the
 * book is loaded in the player, from where the player is (FR-017), so the page
 * never contradicts the player.
 *
 * Only the elapsed time of this book is subscribed to. The player's position
 * changes every second, and reading it for every book page would re-render the
 * page once a second while some other book plays; returning a constant when
 * this book is not loaded means nothing re-renders then.
 */
export function useBookProgress(book: BookDetail, saved: SavedPosition): BookProgress {
  const player = usePlayer()
  const loadedHere = player.state.book?.slug === book.slug
  const readElapsed = useCallback(
    () => (loadedHere ? player.progress.read().elapsed : -1),
    [loadedHere, player.progress],
  )
  const elapsed = useSyncExternalStore(player.progress.subscribe, readElapsed, readElapsed)

  return bookProgress(
    book,
    loadedHere
      ? {
          chapterPosition: player.state.chapterPosition,
          offsetSeconds: elapsed,
          finished: player.state.status === 'finished',
        }
      : saved.position,
  )
}
