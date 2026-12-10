import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { readSession, useSession } from '../account/useSession'
import { fetchBook, type BookSummary } from '../api/catalogue'
import { listeningPosition, type ListeningPosition, type PositionResult } from '../api/listening'
import { bookHref } from '../catalogue/book'
import { formatRunningTime } from '../catalogue/runningTime'
import { listen, listenKind, type ListenKind } from '../library/listenAction'
import { useSavedBook } from '../library/useSavedBook'
import { usePlayer } from '../player/usePlayer'
import { useFinePointer } from '../useFinePointer'
import { useHydrated } from '../useHydrated'
import { AuthorNames } from './AuthorLink'
import { CoverFrame } from './CoverFrame'
import { ClockIcon, PlaySmallIcon } from './icons'

type BookCardProps = {
  book: BookSummary
  /** h2 under a page's h1; h3 where the page already has h2 sections above the list. */
  headingLevel: 2 | 3
  /** Extra class for a variant of the card, such as a book in progress. */
  className?: string
  /**
   * `action` (the default): the availability badge is a button that turns into
   * what pressing it does. `label`: it only says what it is, for a card that
   * has a button of its own.
   */
  badge?: 'action' | 'label'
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
 * The label explains itself and is an action (2026-12-08). Pointing at it, or
 * focusing it, shows a sentence saying what it means, and the same sentence
 * describes the title link and the button, so a screen reader hears it with the
 * card. The badge itself turns into what pressing it does: «Зберегти» on a book
 * with no recording yet, and on one that can be heard the continue card's
 * offer, «Слухати», «Продовжити», «Відтворити», «Пауза» or «Слухати знову»,
 * done in the mini player without leaving the page. On a screen with no hover
 * the action is drawn from the start, because a tap must not be a surprise.
 * Both words are in the DOM and the stylesheet draws one, so the button's name
 * is always the word on it. Before scripts have run it is a label, as it was,
 * and so it is on a touch screen (owner, 2026-12-08): decided by the
 * `(hover: hover) and (pointer: fine)` media query and never by user agent,
 * where the badge has no action and no tooltip, a tap opens the book like the
 * rest of the card, and the sentence stays the title link's description.
 *
 * The book loaded in the player is marked on every page that lists it: the
 * card is ringed and its label says «Зараз звучить» or «На паузі» instead.
 */
export function BookCard({
  book,
  headingLevel,
  className,
  badge = 'action',
  children,
}: BookCardProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const hintId = useId()
  const player = usePlayer()
  const loaded = player.state.book?.slug === book.slug
  const label = availability(book.hasRecording, loaded, player.state.playing)
  const classes = ['book-card', loaded ? 'book-card--now' : null, className].filter(Boolean)
  const action = useBadgeAction(book, loaded)
  const hydrated = useHydrated()
  const link = useRef<HTMLAnchorElement>(null)
  const finePointer = useFinePointer()
  const interactive = badge === 'action' && hydrated && finePointer

  const badgeClass = `book-card__availability book-card__availability--${label.kind}`
  const pill = (
    <span className={badgeClass}>
      {label.kind === 'soon' ? (
        <ClockIcon size={12} className="book-card__availability-icon" />
      ) : label.kind === 'now' ? (
        <span className="book-card__bars" aria-hidden="true" data-playing={player.state.playing}>
          <span />
          <span />
          <span />
        </span>
      ) : (
        <PlaySmallIcon size={12} className="book-card__availability-icon" />
      )}
      <span className="book-card__status">{label.text}</span>
      {interactive && <span className="book-card__action">{action.text(label.kind)}</span>}
    </span>
  )

  return (
    <li
      className={classes.join(' ')}
      onPointerEnter={interactive ? action.warm : undefined}
      onFocus={interactive ? action.warm : undefined}
    >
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
      <div className="book-card__badge">
        {interactive ? (
          <button
            type="button"
            className="book-card__button"
            aria-describedby={hintId}
            onClick={() => void action.press(label.kind)}
          >
            {pill}
          </button>
        ) : (
          // Pointer only: the keyboard reaches the book through the title link.
          <span className="book-card__static" onClick={() => link.current?.click()}>
            {pill}
          </span>
        )}
        <span className="book-card__hint" id={hintId} role="tooltip">
          {label.hint}
        </span>
      </div>
      {children}
    </li>
  )
}

/**
 * What the badge does when pressed, and the words for it. Everything is read
 * lazily, when a person points at or focuses the card, so a page of twenty
 * books asks the API nothing until somebody shows interest in one.
 */
function useBadgeAction(book: BookSummary, loaded: boolean) {
  const player = usePlayer()
  const { session } = useSession()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const saved = useSavedBook(book.slug, { refresh: false, lazy: true })
  const [heard, setHeard] = useState<{ slug: string; position: ListeningPosition | null } | null>(
    null,
  )
  const busy = useRef(false)

  const signedIn = session.state === 'signedIn'
  const email = signedIn ? session.email : null
  // A book closed in this visit is offered at the place it was closed at (015 FR-017).
  const closed = player.closedPlace(book.slug)
  const position = signedIn ? (closed ?? (heard?.slug === book.slug ? heard.position : null)) : null

  function warm() {
    if (email === null) {
      return
    }

    if (!book.hasRecording) {
      saved.load(email)
    } else if (!loaded && closed === null) {
      void listeningPosition(book.slug).then((result) => {
        if (result.ok) {
          setHeard({ slug: book.slug, position: result.value })
        }
      })
    }
  }

  function toSignIn() {
    const returnTo = encodeURIComponent(`${pathname}${search}`).replaceAll('%2F', '/')

    void navigate(`/sign-in?returnTo=${returnTo}`)
  }

  /** Who is here, waiting for the answer if the session is not known yet. */
  async function who() {
    return session.state === 'loading' ? await readSession() : session
  }

  async function pressSave() {
    const here = await who()

    if (here.state === 'signedIn') {
      saved.press(here.email)
    } else {
      toSignIn()
    }
  }

  async function pressListen() {
    if (loaded && player.state.book !== null) {
      listen(player, player.state.book, true, null)
      return
    }

    // First, inside the gesture: nothing after an await would count.
    player.unlock()

    if ((await who()).state !== 'signedIn') {
      toSignIn()
      return
    }

    // The saved position and the whole book, both fresh: the card holds
    // neither the chapters nor a position it can trust.
    const [detail, heardNow] = await Promise.all([
      fetchBook(book.slug),
      closed !== null
        ? Promise.resolve<PositionResult>({ ok: true, value: closed })
        : listeningPosition(book.slug),
    ])

    if (!detail.ok) {
      player.announce('Не вдалося почати відтворення. Спробуйте ще раз.')
    } else if (!heardNow.ok) {
      // As the book page does: the position may be anywhere, so start from the
      // beginning without a report that would replace one nobody has seen.
      player.resume(detail.value, detail.value.chapters[0].position, 0)
    } else {
      listen(player, detail.value, false, heardNow.value)
    }
  }

  async function press(kind: Availability['kind']) {
    if (busy.current) {
      return
    }

    busy.current = true

    try {
      await (kind === 'soon' ? pressSave() : pressListen())
    } finally {
      busy.current = false
    }
  }

  const known = signedIn && saved.status === 'known'

  function text(kind: Availability['kind']): string {
    if (kind === 'soon') {
      return known && saved.saved ? 'Збережено' : 'Зберегти'
    }

    return LISTEN_TEXT[listenKind(loaded, player.state, position)]
  }

  // What a save came to goes to the page's one polite region rather than to one
  // of its own per card, which a page of twenty books would multiply.
  const { announce } = player
  const { message } = saved

  useEffect(() => {
    if (message !== '') {
      announce(message)
    }
  }, [message, announce])

  return { warm, press, text }
}

const LISTEN_TEXT: Record<ListenKind, string> = {
  pause: 'Пауза',
  play: 'Відтворити',
  again: 'Слухати знову',
  continue: 'Продовжити',
  start: 'Слухати',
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
        hint: 'Запис уже готовий. Приємного прослуховування!',
      }
    : {
        kind: 'soon',
        text: 'Аудіо незабаром',
        hint: 'Запис цієї книжки ще готується. Збережіть її, щоб не загубити.',
      }
}
