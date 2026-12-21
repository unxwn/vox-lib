/**
 * Where the phone player's sheet rests (022). Pure, so `node --test` loads it
 * without React or a browser.
 *
 * The sheet has two resting places: «Плеєр», the full controls with the first
 * rows of the list under them, and «Список», the list to the bottom edge under a
 * compact head. Folding is a third place that is not kept: reaching the dismiss
 * area at the top of the scroll folds the view (`isFold`).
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
