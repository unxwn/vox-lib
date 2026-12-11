import type { MouseEvent, RefObject } from 'react'
import type { BookDetail, Chapter } from '../api/catalogue'
import { EditIcon } from '../components/icons'
import { clockTime } from '../player/timeInWords'
import { MOMENT_EDITOR } from './messages'

/**
 * A note's moment as the button that opens the moment editor (013
 * contracts/ui.md section 1), in the note sheet and in a note's edit.
 *
 * Its name is made of its content: a visually hidden «Змінити момент:» before
 * the time and the chapter, so what is read is what is drawn plus the action,
 * and no `aria-label` can disagree with the face (`label-content-name-mismatch`).
 * The dot (generated content, since a one-character text node is a contrast check axe cannot finish) and the pencil are decoration. The name changes only when the moment
 * does, never with playback. Never disabled: a book without a recording opens
 * the editor with its chapter fixed.
 */
export function MomentButton({
  book,
  chapters = book.chapters,
  chapterPosition,
  offsetSeconds,
  expanded,
  onPress,
  buttonRef,
}: {
  book: BookDetail
  chapters?: readonly Chapter[]
  chapterPosition: number
  offsetSeconds: number
  /** The editor this opens is showing. */
  expanded: boolean
  onPress: (event: MouseEvent<HTMLButtonElement>) => void
  buttonRef: RefObject<HTMLButtonElement | null>
}) {
  const title = chapters.find((chapter) => chapter.position === chapterPosition)?.title ?? ''

  return (
    <button
      ref={buttonRef}
      type="button"
      className="note-moment"
      aria-haspopup="dialog"
      aria-expanded={expanded}
      onClick={onPress}
    >
      <span className="visually-hidden">{MOMENT_EDITOR.change}</span>{' '}
      <span className="count count--time">{clockTime(offsetSeconds)}</span>
      <span className="note-moment__chapter" lang={book.language}>
        {title}
      </span>
      <EditIcon size={18} className="note-moment__icon" />
    </button>
  )
}
