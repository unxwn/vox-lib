/**
 * The playback speed, remembered on this device (FR-018, data-model.md).
 *
 * Stored as a string in `localStorage["voxlib.playbackRate"]`. Storage can be
 * missing or refuse access (private browsing, blocked site data), and that
 * means the speed starts at 1× again, never an error: every access is caught.
 */

const KEY = 'voxlib.playbackRate'

/** 0.5 to 3 in steps of 0.25: every speed the player offers. */
export const PLAYBACK_RATES: readonly number[] = Array.from(
  { length: 11 },
  (_, index) => 0.5 + index * 0.25,
)

export const DEFAULT_RATE = 1

/** The stored speed, or 1× when there is none, it is not one on offer, or storage is blocked. */
export function readPlaybackRate(): number {
  try {
    const stored = Number(localStorage.getItem(KEY))

    return PLAYBACK_RATES.includes(stored) ? stored : DEFAULT_RATE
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

/** «0,5×», «1×», «2,25×»: the Ukrainian decimal comma. */
export function rateLabel(rate: number): string {
  return `${String(rate).replace('.', ',')}×`
}
