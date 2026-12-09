import { MAX_MINUTES, MIN_MINUTES } from './sleepTimer.ts'

/**
 * The last custom sleep time, remembered on this device (014 FR-004, research
 * R3). Stored as a decimal string in `localStorage["voxlib.sleepTimerCustomMinutes"]`
 * when «Запустити» starts a timer. Storage can be missing or refuse access, and
 * that means nothing is remembered, never an error: every access is caught.
 */

const KEY = 'voxlib.sleepTimerCustomMinutes'

/** The stored minutes, or null when there are none, they are not a whole number from 1 to 480, or storage is blocked. */
export function readCustomMinutes(): number | null {
  try {
    const stored = localStorage.getItem(KEY)

    if (stored === null || !/^\d+$/.test(stored)) {
      return null
    }

    const minutes = Number(stored)

    return minutes >= MIN_MINUTES && minutes <= MAX_MINUTES ? minutes : null
  } catch {
    return null
  }
}

export function writeCustomMinutes(minutes: number): void {
  try {
    localStorage.setItem(KEY, String(minutes))
  } catch {
    // Not remembered on this device, and still applied to the timer.
  }
}
