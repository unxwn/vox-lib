import { useLayoutEffect, useRef, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { CloseIcon } from '../components/icons'
import { focusFor, openedByOf } from './PlayerSheet'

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
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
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

/**
 * A dock item and, while it has something to reset, the round button that
 * resets it (018 FR-016 to FR-024, research R9). The badge is a sibling of the
 * item, never inside it: a button in a button is invalid, and the item's own
 * name and press stay what they were. The slot takes the item's place in the
 * row, so the layout does not move when the badge comes and goes, and the badge
 * overlaps only the item's lower right corner, which leaves the item a 44 by 44
 * rectangle of its own (WCAG 2.5.8 asks 24 by 24 of the badge itself).
 *
 * The badge is drawn in the expanded view's dock only; the bar's speed pill has
 * none. The badge focuses the item itself after the caller has reset; if the badge
 * goes some other way while it holds focus (the sleep timer ending by itself),
 * the slot moves focus to the item, so it is never dropped onto the page.
 */
export function DockSlot({
  reset,
  ...item
}: Parameters<typeof DockItem>[0] & {
  reset?: { name: string; onReset: () => void }
}) {
  const own = useRef<HTMLButtonElement>(null)
  const itemRef = item.buttonRef ?? own

  return (
    <div className="dock-slot">
      <DockItem {...item} buttonRef={itemRef} />
      {reset && <ResetBadge reset={reset} item={itemRef} />}
    </div>
  )
}

function ResetBadge({
  reset,
  item,
}: {
  reset: { name: string; onReset: () => void }
  item: RefObject<HTMLButtonElement | null>
}) {
  const badge = useRef<HTMLButtonElement>(null)

  // A layout effect, because React runs its cleanup before it takes the button
  // out of the page, while it still holds focus; a passive one would find
  // focus already dropped onto the body.
  useLayoutEffect(() => {
    const button = badge.current

    return () => {
      if (button !== null && document.activeElement === button) {
        // The item as it is now, which is what is wanted: it outlives the badge.
        // oxlint-disable-next-line react-hooks/exhaustive-deps
        item.current?.focus()
      }
    }
  }, [item])

  return (
    <button
      ref={badge}
      type="button"
      className="dock-reset"
      aria-label={reset.name}
      onClick={(event) => {
        reset.onReset()
        // The item takes focus here, with no ring after a pointer (018 FR-003), before
        // the badge goes and the cleanup above would do it with the browser's own guess.
        focusFor(item.current, openedByOf(event))
      }}
    >
      <CloseIcon size={14} className="dock-reset__icon" />
    </button>
  )
}
