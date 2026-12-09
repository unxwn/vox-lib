import type { BookDetail } from '../api/catalogue'

/**
 * The lock screen, the system media controls and headphone buttons, through
 * `navigator.mediaSession`: contracts/player.md section 4. Principle I makes it
 * mandatory wherever there is playback, because for this audience those
 * controls are often the primary ones.
 *
 * Every call is guarded: a browser without the API simply has no lock screen
 * integration, and that must never be an error.
 */

export type MediaSessionHandlers = {
  play: () => void
  pause: () => void
  /** As the page's skip back button: by the interval the listener chose. */
  skipBack: () => void
  /** As the page's skip forward button: by the interval the listener chose. */
  skipForward: () => void
  /** Moves to a point in the chapter, through the same refresh as the position slider. */
  seek: (seconds: number, fast: boolean) => void
  previous: () => void
  next: () => void
}

const ACTIONS = [
  'play',
  'pause',
  'seekbackward',
  'seekforward',
  'seekto',
  'previoustrack',
  'nexttrack',
] as const satisfies readonly MediaSessionAction[]

function supported(): boolean {
  return typeof navigator !== 'undefined' && 'mediaSession' in navigator
}

/** What the lock screen shows for the chapter now loaded. */
export function describe(book: BookDetail, chapterTitle: string): void {
  if (!supported()) {
    return
  }

  navigator.mediaSession.metadata = new MediaMetadata({
    title: chapterTitle,
    artist: book.authors.map((author) => author.name).join(', '),
    album: book.title,
    // No `sizes`: the API states a prepared cover's width and not its height,
    // and covers are not square, so any size given here would be a guess.
    artwork: (book.cover?.sources ?? []).map((source) => ({
      src: source.url,
      type: 'image/webp',
    })),
  })
}

/**
 * Registers every action, each as the page's own control does it. Previous and
 * next exist only on a book with more than one chapter: on a single chapter
 * they would be a lock-screen button that does nothing, so they are set to
 * `null`, which also removes the ones a book loaded before this one registered.
 *
 * For the way back (012): `seekto` is a slider move, so it is a jump when it
 * lands more than 30 seconds away; `previoustrack` and `nexttrack` are chapter
 * jumps; `seekbackward` and `seekforward` are skips and offer nothing.
 */
export function handle(handlers: MediaSessionHandlers, chapterCount: number): void {
  if (!supported()) {
    return
  }

  const tracks = chapterCount > 1

  const actions: Record<(typeof ACTIONS)[number], MediaSessionActionHandler | null> = {
    play: () => handlers.play(),
    pause: () => handlers.pause(),
    // `details.seekOffset` is ignored on purpose (006 research R7): some
    // platforms always pass their own fixed step, which would contradict the
    // interval the listener chose, and the lock screen and headphones have to
    // jump exactly as the page's buttons do (FR-029).
    seekbackward: () => handlers.skipBack(),
    seekforward: () => handlers.skipForward(),
    seekto: (details) => {
      if (details.seekTime !== undefined) {
        handlers.seek(details.seekTime, details.fastSeek === true)
      }
    },
    previoustrack: tracks ? () => handlers.previous() : null,
    nexttrack: tracks ? () => handlers.next() : null,
  }

  for (const action of ACTIONS) {
    try {
      navigator.mediaSession.setActionHandler(action, actions[action])
    } catch {
      // A browser that knows the API but not this action.
    }
  }
}

/**
 * Where the lock screen's position bar stands. Called on `loadedmetadata`,
 * `ratechange`, `seeked`, `play` and `pause`, which are the moments it can be
 * wrong; between them the platform extrapolates from the rate.
 */
export function position(audio: HTMLAudioElement): void {
  if (!supported() || typeof navigator.mediaSession.setPositionState !== 'function') {
    return
  }

  const duration = audio.duration

  // Before metadata, and on a stream with no known length, there is no
  // position a lock screen could draw, and the API throws on one.
  if (!Number.isFinite(duration) || duration <= 0) {
    return
  }

  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate: audio.playbackRate,
      position: Math.min(Math.max(audio.currentTime, 0), duration),
    })
  } catch {
    // A rate the platform refuses to report; the position bar is only lost.
  }
}

/** Mirrors the element, so the lock screen shows the right button. */
export function mirror(state: MediaSessionPlaybackState): void {
  if (supported()) {
    navigator.mediaSession.playbackState = state
  }
}

/** After sign-out: nothing on the lock screen, and nothing it can do. */
export function reset(): void {
  if (!supported()) {
    return
  }

  navigator.mediaSession.metadata = null
  navigator.mediaSession.playbackState = 'none'

  try {
    navigator.mediaSession.setPositionState()
  } catch {
    // Not supported; nothing was set.
  }

  for (const action of ACTIONS) {
    try {
      navigator.mediaSession.setActionHandler(action, null)
    } catch {
      // As above.
    }
  }
}
