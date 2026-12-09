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
import { clearHistory, readHistory, type ClearResult } from '../api/history'
import { deviceIdFor } from './device'
import { mergeById, type HistoryEvent, type WireEvent } from './event'
import { HistorySync } from './historySync'
import type { JumpCause, Place } from './places'
import { HistoryRecorder } from './recorder'

/** What is known about one book's history. */
export type HistoryEntry = {
  status: 'loading' | 'ready' | 'failed'
  /** Newest first. Empty until the first read lands. */
  items: readonly HistoryEvent[]
}

type Store = {
  /** The signed-in address everything below belongs to. */
  account: string | null
  entries: Readonly<Record<string, HistoryEntry>>
}

/**
 * The recorder's calls, each with the account they are made for as the first
 * argument. The player always passes the account it has, because this
 * provider's own effect learns it after the player's effects have run
 * (CLAUDE.md, provider effect ordering).
 */
export type HistoryRecording = {
  playing: (account: string, bookSlug: string, place: Place) => void
  progress: (account: string, place: Place) => void
  paused: (account: string, place: Place) => void
  chapterAdvanced: (account: string, place: Place) => void
  jumped: (account: string, bookSlug: string, from: Place, to: Place, cause: JumpCause) => void
  timerStopped: (account: string, place: Place) => void
  continued: (account: string, bookSlug: string, from: Place | null, to: Place) => void
  ended: (account: string, place: Place) => void
  /** The refresh's other half: commits a pause that has lasted long enough. */
  tick: () => void
  /** Commits a pending pause now: the page is hidden, or the person is signing out. */
  hidden: () => void
  bookChanged: () => void
}

/** What the player and the history's own views do, which never changes between renders. */
export type HistoryActions = {
  /** Reads one book's history on behalf of `account`, who is signed in. */
  read: (slug: string, account: string) => void
  record: HistoryRecording
  /**
   * Clears one book's history on behalf of `account`, who is signed in, and
   * shows it empty at once on success. A session that has ended is said so, and
   * the session is read again.
   */
  clear: (slug: string, account: string) => Promise<ClearResult>
  /** This browser's id for the account (research R9). */
  deviceId: (account: string) => string
  flush: (options?: { keepalive?: boolean }) => Promise<void>
  /** Signing out: drops what is queued and what is open, for this account. */
  forget: (account: string) => void
  /** The player is told it is playing, for the periodic delivery. */
  attach: (isPlaying: () => boolean) => () => void
}

const ActionsContext = createContext<HistoryActions | null>(null)
const StoreContext = createContext<Store | null>(null)

const empty = (account: string | null): Store => ({ account, entries: {} })

/**
 * The history of every book this page has shown, and the recorder and the
 * delivery behind it (012 research R11). In memory, with the queue in
 * `localStorage` (`historySync.ts`): the history is the server's, and a read is
 * one request.
 *
 * It belongs to one signed-in address. When the session ends or another person
 * signs in, everything is dropped, and an answer to a request made for the
 * previous address is ignored when it lands. Every call takes the account as an
 * argument and switches to it first, for the reason `NotesProvider` gives.
 *
 * It sits between the notes and the player, so the player can reach the
 * recorder through context, and it is split in two contexts so that the store
 * changing, which it does every few seconds while one listens, never
 * re-renders the player.
 */
export function HistoryProvider({ children }: { children: ReactNode }) {
  const { session, refresh } = useSession()
  const account = session.state === 'signedIn' ? session.email : null

  const [sync] = useState(() => new HistorySync())
  const [view, setView] = useState<Store>(() => empty(account))
  // The latest store, for the handlers and the promises, which run between renders.
  const latest = useRef<Store>(view)
  // Bumped by every read of a book, so only the newest may replace what is held.
  const generation = useRef<Record<string, number>>({})
  // Events recorded while a read was in flight, which the answer cannot hold yet.
  const fresh = useRef<Record<string, Map<string, HistoryEvent>>>({})
  // Who the recorder's open segment belongs to.
  const recording = useRef<string | null>(null)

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
      fresh.current = {}
      commit(empty(next))
    },
    [commit],
  )

  useEffect(() => {
    switchTo(account)
    sync.setAccount(account)
  }, [account, switchTo, sync])

  const put = useCallback(
    (slug: string, owner: string, entry: HistoryEntry) => {
      if (latest.current.account !== owner) {
        return
      }

      commit({ ...latest.current, entries: { ...latest.current.entries, [slug]: entry } })
    },
    [commit],
  )

  // The recorder hands events to `emit`, which queues them for delivery and puts
  // them in the open list. It reads `recording`, which the calls below set.
  const [recorder] = useState(
    () =>
      new HistoryRecorder({
        now: () => Date.now(),
        newId: () => crypto.randomUUID(),
        emit: () => {},
      }),
  )

  useEffect(() => {
    recorder.setEmit((slug: string, event: WireEvent) => {
      const owner = recording.current

      if (owner === null) {
        return
      }

      const deviceId = deviceIdFor(owner)
      const item: HistoryEvent = { ...event, deviceId }

      sync.record(owner, slug, deviceId, event)
      ;(fresh.current[slug] ??= new Map()).set(item.id, item)

      const held = latest.current.entries[slug]

      if (held !== undefined) {
        put(slug, owner, { ...held, items: mergeById(held.items, [item]) })
      }
    })
  }, [put, recorder, sync])

  const read = useCallback<HistoryActions['read']>(
    (slug, owner) => {
      switchTo(owner)

      const mine = (generation.current[slug] = (generation.current[slug] ?? 0) + 1)
      const held = latest.current.entries[slug]

      fresh.current[slug] = new Map()
      put(slug, owner, {
        status: held?.status === 'ready' ? 'ready' : 'loading',
        items: held?.items ?? [],
      })

      void readHistory(slug).then((answer) => {
        if (generation.current[slug] !== mine || latest.current.account !== owner) {
          return
        }

        if (answer.state === 'signedOut') {
          void refresh()
          return
        }

        const kept = latest.current.entries[slug]
        const queued = sync
          .queued(owner, slug)
          .map((entry): HistoryEvent => ({ ...entry.event, deviceId: entry.deviceId }))
        const recent = [...(fresh.current[slug]?.values() ?? [])]

        if (answer.state === 'read') {
          put(slug, owner, {
            status: 'ready',
            items: mergeById(answer.body.items, queued, recent),
          })
        } else {
          // A failed refresh leaves what is already shown standing.
          const items = mergeById(kept?.items ?? [], queued, recent)

          put(slug, owner, { status: items.length > 0 ? 'ready' : 'failed', items })
        }

        fresh.current[slug] = new Map()
      })
    },
    [put, refresh, switchTo, sync],
  )

  const clear = useCallback<HistoryActions['clear']>(
    async (slug, owner) => {
      switchTo(owner)

      const result = await clearHistory(slug)

      if (latest.current.account !== owner) {
        return result
      }

      if (result === 'signedOut') {
        void refresh()
      } else if (result === 'done') {
        // A read still in flight would bring back what was just cleared.
        generation.current[slug] = (generation.current[slug] ?? 0) + 1
        fresh.current[slug] = new Map()
        sync.dropBook(owner, slug)
        recorder.bookCleared(slug)
        put(slug, owner, { status: 'ready', items: [] })
      }

      return result
    },
    [put, recorder, refresh, switchTo, sync],
  )

  const record = useMemo<HistoryRecording>(() => {
    /** The recorder, for `owner`: one that was recording for somebody else forgets them first. */
    const forOwner = (owner: string) => {
      if (recording.current !== owner) {
        recorder.reset()
        recording.current = owner
      }

      return recorder
    }

    return {
      playing: (owner, slug, place) => forOwner(owner).playing(slug, place),
      progress: (owner, place) => forOwner(owner).progress(place),
      paused: (owner, place) => forOwner(owner).paused(place),
      chapterAdvanced: (owner, place) => forOwner(owner).chapterAdvanced(place),
      jumped: (owner, slug, from, to, cause) => forOwner(owner).jumped(slug, from, to, cause),
      timerStopped: (owner, place) => forOwner(owner).timerStopped(place),
      continued: (owner, slug, from, to) => forOwner(owner).continued(slug, from, to),
      ended: (owner, place) => forOwner(owner).ended(place),
      tick: () => recorder.tick(),
      hidden: () => recorder.hidden(),
      bookChanged: () => recorder.bookChanged(),
    }
  }, [recorder])

  const actions = useMemo<HistoryActions>(
    () => ({
      read,
      clear,
      record,
      deviceId: (owner) => deviceIdFor(owner),
      flush: (options) => sync.flush(options),
      forget: (owner) => {
        recorder.reset()
        recording.current = null
        sync.forget(owner)
      },
      attach: (isPlaying) => sync.start(isPlaying, () => recorder.hidden()),
    }),
    [clear, read, record, recorder, sync],
  )

  // Until the effect has caught up with a new address, nothing of the old one is shown.
  const store = view.account === account ? view : empty(account)

  return (
    <ActionsContext value={actions}>
      <StoreContext value={store}>{children}</StoreContext>
    </ActionsContext>
  )
}

/** The recorder, the delivery and the reads, for the player. */
export function useHistoryActions(): HistoryActions {
  const actions = useContext(ActionsContext)

  if (actions === null) {
    throw new Error('useHistoryActions was called outside HistoryProvider.')
  }

  return actions
}

/**
 * One book's history, read when the caller mounts for a signed-in person
 * (unless `refresh` is false).
 */
export function useBookHistory(slug: string, { refresh = true }: { refresh?: boolean } = {}) {
  const actions = useHistoryActions()
  const store = useContext(StoreContext)
  const { session } = useSession()

  if (store === null) {
    throw new Error('useBookHistory was called outside HistoryProvider.')
  }

  const email = session.state === 'signedIn' ? session.email : null
  const { read } = actions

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
    /** Nobody signed in: there is no history to show. */
    signedIn: email !== null,
    status: entry?.status ?? 'loading',
    items: entry?.items ?? [],
    /** This browser's device id for the signed-in account, null for nobody. */
    deviceId: email === null ? null : actions.deviceId(email),
  }
}
