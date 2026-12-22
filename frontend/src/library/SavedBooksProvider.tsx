import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useSession } from '../account/useSession'
import { readSavedBook, removeSavedBook, saveBook } from '../api/library'
import {
  INITIAL,
  press,
  readAnswered,
  reading,
  settled,
  type Entry,
  type Message,
} from './savedIntent'

/**
 * Who said what about a book: the sentence, and the toggle that was pressed, so
 * only that one speaks (ui section 3).
 */
type Said = { message: Message; by: string }

type Store = {
  /** The signed-in address everything below belongs to. */
  account: string | null
  entries: Readonly<Record<string, Entry>>
  said: Readonly<Record<string, Said>>
}

export type SavedBooksContextValue = {
  /** The store as the current session sees it: empty for anyone it does not belong to. */
  store: Store
  /** A toggle pressed. `account` is who is signed in, as the caller just learned it. */
  press: (slug: string, by: string, account: string) => void
  /**
   * Asks the API for one book's state on behalf of `account`, who is signed
   * in. The answer is dropped if a press has made it stale.
   */
  read: (slug: string, account: string) => void
  /**
   * Records what is now known to be stored for a book, for `account`, without a request: a
   * removal from the library page or its undo has just written it (023). The toggles of the
   * book (the hero's, the player's) then agree at once. Ignored for another address.
   */
  learn: (slug: string, account: string, saved: boolean) => void
}

export const SavedBooksContext = createContext<SavedBooksContextValue | null>(null)

const empty = (account: string | null): Store => ({ account, entries: {}, said: {} })

/**
 * The saved state of every book this page has shown a toggle for, shared by
 * all the toggles so the hero and the player agree at once (FR-006). In
 * memory and nowhere else: a save is one press the person can repeat.
 *
 * It belongs to one signed-in address. When the session ends or another
 * person signs in, every entry is dropped (FR-030), and an answer to a request
 * made for the previous address is ignored when it lands. The one thing kept
 * across the change is the sentence saying the session ended, which is exactly
 * what the change is.
 *
 * The transitions are `savedIntent.ts`; this holds them, makes the requests
 * and says who pressed.
 */
export function SavedBooksProvider({ children }: { children: ReactNode }) {
  const { session, refresh } = useSession()
  const account = session.state === 'signedIn' ? session.email : null

  const [view, setView] = useState<Store>(() => empty(account))
  // The latest store, for the handlers and the promises, which run between renders.
  const latest = useRef<Store>(view)

  // Who pressed last, per book: the follow-up of a run of presses is theirs to
  // announce, not the first presser's.
  const lastBy = useRef<Record<string, string>>({})

  const commit = useCallback((next: Store) => {
    latest.current = next
    setView(next)
  }, [])

  const switchTo = useCallback(
    (next: string | null) => {
      if (latest.current.account === next) {
        return
      }

      const kept = Object.fromEntries(
        Object.entries(latest.current.said).filter(([, said]) => said.message === 'signedOut'),
      )

      commit({ account: next, entries: {}, said: kept })
    },
    [commit],
  )

  useEffect(() => {
    switchTo(account)
  }, [account, switchTo])

  const change = useCallback(
    (slug: string, owner: string, update: (entry: Entry) => Entry) => {
      if (latest.current.account !== owner) {
        return
      }

      commit({
        ...latest.current,
        entries: {
          ...latest.current.entries,
          [slug]: update(latest.current.entries[slug] ?? INITIAL),
        },
      })
    },
    [commit],
  )

  const say = useCallback(
    (slug: string, owner: string, said: Said | undefined) => {
      if (latest.current.account !== owner && said?.message !== 'signedOut') {
        return
      }

      const rest = Object.fromEntries(
        Object.entries(latest.current.said).filter(([key]) => key !== slug),
      )

      commit({ ...latest.current, said: said === undefined ? rest : { ...rest, [slug]: said } })
    },
    [commit],
  )

  // The one request in flight for a book, and the one that follows it when the
  // person pressed again meanwhile. Every settle goes back through `settled`.
  const send = useCallback(
    async function sendNow(slug: string, owner: string, first: string, sent: boolean) {
      const outcome = sent ? await saveBook(slug) : await removeSavedBook(slug)

      if (latest.current.account !== owner) {
        // Another identity now. The answer is about the one that ended.
        if (outcome === 'signedOut') {
          say(slug, owner, { message: 'signedOut', by: lastBy.current[slug] ?? first })
        }

        return
      }

      const before = latest.current.entries[slug] ?? INITIAL
      const step = settled(before, sent, outcome)
      const by = lastBy.current[slug] ?? first

      change(slug, owner, () => step.entry)

      if (step.message !== undefined) {
        say(slug, owner, { message: step.message, by })
      }

      if (outcome === 'signedOut') {
        void refresh()
      }

      if (step.send) {
        void sendNow(slug, owner, first, step.entry.intended)
      }
    },
    [change, refresh, say],
  )

  const pressed = useCallback(
    (slug: string, by: string, owner: string) => {
      switchTo(owner)
      lastBy.current[slug] = by

      const step = press(latest.current.entries[slug] ?? INITIAL)

      // A message is cleared as the next press starts, so the same sentence
      // twice is heard twice.
      say(slug, owner, undefined)
      change(slug, owner, () => step.entry)

      if (step.send) {
        void send(slug, owner, by, step.entry.intended)
      }
    },
    [change, say, send, switchTo],
  )

  const read = useCallback(
    (slug: string, owner: string) => {
      // A toggle's effect runs before this provider's own, so the address may
      // not have been taken yet.
      switchTo(owner)

      const { presses, sending } = latest.current.entries[slug] ?? INITIAL

      change(slug, owner, reading)

      void readSavedBook(slug).then((state) => {
        change(slug, owner, (entry) =>
          readAnswered(
            entry,
            { presses, sending },
            state === 'saved' ? true : state === 'notSaved' ? false : null,
          ),
        )
      })
    },
    [change, switchTo],
  )

  const learn = useCallback(
    (slug: string, owner: string, saved: boolean) => {
      change(slug, owner, (entry) => ({
        ...entry,
        status: 'known',
        confirmed: saved,
        intended: saved,
      }))
    },
    [change],
  )

  // Until the effect has caught up with a new address, nothing of the old one is shown.
  const store = view.account === account ? view : empty(account)

  const value = useMemo(
    () => ({ store, press: pressed, read, learn }),
    [store, pressed, read, learn],
  )

  return <SavedBooksContext value={value}>{children}</SavedBooksContext>
}
