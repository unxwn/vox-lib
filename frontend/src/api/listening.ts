import { send } from './account'
import type { components } from './schema'

/**
 * The listening calls. A grant and a position are personal, so these carry the
 * session cookie. Only saving a position changes anything, so only that call
 * carries the antiforgery token.
 */
export type RecordingAccess = components['schemas']['RecordingAccess']

export type GrantResult =
  | { ok: true; value: RecordingAccess }
  /** 401: the session has ended, here or on another device. */
  | { ok: false; reason: 'signedOut' }
  /** 404: no such book or chapter, or the book has no recording. */
  | { ok: false; reason: 'notFound' }
  /** The request never reached the API: the device is offline. */
  | { ok: false; reason: 'network' }
  /** The API answered, but not with an address (503 and the like). */
  | { ok: false; reason: 'unavailable' }

/** A short-lived address for one chapter's recording. Relative path only. */
export async function recordingAccess(slug: string, position: number): Promise<GrantResult> {
  let response: Response

  try {
    response = await fetch(
      `/api/books/${encodeURIComponent(slug)}/chapters/${position}/recording`,
      { credentials: 'same-origin', headers: { Accept: 'application/json' } },
    )
  } catch {
    return { ok: false, reason: 'network' }
  }

  if (response.status === 401) {
    return { ok: false, reason: 'signedOut' }
  }

  if (response.status === 404) {
    return { ok: false, reason: 'notFound' }
  }

  if (!response.ok) {
    return { ok: false, reason: 'unavailable' }
  }

  try {
    return { ok: true, value: (await response.json()) as RecordingAccess }
  } catch {
    return { ok: false, reason: 'unavailable' }
  }
}

export type ListeningPosition = components['schemas']['ListeningPosition']
export type ListeningPositionEntry = components['schemas']['ListeningPositionEntry']
export type ListeningPositionList = components['schemas']['ListeningPositionList']

/**
 * A position as the client reports it. The server's `hidden` flag is not part of a report: any
 * report that applies clears it (023).
 */
export type ReportedPosition = Omit<ListeningPosition, 'hidden'>

export type PositionResult =
  | { ok: true; value: ListeningPosition }
  /** 404: nothing saved, or the book is no longer listed. Both mean "nothing to continue". */
  | { ok: true; value: null }
  /** 401, the network, or an answer that was not a position. The page offers no continuation. */
  | { ok: false }

/** The signed-in person's position in one book. Never asked for an anonymous visitor. */
export async function listeningPosition(slug: string): Promise<PositionResult> {
  let response: Response

  try {
    response = await fetch(`/api/account/listening-positions/${encodeURIComponent(slug)}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })
  } catch {
    return { ok: false }
  }

  if (response.status === 404) {
    return { ok: true, value: null }
  }

  if (!response.ok) {
    return { ok: false }
  }

  try {
    return { ok: true, value: (await response.json()) as ListeningPosition }
  } catch {
    return { ok: false }
  }
}

export type SaveResult =
  | 'saved'
  /** The network, the session (401) or the server: worth sending again later. */
  | 'retry'
  /**
   * Refused as invalid (400), or about a book that is not there to listen to
   * (404): sending the same report again cannot succeed.
   */
  | 'refused'

/**
 * Reports a position. Through the account helper, which adds the antiforgery
 * header from the `XSRF-TOKEN` cookie and retries once on a stale token.
 *
 * With `keepalive`, the request outlives the page, which is what a save from
 * `pagehide` needs. The cookie is read synchronously when it is there, which it
 * is for anyone signed in (the session read replaces it), so the request leaves
 * before the page is gone rather than waiting on a fetch for a token.
 */
export async function saveListeningPosition(
  slug: string,
  position: ReportedPosition,
  { keepalive = false }: { keepalive?: boolean } = {},
): Promise<SaveResult> {
  const result = await send<void>(
    `/api/account/listening-positions/${encodeURIComponent(slug)}`,
    'PUT',
    position,
    { keepalive },
  )

  if (result.ok) {
    return 'saved'
  }

  // `send` says `unavailable` for an unreachable API and for any status it has
  // no name for (5xx among them), and `notRecognised` for a 401. A 404 is
  // permanent like a 400: the book has been unlisted or removed, or has no
  // recording, so kept in the queue it would be sent again forever.
  return result.reason === 'invalid' || result.reason === 'notFound' ? 'refused' : 'retry'
}
