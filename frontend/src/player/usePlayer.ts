import { useContext, useSyncExternalStore } from 'react'
import { wayBackText } from '../history/wayBack'
import { chapterNumberIn } from './chapterNumber'
import {
  PlayerContext,
  type PlayerContextValue,
  type Progress,
  type VolumeView,
} from './PlayerProvider'
import type { SleepTimerView } from './sleepTimer'

/** The player mounted in `root.tsx`, for the book page, the session menu and the player region. */
export function usePlayer(): PlayerContextValue {
  const value = useContext(PlayerContext)

  if (value === null) {
    throw new Error('usePlayer was called outside PlayerProvider.')
  }

  return value
}

/**
 * Where playback is in the loaded chapter, re-rendering only the component that
 * asks, and only when a whole second has passed.
 */
export function useProgress(): Progress {
  const { progress } = usePlayer()

  return useSyncExternalStore(progress.subscribe, progress.read, progress.read)
}

/**
 * What the sleep timer's control shows, re-rendering only when it changes: once
 * a second while counting, and not at all while held.
 */
export function useSleepTimer(): SleepTimerView {
  const { sleepTimer } = usePlayer()

  return useSyncExternalStore(sleepTimer.subscribe, sleepTimer.read, sleepTimer.read)
}

/**
 * The volume choice and whether the control is offered here, re-rendering only
 * when either changes, so a drag renders the volume controls and nothing else.
 */
export function useVolume(): VolumeView {
  const { volume } = usePlayer()

  return useSyncExternalStore(volume.subscribe, volume.read, volume.read)
}

/**
 * The way back as its control draws it, or null while there is nothing to
 * offer. Re-renders when the offer appears, turns around, changes target or
 * goes, and not as the minute it lasts runs down; the text follows the chapter
 * that is playing, which names or leaves out the target's chapter.
 */
export function useWayBack(): { direction: 'back' | 'forward'; text: string } | null {
  const { wayBack, state } = usePlayer()
  const offer = useSyncExternalStore(wayBack.subscribe, wayBack.read, wayBack.read)

  if (offer.kind === 'none' || state.book === null) {
    return null
  }

  return {
    direction: offer.direction,
    text: wayBackText(offer.target, state.chapterPosition, chapterNumberIn(state.book)),
  }
}
