/**
 * Where the phone player's sheet rests (022). Pure, so `node --test` loads it
 * without React or a browser.
 *
 * The sheet has two resting places: «Плеєр», the full controls with the first
 * rows of the list under them, and «Список», the list to the bottom edge under a
 * compact head. Folding is a third place that is not kept: reaching the dismiss
 * area at the top of the scroll folds the view (`isFold`), or letting go where the
 * scroll is certain to get there (`willFold`).
 */
export type Detent = 'player' | 'list'

/** The one-column, full-screen player: 018's phone layout band. */
export const SHEET_QUERY = '(max-width: 59.99em) and (min-height: 30.01em)'

/**
 * The resting place a scroll position belongs to: «Список» at or past the middle
 * of the two places, «Плеєр» before it.
 */
export function detentAt(scrollTop: number, sheetTop: number, listTop: number): Detent {
  return scrollTop >= (sheetTop + listTop) / 2 ? 'list' : 'player'
}

/**
 * Whether the scroll has reached the dismiss area, which is the fold. Never before
 * the sheet has been placed at «Плеєр» (the scroller's own 0 on opening is not a
 * fold), and never without a dismiss area (`sheetTop` 0: a mouse, no gesture).
 * The one pixel is the scroll's rounding at the edge.
 */
export function isFold(scrollTop: number, sheetTop: number, placed: boolean): boolean {
  return placed && sheetTop > 0 && scrollTop <= 1
}

/**
 * Whether a scroll the finger has let go of will end at the dismiss area, so the fold
 * need not wait for the snap and the momentum to get there (a screen of scroll, slow on
 * iOS). Mandatory snapping settles on the nearer place, or carries on the way the scroll
 * was going: before the middle of the dismiss area and the sheet, and not heading back
 * toward the sheet (`travel`, the last scroll step, positive downward the page), it lands
 * at the top. Above the middle the listener's pull is given up and the sheet settles
 * back, and a fling from «Список» stops at «Плеєр», which this never reaches.
 */
export function willFold(
  scrollTop: number,
  sheetTop: number,
  placed: boolean,
  travel: number,
): boolean {
  return placed && sheetTop > 0 && scrollTop < sheetTop / 2 && travel <= 0
}
