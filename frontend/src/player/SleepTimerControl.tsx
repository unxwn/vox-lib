import { useId, useRef, useState } from 'react'
import { MoonIcon } from '../components/icons'
import { DockItem } from './DockItem'
import { ChoiceChip, PlayerSheet } from './PlayerSheet'
import { FACE_LABEL, SLEEP_CHOICES, SLEEP_LABELS, type SleepChoice } from './sleepTimer'
import { usePlayer, useSleepTimer } from './usePlayer'

/**
 * «Таймер»: the dock's sleep timer item and the sheet it opens (011 FR-006;
 * 009 contracts/ui.md, which the menu this replaces was built to).
 *
 * The item's word is «Таймер» while there is no timer, and the countdown
 * («23:41») or «До кінця» while there is one. Its name is its `aria-label`,
 * 009's wording, and changes once a minute; its visible word changes once a
 * second. Nothing about it is live (FR-024 of 009): the countdown and the
 * choosing are never announced, and focus returning to the item reads the new
 * name.
 *
 * Only «Таймер» is ever text. WCAG 2.5.3 asks the name to contain the visible
 * label, and axe reads every visible text node as the label: with the clock in
 * the text the name would have to carry it too, and change every second (009
 * research R8). So while a timer runs the text node is still «Таймер», drawn
 * at no size, and the clock beside it is generated content from `data-value`,
 * which is neither text to axe nor part of the name.
 *
 * The sheet holds five chips, native radios (R5), and, with a timer running,
 * the time left and «Вимкнути». A chip applies and closes in the way the
 * speed's does, and pressing the chip that is already chosen starts the timer
 * over, as the menu did.
 */
export function SleepTimerControl() {
  const { choice, face, name } = useSleepTimer()
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)

  const running = choice !== 'off'
  // «Таймер 23:41» and «Таймер: до кінця розділу» are the pill's old faces;
  // the dock has room for the clock and for «До кінця», and for nothing more.
  const shown = choice === 'chapter' ? 'До кінця' : face.slice(FACE_LABEL.length + 1)

  return (
    <>
      <DockItem
        buttonRef={opener}
        icon={<MoonIcon size={22} className="dock-item__icon" />}
        word={
          <span
            className={running ? 'dock-item__word dock-item__word--counting' : 'dock-item__word'}
            data-value={running ? shown : undefined}
          >
            {FACE_LABEL}
          </span>
        }
        name={name}
        on={running}
        opens
        expanded={open}
        onClick={() => setOpen(true)}
      />

      {open && <TimerSheet opener={opener} onClose={() => setOpen(false)} />}
    </>
  )
}

function TimerSheet({
  opener,
  onClose,
}: {
  opener: React.RefObject<HTMLElement | null>
  onClose: () => void
}) {
  const { setSleepTimer } = usePlayer()
  const { choice, face } = useSleepTimer()
  const group = useId()
  const checked = useRef<HTMLInputElement>(null)
  const firstChip = useRef<HTMLInputElement>(null)
  const running = choice !== 'off'

  const durations = SLEEP_CHOICES.filter(
    (value): value is Exclude<SleepChoice, 'off'> => value !== 'off',
  )

  // The first chip when none is chosen, so the first arrow key already moves
  // within the group; the chosen one otherwise (R5).
  const initialFocus = running ? checked : firstChip

  function choose(value: Exclude<SleepChoice, 'off'>) {
    setSleepTimer(value)
  }

  return (
    <PlayerSheet title="Таймер сну" opener={opener} onClose={onClose} initialFocus={initialFocus}>
      {running && (
        <div className="sheet__status">
          <div>
            <p className="sheet__status-label">
              {choice === 'chapter' ? 'Зупиниться' : 'Зупиниться через'}
            </p>
            <p className="sheet__status-value">
              {choice === 'chapter' ? 'в кінці розділу' : face.slice(FACE_LABEL.length + 1)}
            </p>
          </div>
          <button
            type="button"
            className="sheet__button"
            onClick={() => {
              setSleepTimer('off')
              onClose()
            }}
          >
            Вимкнути
          </button>
        </div>
      )}

      <fieldset className="sheet__group">
        <legend className="visually-hidden">Зупинити через</legend>
        <div className="chips chips--timer">
          {durations.map((value, index) => (
            <ChoiceChip
              key={value}
              name={group}
              label={SLEEP_LABELS[value]}
              checked={value === choice}
              radio={value === choice ? checked : index === 0 ? firstChip : undefined}
              onSelect={() => choose(value)}
              onCommit={() => {
                choose(value)
                onClose()
              }}
            />
          ))}
        </div>
      </fieldset>
    </PlayerSheet>
  )
}
