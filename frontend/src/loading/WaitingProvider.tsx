import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { StatusRegion } from '../components/StatusRegion'

type WaitingContext = {
  announceWaiting(text: string): void
  /** Clears the region only if it still says `text`, so a later wait is not cleared by an earlier. */
  clearWaiting(text: string): void
}

const Context = createContext<WaitingContext | null>(null)

/**
 * The one live region every wait speaks through (020 R3). It is always in the
 * document and only its words change, which is what makes a reader say them; it
 * stands in the root's `Layout`, which persists when the root's `HydrateFallback`
 * gives way to the page, so it is one node for the whole wait. It is the last child
 * before the scroll restoration, outside `main`, the banner, the footer and the
 * toasts, so the expanded player never makes it inert and a wait inside the
 * player is still heard. Sonner's own region says the toasts; a wait is not one.
 */
export function WaitingProvider({ children }: { children: ReactNode }) {
  const [text, setText] = useState('')

  const announceWaiting = useCallback((words: string) => setText(words), [])
  const clearWaiting = useCallback(
    (words: string) => setText((now) => (now === words ? '' : now)),
    [],
  )
  const value = useMemo(() => ({ announceWaiting, clearWaiting }), [announceWaiting, clearWaiting])

  return (
    <Context.Provider value={value}>
      {children}
      <div className="visually-hidden waiting-announcer">
        <StatusRegion tone="status">{text}</StatusRegion>
      </div>
    </Context.Provider>
  )
}

export function useWaitingAnnouncer(): WaitingContext {
  const value = useContext(Context)

  if (value === null) {
    throw new Error('useWaitingAnnouncer needs a WaitingProvider above it')
  }

  return value
}
