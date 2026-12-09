import { saveListeningPosition, type ListeningPosition } from '../api/listening'
import { deviceIdFor, writeOwnPlace } from '../history/device'

/**
 * Saving the listening position: contracts/player.md section 6 and research R8.
 *
 * The player tells this when something happened that is worth saving (a pause,
 * a chapter change, the book finished), and this adds the moments the player
 * does not see: every 15 seconds while playing, the page being hidden or closed,
 * and the connection coming back. A report that cannot be delivered is kept in
 * `localStorage` and sent again later, so listening offline loses nothing
 * (FR-023).
 *
 * Nothing is read or written for an anonymous visitor: without an account set
 * every call returns at once (P3 scenario 8).
 */

/** Where the player is, as it would be reported now. Null when nothing is loaded. */
export type Snapshot = {
  bookSlug: string
  chapterPosition: number
  offsetSeconds: number
  finished: boolean
  /** True while playing or about to, which is when the periodic save runs. */
  playing: boolean
}

/** One queued report: data-model.md, `voxlib.pendingPositions`. */
type Entry = Omit<ListeningPosition, 'deviceId'> & { account: string; bookSlug: string }

type Queue = { version: 1; entries: Entry[] }

const KEY = 'voxlib.pendingPositions'

/** Half of FR-022's 30 seconds, so an abrupt stop loses at most 15. */
const SAVE_EVERY_MS = 15_000

// Storage can be missing or refuse access (private browsing, blocked site
// data). That means offline positions are not kept, never an error, so every
// access is caught.

function readQueue(): Entry[] {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Queue | null

    return stored?.version === 1 && Array.isArray(stored.entries) ? stored.entries : []
  } catch {
    return []
  }
}

function writeQueue(entries: Entry[]): void {
  try {
    if (entries.length === 0) {
      localStorage.removeItem(KEY)
    } else {
      localStorage.setItem(KEY, JSON.stringify({ version: 1, entries } satisfies Queue))
    }
  } catch {
    // Not kept on this device.
  }
}

function sameBook(a: Entry, b: Entry): boolean {
  return a.account === b.account && a.bookSlug === b.bookSlug
}

/** Keeps one entry per account and book, the newest. */
function enqueue(entry: Entry): void {
  const entries = readQueue()
  const existing = entries.find((queued) => sameBook(queued, entry))

  if (existing !== undefined && Date.parse(existing.updatedAt) > Date.parse(entry.updatedAt)) {
    return
  }

  writeQueue([...entries.filter((queued) => !sameBook(queued, entry)), entry])
}

/** Removes `entry` once delivered, unless a newer report has replaced it meanwhile. */
function dequeue(entry: Entry): void {
  writeQueue(
    readQueue().filter(
      (queued) => !(sameBook(queued, entry) && queued.updatedAt === entry.updatedAt),
    ),
  )
}

function deliver(entry: Entry, keepalive = false) {
  const { chapterPosition, offsetSeconds, finished, updatedAt } = entry

  return saveListeningPosition(
    entry.bookSlug,
    { chapterPosition, offsetSeconds, finished, updatedAt, deviceId: deviceIdFor(entry.account) },
    { keepalive },
  )
}

export class PositionSync {
  /** Where the player is. Nothing is loaded until the player attaches. */
  private read: () => Snapshot | null = () => null
  /** The signed-in email the session gave, or null: anonymous, or not known yet. */
  private account: string | null = null
  /** The last report made, so an unchanged position is not sent again. */
  private last: { key: string; done: Promise<void> } | null = null
  private flushing: Promise<void> | null = null

  /**
   * Attaches the player, read whenever a report is made, and the triggers it
   * does not see, and returns what detaches them. Hiding the page is a save as
   * well as closing it, because on a phone it is the last event reliably
   * delivered before a backgrounded page is discarded (research R8). `onTick`
   * runs with every beat of the timer, playing or not.
   */
  start(read: () => Snapshot | null, onTick?: () => void): () => void {
    this.read = read

    const onHide = () => void this.save({ keepalive: true })
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        onHide()
      }
    }
    const onOnline = () => void this.flush()
    const timer = window.setInterval(() => {
      if (this.read()?.playing === true) {
        void this.save()
      }

      // The history's refresh rides on this timer, so there is one (012 R6).
      onTick?.()
    }, SAVE_EVERY_MS)

    window.addEventListener('pagehide', onHide)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', onOnline)

    return () => {
      this.read = () => null
      window.clearInterval(timer)
      window.removeEventListener('pagehide', onHide)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', onOnline)
    }
  }

  /**
   * Who is signed in. Becoming signed in sends what this account left queued,
   * whether the page has just loaded or the person has just signed in on it.
   */
  setAccount(account: string | null): void {
    if (account === this.account) {
      return
    }

    this.account = account
    this.last = null

    if (account !== null) {
      void this.flush()
    }
  }

  /**
   * Reports where the player is, unless that is what was last reported. An
   * unchanged position is never sent again with a newer time: it would win
   * over a position another device reached since (FR-024). Resolves when the
   * report has been delivered or queued; a repeat resolves with the original.
   */
  save({ keepalive = false }: { keepalive?: boolean } = {}): Promise<void> {
    const account = this.account
    const snapshot = this.read()

    if (account === null || snapshot === null) {
      return Promise.resolve()
    }

    const { bookSlug, chapterPosition, offsetSeconds, finished } = snapshot
    const key = JSON.stringify([bookSlug, chapterPosition, offsetSeconds, finished])

    if (this.last?.key === key) {
      return this.last.done
    }

    const entry: Entry = {
      account,
      bookSlug,
      chapterPosition,
      offsetSeconds,
      finished,
      updatedAt: new Date().toISOString(),
    }

    // This device's own last place, for the way back after continuing from another.
    writeOwnPlace(account, bookSlug, { chapterPosition, offsetSeconds })

    // A request made as the page closes may never be answered, so it is queued
    // first and taken off the queue only once it is known to have arrived. If
    // the page is gone by then, the next visit sends it again, and the server
    // ignores it if anything newer has arrived since.
    if (keepalive) {
      enqueue(entry)
    }

    const done = deliver(entry, keepalive).then((outcome) => {
      // Signing out waits for this only so long, and then forgets the
      // account. An answer that comes after that keeps nothing of theirs on
      // the device.
      if (outcome === 'retry' && this.account === entry.account) {
        enqueue(entry)
      } else {
        dequeue(entry)
      }
    })

    this.last = { key, done }

    return done
  }

  /**
   * Sends this account's queued reports, in any order: the server keeps the
   * newest whatever order they arrive in (FR-023). Another account's entries
   * stay where they are and are never sent under this session.
   */
  flush(): Promise<void> {
    const account = this.account

    if (account === null) {
      return Promise.resolve()
    }

    this.flushing ??= (async () => {
      for (const entry of readQueue().filter((queued) => queued.account === account)) {
        if ((await deliver(entry)) !== 'retry') {
          dequeue(entry)
        }
      }
    })().finally(() => {
      this.flushing = null
    })

    return this.flushing
  }

  /**
   * For signing out on this device, once a flush has been attempted: drops
   * what this account still has queued, so nothing of theirs is sent under
   * whoever signs in next, and stops saving.
   */
  forget(): void {
    const account = this.account

    if (account !== null) {
      writeQueue(readQueue().filter((queued) => queued.account !== account))
    }

    this.account = null
    this.last = null
  }
}
