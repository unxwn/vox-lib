import { useId, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { readSession, useSession } from '../account/useSession'
import { StatusRegion } from '../components/StatusRegion'
import { BookmarkIcon } from '../components/icons'
import { useSavedBook } from './useSavedBook'

type SaveToggleProps = {
  slug: string
  /** The book page's hero, or an item of the expanded player's dock. */
  variant: 'hero' | 'dock'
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
 *
 * In the player's dock (011 research R6) it is one item of a row of equal
 * ones: the same classes as the other items, and its word says the state, as
 * the dock's items do (FR-003): «Зберегти», then «Збережено» with the filled
 * bookmark. The name changes with it, because it has to contain the visible
 * word (WCAG 2.5.3, axe's `label-content-name-mismatch`), and `aria-pressed`
 * stays. The hero keeps one name for both states, for the reason above; the
 * dock's word is the one place the state is told in words to the eye.
 * The wrapper is `display: contents`, so the button is a cell of the dock and
 * the polite region a row under it that takes no height until it has
 * something to say. There is no explanation for a visitor: the player exists
 * only for someone signed in, and the one that outlives its session (the
 * session ended while the player stayed) has nothing to disclose, so the dock
 * item is never a disclosure.
 */
export function SaveToggle({ slug, variant }: SaveToggleProps) {
  const { session } = useSession()
  const { pathname, search } = useLocation()
  const saved = useSavedBook(slug, { refresh: variant === 'hero' })
  const [open, setOpen] = useState(false)
  const explanationId = useId()

  const signedIn = session.state === 'signedIn'
  const known = signedIn && saved.status === 'known'
  const dock = variant === 'dock'
  const isSaved = known && saved.saved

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

  // The prerender renders a page at its directory address, `/books/x/`, and
  // hydration does not repair an attribute that differs, so the trailing slash
  // is dropped here rather than left to depend on which render wrote the link.
  const returnTo = encodeURIComponent(`${pathname.replace(/(.)\/$/, '$1')}${search}`).replaceAll(
    '%2F',
    '/',
  )

  return (
    <div className={`save save--${variant}`}>
      <button
        type="button"
        className={variant === 'dock' ? 'save__button dock-item' : 'save__button'}
        aria-label={dock && isSaved ? 'Збережено в моїй бібліотеці' : 'Зберегти в мою бібліотеку'}
        aria-pressed={known ? saved.saved : undefined}
        aria-expanded={signedIn || dock ? undefined : open}
        aria-controls={signedIn || dock ? undefined : explanationId}
        onClick={() => void activate()}
      >
        {/* Decorative: the text beside it says what it does. */}
        <BookmarkIcon
          size={variant === 'hero' ? 20 : 22}
          filled={isSaved}
          className={variant === 'dock' ? 'save__icon dock-item__icon' : 'save__icon'}
        />
        {dock ? (
          <span className="dock-item__word">{isSaved ? 'Збережено' : 'Зберегти'}</span>
        ) : (
          'Зберегти'
        )}
      </button>

      {/* Directly after the button, so the next Tab reaches its links. */}
      {!signedIn && variant === 'hero' && (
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
