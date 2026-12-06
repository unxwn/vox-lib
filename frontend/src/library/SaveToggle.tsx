import { useId, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { readSession, useSession } from '../account/useSession'
import { StatusRegion } from '../components/StatusRegion'
import { BookmarkIcon } from '../components/icons'
import { useSavedBook } from './useSavedBook'

type SaveToggleProps = {
  slug: string
  /** The book page's hero, or the expanded player's row of actions. */
  variant: 'hero' | 'player'
}

/**
 * «Зберегти»: keep a book in the personal library, and take it out again
 * (008 contracts/ui.md sections 2 and 3, research R6 and R8).
 *
 * **One button in every state.** Its name and visible text never change, and
 * only its attributes and icon do, so focus on it survives the session
 * resolving, the state being read and every press. The name begins with the
 * visible text (WCAG 2.5.3) and does not carry the state, which `aria-pressed`
 * does; changing both would announce two changes for one.
 *
 * - Signed in, state known: `aria-pressed`, and the bookmark filled when saved.
 * - Signed in, state not yet read: neither attribute. A press saves, because
 *   «Зберегти» is what the button says, and removing something the person was
 *   never shown would undo what they did not see (FR-010).
 * - Anyone else, or a session not yet known: a disclosure, as the listen
 *   control is (005 FR-008). An unknown session is treated as anonymous until
 *   it resolves, and a press waits for it.
 *
 * Never `disabled` or `aria-disabled`. Focus is never moved by this control.
 * What happened is said by this instance's own polite region, and only when
 * this instance was the one pressed.
 */
export function SaveToggle({ slug, variant }: SaveToggleProps) {
  const { session } = useSession()
  const { pathname, search } = useLocation()
  const saved = useSavedBook(slug, { refresh: variant === 'hero' })
  const [open, setOpen] = useState(false)
  const explanationId = useId()

  const signedIn = session.state === 'signedIn'
  const known = signedIn && saved.status === 'known'

  async function activate() {
    if (session.state === 'signedIn') {
      saved.press(session.email)
      return
    }

    // The prerendered page and a page still loading do not know who is here.
    // Wait for the answer rather than act on the anonymous guess, then do what
    // the answer says: save for somebody signed in, explain for anybody else.
    if (session.state === 'loading') {
      const resolved = await readSession()

      if (resolved.state === 'signedIn') {
        saved.press(resolved.email)
        return
      }
    }

    setOpen((previous) => !previous)
  }

  const returnTo = encodeURIComponent(`${pathname}${search}`).replaceAll('%2F', '/')

  return (
    <div className={`save save--${variant}`}>
      <button
        type="button"
        className={variant === 'player' ? 'save__button player__pill' : 'save__button'}
        aria-label="Зберегти в мою бібліотеку"
        aria-pressed={known ? saved.saved : undefined}
        aria-expanded={signedIn ? undefined : open}
        aria-controls={signedIn ? undefined : explanationId}
        onClick={() => void activate()}
      >
        {/* Decorative: the text beside it says what it does. */}
        <BookmarkIcon
          size={variant === 'hero' ? 20 : 22}
          filled={known && saved.saved}
          className="save__icon"
        />
        Зберегти
      </button>

      {/* Directly after the button, so the next Tab reaches its links. */}
      {!signedIn && (
        <div id={explanationId} className="save__explanation" hidden={!open}>
          <p>Щоб зберігати книжки, увійдіть або створіть обліковий запис.</p>
          <p className="save__links">
            <Link to={`/sign-in?returnTo=${returnTo}`}>Увійти</Link>
            <Link to="/register">Створити обліковий запис</Link>
          </p>
        </div>
      )}

      <StatusRegion tone="status">{saved.message}</StatusRegion>
    </div>
  )
}
