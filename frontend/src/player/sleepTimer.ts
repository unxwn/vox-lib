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

/**
 * The one-press choices the sheet offers, in its order (014 FR-001). The
 * lengths are a list and not a type: a custom time and an extension make
 * lengths no union could name (014 research R1).
 */
export const SLEEP_PRESETS = [10, 15, 20, 30, 45, 60, 'chapter'] as const

/** 'off' is the sheet's «Вимкнути» action, a number is minutes, 'chapter' the chapter's end. */
export type SleepChoice = 'off' | number | 'chapter'

/** The shortest and the longest a timer of minutes may be, and the custom row's step (FR-002). */
export const MIN_MINUTES = 1
export const MAX_MINUTES = 480
export const CUSTOM_STEP = 5

/** What the custom row offers when nothing was remembered. */
export const DEFAULT_CUSTOM_MINUTES = 25

const MAX_MS = MAX_MINUTES * 60_000

/** The last stretch before a stop in which the volume falls (FR-019). */
export const FADE_MS = 10_000

/** How often a running timer is checked and its visible time refreshed (research R2). */
export const TICK_MS = 250

/**
 * `since` is the `now` at which a timer of minutes last started running, or
 * null while it is held; `remainingMs` is what was left at that moment.
 * `ends` is how many chapter ends are still to be reached before the stop: 1
 * for «До кінця розділу», 2 once it has been extended by one chapter (014 R4).
 */
export type SleepTimer =
  | { kind: 'off' }
  | { kind: 'minutes'; minutes: number; remainingMs: number; since: number | null }
  | { kind: 'chapter'; ends: 1 | 2 }

export const TIMER_OFF: SleepTimer = { kind: 'off' }

/** A choice from the sheet, applied. A time starts counting only if audio is playing. */
export function arm(choice: SleepChoice, playing: boolean, now: number): SleepTimer {
  if (choice === 'off') {
    return TIMER_OFF
  }

  if (choice === 'chapter') {
    return { kind: 'chapter', ends: 1 }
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

/**
 * The length as the chips and the custom row word it: «10 хв», «1 год»,
 * «1 год 35 хв». Short forms, for the eye; the spinbutton says it in words.
 */
export function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60

  if (hours === 0) {
    return `${rest} хв`
  }

  return rest === 0 ? `${hours} год` : `${hours} год ${rest} хв`
}

/**
 * The chips in order: the presets with the remembered custom time inserted in
 * order of length, unless it is one of them already.
 */
export function presetsWith(custom: number | null): (number | 'chapter')[] {
  const presets: (number | 'chapter')[] = [...SLEEP_PRESETS]

  if (custom === null || presets.includes(custom)) {
    return presets
  }

  const at = presets.findIndex((value) => value === 'chapter' || value > custom)
  presets.splice(at, 0, custom)

  return presets
}

/**
 * The next (+1) or previous (-1) multiple of 5 minutes, within the limits: a
 * typed 23 becomes 25 or 20, so one press puts the value back on the step.
 */
export function nextStep(value: number, direction: 1 | -1): number {
  const stepped =
    direction === 1
      ? (Math.floor(value / CUSTOM_STEP) + 1) * CUSTOM_STEP
      : (Math.ceil(value / CUSTOM_STEP) - 1) * CUSTOM_STEP

  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, stepped))
}

/** What was typed in the custom field: digits, 1 to 480 minutes. */
export function parseMinutes(text: string): { ok: true; minutes: number } | { ok: false } {
  if (!/^\d+$/.test(text)) {
    return { ok: false }
  }

  const minutes = Number(text)

  return minutes >= MIN_MINUTES && minutes <= MAX_MINUTES ? { ok: true, minutes } : { ok: false }
}

/**
 * A timer of minutes with `by` more minutes on it, up to 8 hours. `since` is
 * kept, so a running timer keeps running and a held one stays held (FR-005);
 * the time already elapsed since `since` is added to `remainingMs` so that the
 * time left is exactly what was left plus `by`. Any other timer comes back as
 * it was.
 */
export function extend(timer: SleepTimer, by: number, now: number): SleepTimer {
  if (timer.kind !== 'minutes') {
    return timer
  }

  const elapsed = timer.since === null ? 0 : now - timer.since
  const left = Math.min(remaining(timer, now) + by * 60_000, MAX_MS)

  return { ...timer, remainingMs: left + elapsed }
}

/** «До кінця розділу» reaches one chapter further, once. Any other timer comes back as it was. */
export function extendToNextChapter(timer: SleepTimer): SleepTimer {
  return timer.kind === 'chapter' && timer.ends === 1 ? { kind: 'chapter', ends: 2 } : timer
}

/** Whether `by` more minutes still fit within 8 hours. Only a timer of minutes can be extended. */
export function canExtend(timer: SleepTimer, by: number, now: number): boolean {
  return timer.kind === 'minutes' && remaining(timer, now) + by * 60_000 <= MAX_MS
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

  // With a chapter still to go after this one the volume stays up at its end.
  return timer.kind === 'chapter' && timer.ends === 1 && chapterMs !== null && chapterMs < FADE_MS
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
      return timer.ends === 2
        ? 'Таймер сну: до кінця наступного розділу'
        : 'Таймер сну: до кінця розділу'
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
  /** Chapter ends still to reach, 0 when the timer is not of the chapter. */
  ends: 0 | 1 | 2
  canAdd5: boolean
  canAdd15: boolean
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
    ends: timer.kind === 'chapter' ? timer.ends : 0,
    canAdd5: canExtend(timer, 5, now),
    canAdd15: canExtend(timer, 15, now),
  }

  return previous !== null &&
    previous.choice === next.choice &&
    previous.face === next.face &&
    previous.name === next.name &&
    previous.fading === next.fading &&
    previous.ends === next.ends &&
    previous.canAdd5 === next.canAdd5 &&
    previous.canAdd15 === next.canAdd15
    ? previous
    : next
}
