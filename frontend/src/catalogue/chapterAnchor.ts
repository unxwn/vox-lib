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

/** The position a hash names, `#chapter-3` giving 3, or null for anything else. */
export function chapterFromHash(hash: string): number | null {
  const found = /^#chapter-([1-9]\d*)$/.exec(hash)

  return found === null ? null : Number(found[1])
}
