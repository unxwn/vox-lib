import { useEffect, useRef, useState } from 'react'
import { CheckIcon, CloseIcon } from '../components/icons'
import { PendingButton, usePendingAction } from '../loading/PendingButton'
import { done, pause, resume, start, wait, type Countdown } from './countdown'

/** How long the message stays when the token cannot be read, in milliseconds. */
const FALLBACK_MS = 8000

/**
 * The length of the message, read once from the same token the ring's animation takes, so the two
 * cannot drift (023 R6). The token is `8s`, or `8000ms` if somebody rewrites it.
 */
function readLength(): number {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue('--duration-undo')
    .trim()
  const amount = Number.parseFloat(value)

  if (!Number.isFinite(amount) || amount <= 0) {
    return FALLBACK_MS
  }

  return value.endsWith('ms') ? amount : amount * 1000
}

type UndoToastProps = {
  /** The sentence: «<title>» прибрано зі збережених. */
  text: string
  /** Puts the book back. The message holds its timer while this runs. */
  onUndo: () => Promise<void>
  /** The message is over, by its timer, its × or Escape; the owner dismisses the toast. */
  onEnd: () => void
}

/**
 * What a removal says (023 contracts/ui.md section 4), the content of a `toast.custom`: the
 * sentence, «Повернути» and a × with a ring round it that fills as the time runs out.
 *
 * Sonner pauses its timer for a pointer on the stack but not for focus inside a toast, so a
 * keyboard or screen reader user who reached «Повернути» could lose it mid-way (FR-014b). The
 * message therefore runs its own countdown (`countdown.ts`), held while a pointer is over it,
 * while focus is inside it, while the tab is hidden and while «Повернути» works, and the ring's
 * animation is held by `data-paused` at the same moments. The ring is for the eye only: the
 * remaining time is never announced (FR-014c).
 */
export function UndoToast({ text, onUndo, onEnd }: UndoToastProps) {
  const root = useRef<HTMLDivElement>(null)
  const countdown = useRef<Countdown | null>(null)
  const [length] = useState(readLength)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [hidden, setHidden] = useState(() => document.hidden)
  const restoring = usePendingAction()
  const ended = useRef(onEnd)

  useEffect(() => {
    ended.current = onEnd
  })

  const paused = hovered || focused || hidden || restoring.pending

  // The pointer, focus and the tab, watched on the toast Sonner draws round this content: its
  // whole card, not just the content's own box.
  useEffect(() => {
    const card = root.current?.closest('[data-sonner-toast]')

    if (card === null || card === undefined) {
      return
    }

    const enter = () => setHovered(true)
    const leave = () => setHovered(false)
    const focusIn = () => setFocused(true)
    const focusOut = (event: Event) => {
      if (!(event instanceof FocusEvent) || !card.contains(event.relatedTarget as Node | null)) {
        setFocused(false)
      }
    }
    const visibility = () => setHidden(document.hidden)

    card.addEventListener('pointerenter', enter)
    card.addEventListener('pointerleave', leave)
    card.addEventListener('focusin', focusIn)
    card.addEventListener('focusout', focusOut)
    document.addEventListener('visibilitychange', visibility)

    return () => {
      card.removeEventListener('pointerenter', enter)
      card.removeEventListener('pointerleave', leave)
      card.removeEventListener('focusin', focusIn)
      card.removeEventListener('focusout', focusOut)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])

  // The countdown follows `paused`: held the moment it turns true, carried on when it turns
  // false, and ending the message when what is left runs out.
  useEffect(() => {
    const now = performance.now()
    const current = countdown.current ?? start(length, now)
    const next = paused ? pause(current, now) : resume(current, now)

    countdown.current = next

    if (paused) {
      return
    }

    let timer: ReturnType<typeof setTimeout>

    // A timer that fires early looks again for what is left, so the message always ends.
    const look = () => {
      const at = performance.now()

      if (done(next, at)) {
        ended.current()
      } else {
        timer = setTimeout(look, wait(next, at))
      }
    }

    timer = setTimeout(look, wait(next, now))

    return () => clearTimeout(timer)
  }, [paused, length])

  return (
    <div
      ref={root}
      className="undo"
      data-paused={paused ? 'true' : undefined}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          ended.current()
        }
      }}
    >
      <CheckIcon size={20} className="player__icon undo__icon" />
      <p className="undo__text">{text}</p>
      <PendingButton
        type="button"
        className="toast__button"
        pending={restoring.pending}
        shown={restoring.shown}
        pendingLabel="Повертаємо…"
        onClick={() => void restoring.run(onUndo)}
      >
        Повернути
      </PendingButton>
      <button
        type="button"
        className="toast__close toast__close--timed"
        aria-label="Сховати повідомлення"
        onClick={() => ended.current()}
      >
        <svg className="toast__ring-svg" viewBox="0 0 44 44" aria-hidden="true" focusable="false">
          <circle className="toast__ring-track" cx="22" cy="22" r="20" />
          <circle className="toast__ring" cx="22" cy="22" r="20" pathLength="1" />
        </svg>
        <CloseIcon size={20} className="player__icon" />
      </button>
    </div>
  )
}
