import { useCallback, useEffect, useRef, useState } from 'react'
import { useHydrated } from '../useHydrated'

export type Reveal = 'waiting' | 'shown' | undefined

/**
 * Whether a picture may fade in, and when it has (020 R9). An element that was in
 * the prerendered document mounts during hydration and is never hidden, so a page
 * without scripts, and the first paint, show every cover as it arrives. One
 * mounted afterwards, by a link followed inside the site, waits as `waiting`
 * (transparent, over the frame's plate) and becomes `shown` when the image has
 * loaded, which the stylesheet turns into a fade.
 *
 * The decision is made once, at mount, from `useHydrated`: it is false for the
 * whole hydration pass and true for anything rendered after it.
 */
export function useReveal() {
  const fades = useRef(useHydrated()).current
  const [shown, setShown] = useState(false)

  // A cached image is complete by the time it is attached, and never fires `load` for us.
  const ref = useCallback((image: HTMLImageElement | null) => {
    if (image !== null && image.complete && image.naturalWidth > 0) {
      setShown(true)
    }
  }, [])

  const onLoad = useCallback(() => setShown(true), [])
  const reveal: Reveal = fades ? (shown ? 'shown' : 'waiting') : undefined

  return { ref, reveal, onLoad }
}

/**
 * The same for a blurred fill that is a CSS background and cannot report a load:
 * the smallest source is fetched by an `Image` of its own, and the fill is
 * `waiting` until it has arrived. A failure leaves it `waiting`, so the frame's
 * plate stays (020 R9).
 */
export function useFillReveal(url: string | undefined): Reveal {
  const fades = useRef(useHydrated()).current
  const [loaded, setLoaded] = useState<string | null>(null)

  useEffect(() => {
    if (!fades || url === undefined) {
      return
    }

    const image = new Image()

    image.onload = () => setLoaded(url)
    image.src = url

    return () => {
      image.onload = null
    }
  }, [fades, url])

  return fades && url !== undefined ? (loaded === url ? 'shown' : 'waiting') : undefined
}
