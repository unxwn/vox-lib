/**
 * The arithmetic of the moment editor (013 research R4 and R5), with no React
 * and no DOM so Node's type stripping runs its unit tests directly.
 *
 * A moment is whole seconds into a chapter. It never leaves the chapter: every
 * move stops at 0:00 and at the chapter's length, and never crosses into
 * another chapter (FR-003). The slider works on a five-second grid, but a key
 * moves the moment exactly by its step from where it is, so 33:12 goes to 33:07
 * and not to the next mark on the grid.
 */

/** The four nudge buttons, in the order they are drawn. */
export const NUDGES = [-15, -5, 5, 15] as const

/** How much of the recording a preview plays, measured in the recording and not on the wall clock. */
export const PREVIEW_SECONDS = 3

/** The slider's step, and so what a drag or a screen reader's swipe moves by. */
const GRID_SECONDS = 5

const SHIFT_SECONDS = 15
const PAGE_SECONDS = 60

/**
 * A typed time as seconds, or null when it is not one. `m:ss` and `mm:ss`
 * (minutes of any size, seconds 00 to 59) and `h:mm:ss`; surrounding space is
 * ignored and a full stop stands in for the colon, because the Ukrainian
 * keyboard has no colon without Shift. Whether it fits the chapter is the
 * caller's question.
 */
export function parseClock(text: string): number | null {
  const parts = text.trim().split(/[:.]/)

  if (parts.length < 2 || parts.length > 3 || !parts.every((part) => /^\d+$/.test(part))) {
    return null
  }

  // Every part after the first is two digits and below 60.
  const [first, ...rest] = parts

  if (!rest.every((part) => part.length === 2 && Number(part) < 60)) {
    return null
  }

  return parts.length === 3
    ? Number(first) * 3600 + Number(rest[0]) * 60 + Number(rest[1])
    : Number(first) * 60 + Number(rest[0])
}

/** A moment held to the chapter: 0 at the least, `length` at the most. */
export function clampMoment(seconds: number, length: number): number {
  return Math.min(Math.max(seconds, 0), Math.max(length, 0))
}

/** The moment `delta` seconds on, stopping at the chapter's edges. */
export function nudge(seconds: number, delta: number, length: number): number {
  return clampMoment(seconds + delta, length)
}

/**
 * What a key does to the slider: seconds to add, `'start'` or `'end'`, or
 * undefined for a key the slider leaves to the browser.
 */
export function sliderDelta(key: string, shift: boolean): number | 'start' | 'end' | undefined {
  const arrow = shift ? SHIFT_SECONDS : GRID_SECONDS

  switch (key) {
    case 'ArrowLeft':
    case 'ArrowDown':
      return -arrow
    case 'ArrowRight':
    case 'ArrowUp':
      return arrow
    case 'PageDown':
      return -PAGE_SECONDS
    case 'PageUp':
      return PAGE_SECONDS
    case 'Home':
      return 'start'
    case 'End':
      return 'end'
    default:
      return undefined
  }
}

/** The slider's `max`: the chapter's length rounded up to the grid, so the far end is on it. */
export function sliderMax(length: number): number {
  return Math.ceil(Math.max(length, 0) / GRID_SECONDS) * GRID_SECONDS
}
