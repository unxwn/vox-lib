/**
 * How far the skip buttons jump, remembered on this device (006 FR-030,
 * data-model.md section 3).
 *
 * Stored as JSON, `{"back":15,"forward":30}`, in
 * `localStorage["voxlib.skipIntervals"]`, beside the playback speed and with
 * the same discipline: storage can be missing or refuse access, and that means
 * the defaults, never an error. Each side is checked on its own, so one bad
 * value costs only that side its choice.
 */

const KEY = 'voxlib.skipIntervals'

/** Every interval the settings sheet offers, in seconds. */
export const SKIP_CHOICES: readonly number[] = [5, 10, 15, 30]

export const DEFAULT_SKIP_SECONDS = 10

export type SkipIntervals = { back: number; forward: number }

export const DEFAULT_SKIP_INTERVALS: SkipIntervals = {
  back: DEFAULT_SKIP_SECONDS,
  forward: DEFAULT_SKIP_SECONDS,
}

function choice(value: unknown): number {
  return typeof value === 'number' && SKIP_CHOICES.includes(value) ? value : DEFAULT_SKIP_SECONDS
}

/** The stored pair, each side falling back to 10 when it is missing, not on offer, or unreadable. */
export function readSkipIntervals(): SkipIntervals {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')

    if (typeof stored !== 'object' || stored === null) {
      return DEFAULT_SKIP_INTERVALS
    }

    const { back, forward } = stored as Record<string, unknown>

    return { back: choice(back), forward: choice(forward) }
  } catch {
    return DEFAULT_SKIP_INTERVALS
  }
}

export function writeSkipIntervals(intervals: SkipIntervals): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ back: intervals.back, forward: intervals.forward }))
  } catch {
    // Not remembered on this device, and still applied for this visit.
  }
}
