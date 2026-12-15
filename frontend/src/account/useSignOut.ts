import { signOut as endSession } from '../api/account'
import { usePlayer } from '../player/usePlayer'
import { useSession } from './useSession'

/** How long signing out waits for the position to be saved (contracts/player.md section 6). */
const SAVE_BEFORE_SIGN_OUT_MS = 2_000

/**
 * What signing out does, for the two places that offer it: the avatar's panel
 * on a wide screen and the navigation drawer on a phone (011 FR-024, which
 * asks for the drawer to behave "as signing out does today").
 *
 * It resolves to whether the session did end. What each place does afterwards,
 * closing its panel and where focus goes, is its own, because those differ;
 * everything that is about the session and the player is here, once.
 *
 * The position is saved while the session still lets it be, but a slow network
 * never holds the person on a device they want to leave. Playback stops and the
 * player region goes with the session, so a shared device is not left playing
 * somebody else's book, and nothing of theirs stays queued to be sent later.
 * That happens only when the session did go: a failed request leaves the person
 * signed in, and listening if they were.
 */
export function useSignOut(): () => Promise<boolean> {
  const { refresh } = useSession()
  const { state, pauseAndSave, toggle, clear } = usePlayer()

  return async function signOut() {
    const wasPlaying = state.playing

    await Promise.race([
      pauseAndSave(),
      new Promise<void>((resolve) => window.setTimeout(resolve, SAVE_BEFORE_SIGN_OUT_MS)),
    ])

    const ended = await endSession()

    if (ended.ok) {
      clear()
    } else if (wasPlaying) {
      toggle()
    }

    await refresh({ cause: 'signOut' })

    return ended.ok
  }
}
