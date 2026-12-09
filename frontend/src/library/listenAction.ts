import type { BookDetail } from '../api/catalogue'
import type { ListeningPosition } from '../api/listening'
import type { PlayerContextValue, PlayerState } from '../player/PlayerProvider'

/**
 * What a book's listen button offers, from where the book is:
 *
 * - in the player and playing: pause it;
 * - in the player and finished: play it again;
 * - in the player, paused: play on;
 * - not in the player, finished when last heard: play it again;
 * - not in the player, with a saved position: continue from it;
 * - otherwise: start it.
 *
 * The continue card and the availability badge on every other card ask the
 * same question, so the answer is written once. The words are each caller's:
 * the card has room for «Слухати знову з початку», the badge does not.
 */
export type ListenKind = 'pause' | 'play' | 'again' | 'continue' | 'start'

export function listenKind(
  loaded: boolean,
  player: Pick<PlayerState, 'playing' | 'status'>,
  position: ListeningPosition | null,
): ListenKind {
  if (loaded) {
    return player.playing ? 'pause' : player.status === 'finished' ? 'again' : 'play'
  }

  if (position === null) {
    return 'start'
  }

  return position.finished ? 'again' : 'continue'
}

/**
 * Does what `listenKind` offered, once the whole book is in hand. The unlock
 * is first, inside the gesture: nothing below waits, but the order is the rule
 * everywhere playback starts (005 research R5). `loaded` is whether the book is
 * the one in the player.
 */
export function listen(
  player: Pick<PlayerContextValue, 'unlock' | 'toggle' | 'start' | 'resume'>,
  book: BookDetail,
  loaded: boolean,
  position: ListeningPosition | null,
) {
  player.unlock()

  if (loaded) {
    player.toggle()
    return
  }

  const chapter = position?.finished
    ? undefined
    : book.chapters.find((candidate) => candidate.position === position?.chapterPosition)

  if (position === null || chapter === undefined) {
    player.start(book, book.chapters[0].position)
  } else {
    player.resume(book, chapter.position, position.offsetSeconds, {
      savedBy: position.deviceId ?? null,
    })
  }
}
