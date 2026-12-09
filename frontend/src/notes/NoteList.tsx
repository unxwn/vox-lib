import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import type { BookDetail } from '../api/catalogue'
import type { Note } from '../api/notes'
import { EditIcon, PlaySmallIcon, TrashIcon } from '../components/icons'
import { clockTime } from '../player/timeInWords'
import { usePlayer } from '../player/usePlayer'
import {
  NOTE_ANNOUNCEMENTS,
  NOTE_MAX_LENGTH,
  NOTE_PROBLEMS,
  REMAINING_HINT_BELOW,
  remainingText,
} from './messages'
import { useBookNotes, useKeepNotes } from './NotesProvider'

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
 */
export function NoteList({
  book,
  notes,
  onEmpty,
}: {
  book: BookDetail
  notes: readonly Note[]
  /** Where focus goes when the last note is removed and the list goes with it. */
  onEmpty: () => void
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
  onRemoved,
  onGone,
}: {
  book: BookDetail
  note: Note
  onRemoved: () => void
  /** The note was deleted elsewhere and has just left the list. */
  onGone: () => void
}) {
  const { resume, unlock, announce } = usePlayer()
  const { change, remove } = useBookNotes(book.slug, { refresh: false })
  const [mode, setMode] = useState<Mode>('reading')
  const [draft, setDraft] = useState(note.text)
  const [problem, setProblem] = useState('')
  const busy = useRef(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const edit = useRef<HTMLButtonElement>(null)
  const cancelRemoval = useRef<HTMLButtonElement>(null)
  const remove_ = useRef<HTMLButtonElement>(null)
  const fieldId = useId()
  const hintId = useId()
  const problemId = useId()

  useKeepNotes(mode !== 'reading')

  const moment = clockTime(note.offsetSeconds)
  const remaining = NOTE_MAX_LENGTH - draft.length

  function startEditing() {
    setDraft(note.text)
    setProblem('')
    setMode('editing')
  }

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
    // After the controls are back.
    queueMicrotask(() => control.current?.focus())
  }

  async function save() {
    if (busy.current) {
      return
    }

    if (draft.trim() === '') {
      setProblem(NOTE_PROBLEMS.empty)
      field.current?.focus()
      return
    }

    busy.current = true
    const written = await change(note.id, {
      chapterPosition: note.chapterPosition,
      offsetSeconds: note.offsetSeconds,
      text: draft,
    })
    busy.current = false

    switch (written.result) {
      case 'done':
        announce(NOTE_ANNOUNCEMENTS.changed)
        endWith(edit)
        return
      case 'invalid':
        setProblem(NOTE_PROBLEMS.empty)
        break
      case 'gone':
        // Deleted somewhere else. The list has dropped the note and the edit
        // with it, so focus is moved off it, as a removal does, and the news is
        // said politely, there being no place left to write it.
        onGone()
        announce(NOTE_PROBLEMS.gone)
        return
      case 'signedOut':
        setProblem(NOTE_PROBLEMS.signedOut)
        break
      default:
        setProblem(NOTE_PROBLEMS.changeFailed)
    }

    field.current?.focus()
  }

  async function confirmRemoval() {
    if (busy.current) {
      return
    }

    busy.current = true
    const removal = await remove(note.id)
    busy.current = false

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
          aria-label={`Слухати з ${moment}, ${note.chapterTitle}`}
          onClick={() => {
            // First, inside the gesture, as everywhere playback starts.
            unlock()
            resume(book, note.chapterPosition, note.offsetSeconds, { cause: 'note' })
          }}
        >
          <PlaySmallIcon size={14} />
          {moment}
        </button>

        <span className="note__where" lang={book.language}>
          {note.chapterTitle}
        </span>

        <span className="note__tools">
          <button
            ref={edit}
            type="button"
            className="note__tool"
            aria-label={`Змінити нотатку на ${moment}`}
            onClick={startEditing}
          >
            <EditIcon size={18} />
          </button>
          <button
            ref={remove_}
            type="button"
            className="note__tool"
            aria-label={`Видалити нотатку на ${moment}`}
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
            aria-describedby={problem === '' ? hintId : `${problemId} ${hintId}`}
            onChange={(event) => {
              setDraft(event.target.value)
              setProblem('')
            }}
          />
          <p id={problemId} className="note-problem" role="alert">
            {problem}
          </p>
          <p id={hintId} className="sheet__hint">
            {remaining < REMAINING_HINT_BELOW && remainingText(remaining)}
          </p>
          <div className="note__actions">
            <button type="button" className="sheet__button sheet__button--primary" onClick={save}>
              Зберегти
            </button>
            <button type="button" className="sheet__button" onClick={() => endWith(edit)}>
              Скасувати
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="note__text">{note.text}</p>

          {mode === 'confirming' && (
            <div className="note__confirm" role="group" aria-label="Видалити нотатку?">
              <p className="note__question">Видалити нотатку?</p>
              <div className="note__actions">
                <button
                  type="button"
                  className="sheet__button sheet__button--danger"
                  onClick={confirmRemoval}
                >
                  Видалити
                </button>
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
