import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { clockTime, positionInWords } from './timeInWords'

type PositionSliderProps = {
  elapsed: number
  duration: number
  /** «Розділ {n} з {count}», shown between the two times. */
  chapterOf: string
  onSeek: (seconds: number) => void
}

/** What the arrows move by: also what a screen reader's increment and decrement move by. */
const STEP_SECONDS = 10

/** `PageUp` and `PageDown`. The browser's own is a tenth of the range: 18 minutes of a long chapter. */
const PAGE_SECONDS = 60

/**
 * The position in the chapter: contracts/player.md section 2, element 8, and
 * research R14.
 *
 * A native range, so arrows, `Home` and `End` and a screen reader's swipe all
 * work without help. The seek happens on `change`, not on every `input`: a
 * drag would otherwise ask storage for a new range at every pixel.
 *
 * **While it has focus, playback moves neither its value nor its value text.**
 * Some screen readers announce a focused slider whenever either changes, which
 * would read the time out every second (FR-030). It shows what the person last
 * chose until focus leaves, then catches up.
 */
export function PositionSlider({ elapsed, duration, chapterOf, onSeek }: PositionSliderProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  /**
   * The value shown instead of where playback is: frozen on focus, then
   * whatever the person moves it to, and released on blur.
   */
  const [held, setHeld] = useState<number | null>(null)

  const max = Math.max(Math.floor(duration), 0)
  const shown = Math.min(held ?? elapsed, max)

  // React's onChange is the native `input` event; the seek waits for the
  // native `change`, which a keyboard step fires at once and a drag fires on
  // release.
  const seekRef = useRef(onSeek)

  useEffect(() => {
    seekRef.current = onSeek
  })

  useEffect(() => {
    const element = input.current

    if (element === null) {
      return
    }

    const onChange = () => {
      seekRef.current(Number(element.value))

      // A pointer can move it without focusing it, in some browsers; then
      // nothing would ever release the held value.
      if (document.activeElement !== element) {
        setHeld(null)
      }
    }

    element.addEventListener('change', onChange)
    return () => element.removeEventListener('change', onChange)
  }, [])

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'PageUp' && event.key !== 'PageDown') {
      return
    }

    event.preventDefault()

    const target = Math.min(
      Math.max(shown + (event.key === 'PageUp' ? PAGE_SECONDS : -PAGE_SECONDS), 0),
      max,
    )

    setHeld(target)
    onSeek(target)
  }

  return (
    <div className="player__position">
      <label className="visually-hidden" htmlFor={id}>
        Позиція в розділі
      </label>
      <input
        ref={input}
        id={id}
        className="player__slider"
        type="range"
        min={0}
        max={max}
        step={STEP_SECONDS}
        value={shown}
        aria-valuetext={positionInWords(shown, max)}
        onChange={(event) => setHeld(Number(event.target.value))}
        onKeyDown={onKeyDown}
        onFocus={() => setHeld(shown)}
        onBlur={() => setHeld(null)}
      />
      <p className="player__times" aria-hidden="true">
        <span>{clockTime(shown)}</span>
        <span>{chapterOf}</span>
        <span>-{clockTime(max - shown)}</span>
      </p>
    </div>
  )
}
