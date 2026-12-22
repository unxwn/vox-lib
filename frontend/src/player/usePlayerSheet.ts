import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react'
import { motionAllowed } from '../motion/motion'
import { detentAt, isFold, SHEET_QUERY, willFold, type Detent } from './sheetPosition'

/**
 * The phone player as a sheet (022): the expanded view's own scroller snaps between a
 * dismiss area, «Плеєр» and «Список», and this hook only reads where it rests. The
 * phone does the following of the finger, the fling and the settling (R3); nothing
 * here moves the view, so nothing is written as a style on it.
 *
 * The positions are read from the layout and never from CSS values: «Плеєр» is the
 * sheet's `offsetTop` (the dismiss area's height, 0 where there is none) and «Список»
 * is the end of the scroll range. Reaching the dismiss area folds the player by the
 * same `collapse()` «Згорнути» calls, so focus, `inert`, the bar's return and 019's exit
 * are those of «Згорнути» and begin from where the finger let go. It does not wait for the
 * scroll to get there: once the finger is up and the scroll is certain to end at the top
 * (`willFold`), the fold starts, with the rest of the scroll still to run.
 *
 * Only in the band (`SHEET_QUERY`); outside it `inBand` is false, the resting place is
 * «Плеєр» and nothing here listens.
 */

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(SHEET_QUERY)

  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export function usePlayerSheet({
  scroller,
  active,
  onCollapse,
  onChange,
}: {
  /** `.player__scroller`. */
  scroller: RefObject<HTMLElement | null>
  /** A book is loaded and the view is expanded. */
  active: boolean
  /** `Player`'s `collapse()`. */
  onCollapse: () => void
  /** Called before the resting place changes, while what is about to go `inert` still has focus. */
  onChange?: (next: Detent, previous: Detent) => void
}): {
  inBand: boolean
  detent: Detent
  moveTo: (detent: Detent) => void
} {
  const inBand = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(SHEET_QUERY).matches,
    () => false,
  )
  const [detent, setDetent] = useState<Detent>('player')
  // «Плеєр» again in the render that opens the view (or brings it into the band), not in an
  // effect after it: the controls are `inert` at «Список», and the opening's focus and
  // scrolling run in its first commit.
  const [inSheet, setPlacedIn] = useState(active && inBand)

  if (inSheet !== (active && inBand)) {
    setPlacedIn(active && inBand)

    if (active && inBand) {
      setDetent('player')
    }
  }

  // The latest callbacks and place, read by the listeners, so a render in the middle of a drag
  // does not tear them down.
  const collapse = useRef(onCollapse)
  const changed = useRef(onChange)
  const at = useRef<Detent>('player')
  // Whether the opening has put the scroller at «Плеєр»: its own 0 before that is not a fold.
  const placed = useRef(false)
  const folded = useRef(false)
  // Whether a finger is on the scroller, and the last scroll step: a release is read from these.
  const touching = useRef(0)
  const travel = useRef(0)
  const last = useRef(0)
  // Where a `moveTo` glides to, while it does: the midpoint rule waits until it has got there.
  const target = useRef<number | null>(null)

  useEffect(() => {
    collapse.current = onCollapse
    changed.current = onChange
  }, [onCollapse, onChange])

  const positions = useCallback(() => {
    const element = scroller.current
    const sheet = element?.querySelector<HTMLElement>('.player__sheet')

    if (!element || !sheet) {
      return null
    }

    return {
      element,
      sheetTop: sheet.offsetTop,
      listTop: element.scrollHeight - element.clientHeight,
    }
  }, [scroller])

  function settle(next: Detent) {
    if (next === at.current) {
      return
    }

    changed.current?.(next, at.current)
    at.current = next
    setDetent(next)
  }

  // On opening, before the first paint, so the dismiss area is never seen.
  useLayoutEffect(() => {
    const place = active && inBand ? positions() : null

    if (place === null) {
      return
    }

    place.element.scrollTop = place.sheetTop
    at.current = 'player'
    placed.current = true
    last.current = place.sheetTop
    travel.current = 0

    return () => {
      placed.current = false
      folded.current = false
      touching.current = 0
      target.current = null
    }
  }, [active, inBand, positions])

  useEffect(() => {
    const place = active && inBand ? positions() : null

    if (place === null) {
      return
    }

    const { element } = place

    function read(canFold: boolean) {
      const now = positions()

      if (now === null) {
        return
      }

      const top = element.scrollTop

      // A finger still down can change its mind: only the top itself is a fold then.
      if (
        canFold &&
        !folded.current &&
        (isFold(top, now.sheetTop, placed.current) ||
          (touching.current === 0 && willFold(top, now.sheetTop, placed.current, travel.current)))
      ) {
        folded.current = true
        collapse.current()
        return
      }

      if (target.current !== null) {
        if (Math.abs(element.scrollTop - target.current) > 1) {
          return
        }

        target.current = null
      }

      if (!folded.current) {
        settle(detentAt(element.scrollTop, now.sheetTop, now.listTop))
      }
    }

    const onScroll = () => {
      const top = element.scrollTop

      if (top !== last.current) {
        travel.current = top - last.current
        last.current = top
      }

      read(true)
    }
    const onTouchStart = (event: TouchEvent) => {
      touching.current = event.touches.length
    }
    const onTouchEnd = (event: TouchEvent) => {
      touching.current = event.touches.length

      if (touching.current === 0) {
        read(true)
      }
    }
    // A rotation or the browser's bars: read again where it rests, never fold from it.
    const onResize = () => read(false)
    const stopWaiting = () => {
      target.current = null
    }

    element.addEventListener('scroll', onScroll, { passive: true })
    element.addEventListener('touchstart', onTouchStart, { passive: true })
    element.addEventListener('touchend', onTouchEnd, { passive: true })
    element.addEventListener('touchcancel', onTouchEnd, { passive: true })
    element.addEventListener('pointerdown', stopWaiting, { passive: true })
    element.addEventListener('wheel', stopWaiting, { passive: true })
    element.addEventListener('keydown', stopWaiting, { passive: true })
    window.addEventListener('resize', onResize)

    return () => {
      element.removeEventListener('scroll', onScroll)
      element.removeEventListener('touchstart', onTouchStart)
      element.removeEventListener('touchend', onTouchEnd)
      element.removeEventListener('touchcancel', onTouchEnd)
      element.removeEventListener('pointerdown', stopWaiting)
      element.removeEventListener('wheel', stopWaiting)
      element.removeEventListener('keydown', stopWaiting)
      window.removeEventListener('resize', onResize)
    }
    // `settle` reads refs and the state setter only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [active, inBand, positions])

  function moveTo(next: Detent) {
    const now = inBand ? positions() : null

    if (now === null) {
      return
    }

    const top = next === 'list' ? now.listTop : now.sheetTop

    settle(next)
    // Already there: no scroll will come to end the wait.
    target.current = Math.abs(now.element.scrollTop - top) > 1 ? top : null
    now.element.scrollTo({ top, behavior: motionAllowed() ? 'smooth' : 'instant' })
  }

  return { inBand, detent: inBand ? detent : 'player', moveTo }
}
