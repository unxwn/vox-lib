import { useEffect, useRef, type RefObject } from 'react'

/**
 * A downward swipe that folds the expanded view into the bar (018 round 2,
 * T057), for a finger on a phone. The buttons are the way for everyone else: the
 * gesture is a convenience and announces nothing.
 *
 * Pointer events with `pointerType === 'touch'` only, no library. It starts only
 * in the view's top area, on the cover, the heading, the byline and «Згорнути»,
 * which `player.css` gives `touch-action: none` so the browser leaves the drag to
 * us; a drag that starts in the chapter list, on a slider, in a sheet or in any
 * other scroller is not ours and is never looked at, so those still scroll.
 *
 * The view itself follows the finger with a `transform`, set here and not in React
 * (it changes every frame). It is on `.player__view` and never on `.player`: a
 * transform on the region would make it the containing block of the fixed view.
 * Let go past a quarter of the view's height, or going down faster than half a
 * pixel a millisecond, it folds as «Згорнути» does; otherwise it springs back.
 * Under `prefers-reduced-motion: reduce` it does not follow and does not spring:
 * a swipe that would fold it folds it at once.
 */

/** What starts a swipe: the view's top area. */
const START = '.player__collapse, .player__art, .player__heading, .player__byline'
/** Past this share of the view's height a let-go folds it. */
const DISTANCE = 0.25
/** Past this speed, in pixels a millisecond, a let-go folds it, however short. */
const SPEED = 0.5
/** How far the finger moves before it is a swipe and not a tap. */
const SLOP = 8
/** The window the speed is read over, in milliseconds. */
const WINDOW = 100
/** Only below the two-column layout, and not where the view is in the page's flow. */
const TOUCH_LAYOUT = '(max-width: 59.99em) and (min-height: 30.01em)'

type Sample = { time: number; y: number }

export function useSwipeToCollapse(
  view: RefObject<HTMLElement | null>,
  scroller: RefObject<HTMLElement | null>,
  active: boolean,
  onCollapse: () => void,
) {
  // The latest callback, read when a swipe ends, so a render in the middle of a drag does
  // not tear the listeners down and drop the finger's place.
  const collapse = useRef(onCollapse)

  useEffect(() => {
    collapse.current = onCollapse
  }, [onCollapse])

  useEffect(() => {
    const element = view.current

    if (!active || element === null) {
      return
    }

    let pointer: number | null = null
    let startY = 0
    let moved = 0
    let swiping = false
    let samples: Sample[] = []
    const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const reset = () => {
      pointer = null
      swiping = false
      samples = []
    }

    const settle = () => {
      element.style.transition = 'none'
      element.style.transform = ''
    }

    const onDown = (event: PointerEvent) => {
      if (
        event.pointerType !== 'touch' ||
        pointer !== null ||
        !window.matchMedia(TOUCH_LAYOUT).matches ||
        !(event.target instanceof Element) ||
        event.target.closest(START) === null ||
        event.target.closest('dialog') !== null ||
        (scroller.current?.scrollTop ?? 0) > 0
      ) {
        return
      }

      pointer = event.pointerId
      startY = event.clientY
      moved = 0
      samples = [{ time: event.timeStamp, y: event.clientY }]
      element.style.transition = 'none'
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointer) {
        return
      }

      moved = Math.max(0, event.clientY - startY)
      samples.push({ time: event.timeStamp, y: event.clientY })

      if (!swiping && moved > SLOP) {
        swiping = true

        try {
          element.setPointerCapture(event.pointerId)
        } catch {
          // A pointer that is already gone: the let-go below still decides.
        }
      }

      if (swiping && !reduced()) {
        element.style.transform = `translateY(${moved}px)`
      }
    }

    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pointer) {
        return
      }

      const wasSwiping = swiping
      const last = samples[samples.length - 1]
      const first = samples.find((sample) => last.time - sample.time <= WINDOW) ?? last
      const speed = last.time > first.time ? (last.y - first.y) / (last.time - first.time) : 0
      const far = moved >= element.getBoundingClientRect().height * DISTANCE

      reset()

      if (!wasSwiping) {
        return
      }

      if (far || speed > SPEED) {
        settle()
        collapse.current()
        return
      }

      if (reduced()) {
        settle()
        return
      }

      // Back to where it was: a spring, and then nothing left on the element.
      element.style.transition = 'transform 200ms ease-out'
      element.style.transform = 'translateY(0)'
      window.setTimeout(settle, 220)
    }

    const onCancel = (event: PointerEvent) => {
      if (event.pointerId !== pointer) {
        return
      }

      reset()
      settle()
    }

    element.addEventListener('pointerdown', onDown)
    element.addEventListener('pointermove', onMove)
    element.addEventListener('pointerup', onUp)
    element.addEventListener('pointercancel', onCancel)

    return () => {
      element.removeEventListener('pointerdown', onDown)
      element.removeEventListener('pointermove', onMove)
      element.removeEventListener('pointerup', onUp)
      element.removeEventListener('pointercancel', onCancel)
      reset()
      settle()
    }
  }, [view, scroller, active])
}
