import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useSession } from '../account/useSession'
import {
  changeNote,
  createNote,
  readNotes,
  removeNote,
  type Note,
  type NoteFields,
  type NoteRemoval,
  type NoteWrite,
} from '../api/notes'
import { dropOtherAccounts } from './noteDraft'

/** What is known about one book's notes. */
export type NotesEntry = {
  status: 'loading' | 'ready' | 'failed'
  /** In book order. Empty until the first read lands. */
  notes: readonly Note[]
}

type Store = {
  /** The signed-in address everything below belongs to. */
  account: string | null
  entries: Readonly<Record<string, NotesEntry>>
}

export type NotesContextValue = {
  /** The store as the current session sees it: empty for anyone it does not belong to. */
  store: Store
  /**
   * Reads one book's notes on behalf of `account`, who is signed in. A list
   * already held stays on screen while the read is made.
   */
  read: (slug: string, account: string) => void
  create: (slug: string, account: string, fields: NoteFields) => Promise<NoteWrite>
  /** Replaces a note's chapter, moment and text; it takes its new place in book order at once. */
  change: (slug: string, account: string, id: string, fields: NoteFields) => Promise<NoteWrite>
  remove: (slug: string, account: string, id: string) => Promise<NoteRemoval>
  /**
   * Keeps what is held, and what shows it, for as long as the person is
   * writing, after the session has ended under them. Returns the release.
   */
  hold: () => () => void
  /** The session has ended and something is still being written: the notes stay on screen. */
  kept: boolean
  /** Something is being written or edited, whoever is signed in (a draft is restored only when nothing is). */
  writing: boolean
}

export const NotesContext = createContext<NotesContextValue | null>(null)

const empty = (account: string | null): Store => ({ account, entries: {} })

/** Chapter, then moment, then the time it was written: the server's order, kept here for a note just made. */
function inBookOrder(notes: readonly Note[]): Note[] {
  return [...notes].sort(
    (a, b) =>
      a.chapterPosition - b.chapterPosition ||
      a.offsetSeconds - b.offsetSeconds ||
      Date.parse(a.createdAt) - Date.parse(b.createdAt),
  )
}

/**
 * The notes of every book this page has shown, shared by the player's tab and
 * the book page's section so a note saved in the player is on the page behind
 * it at once (011 R12). In memory and nowhere else: they are the server's, and
 * a read is one request.
 *
 * It belongs to one signed-in address. When the session ends or another person
 * signs in, everything is dropped (FR-013), and an answer to a request made for
 * the previous address is ignored when it lands. Every call takes the account as
 * an argument and switches to it first: a consumer's effect runs before this
 * provider's own, which would otherwise still hold the previous address and
 * drop the answer as stale (CLAUDE.md).
 *
 * One exception to dropping everything: while a note is being written or
 * edited, the sheet and the in-place edit hold the store (`hold`). A session
 * that ends under them would otherwise unmount them and throw the text away,
 * where the contract is that the save fails in words and the text stays
 * (011 spec, edge cases). Nothing is kept for somebody else: the hold counts
 * only while nobody is signed in.
 *
 * Drafts of a note that could not be saved live in `sessionStorage` (013) and
 * are bound to the account that wrote them: signing in as somebody else drops
 * every draft that is not theirs (`dropOtherAccounts`), and `writing` tells the
 * restore that something is open and it must not replace it.
 */
export function NotesProvider({ children }: { children: ReactNode }) {
  const { session, refresh } = useSession()
  const account = session.state === 'signedIn' ? session.email : null

  const [holds, setHolds] = useState(0)
  const kept = account === null && holds > 0
  const [view, setView] = useState<Store>(() => empty(account))
  // The latest store, for the handlers and the promises, which run between renders.
  const latest = useRef<Store>(view)
  // Bumped by every read and every change of a book's notes, so only the
  // newest read of a book may replace what is held.
  const generation = useRef<Record<string, number>>({})

  const commit = useCallback((next: Store) => {
    latest.current = next
    setView(next)
  }, [])

  const switchTo = useCallback(
    (next: string | null) => {
      if (latest.current.account === next) {
        return
      }

      generation.current = {}
      commit(empty(next))
    },
    [commit],
  )

  useEffect(() => {
    // Somebody else signing in is the end of a draft the previous person kept
    // (FR-012), before anything can draw it.
    if (account !== null) {
      dropOtherAccounts(account)
    }

    if (!kept) {
      switchTo(account)
    }
  }, [account, kept, switchTo])

  const hold = useCallback(() => {
    let released = false

    setHolds((count) => count + 1)

    return () => {
      if (!released) {
        released = true
        setHolds((count) => count - 1)
      }
    }
  }, [])

  const put = useCallback(
    (slug: string, owner: string, entry: NotesEntry) => {
      if (latest.current.account !== owner) {
        return
      }

      commit({ ...latest.current, entries: { ...latest.current.entries, [slug]: entry } })
    },
    [commit],
  )

  const sessionEnded = useCallback(() => void refresh(), [refresh])

  const read = useCallback(
    (slug: string, owner: string) => {
      switchTo(owner)

      const mine = (generation.current[slug] = (generation.current[slug] ?? 0) + 1)
      const held = latest.current.entries[slug]

      put(slug, owner, {
        status: held?.status === 'ready' ? 'ready' : 'loading',
        notes: held?.notes ?? [],
      })

      void readNotes(slug).then((answer) => {
        if (generation.current[slug] !== mine || latest.current.account !== owner) {
          return
        }

        if (answer.state === 'signedOut') {
          sessionEnded()
          return
        }

        const kept = latest.current.entries[slug]

        put(
          slug,
          owner,
          answer.state === 'read'
            ? { status: 'ready', notes: answer.body.items }
            : // A failed refresh leaves what is already shown standing.
              { status: kept?.notes.length ? 'ready' : 'failed', notes: kept?.notes ?? [] },
        )
      })
    },
    [put, sessionEnded, switchTo],
  )

  /** Applies a change to a book's list once it is known, and retires any read still in flight. */
  const apply = useCallback(
    (slug: string, owner: string, update: (notes: readonly Note[]) => Note[]) => {
      generation.current[slug] = (generation.current[slug] ?? 0) + 1

      const held = latest.current.entries[slug]

      if (held?.status === 'ready') {
        put(slug, owner, { status: 'ready', notes: update(held.notes) })
      } else {
        // Nothing complete to change yet: ask again, and the answer has it.
        read(slug, owner)
      }
    },
    [put, read],
  )

  const create = useCallback<NotesContextValue['create']>(
    async (slug, owner, note) => {
      switchTo(owner)

      const written = await createNote(slug, note)

      if (written.result === 'done') {
        apply(slug, owner, (notes) => inBookOrder([...notes, written.note]))
      } else if (written.result === 'signedOut') {
        sessionEnded()
      }

      return written
    },
    [apply, sessionEnded, switchTo],
  )

  const change = useCallback<NotesContextValue['change']>(
    async (slug, owner, id, fields) => {
      switchTo(owner)

      const written = await changeNote(slug, id, fields)

      if (written.result === 'done') {
        // Sorted again: a changed moment or chapter moves the note (FR-009).
        apply(slug, owner, (notes) =>
          inBookOrder(notes.map((held) => (held.id === id ? written.note : held))),
        )
      } else if (written.result === 'gone') {
        apply(slug, owner, (notes) => notes.filter((held) => held.id !== id))
      } else if (written.result === 'signedOut') {
        sessionEnded()
      }

      return written
    },
    [apply, sessionEnded, switchTo],
  )

  const remove = useCallback<NotesContextValue['remove']>(
    async (slug, owner, id) => {
      switchTo(owner)

      const removal = await removeNote(slug, id)

      if (removal === 'done') {
        apply(slug, owner, (notes) => notes.filter((held) => held.id !== id))
      } else if (removal === 'signedOut') {
        sessionEnded()
      }

      return removal
    },
    [apply, sessionEnded, switchTo],
  )

  // Until the effect has caught up with a new address, nothing of the old one is shown.
  const store = kept || view.account === account ? view : empty(account)

  const value = useMemo(
    () => ({ store, read, create, change, remove, hold, kept, writing: holds > 0 }),
    [store, read, create, change, remove, hold, kept, holds],
  )

  return <NotesContext value={value}>{children}</NotesContext>
}

/**
 * One book's notes, read when the caller mounts for a signed-in person (unless
 * `refresh` is false, for a caller that only writes), and the calls that change
 * them.
 */
export function useBookNotes(slug: string, { refresh = true }: { refresh?: boolean } = {}) {
  const context = useContext(NotesContext)
  const { session } = useSession()

  if (context === null) {
    throw new Error('useBookNotes was called outside NotesProvider.')
  }

  const { store, read, create, change, remove, kept, writing } = context
  const email = session.state === 'signedIn' ? session.email : null

  useEffect(() => {
    if (email !== null && refresh) {
      read(slug, email)
    }
    // Once per mount, book and person: a read that fails leaves the entry
    // failed, and listing it here would ask again, forever.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [email, slug])

  const entry = store.entries[slug]

  return {
    /** Nobody signed in, or nothing asked for yet: there is no list to show. */
    signedIn: email !== null,
    /** The session has ended under a note being written: what is open stays, nothing new is offered. */
    kept,
    /** Something is being written or edited, by anyone's sheet or edit, signed in or not. */
    writing,
    /**
     * The address the store belongs to: the signed-in one, or while `kept` the
     * one the session had when it ended, which is what a draft is bound to.
     */
    account: store.account,
    status: entry?.status ?? 'loading',
    notes: entry?.notes ?? [],
    // A person who is not signed in has no notes to change; the answer is the
    // one the server would give, without asking.
    create: (fields: NoteFields) =>
      email === null
        ? Promise.resolve<NoteWrite>({ result: 'signedOut' })
        : create(slug, email, fields),
    change: (id: string, fields: NoteFields) =>
      email === null
        ? Promise.resolve<NoteWrite>({ result: 'signedOut' })
        : change(slug, email, id, fields),
    remove: (id: string) =>
      email === null ? Promise.resolve<NoteRemoval>('signedOut') : remove(slug, email, id),
  }
}

/**
 * Holds the notes on screen while `active`, so that a session that ends under
 * a sheet or an edit does not unmount it with its text (see `NotesProvider`).
 */
export function useKeepNotes(active: boolean) {
  const context = useContext(NotesContext)

  if (context === null) {
    throw new Error('useKeepNotes was called outside NotesProvider.')
  }

  const { hold } = context

  useEffect(() => (active ? hold() : undefined), [active, hold])
}
