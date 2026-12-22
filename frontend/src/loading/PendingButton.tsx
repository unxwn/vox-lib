import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { IDLE, begin, end, nextChangeAt, tick, type WaitClock, WAIT_THRESHOLD_MS } from './waiting'

type PendingButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  /** True from the press until the answer is handled. */
  pending: boolean
  /** The pending face is drawn: the work has taken longer than the threshold. */
  shown: boolean
  /** The words of the action in progress, drawn as generated content. */
  pendingLabel: string
  /** The label, which is also the accessible name and never changes. */
  children: string
  /**
   * A fuller accessible name for a button that stands among others like it, such as «Прибрати»
   * on every card (023). It has to begin with the label, so the visible words are in it
   * (`label-content-name-mismatch`), and it never changes either.
   */
  name?: string
  /** A decorative mark before the label, drawn inside the label's own cell. */
  icon?: ReactNode
  ref?: Ref<HTMLButtonElement>
}

function refuse(event: MouseEvent) {
  event.preventDefault()
  event.stopPropagation()
}

/**
 * A button that shows its work without becoming another button (020 R10).
 *
 * The name is the label, always: an `aria-label` that does not move, so a reader
 * hears the pending words once, from the status region the form already has, and
 * never a renamed button. It is `aria-disabled` while pending and never
 * `disabled`, because Chromium drops focus from a focused button that becomes
 * disabled, and a disabled button leaves the tab ring. A press while pending is
 * refused here, and Enter in a field of the form, which presses this button, is
 * refused with it.
 *
 * The words are generated content (`data-pending-label` through `::after`), so the
 * button is as wide as the longer of its label and its words from the first paint,
 * and axe's `label-content-name-mismatch`, which compares the name with every
 * visible text node, sees only the label.
 */
export function PendingButton({
  pending,
  shown,
  pendingLabel,
  children,
  name,
  icon,
  className,
  onClick,
  ...rest
}: PendingButtonProps) {
  return (
    <button
      {...rest}
      className={className === undefined ? 'pending-button' : `${className} pending-button`}
      aria-label={name ?? children}
      aria-disabled={pending || undefined}
      data-pending={shown || undefined}
      data-pending-label={pendingLabel}
      onClick={pending ? refuse : onClick}
    >
      <span className="pending-button__label">
        {icon}
        {children}
      </span>
    </button>
  )
}

/**
 * The state of one action that takes a while (020 R2, R10). `run` starts the work
 * and resolves with its value, no earlier than the minimum once the pending face
 * was drawn, so what follows it (a navigation, an announcement, focus) is released
 * together with the button. Two presses in one task start one run: the guard is a
 * ref, set before anything renders, which `disabled` could not be.
 */
export function usePendingAction() {
  const running = useRef(false)
  const alive = useRef(true)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [pending, setPending] = useState(false)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    alive.current = true

    return () => {
      alive.current = false
      clearTimeout(timer.current)
    }
  }, [])

  const run = useCallback(async <T,>(work: () => Promise<T>): Promise<T | undefined> => {
    if (running.current) {
      return undefined
    }

    running.current = true

    let clock: WaitClock = begin(IDLE, performance.now())

    setPending(true)
    timer.current = setTimeout(() => {
      clock = tick(clock, performance.now())
      setShown(true)
    }, WAIT_THRESHOLD_MS)

    try {
      return await work()
    } finally {
      clearTimeout(timer.current)
      clock = end(clock, performance.now())

      const release = nextChangeAt(clock, performance.now())

      // A face that was drawn stays for the minimum; the answer itself is never held.
      if (release !== null && alive.current) {
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(0, release - performance.now())),
        )
      }

      running.current = false

      if (alive.current) {
        setPending(false)
        setShown(false)
      }
    }
  }, [])

  return { pending, shown, run }
}
