import { useSyncExternalStore } from 'react'

/**
 * Where the device asks for no movement: reduced motion, forced colours and more
 * contrast, the three the constitution names for decoration (019 FR-001).
 *
 * The one question script asks about motion, and it must stay identical to the
 * off switch at the end of `styles/tokens.css`, which zeroes every duration, and
 * to the queries written in `styles/catalogue.css` (the arrival's still mark),
 * `styles/toast.css` and `styles/loading.css`.
 * Script that waited for an animation the stylesheet no longer runs would stall
 * (019 R2, R3).
 */
export const MOTION_OFF_QUERY =
  '(prefers-reduced-motion: reduce), (forced-colors: active), (prefers-contrast: more)'

/** False on the server and where `matchMedia` is missing: nothing moves before the browser has said so. */
export function motionAllowed(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    !window.matchMedia(MOTION_OFF_QUERY).matches
  )
}

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(MOTION_OFF_QUERY)

  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** `motionAllowed()`, followed live; false for the server's render. */
export function useMotionAllowed(): boolean {
  return useSyncExternalStore(subscribe, motionAllowed, () => false)
}

/**
 * True where a closed dialog can stay in the top layer for its exit, which is
 * what transitioning `overlay` does. Where it cannot, the closed dialog would
 * drop out of the top layer and be painted under the page, so it is not given
 * an exit at all (019 R5).
 */
export function topLayerExitSupported(): boolean {
  return typeof CSS !== 'undefined' && CSS.supports('overlay', 'auto')
}
