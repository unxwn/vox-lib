/**
 * The undo message's timer, as pure arithmetic (023 R5). No React and no imports, so Node runs the
 * unit test on it directly.
 *
 * Sonner pauses its own timer only while the stack is expanded, and a focus inside a toast does
 * not count, so a keyboard or screen reader user could lose the message while reaching its button.
 * The message therefore runs a countdown of its own, which it pauses for a pointer, for focus and
 * for a hidden tab, and which the ring around the × is drawn from.
 *
 * `remaining` is what was left at the last pause, and `runningSince` is when it last resumed, or
 * null while it is paused. Times are milliseconds on one clock (`performance.now()` in the page).
 */
export type Countdown = {
  total: number
  remaining: number
  runningSince: number | null
}

/** A countdown of `total` milliseconds, running from `now`. */
export function start(total: number, now: number): Countdown {
  return { total, remaining: total, runningSince: now }
}

/** How much is left at `now`, never below zero. */
export function left(countdown: Countdown, now: number): number {
  const spent = countdown.runningSince === null ? 0 : now - countdown.runningSince

  return Math.max(0, countdown.remaining - spent)
}

/** Holds what is left. Pausing a paused countdown changes nothing. */
export function pause(countdown: Countdown, now: number): Countdown {
  return countdown.runningSince === null
    ? countdown
    : { ...countdown, remaining: left(countdown, now), runningSince: null }
}

/** Carries on from what was held. Resuming a running countdown changes nothing. */
export function resume(countdown: Countdown, now: number): Countdown {
  return countdown.runningSince === null ? { ...countdown, runningSince: now } : countdown
}

/**
 * True once less than a millisecond is left. A timer may fire a fraction early (a clock that is
 * coarse, a delay a browser truncates), and a fraction is not worth another wait.
 */
export function done(countdown: Countdown, now: number): boolean {
  return left(countdown, now) < 1
}

/**
 * How long to wait before looking again: what is left, rounded up to a whole millisecond, which
 * is all a timer can be asked for, so the look is never earlier than the end.
 */
export function wait(countdown: Countdown, now: number): number {
  return Math.ceil(left(countdown, now))
}
