import { useEffect, useState } from 'react'
import { useWaitingAnnouncer } from './WaitingProvider'
import { useWaiting } from './useWaiting'
import { WAIT_MINIMUM_MS, type WaitView } from './waiting'

/**
 * When the last route fallback drew its waiting face, in `performance.now()`. A
 * route's `HydrateFallback` goes the moment its `clientLoader` answers, taking
 * the clock of `useWaiting` with it, so the page that replaces it asks this to
 * keep the same face up until the minimum is served (020 FR-016, R5).
 */
let drawnAt: number | null = null

/**
 * A route's `HydrateFallback`: the page's waiting view while its read runs, and
 * a note of when the face was first drawn for the page to finish the minimum.
 */
export function useFallbackWaiting(announce: string): WaitView {
  const view = useWaiting(true, { announce })

  useEffect(() => {
    if (view === 'waiting' && drawnAt === null) {
      drawnAt = performance.now()
    }
  }, [view])

  return view
}

/**
 * True while a face drawn by the route's fallback is still owed its minimum. The
 * page draws the same face in that time, saying the same words once (the
 * fallback's cleanup and this effect run in one commit, so the region is set to
 * what it already says and nothing is announced twice).
 */
export function useFallbackHold(announce: string): boolean {
  const { announceWaiting, clearWaiting } = useWaitingAnnouncer()
  // Read, not taken, while rendering: a render may run twice. The note is spent in the effect.
  const [until] = useState(() => (drawnAt === null ? null : drawnAt + WAIT_MINIMUM_MS))
  const [held, setHeld] = useState(() => until !== null && performance.now() < until)

  useEffect(() => {
    drawnAt = null
  }, [])

  useEffect(() => {
    if (!held || until === null) {
      return
    }

    announceWaiting(announce)

    const timer = setTimeout(() => setHeld(false), Math.max(0, until - performance.now()))

    return () => {
      clearTimeout(timer)
      clearWaiting(announce)
    }
  }, [held, until, announce, announceWaiting, clearWaiting])

  return held
}
