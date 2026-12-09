import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { useSession } from '../account/useSession'
import type { BookDetail } from '../api/catalogue'
import { NoteIcon } from '../components/icons'
import { DockItem } from '../player/DockItem'
import { PlayerSheet } from '../player/PlayerSheet'
import type { NoteHold } from '../player/PlayerProvider'
import { usePlayer } from '../player/usePlayer'
import {
  NOTE_ANNOUNCEMENTS,
  NOTE_MAX_LENGTH,
  NOTE_PROBLEMS,
  REMAINING_HINT_BELOW,
  remainingText,
} from './messages'
import { MomentButton } from './MomentButton'
import { MomentEditor, type Moment } from './MomentEditor'
import { useBookNotes, useKeepNotes } from './NotesProvider'

/**
 * Opens the note sheet from whichever control asks, and holds the pause it
 * makes (011 FR-011). Two controls ask, the dock's «Нотатка» and the notes
 * tab's button, so the opening and the closing live here once.
 *
 * Opening pauses playback if it was playing and captures the moment; the end
 * of the sheet gives playback back under the provider's own rule: only if it
 * was playing and nothing else has decided otherwise since.
 *
 * **The hold is released by the sheet's end, not by a handler.** Saved,
 * cancelled, Escape, the close button and the backdrop all end it, and so does
 * the sheet being unmounted without any of them, as when Back collapses the
 * expanded player. Tying the release to the effect that outlives exactly one
 * sheet covers both, and runs it once. For the same reason `close` is bound to
 * the sheet it was made for: a save that resolves after «Скасувати» and a new
 * sheet must not close the new one.
 */
export function useNoteComposer(book: BookDetail) {
  const { pauseForNote, resumeAfterNote } = usePlayer()
  const [open, setOpen] = useState<{
    opener: RefObject<HTMLElement | null>
    hold: NoteHold
  } | null>(null)

  useEffect(() => {
    if (open === null) {
      return
    }

    const { hold } = open

    return () => resumeAfterNote(hold)
  }, [open, resumeAfterNote])

  function compose(opener: RefObject<HTMLElement | null>) {
    setOpen({ opener, hold: pauseForNote() })
  }

  const sheet =
    open === null ? null : (
      <NoteSheet
        book={book}
        hold={open.hold}
        opener={open.opener}
        onClose={() => setOpen((current) => (current === open ? null : current))}
      />
    )

  return { compose, sheet, open: open !== null }
}

/**
 * «Нотатка»: the dock's item. Its visible word and its name are the same one
 * word: a name that carried the moment would change every second, and a screen
 * reader would say it again each time (011 FR-024). The moment is in the sheet
 * it opens, captured once.
 *
 * Notes are a signed-in person's, so nobody else is offered the item (FR-021).
 * An open sheet is the exception: a session that ends under it leaves it, and
 * the item it opened from, until it closes, so what was written is not lost
 * and the save can say what happened. Focus then goes to `fallback`, the item
 * being gone.
 */
export function NoteDockItem({
  book,
  fallback,
}: {
  book: BookDetail
  fallback: RefObject<HTMLElement | null>
}) {
  const { session } = useSession()
  const opener = useRef<HTMLButtonElement>(null)
  const { compose, sheet, open } = useNoteComposer(book)
  const shown = session.state === 'signedIn' || open
  const was = useRef(shown)

  useEffect(() => {
    if (was.current && !shown && document.activeElement === document.body) {
      fallback.current?.focus()
    }

    was.current = shown
  })

  if (!shown) {
    return null
  }

  return (
    <>
      <DockItem
        buttonRef={opener}
        icon={<NoteIcon size={22} className="dock-item__icon" />}
        word={<span className="dock-item__word">Нотатка</span>}
        name="Нотатка"
        opens
        expanded={open}
        onClick={() => compose(opener)}
      />

      {sheet}
    </>
  )
}

/**
 * The composer: the moment and chapter it will be kept against, as a button
 * that opens the moment editor (013), a field, and «Зберегти нотатку». The
 * moment starts as the one the sheet opened at and is whatever «Готово» in the
 * editor last left. An empty field is refused in words and keeps focus in
 * the field; a failed save is said next to it and the sheet stays, so what was
 * written is not lost.
 */
function NoteSheet({
  book,
  hold,
  opener,
  onClose,
}: {
  book: BookDetail
  hold: NoteHold
  opener: RefObject<HTMLElement | null>
  onClose: () => void
}) {
  const { announce } = usePlayer()
  const { create } = useBookNotes(book.slug, { refresh: false })
  const field = useRef<HTMLTextAreaElement>(null)
  const fieldId = useId()
  const hintId = useId()
  const problemId = useId()
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
  const [moment, setMoment] = useState<Moment>({
    chapterPosition: hold.chapterPosition,
    offsetSeconds: hold.offsetSeconds,
  })
  const [editing, setEditing] = useState(false)
  const momentButton = useRef<HTMLButtonElement>(null)
  const saving = useRef(false)

  // A session that ends while this is open must not take it, and the text, away.
  useKeepNotes(true)

  const remaining = NOTE_MAX_LENGTH - text.length

  async function save() {
    if (saving.current) {
      return
    }

    if (text.trim() === '') {
      setProblem(NOTE_PROBLEMS.empty)
      field.current?.focus()
      return
    }

    saving.current = true
    setProblem('')

    const written = await create({ ...moment, text })

    saving.current = false

    switch (written.result) {
      case 'done':
        announce(NOTE_ANNOUNCEMENTS.saved)
        onClose()
        return
      case 'invalid':
        setProblem(NOTE_PROBLEMS.empty)
        break
      case 'limit':
        setProblem(NOTE_PROBLEMS.limit)
        break
      case 'signedOut':
        setProblem(NOTE_PROBLEMS.signedOut)
        break
      default:
        setProblem(NOTE_PROBLEMS.saveFailed)
    }

    field.current?.focus()
  }

  // The editor is the sheet's sibling and not its child, so it is a second
  // modal dialog over this one in the top layer, and its Escape is its own.
  return (
    <>
      <PlayerSheet title="Нотатка" opener={opener} onClose={onClose} initialFocus={field}>
        <div className="note-where">
          <MomentButton
            book={book}
            chapterPosition={moment.chapterPosition}
            offsetSeconds={moment.offsetSeconds}
            expanded={editing}
            onPress={() => setEditing(true)}
            buttonRef={momentButton}
          />
        </div>

        <label htmlFor={fieldId} className="visually-hidden">
          Текст нотатки
        </label>
        <textarea
          ref={field}
          id={fieldId}
          className="note-field"
          rows={5}
          maxLength={NOTE_MAX_LENGTH}
          value={text}
          placeholder="Що хочете запам’ятати?"
          aria-invalid={problem === '' ? undefined : true}
          aria-describedby={problem === '' ? hintId : `${problemId} ${hintId}`}
          onChange={(event) => {
            setText(event.target.value)
            setProblem('')
          }}
        />

        <p id={problemId} className="note-problem" role="alert">
          {problem}
        </p>

        <p id={hintId} className="sheet__hint">
          {remaining < REMAINING_HINT_BELOW && <span>{remainingText(remaining)}. </span>}
          {hold.wasPlaying && 'Поки ви пишете, книжка стоїть на паузі.'}
        </p>

        <div className="sheet__actions">
          <button type="button" className="sheet__button sheet__button--primary" onClick={save}>
            Зберегти нотатку
          </button>
          <button type="button" className="sheet__button" onClick={onClose}>
            Скасувати
          </button>
        </div>
      </PlayerSheet>

      {editing && (
        <MomentEditor
          book={book}
          initial={moment}
          opener={momentButton}
          onDone={(next) => {
            setMoment(next)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      )}
    </>
  )
}
