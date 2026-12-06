import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { CloseIcon, SettingsIcon } from '../components/icons'
import { SKIP_CHOICES, type SkipIntervals } from './skipIntervals'
import { usePlayer } from './usePlayer'

/**
 * «Налаштування програвача»: the button beside the speed control in the
 * expanded view, and the bottom sheet it opens (006 ui §10, research R8).
 *
 * The sheet is a native `<dialog>` opened with `showModal()`, which gives the
 * focus containment, the inert page behind and Escape (its native `cancel`)
 * without any hand-written trapping (FR-027). It is rendered only while open,
 * so no hidden control inside it is ever counted or reached while it is shut.
 * It holds exactly two groups of native radios, which a screen reader
 * announces as one choice among four and the arrow keys move within, and
 * nothing about speed (FR-026). A choice applies at once and is remembered on
 * this device (FR-030); there is no confirm step.
 */
export function PlayerSettings() {
  const { skipIntervals, setSkipIntervals } = usePlayer()
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // On open, focus lands on the checked choice of the back group, so the
  // first arrow key already changes it (SC-007: six keystrokes for both). This
  // is what `autofocus` on that radio means; it is done here because React
  // focuses an `autoFocus` element itself, while the dialog is not yet shown
  // and nothing inside it can take focus.
  useEffect(() => {
    const element = dialog.current

    if (!open || element === null) {
      return
    }

    element.showModal()
    element.querySelector<HTMLInputElement>('input[data-autofocus]')?.focus()
  }, [open])

  // Escape is the dialog's own `cancel`, which closes it. The player region
  // also collapses the expanded view on Escape, and must not see this one, or
  // a single key would close the sheet and the view behind it together.
  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'Escape') {
      event.stopPropagation()
    }
  }

  // However it closed, Escape or the close button, focus goes back to the
  // button that opened it.
  function onClose() {
    setOpen(false)
    opener.current?.focus()
  }

  return (
    <>
      <button
        ref={opener}
        type="button"
        className="player__button"
        aria-label="Налаштування програвача"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <SettingsIcon size={20} className="player__icon" />
      </button>

      {open && (
        <dialog
          ref={dialog}
          className="player-settings"
          aria-labelledby={titleId}
          onKeyDown={onKeyDown}
          onClose={onClose}
        >
          <div className="player-settings__header">
            <h2 id={titleId} className="player-settings__title">
              Налаштування програвача
            </h2>
            <button
              type="button"
              className="player__button"
              aria-label="Закрити налаштування"
              onClick={() => dialog.current?.close()}
            >
              <CloseIcon size={20} className="player__icon" />
            </button>
          </div>

          <IntervalGroup
            legend="Крок перемотки назад"
            value={skipIntervals.back}
            autoFocusChecked
            onChoose={(back) => setSkipIntervals({ ...skipIntervals, back })}
          />
          <IntervalGroup
            legend="Крок перемотки вперед"
            value={skipIntervals.forward}
            onChoose={(forward) => setSkipIntervals({ ...skipIntervals, forward })}
          />
        </dialog>
      )}
    </>
  )
}

function IntervalGroup({
  legend,
  value,
  autoFocusChecked = false,
  onChoose,
}: {
  legend: string
  value: SkipIntervals['back']
  autoFocusChecked?: boolean
  onChoose: (seconds: number) => void
}) {
  const name = useId()

  return (
    <fieldset className="player-settings__group">
      <legend className="player-settings__legend">{legend}</legend>
      <div className="player-settings__choices">
        {SKIP_CHOICES.map((seconds) => (
          <label key={seconds} className="player-settings__choice">
            <input
              type="radio"
              className="player-settings__radio"
              name={name}
              value={seconds}
              checked={seconds === value}
              data-autofocus={autoFocusChecked && seconds === value ? '' : undefined}
              onChange={() => onChoose(seconds)}
            />
            <span className="player-settings__pill">{seconds} с</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
