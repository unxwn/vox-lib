import { useRef, useState } from 'react'
import { Leaving } from '../motion/presence'
import { MenuIcon } from './icons'
import { NavDrawer } from './NavDrawer'
import { StatusRegion } from './StatusRegion'
import { useHydrated } from '../useHydrated'

/**
 * The phone header's «Меню» (011 FR-022, FR-025, research R7).
 *
 * Until scripts run it is a link to the footer's site map, which holds every
 * destination the drawer does, so without scripts the menu still leads
 * everywhere. Once they do it is a button that opens the drawer and says
 * whether it is open. Like «Пошук» next to it, the control a person without
 * scripts has is a link first, and only becomes anything else when it can do
 * the better thing.
 *
 * It is drawn below 40em only; the stylesheet hides it from a wide screen,
 * where the navigation is in the header itself.
 *
 * The status line below is outside the drawer on purpose. Signing out closes
 * the drawer, and a live region that goes with the thing that announced it
 * says nothing, so the confirmation is announced from here, which stays. It is
 * for assistive technology only: the header's one line has no room to show it,
 * and a sighted person sees the drawer close and the page change.
 */
export function MenuButton() {
  const hydrated = useHydrated()
  const [open, setOpen] = useState(false)
  const [signedOut, setSignedOut] = useState(false)
  const button = useRef<HTMLButtonElement>(null)

  return (
    <>
      {hydrated ? (
        <button
          ref={button}
          type="button"
          className="site-menu-button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            setSignedOut(false)
            setOpen(true)
          }}
        >
          <MenuIcon size={22} />
          Меню
        </button>
      ) : (
        <a className="site-menu-button" href="#site-map">
          <MenuIcon size={22} />
          Меню
        </a>
      )}

      <Leaving open={open}>
        <NavDrawer
          opener={button}
          onClose={() => setOpen(false)}
          onSignedOut={() => setSignedOut(true)}
        />
      </Leaving>

      <div className="visually-hidden">
        <StatusRegion tone="status">
          {signedOut && <p>Ви вийшли з облікового запису.</p>}
        </StatusRegion>
      </div>
    </>
  )
}
