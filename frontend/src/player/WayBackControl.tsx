import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { WayBackIcon } from '../components/icons'
import { Separated } from '../components/Separated'
import { usePlayer, useWayBack } from './usePlayer'

/**
 * The way back, or the way forward once it has been used (012 contracts/ui.md
 * section 1): one native button that returns to the place the last jump left,
 * named by its visible text and nothing else, so the name is the drawn text by
 * construction. Rendered by `Player` right after the play button, in the bar
 * while the view is closed and in the view while it is open, so it is one Tab
 * from play wherever it is and exists once on the page.
 *
 * Nothing here takes focus on its own. Pressing it leaves focus on it, because
 * it is the same element, now going the other way. When the offer goes while it
 * has focus (the minute passed), focus moves to `fallback`, the play button of
 * the same region: the button is removed, and a focus left on nothing would
 * send the next Tab back to the top of the page. Whether it had focus is read
 * as its ref detaches, which is before React removes it from the document.
 */
export function WayBackControl({ fallback }: { fallback: RefObject<HTMLButtonElement | null> }) {
  const { takeWayBack, state } = usePlayer()
  const offer = useWayBack()
  const hadFocus = useRef(false)

  // One function for the life of the button: a new one on every render would
  // detach the ref on each, and look like the button going away.
  const watch = useCallback((element: HTMLButtonElement) => {
    return () => {
      if (document.activeElement === element) {
        hadFocus.current = true
      }
    }
  }, [])

  useEffect(() => {
    if (hadFocus.current) {
      hadFocus.current = false
      fallback.current?.focus()
    }
  })

  if (offer === null) {
    return null
  }

  return (
    <button
      ref={watch}
      type="button"
      className="way-back"
      data-direction={offer.direction}
      onClick={takeWayBack}
    >
      <WayBackIcon size={20} direction={offer.direction} className="way-back__icon" />
      <Separated pieces={offer.pieces} book={state.book ?? undefined} />
    </button>
  )
}
