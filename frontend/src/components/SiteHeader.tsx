import { Link, NavLink } from 'react-router'
import { HeaderSearch } from './HeaderSearch'
import { MenuButton } from './MenuButton'
import { SessionMenu } from './SessionMenu'
import { useSession } from '../account/useSession'
import { SITE_NAME } from '../brand'

/**
 * The banner, on every page, in the order a keyboard walks it.
 *
 * Source order is tab order here, and the order is the contract
 * (contracts/site-addresses.md): skip link, wordmark, navigation, search,
 * account. The account slot is last for the reason recorded in SessionMenu —
 * it is the only part that depends on who is looking, and nothing a visitor has
 * already passed may move when the answer arrives.
 *
 * **The skip link is first, and exists because of everything after it.** A
 * banner carrying navigation, search and account controls in front of the
 * content on every page is precisely the condition that makes a skip link worth
 * having: without one, reaching the first word of a book's page costs the same
 * six or seven stops on every page a visitor opens (FR-007).
 *
 * **On a phone the bar is one line (011 FR-022)**: the name, «Пошук» and «Меню».
 * The navigation and the account are in the markup and hidden by the
 * stylesheet below 40em, not removed, so there is one header and not two; what
 * they held is in the drawer «Меню» opens (NavDrawer), and without scripts
 * «Меню» is a link to the footer's site map. This reverses 006 FR-041's "no
 * burger", by the owner's decision: three links on a line of their own and the
 * account on a third made the bar taller than the first paragraph of the page.
 *
 * The order is still the contract. «Меню» is rendered by HeaderSearch beside
 * «Пошук», so on a phone the keyboard walks the name, «Пошук», «Меню», and then
 * the field when it is open, on its own line below: the order it is read. On a
 * wide screen «Меню» is not drawn and the order is the one above.
 *
 * «Моя бібліотека» is the last link of the navigation for a signed-in person
 * (011 FR-026). Being last is what lets it arrive after the session is read
 * without moving any link a visitor has already seen (R8), and its place is kept
 * from the first paint so nothing beside it moves either (020 R7.1).
 */
export function SiteHeader() {
  const { session } = useSession()

  return (
    <header className="site-header">
      <a className="skip-link" href="#main">
        Перейти до основного вмісту
      </a>

      {/*
        Readable text, not an image and not a background: the name has to be
        selectable, searchable and announced once, exactly as written (FR-002).
        The decorated ground repeats a mark dozens of times and is aria-hidden,
        so this is the only place the site says its own name out loud.
      */}
      <Link className="site-header__wordmark" to="/">
        {SITE_NAME}
      </Link>

      <nav className="site-nav" aria-label="Основна навігація">
        <ul>
          <li>
            <NavLink to="/books">Каталог</NavLink>
          </li>
          <li>
            <NavLink to="/authors">Автори</NavLink>
          </li>
          <li>
            <NavLink to="/about">Про проєкт</NavLink>
          </li>
          {/*
            The fourth item is always here (020 R7.1). For a visitor it is the same
            words in the same pill, invisible and hidden from assistive technology
            and the tab ring, so the row is the width it will be and the search
            field beside it never moves when the session says signed in. A hidden
            link would be one `visibility` rule from a phantom tab stop, so it is
            not a link until it is one.
          */}
          <li>
            {session.state === 'signedIn' ? (
              <NavLink className="arrives" to="/library">
                Моя бібліотека
              </NavLink>
            ) : (
              <span className="site-nav__kept" aria-hidden="true">
                Моя бібліотека
              </span>
            )}
          </li>
        </ul>
      </nav>

      {/*
        No box of its own on a wide screen; on a phone it holds «Пошук» and
        «Меню» on the header's one line, with the field wrapping below them.
      */}
      <div className="site-header__tools">
        <HeaderSearch beside={<MenuButton />} />

        <SessionMenu />
      </div>
    </header>
  )
}
