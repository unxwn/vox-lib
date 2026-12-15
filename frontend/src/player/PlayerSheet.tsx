import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { CheckIcon, CloseIcon } from '../components/icons'
import { topLayerExitSupported } from '../motion/motion'
import { useLeaving } from '../motion/presence'

/** How a sheet was asked for: see `PlayerSheet`. */
export type SheetOpening = 'keyboard' | 'pointer'

/** Enter and Space fire `click` with `detail` 0; any pointer, a touch included, with 1 or more. */
export function openedByOf(event: { detail: number }): SheetOpening {
  return event.detail === 0 ? 'keyboard' : 'pointer'
}

/**
 * Gives `element` focus, and after a pointer asks the browser not to draw the ring
 * (`focusVisible: false`, 018 FR-003). The browser's own heuristic is not enough: a
 * click on an element that already has focus keeps the keyboard's modality, and script
 * focus then inherits it, so a press after the keyboard was used would ring.
 */
export function focusFor(element: HTMLElement | null | undefined, opening: SheetOpening): void {
  if (opening === 'keyboard') {
    element?.focus()
    return
  }

  // Blurred first: in Chromium focus that moves on from an element drawn with a ring
  // (the dialog's own first focus) keeps the ring whatever `focusVisible` says.
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }

  element?.focus({ focusVisible: false })
}

/**
 * The one sheet every player action opens: speed, sleep timer, skip step and,
 * later, the note (011 research R4). A title, a close button and whatever the
 * action needs, in one shape, because the owner's complaint was exactly that
 * the actions looked and behaved differently.
 *
 * A native `<dialog>` opened with `showModal()`, so the focus containment, the
 * inert page behind and Escape (its `cancel`) come from the platform with no
 * hand-written trapping. It is rendered only while open: a caller mounts it
 * and unmounts it, so nothing in it is counted or reached while it is shut.
 *
 * **Closing, whichever way it happens, ends in the same place, at once.**
 * Escape, the close button, a press on the backdrop and a caller that simply
 * stops rendering the sheet (a choice that applies and closes) all end the
 * sheet, and `opener` gets focus back in that same moment, with the page
 * reachable again. Under a `<Leaving>` the dialog is closed (`close()`), made
 * `inert` and given `data-leaving` when its caller stops asking for it, and
 * stays mounted only so its picture can leave: the stylesheet keeps the closed
 * dialog in the top layer for its exit (`overlay`), and nothing in it can be
 * reached, focused or read meanwhile (019 FR-002, FR-003, FR-017, R5). Where
 * the browser cannot keep a closed dialog in the top layer the sheet has no
 * exit and unmounts at once. Rendered without a `<Leaving>` it unmounts at once
 * and the same hand-back runs in a passive effect's cleanup, after the dialog
 * has left the document: focusing while it is still the modal one would be
 * refused, the opener being inert. A sheet asked for again while it leaves is
 * shown again, on the same element.
 *
 * **Placement.** From 40em the sheet stands above its opener, centred on it
 * and kept inside the viewport by CSS, which is given only the two numbers it
 * cannot know: where the opener's centre is and how far its top is from the
 * viewport's bottom (`--sheet-anchor-x`, `--sheet-anchor-bottom`). Below 40em
 * it rises from the bottom and ignores both. The numbers are measured on open
 * and again on resize. When the opener has too little room above it, the sheet
 * is centred in the viewport instead (`data-centered`): by default when the
 * sheet's own height, measured, does not fit above the opener (014 R5), so a
 * taller sheet is centred and not scrolled; a sheet that knows better passes
 * `room`.
 *
 * **Where focus lands depends on how the sheet was asked for** (018 FR-025 to
 * FR-027). A keyboard opening (Enter or Space, a `click` with `detail` 0) goes
 * to `initialFocus`, as before, with the ring the browser draws for keyboard
 * focus. A pointer opening (a mouse, a pen, a finger, and a phone screen
 * reader's double tap, all `detail` 1 or more) goes to the sheet's title,
 * which holds focus without a ring, so a touch does not leave a chip or a field
 * outlined that nobody asked for; the first Tab then reaches the first control.
 *
 * The dialog is opaque (`--surface`), as every region that holds text must be
 * (CLAUDE.md, axe stops at the first background it cannot read).
 */
export function PlayerSheet({
  title,
  opener,
  onClose,
  initialFocus,
  openedBy = 'keyboard',
  className,
  room,
  children,
}: {
  title: string
  /** The element that opened the sheet, and the one that gets focus back. */
  opener: RefObject<HTMLElement | null>
  /** The sheet has closed itself (Escape, the close button, the backdrop): stop rendering it. */
  onClose: () => void
  /**
   * What takes focus once the sheet is shown, inside it. Without one, the
   * browser's own choice stands: the first focusable element, the close button.
   */
  initialFocus?: RefObject<HTMLElement | null>
  /** How the sheet was asked for; a pointer opening focuses the title instead of `initialFocus`. */
  openedBy?: SheetOpening
  /** An extra class, for a sheet that sets its own width. */
  className?: string
  /**
   * The height the sheet needs above its opener to stand there. By default its
   * own measured height and a margin, which is right for every sheet whose
   * height does not depend on the room it is given.
   */
  room?: number
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const { leaving, exitRef } = useLeaving()
  const exits = topLayerExitSupported()
  // The exit waits for the dialog's own animations (019 R4), where it can have one.
  const attach = useCallback(
    (node: HTMLDialogElement | null) => {
      dialog.current = node

      if (exits) {
        exitRef(node)
      }
    },
    [exitRef, exits],
  )
  const titleId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  // The press that started on the backdrop, so a drag that began inside the
  // sheet (selecting text in the note's field) and ended outside it is not
  // taken for a press on the backdrop.
  const pressedBackdrop = useRef(false)
  // The last input inside the sheet, which is how it closes whatever way that is
  // (a chip commits by unmounting the sheet): the opener gets focus back with a
  // ring after a key and without one after a pointer.
  const lastInput = useRef<SheetOpening>(openedBy)

  // Shown here and not with `open`, and focused here and not with `autoFocus`:
  // React focuses an `autoFocus` element itself, while the dialog is not yet
  // shown and nothing inside it can take focus (CLAUDE.md).
  const givenBack = useRef(false)

  function show() {
    const element = dialog.current

    if (element === null) {
      return
    }

    if (!element.open) {
      element.showModal()
    }

    if (openedBy === 'pointer') {
      focusFor(heading.current, 'pointer')
    } else {
      initialFocus?.current?.focus()
    }
  }

  useEffect(() => {
    // Strict mode runs this effect's cleanup once at mount, which hands focus back;
    // the sheet is only now really shown, so that does not count.
    givenBack.current = false
    show()

    // The initial focus is a one-time choice for this mount.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  // Hand focus back to the opener, once. The opener is read when the sheet goes
  // and not when it came: the note's button on the empty tab is replaced by
  // another as the first note is saved, and the ref then names the one that is
  // on the page.
  function giveBack() {
    if (givenBack.current) {
      return
    }

    givenBack.current = true

    const anchor = opener.current

    if (anchor?.isConnected) {
      focusFor(anchor, lastInput.current)
    }
  }

  const handBack = useRef(giveBack)

  handBack.current = giveBack

  // However the sheet goes, focus is back by the time it is gone: here for a
  // sheet that unmounts at once, and already done, below, for one that left.
  useEffect(() => () => handBack.current(), [])

  // Asked to leave: close the dialog now, which ends its modality, and give the
  // opener focus in this same task. A layout effect, so it runs before the
  // presence hook's, which then finds the exit transitions to wait for. Asked
  // for again before the exit ended: shown again, which is the reverse of this.
  const wasLeaving = useRef(false)

  useLayoutEffect(() => {
    const element = dialog.current

    if (element === null) {
      return
    }

    if (leaving) {
      wasLeaving.current = true

      if (element.open) {
        element.close()
      }

      giveBack()
      return
    }

    if (wasLeaving.current) {
      wasLeaving.current = false
      givenBack.current = false
      lastInput.current = openedBy
      show()
    }
    // Only a change of `leaving` is a close or a reopening.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [leaving])

  // Where the opener is, for the wide placement.
  useEffect(() => {
    const element = dialog.current
    const anchor = opener.current

    if (element === null || anchor === null) {
      return
    }

    function place() {
      const box = anchor?.getBoundingClientRect()

      if (box === undefined || element === null) {
        return
      }

      element.style.setProperty('--sheet-anchor-x', `${box.left + box.width / 2}px`)
      element.style.setProperty('--sheet-anchor-bottom', `${window.innerHeight - box.top}px`)
      // An opener near the top of the screen (the notes tab's button) leaves no
      // room above it for a sheet; the sheet is centred in the viewport then.
      // The sheet stands `--space-2` above the opener and keeps `--space-4`
      // from the top of the viewport; twice its own padding (`--space-4`) covers both.
      const margin = 2 * parseFloat(getComputedStyle(element).paddingTop)

      element.toggleAttribute('data-centered', box.top < (room ?? element.scrollHeight + margin))
    }

    place()
    window.addEventListener('resize', place)

    return () => window.removeEventListener('resize', place)
  }, [opener, room])

  // Escape is the dialog's own `cancel`, which closes it. The player region
  // also collapses the expanded view on Escape, and must not see this one, or
  // a single key would close the sheet and the view behind it together.
  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    lastInput.current = 'keyboard'

    if (event.key === 'Escape') {
      event.stopPropagation()
    }
  }

  // The backdrop belongs to the dialog element itself, so a press whose target
  // is the dialog and whose point is outside its box is a press on the backdrop.
  function outside(event: PointerEvent<HTMLDialogElement> | MouseEvent<HTMLDialogElement>) {
    const box = event.currentTarget.getBoundingClientRect()

    return (
      event.target === event.currentTarget &&
      (event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom)
    )
  }

  return (
    <dialog
      ref={attach}
      className={className === undefined ? 'sheet' : `sheet ${className}`}
      aria-labelledby={titleId}
      inert={leaving}
      data-leaving={leaving ? 'true' : undefined}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        // Closed by unmounting, so the element is not closed twice.
        event.preventDefault()
        onClose()
      }}
      onPointerDown={(event) => {
        pressedBackdrop.current = outside(event)
      }}
      onClick={(event) => {
        lastInput.current = openedByOf(event)

        if (pressedBackdrop.current && outside(event)) {
          onClose()
        }

        pressedBackdrop.current = false
      }}
    >
      {/* Decorative: the sheet rises from the bottom on a phone. */}
      <span className="sheet__grabber" aria-hidden="true" />

      <div className="sheet__header">
        <h2 ref={heading} id={titleId} className="sheet__title" tabIndex={-1}>
          {title}
        </h2>
        <button type="button" className="player__button" aria-label="Закрити" onClick={onClose}>
          <CloseIcon size={20} className="player__icon" />
        </button>
      </div>

      {children}
    </dialog>
  )
}

/**
 * Whether the click now being handled came from a key that only changes the
 * value. An arrow key's click arrives inside its keydown, and Space's on its
 * keyup, so the flag is set on keydown and cleared by the click or by a
 * pointer press. It is shared by every chip and not kept in each, because the
 * keydown happens on the chip that had focus and the click on the one that
 * has it now: an arrow moves the check to the next radio, and the click goes
 * there.
 */
let keyChange = false

/**
 * One choice of a sheet: a native radio inside a label, drawn as a chip
 * (011 research R5). The platform gives the announcement («1,25×, перемикач,
 * 4 з 7, вибрано») and the arrow keys, and nothing here re-implements either.
 *
 * `onSelect` is called when the radio becomes checked, by any means, so an
 * arrow key is a live preview. `onCommit`, when the sheet closes on a choice
 * (speed and timer), is called for a press, a tap or Enter, and not for the
 * arrow keys or Space, which only change the value: closing under the arrows
 * would leave nobody the chance to hear the next speed. A checked chip pressed
 * again is a commit too, which is how the same timer is started over.
 *
 * The chip is checked by its fill and by a check mark, so the state is not
 * told by colour alone.
 */
export function ChoiceChip({
  name,
  label,
  checked,
  onSelect,
  onCommit,
  radio,
  note,
  className,
}: {
  name: string
  label: string
  /** A second, smaller line on the face, read as part of the name. */
  note?: string
  /** Extra class on the chip, for a sheet that places or sizes one of them. */
  className?: string
  checked: boolean
  onSelect: () => void
  onCommit?: () => void
  /** The radio itself, for the sheet that wants focus on its checked one. */
  radio?: RefObject<HTMLInputElement | null>
}) {
  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && onCommit !== undefined) {
      event.preventDefault()
      onSelect()
      onCommit()
      return
    }

    keyChange = event.key.startsWith('Arrow') || event.key === ' '
  }

  return (
    <label className={className === undefined ? 'chip' : `chip ${className}`}>
      <input
        ref={radio}
        type="radio"
        className="chip__radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        onKeyDown={onKeyDown}
        onPointerDown={() => {
          keyChange = false
        }}
        onClick={() => {
          const key = keyChange

          keyChange = false

          if (!key) {
            onCommit?.()
          }
        }}
      />
      <span className="chip__face">
        {checked && <CheckIcon size={16} className="chip__check" />}
        {label}
        {note !== undefined && (
          <>
            {' '}
            <span className="chip__note">{note}</span>
          </>
        )}
      </span>
    </label>
  )
}
