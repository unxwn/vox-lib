import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefCallback,
  type RefObject,
} from 'react'
import { useMotionAllowed } from './motion'

/** The longest an exit is waited for, whatever its animations say: no exit token is near it. */
export const EXIT_FALLBACK_MS = 600

export type Presence = {
  /** Rendered: open, or leaving. */
  present: boolean
  /** Closed, and still painted for its exit. */
  leaving: boolean
}

/**
 * Keeps something rendered for its exit (019 R4).
 *
 * The things this feature animates out (a sheet, the drawer, the full player's
 * view, the closing message) are rendered only while open, so nothing in them
 * is counted or reached while shut. An exit needs them a moment longer, and
 * only that: `present` stays true while `leaving`, and the caller makes the
 * element `inert` while it is, because focus, the page's `inert` and what a
 * screen reader reads change at the press and never wait for a picture to end
 * (019 FR-002, FR-003).
 *
 * What it waits for is the element's own animations, `getAnimations()` with
 * `effect.target === element`, which includes its `::backdrop`, and not
 * `transitionend` or `animationend`: those fire once per property and not at all
 * when an animation is cancelled or nothing moves, so one missed leaves the
 * element mounted for ever. `Animation.finished` settles for every way an
 * animation can end, and there are none to wait for when motion is off or the
 * stylesheet gives the element no exit, which unmounts it in the same render.
 * `EXIT_FALLBACK_MS` unmounts it anyway when a promise never settles (a
 * background tab may not run animations).
 *
 * `open` turning true while leaving ends the wait: the effect's cleanup is the
 * generation counter, so a settlement that arrives late is ignored, and the CSS
 * turns the transition back from where it is (019 FR-008).
 */
export function usePresence(open: boolean, element: RefObject<HTMLElement | null>): Presence {
  const allowed = useMotionAllowed()
  const [present, setPresent] = useState(open)
  const [leaving, setLeaving] = useState(false)

  // Adjusted while rendering and not in an effect: with motion off the element
  // is gone in the very render that closed it, no timer in between.
  if (open && !present) {
    setPresent(true)
  }

  if (open && leaving) {
    setLeaving(false)
  }

  if (!open && present && !leaving) {
    if (allowed) {
      setLeaving(true)
    } else {
      setPresent(false)
    }
  }

  useLayoutEffect(() => {
    if (!leaving) {
      return
    }

    let current = true
    const node = element.current

    const finish = () => {
      if (current) {
        setLeaving(false)
        setPresent(false)
      }
    }

    // After the commit that closed it, so the styles for its exit have been
    // applied and `getAnimations` finds the transitions they start.
    const running =
      node === null
        ? []
        : node
            .getAnimations({ subtree: true })
            .filter(
              (animation) =>
                animation.effect instanceof KeyframeEffect && animation.effect.target === node,
            )

    if (running.length === 0) {
      finish()
      return
    }

    const timer = window.setTimeout(finish, EXIT_FALLBACK_MS)

    void Promise.allSettled(running.map((animation) => animation.finished)).then(finish)

    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [leaving, element])

  return { present, leaving }
}

type LeavingValue = {
  leaving: boolean
  /** Attach to the element whose own animations the exit waits for. */
  exitRef: RefCallback<HTMLElement>
}

const noop: RefCallback<HTMLElement> = () => {}

const LeavingContext = createContext<LeavingValue>({ leaving: false, exitRef: noop })

/**
 * What `<Leaving>` tells the element it renders. Outside one it says "not
 * leaving" and ignores the ref, so a sheet rendered the old way, with `{open &&
 * ...}`, still works: it unmounts at once and has no exit.
 */
export function useLeaving(): LeavingValue {
  return useContext(LeavingContext)
}

/**
 * Renders its children while `open` and, with motion on, for the length of their
 * exit after it. The child that draws the element (a `PlayerSheet`, the
 * `NavDrawer`) reads `useLeaving()`, attaches `exitRef`, and on `leaving` closes
 * itself, becomes `inert` and gives focus back at once.
 */
export function Leaving({ open, children }: { open: boolean; children: ReactNode }) {
  const element = useRef<HTMLElement | null>(null)
  const exitRef = useCallback<RefCallback<HTMLElement>>((node) => {
    element.current = node
  }, [])
  const { present, leaving } = usePresence(open, element)
  const value = useMemo(() => ({ leaving, exitRef }), [leaving, exitRef])

  return present ? <LeavingContext value={value}>{children}</LeavingContext> : null
}
