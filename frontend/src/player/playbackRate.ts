/**
 * The playback speed, remembered on this device (FR-018, data-model.md).
 *
 * Stored as a string in `localStorage["voxlib.playbackRate"]`. Storage can be
 * missing or refuse access (private browsing, blocked site data), and that
 * means the speed starts at 1× again, never an error: every access is caught.
 */

const KEY = 'voxlib.playbackRate'

/**
 * 0.5 to 2 in steps of 0.25: every speed the player offers (011 FR-005). Above
 * 2× speech stops being something a person follows, and the longer list made
 * the sheet that holds it taller than the row of actions it opens from.
 */
export const PLAYBACK_RATES: readonly number[] = Array.from(
  { length: 7 },
  (_, index) => 0.5 + index * 0.25,
)

export const DEFAULT_RATE = 1

/** The fastest speed on offer, and what a device that remembers a faster one reads as. */
const FASTEST_RATE = PLAYBACK_RATES[PLAYBACK_RATES.length - 1]

/**
 * Speeds from 2.25× to 3× were on offer until 011. A device that remembers one
 * keeps the nearest speed there is rather than falling back to 1×, which would
 * silently halve what the listener chose.
 */
const RETIRED_RATES: readonly number[] = [2.25, 2.5, 2.75, 3]

/**
 * The stored speed, or 1× when there is none, it is not one that was ever on
 * offer, or storage is blocked. A retired speed above 2× reads as 2×.
 */
export function readPlaybackRate(): number {
  try {
    const stored = Number(localStorage.getItem(KEY))

    if (PLAYBACK_RATES.includes(stored)) {
      return stored
    }

    return RETIRED_RATES.includes(stored) ? FASTEST_RATE : DEFAULT_RATE
  } catch {
    return DEFAULT_RATE
  }
}

export function writePlaybackRate(rate: number): void {
  try {
    localStorage.setItem(KEY, String(rate))
  } catch {
    // Not remembered on this device, and still applied to what is playing.
  }
}

/** «0,5×», «1×», «1,25×»: the Ukrainian decimal comma. */
export function rateLabel(rate: number): string {
  return `${String(rate).replace('.', ',')}×`
}
