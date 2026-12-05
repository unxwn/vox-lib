import type { components } from './schema'

/**
 * The listening calls. A grant is personal, so these carry the session cookie;
 * they read nothing, so they carry no antiforgery token.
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
