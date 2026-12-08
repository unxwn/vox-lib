import { useId, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { BookSummary } from '../api/catalogue'
import { bookHref } from '../catalogue/book'
import { formatRunningTime } from '../catalogue/runningTime'
import { AuthorNames } from './AuthorLink'
import { CoverFrame } from './CoverFrame'
import { usePlayer } from '../player/usePlayer'
import { ClockIcon, PlaySmallIcon } from './icons'

type BookCardProps = {
  book: BookSummary
  /** h2 under a page's h1; h3 where the page already has h2 sections above the list. */
  headingLevel: 2 | 3
  /** Extra class for a variant of the card, such as a book in progress. */
  className?: string
  /**
   * Rendered last inside the card. Anything interactive placed here must sit
   * above the title link's stretched `::after` (`position: relative; z-index:
   * 1`), or a click on it opens the book instead (008 ui section 4).
   */
  children?: ReactNode
}

/**
 * How wide a card's cover is laid out at the widest column, for `sizes`. The
 * grid's tracks are at least 220 px and share a 1240 px column, which puts a
 * desktop card at about 270 px.
 */
const COVER_WIDTH = 270

/**
 * One book in a grid of covers (006 User Story 1, contracts/ui.md section 4),
 * on the catalogue, search results and an author's page alike (FR-009).
 *
 * The title is the only link, and its `::after` is stretched over the whole
 * card, so the card is one tab stop named by the title and a click anywhere on
 * it opens the book (FR-004, research R6). Wrapping the card in the link instead
 * would make its name the whole card's text. Everything else is plain text read
 * after the title: the credits (FR-005, no second link inside the first), the
 * running time and the availability label, which says in words what it means
 * rather than leaving it to the colour or the icon (FR-006).
 *
 * The label is drawn over the cover's top-left corner (011 FR-027, research
 * R9) and is last in reading order, after the running time, so a screen reader
 * hears the title, the authors, the running time and the availability, once
 * each. It is in the DOM after the meta line and not inside the cover's frame
 * for that reason, and is placed by the stylesheet at the same offset from the
 * cover's corner on every card, whatever the cover looks like.
 *
 * The title carries no `lang`: a summary does not say what language the book
 * is in, and guessing would be worse than inheriting the page's.
 *
 * The label explains itself (2026-12-08): pointing at it, or focusing the
 * card, shows a sentence saying what it means, and the same sentence is the
 * title link's description, so a screen reader hears it with the card. A click
 * on the label opens the book, as a click anywhere else on the card does.
 *
 * The book loaded in the player is marked on every page that lists it: the
 * card is ringed and its label says «Зараз звучить» or «На паузі» instead.
 */
export function BookCard({ book, headingLevel, className, children }: BookCardProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const link = useRef<HTMLAnchorElement>(null)
  const hintId = useId()
  const { state } = usePlayer()
  const loaded = state.book?.slug === book.slug
  const label = availability(book.hasRecording, loaded, state.playing)
  const classes = ['book-card', loaded ? 'book-card--now' : null, className].filter(Boolean)

  return (
    <li className={classes.join(' ')}>
      <CoverFrame cover={book.cover} width={COVER_WIDTH} />
      <Heading className="book-card__title">
        <Link ref={link} to={bookHref(book.slug)} aria-describedby={hintId}>
          {book.title}
        </Link>
      </Heading>
      <p className="book-card__authors">
        <AuthorNames authors={book.authors} />
      </p>
      <p className="book-card__meta">{formatRunningTime(book.totalRunningTimeSeconds)}</p>
      {/* Pointer only: the keyboard reaches the book through the title link. */}
      <p
        className={`book-card__availability book-card__availability--${label.kind}`}
        onClick={() => link.current?.click()}
      >
        {label.kind === 'soon' ? (
          <ClockIcon size={12} className="book-card__availability-icon" />
        ) : label.kind === 'now' ? (
          <span className="book-card__bars" aria-hidden="true" data-playing={state.playing}>
            <span />
            <span />
            <span />
          </span>
        ) : (
          <PlaySmallIcon size={12} className="book-card__availability-icon" />
        )}
        <span>{label.text}</span>
        <span className="book-card__hint" id={hintId} role="tooltip">
          {label.hint}
        </span>
      </p>
      {children}
    </li>
  )
}

type Availability = { kind: 'listen' | 'soon' | 'now'; text: string; hint: string }

function availability(hasRecording: boolean, loaded: boolean, playing: boolean): Availability {
  if (loaded) {
    return playing
      ? { kind: 'now', text: 'Зараз звучить', hint: 'Ця книжка зараз грає у програвачі.' }
      : { kind: 'now', text: 'На паузі', hint: 'Ця книжка у програвачі, на паузі.' }
  }

  return hasRecording
    ? {
        kind: 'listen',
        text: 'Можна слухати',
        hint: 'Запис уже готовий: відкрийте книжку і слухайте з будь-якого розділу.',
      }
    : {
        kind: 'soon',
        text: 'Аудіо незабаром',
        hint: 'Книжка вже в каталозі, запис ще готується. Збережіть її, щоб не загубити.',
      }
}
