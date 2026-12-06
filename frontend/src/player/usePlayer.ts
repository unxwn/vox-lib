import { useContext, useSyncExternalStore } from 'react'
import { PlayerContext, type PlayerContextValue, type Progress } from './PlayerProvider'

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
