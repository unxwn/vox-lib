import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { CheckIcon, MoonIcon } from '../components/icons'
import { FACE_LABEL, SLEEP_CHOICES, SLEEP_LABELS, type SleepChoice } from './sleepTimer'
import { usePlayer, useSleepTimer } from './usePlayer'

/**
 * «Таймер»: the pill in the expanded view's row of actions and the menu it
 * opens (009 contracts/ui.md sections 2 to 4, research R7 to R9).
 *
 * The WAI-ARIA menu button pattern built from native buttons: six
 * `menuitemradio` items, one checked, so a screen reader says «1 з 6, вибрано»
 * and the arrow keys are what the menu answers to (FR-006, FR-007). Choosing
 * applies, closes and puts focus back on the pill in one step, which is also
 * what lets the same time be chosen again to start over, as a native select
 * could not. No type-ahead and no single-key shortcuts (005 FR-032).
 *
 * The pill's name is its `aria-label` and changes once a minute; its visible
 * face changes once a second. Nothing about it is live (FR-024): the countdown
 * and the choosing are never announced, focus returning to the pill reads the
 * new name. The menu is rendered only while open, so nothing in it is counted or
 * reached while it is shut, and it is opaque so axe can measure every item.
 *
 * Escape inside the menu stops there, as in `PlayerSettings`, so the player
 * region's own Escape does not collapse the expanded view behind it (FR-008).
 */
export function SleepTimerControl() {
  const { setSleepTimer } = usePlayer()
  const { choice, face, name } = useSleepTimer()
  const [open, setOpen] = useState(false)
  const [below, setBelow] = useState(false)
  const container = useRef<HTMLSpanElement>(null)
  const pill = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLUListElement>(null)
  const menuId = useId()

  const items = () =>
    Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])

  // Opening decides which side the menu takes, before it is painted: above the
  // pill, unless the room up to the top of the scrolling view is shorter than
  // the menu (research R9). Content overflowing the top of that scroller is
  // clipped and cannot be scrolled to. Then focus lands on the checked item,
  // done here rather than with `autoFocus` for the reason `PlayerSettings` gives.
  useLayoutEffect(() => {
    const element = menu.current
    const opener = pill.current

    if (!open || element === null || opener === null) {
      return
    }

    const top = opener.closest('.player__scroller')?.getBoundingClientRect().top ?? 0
    const room = opener.getBoundingClientRect().top - Math.max(top, 0)

    setBelow(room < element.offsetHeight + 8)
    element.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
  }, [open])

  // A press elsewhere closes the menu. Focus is given back to the pill only
  // when it was inside the menu and would otherwise fall to the page: a press
  // on a link or field must land there. The check waits a turn, because the
  // browser moves focus for a press after the pointerdown that reports it.
  useEffect(() => {
    if (!open) {
      return
    }

    function onPointerDown(event: PointerEvent) {
      if (container.current?.contains(event.target as Node)) {
        return
      }

      const hadFocus = container.current?.contains(document.activeElement) ?? false

      setOpen(false)

      if (hadFocus) {
        window.setTimeout(() => {
          const active = document.activeElement

          if (active === null || active === document.body) {
            pill.current?.focus({ preventScroll: true })
          }
        })
      }
    }

    document.addEventListener('pointerdown', onPointerDown)

    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  function close() {
    setOpen(false)
    pill.current?.focus()
  }

  function choose(value: SleepChoice) {
    setSleepTimer(value)
    close()
  }

  function onPillKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    const all = items()
    const at = all.indexOf(document.activeElement as HTMLElement)

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        all[(at + 1) % all.length]?.focus()
        return
      case 'ArrowUp':
        event.preventDefault()
        all[(at - 1 + all.length) % all.length]?.focus()
        return
      case 'Home':
        event.preventDefault()
        all[0]?.focus()
        return
      case 'End':
        event.preventDefault()
        all[all.length - 1]?.focus()
        return
      case 'Escape':
        // The view behind must not see this one (FR-008).
        event.stopPropagation()
        event.preventDefault()
        close()
        return
      case 'Tab':
        // The menu goes, and focus goes where Tab would have taken it from the
        // pill, which is where it would have gone from an item too, since the
        // items are not tab stops. Shift+Tab lands on the pill itself.
        pill.current?.focus()

        if (event.shiftKey) {
          event.preventDefault()
        }

        setOpen(false)
    }
  }

  return (
    <span ref={container} className="sleep-timer">
      <button
        ref={pill}
        type="button"
        className="player__pill sleep-timer__button"
        aria-label={name}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={onPillKeyDown}
      >
        <MoonIcon size={20} className="player__icon" />
        {/*
          Only «Таймер» is text. What follows it, the clock or «: до кінця
          розділу», is drawn from `data-value` by the stylesheet. WCAG 2.5.3
          asks the name to contain the visible label, and axe reads every
          visible text node as the label, the clock included: with the clock in
          the text the name would have to carry it too, and change every second
          (research R8). Generated content is neither text to axe nor part of
          the name, which is `aria-label` and says the same in words.
        */}
        <span className="sleep-timer__face" data-value={face.slice(FACE_LABEL.length)}>
          {FACE_LABEL}
        </span>
      </button>

      {open && (
        <ul
          ref={menu}
          id={menuId}
          role="menu"
          aria-label="Таймер сну"
          className={below ? 'sleep-timer__menu sleep-timer__menu--below' : 'sleep-timer__menu'}
          onKeyDown={onMenuKeyDown}
        >
          {SLEEP_CHOICES.map((value) => (
            <li key={value} role="none">
              <button
                type="button"
                role="menuitemradio"
                aria-checked={value === choice}
                tabIndex={-1}
                className="sleep-timer__item"
                onClick={() => choose(value)}
              >
                <span className="sleep-timer__check">
                  {value === choice && <CheckIcon size={18} />}
                </span>
                {SLEEP_LABELS[value]}
              </button>
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}
