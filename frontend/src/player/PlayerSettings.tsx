import { useId, useRef, useState } from 'react'
import { SkipStepIcon } from '../components/icons'
import { Leaving } from '../motion/presence'
import { DockItem } from './DockItem'
import { ChoiceChip, openedByOf, PlayerSheet, type SheetOpening } from './PlayerSheet'
import { SKIP_CHOICES, type SkipIntervals } from './skipIntervals'
import { usePlayer } from './usePlayer'

/**
 * «Перемотка»: the dock's skip-step item and the sheet it opens (011 FR-007).
 * It replaces 006's gear button and its «Налаштування програвача» sheet and
 * keeps what that held and nothing about speed, which has a sheet of its own:
 * two groups of native radios, «Назад» and «Вперед», each a choice among 5, 10,
 * 15 and 30 seconds (FR-026 of 006).
 *
 * A choice applies at once and is remembered on this device (FR-030 of 006), so
 * the skip buttons' drawings and names follow while the sheet is still open.
 * There is no confirm step and a choice does not close the sheet, because the
 * two groups are set together: it closes by its close button, Escape or a press
 * outside, and focus goes back to the dock item.
 *
 * The item's name carries both steps, which its word cannot: the visible word
 * is «Крок», which the name «Крок перемотки: …» begins with (WCAG 2.5.3). The
 * canvas draws «Перемотка», which is 71px wide at the dock's size and does not
 * fit five items at any phone width.
 */
export function SkipStepControl() {
  const { skipIntervals } = usePlayer()
  const [opening, setOpening] = useState<SheetOpening | null>(null)
  const opener = useRef<HTMLButtonElement>(null)

  return (
    <>
      <DockItem
        buttonRef={opener}
        icon={<SkipStepIcon size={22} className="dock-item__icon" />}
        word={<span className="dock-item__word">Крок</span>}
        name={`Крок перемотки: назад ${skipIntervals.back} секунд, вперед ${skipIntervals.forward} секунд`}
        opens
        expanded={opening !== null}
        onClick={(event) => setOpening(openedByOf(event))}
      />

      <Leaving open={opening !== null}>
        <SkipStepSheet
          opener={opener}
          openedBy={opening ?? 'keyboard'}
          onClose={() => setOpening(null)}
        />
      </Leaving>
    </>
  )
}

function SkipStepSheet({
  opener,
  openedBy,
  onClose,
}: {
  opener: React.RefObject<HTMLElement | null>
  openedBy: SheetOpening
  onClose: () => void
}) {
  const { skipIntervals, setSkipIntervals } = usePlayer()
  // On open, focus lands on the checked choice of the back group, so the first
  // arrow key already changes it (006 SC-007: six keystrokes for both).
  const firstGroup = useRef<HTMLInputElement>(null)

  return (
    <PlayerSheet
      title="Крок перемотки"
      className="skip-sheet"
      opener={opener}
      onClose={onClose}
      initialFocus={firstGroup}
      openedBy={openedBy}
    >
      <IntervalGroup
        legend="Назад"
        value={skipIntervals.back}
        radio={firstGroup}
        onChoose={(back) => setSkipIntervals({ ...skipIntervals, back })}
      />
      <IntervalGroup
        legend="Вперед"
        value={skipIntervals.forward}
        onChoose={(forward) => setSkipIntervals({ ...skipIntervals, forward })}
      />
    </PlayerSheet>
  )
}

function IntervalGroup({
  legend,
  value,
  radio,
  onChoose,
}: {
  legend: string
  value: SkipIntervals['back']
  /** Attached to the checked chip, for the group that takes the sheet's focus. */
  radio?: React.RefObject<HTMLInputElement | null>
  onChoose: (seconds: number) => void
}) {
  const name = useId()

  return (
    <fieldset className="sheet__group">
      <legend className="sheet__legend">{legend}</legend>
      <div className="chips chips--short">
        {SKIP_CHOICES.map((seconds) => (
          <ChoiceChip
            key={seconds}
            name={name}
            label={`${seconds} с`}
            checked={seconds === value}
            radio={seconds === value ? radio : undefined}
            onSelect={() => onChoose(seconds)}
          />
        ))}
      </div>
    </fieldset>
  )
}
