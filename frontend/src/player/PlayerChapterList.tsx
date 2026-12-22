import { useEffect, useId, useRef } from 'react'
import type { BookDetail } from '../api/catalogue'
import { formatRunningTime } from '../catalogue/runningTime'
import { SHEET_QUERY } from './sheetPosition'

/** The values of `overflow-y` that make a box the list's scroller. */
const SCROLLS = new Set(['auto', 'scroll', 'hidden'])

type PlayerChapterListProps = {
  book: BookDetail
  /** The chapter loaded in the player. */
  current: number
  onStart: (position: number) => void
  /**
   * Whether the list has a heading of its own. Not when a tab names it: the
   * tab bar over the panel (011 FR-009) says «Розділи» already.
   */
  heading?: boolean
}

/**
 * Every chapter of the book in the player, in the expanded view
 * (contracts/player.md section 2, element 12a, and FR-039).
 *
 * One button per chapter, named by its title alone; the duration is its
 * description and the number is the list's own, so a screen reader hears
 * «Вступ, кнопка, 28 хв» rather than a run of digits first. The loaded one says
 * so with `aria-current`. Starting one plays it from its beginning, and the
 * view stays open: nothing here moves focus (FR-031). The panel that holds it,
 * `.player__chapters`, is the caller's (`ChaptersAndNotes`).
 *
 * The panel scrolls its list by itself, and the playing chapter is kept inside
 * it, on opening and when the chapter changes (018 FR-011, R10), by setting the
 * scroller's own `scrollTop`: never `scrollIntoView`, which would also scroll
 * the page that `<html data-player-open>` locks (R3).
 *
 * On a phone (022 R9) most of the panel is below the screen at «Плеєр», so a
 * chapter is in view only where the panel's box meets the screen, and when it is
 * not it becomes the list's first row, among the few shown there, instead of
 * being centred in a box whose middle is out of sight. The list's `overflow` is
 * `hidden` at «Плеєр», which a script can still scroll.
 */
export function PlayerChapterList({
  book,
  current,
  onStart,
  heading = true,
}: PlayerChapterListProps) {
  const id = useId()
  const list = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>('[aria-current="true"]')

    if (row === null || row === undefined) {
      return
    }

    // The nearest ancestor that scrolls: the selected tab's panel, or the list
    // itself when there are no tabs. `hidden` counts, for a phone's «Плеєр».
    let scroller: HTMLElement | null = list.current
    while (scroller !== null && !SCROLLS.has(getComputedStyle(scroller).overflowY)) {
      scroller = scroller.parentElement
    }

    if (scroller === null) {
      return
    }

    const phone = window.matchMedia(SHEET_QUERY).matches
    // The view rises from the bottom edge (019), and positions read in the middle of it are
    // that much lower than where they will rest.
    const shift = phone ? (scroller.closest('.player__view')?.getBoundingClientRect().top ?? 0) : 0
    const box = scroller.getBoundingClientRect()
    const at = row.getBoundingClientRect()
    const top = Math.max(box.top, phone ? shift : box.top)
    const bottom = Math.min(box.bottom, phone ? shift + window.innerHeight : box.bottom)

    if (at.top >= top && at.bottom <= bottom) {
      return
    }

    const offset = at.top - box.top + scroller.scrollTop

    scroller.scrollTop = Math.max(
      0,
      phone ? offset : offset - (scroller.clientHeight - at.height) / 2,
    )
  }, [current])

  return (
    <>
      {heading && <h2 className="player__chapters-heading">Розділи книжки</h2>}
      <ol ref={list} className="player__chapter-list">
        {book.chapters.map((chapter) => (
          <li key={chapter.position}>
            <button
              type="button"
              className="player__chapter-button"
              aria-current={chapter.position === current ? 'true' : undefined}
              aria-describedby={`${id}-${chapter.position}`}
              onClick={() => onStart(chapter.position)}
            >
              <span className="player__chapter-title" lang={book.language}>
                {chapter.title}
              </span>
              <span
                id={`${id}-${chapter.position}`}
                className="player__chapter-duration"
                aria-hidden="true"
              >
                {formatRunningTime(chapter.runningTimeSeconds)}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </>
  )
}
