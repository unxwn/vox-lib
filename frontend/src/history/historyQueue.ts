import { MAX_PER_BOOK } from './limits.ts'
import type { WireEvent } from './event.ts'

/**
 * The events not yet delivered, kept in `localStorage` so that listening
 * offline loses nothing (012 research R7, data-model.md "Client storage").
 *
 * Every function takes the storage, so a plain object stands in for it in the
 * unit tests. Storage can be missing or refuse access (private browsing, blocked
 * site data): that means nothing is kept, never an error, so every access is
 * caught, as in `player/positionSync.ts`.
 *
 * Pure of React and of the DOM, so Node's type stripping runs its tests.
 */

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** One queued event, with what delivering it needs. */
export type Entry = {
  account: string
  bookSlug: string
  deviceId: string
  event: WireEvent
}

type Queue = { version: 1; entries: Entry[] }

export const QUEUE_KEY = 'voxlib.pendingHistory'

function read(storage: StorageLike): Entry[] {
  try {
    const stored = JSON.parse(storage.getItem(QUEUE_KEY) ?? 'null') as Queue | null

    return stored?.version === 1 && Array.isArray(stored.entries) ? stored.entries : []
  } catch {
    return []
  }
}

function write(storage: StorageLike, entries: Entry[]): void {
  try {
    if (entries.length === 0) {
      storage.removeItem(QUEUE_KEY)
    } else {
      storage.setItem(QUEUE_KEY, JSON.stringify({ version: 1, entries } satisfies Queue))
    }
  } catch {
    // Not kept on this device.
  }
}

function sameBook(a: Entry, account: string, bookSlug: string): boolean {
  return a.account === account && a.bookSlug === bookSlug
}

/**
 * Adds the event, or replaces the queued one with the same id when this one has
 * a higher revision (a segment grows in place). Beyond `MAX_PER_BOOK` for the
 * account and book, the oldest go, as the server's cap would.
 */
export function enqueue(storage: StorageLike, entry: Entry): void {
  const entries = read(storage)
  const index = entries.findIndex(
    (queued) => queued.account === entry.account && queued.event.id === entry.event.id,
  )

  if (index >= 0) {
    if (entries[index].event.revision >= entry.event.revision) {
      return
    }

    entries[index] = entry
  } else {
    entries.push(entry)
  }

  const ofBook = entries
    .filter((queued) => sameBook(queued, entry.account, entry.bookSlug))
    .sort((a, b) => Date.parse(b.event.occurredAt) - Date.parse(a.event.occurredAt))
  const dropped = new Set(ofBook.slice(MAX_PER_BOOK))

  write(storage, dropped.size === 0 ? entries : entries.filter((queued) => !dropped.has(queued)))
}

/** This account's queued events for one book, oldest first. */
export function pending(storage: StorageLike, account: string, bookSlug: string): Entry[] {
  return read(storage)
    .filter((queued) => sameBook(queued, account, bookSlug))
    .sort((a, b) => Date.parse(a.event.occurredAt) - Date.parse(b.event.occurredAt))
}

/** The books this account has queued events for. */
export function pendingBooks(storage: StorageLike, account: string): string[] {
  return [
    ...new Set(
      read(storage)
        .filter((queued) => queued.account === account)
        .map((queued) => queued.bookSlug),
    ),
  ]
}

/**
 * Removes what was delivered, unless a newer revision of the same event has
 * replaced it in the queue meanwhile: that one still has to go.
 */
export function dequeue(storage: StorageLike, sent: Entry[]): void {
  write(
    storage,
    read(storage).filter(
      (queued) =>
        !sent.some(
          (done) =>
            done.account === queued.account &&
            done.event.id === queued.event.id &&
            queued.event.revision <= done.event.revision,
        ),
    ),
  )
}

/** Forgets one book's queued events for one account (the book is gone, or its history cleared). */
export function dropBook(storage: StorageLike, account: string, bookSlug: string): void {
  write(
    storage,
    read(storage).filter((queued) => !sameBook(queued, account, bookSlug)),
  )
}

/** Forgets everything this account has queued: signing out. */
export function forget(storage: StorageLike, account: string): void {
  write(
    storage,
    read(storage).filter((queued) => queued.account !== account),
  )
}
