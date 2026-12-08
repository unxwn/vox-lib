import { clockTime, formFor } from './timeInWords.ts'

/**
 * The sleep timer's rules, apart from React and from any clock (009 research
 * R1, R3, data-model sections 1 to 5). Every function that depends on time
 * takes `now` as an argument, so a unit test passes numbers and the provider
 * passes `performance.now()`, which is monotonic: a change of the device's
 * clock or time zone during the night cannot stop playback early or late.
 *
 * Pure, with one import of its own that is also pure, so Node's type
 * stripping runs its unit tests directly.
 */

/** The choices the timer offers, in its order (FR-005). */
export const SLEEP_CHOICES = ['off', 15, 30, 45, 60, 'chapter'] as const

export type SleepChoice = (typeof SLEEP_CHOICES)[number]

/** The last stretch before a stop in which the volume falls (FR-019). */
export const FADE_MS = 10_000

/** How often a running timer is checked and its visible time refreshed (research R2). */
export const TICK_MS = 250

/**
 * The sheet's chips, worded as contracts/ui.md of 011 words them. Without
 * «off», which is not a choice of duration but the sheet's «Вимкнути» action.
 */
export const SLEEP_LABELS: Record<Exclude<SleepChoice, 'off'>, string> = {
  15: '15 хв',
  30: '30 хв',
  45: '45 хв',
  60: '1 год',
  chapter: 'До кінця розділу',
}

/**
 * `since` is the `now` at which a timer of minutes last started running, or
 * null while it is held; `remainingMs` is what was left at that moment.
 */
export type SleepTimer =
  | { kind: 'off' }
  | { kind: 'minutes'; minutes: 15 | 30 | 45 | 60; remainingMs: number; since: number | null }
  | { kind: 'chapter' }

export const TIMER_OFF: SleepTimer = { kind: 'off' }

/** A choice from the sheet, applied. A time starts counting only if audio is playing. */
export function arm(choice: SleepChoice, playing: boolean, now: number): SleepTimer {
  if (choice === 'off') {
    return TIMER_OFF
  }

  if (choice === 'chapter') {
    return { kind: 'chapter' }
  }

  return {
    kind: 'minutes',
    minutes: choice,
    remainingMs: choice * 60_000,
    since: playing ? now : null,
  }
}

/** Time left on a timer of minutes. Not defined for the other kinds, which have 0. */
export function remaining(timer: SleepTimer, now: number): number {
  if (timer.kind !== 'minutes') {
    return 0
  }

  return timer.since === null
    ? timer.remainingMs
    : Math.max(0, timer.remainingMs - (now - timer.since))
}

/** Audio started or resumed. Returns the same object when nothing changes. */
export function run(timer: SleepTimer, now: number): SleepTimer {
  return timer.kind === 'minutes' && timer.since === null ? { ...timer, since: now } : timer
}

/** Audio stopped, waits or ended: what has elapsed is folded in and counting stops. */
export function hold(timer: SleepTimer, now: number): SleepTimer {
  return timer.kind === 'minutes' && timer.since !== null
    ? { ...timer, remainingMs: remaining(timer, now), since: null }
    : timer
}

export function running(timer: SleepTimer): boolean {
  return timer.kind === 'minutes' && timer.since !== null
}

/** A timer of minutes whose time is up. At 1 ms it is not. */
export function due(timer: SleepTimer, now: number): boolean {
  return timer.kind === 'minutes' && remaining(timer, now) === 0
}

/** The gain a fade applies, 1 outside it and falling on a square curve to 0 (data-model section 4). */
export function fadeGain(remainingMs: number): number {
  return remainingMs >= FADE_MS ? 1 : (Math.max(0, remainingMs) / FADE_MS) ** 2
}

/** What the element reports, as much as the chapter choice needs of it. */
export type Playhead = { duration: number; currentTime: number; playbackRate: number }

/**
 * The real time left in the chapter at the current speed, for the chapter
 * choice. Infinite while the length is unknown, so nothing fades early.
 */
export function chapterRemainingMs({ duration, currentTime, playbackRate }: Playhead): number {
  if (!Number.isFinite(duration)) {
    return Infinity
  }

  return (Math.max(0, duration - currentTime) / (playbackRate > 0 ? playbackRate : 1)) * 1000
}

/**
 * Whether the volume should be falling. For the chapter choice the caller
 * passes the chapter's remaining time only while audio plays, otherwise null.
 */
export function fading(timer: SleepTimer, now: number, chapterMs: number | null): boolean {
  if (timer.kind === 'minutes') {
    return running(timer) && remaining(timer, now) < FADE_MS
  }

  return timer.kind === 'chapter' && chapterMs !== null && chapterMs < FADE_MS
}

/** The word every face begins with, and the whole of the visible label (WCAG 2.5.3). */
export const FACE_LABEL = 'Таймер'

/** The visible text of the pill (FR-002). The seconds round up, so it never reads 0:00 while counting. */
export function face(timer: SleepTimer, now: number): string {
  switch (timer.kind) {
    case 'off':
      return FACE_LABEL
    case 'chapter':
      return `${FACE_LABEL}: до кінця розділу`
    case 'minutes':
      return `${FACE_LABEL} ${clockTime(Math.ceil(remaining(timer, now) / 1000))}`
  }
}

/** The pill's accessible name (FR-003). It changes once a minute, never once a second. */
export function accessibleName(timer: SleepTimer, now: number): string {
  switch (timer.kind) {
    case 'off':
      return 'Таймер сну: вимкнено'
    case 'chapter':
      return 'Таймер сну: до кінця розділу'
    case 'minutes': {
      const left = remaining(timer, now)

      if (left < 60_000) {
        return 'Таймер сну: менше хвилини'
      }

      const count = Math.ceil(left / 60_000)

      return `Таймер сну: ще ${count} ${formFor(count, ['хвилина', 'хвилини', 'хвилин'])}`
    }
  }
}

/** Everything the control shows, so it renders only when one of these changes. */
export type SleepTimerView = {
  choice: SleepChoice
  face: string
  name: string
  fading: boolean
}

/** The view for a state, or `previous` itself when nothing shown has changed. */
export function view(
  previous: SleepTimerView | null,
  timer: SleepTimer,
  now: number,
  isFading: boolean,
): SleepTimerView {
  const next: SleepTimerView = {
    choice: timer.kind === 'minutes' ? timer.minutes : timer.kind,
    face: face(timer, now),
    name: accessibleName(timer, now),
    fading: isFading,
  }

  return previous !== null &&
    previous.choice === next.choice &&
    previous.face === next.face &&
    previous.name === next.name &&
    previous.fading === next.fading
    ? previous
    : next
}
