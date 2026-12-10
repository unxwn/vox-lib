import { VolumeIcon, VolumeMutedIcon } from '../components/icons'
import { usePlayer, useVolume } from './usePlayer'
import { afterArrow, muteActionName, percentInWords, percentLabel, sliderValue } from './volume'

/**
 * «Гучність»: a speaker button and a slider in one named group (015 FR-003,
 * contracts/ui.md section 1). Drawn only where the provider says it is offered,
 * which is a hovering fine pointer whose browser honours volume writes.
 *
 * Two variants and never both at once: `bar` sits in the bar between the clock
 * and the speed while the view is closed and the window is at least 60em wide,
 * with the percent in a bubble over the thumb only while the slider has focus
 * (FR-008); `view` is a row of its own in the expanded view, with the percent
 * always shown (FR-009).
 *
 * The button's name is the action, «Вимкнути звук» or «Увімкнути звук», with no
 * `aria-pressed`, as play and pause are: «Вимкнути звук, натиснуто» would be
 * ambiguous. The slider is «Рівень гучності» and not «Гучність», which the
 * group already says, so a screen reader does not read the word twice. The
 * percent beside it is `aria-hidden` for the same reason: the slider's value
 * text says it in words. The range steps by one, so a drag is smooth, and the
 * arrows are ours, by five (`afterArrow`); Home, End and the Page keys are the
 * native range's. Nothing outside these two controls handles a key (FR-012).
 */
export function VolumeControl({ variant }: { variant: 'bar' | 'view' }) {
  const { setVolume, toggleMute } = usePlayer()
  const { choice, offered } = useVolume()

  if (!offered) {
    return null
  }

  const value = sliderValue(choice)
  const Icon = value === 0 ? VolumeMutedIcon : VolumeIcon

  return (
    <div
      role="group"
      aria-label="Гучність"
      className={`volume volume--${variant}${variant === 'bar' ? ' player__roomy-only' : ''}`}
      data-muted={value === 0 ? '' : undefined}
    >
      <button
        type="button"
        className="player__button volume__mute"
        aria-label={muteActionName(choice)}
        onClick={toggleMute}
      >
        <Icon size={variant === 'bar' ? 22 : 24} className="player__icon" />
      </button>

      <span className="volume__track">
        <input
          type="range"
          className="volume__slider"
          min={0}
          max={100}
          step={1}
          value={value}
          aria-label="Рівень гучності"
          aria-valuetext={percentInWords(value)}
          onChange={(event) => setVolume(Number(event.currentTarget.value))}
          onKeyDown={(event) => {
            const next = afterArrow(value, event.key)

            if (next !== null) {
              event.preventDefault()
              setVolume(next)
            }
          }}
        />
        {variant === 'bar' && (
          <span
            className="volume__bubble"
            aria-hidden="true"
            // Over the thumb: half a native thumb in from the track's start, then
            // the share of what remains. Set here and not through a custom
            // property, because every var() in the stylesheets names a token.
            style={{ left: `calc(0.5rem + (100% - 1rem) * ${value / 100})` }}
          >
            {percentLabel(value)}
          </span>
        )}
      </span>

      {variant === 'view' && (
        <span className="volume__value" aria-hidden="true">
          {percentLabel(value)}
        </span>
      )}
    </div>
  )
}
