import { send } from './account'
import type { ListeningPositionList } from './listening'
import type { components } from './schema'

/**
 * The personal library's calls (008). Everything here is personal, so every
 * call carries the session cookie, and the two that change state go through
 * `send`, which adds the antiforgery header and renews a stale token once
 * (CLAUDE.md). Paths are relative, so the dev server's proxy applies.
 */
export type SavedBook = components['schemas']['SavedBook']
export type SavedBooks = components['schemas']['SavedBooks']

/**
 * What a read of a list came to. A 401 is its own answer, not a failure: the
 * session has ended, retrying cannot help, and the caller has to learn that.
 */
export type ListRead<T> = { state: 'read'; body: T } | { state: 'signedOut' } | { state: 'failed' }

/** What a read of one book's saved state came to. */
export type SavedState = 'saved' | 'notSaved' | 'signedOut' | 'failed'

/** What a save or a removal came to, in the terms the toggle has a sentence for. */
export type WriteResult =
  /** Stored as asked. */
  | 'done'
  /** 404 on a save: the book is no longer in the catalogue. */
  | 'gone'
  /** 401: the session has ended, here or on another device. */
  | 'signedOut'
  /** The network, the server, or a refusal worth neither retrying nor naming. */
  | 'failed'

function savedPath(slug: string): string {
  return `/api/account/saved-books/${encodeURIComponent(slug)}`
}

async function readJson<T>(path: string): Promise<{ status: number; body?: T } | undefined> {
  try {
    const response = await fetch(path, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })

    return response.ok
      ? { status: response.status, body: (await response.json()) as T }
      : { status: response.status }
  } catch {
    return undefined
  }
}

function listRead<T>(answer: Awaited<ReturnType<typeof readJson<T>>>): ListRead<T> {
  if (answer?.status === 401) {
    return { state: 'signedOut' }
  }

  return answer?.body === undefined ? { state: 'failed' } : { state: 'read', body: answer.body }
}

/** Every saved book of the signed-in person, newest first. */
export async function readSavedBooks(): Promise<ListRead<SavedBooks>> {
  return listRead(await readJson<SavedBooks>('/api/account/saved-books'))
}

/** Whether one book is saved. A 404 is "not saved", and so is a book no longer listed. */
export async function readSavedBook(slug: string): Promise<SavedState> {
  const answer = await readJson<SavedBook>(savedPath(slug))

  if (answer === undefined) {
    return 'failed'
  }

  if (answer.status === 404) {
    return 'notSaved'
  }

  if (answer.status === 401) {
    return 'signedOut'
  }

  return answer.body === undefined ? 'failed' : 'saved'
}

function interpret(result: Awaited<ReturnType<typeof send<void>>>): WriteResult {
  if (result.ok) {
    return 'done'
  }

  switch (result.reason) {
    case 'notRecognised':
      return 'signedOut'
    case 'notFound':
      return 'gone'
    default:
      return 'failed'
  }
}

/**
 * Saves a book. `savedAt` is only for the undo of a removal (023): it puts the
 * book back at the time it was first saved, so «Збережені» keeps its order. A
 * plain save sends no body.
 */
export async function saveBook(
  slug: string,
  { savedAt }: { savedAt?: string } = {},
): Promise<WriteResult> {
  return interpret(
    await send<void>(savedPath(slug), 'PUT', savedAt === undefined ? undefined : { savedAt }),
  )
}

export async function removeSavedBook(slug: string): Promise<WriteResult> {
  return interpret(await send<void>(savedPath(slug), 'DELETE'))
}

function hiddenPath(slug: string): string {
  return `/api/account/listening-positions/${encodeURIComponent(slug)}/hidden`
}

/**
 * Takes a started book off «Продовжити слухати» (023). The position is kept, so
 * the book's own page still resumes from it. A 404 comes back as `gone`: the
 * book is no longer listed, or there is no position to hide.
 */
export async function hideStarted(slug: string): Promise<WriteResult> {
  return interpret(await send<void>(hiddenPath(slug), 'PUT'))
}

/** Puts a started book back on «Продовжити слухати» (023). */
export async function showStarted(slug: string): Promise<WriteResult> {
  return interpret(await send<void>(hiddenPath(slug), 'DELETE'))
}

/** The signed-in person's started books, most recently listened first. */
export async function readListeningPositions({
  finished,
  hidden,
  limit,
}: {
  finished?: boolean
  /** `false` leaves out the books the person took off «Продовжити слухати». */
  hidden?: boolean
  limit?: number
} = {}): Promise<ListRead<ListeningPositionList>> {
  const query = new URLSearchParams()

  if (finished !== undefined) {
    query.set('finished', String(finished))
  }

  if (hidden !== undefined) {
    query.set('hidden', String(hidden))
  }

  if (limit !== undefined) {
    query.set('limit', String(limit))
  }

  const suffix = query.size === 0 ? '' : `?${query.toString()}`

  return listRead(
    await readJson<ListeningPositionList>(`/api/account/listening-positions${suffix}`),
  )
}
