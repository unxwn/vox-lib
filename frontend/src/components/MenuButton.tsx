import { useRef, useState } from 'react'
import { Leaving } from '../motion/presence'
import { MenuIcon } from './icons'
import { NavDrawer } from './NavDrawer'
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

 * Signing out is said by the site's toast (021 R9), which stays when the drawer
 * goes.
 */
export function MenuButton() {
  const hydrated = useHydrated()
  const [open, setOpen] = useState(false)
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
        <NavDrawer opener={button} onClose={() => setOpen(false)} />
      </Leaving>
    </>
  )
}
