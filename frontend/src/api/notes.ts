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
  /**
   * The book has no chapter at the position written: a 400 naming
   * `chapterPosition` on a change, or a 404 on a create, which cannot be told
   * from a missing book without reading the problem (013 research R9).
   */
  | { result: 'noChapter' }
  /** 401: the session has ended, here or on another device. */
  | { result: 'signedOut' }
  /** The network, the server, or a refusal worth neither retrying nor naming. */
  | { result: 'failed' }

/** What a note holds and a write replaces together: where it is, and what it says. */
export type NoteFields = { chapterPosition: number; offsetSeconds: number; text: string }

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

export type NotesAcrossBooks = components['schemas']['NotesAcrossBooks']

/** The signed-in person's notes grouped by book, the book changed last first; `page` is 1-based. */
export async function readAllNotes(page: number): Promise<ListRead<NotesAcrossBooks>> {
  try {
    const response = await fetch(`/api/account/notes?page=${page}`, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })

    if (response.status === 401) {
      return { state: 'signedOut' }
    }

    return response.ok
      ? { state: 'read', body: (await response.json()) as NotesAcrossBooks }
      : { state: 'failed' }
  } catch {
    return { state: 'failed' }
  }
}

function interpret(result: Awaited<ReturnType<typeof send<Note>>>, onCreate: boolean): NoteWrite {
  if (result.ok) {
    return { result: 'done', note: result.value }
  }

  switch (result.reason) {
    case 'invalid':
      // A 400 that names a field is the note being refused: its chapter, or
      // else its text. One that names none is the antiforgery check refusing
      // the request, still so after `send` renewed the token once; telling the
      // person their note is empty then would be false, so it is a failure
      // like any other.
      if ('chapterPosition' in result.errors) {
        return { result: 'noChapter' }
      }

      return Object.keys(result.errors).length > 0 ? { result: 'invalid' } : { result: 'failed' }
    case 'conflict':
      return { result: 'limit' }
    case 'notFound':
      // A create has no note that could be gone, so its 404 is the chapter.
      return { result: onCreate ? 'noChapter' : 'gone' }
    case 'notRecognised':
      return { result: 'signedOut' }
    default:
      return { result: 'failed' }
  }
}

export async function createNote(slug: string, fields: NoteFields): Promise<NoteWrite> {
  return interpret(await send<Note>(collection(slug), 'POST', fields), true)
}

/** Replaces the chapter, the moment and the text together (013 contracts/notes.md). */
export async function changeNote(slug: string, id: string, fields: NoteFields): Promise<NoteWrite> {
  return interpret(await send<Note>(pathOf(slug, id), 'PUT', fields), false)
}

export async function removeNote(slug: string, id: string): Promise<NoteRemoval> {
  const result = await send<void>(pathOf(slug, id), 'DELETE')

  if (result.ok) {
    return 'done'
  }

  return result.reason === 'notRecognised' ? 'signedOut' : 'failed'
}
