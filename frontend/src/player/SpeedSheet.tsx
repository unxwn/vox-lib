import { useId, useRef, useState } from 'react'
import { SpeedIcon } from '../components/icons'
import { DockItem } from './DockItem'
import { ChoiceChip, PlayerSheet } from './PlayerSheet'
import { PLAYBACK_RATES, rateLabel } from './playbackRate'
import { usePlayer } from './usePlayer'

/**
 * «Швидкість»: the dock's speed item and the bar's speed button, and the one
 * sheet either of them opens (011 FR-004, FR-005, FR-008).
 *
 * Seven chips, 0,5× to 2×, native radios so the arrows are a live preview of
 * each speed. A press, a tap or Enter on a chip applies it and closes the
 * sheet; the arrow keys and Space only change the value, and the sheet stays
 * for as long as the listener is still choosing. The speed is remembered on
 * this device by the provider, as it always was.
 */
export function SpeedControl({ variant }: { variant: 'dock' | 'bar' }) {
  const { state } = usePlayer()
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)
  const label = rateLabel(state.rate)
  const name = `Швидкість: ${label}`

  return (
    <>
      {variant === 'dock' ? (
        <DockItem
          buttonRef={opener}
          icon={<SpeedIcon size={22} className="dock-item__icon" />}
          word={<span className="dock-item__word">{label}</span>}
          name={name}
          on={state.rate !== 1}
          opens
          expanded={open}
          onClick={() => setOpen(true)}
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
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <SpeedIcon size={22} className="player__icon" />
          {label}
        </button>
      )}

      {open && <SpeedSheet opener={opener} onClose={() => setOpen(false)} />}
    </>
  )
}

function SpeedSheet({
  opener,
  onClose,
}: {
  opener: React.RefObject<HTMLElement | null>
  onClose: () => void
}) {
  const { state, setRate } = usePlayer()
  const group = useId()
  const checked = useRef<HTMLInputElement>(null)

  return (
    <PlayerSheet title="Швидкість" opener={opener} onClose={onClose} initialFocus={checked}>
      <fieldset className="sheet__group">
        <legend className="visually-hidden">Швидкість відтворення</legend>
        <div className="chips">
          {PLAYBACK_RATES.map((rate) => (
            <ChoiceChip
              key={rate}
              name={group}
              label={rateLabel(rate)}
              checked={rate === state.rate}
              radio={rate === state.rate ? checked : undefined}
              onSelect={() => setRate(rate)}
              onCommit={onClose}
            />
          ))}
        </div>
      </fieldset>
      <p className="sheet__hint">Запам'ятовується на цьому пристрої.</p>
    </PlayerSheet>
  )
}
