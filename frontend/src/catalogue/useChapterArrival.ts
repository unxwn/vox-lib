import { useEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { CHAPTERS_ANCHOR_ID, chapterAnchorId, chapterFromHash } from './chapterAnchor'

/**
 * What a book page's address points at (016 R9): a chapter's row for
 * `#chapter-3`, the «Розділи» heading for exactly `#chapters`, nothing for any
 * other hash or for a chapter the page does not have.
 */
export function arrivalTarget(hash: string): HTMLElement | null {
  const position = chapterFromHash(hash)

  if (position !== null) {
    return document.getElementById(chapterAnchorId(position))
  }

  return hash === `#${CHAPTERS_ANCHOR_ID}` ? document.getElementById(CHAPTERS_ANCHOR_ID) : null
}

/**
 * Arriving at a chapter by a link inside the site (016 R10): focus goes to the
 * row or heading the address names, and it is scrolled to the middle of the
 * window, which keeps it clear of the player's bar. Instant, in every motion
 * preference.
 *
 * Keyed on the navigation and not on the book, because a link from the book
 * page's own history section changes only the hash, leaving the page mounted.
 * Only on PUSH, which is a link followed inside the application: a first load,
 * back and forward are POP, and there the browser has already scrolled to the
 * fragment and moved its focus start, and taking focus would fight it.
 */
export function useChapterArrival(): void {
  const { hash, key } = useLocation()
  const navigationType = useNavigationType()

  useEffect(() => {
    if (navigationType !== 'PUSH') {
      return
    }

    const target = arrivalTarget(hash)

    if (target === null) {
      return
    }

    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'center' })
    // Only a new navigation arrives; the hash is read as it was when it happened.
  }, [key])
}
