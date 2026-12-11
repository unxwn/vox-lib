import { useSyncExternalStore } from 'react'
import { Toaster } from 'sonner'
import { CloseIcon } from './icons'

const WIDE = '(min-width: 60em)'

/**
 * True while the expanded player's view is open on a screen wide enough for its cluster
 * (018 review T065). The view lies over the page and its dock is at the bottom, so a toast
 * at bottom centre would cover the item just pressed; at the top it covers no control.
 * `<html data-player-open>` is set by `Player.tsx` and has no event, so it is watched.
 */
function subscribe(notify: () => void) {
  const observer = new MutationObserver(notify)
  const query = window.matchMedia(WIDE)

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-player-open'],
  })
  query.addEventListener('change', notify)

  return () => {
    observer.disconnect()
    query.removeEventListener('change', notify)
  }
}

function viewIsOpenAndWide() {
  return 'playerOpen' in document.documentElement.dataset && window.matchMedia(WIDE).matches
}

/**
 * The one place the site's toasts are drawn (018 round 2, T058), bottom centre, and top
 * centre while the view is open on a wide screen.
 * Sonner owns the stack, the timers, the swipe and the polite live region; the
 * look is `toast.css`, which is why every toast is `unstyled` here and carries
 * the classes below.
 *
 * Mounted beside the footer and outside `#main`, the header and the footer, which
 * are the three things the expanded player makes `inert`, so a toast stays
 * reachable while the view is open. The region is named in Ukrainian, with no
 * hotkey in its name; the hotkey itself (Alt+T) still moves focus to it.
 */
export function Notifications() {
  const atTop = useSyncExternalStore(subscribe, viewIsOpenAndWide, () => false)

  return (
    <Toaster
      position={atTop ? 'top-center' : 'bottom-center'}
      customAriaLabel="Сповіщення"
      duration={4000}
      visibleToasts={3}
      // `toast.css` lifts the stack above the player's bar while one is on the page.
      offset={{ bottom: 'var(--space-4)', top: 'var(--space-4)' }}
      mobileOffset={{ bottom: 'var(--space-4)', left: 'var(--space-4)', right: 'var(--space-4)' }}
      icons={{ close: <CloseIcon size={20} className="player__icon" /> }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: 'Сховати повідомлення',
        classNames: {
          toast: 'toast',
          icon: 'toast__icon',
          content: 'toast__content',
          title: 'toast__title',
          actionButton: 'toast__button',
          closeButton: 'toast__close',
          error: 'toast--error',
        },
      }}
    />
  )
}
