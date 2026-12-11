import { useEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { motionAllowed } from '../motion/motion'
import { useHydrated } from '../useHydrated'
import { CHAPTERS_ANCHOR_ID, chapterAnchorId, chapterFromHash, isArrival } from './chapterAnchor'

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
 * Runs the arrival's light once on a row. A light that has finished is gone from
 * `getAnimations()`, so it is not rewound: the animation is taken off the row and
 * put back, which starts a new one, paused as the stylesheet declares it, and
 * that one is played.
 */
function playLight(target: HTMLElement): void {
  target.style.animationName = 'none'
  void target.offsetWidth
  target.style.animationName = ''

  for (const animation of target.getAnimations()) {
    if ((animation as CSSAnimation).animationName === 'chapter-arrival') {
      animation.currentTime = 0
      animation.play()
    }
  }
}

/** How long the end of a glide is waited for before the light starts anyway. */
const SCROLL_END_FALLBACK_MS = 1000

/**
 * Arriving at a chapter by a link inside the site (016 R10): focus goes to the
 * row or heading the address names, and it is scrolled to the middle of the
 * window, which keeps it clear of the player's bar. Focus is at once, in every
 * motion preference; with motion allowed the scroll glides and, once the row has
 * stopped, the arrival's light passes over it (019 FR-019, FR-020, R11). With
 * motion off the scroll jumps and 016's still mark is all there is.
 *
 * The glide starts earlier than this hook: React Router scrolls a hash target
 * into view itself, instantly, in a layout effect, so `HistoryList` sets an
 * inline `scroll-behavior: smooth` for that one navigation, and it is cleared
 * here, whatever happens next, so ordinary page changes still start at the top
 * at once and the document's `scroll-behavior` is never left `smooth`.
 *
 * Keyed on the navigation and not on the book, because a link from the book
 * page's own history section changes only the hash, leaving the page mounted.
 * Acts on every press of such a link (`isArrival`), including one to the
 * address the page is already at, and plays the light again each time.
 */
export function useChapterArrival(): void {
  const { hash, key, state } = useLocation()
  const navigationType = useNavigationType()
  const hydrated = useHydrated()
  // True only for a page the browser loaded, which hydrates from a render that was not hydrated.
  const loaded = useRef(!hydrated)

  // A chapter's address opened directly or reloaded (016 FR-018, FR-019): the
  // browser has already scrolled there and moved its focus start, so the light
  // alone plays, once, with no glide and no focus change. The row's class comes
  // with the first hydrated render, so this waits for it.
  useEffect(() => {
    if (!hydrated || !loaded.current || !motionAllowed()) {
      return
    }

    const target = arrivalTarget(hash)

    if (target !== null) {
      playLight(target)
    }
    // Once, when the page becomes hydrated; the hash is the one the page was opened at.
  }, [hydrated])

  useEffect(() => {
    const root = document.documentElement

    if (!isArrival(navigationType, state)) {
      return
    }

    const target = arrivalTarget(hash)

    if (target === null) {
      root.style.scrollBehavior = ''
      return
    }

    target.focus({ preventScroll: true })

    const allowed = motionAllowed()
    const box = target.getBoundingClientRect()
    const centred = Math.abs(box.top + box.height / 2 - window.innerHeight / 2) < 2

    target.scrollIntoView({ block: 'center', behavior: allowed ? 'smooth' : 'auto' })
    root.style.scrollBehavior = ''

    if (!allowed) {
      return
    }

    // The light starts when the row has stopped moving: at the end of the scroll,
    // or after a second, or at once when there was nothing to scroll.
    const play = () => playLight(target)

    if (centred) {
      play()
      return
    }

    let timer = 0
    const stop = () => {
      window.removeEventListener('scrollend', onEnd)
      window.clearTimeout(timer)
    }
    const onEnd = () => {
      stop()
      play()
    }

    window.addEventListener('scrollend', onEnd, { once: true })
    timer = window.setTimeout(onEnd, SCROLL_END_FALLBACK_MS)

    return stop
    // Only a new navigation arrives; the hash is read as it was when it happened.
  }, [key])
}
