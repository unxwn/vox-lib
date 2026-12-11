import { useEffect, useRef, type RefObject } from 'react'
import { motionAllowed } from '../motion/motion'

/**
 * A downward swipe that folds the expanded view into the bar (018 round 2,
 * T057), for a finger on a phone. The buttons are the way for everyone else: the
 * gesture is a convenience and announces nothing.
 *
 * Pointer events with `pointerType === 'touch'` only, no library. It starts only
 * in the view's top area, on the cover, the heading, the byline and «Згорнути»,
 * which `player.css` gives `touch-action: pan-down pinch-zoom` while the view is at
 * its top, so a finger moving down is left to us and the browser keeps the pinch and
 * the scroll up (018 review T066); once the view is scrolled (`data-scrolled`, kept
 * here) they are ordinary again and can scroll it back. A drag that starts in the
 * chapter list, on a slider, in a sheet or in any other scroller is not ours and is
 * never looked at, so those still scroll. A second finger ends the swipe.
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
/** The spring's length: `--duration-panel`, which the off switch zeroes (019). */
const SPRING_MS = 200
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
    let spring: number | null = null
    // The one off switch of 019 (reduced motion, forced colours, more contrast), not reduced motion alone.
    const reduced = () => !motionAllowed()

    const reset = () => {
      pointer = null
      swiping = false
      samples = []
    }

    // Nothing is left on the element, so a transition the view has of its own (019) is
    // not cancelled by what a swipe once wrote.
    const settle = () => {
      if (spring !== null) {
        window.clearTimeout(spring)
        spring = null
      }

      element.style.transition = ''
      element.style.transform = ''
    }

    const scrolled = () => {
      const top = scroller.current?.scrollTop ?? 0

      element.toggleAttribute('data-scrolled', top > 0)
    }

    const onDown = (event: PointerEvent) => {
      // A second finger is a pinch or a different gesture: the swipe is over.
      if (event.pointerType === 'touch' && pointer !== null && event.pointerId !== pointer) {
        reset()
        settle()
        return
      }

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

      // A second drag within the spring's 220ms takes over from where the view is.
      if (spring !== null) {
        window.clearTimeout(spring)
        spring = null
      }
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pointer) {
        return
      }

      moved = Math.max(0, event.clientY - startY)
      samples.push({ time: event.timeStamp, y: event.clientY })

      if (!swiping && moved > SLOP) {
        swiping = true
        element.style.transition = 'none'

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
      // The motion set's own panel timing (019), so the spring is one of its motions.
      element.style.transition = 'transform var(--duration-panel) var(--ease-enter)'
      element.style.transform = 'translateY(0)'
      spring = window.setTimeout(settle, SPRING_MS + 20)
    }

    const onCancel = (event: PointerEvent) => {
      if (event.pointerId !== pointer) {
        return
      }

      reset()
      settle()
    }

    scrolled()
    scroller.current?.addEventListener('scroll', scrolled, { passive: true })
    element.addEventListener('pointerdown', onDown)
    element.addEventListener('pointermove', onMove)
    element.addEventListener('pointerup', onUp)
    element.addEventListener('pointercancel', onCancel)

    return () => {
      scroller.current?.removeEventListener('scroll', scrolled)
      element.removeEventListener('pointerdown', onDown)
      element.removeEventListener('pointermove', onMove)
      element.removeEventListener('pointerup', onUp)
      element.removeEventListener('pointercancel', onCancel)
      reset()
      settle()
      element.removeAttribute('data-scrolled')
    }
  }, [view, scroller, active])
}
