import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { useSession } from '../account/useSession'
import { fetchBook, type BookDetail, type Chapter } from '../api/catalogue'
import { NoteIcon } from '../components/icons'
import { StatusRegion } from '../components/StatusRegion'
import { PendingButton, usePendingAction } from '../loading/PendingButton'
import { Leaving } from '../motion/presence'
import { DockItem } from '../player/DockItem'
import { openedByOf, PlayerSheet, type SheetOpening } from '../player/PlayerSheet'
import type { NoteHold } from '../player/PlayerProvider'
import { usePlayer } from '../player/usePlayer'
import {
  NOTE_ANNOUNCEMENTS,
  NOTE_MAX_LENGTH,
  NOTE_NO_CHAPTER,
  NOTE_PROBLEMS,
  REMAINING_HINT_BELOW,
  remainingText,
} from './messages'
import { MomentButton } from './MomentButton'
import { MomentEditor, type Moment } from './MomentEditor'
import { dropDraft, keepDraft } from './noteDraft'
import { useBookNotes, useKeepNotes } from './NotesProvider'
import { SessionEnded } from './SessionEnded'

let sheetCount = 0

/** A draft opened again after signing in (013 contracts/ui.md section 9). */
export type RestoredNote = Moment & {
  text: string
  /** Said under the field and described by it: «Нотатку відновлено…». */
  line: string
}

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
    /** Tells one sheet from the next while the first is still leaving. */
    id: number
    opener: RefObject<HTMLElement | null>
    hold: NoteHold
    restored?: RestoredNote
    openedBy?: SheetOpening
  } | null>(null)
  // Whether the end of this sheet gives playback back. Set for one sheet at a
  // time: «Увійти і зберегти» leaves without resuming, because resuming asks
  // for a recording address on a session that has ended (013 research R8).
  const resumes = useRef(true)

  useEffect(() => {
    if (open === null) {
      return
    }

    const { hold } = open

    resumes.current = true

    return () => {
      if (resumes.current) {
        resumeAfterNote(hold)
      }
    }
  }, [open, resumeAfterNote])

  /**
   * `restored` is a draft being opened again after sign-in: its moment, text and the line
   * saying so; it passes no `openedBy`, so focus is where the sheet puts it for the keyboard.
   * `openedBy` says whether a pointer or a key asked for the sheet (018 FR-025).
   */
  function compose(
    opener: RefObject<HTMLElement | null>,
    restored?: RestoredNote,
    openedBy?: SheetOpening,
  ) {
    setOpen({ id: ++sheetCount, opener, hold: pauseForNote(), restored, openedBy })
  }

  // The sheet that was last asked for, kept while it leaves: `open` is null from
  // the press that closed it, and its exit still needs the props it had (019
  // R4). A new sheet is a new `hold`, so it is a new element, with a fresh text.
  const [shown, setShown] = useState(open)

  if (open !== null && open !== shown) {
    setShown(open)
  }

  const sheet = (
    <Leaving open={open !== null}>
      {shown !== null && (
        <NoteSheet
          key={shown.id}
          book={book}
          hold={shown.hold}
          opener={shown.opener}
          restored={shown.restored}
          openedBy={shown.openedBy}
          onClose={(options) => {
            if (options?.resume === false) {
              resumes.current = false
            }

            setOpen((current) => (current === shown ? null : current))
          }}
        />
      )}
    </Leaving>
  )

  return { compose, sheet, open: open !== null }
}

/**
 * «Нотатка»: the dock's item. Its visible word and its name are the same one
 * word: a name that carried the moment would change every second, and a screen
 * reader would say it again each time (011 FR-024). The moment is in the sheet
 * it opens, captured once and then the person's to change: it is a button that
 * opens the moment editor (013), and the chapter and second it ends on are what
 * the note is saved with.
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
        onClick={(event) => compose(opener, undefined, openedByOf(event))}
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
  restored,
  openedBy,
  onClose,
}: {
  book: BookDetail
  hold: NoteHold
  opener: RefObject<HTMLElement | null>
  restored?: RestoredNote
  openedBy?: SheetOpening
  onClose: (options?: { resume?: boolean }) => void
}) {
  const { announce } = usePlayer()
  const { create, account } = useBookNotes(book.slug, { refresh: false })
  const field = useRef<HTMLTextAreaElement>(null)
  const message = useRef<HTMLDivElement>(null)
  const fieldId = useId()
  const hintId = useId()
  const problemId = useId()
  const restoredId = useId()
  const [text, setText] = useState(restored?.text ?? '')
  const [problem, setProblem] = useState('')
  const [moment, setMoment] = useState<Moment>({
    chapterPosition: restored?.chapterPosition ?? hold.chapterPosition,
    offsetSeconds: restored?.offsetSeconds ?? hold.offsetSeconds,
  })
  const [editing, setEditing] = useState<SheetOpening | null>(null)
  // The book's chapters as last read, replaced when a save finds one has gone.
  const [chapters, setChapters] = useState<readonly Chapter[]>(book.chapters)
  // How many times a save has found the session ended: the message is shown
  // from the first, and focused again by each.
  const [ended, setEnded] = useState(0)
  // The account the notes belonged to when the session ended. The draft is
  // bound to it, whoever the store belongs to by the time it is rewritten.
  const owner = useRef<string | null>(null)
  const momentButton = useRef<HTMLButtonElement>(null)
  const action = usePendingAction()

  // A session that ends while this is open must not take it, and the text, away.
  useKeepNotes(true)

  const remaining = NOTE_MAX_LENGTH - text.length
  const describedBy = [
    problem === '' ? null : problemId,
    restored === undefined ? null : restoredId,
    hintId,
  ]
    .filter((id) => id !== null)
    .join(' ')

  // From the first failure on, the draft follows what is on screen (FR-010),
  // so what the person adds or moves after the message is kept too.
  useEffect(() => {
    if (ended > 0 && owner.current !== null) {
      keepDraft({ account: owner.current, bookSlug: book.slug, noteId: null, ...moment, text })
    }
  }, [ended, book.slug, moment, text])

  // The message takes focus each time it is shown, so it is read where the person is.
  useEffect(() => {
    if (ended > 0) {
      message.current?.focus()
    }
  }, [ended])

  /** Ending the sheet by choice drops the draft: «Скасувати», Escape, «Закрити» and the backdrop. */
  function cancel() {
    dropDraft(book.slug)
    onClose()
  }

  async function save() {
    if (text.trim() === '') {
      setProblem(NOTE_PROBLEMS.empty)
      field.current?.focus()
      return
    }

    // A second press while the first is on its way sends nothing: the action refuses it.
    const written = await action.run(async () => {
      setProblem('')

      return create({ ...moment, text })
    })

    if (written === undefined) {
      return
    }

    switch (written.result) {
      case 'done':
        dropDraft(book.slug)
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
        owner.current ??= account
        setEnded((count) => count + 1)
        return
      case 'noChapter':
        setProblem(NOTE_NO_CHAPTER)
        momentButton.current?.focus()
        // So the editor offers the chapters that are left. Until the answer
        // lands the old list stays, and a read that fails leaves it as it is.
        void fetchBook(book.slug).then((read) => {
          if (read.ok) {
            setChapters(read.value.chapters)
          }
        })
        return
      default:
        setProblem(NOTE_PROBLEMS.saveFailed)
    }

    field.current?.focus()
  }

  // The editor is the sheet's sibling and not its child, so it is a second
  // modal dialog over this one in the top layer, and its Escape is its own.
  return (
    <>
      <PlayerSheet
        title="Нотатка"
        opener={opener}
        onClose={cancel}
        initialFocus={field}
        openedBy={openedBy}
      >
        <div className="note-where">
          <MomentButton
            book={book}
            chapters={chapters}
            chapterPosition={moment.chapterPosition}
            offsetSeconds={moment.offsetSeconds}
            expanded={editing !== null}
            onPress={(event) => setEditing(openedByOf(event))}
            buttonRef={momentButton}
          />
        </div>

        {ended > 0 && (
          <SessionEnded
            bookSlug={book.slug}
            text={text}
            field={field}
            messageRef={message}
            onLeave={() => onClose({ resume: false })}
          />
        )}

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
          aria-describedby={describedBy}
          onChange={(event) => {
            setText(event.target.value)
            setProblem('')
          }}
        />

        <p id={problemId} className="note-problem" role="alert">
          {problem}
        </p>

        {restored !== undefined && (
          <p id={restoredId} className="sheet__hint">
            {restored.line}
          </p>
        )}

        <p id={hintId} className="sheet__hint">
          {remaining < REMAINING_HINT_BELOW && <span>{remainingText(remaining)}. </span>}
          {hold.wasPlaying && 'Поки ви пишете, книжка стоїть на паузі.'}
        </p>

        {/* Inside the dialog: a live region outside a modal dialog is inert while it is open. */}
        <StatusRegion tone="status">
          {action.shown && <span className="visually-hidden">Зберігаємо…</span>}
        </StatusRegion>

        <div className="sheet__actions">
          <PendingButton
            type="button"
            className="sheet__button sheet__button--primary"
            pending={action.pending}
            shown={action.shown}
            pendingLabel="Зберігаємо…"
            onClick={save}
          >
            Зберегти нотатку
          </PendingButton>
          <button type="button" className="sheet__button" onClick={cancel}>
            Скасувати
          </button>
        </div>
      </PlayerSheet>

      <Leaving open={editing !== null}>
        <MomentEditor
          book={book}
          chapters={chapters}
          initial={moment}
          opener={momentButton}
          openedBy={editing ?? 'keyboard'}
          onDone={(next) => {
            setMoment(next)
            setEditing(null)
          }}
          onCancel={() => setEditing(null)}
        />
      </Leaving>
    </>
  )
}
