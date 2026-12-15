import { send } from './account'
import type { ListRead } from './library'
import type { components } from './schema'
import type { HistoryEvent, WireEvent } from '../history/event'

/**
 * The listening history's calls (012 contracts/listening-history.md). Everything
 * is personal, so every call carries the session cookie, and the ones that
 * change state go through `send`, which adds the antiforgery header and renews a
 * stale token once (CLAUDE.md). Paths are relative, so the dev server's proxy
 * applies.
 */
export type ListeningHistory = components['schemas']['ListeningHistory']

/** What delivering a batch came to, in the terms the queue has an action for. */
export type Delivery =
  /** 200: stored, or already held, or old or cleared. `rejected` broke a rule and is never retried. */
  | { outcome: 'sent'; rejected: string[] }
  /** 404: the book is gone, so nothing queued for it can ever be delivered. */
  | { outcome: 'gone' }
  /** 400: the batch itself was refused; retrying cannot help. */
  | { outcome: 'refused' }
  /** 401, the network, a 5xx or a 429: keep it and try again later. */
  | { outcome: 'retry' }

export type ClearResult = 'done' | 'signedOut' | 'failed'

function collection(slug: string): string {
  return `/api/account/listening-history/${encodeURIComponent(slug)}`
}

/** The signed-in person's history of one book, newest first. */
export async function readHistory(slug: string): Promise<ListRead<{ items: HistoryEvent[] }>> {
  try {
    const response = await fetch(collection(slug), {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })

    if (response.status === 401) {
      return { state: 'signedOut' }
    }

    return response.ok
      ? { state: 'read', body: (await response.json()) as { items: HistoryEvent[] } }
      : { state: 'failed' }
  } catch {
    return { state: 'failed' }
  }
}

/**
 * One page of the history across books (021 contracts/api.md). The events are
 * typed as the client holds them (`HistoryEvent`), the books as the wire has them.
 */
export type AllHistoryPage = {
  items: { bookSlug: string; event: HistoryEvent }[]
  books: components['schemas']['BookDetail'][]
  next: string | null
}

/** The signed-in person's history across books, newest first; `cursor` is the previous page's `next`. */
export async function readAllHistory(cursor?: string): Promise<ListRead<AllHistoryPage>> {
  try {
    const query = cursor === undefined ? '' : `?cursor=${encodeURIComponent(cursor)}`
    const response = await fetch(`/api/account/listening-history${query}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })

    if (response.status === 401) {
      return { state: 'signedOut' }
    }

    return response.ok
      ? { state: 'read', body: (await response.json()) as AllHistoryPage }
      : { state: 'failed' }
  } catch {
    return { state: 'failed' }
  }
}

/** Clears the signed-in person's history of one book, on every device. */
export async function clearHistory(slug: string): Promise<ClearResult> {
  const result = await send<void>(collection(slug), 'DELETE')

  if (result.ok) {
    return 'done'
  }

  // A 404 is a book that is no longer listed: there is nothing left to clear.
  return result.reason === 'notRecognised' ? 'signedOut' : 'failed'
}

export async function sendEvents(
  slug: string,
  deviceId: string,
  events: WireEvent[],
  { keepalive = false }: { keepalive?: boolean } = {},
): Promise<Delivery> {
  const result = await send<{ rejected: string[] }>(
    `${collection(slug)}/events`,
    'POST',
    { deviceId, events },
    { keepalive },
  )

  if (result.ok) {
    return { outcome: 'sent', rejected: result.value.rejected }
  }

  switch (result.reason) {
    case 'notFound':
      return { outcome: 'gone' }
    case 'invalid':
      return { outcome: 'refused' }
    default:
      return { outcome: 'retry' }
  }
}
