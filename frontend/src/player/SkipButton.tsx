import { useCallback, useState } from 'react'
import { SkipIcon } from '../components/icons'
import { useMotionAllowed } from '../motion/motion'

/**
 * A skip button, style A: the arrow with the chosen interval inside it as real
 * text, named for that interval (006 ui §9, FR-021, FR-028).
 *
 * Each press on the page, by pointer, touch or keyboard, shows a «−N» or «+N»
 * that rises from the button and fades over about a second, long enough to
 * read (FR-022; 019 FR-021). It is keyed on a press counter, so a new press
 * remounts it and restarts the animation rather than stacking a second one,
 * and it is removed when its animation ends. A press while it shows adds to it:
 * three quick presses of ten seconds read «+30», the sum of what was skipped,
 * and the sum starts over once the confirmation has gone (019 FR-022). It is
 * `aria-hidden`, because the button's name already says what happened
 * (FR-023), and where motion is off (reduced motion, forced colours or more
 * contrast, 019 FR-001) it is not rendered at all, rather than rendered and
 * kept still by CSS (research R9). Lock-screen
 * and headphone skips never reach this component, so they show nothing, as
 * nothing on screen was pressed.
 */
export function SkipButton({
  direction,
  seconds,
  onSkip,
  size,
  strokeWidth,
  className,
}: {
  direction: 'back' | 'forward'
  seconds: number
  onSkip: () => void
  /** The icon's drawn size: 24 in the bar, 30 in the expanded view (contracts/icons.md). */
  size: number
  strokeWidth: number
  className?: string
}) {
  const motionAllowed = useMotionAllowed()
  // The key: a new press restarts the animation instead of stacking a second.
  const [presses, setPresses] = useState(0)
  // What the confirmation says it has skipped in this run; null while nothing shows.
  const [total, setTotal] = useState<number | null>(null)

  // Motion turned off while a confirmation is held: nothing draws it now and
  // nothing would end it, so the next press would add to a sum nobody saw.
  if (!motionAllowed && total !== null) {
    setTotal(null)
  }

  // A hidden bar (`display: none` while the full player is open) cancels the
  // animation without `animationend`, so the sum would outlive what was seen
  // and the next press would add to it. React has no `onAnimationCancel`, so the
  // native event is attached here.
  const watchCancel = useCallback((element: HTMLSpanElement | null) => {
    if (element === null) {
      return undefined
    }

    const clear = () => setTotal(null)

    element.addEventListener('animationcancel', clear)
    return () => element.removeEventListener('animationcancel', clear)
  }, [])

  const back = direction === 'back'
  const name = back ? `Назад на ${seconds} секунд` : `Вперед на ${seconds} секунд`
  // U+2212, the minus sign, not a hyphen.
  const confirmation = total === null ? '' : back ? `−${total}` : `+${total}`

  // A press while the confirmation shows adds what it skipped to the run's sum,
  // and one after it has gone starts from its own interval (019 FR-022). The
  // interval is the button's at the press: the step can change between presses.
  function press() {
    setPresses((count) => count + 1)
    // Not kept while motion is off, where nothing is drawn and nothing would end it.
    if (motionAllowed) {
      setTotal((sum) => (sum === null ? seconds : sum + seconds))
    }
    onSkip()
  }

  return (
    <span className={className === undefined ? 'skip' : `skip ${className}`}>
      <button type="button" className="player__button" aria-label={name} onClick={press}>
        <SkipIcon
          direction={direction}
          seconds={seconds}
          size={size}
          strokeWidth={strokeWidth}
          className="player__icon"
        />
      </button>
      {total !== null && motionAllowed && (
        <span
          key={presses}
          ref={watchCancel}
          className="skip__confirm"
          aria-hidden="true"
          onAnimationEnd={() => setTotal(null)}
        >
          {confirmation}
        </span>
      )}
    </span>
  )
}
