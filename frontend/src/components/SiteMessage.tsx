import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router'
import { toast } from 'sonner'
import { useSession } from '../account/useSession'
import { focusMainHeading } from './focusMainHeading'
import { ClockIcon, SignOutIcon } from './icons'
import { useKeepClearOfToast } from './useKeepClearOfToast'

/** The id of the saved-book toast (`library/savedToasts.tsx`), which says the session ended too. */
const SAVED_TOAST = 'saved-book'

/**
 * Says that the session changed (021 R9, contracts/ui.md section 13): the person
 * signed out, or the session ended under them. It draws nothing of its own; the
 * message is a toast through the site's one Toaster, with the closing message's
 * options, so it is announced once by the toast region, stays until it goes (no
 * timer) and goes on its ×, on Escape inside it, on a change of address and on
 * sign-in.
 *
 * Sonner calls a toast's `onDismiss` for a dismissal made by script as well as for
 * the ×, so the ones made here are marked and the × is told by their absence.
 */
export function SiteMessage() {
  const { notice, dismissNotice } = useSession()
  const location = useLocation()

  // Read when a notice appears and when the address changes, without making either
  // an input of the other's effect.
  const here = useRef(location)
  const shown = useRef<{ id: string; notice: string } | null>(null)
  const appearedAt = useRef<string | null>(null)
  const endedByScript = useRef(new Set<string>())

  useEffect(() => {
    here.current = location
  })

  useEffect(() => {
    if (notice === null) {
      if (shown.current !== null) {
        endedByScript.current.add(shown.current.id)
        toast.dismiss(shown.current.id)
        shown.current = null
      }

      appearedAt.current = null
      return
    }

    if (shown.current?.notice === notice) {
      return
    }

    // A message replaces the one it succeeds, and the saved-book toast that said the
    // same thing in other words (FR-036).
    if (shown.current !== null) {
      endedByScript.current.add(shown.current.id)
      toast.dismiss(shown.current.id)
    }

    if (notice === 'expired') {
      toast.dismiss(SAVED_TOAST)
    }

    const { pathname, search, key } = here.current
    const id = `session-${Date.now()}`

    shown.current = { id, notice }
    appearedAt.current = key

    toast(
      notice === 'signedOut'
        ? 'Ви вийшли з облікового запису.'
        : 'Сеанс завершився. Увійдіть знову, щоб продовжити.',
      {
        id,
        duration: Infinity,
        closeButton: true,
        icon:
          notice === 'signedOut' ? (
            <SignOutIcon size={20} className="player__icon" />
          ) : (
            <ClockIcon size={20} className="player__icon" />
          ),
        classNames: { toast: 'toast--session' },
        onDismiss: (dismissed) => {
          if (endedByScript.current.delete(String(dismissed.id))) {
            return
          }

          shown.current = null
          dismissNotice()
          focusMainHeading()
        },
        action:
          notice === 'signedOut' ? (
            <Link to="/sign-in" className="toast__link">
              Увійти знову
            </Link>
          ) : (
            <Link
              to={`/sign-in?returnTo=${encodeURIComponent(pathname + search)}&reason=expired`}
              className="toast__link"
            >
              Увійти
            </Link>
          ),
      },
    )
  }, [notice, dismissNotice])

  // A new address ends the message. Compared with the address it appeared at, so a read
  // that fails during a navigation keeps its message.
  useEffect(() => {
    if (notice !== null && appearedAt.current !== null && appearedAt.current !== location.key) {
      dismissNotice()
    }
  }, [location.key, notice, dismissNotice])

  // Escape inside the toast goes the way its × does.
  useEffect(() => {
    if (notice === null) {
      return
    }

    function onEscape(event: KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        event.target instanceof Element &&
        event.target.closest('.toast--session') !== null
      ) {
        dismissNotice()
        focusMainHeading()
      }
    }

    document.addEventListener('keydown', onEscape)

    return () => document.removeEventListener('keydown', onEscape)
  }, [notice, dismissNotice])

  useKeepClearOfToast(notice !== null, '.toast--session')

  return null
}
