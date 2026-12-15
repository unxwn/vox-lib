/**
 * What a place that waits for something draws, decided from three instants and
 * the clock (020 R2). Pure and importing nothing, so `node --test` runs it
 * directly: no enums, no parameter properties (CLAUDE.md, the history modules).
 *
 * A wait under the threshold draws nothing at all. One that is drawn stays for
 * the minimum, so a skeleton, a bar or a pending face is seen as a state and not
 * as a flicker. The minimum holds the waiting face only; a press and the data
 * itself are never held back (020 clarification 6).
 */

/** Nothing is drawn for a wait shorter than this: most reads are, and they stay quiet. */
export const WAIT_THRESHOLD_MS = 300

/** A waiting face that was drawn stays at least this long. */
export const WAIT_MINIMUM_MS = 500

/** What a place draws. */
export type WaitView = 'blank' | 'waiting' | 'done'

/** The three instants a wait is made of, in the clock of `performance.now()`. */
export type WaitClock = {
  readonly startedAt: number | null // the wait began; null: no wait has begun
  readonly shownAt: number | null // the waiting state was drawn; null: not (yet)
  readonly endedAt: number | null // the data arrived; null: still waiting
}

export const IDLE: WaitClock = { startedAt: null, shownAt: null, endedAt: null }

/** The instant the held face may go: the data's arrival, or the minimum after it was drawn. */
function releaseAt(clock: WaitClock): number | null {
  if (clock.endedAt === null || clock.shownAt === null) return null
  return Math.max(clock.endedAt, clock.shownAt + WAIT_MINIMUM_MS)
}

/** The clock after the place started waiting at `now`. A wait already under way goes on. */
export function begin(clock: WaitClock, now: number): WaitClock {
  if (clock.startedAt !== null && clock.endedAt === null) return clock
  return { startedAt: now, shownAt: null, endedAt: null }
}

/** The clock after time passed to `now`: records `shownAt` once the threshold is crossed, and goes idle once a held face is released. */
export function tick(clock: WaitClock, now: number): WaitClock {
  if (clock.startedAt === null) return clock
  if (clock.endedAt === null) {
    if (clock.shownAt === null && now >= clock.startedAt + WAIT_THRESHOLD_MS) {
      return { ...clock, shownAt: now }
    }
    return clock
  }
  const release = releaseAt(clock)
  return release !== null && now >= release ? IDLE : clock
}

/** The clock after the data arrived at `now`. A wait never drawn goes idle, and is never announced. */
export function end(clock: WaitClock, now: number): WaitClock {
  if (clock.startedAt === null || clock.endedAt !== null) return clock
  // Only the threshold timer (`tick`) draws a face: an answer that beats the timer's task
  // draws nothing, however late it is.
  if (clock.shownAt === null) return IDLE
  return { ...clock, endedAt: now }
}

/** What to draw at `now`. */
export function viewAt(clock: WaitClock, now: number): WaitView {
  if (clock.startedAt === null) return 'done'
  if (clock.endedAt === null) return clock.shownAt === null ? 'blank' : 'waiting'
  const release = releaseAt(clock)
  return release !== null && now < release ? 'waiting' : 'done'
}

/** The next instant at which `viewAt` changes, or null if it will not change by itself. */
export function nextChangeAt(clock: WaitClock, now: number): number | null {
  void now
  if (clock.startedAt === null) return null
  if (clock.endedAt === null) {
    return clock.shownAt === null ? clock.startedAt + WAIT_THRESHOLD_MS : null
  }
  return releaseAt(clock)
}
