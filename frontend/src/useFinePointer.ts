import { useSyncExternalStore } from 'react'

const QUERY = '(hover: hover) and (pointer: fine)'

function subscribe(listener: () => void) {
  const query = window.matchMedia(QUERY)

  query.addEventListener('change', listener)

  return () => query.removeEventListener('change', listener)
}

/**
 * Whether the primary input can hover and point precisely: a mouse or a
 * trackpad. Asked of the media query and never of the user agent, so a touch
 * laptop follows whatever it is being used with. False while prerendering, so
 * the document has the touch layout, and the browser corrects it on hydration.
 */
export function useFinePointer(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  )
}
