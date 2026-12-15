import { NavLink } from 'react-router'
import { HistoryIcon, LibraryIcon, NoteIcon } from '../components/icons'

/**
 * The three views of «Моя бібліотека» as one segmented bar (021 R10, contracts/ui.md
 * §11). Each is an address, so they are links and the current one says so with
 * `aria-current="page"`; `end` on the library keeps `/library/history` from marking
 * «Книжки» as current too.
 */
export function LibraryNav() {
  return (
    <nav className="library-nav" aria-label="Розділи бібліотеки">
      <NavLink to="/library" end className="library-nav__link">
        <LibraryIcon size={18} />
        Книжки
      </NavLink>
      <NavLink to="/library/history" className="library-nav__link">
        <HistoryIcon size={18} />
        Історія
      </NavLink>
      <NavLink to="/library/notes" className="library-nav__link">
        <NoteIcon size={18} />
        Нотатки
      </NavLink>
    </nav>
  )
}
