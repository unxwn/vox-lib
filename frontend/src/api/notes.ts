import { send } from './account'
import type { ListRead } from './library'
import type { components } from './schema'

/**
 * The book notes' calls (011 research R12). Everything here is personal, so
 * every call carries the session cookie, and the three that change state go
 * through `send`, which adds the antiforgery header and renews a stale token
 * once (CLAUDE.md). Paths are relative, so the dev server's proxy applies.
 */
export type Note = components['schemas']['Note']
export type Notes = components['schemas']['Notes']

/** What writing a note came to, in the terms the note's controls have a sentence for. */
export type NoteWrite =
  /** Stored as asked, with the note as the server now holds it. */
  | { result: 'done'; note: Note }
  /** 400: the text is empty after trimming or too long. */
  | { result: 'invalid' }
  /** 409: the book already holds 500 of this account's notes. */
  | { result: 'limit' }
  /** 404: the note, the chapter or the book is no longer there. */
  | { result: 'gone' }
  /** 401: the session has ended, here or on another device. */
  | { result: 'signedOut' }
  /** The network, the server, or a refusal worth neither retrying nor naming. */
  | { result: 'failed' }

export type NoteRemoval = 'done' | 'signedOut' | 'failed'

function collection(slug: string): string {
  return `/api/account/notes/${encodeURIComponent(slug)}`
}

function pathOf(slug: string, id: string): string {
  return `${collection(slug)}/${encodeURIComponent(id)}`
}

/** The signed-in person's notes on one book, in book order. */
export async function readNotes(slug: string): Promise<ListRead<Notes>> {
  try {
    const response = await fetch(collection(slug), {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })

    if (response.status === 401) {
      return { state: 'signedOut' }
    }

    return response.ok
      ? { state: 'read', body: (await response.json()) as Notes }
      : { state: 'failed' }
  } catch {
    return { state: 'failed' }
  }
}

function interpret(result: Awaited<ReturnType<typeof send<Note>>>): NoteWrite {
  if (result.ok) {
    return { result: 'done', note: result.value }
  }

  switch (result.reason) {
    case 'invalid':
      // A 400 that names a field is the note's text being refused. One that
      // names none is the antiforgery check refusing the request, still so
      // after `send` renewed the token once; telling the person their note is
      // empty then would be false, so it is a failure like any other.
      return Object.keys(result.errors).length > 0 ? { result: 'invalid' } : { result: 'failed' }
    case 'conflict':
      return { result: 'limit' }
    case 'notFound':
      return { result: 'gone' }
    case 'notRecognised':
      return { result: 'signedOut' }
    default:
      return { result: 'failed' }
  }
}

export async function createNote(
  slug: string,
  note: { chapterPosition: number; offsetSeconds: number; text: string },
): Promise<NoteWrite> {
  return interpret(await send<Note>(collection(slug), 'POST', note))
}

export async function changeNote(slug: string, id: string, text: string): Promise<NoteWrite> {
  return interpret(await send<Note>(pathOf(slug, id), 'PUT', { text }))
}

export async function removeNote(slug: string, id: string): Promise<NoteRemoval> {
  const result = await send<void>(pathOf(slug, id), 'DELETE')

  if (result.ok) {
    return 'done'
  }

  return result.reason === 'notRecognised' ? 'signedOut' : 'failed'
}
