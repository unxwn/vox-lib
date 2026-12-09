import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { BookDetail } from '../api/catalogue'
import { RESTORED } from './messages'
import { readDraft, type NoteDraft } from './noteDraft'
import { useNoteComposer } from './NoteSheet'
import { useBookNotes } from './NotesProvider'

/**
 * Brings back a note that the end of a session interrupted (013 research R8),
 * on the book's page, once the person has signed in as the account whose draft
 * it is, however they signed in.
 *
 * It waits until the session is that account's, the book's notes have been
 * read and nothing is being written, and then looks once. A draft of a new
 * note opens the note sheet with its moment, text and the line saying so; a
 * draft of an edit whose note is still listed is handed back as `editDraft`,
 * which the page's list opens on that note; one whose note has since been
 * deleted opens the sheet as a new note, and says why. Nothing is saved until
 * the person presses save (FR-011), and the draft stays until they do or end
 * it.
 *
 * `opener` is where focus returns when the sheet closes: the listening control
 * 002 returns focus to after sign-in, or the heading of a book without a
 * recording.
 */
export function useNoteDraftRestore(
  book: BookDetail,
  opener: RefObject<HTMLElement | null>,
): { sheet: ReactNode; editDraft: NoteDraft | undefined; onEditRestored: () => void } {
  const { compose, sheet } = useNoteComposer(book)
  const { signedIn, account, status, notes, writing } = useBookNotes(book.slug)
  const [edit, setEdit] = useState<NoteDraft | undefined>()
  // The book looked at once, so a draft is offered once however the notes change.
  const looked = useRef<string | null>(null)

  useEffect(() => {
    if (
      looked.current === book.slug ||
      !signedIn ||
      account === null ||
      status !== 'ready' ||
      writing
    ) {
      return
    }

    looked.current = book.slug

    const draft = readDraft(account, book.slug)

    if (draft === null) {
      return
    }

    if (draft.noteId !== null && notes.some((note) => note.id === draft.noteId)) {
      // The list opens the edit as it renders; this is state because the list
      // is another component.
      // oxlint-disable-next-line react-hooks/set-state-in-effect
      setEdit(draft)
      return
    }

    compose(opener, {
      chapterPosition: draft.chapterPosition,
      offsetSeconds: draft.offsetSeconds,
      text: draft.text,
      line: draft.noteId === null ? RESTORED.restored : RESTORED.restoredAsNew,
    })
    // `compose` is remade every render and only called here, once per book.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [account, book.slug, notes, opener, signedIn, status, writing])

  return {
    sheet,
    editDraft: edit?.bookSlug === book.slug ? edit : undefined,
    onEditRestored: () => setEdit(undefined),
  }
}
