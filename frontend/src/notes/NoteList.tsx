import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { PendingButton, usePendingAction } from '../loading/PendingButton'
import { Leaving } from '../motion/presence'
import { fetchBook, type BookDetail, type Chapter } from '../api/catalogue'
import type { Note } from '../api/notes'
import { EditIcon, PlaySmallIcon, TrashIcon } from '../components/icons'
import { clockTime } from '../player/timeInWords'
import { usePlayer } from '../player/usePlayer'
import {
  NOTE_ANNOUNCEMENTS,
  NOTE_MAX_LENGTH,
  NOTE_NO_CHAPTER,
  NOTE_PROBLEMS,
  REMAINING_HINT_BELOW,
  remainingText,
  RESTORED,
} from './messages'
import { openedByOf, type SheetOpening } from '../player/PlayerSheet'
import { MomentButton } from './MomentButton'
import { MomentEditor, type Moment } from './MomentEditor'
import { dropDraft, keepDraft, type NoteDraft } from './noteDraft'
import { useBookNotes, useKeepNotes } from './NotesProvider'
import { SessionEnded } from './SessionEnded'

/**
 * A book's notes in book order (011 FR-014 to FR-017), for the player's tab and
 * the book page's section alike. Each note shows its moment as a button that
 * plays the book from there, its chapter and its text, and the two controls
 * that change it, named by the moment so a screen reader tells them apart.
 *
 * The note's own text is the person's, in whatever language they wrote it, so
 * it carries no `lang`; the chapter title is the book's and does.
 *
 * Editing and deleting happen in place, and an edit or a question that is open
 * holds the notes (`useKeepNotes`), so a session that ends under it leaves the
 * text where it is and says so. Focus never gets lost: it goes to the
 * field when editing begins, to «Скасувати» when the delete question appears,
 * back to the control that was pressed when either ends, and, when a note is
 * gone, to a neighbouring note's moment button, or to `onEmpty` when it was the
 * last. Focus is moved before the removed note leaves the page, to an element
 * that is already there, so there is no render to wait for.
 *
 * A save that finds the session ended keeps the edit open with its text, says
 * so with the two ways forward, and keeps a draft (013); `restore` is a draft
 * of an edit that sign-in has brought back, which opens that note's edit again.
 */
export function NoteList({
  book,
  notes,
  onEmpty,
  restore,
  onRestored,
}: {
  book: BookDetail
  notes: readonly Note[]
  /** Where focus goes when the last note is removed and the list goes with it. */
  onEmpty: () => void
  /** A draft of an edit to open again, on the note it names. */
  restore?: NoteDraft
  /** The restored edit has opened, so the draft need not be offered again. */
  onRestored?: () => void
}) {
  const list = useRef<HTMLUListElement>(null)

  function afterRemoval(index: number) {
    const neighbour = notes[index + 1] ?? notes[index - 1]
    const moment =
      neighbour === undefined
        ? null
        : list.current?.querySelector<HTMLElement>(`[data-note-moment="${neighbour.id}"]`)

    if (moment) {
      moment.focus()
    } else {
      onEmpty()
    }
  }

  return (
    <ul ref={list} className="notes">
      {notes.map((note, index) => (
        <NoteItem
          key={note.id}
          book={book}
          note={note}
          restore={restore?.noteId === note.id ? restore : undefined}
          onRestored={onRestored}
          onRemoved={() => afterRemoval(index)}
          onGone={() => afterRemoval(index)}
        />
      ))}
    </ul>
  )
}

type Mode = 'reading' | 'editing' | 'confirming'

function NoteItem({
  book,
  note,
  restore,
  onRestored,
  onRemoved,
  onGone,
}: {
  book: BookDetail
  note: Note
  restore?: NoteDraft
  onRestored?: () => void
  onRemoved: () => void
  /** The note was deleted elsewhere and has just left the list. */
  onGone: () => void
}) {
  const { resume, unlock, announce } = usePlayer()
  const { change, remove, account } = useBookNotes(book.slug, { refresh: false })
  const [mode, setMode] = useState<Mode>('reading')
  const [draft, setDraft] = useState(note.text)
  const [moment, setMoment] = useState<Moment>({
    chapterPosition: note.chapterPosition,
    offsetSeconds: note.offsetSeconds,
  })
  // The moment editor opened from this edit, and the chapters it offers: the
  // book's, replaced when a save finds one has gone.
  const [choosing, setChoosing] = useState<SheetOpening | null>(null)
  const [chapters, setChapters] = useState<readonly Chapter[]>(book.chapters)
  const momentButton = useRef<HTMLButtonElement>(null)
  const [problem, setProblem] = useState('')
  // The line saying this edit is a restored draft, until the edit ends.
  const [restoredLine, setRestoredLine] = useState('')
  // How many times a save has found the session ended, and the account the
  // draft is bound to (see `NoteSheet`).
  const [ended, setEnded] = useState(0)
  const owner = useRef<string | null>(null)
  const restoredOnce = useRef(false)
  const saving = usePendingAction()
  const removing = usePendingAction()
  const message = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const edit = useRef<HTMLButtonElement>(null)
  const cancelRemoval = useRef<HTMLButtonElement>(null)
  const remove_ = useRef<HTMLButtonElement>(null)
  const fieldId = useId()
  const hintId = useId()
  const problemId = useId()
  const restoredId = useId()

  useKeepNotes(mode !== 'reading')

  const at = clockTime(note.offsetSeconds)
  const remaining = NOTE_MAX_LENGTH - draft.length
  const describedBy = [
    problem === '' ? null : problemId,
    restoredLine === '' ? null : restoredId,
    hintId,
  ]
    .filter((id) => id !== null)
    .join(' ')

  function startEditing() {
    setDraft(note.text)
    setMoment({ chapterPosition: note.chapterPosition, offsetSeconds: note.offsetSeconds })
    setProblem('')
    setRestoredLine('')
    setChoosing(null)
    setMode('editing')
  }

  // A draft brought back by sign-in opens this note's edit, once. It can arrive
  // after the item has mounted (the notes are read first), so this is an effect.
  useEffect(() => {
    if (restore === undefined || restoredOnce.current) {
      return
    }

    restoredOnce.current = true
    /* oxlint-disable react-hooks/set-state-in-effect -- the draft arrives as a prop after mount */
    setDraft(restore.text)
    setMoment({ chapterPosition: restore.chapterPosition, offsetSeconds: restore.offsetSeconds })
    setProblem('')
    setRestoredLine(RESTORED.restored)
    setMode('editing')
    /* oxlint-enable react-hooks/set-state-in-effect */
    onRestored?.()
  }, [restore, onRestored])

  // From the first failure on, the draft follows what is on screen (FR-010).
  useEffect(() => {
    if (mode === 'editing' && ended > 0 && owner.current !== null) {
      keepDraft({
        account: owner.current,
        bookSlug: book.slug,
        noteId: note.id,
        ...moment,
        text: draft,
      })
    }
  }, [mode, ended, book.slug, note.id, moment, draft])

  // The message takes focus each time it is shown.
  useEffect(() => {
    if (ended > 0) {
      message.current?.focus()
    }
  }, [ended])

  // Moves focus once the control it goes to is on the page.
  useEffect(() => {
    if (mode === 'editing') {
      field.current?.focus()
    } else if (mode === 'confirming') {
      cancelRemoval.current?.focus()
    }
  }, [mode])

  function endWith(control: RefObject<HTMLButtonElement | null>) {
    setMode('reading')
    setProblem('')
    setRestoredLine('')
    setEnded(0)
    setChoosing(null)
    // After the controls are back.
    queueMicrotask(() => control.current?.focus())
  }

  // The words are said once, by the player's own region, when the face is drawn.
  useEffect(() => {
    if (saving.shown) {
      announce('Зберігаємо…')
    }
  }, [saving.shown, announce])

  useEffect(() => {
    if (removing.shown) {
      announce('Видаляємо…')
    }
  }, [removing.shown, announce])

  async function save() {
    if (draft.trim() === '') {
      setProblem(NOTE_PROBLEMS.empty)
      field.current?.focus()
      return
    }

    // A second press while the first is on its way sends nothing: the action refuses it.
    const written = await saving.run(() => change(note.id, { ...moment, text: draft }))

    if (written === undefined) {
      return
    }

    switch (written.result) {
      case 'done':
        dropDraft(book.slug)
        announce(NOTE_ANNOUNCEMENTS.changed)
        endWith(edit)
        return
      case 'invalid':
        setProblem(NOTE_PROBLEMS.empty)
        break
      case 'gone':
        dropDraft(book.slug)
        // Deleted somewhere else. The list has dropped the note and the edit
        // with it, so focus is moved off it, as a removal does, and the news is
        // said politely, there being no place left to write it.
        onGone()
        announce(NOTE_PROBLEMS.gone)
        return
      case 'signedOut':
        owner.current ??= account
        setEnded((count) => count + 1)
        return
      case 'noChapter':
        setProblem(NOTE_NO_CHAPTER)
        momentButton.current?.focus()
        // So the editor offers the chapters that are left (013 research R9).
        void fetchBook(book.slug).then((read) => {
          if (read.ok) {
            setChapters(read.value.chapters)
          }
        })
        return
      default:
        setProblem(NOTE_PROBLEMS.changeFailed)
    }

    field.current?.focus()
  }

  /** «Скасувати» ends the edit by choice, and with it the draft. */
  function cancelEdit() {
    dropDraft(book.slug)
    endWith(edit)
  }

  /** «Увійти і зберегти»: the draft is written, and the edit ends without taking focus anywhere. */
  function leave() {
    if (owner.current !== null) {
      keepDraft({
        account: owner.current,
        bookSlug: book.slug,
        noteId: note.id,
        ...moment,
        text: draft,
      })
    }

    setMode('reading')
    setEnded(0)
    setRestoredLine('')
  }

  async function confirmRemoval() {
    const removal = await removing.run(() => remove(note.id))

    if (removal === undefined) {
      return
    }

    if (removal === 'done') {
      onRemoved()
      announce(NOTE_ANNOUNCEMENTS.removed)
      return
    }

    setProblem(removal === 'signedOut' ? NOTE_PROBLEMS.signedOut : NOTE_PROBLEMS.removeFailed)
    cancelRemoval.current?.focus()
  }

  return (
    <li className="note">
      <div className="note__top">
        <button
          type="button"
          className="note__at"
          data-note-moment={note.id}
          aria-label={`Слухати з ${at}, ${note.chapterTitle}`}
          onClick={() => {
            // First, inside the gesture, as everywhere playback starts.
            unlock()
            resume(book, note.chapterPosition, note.offsetSeconds, { cause: 'note' })
          }}
        >
          <PlaySmallIcon size={14} />
          {at}
        </button>

        <span className="note__where" lang={book.language}>
          {note.chapterTitle}
        </span>

        <span className="note__tools">
          <button
            ref={edit}
            type="button"
            className="note__tool"
            aria-label={`Змінити нотатку на ${at}`}
            onClick={startEditing}
          >
            <EditIcon size={18} />
          </button>
          <button
            ref={remove_}
            type="button"
            className="note__tool"
            aria-label={`Видалити нотатку на ${at}`}
            onClick={() => {
              setProblem('')
              setMode('confirming')
            }}
          >
            <TrashIcon size={18} />
          </button>
        </span>
      </div>

      {mode === 'editing' ? (
        <div className="note__edit">
          <div className="note-where">
            <MomentButton
              book={book}
              chapters={chapters}
              chapterPosition={moment.chapterPosition}
              offsetSeconds={moment.offsetSeconds}
              expanded={choosing !== null}
              onPress={(event) => setChoosing(openedByOf(event))}
              buttonRef={momentButton}
            />
          </div>
          {ended > 0 && (
            <SessionEnded
              bookSlug={book.slug}
              text={draft}
              field={field}
              messageRef={message}
              onLeave={leave}
            />
          )}
          <label htmlFor={fieldId} className="visually-hidden">
            Текст нотатки
          </label>
          <textarea
            ref={field}
            id={fieldId}
            className="note-field"
            rows={4}
            maxLength={NOTE_MAX_LENGTH}
            value={draft}
            aria-invalid={problem === '' ? undefined : true}
            aria-describedby={describedBy}
            onChange={(event) => {
              setDraft(event.target.value)
              setProblem('')
            }}
          />
          <p id={problemId} className="note-problem" role="alert">
            {problem}
          </p>
          {restoredLine !== '' && (
            <p id={restoredId} className="sheet__hint">
              {restoredLine}
            </p>
          )}
          <p id={hintId} className="sheet__hint">
            {remaining < REMAINING_HINT_BELOW && remainingText(remaining)}
          </p>
          <div className="note__actions">
            <PendingButton
              type="button"
              className="sheet__button sheet__button--primary"
              pending={saving.pending}
              shown={saving.shown}
              pendingLabel="Зберігаємо…"
              onClick={save}
            >
              Зберегти
            </PendingButton>
            <button type="button" className="sheet__button" onClick={cancelEdit}>
              Скасувати
            </button>
          </div>

          <Leaving open={choosing !== null}>
            <MomentEditor
              book={book}
              chapters={chapters}
              initial={moment}
              opener={momentButton}
              openedBy={choosing ?? 'keyboard'}
              onDone={(next) => {
                setMoment(next)
                setChoosing(null)
              }}
              onCancel={() => setChoosing(null)}
            />
          </Leaving>
        </div>
      ) : (
        <>
          <p className="note__text">{note.text}</p>

          {mode === 'confirming' && (
            <div className="note__confirm" role="group" aria-label="Видалити нотатку?">
              <p className="note__question">Видалити нотатку?</p>
              <div className="note__actions">
                <PendingButton
                  type="button"
                  className="sheet__button sheet__button--danger"
                  pending={removing.pending}
                  shown={removing.shown}
                  pendingLabel="Видаляємо…"
                  onClick={confirmRemoval}
                >
                  Видалити
                </PendingButton>
                <button
                  ref={cancelRemoval}
                  type="button"
                  className="sheet__button"
                  onClick={() => endWith(remove_)}
                >
                  Скасувати
                </button>
              </div>
              <p className="note-problem" role="alert">
                {problem}
              </p>
            </div>
          )}

          {mode === 'reading' && problem !== '' && (
            <p className="note-problem" role="alert">
              {problem}
            </p>
          )}
        </>
      )}
    </li>
  )
}
