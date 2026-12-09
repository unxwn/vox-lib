import { Fragment, useId, useMemo, type ReactNode } from 'react'
import type { BookDetail } from '../api/catalogue'
import { PlaySmallIcon } from '../components/icons'
import { chapterNumberIn } from '../player/chapterNumber'
import { clockTime } from '../player/timeInWords'
import { usePlayer } from '../player/usePlayer'
import type { HistoryEvent } from './event'
import { HISTORY_TEXT } from './messages'
import { entryParts, groupByDay, playPlace, whenParts } from './text'

/**
 * A book's history as days of entries (012 contracts/ui.md section 2 "The
 * list"), for the player's tab and the book page's section alike. One `<h3>`
 * and one `<ol>` per day, newest first. An entry is a sentence, a line of
 * details and «Слухати звідси», which moves playback to the place the entry
 * names; it is a jump when this book is the one loaded, and a plain resume when
 * it is not, which `resume` decides.
 *
 * The arrow between two places is decoration, drawn as generated content on an
 * `aria-hidden` span (axe reads a one-character text node as `shortTextContent`
 * and so as an incomplete contrast check), and a visually hidden « до » stands
 * in for it, so a screen reader hears «розділ 4, 27:10 до
 * розділ 2, 3:05». The button is named by its visible text and then the place,
 * so voice control can say what it sees, and a list of buttons can be told
 * apart. It is absent when the place's chapter is no longer in the book.
 */
export function HistoryList({
  book,
  events,
  isOtherDevice,
}: {
  book: BookDetail
  events: readonly HistoryEvent[]
  isOtherDevice: (event: HistoryEvent) => boolean
}) {
  const { resume, unlock } = usePlayer()
  const numberOf = useMemo(() => {
    const index = chapterNumberIn(book)

    // An entry whose chapter has gone keeps its text, with the position it had.
    return (position: number) => index(position) || position
  }, [book])
  const groups = useMemo(() => groupByDay(events, new Date()), [events])

  return (
    <>
      {groups.map((group) => (
        <HistoryDay key={group.key} heading={group.heading}>
          {group.events.map((event) => {
            const { lead, after } = entryParts(event, numberOf)
            const place = playPlace(event)
            const playable = book.chapters.some(
              (chapter) => chapter.position === place.chapterPosition,
            )
            const parts = whenParts(event, isOtherDevice(event))

            return (
              <li key={event.id} className="history-entry">
                <p className="history-entry__what">
                  {lead}
                  {after !== null && (
                    <>
                      <span className="history-entry__arrow" aria-hidden="true" />
                      <span className="visually-hidden">{HISTORY_TEXT.to}</span>
                      {after}
                    </>
                  )}
                </p>
                <p className="history-entry__when">
                  {parts.map((part, at) => (
                    <Fragment key={at}>
                      {at > 0 && <span aria-hidden="true"> · </span>}
                      {at > 0 && <span className="visually-hidden">, </span>}
                      {part}
                    </Fragment>
                  ))}
                </p>
                {playable && (
                  <button
                    type="button"
                    className="history-entry__play"
                    aria-label={`${HISTORY_TEXT.playFrom}: розділ ${numberOf(place.chapterPosition)}, ${clockTime(place.offsetSeconds)}`}
                    onClick={() => {
                      // First, inside the gesture, as everywhere playback starts.
                      unlock()
                      resume(book, place.chapterPosition, place.offsetSeconds, {
                        cause: 'history',
                      })
                    }}
                  >
                    <PlaySmallIcon size={14} />
                    {HISTORY_TEXT.playFrom}
                  </button>
                )}
              </li>
            )
          })}
        </HistoryDay>
      ))}
    </>
  )
}

function HistoryDay({ heading, children }: { heading: string; children: ReactNode }) {
  const id = useId()

  return (
    <section className="history-day" aria-labelledby={id}>
      <h3 id={id} className="history-day__heading">
        {heading}
      </h3>
      <ol className="history">{children}</ol>
    </section>
  )
}
