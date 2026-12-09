import { clockTime } from '../player/timeInWords.ts'
import type { Place } from './places.ts'

/**
 * The way back after a jump: 012 research R2 and data-model.md "Way back state
 * transitions". One value and pure transitions, so the rules are tested without
 * a player; `PlayerProvider` holds the value and feeds it.
 *
 * One level only: the place just before the latest jump, and after it is used
 * the place just left (the way forward). Older places are the history's.
 *
 * Pure, with no React, so Node's type stripping runs its unit tests directly.
 */

export type WayBack =
  | { kind: 'none' }
  | {
      kind: 'offered'
      /** Which way the glyph points: back to a place left, forward to one just came from. */
      direction: 'back' | 'forward'
      /** The place pressing it returns to. */
      target: Place
      /** The place playback is at, or was sent to, by the move that offered it. */
      from: Place
      /** How long audio has actually played since the offer was made. */
      heardMs: number
    }

export const WAY_BACK_NONE: WayBack = { kind: 'none' }

/** After this much playing from the new place the offer goes, quietly (spec US1 scenario 4). */
export const HEARD_LIMIT_MS = 60_000

/**
 * The most one step of hearing adds. A throttled tab that wakes late reports a
 * long gap between two `timeupdate` events, and that gap was not listening.
 */
export const HEARD_STEP_CAP_MS = 2_000

/** A jump from `from` to `to`, whatever was offered before: the newest jump wins. */
export function jumped(_state: WayBack, from: Place, to: Place): WayBack {
  return { kind: 'offered', direction: 'back', target: from, from: to, heardMs: 0 }
}

/**
 * The offer was taken, and the player has moved to its target. What is
 * offered now is the opposite way, to the place just left (FR-001: the place
 * being left, which is the note's moment when pressed at once).
 */
export function used(state: WayBack, placeLeft: Place): WayBack {
  if (state.kind === 'none') {
    return state
  }

  return {
    kind: 'offered',
    direction: state.direction === 'back' ? 'forward' : 'back',
    target: placeLeft,
    from: state.target,
    heardMs: 0,
  }
}

/** Audio played for `deltaMs` more. Not played, or negative, adds nothing. */
export function heard(state: WayBack, deltaMs: number): WayBack {
  if (state.kind === 'none') {
    return state
  }

  const heardMs = state.heardMs + Math.min(Math.max(deltaMs, 0), HEARD_STEP_CAP_MS)

  return heardMs >= HEARD_LIMIT_MS ? WAY_BACK_NONE : { ...state, heardMs }
}

/** Book changed, signed out, or the player cleared. */
export function cleared(): WayBack {
  return WAY_BACK_NONE
}

/**
 * What the control says, and so what it is named: «Повернутися до 27:10, розділ
 * 4», or without the chapter when the target is in the one already playing.
 * `numberOf` is a chapter's number in the book, the one «Розділ 2 з 8» uses.
 */
export function wayBackText(
  target: Place,
  currentChapterPosition: number,
  numberOf: (chapterPosition: number) => number,
): string {
  const time = `Повернутися до ${clockTime(target.offsetSeconds)}`

  return target.chapterPosition === currentChapterPosition
    ? time
    : `${time}, розділ ${numberOf(target.chapterPosition)}`
}

/** The same, as the polite announcement says it: «Можна повернутися до 27:10, розділ 4.» */
export function offerSentence(
  target: Place,
  currentChapterPosition: number,
  numberOf: (chapterPosition: number) => number,
): string {
  const text = wayBackText(target, currentChapterPosition, numberOf)

  return `Можна ${text.charAt(0).toLowerCase()}${text.slice(1)}.`
}
