/**
 * A place in a book, and what counts as moving away from one: 012 research R1.
 *
 * Pure, with no React and no imports, so Node's type stripping runs its unit
 * tests directly.
 */

/** A chapter by its position in the book, and a whole second in it. */
export type Place = { chapterPosition: number; offsetSeconds: number }

/**
 * How far from the place playback was a move within a chapter has to land to
 * be a jump. The spec's scrub boundary: nearer than this is the listener
 * finding their feet, and a way back to almost the same place would be noise.
 */
export const JUMP_THRESHOLD_SECONDS = 30

/** What made a jump, as the history will record it. */
export type JumpCause = 'note' | 'chapter' | 'slider' | 'history' | 'back' | 'forward'

/** Another chapter at any offset, or the same one more than the threshold away. */
export function isJump(from: Place, to: Place): boolean {
  return (
    from.chapterPosition !== to.chapterPosition ||
    Math.abs(from.offsetSeconds - to.offsetSeconds) > JUMP_THRESHOLD_SECONDS
  )
}

/** The same chapter and no further apart than the tolerance. */
export function samePlace(a: Place, b: Place, toleranceSeconds: number): boolean {
  return (
    a.chapterPosition === b.chapterPosition &&
    Math.abs(a.offsetSeconds - b.offsetSeconds) <= toleranceSeconds
  )
}
