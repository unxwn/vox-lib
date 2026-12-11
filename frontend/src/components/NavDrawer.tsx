import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { useSession } from '../account/useSession'
import { useSignOut } from '../account/useSignOut'
import { SITE_NAME } from '../brand'
import { reportBugHref } from '../feedback/reportBug'
import { topLayerExitSupported } from '../motion/motion'
import { useLeaving } from '../motion/presence'
import {
  AboutIcon,
  AuthorsIcon,
  BugIcon,
  CatalogueIcon,
  CloseIcon,
  LibraryIcon,
  MailIcon,
} from './icons'

type NavDrawerProps = {
  /** «Меню», which opened the drawer and gets focus back when it closes. */
  opener: React.RefObject<HTMLElement | null>
  /** The drawer has closed itself (Escape, the close button, the backdrop, a link). */
  onClose: () => void
  /** The person signed out here, so the page can say so after the drawer is gone. */
  onSignedOut: () => void
}

/**
 * The phone navigation (011 FR-023 to FR-025, research R7): a modal drawer from
 * the inline end holding the sections, the secondary links and the account.
 *
 * A native `<dialog>` opened with `showModal()`, for the reasons the player's
 * sheets are (PlayerSheet): the page behind is inert, focus is contained, and
 * Escape is the dialog's own `cancel`, none of it hand-written. It is rendered
 * only while open, so nothing in it is counted or reached while it is shut.
 *
 * **Every way of closing ends in the same place, with one exception, and at
 * once.** Escape, the close button, a press on the dimmed page and widening the
 * window past the phone layout all give focus back to «Меню» in the moment of
 * closing. Following a link to another page does not: that page takes focus as
 * any navigation does, and a drawer that pulled focus back to «Меню» a moment
 * later would take it from the page's heading. A link to the page already open
 * changes no address, so nothing else takes focus and it goes back to «Меню»
 * like the rest. Under a `<Leaving>` the dialog is closed, `inert` and handed
 * back at that moment and stays mounted only so its picture can slide out, as a
 * `PlayerSheet` does (019 FR-017, R5); asked for again while it slides out, it
 * is shown again with its close button focused.
 *
 * It is opaque (`--surface-chrome`), as every region that holds text has to be
 * (CLAUDE.md: axe stops at the first background it cannot read).
 */
export function NavDrawer({ opener, onClose, onSignedOut }: NavDrawerProps) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const { leaving, exitRef } = useLeaving()
  const exits = topLayerExitSupported()
  const attach = useCallback(
    (node: HTMLDialogElement | null) => {
      dialog.current = node

      if (exits) {
        exitRef(node)
      }
    },
    [exitRef, exits],
  )
  const closeButton = useRef<HTMLButtonElement>(null)
  const pressedBackdrop = useRef(false)
  const leavingPage = useRef(false)
  const signingOut = useRef(false)
  const { pathname } = useLocation()
  const { session } = useSession()
  const signOut = useSignOut()

  // Shown here and focused here, not with `autoFocus`: React focuses before the
  // dialog is shown, when nothing inside it can take focus (CLAUDE.md).
  function show() {
    if (dialog.current?.open === false) {
      dialog.current.showModal()
    }

    closeButton.current?.focus()
  }

  const givenBack = useRef(false)

  useEffect(() => {
    // Strict mode runs the cleanup below once at mount; that hand-back does not count.
    givenBack.current = false
    show()
  }, [])

  // Focus goes back to «Меню» once, as the dialog closes; for a drawer that
  // unmounts at once, in the cleanup, which runs after it has left the
  // document: while it is still the modal one the opener is inert.
  function giveBack() {
    if (givenBack.current) {
      return
    }

    givenBack.current = true

    if (!leavingPage.current && opener.current?.isConnected) {
      opener.current.focus()
    }
  }

  const handBack = useRef(giveBack)

  handBack.current = giveBack

  useEffect(() => () => handBack.current(), [])

  const wasLeaving = useRef(false)

  // A layout effect, so it runs before the presence hook's and the exit
  // transitions exist when that looks for them.
  useLayoutEffect(() => {
    const element = dialog.current

    if (element === null) {
      return
    }

    if (leaving) {
      wasLeaving.current = true

      if (element.open) {
        element.close()
      }

      giveBack()
      return
    }

    if (wasLeaving.current) {
      wasLeaving.current = false
      givenBack.current = false
      leavingPage.current = false
      show()
    }
    // Only a change of `leaving` is a close or a reopening.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [leaving])

  // The drawer is the phone layout's. Widening the window past it would leave a
  // modal drawer over a header that no longer has a «Меню» to close it from.
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 40em)')

    function onChange(event: MediaQueryListEvent) {
      if (event.matches) {
        onClose()
      }
    }

    wide.addEventListener('change', onChange)

    return () => wide.removeEventListener('change', onChange)
  }, [onClose])

  function outside(event: PointerEvent<HTMLDialogElement> | MouseEvent<HTMLDialogElement>) {
    const box = event.currentTarget.getBoundingClientRect()

    return (
      event.target === event.currentTarget &&
      (event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom)
    )
  }

  /** A link was followed: the drawer goes, and the page it leads to takes focus. */
  function follow(target: string) {
    leavingPage.current = target !== pathname
    onClose()
  }

  return (
    <dialog
      ref={attach}
      inert={leaving}
      data-leaving={leaving ? 'true' : undefined}
      className="nav-drawer"
      aria-label="Меню"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onPointerDown={(event) => {
        pressedBackdrop.current = outside(event)
      }}
      onClick={(event) => {
        if (pressedBackdrop.current && outside(event)) {
          onClose()
        }

        pressedBackdrop.current = false
      }}
    >
      <div className="nav-drawer__top">
        {/* The name again, for the eye: the header's own link is behind the
            dimmed page and the drawer is what is being read now. */}
        <span className="nav-drawer__brand" aria-hidden="true">
          {SITE_NAME}
        </span>
        <button
          ref={closeButton}
          type="button"
          className="nav-drawer__close"
          aria-label="Закрити меню"
          onClick={onClose}
        >
          <CloseIcon size={20} />
        </button>
      </div>

      <nav className="nav-drawer__nav" aria-label="Меню сайту">
        <ul className="nav-drawer__list">
          <DrawerLink to="/books" icon={<CatalogueIcon size={22} />} follow={follow}>
            Каталог
          </DrawerLink>
          <DrawerLink to="/authors" icon={<AuthorsIcon size={22} />} follow={follow}>
            Автори
          </DrawerLink>
          {session.state === 'signedIn' && (
            <DrawerLink to="/library" icon={<LibraryIcon size={22} />} follow={follow}>
              Моя бібліотека
            </DrawerLink>
          )}
          <DrawerLink to="/about" icon={<AboutIcon size={22} />} follow={follow}>
            Про проєкт
          </DrawerLink>
        </ul>

        <div className="nav-drawer__rule" aria-hidden="true" />

        <ul className="nav-drawer__list nav-drawer__list--more">
          <li>
            <Link
              className="nav-drawer__link nav-drawer__link--more"
              to="/feedback"
              onClick={() => follow('/feedback')}
            >
              <MailIcon size={22} />
              Написати нам
            </Link>
          </li>
          <li>
            <Link
              className="nav-drawer__link nav-drawer__link--more"
              to={reportBugHref(pathname)}
              onClick={() => follow('/feedback')}
            >
              <BugIcon size={22} />
              Повідомити про помилку
            </Link>
          </li>
        </ul>
      </nav>

      <div className="nav-drawer__account" role="group" aria-label="Ваш обліковий запис">
        {session.state === 'signedIn' ? (
          <>
            <div className="nav-drawer__who">
              <span className="nav-drawer__avatar" aria-hidden="true">
                {session.email.charAt(0).toLocaleUpperCase('uk')}
              </span>
              <span className="nav-drawer__email">{session.email}</span>
            </div>
            {/* A button in a form, never a link, for the reason the avatar's
                panel gives (SessionMenu): nothing that changes state may be
                reachable by a method a browser follows from a link. */}
            <form
              onSubmit={(event) => {
                event.preventDefault()

                // One request at a time: the form stays on screen while it is made.
                if (signingOut.current) {
                  return
                }

                signingOut.current = true

                // «Ви вийшли» only if the person did. A failed request leaves them
                // signed in, and the drawer closing is all the page then says.
                void signOut()
                  .then((ended) => {
                    if (ended) {
                      onSignedOut()
                    }
                  })
                  .finally(() => {
                    signingOut.current = false
                    onClose()
                  })
              }}
            >
              <button type="submit" className="nav-drawer__button">
                Вийти
              </button>
            </form>
          </>
        ) : (
          <>
            <Link
              className="nav-drawer__button nav-drawer__button--primary"
              to="/sign-in"
              onClick={() => follow('/sign-in')}
            >
              Увійти
            </Link>
            <Link className="nav-drawer__button" to="/register" onClick={() => follow('/register')}>
              Створити обліковий запис
            </Link>
          </>
        )}
      </div>
    </dialog>
  )
}

function DrawerLink({
  to,
  icon,
  follow,
  children,
}: {
  to: string
  icon: ReactNode
  follow: (target: string) => void
  children: ReactNode
}) {
  return (
    <li>
      <NavLink className="nav-drawer__link" to={to} onClick={() => follow(to)}>
        {icon}
        {children}
      </NavLink>
    </li>
  )
}
