import type { ReactNode, RefObject } from 'react'

/**
 * One item of the expanded player's row of actions (011 research R6): an icon
 * above a short word that says the state, a native button the same size as
 * every other item in the row.
 *
 * Whatever opens a sheet says so, with `aria-haspopup="dialog"` and
 * `aria-expanded`; whatever is a toggle says so with `aria-pressed`, and
 * neither is given to an item that is neither. The `on` look, the fill of the
 * «Можна слухати» mark, marks a state that is not the default (a speed other
 * than 1×, a running timer) and an open sheet; it is never the only sign, the
 * caller changes the word or the icon as well (FR-003). The accessible name
 * states the control and its state, and begins with the visible word wherever
 * that is possible (WCAG 2.5.3), which is why a caller whose word is a
 * countdown draws it as generated content (see `SleepTimerControl`).
 *
 * The note item and the save toggle are items of the same row; the toggle has
 * its own component for its own reasons and borrows these classes.
 */
export function DockItem({
  icon,
  word,
  name,
  on = false,
  opens = false,
  expanded,
  pressed,
  onClick,
  buttonRef,
}: {
  icon: ReactNode
  word: ReactNode
  name: string
  on?: boolean
  /** The item opens a sheet: `expanded` then says whether it is open. */
  opens?: boolean
  expanded?: boolean
  pressed?: boolean
  onClick: () => void
  buttonRef?: RefObject<HTMLButtonElement | null>
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className="dock-item"
      data-on={on ? '' : undefined}
      aria-label={name}
      aria-haspopup={opens ? 'dialog' : undefined}
      aria-expanded={opens ? expanded : undefined}
      aria-pressed={pressed}
      onClick={onClick}
    >
      {icon}
      {word}
    </button>
  )
}
