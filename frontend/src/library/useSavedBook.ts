import { useContext, useEffect, useId } from 'react'
import { useSession } from '../account/useSession'
import { SavedBooksContext } from './SavedBooksProvider'
import { INITIAL } from './savedIntent'

/** The sentences of ui section 3, by name. */
export const SAVED_MESSAGES = {
  added: 'Додано до моєї бібліотеки',
  removed: 'Прибрано з моєї бібліотеки',
  saveFailed: 'Не вдалося зберегти книжку. Перевірте з’єднання та спробуйте ще раз.',
  removeFailed: 'Не вдалося прибрати книжку. Перевірте з’єднання та спробуйте ще раз.',
  saveGone: 'Цієї книжки більше немає в каталозі, тож її не вдалося зберегти.',
  signedOut: 'Сеанс завершився. Увійдіть, щоб зберігати книжки.',
} as const

export type SavedBook = {
  /** `known` once the stored state has been read or written for this visit. */
  status: 'unknown' | 'reading' | 'known'
  /** What is on screen: the state the latest press asked for. */
  saved: boolean
  /** Presses on behalf of the signed-in `account`, as the caller has just learned it. */
  press: (account: string) => void
  /** The sentence for this toggle's own status region, or empty. */
  message: string
  /**
   * Reads the stored state for the signed-in `account` if it has not been
   * read. For a toggle that asked to read `lazy`, when a person shows interest.
   */
  load: (account: string) => void
}

/**
 * One book's saved state, shared with every other toggle for it. Reads it when
 * the toggle mounts for a signed-in person: always, for the book page's, which
 * makes a save from another device show on the next visit; only when still
 * unknown, for the player's, which never needs to ask about a book a page has
 * already shown. A `lazy` toggle never reads on its own, for a card among
 * twenty that most people will not touch: it reads when asked to `load`.
 */
export function useSavedBook(
  slug: string,
  { refresh, lazy = false }: { refresh: boolean; lazy?: boolean },
): SavedBook {
  const context = useContext(SavedBooksContext)
  const { session } = useSession()
  const instance = useId()

  if (context === null) {
    throw new Error('useSavedBook was called outside SavedBooksProvider.')
  }

  const { store, press, read } = context
  const entry = store.entries[slug] ?? INITIAL
  // The address, not just whether somebody is signed in: a direct change from
  // one person to another reads again, for the new one (FR-030).
  const email = session.state === 'signedIn' ? session.email : null
  const unknown = entry.status === 'unknown'

  useEffect(() => {
    if (!lazy && email !== null && (refresh || unknown)) {
      read(slug, email)
    }
    // Once per mount and book, not once per answer: a read that fails leaves the
    // state unknown, and listing `unknown` here would ask again, forever.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [email, slug])

  const said = store.said[slug]

  return {
    status: entry.status,
    saved: entry.intended,
    press: (account) => press(slug, instance, account),
    message: said?.by === instance ? SAVED_MESSAGES[said.message] : '',
    load: (account) => {
      if (unknown) {
        read(slug, account)
      }
    },
  }
}
