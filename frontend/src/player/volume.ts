import { formFor } from './timeInWords.ts'

/**
 * The volume the listener chose, remembered on this device (015 FR-004 to
 * FR-006, research R2 and R3).
 *
 * The choice is a level and a mute flag, and the level is never 0: a slider at
 * 0 is muted with the level kept. One invariant makes every rule fall out of
 * two functions, because unmuting then always brings back something audible, the
 * last level above 0 or 100 on a device that never chose one.
 *
 * It is kept per device and not on the account, because a laptop and a desk
 * speaker want different levels and a phone has no control at all. Storage can
 * be missing or refuse access (private browsing, blocked site data), and that
 * means full volume again, never an error: every access is caught.
 *
 * `probeVolume` exists because iOS and iPadOS Safari accept a write to
 * `HTMLMediaElement.volume` and read back 1, so a control there, an iPad with a
 * trackpad included, would be a lie.
 *
 * Pure, with no React, so Node's type stripping runs its unit tests directly.
 */

export type VolumeChoice = { level: number; muted: boolean }

export const DEFAULT_VOLUME: VolumeChoice = { level: 100, muted: false }

/**
 * How far one arrow key moves the slider. A drag moves it by one, so the thumb
 * follows the pointer smoothly, but a hundred presses to cross the track would
 * be too many, so the arrows move by five.
 */
export const VOLUME_KEY_STEP = 5

const KEY = 'voxlib.volume'

/** What the slider shows: the level, or 0 while muted. */
export function sliderValue(choice: VolumeChoice): number {
  return choice.muted ? 0 : choice.level
}

/**
 * The choice after the slider moves to `value`: any level above 0 unmutes at
 * that level, 0 mutes and keeps the level. A fractional value is rounded, and
 * one outside 0 to 100 is clamped.
 */
export function fromSlider(choice: VolumeChoice, value: number): VolumeChoice {
  const snapped = Math.min(100, Math.max(0, Math.round(value)))

  return snapped === 0 ? { level: choice.level, muted: true } : { level: snapped, muted: false }
}

/**
 * Where an arrow key takes the slider from `value`: five up for right and up,
 * five down for left and down, within 0 to 100. Null for any other key, which
 * the native range handles (Home, End, Page Up, Page Down).
 */
export function afterArrow(value: number, key: string): number | null {
  const direction =
    key === 'ArrowRight' || key === 'ArrowUp'
      ? 1
      : key === 'ArrowLeft' || key === 'ArrowDown'
        ? -1
        : 0

  return direction === 0 ? null : Math.min(100, Math.max(0, value + direction * VOLUME_KEY_STEP))
}

export function toggleMute(choice: VolumeChoice): VolumeChoice {
  return { ...choice, muted: !choice.muted }
}

/** What `HTMLMediaElement.volume` is set to: 0 to 1. */
export function gainOf(choice: VolumeChoice): number {
  return choice.muted ? 0 : choice.level / 100
}

/** The speaker button's name is the action it performs, as play and pause are. */
export function muteActionName(choice: VolumeChoice): string {
  return sliderValue(choice) === 0 ? 'Увімкнути звук' : 'Вимкнути звук'
}

/** «90 відсотків», for the slider's `aria-valuetext`. */
export function percentInWords(value: number): string {
  return `${value} ${formFor(value, ['відсоток', 'відсотки', 'відсотків'])}`
}

/** «60%», for the eye. */
export function percentLabel(value: number): string {
  return `${value}%`
}

/** A valid choice out of what storage held, or the default for anything else. */
export function parseVolume(text: string | null): VolumeChoice {
  if (text === null) {
    return DEFAULT_VOLUME
  }

  try {
    const stored: unknown = JSON.parse(text)

    if (typeof stored !== 'object' || stored === null) {
      return DEFAULT_VOLUME
    }

    const { level, muted } = stored as { level?: unknown; muted?: unknown }

    if (
      typeof level === 'number' &&
      Number.isInteger(level) &&
      level >= 1 &&
      level <= 100 &&
      typeof muted === 'boolean'
    ) {
      return { level, muted }
    }
  } catch {
    // Not JSON: nothing worth keeping.
  }

  return DEFAULT_VOLUME
}

export function readVolume(): VolumeChoice {
  try {
    return parseVolume(localStorage.getItem(KEY))
  } catch {
    return DEFAULT_VOLUME
  }
}

export function writeVolume(choice: VolumeChoice): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ level: choice.level, muted: choice.muted }))
  } catch {
    // Not remembered on this device, and still applied to what is playing.
  }
}

/**
 * Whether this browser honours a write to an element's volume: it is set to
 * 0.5, read back, and put back as it was. A write that throws, or that reads
 * back as anything else, is not honoured (015 research R1).
 */
export function probeVolume(element: { volume: number }): boolean {
  try {
    const before = element.volume

    element.volume = 0.5

    const honoured = Math.abs(element.volume - 0.5) <= 0.01

    element.volume = before

    return honoured
  } catch {
    return false
  }
}
