import { sendEvents } from '../api/history'
import type { WireEvent } from './event'
import { BATCH_SIZE } from './limits'
import {
  dequeue,
  dropBook,
  enqueue,
  forget as forgetQueue,
  pending,
  pendingBooks,
  type StorageLike,
} from './historyQueue'

/**
 * Delivering the history (012 research R7), in the shape of `PositionSync`: an
 * event is queued in `localStorage` first and taken off only once the server
 * has it, so listening offline loses nothing, and the ids make a repeat safe.
 *
 * Triggers: two seconds after an event is recorded (debounced), every minute
 * while playing, the page being hidden or closed (one batch, `keepalive`), the
 * connection coming back, and an account becoming signed in, which sends what it
 * left queued. Nothing is queued without an account, so a visitor leaves nothing
 * behind.
 */

const DEBOUNCE_MS = 2_000
const EVERY_MS = 60_000

function localStorageOrNull(): StorageLike {
  // Access to `localStorage` itself can throw; the queue functions catch what
  // they do with it, but not the lookup.
  try {
    return localStorage
  } catch {
    return { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }
  }
}

export class HistorySync {
  private account: string | null = null
  private flushing: Promise<void> | null = null
  private again = false
  private keepaliveNext = false
  private timer: number | null = null
  private readonly storage: StorageLike

  constructor(storage: StorageLike = localStorageOrNull()) {
    this.storage = storage
  }

  /**
   * Attaches the triggers the recorder does not see and returns what detaches
   * them. `onHide` runs first when the page is hidden, so a pause pending at
   * that moment is queued before the last batch is sent.
   */
  start(isPlaying: () => boolean, onHide: () => void): () => void {
    const hide = () => {
      onHide()
      void this.flush({ keepalive: true })
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hide()
      }
    }
    const onOnline = () => void this.flush()
    const interval = window.setInterval(() => {
      if (isPlaying()) {
        void this.flush()
      }
    }, EVERY_MS)

    window.addEventListener('pagehide', hide)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', onOnline)

    return () => {
      window.clearInterval(interval)
      window.removeEventListener('pagehide', hide)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', onOnline)
    }
  }

  /** Who is signed in. Becoming signed in sends what this account left queued. */
  setAccount(account: string | null): void {
    if (account === this.account) {
      return
    }

    this.account = account

    if (account !== null) {
      void this.flush()
    }
  }

  /** Queues an event and schedules its delivery. */
  record(account: string, bookSlug: string, deviceId: string, event: WireEvent): void {
    enqueue(this.storage, { account, bookSlug, deviceId, event })

    if (this.timer !== null) {
      window.clearTimeout(this.timer)
    }

    this.timer = window.setTimeout(() => {
      this.timer = null
      void this.flush()
    }, DEBOUNCE_MS)
  }

  /**
   * Sends what this account has queued, book by book, oldest first, in batches.
   * One flush at a time: a request made meanwhile makes the running one go
   * round again. Resolves when nothing more can be sent now.
   */
  flush({ keepalive = false }: { keepalive?: boolean } = {}): Promise<void> {
    this.again = true
    this.keepaliveNext ||= keepalive

    this.flushing ??= (async () => {
      while (this.again) {
        this.again = false

        const keep = this.keepaliveNext

        this.keepaliveNext = false

        if (!(await this.pass(keep))) {
          break
        }
      }
    })().finally(() => {
      this.flushing = null
    })

    return this.flushing
  }

  /** One pass over every queued book. False when delivery should wait: nothing more is tried now. */
  private async pass(keepalive: boolean): Promise<boolean> {
    const account = this.account

    if (account === null) {
      return true
    }

    for (const slug of pendingBooks(this.storage, account)) {
      let batch = pending(this.storage, account, slug).slice(0, BATCH_SIZE)

      while (batch.length > 0) {
        if (this.account !== account) {
          return true
        }

        const delivery = await sendEvents(
          slug,
          batch[0].deviceId,
          batch.map((entry) => entry.event),
          { keepalive },
        )

        if (delivery.outcome === 'retry') {
          return false
        }

        if (delivery.outcome === 'gone') {
          dropBook(this.storage, account, slug)
          break
        }

        // Sent, or refused as a whole: either way these will not be sent again.
        dequeue(this.storage, batch)

        // A page that is closing has time for one batch only.
        if (keepalive) {
          break
        }

        batch = pending(this.storage, account, slug).slice(0, BATCH_SIZE)
      }
    }

    return true
  }

  /** Signing out: drops what this account still has queued, and stops sending. */
  forget(account: string): void {
    forgetQueue(this.storage, account)

    if (this.account === account) {
      this.account = null
    }
  }

  /** The queued events of one book, for the store to merge with a read. */
  queued(account: string, bookSlug: string) {
    return pending(this.storage, account, bookSlug)
  }

  /** The book's history was cleared: whatever is queued for it is not wanted. */
  dropBook(account: string, bookSlug: string): void {
    dropBook(this.storage, account, bookSlug)
  }
}
