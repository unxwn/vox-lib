import { NavLink } from 'react-router'
import { HistoryIcon, LibraryIcon, NoteIcon } from '../components/icons'

/**
 * The signed-in person's three places, for the avatar's panel and the phone drawer
 * alike (021 R7, contracts/ui.md §9): «Моя бібліотека» as the primary row, then the
 * history and the notes across books. One list for both hosts means the two cannot
 * drift; each host keeps its own close and focus rules through `onFollow`, which
 * is told the address that was pressed. `end` on the library keeps
 * `/library/history` from marking it current too, and the current row says so
 * with `aria-current="page"` and a bar at its start, a shape as well as a colour.
 */
export function AccountLinks({ onFollow }: { onFollow: (to: string) => void }) {
  return (
    <ul className="account-links">
      <li>
        <NavLink
          to="/library"
          end
          className="account-links__row account-links__primary"
          onClick={() => onFollow('/library')}
        >
          <LibraryIcon size={20} />
          Моя бібліотека
        </NavLink>
      </li>
      <li>
        <NavLink
          to="/library/history"
          className="account-links__row"
          onClick={() => onFollow('/library/history')}
        >
          <HistoryIcon size={20} />
          Історія прослуховування
        </NavLink>
      </li>
      <li>
        <NavLink
          to="/library/notes"
          className="account-links__row"
          onClick={() => onFollow('/library/notes')}
        >
          <NoteIcon size={20} />
          Мої нотатки
        </NavLink>
      </li>
    </ul>
  )
}
