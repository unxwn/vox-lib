import { useId, useRef, useState } from 'react'
import { InfoIcon, SpeedIcon } from '../components/icons'
import { Leaving } from '../motion/presence'
import { DockSlot } from './DockItem'
import { ChoiceChip, openedByOf, PlayerSheet, type SheetOpening } from './PlayerSheet'
import { DEFAULT_RATE, PLAYBACK_RATES, rateLabel } from './playbackRate'
import { usePlayer } from './usePlayer'

/**
 * «Швидкість»: the dock's speed item and the bar's speed button, and the one
 * sheet either of them opens (011 FR-004, FR-005, FR-008).
 *
 * Seven segments, 0,5× to 2×, native radios so the arrows are a live preview
 * of each speed. Any choice applies at once and the sheet stays, with focus on
 * the chosen segment, so a listener can try a speed and another without
 * reopening it (2026-12-08). It closes with its close button, Escape or a
 * press outside, and never on a choice, unlike the sleep timer's. The speed is
 * remembered on this device by the provider, as it always was.
 */
export function SpeedControl({ variant }: { variant: 'dock' | 'bar' }) {
  const { state, setRate, announce } = usePlayer()
  const [opening, setOpening] = useState<SheetOpening | null>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const label = rateLabel(state.rate)
  const name = `Швидкість: ${label}`

  return (
    <>
      {variant === 'dock' ? (
        <DockSlot
          buttonRef={opener}
          icon={<SpeedIcon size={22} className="dock-item__icon" />}
          word={<span className="dock-item__word">{label}</span>}
          name={name}
          on={state.rate !== 1}
          opens
          expanded={opening !== null}
          onClick={(event) => setOpening(openedByOf(event))}
          reset={
            state.rate === DEFAULT_RATE
              ? undefined
              : {
                  name: 'Скинути швидкість до 1×',
                  onReset: () => {
                    setRate(DEFAULT_RATE)
                    announce(`Швидкість: ${rateLabel(DEFAULT_RATE)}.`)
                  },
                }
          }
        />
      ) : (
        // The bar's own button: the gauge and the rate on a pill, named by the
        // state like the dock item, and drawn only where the bar has room
        // (the caller hides it below 40em, where the expanded view has it).
        <button
          ref={opener}
          type="button"
          className="player__pill player__rate player__wide-only"
          aria-label={name}
          aria-haspopup="dialog"
          aria-expanded={opening !== null}
          onClick={(event) => setOpening(openedByOf(event))}
        >
          <SpeedIcon size={22} className="player__icon" />
          {label}
        </button>
      )}

      <Leaving open={opening !== null}>
        <SpeedSheet
          opener={opener}
          openedBy={opening ?? 'keyboard'}
          onClose={() => setOpening(null)}
        />
      </Leaving>
    </>
  )
}

function SpeedSheet({
  opener,
  openedBy,
  onClose,
}: {
  opener: React.RefObject<HTMLElement | null>
  openedBy: SheetOpening
  onClose: () => void
}) {
  const { state, setRate } = usePlayer()
  const group = useId()
  const checked = useRef<HTMLInputElement>(null)

  return (
    <PlayerSheet
      title="Швидкість"
      opener={opener}
      onClose={onClose}
      initialFocus={checked}
      openedBy={openedBy}
      className="speed-sheet"
    >
      <fieldset className="sheet__group">
        <legend className="visually-hidden">Швидкість відтворення</legend>
        {/*
          One row of equal segments, one per speed, in ascending order, so the
          arrow keys walk the speeds in order. 1× is the bold one, captioned,
          because it is where every listener starts and comes back to.
        */}
        <div className="chips chips--speed">
          {PLAYBACK_RATES.map((rate) => (
            <ChoiceChip
              key={rate}
              name={group}
              label={rateLabel(rate)}
              note={rate === DEFAULT_RATE ? 'звичайна' : undefined}
              className={rate === DEFAULT_RATE ? 'chip--default' : undefined}
              checked={rate === state.rate}
              radio={rate === state.rate ? checked : undefined}
              onSelect={() => setRate(rate)}
            />
          ))}
        </div>
      </fieldset>
      <p className="sheet__tip">
        <InfoIcon size={16} className="sheet__tip-icon" />
        Запам'ятовується на цьому пристрої.
      </p>
    </PlayerSheet>
  )
}
