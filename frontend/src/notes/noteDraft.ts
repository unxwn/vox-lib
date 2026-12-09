/**
 * A note's draft across the end of a session (013 research R7), kept in
 * `sessionStorage` so it lives as long as the tab and no longer: a shared
 * device does not hold somebody's note after its tab is closed.
 *
 * A draft is the answer to a save that failed because the session ended, not
 * autosave: it is written then, and rewritten while the sheet or edit stays
 * open. It is bound to the account the notes belonged to, and read back only
 * for that account, so nobody who signs in next sees another person's words.
 *
 * Pure functions over a `Storage` they take as the last argument, with no React
 * and no imports, so `node --test` runs them with a fake. Every access is
 * caught: storage that is missing (prerendering), refused (a private window,
 * a full disk) or holding something unreadable simply holds no drafts.
 */

export type NoteDraft = {
  /** The signed-in address the notes belonged to when the save failed. */
  account: string
  /** One draft per book: keeping one replaces any other for the same book. */
  bookSlug: string
  /** The note being edited, or null for a new note. */
  noteId: string | null
  chapterPosition: number
  offsetSeconds: number
  /** As typed, not trimmed. */
  text: string
}

type Stored = { version: 1; drafts: NoteDraft[] }

const KEY = 'voxlib.noteDrafts'

/** This tab's storage, or null where there is none to be had. */
function tabStorage(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage
  } catch {
    return null
  }
}

function isDraft(value: unknown): value is NoteDraft {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const draft = value as Record<string, unknown>

  return (
    typeof draft.account === 'string' &&
    typeof draft.bookSlug === 'string' &&
    (draft.noteId === null || typeof draft.noteId === 'string') &&
    typeof draft.chapterPosition === 'number' &&
    typeof draft.offsetSeconds === 'number' &&
    typeof draft.text === 'string'
  )
}

function load(storage: Storage | null): NoteDraft[] {
  try {
    const stored = JSON.parse(storage?.getItem(KEY) ?? 'null') as Partial<Stored> | null

    return stored?.version === 1 && Array.isArray(stored.drafts)
      ? stored.drafts.filter(isDraft)
      : []
  } catch {
    return []
  }
}

function save(storage: Storage | null, drafts: NoteDraft[]): void {
  try {
    if (drafts.length === 0) {
      storage?.removeItem(KEY)
    } else {
      storage?.setItem(KEY, JSON.stringify({ version: 1, drafts } satisfies Stored))
    }
  } catch {
    // Nothing kept is the worst this can come to, and the text is still on screen.
  }
}

/** This account's draft on this book, or null. A draft of another account is never returned. */
export function readDraft(
  account: string,
  bookSlug: string,
  storage: Storage | null = tabStorage(),
): NoteDraft | null {
  return (
    load(storage).find((draft) => draft.account === account && draft.bookSlug === bookSlug) ?? null
  )
}

/** Keeps a draft, replacing whatever draft the book already had, whoever wrote it. */
export function keepDraft(draft: NoteDraft, storage: Storage | null = tabStorage()): void {
  save(storage, [...load(storage).filter((held) => held.bookSlug !== draft.bookSlug), draft])
}

/** Removes the book's draft and no other. */
export function dropDraft(bookSlug: string, storage: Storage | null = tabStorage()): void {
  save(
    storage,
    load(storage).filter((held) => held.bookSlug !== bookSlug),
  )
}

/** Removes every draft that is not this account's: somebody else has signed in. */
export function dropOtherAccounts(account: string, storage: Storage | null = tabStorage()): void {
  save(
    storage,
    load(storage).filter((held) => held.account === account),
  )
}
