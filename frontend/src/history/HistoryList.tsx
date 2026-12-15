import { Fragment, useId, useMemo, type MouseEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { BookDetail } from '../api/catalogue'
import { CHAPTER_ARRIVAL, chapterHref } from '../catalogue/chapterAnchor'
import { PlaySmallIcon } from '../components/icons'
import { motionAllowed } from '../motion/motion'
import { Separated } from '../components/Separated'
import { joinHeard, placePieces } from '../player/chapterNames'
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
 * in for it, so a screen reader hears «Частина 1, розділ 2, 27:10 до Вступ,
 * 3:05» while the eye reads «Частина 1, розділ 2 · 27:10 → Вступ · 3:05»: a
 * chapter is named by its title and never by a number (016 R2, R3). The button is named by its visible text and then the place,
 * so voice control can say what it sees, and a list of buttons can be told
 * apart. It is absent when the place's chapter is no longer in the book.
 *
 * The whole entry is a link to the chapter on the book page (016 FR-014 to
 * FR-017): the sentence is the link, its `::after` stretched over the card, and
 * «Слухати звідси» is lifted above it, the `BookCard` pattern. The link's name
 * is the heard sentence. An entry whose chapter has gone leads to the list's
 * heading, and has no button.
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
  const { collapseFullPlayer, resume, unlock } = usePlayer()
  const groups = useMemo(() => groupByDay(events, new Date()), [events])

  // A plain primary click folds the full player first, so the page behind it is
  // no longer inert when the destination takes focus (016 FR-017, R12). A
  // modified click opens the address elsewhere and leaves the player as it was.
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey
    ) {
      collapseFullPlayer()

      // With motion allowed the page glides to the chapter (019 FR-019, R11).
      // React Router scrolls to the hash itself, instantly, before any hook of
      // ours runs, so the glide has to be asked for before the navigation;
      // `useChapterArrival` clears it, and this does too if no arrival comes.
      if (motionAllowed()) {
        const root = document.documentElement

        root.style.scrollBehavior = 'smooth'
        window.setTimeout(() => {
          if (root.style.scrollBehavior === 'smooth') {
            root.style.scrollBehavior = ''
          }
        }, 3000)
      }
    }
  }

  return (
    <>
      {groups.map((group) => (
        <HistoryDay key={group.key} heading={group.heading}>
          {group.events.map((event) => {
            const { lead, first, after } = entryParts(event, book)
            const place = playPlace(event)
            const playable = book.chapters.some(
              (chapter) => chapter.position === place.chapterPosition,
            )
            const parts = whenParts(event, isOtherDevice(event))

            return (
              <li key={event.id} className="history-entry">
                <p className="history-entry__what">
                  <Link
                    className="history-entry__link"
                    to={chapterHref(book.slug, playable ? place.chapterPosition : null)}
                    state={CHAPTER_ARRIVAL}
                    onClick={follow}
                  >
                    {/* One item inside the flex link, so the pieces read as one sentence. */}
                    <span>
                      {lead}: <Separated pieces={first} book={book} />
                      {after !== null && (
                        <>
                          <span className="history-entry__arrow" aria-hidden="true" />
                          <span className="visually-hidden">{HISTORY_TEXT.to}</span>
                          <Separated pieces={after} book={book} />
                        </>
                      )}
                    </span>
                  </Link>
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
                    aria-label={`${HISTORY_TEXT.playFrom}: ${joinHeard(placePieces(book, place))}`}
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
