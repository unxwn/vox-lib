import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { clockTime, positionInWords } from './timeInWords'

type PositionSliderProps = {
  elapsed: number
  duration: number
  /** «3 з 8», shown between the two times, or null for a book of one chapter. */
  chapterOf: string | null
  onSeek: (seconds: number, kind: SeekKind) => void
}

/**
 * How the position was moved. A `step` is one of the keys' own moves and never
 * offers a way back, because the key that made it is its own way back; a
 * `move` is a drag's release, a click on the track, `Home` or `End`, and offers
 * one when it lands far enough away (012 research R1).
 */
export type SeekKind = 'step' | 'move'

/** What the arrows move by: also what a screen reader's increment and decrement move by. */
const STEP_SECONDS = 10

/** `PageUp` and `PageDown`. The browser's own is a tenth of the range: 18 minutes of a long chapter. */
const PAGE_SECONDS = 60

/** How far each key moves, earlier or later. `Home` and `End` are the browser's own. */
const KEY_SECONDS: Partial<Record<string, number>> = {
  ArrowRight: STEP_SECONDS,
  ArrowUp: STEP_SECONDS,
  ArrowLeft: -STEP_SECONDS,
  ArrowDown: -STEP_SECONDS,
  PageUp: PAGE_SECONDS,
  PageDown: -PAGE_SECONDS,
}

/**
 * The position in the chapter: contracts/player.md section 2, element 8, and
 * research R14.
 *
 * A native range, so `Home`, `End`, a drag and a screen reader's swipe work
 * without help. Its step is 10 seconds and its `max` the chapter's length
 * rounded up to the next 10, so `End` and the far right are on the grid; every
 * seek from it is clamped to the real length, so they reach the chapter's
 * exact end. The arrows are handled, to move exactly 10 seconds from where
 * playback is rather than to the next mark on the grid; the page keys move 60.
 * The seek happens on `change`, not on every `input`: a drag would otherwise
 * ask storage for a new range at every pixel. The arrows and page keys seek as
 * a `step` and everything else as a `move`, which is what lets the player offer
 * a way back after the second and not after the first.
 *
 * `aria-valuetext` and the clock come from the real position, which is what is
 * announced and read. The knob can only sit on the grid, so it may be up to 5
 * seconds from that position, which is too little to see.
 *
 * **While it has focus, playback moves neither its value nor its value text.**
 * Some screen readers announce a focused slider whenever either changes, which
 * would read the time out every second (FR-030). It shows what the person last
 * chose until focus leaves, then catches up.
 *
 * **What was chosen is held as chosen, not as clamped to the length of that
 * moment.** A variable bit rate recording's length is an estimate that the
 * browser refines while it loads, so `End` can be pressed while the length is
 * a few seconds short of where it settles. A held value clamped to the old
 * length would stay there while the total moved on, and a paused chapter would
 * read «1:52:37 з 1:52:39» at its end. The held value keeps the top of the
 * range (or the unclamped step), and what is shown is clamped to the length as
 * it is now.
 */
export function PositionSlider({ elapsed, duration, chapterOf, onSeek }: PositionSliderProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  /**
   * The value shown instead of where playback is: frozen on focus, then
   * whatever the person moves it to, and released on blur.
   */
  const [held, setHeld] = useState<number | null>(null)

  const end = Math.max(Math.floor(duration), 0)
  const max = Math.ceil(end / STEP_SECONDS) * STEP_SECONDS
  const shown = Math.min(held ?? elapsed, end)

  // React's onChange is the native `input` event; the seek waits for the
  // native `change`, which a keyboard step fires at once and a drag fires on
  // release.
  const seekRef = useRef(onSeek)
  const endRef = useRef(end)

  useEffect(() => {
    seekRef.current = onSeek
    endRef.current = end
  })

  useEffect(() => {
    const element = input.current

    if (element === null) {
      return
    }

    const onChange = () => {
      seekRef.current(Math.min(Number(element.value), endRef.current), 'move')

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
    const seconds = KEY_SECONDS[event.key]

    if (seconds === undefined) {
      return
    }

    event.preventDefault()

    const target = Math.min(Math.max(shown + seconds, 0), end)

    // Held past the length where the step goes past it, so a length that
    // grows takes the shown value with it (see above).
    setHeld(Math.min(Math.max(shown + seconds, 0), max))
    onSeek(target, 'step')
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
        aria-valuetext={positionInWords(shown, end)}
        onChange={(event) => setHeld(Number(event.target.value))}
        onKeyDown={onKeyDown}
        onFocus={() => setHeld(shown)}
        onBlur={() => setHeld(null)}
      />
      <p className="player__times" aria-hidden="true">
        <span>{clockTime(shown)}</span>
        <span>{chapterOf ?? ''}</span>
        <span>-{clockTime(end - shown)}</span>
      </p>
    </div>
  )
}
