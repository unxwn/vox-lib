import { useSyncExternalStore } from 'react'

function noSubscription() {
  return () => {}
}

/**
 * False in the prerendered document and while it is being hydrated, true
 * after. For anything that must exist only once scripts run: the audio
 * element, and the attributes that make the header's «Пошук» link a
 * disclosure.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  )
}
