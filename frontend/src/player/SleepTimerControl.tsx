import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { MinusIcon, MoonIcon, PlusIcon } from '../components/icons'
import { readCustomMinutes, writeCustomMinutes } from './customSleepMinutes'
import { DockSlot } from './DockItem'
import { Leaving } from '../motion/presence'
import { ChoiceChip, openedByOf, PlayerSheet, type SheetOpening } from './PlayerSheet'
import {
  CUSTOM_STEP,
  DEFAULT_CUSTOM_MINUTES,
  durationLabel,
  FACE_LABEL,
  MAX_MINUTES,
  MIN_MINUTES,
  nextStep,
  parseMinutes,
  presetsWith,
} from './sleepTimer'
import { elapsedInWords } from './timeInWords'
import { ANNOUNCEMENTS } from './PlayerProvider'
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
 * The sheet (014 FR-001 to FR-004) holds, in order: with a timer running, the
 * time left, «Вимкнути» and the extensions («+5 хв», «+15 хв», or «До кінця
 * наступного розділу»); the presets, native radios (011 R5), with the last
 * custom time among them; and «Свій час», a spinbutton between «−» and «+»
 * with «Запустити». A preset or «Запустити» applies and closes the sheet;
 * pressing the chip that is already chosen starts the timer over, as the menu
 * did. An extension keeps the sheet open and focus on its button, and says the
 * new state through the player's one status region, because nothing else
 * would: the countdown is never live.
 */
export function SleepTimerControl() {
  const { choice, face, name } = useSleepTimer()
  const { setSleepTimer, announce } = usePlayer()
  const [opening, setOpening] = useState<SheetOpening | null>(null)
  const opener = useRef<HTMLButtonElement>(null)

  const running = choice !== 'off'
  // «Таймер 23:41» and «Таймер: до кінця розділу» are the pill's old faces;
  // the dock has room for the clock and for «До кінця», and for nothing more.
  const shown = choice === 'chapter' ? 'До кінця' : face.slice(FACE_LABEL.length + 1)

  return (
    <>
      <DockSlot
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
        expanded={opening !== null}
        onClick={(event) => setOpening(openedByOf(event))}
        reset={
          running
            ? {
                name: 'Вимкнути таймер сну',
                onReset: () => {
                  setSleepTimer('off')
                  announce(ANNOUNCEMENTS.sleepTimerOff)
                },
              }
            : undefined
        }
      />

      <Leaving open={opening !== null}>
        <TimerSheet
          opener={opener}
          openedBy={opening ?? 'keyboard'}
          onClose={() => setOpening(null)}
        />
      </Leaving>
    </>
  )
}

const NEXT_CHAPTER_LABEL = 'До кінця наступного розділу'
const LIMIT_NOTE = 'Не більше 8 годин.'
const RANGE_NOTE = 'Від 1 хвилини до 8 годин.'

function TimerSheet({
  opener,
  openedBy,
  onClose,
}: {
  opener: React.RefObject<HTMLElement | null>
  openedBy: SheetOpening
  onClose: () => void
}) {
  const { state, setSleepTimer, extendSleepTimer } = usePlayer()
  const { choice, face, ends, canAdd5, canAdd15 } = useSleepTimer()
  const group = useId()
  const limitNoteId = useId()
  const checked = useRef<HTMLInputElement>(null)
  const firstChip = useRef<HTMLInputElement>(null)
  const turnOff = useRef<HTMLButtonElement>(null)
  const running = choice !== 'off'

  // Read once, as the sheet opens (014 R3).
  const [custom] = useState(readCustomMinutes)
  const presets = presetsWith(custom)

  // The first chip when none is chosen, so the first arrow key already moves
  // within the group; the chosen one otherwise (R5). A running time that is
  // no chip (the custom time it was started with has been replaced since) has
  // none to focus either.
  const initialFocus = running && presets.includes(choice) ? checked : firstChip

  const lastChapter =
    state.book !== null &&
    state.book.chapters[state.book.chapters.length - 1]?.position === state.chapterPosition

  const atLimit = choice !== 'chapter' && running && !canAdd15

  function choose(value: number | 'chapter') {
    setSleepTimer(value)
  }

  function extension(by: 5 | 15, allowed: boolean) {
    if (allowed) {
      extendSleepTimer(by)
    }
  }

  return (
    <PlayerSheet
      title="Таймер сну"
      opener={opener}
      onClose={onClose}
      initialFocus={initialFocus}
      openedBy={openedBy}
    >
      {running && (
        <div className="sheet__status">
          <div>
            <p className="sheet__status-label">
              {choice === 'chapter' ? 'Зупиниться' : 'Зупиниться через'}
            </p>
            <p className="sheet__status-value">
              {choice !== 'chapter'
                ? face.slice(FACE_LABEL.length + 1)
                : ends === 2
                  ? 'в кінці наступного розділу'
                  : 'в кінці розділу'}
            </p>
          </div>
          <button
            ref={turnOff}
            type="button"
            className="sheet__button"
            onClick={() => {
              setSleepTimer('off')
              onClose()
            }}
          >
            Вимкнути
          </button>

          {choice !== 'chapter' && (
            <div className="sheet__extend">
              <button
                type="button"
                className="sheet__button"
                aria-disabled={canAdd5 ? undefined : true}
                aria-describedby={canAdd5 ? undefined : limitNoteId}
                onClick={() => extension(5, canAdd5)}
              >
                +5 хв
              </button>
              <button
                type="button"
                className="sheet__button"
                aria-disabled={canAdd15 ? undefined : true}
                aria-describedby={canAdd15 ? undefined : limitNoteId}
                onClick={() => extension(15, canAdd15)}
              >
                +15 хв
              </button>
              {atLimit && (
                <p id={limitNoteId} className="sheet__extend-note">
                  {LIMIT_NOTE}
                </p>
              )}
            </div>
          )}

          {choice === 'chapter' && ends === 1 && !lastChapter && (
            <div className="sheet__extend">
              <button
                type="button"
                className="sheet__button"
                onClick={() => {
                  extendSleepTimer('chapter')
                  // The button goes with the extension, and focus with it.
                  turnOff.current?.focus()
                }}
              >
                {NEXT_CHAPTER_LABEL}
              </button>
            </div>
          )}
        </div>
      )}

      <fieldset className="sheet__group">
        <legend className="visually-hidden">Зупинити через</legend>
        <div className="chips chips--timer">
          {presets.map((value, index) => (
            <ChoiceChip
              key={value}
              name={group}
              label={value === 'chapter' ? 'До кінця розділу' : durationLabel(value)}
              note={value === custom ? 'свій' : undefined}
              className={
                value === 'chapter' ? 'chip--chapter' : value === custom ? 'chip--own' : undefined
              }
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

      <CustomRow
        initial={custom ?? DEFAULT_CUSTOM_MINUTES}
        onStart={(minutes) => {
          setSleepTimer(minutes)
          writeCustomMinutes(minutes)
          onClose()
        }}
      />
    </PlayerSheet>
  )
}

/**
 * «Свій час» (014 FR-002, research R2): an APG spinbutton between «−» and «+»,
 * and «Запустити». Digits only, read as minutes; the arrows and the buttons
 * move to the next multiple of 5. Not live: the field's own value text, which
 * says the value in words, is read when it has focus.
 *
 * The box is one label around the digits and «хв», both centred in it as a
 * unit (018 FR-028, research R13), so a press anywhere in the box focuses the
 * field. Under it, only while the value is out of range, the reason, which is
 * then the field's description (FR-029); a value that is fine has no line.
 */
function CustomRow({ initial, onStart }: { initial: number; onStart: (minutes: number) => void }) {
  const legendId = useId()
  const readoutId = useId()
  const field = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(String(initial))
  const parsed = parseMinutes(text)
  // Where the buttons and keys step from: what is typed, even when it is out of range.
  const current = text === '' ? 0 : Number(text)

  function set(minutes: number) {
    setText(String(Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, minutes))))
  }

  function start() {
    if (parsed.ok) {
      onStart(parsed.minutes)
    } else {
      field.current?.focus()
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'ArrowUp':
        set(nextStep(current, 1))
        break
      case 'ArrowDown':
        set(nextStep(current, -1))
        break
      case 'PageUp':
        set(current + 60)
        break
      case 'PageDown':
        set(current - 60)
        break
      case 'Home':
        set(MIN_MINUTES)
        break
      case 'End':
        set(MAX_MINUTES)
        break
      case 'Enter':
        start()
        break
      default:
        return
    }

    event.preventDefault()
  }

  const atMin = current <= MIN_MINUTES
  const atMax = current >= MAX_MINUTES

  return (
    <fieldset className="sheet__group timer-custom">
      <legend id={legendId} className="sheet__legend">
        Свій час
      </legend>
      <div className="timer-custom__row">
        <button
          type="button"
          className="player__button timer-custom__step"
          aria-label={`Менше на ${CUSTOM_STEP} хвилин`}
          aria-disabled={atMin ? true : undefined}
          onClick={() => {
            if (!atMin) {
              set(nextStep(current, -1))
            }
          }}
        >
          <MinusIcon size={20} className="player__icon" />
        </button>

        <label className="timer-custom__field">
          <input
            ref={field}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            role="spinbutton"
            className="timer-custom__input"
            size={Math.max(2, text.length)}
            value={text}
            aria-labelledby={legendId}
            aria-describedby={parsed.ok ? undefined : readoutId}
            aria-valuemin={MIN_MINUTES}
            aria-valuemax={MAX_MINUTES}
            aria-valuenow={parsed.ok ? parsed.minutes : undefined}
            aria-valuetext={parsed.ok ? elapsedInWords(parsed.minutes * 60) : undefined}
            aria-invalid={parsed.ok ? undefined : true}
            onChange={(event) => setText(event.target.value.replace(/\D/g, ''))}
            onKeyDown={onKeyDown}
          />
          <span className="timer-custom__unit" aria-hidden="true">
            хв
          </span>
        </label>

        <button
          type="button"
          className="player__button timer-custom__step"
          aria-label={`Більше на ${CUSTOM_STEP} хвилин`}
          aria-disabled={atMax ? true : undefined}
          onClick={() => {
            if (!atMax) {
              set(nextStep(current, 1))
            }
          }}
        >
          <PlusIcon size={20} className="player__icon" />
        </button>

        <button type="button" className="sheet__button sheet__button--primary" onClick={start}>
          Запустити
        </button>
      </div>
      {!parsed.ok && (
        <p id={readoutId} className="timer-custom__readout">
          {RANGE_NOTE}
        </p>
      )}
    </fieldset>
  )
}
