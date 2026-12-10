/**
 * The address that names a chapter on its book's page (016 R9). A fragment, so
 * it is part of an address a listener can copy and reopen, the browser resolves
 * it without scripts, and following it inside the site does not reload the
 * page's data. The position is the key the history stores, so it is the name.
 *
 * Pure, with no imports, so Node's type stripping runs its unit tests directly.
 */

/** The «Розділи» heading, where an entry whose chapter has gone leads. */
export const CHAPTERS_ANCHOR_ID = 'chapters'

/** A chapter's row: `chapter-3`. */
export function chapterAnchorId(position: number): string {
  return `chapter-${position}`
}

/** `/books/<slug>#chapter-3`, or `/books/<slug>#chapters` when there is no chapter to name. */
export function chapterHref(slug: string, position: number | null): string {
  const fragment = position === null ? CHAPTERS_ANCHOR_ID : chapterAnchorId(position)

  return `/books/${encodeURIComponent(slug)}#${fragment}`
}

/**
 * The state a link to a chapter carries (016 R10). A link to the address the page
 * is already at is a REPLACE navigation in React Router, and so is told apart
 * from an ordinary one only by this: arriving follows a link that carries it, on
 * PUSH or on REPLACE, and never a reload or a step back or forward.
 */
export const CHAPTER_ARRIVAL = { chapterArrival: true } as const

/** True for a location whose state is `CHAPTER_ARRIVAL`. */
export function isChapterArrival(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    (state as { chapterArrival?: unknown }).chapterArrival === true
  )
}

/**
 * Whether this navigation is a link followed inside the application: a PUSH, or
 * a REPLACE that carries `CHAPTER_ARRIVAL`, which is what a history entry's link
 * becomes when the page is already at its address (a second entry of the same
 * chapter, or the player's list beside a page that shows the hash). A first
 * load, back and forward are POP, and there the browser has already scrolled to
 * the fragment and moved its focus start, and taking focus would fight it.
 */
export function isArrival(navigationType: string, state: unknown): boolean {
  return navigationType === 'PUSH' || (navigationType === 'REPLACE' && isChapterArrival(state))
}

/** The position a hash names, `#chapter-3` giving 3, or null for anything else. */
export function chapterFromHash(hash: string): number | null {
  const found = /^#chapter-([1-9]\d*)$/.exec(hash)

  return found === null ? null : Number(found[1])
}
