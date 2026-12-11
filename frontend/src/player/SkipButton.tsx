import { useState } from 'react'
import { SkipIcon } from '../components/icons'
import { useMotionAllowed } from '../motion/motion'

/**
 * A skip button, style A: the arrow with the chosen interval inside it as real
 * text, named for that interval (006 ui §9, FR-021, FR-028).
 *
 * Each press on the page, by pointer, touch or keyboard, shows a «−N» or «+N»
 * that rises from the button and fades (FR-022). It is keyed on a press
 * counter, so a new press remounts it and restarts the animation rather than
 * stacking a second one, and it is removed when its animation ends. It is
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
  const [presses, setPresses] = useState(0)
  const [confirming, setConfirming] = useState(false)

  const back = direction === 'back'
  const name = back ? `Назад на ${seconds} секунд` : `Вперед на ${seconds} секунд`
  // U+2212, the minus sign, not a hyphen.
  const confirmation = back ? `−${seconds}` : `+${seconds}`

  function press() {
    setPresses((count) => count + 1)
    setConfirming(true)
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
      {confirming && motionAllowed && (
        <span
          key={presses}
          className="skip__confirm"
          aria-hidden="true"
          onAnimationEnd={() => setConfirming(false)}
        >
          {confirmation}
        </span>
      )}
    </span>
  )
}
