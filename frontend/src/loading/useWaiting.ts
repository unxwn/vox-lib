import { useEffect, useState } from 'react'
import { useHydrated } from '../useHydrated'
import { useWaitingAnnouncer } from './WaitingProvider'
import {
  IDLE,
  begin,
  end,
  nextChangeAt,
  tick,
  viewAt,
  type WaitClock,
  type WaitView,
} from './waiting'

/**
 * What a place that may wait should draw (020 R2): nothing for the first 300 ms,
 * then its waiting face, which stays at least 500 ms once drawn. The place renders
 * its content only when this says `done`, so the content, its announcement and any
 * focus its arrival moves are released together.
 *
 * `announce` is said once, by the site's one waiting region, when the face is
 * drawn, and withdrawn when it goes. The prerendered document and the hydration
 * pass never draw a waiting face (020 FR-019): they say `blank`.
 */
export function useWaiting(waiting: boolean, options?: { announce?: string }): WaitView {
  const hydrated = useHydrated()
  const { announceWaiting, clearWaiting } = useWaitingAnnouncer()
  const announce = options?.announce
  const [clock, setClock] = useState<WaitClock>(IDLE)
  const [seen, setSeen] = useState(false)

  /*
    The clock follows the input while rendering rather than in an effect, so the
    render that says "no longer waiting" already carries the end of the wait and
    the content never has a frame of `blank` in between.
  */
  if (waiting !== seen) {
    setSeen(waiting)
    setClock(waiting ? begin(clock, performance.now()) : end(clock, performance.now()))
  }

  useEffect(() => {
    const next = nextChangeAt(clock, performance.now())

    if (next === null) return

    const timer = setTimeout(
      () => setClock((current) => tick(current, Math.max(next, performance.now()))),
      Math.max(0, next - performance.now()),
    )

    return () => clearTimeout(timer)
  }, [clock])

  const view: WaitView = !hydrated
    ? waiting
      ? 'blank'
      : 'done'
    : clock.startedAt === null
      ? waiting
        ? 'blank'
        : 'done'
      : viewAt(clock, performance.now())

  useEffect(() => {
    if (view !== 'waiting' || announce === undefined) return

    announceWaiting(announce)

    return () => clearWaiting(announce)
  }, [view, announce, announceWaiting, clearWaiting])

  return view
}
