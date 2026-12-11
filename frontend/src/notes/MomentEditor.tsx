import { useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import type { BookDetail, Chapter } from '../api/catalogue'
import { PlaySmallIcon } from '../components/icons'
import { PlayerSheet, type SheetOpening } from '../player/PlayerSheet'
import { clockTime, positionInWords } from '../player/timeInWords'
import { usePlayer } from '../player/usePlayer'
import {
  chapterAnnouncement,
  currentAnnouncement,
  MOMENT_EDITOR,
  MOMENT_PROBLEMS,
  momentAnnouncement,
  nudgeLabel,
  PREVIEW_UNAVAILABLE,
} from './messages'
import { clampMoment, NUDGES, nudge, parseClock, sliderDelta, sliderMax } from './moment'

/** Where a note stands: a chapter of the book and whole seconds into it. */
export type Moment = { chapterPosition: number; offsetSeconds: number }

/**
 * The editor needs more room above its opener than the other sheets before it
 * stands there; with less it is centred in the viewport (`PlayerSheet`).
 */
const EDITOR_ROOM = 560

/**
 * The moment editor (013 contracts/ui.md sections 2 to 6): a `PlayerSheet`
 * opened from a note's moment button, with a slider across the chapter, four
 * nudges, a time field, «Поточна позиція» and a three-second preview. It works
 * on a copy, `moment`: «Готово» hands it back, and «Скасувати», Escape, the
 * close button and a press on the backdrop leave the note's moment as it was.
 *
 * **Its own status region.** The player's polite region sits outside every
 * sheet, and a modal sheet makes everything outside itself inert, which takes
 * it out of the accessibility tree; so what the nudges, the time field and
 * «Поточна позиція» do is said here, in a region present from the first
 * render (research R3). The slider adds nothing to it: its own value text is
 * what a screen reader says as it moves, and saying it twice is noise (C5).
 *
 * **A moment past the chapter's end** (a recording replaced by a shorter one)
 * is shown at the end and kept as it is until the person changes it (C4).
 *
 * The preview is the player's, on its own element (research R1); this only
 * asks for it from inside the press, and closing the editor ends it.
 */
export function MomentEditor({
  book,
  chapters = book.chapters,
  initial,
  opener,
  openedBy,
  onDone,
  onCancel,
}: {
  book: BookDetail
  /** The book's chapters as last read: a page that has re-read the book passes the fresh list. */
  chapters?: readonly Chapter[]
  initial: Moment
  /** The moment button that opened this, which gets focus back. */
  opener: RefObject<HTMLElement | null>
  /** How the moment button was pressed (018 FR-025). */
  openedBy: SheetOpening
  onDone: (moment: Moment) => void
  onCancel: () => void
}) {
  const { state, progress, preview, stopPreview } = usePlayer()
  const slider = useRef<HTMLInputElement>(null)
  const timeId = useId()
  const chapterId = useId()
  const chapterNoteId = useId()
  const hintId = useId()
  const refusalId = useId()
  const reasonId = useId()
  const [moment, setMoment] = useState<Moment>(initial)
  const [typed, setTyped] = useState(() => clockTime(clamp(initial, chapters)))
  const [refusal, setRefusal] = useState('')
  const [said, setSaid] = useState('')
  const [previewProblem, setPreviewProblem] = useState('')
  const spoken = useRef('')
  const repeat = useRef<number | undefined>(undefined)

  const chapter = chapters.find((candidate) => candidate.position === moment.chapterPosition)
  const length = chapter?.runningTimeSeconds ?? 0
  const shown = Math.min(moment.offsetSeconds, length)

  // A preview still playing ends with the editor, however the editor goes.
  useEffect(() => () => stopPreview(), [stopPreview])
  useEffect(() => () => window.clearTimeout(repeat.current), [])

  /** Like the player's `announce`: the same text twice is cleared first, or it would not be heard again. */
  function say(text: string) {
    window.clearTimeout(repeat.current)

    if (spoken.current === text) {
      setSaid('')
      repeat.current = window.setTimeout(() => setSaid(text), 100)
    } else {
      setSaid(text)
    }

    spoken.current = text
  }

  /** The moment is `seconds` into the chosen chapter, wherever the change came from. */
  function moveTo(seconds: number) {
    setMoment({ ...moment, offsetSeconds: seconds })
    setTyped(clockTime(seconds))
    setRefusal('')
  }

  /** Another chapter: the moment starts at its beginning (US2 scenario 1). */
  function onChapter(position: number) {
    const target = chapters.find((candidate) => candidate.position === position)

    if (target === undefined) {
      return
    }

    setMoment({ chapterPosition: position, offsetSeconds: 0 })
    setTyped(clockTime(0))
    setRefusal('')
    say(chapterAnnouncement(target.title))
  }

  function onNudge(delta: number) {
    const next = nudge(shown, delta, length)

    moveTo(next)
    // Said even when nothing moved (already at 0:00 or the end), so the press is not silent.
    say(momentAnnouncement(next))
  }

  function onSliderKey(event: KeyboardEvent<HTMLInputElement>) {
    const delta = sliderDelta(event.key, event.shiftKey)

    if (delta === undefined) {
      return
    }

    event.preventDefault()
    moveTo(delta === 'start' ? 0 : delta === 'end' ? length : nudge(shown, delta, length))
  }

  /** Reads the time field: on Enter and when it loses focus. */
  function applyTyped() {
    if (typed.trim() === clockTime(shown)) {
      setTyped(clockTime(shown))
      setRefusal('')
      return
    }

    const seconds = parseClock(typed)

    if (seconds === null) {
      setRefusal(MOMENT_PROBLEMS.notATime)
    } else if (seconds > length) {
      setRefusal(MOMENT_PROBLEMS.pastEnd(length))
    } else {
      moveTo(seconds)
      say(momentAnnouncement(seconds))
    }
  }

  function onCurrent() {
    const { elapsed } = progress.read()
    const position = state.chapterPosition
    const target = chapters.find((candidate) => candidate.position === position)
    const seconds = clampMoment(elapsed, target?.runningTimeSeconds ?? 0)

    setMoment({ chapterPosition: position, offsetSeconds: seconds })
    setTyped(clockTime(seconds))
    setRefusal('')
    say(currentAnnouncement(target?.title ?? '', seconds))
  }

  const unavailable = !book.hasRecording
    ? PREVIEW_UNAVAILABLE.noRecording
    : state.status === 'loading' || state.status === 'recovering'
      ? PREVIEW_UNAVAILABLE.loading
      : state.status === 'failed'
        ? PREVIEW_UNAVAILABLE.failed
        : state.status === 'signedOut'
          ? PREVIEW_UNAVAILABLE.signedOut
          : ''
  const reason = unavailable === '' ? previewProblem : unavailable

  function onPreview() {
    if (unavailable !== '') {
      return
    }

    setPreviewProblem('')

    // Called here, inside the press: the preview element is unlocked before the first await.
    void preview(book, moment.chapterPosition, shown).then((outcome) => {
      if (outcome === 'signedOut') {
        setPreviewProblem(PREVIEW_UNAVAILABLE.signedOut)
      } else if (outcome === 'network') {
        setPreviewProblem(PREVIEW_UNAVAILABLE.network)
      } else if (outcome === 'notFound' || outcome === 'unavailable') {
        setPreviewProblem(PREVIEW_UNAVAILABLE.unavailable)
      }
    })
  }

  return (
    <PlayerSheet
      title={MOMENT_EDITOR.title}
      opener={opener}
      onClose={onCancel}
      initialFocus={slider}
      openedBy={openedBy}
      className="moment-editor"
      room={EDITOR_ROOM}
    >
      <div className="moment-editor__chapter">
        <label htmlFor={chapterId} className="moment-editor__chapter-label">
          {MOMENT_EDITOR.chapter}
        </label>
        {/*
          A native select, so the platform's own picker is what a phone opens and
          the keys are the select's. Choosing applies at once. A book without a
          recording keeps each note in its chapter (C2): the list is shown and
          cannot be changed, and says why.
        */}
        <select
          id={chapterId}
          className="moment-editor__chapter-select"
          value={moment.chapterPosition}
          disabled={!book.hasRecording}
          aria-describedby={book.hasRecording ? undefined : chapterNoteId}
          onChange={(event) => onChapter(Number(event.target.value))}
        >
          {/* A chapter the book no longer has still has to be what the select shows. */}
          {chapter === undefined && (
            <option value={moment.chapterPosition} disabled>
              {'\u2014'}
            </option>
          )}
          {chapters.map((option) => (
            <option key={option.position} value={option.position} lang={book.language}>
              {option.title}
            </option>
          ))}
        </select>
        {!book.hasRecording && (
          <p id={chapterNoteId} className="sheet__hint">
            {MOMENT_EDITOR.noRecordingChapter}
          </p>
        )}
      </div>

      <p className="moment-editor__readout" aria-hidden="true">
        <span className="moment-editor__now">{clockTime(shown)}</span>
        <span className="moment-editor__of"> з {clockTime(length)}</span>
      </p>

      <label className="visually-hidden" htmlFor={`${timeId}-slider`}>
        {MOMENT_EDITOR.slider}
      </label>
      <input
        ref={slider}
        id={`${timeId}-slider`}
        className="moment-editor__slider"
        type="range"
        min={0}
        max={sliderMax(length)}
        step={5}
        value={shown}
        aria-valuetext={positionInWords(shown, length)}
        onChange={(event) => moveTo(clampMoment(Number(event.target.value), length))}
        onKeyDown={onSliderKey}
      />

      <fieldset className="sheet__group moment-editor__nudges">
        <legend className="visually-hidden">{MOMENT_EDITOR.nudges}</legend>
        {NUDGES.map((delta) => (
          <button
            key={delta}
            type="button"
            className="sheet__button moment-editor__nudge"
            onClick={() => onNudge(delta)}
          >
            {nudgeLabel(delta)}
          </button>
        ))}
      </fieldset>

      <div className="moment-editor__time">
        <label htmlFor={timeId} className="moment-editor__time-label">
          {MOMENT_EDITOR.timeField}
        </label>
        <input
          id={timeId}
          className="moment-editor__time-field"
          type="text"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          value={typed}
          aria-invalid={refusal === '' ? undefined : true}
          aria-describedby={refusal === '' ? hintId : `${refusalId} ${hintId}`}
          onChange={(event) => {
            setTyped(event.target.value)
            setRefusal('')
          }}
          onKeyDown={(event) => {
            // Applies the time and stays: Enter must not press «Готово» or close anything.
            if (event.key === 'Enter') {
              event.preventDefault()
              applyTyped()
            }
          }}
          onBlur={applyTyped}
        />
      </div>

      <div className="moment-editor__help">
        <p id={refusalId} className="note-problem" role="alert">
          {refusal}
        </p>
        <p id={hintId} className={refusal === '' ? 'sheet__hint' : 'visually-hidden'}>
          {MOMENT_EDITOR.timeHint}
        </p>
      </div>

      <div className="moment-editor__tools">
        {state.book?.slug === book.slug && (
          <button type="button" className="sheet__button" onClick={onCurrent}>
            {MOMENT_EDITOR.current}
          </button>
        )}
        <button
          type="button"
          className="sheet__button moment-editor__preview"
          aria-disabled={unavailable !== '' ? true : undefined}
          aria-describedby={reason === '' ? undefined : reasonId}
          onClick={onPreview}
        >
          <PlaySmallIcon size={14} />
          {MOMENT_EDITOR.preview}
        </button>
      </div>
      <p id={reasonId} className="sheet__hint">
        {reason}
      </p>

      <div className="sheet__actions">
        <button
          type="button"
          className="sheet__button sheet__button--primary"
          onClick={() => onDone(moment)}
        >
          {MOMENT_EDITOR.done}
        </button>
        <button type="button" className="sheet__button" onClick={onCancel}>
          {MOMENT_EDITOR.cancel}
        </button>
      </div>

      <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {said}
      </div>
    </PlayerSheet>
  )
}

function clamp(moment: Moment, chapters: readonly Chapter[]): number {
  const length =
    chapters.find((chapter) => chapter.position === moment.chapterPosition)?.runningTimeSeconds ?? 0

  return clampMoment(moment.offsetSeconds, length)
}
