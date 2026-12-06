import { useEffect, useId, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { StatusRegion } from './StatusRegion'
import { signOut as endSession } from '../api/account'
import { useSession } from '../account/useSession'
import { usePlayer } from '../player/usePlayer'

/** How long signing out waits for the position to be saved (contracts/player.md section 6). */
const SAVE_BEFORE_SIGN_OUT_MS = 2_000

/**
 * The banner's account slot: who is signed in, on every page.
 *
 * The specification raises a shared device as an edge case: a person has to be
 * able to tell whether they are still signed in, and a screen reader user has
 * to be able to tell without hunting. So this is a named landmark carrying the
 * address, not an avatar in a corner.
 *
 * Signed out it offers one way in rather than two. The sign-in page is where
 * the choice between signing in and registering is made, and it already carries
 * that link; offering both here asked the visitor to decide which of them they
 * were before the site had told them anything about itself.
 *
 * Two things about its shape are requirements rather than layout (FR-008).
 *
 * **It is last in the banner.** The session is read after the document loads,
 * so whatever this slot resolves into appears a moment after the page settles.
 * Last means nothing a visitor has already tabbed past can move underneath
 * them: every tab stop before this one is identical in both states.
 *
 * **It reserves its size while loading, and holds nothing focusable there.**
 * The box is the same height before and after, so no element on the page shifts
 * when the answer lands; and because the loading state contains no control, the
 * tab ring gains stops at the end rather than changing in the middle. Rendering
 * "sign in" and swapping it for "sign out" a moment later would be worse still:
 * a change of state a screen reader announces, about nothing.
 */
export function SessionMenu() {
  const { session, refresh } = useSession()
  const { state, pauseAndSave, toggle, clear } = usePlayer()
  const [signedOut, setSignedOut] = useState(false)
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLElement>(null)
  const avatar = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const { pathname } = useLocation()
  const [seenPath, setSeenPath] = useState(pathname)

  // The session can end without «Вийти»: it expires, or a refresh finds it was
  // ended in another tab. The panel goes with it, so it does not come back
  // open after the next sign-in, and the listeners below detach.
  if (open && session.state !== 'signedIn') {
    setOpen(false)
  }

  // Following a link in the panel, or a step back or forward, changes the
  // address and the panel goes with it: left open it would sit over the page
  // the person just arrived at.
  if (seenPath !== pathname) {
    setSeenPath(pathname)
    setOpen(false)
  }

  /*
    Escape and a click elsewhere, listened for on the document only while the
    panel is open.

    A click elsewhere gives focus back to the avatar unless the click put it
    somewhere of the person's choosing: pressing a link or a field elsewhere
    must land there, but a click on plain text would otherwise drop focus on the
    body or on main, and the next Tab would start from wherever that is. The
    check waits a turn, because the browser moves focus for a press after the
    pointerdown that reports it.

    Only when focus was in the menu before the click: focus that was already
    somewhere else is not the menu's to move. And without scrolling, because
    the avatar is in the banner and the click may be far down the page.
  */
  useEffect(() => {
    if (!open) {
      return
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        avatar.current?.focus()
      }
    }

    function onPointerDown(event: PointerEvent) {
      if (container.current?.contains(event.target as Node)) {
        return
      }

      const hadFocus = container.current?.contains(document.activeElement) ?? false

      setOpen(false)

      if (!hadFocus) {
        return
      }

      // Not cancelled when the panel closes, which is the very next thing to
      // happen; once the avatar is gone the ref is empty and this does nothing.
      window.setTimeout(() => {
        const active = document.activeElement

        if (active === null || active === document.body || active.matches('[tabindex="-1"]')) {
          avatar.current?.focus({ preventScroll: true })
        }
      })
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  async function signOut() {
    const wasPlaying = state.playing

    // The position is saved while the session still lets it be, but a slow
    // network never holds the person on a device they want to leave.
    await Promise.race([
      pauseAndSave(),
      new Promise<void>((resolve) => window.setTimeout(resolve, SAVE_BEFORE_SIGN_OUT_MS)),
    ])

    const ended = await endSession()

    // Playback stops and the player region goes with the session, so a shared
    // device is not left playing somebody else's book, and nothing of theirs
    // stays queued to be sent later. Only when the session did go: a failed
    // request leaves the person signed in, and listening if they were.
    if (ended.ok) {
      clear()
    } else if (wasPlaying) {
      toggle()
    }

    await refresh()
    setSignedOut(true)

    // Closes after «Вийти» either way. Signed out, the avatar has gone with the
    // session; still signed in, focus goes back to it rather than to the body.
    setOpen(false)

    if (!ended.ok) {
      avatar.current?.focus()
    }
  }

  return (
    <nav
      ref={container}
      className="session-menu"
      aria-label="Обліковий запис"
      onBlur={(event) => {
        // Tabbing out of the panel closes it. A blur towards nothing is a click
        // on plain text, which the document listener above deals with.
        const next = event.relatedTarget

        if (open && next !== null && !event.currentTarget.contains(next)) {
          setOpen(false)
        }
      }}
    >
      {/*
        The landmark is present from the first render, before the session is
        known. Rendering nothing until it arrives and then adding a navigation
        landmark means the landmark list changes under a screen reader user a
        moment after the page settles, which is exactly the sort of thing that
        makes a page feel unreliable to navigate.
      */}
      <div className="session-menu__slot" data-session={session.state}>
        {session.state === 'loading' ? null : session.state === 'signedIn' ? (
          <>
            <button
              ref={avatar}
              type="button"
              className="session-menu__avatar"
              aria-label={`Обліковий запис: ${session.email}`}
              aria-expanded={open}
              aria-controls={panelId}
              onClick={() => setOpen((current) => !current)}
            >
              {session.email.charAt(0).toLocaleUpperCase('uk')}
            </button>
            {/*
              In the document whenever somebody is signed in, so aria-controls
              always points at something; `hidden` while closed, so nothing in
              it is on screen, in the tab ring or under an axe run.
            */}
            <div id={panelId} className="session-menu__panel" hidden={!open}>
              <p className="session-menu__who">{session.email}</p>
              {/*
                A link to the person's own books. Pressing it on the page it
                names changes no address, so the panel is closed by the press
                itself and focus goes back to the avatar rather than into the
                hidden panel.
              */}
              <p>
                <NavLink
                  to="/library"
                  className="session-menu__link"
                  onClick={() => {
                    setOpen(false)

                    if (pathname === '/library') {
                      avatar.current?.focus()
                    }
                  }}
                >
                  Моя бібліотека
                </NavLink>
              </p>
              {/*
                A button in a form, never a link. No request that changes state
                may use a method a browser will follow from a link: a prefetching
                client or an accelerator would sign the person out without being
                asked.
              */}
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  void signOut()
                }}
              >
                <button type="submit">Вийти</button>
              </form>
            </div>
          </>
        ) : (
          <Link to="/sign-in">Увійти</Link>
        )}
      </div>

      {/* FR-033: signing out is a change of state a sighted person notices, so
          it is announced rather than only shown. */}
      <StatusRegion tone="status">
        {signedOut && session.state === 'anonymous' && <p>Ви вийшли з облікового запису.</p>}
      </StatusRegion>
    </nav>
  )
}
