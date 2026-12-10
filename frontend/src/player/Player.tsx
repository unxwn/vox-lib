import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { Link, useLocation } from 'react-router'
import type { BookDetail } from '../api/catalogue'
import {
  CloseIcon,
  CollapseIcon,
  ExpandIcon,
  NextChapterIcon,
  PauseIcon,
  PlayIcon,
  PreviousChapterIcon,
} from '../components/icons'
import { SaveToggle } from '../library/SaveToggle'
import { NoteDockItem } from '../notes/NoteSheet'
import { ChaptersAndNotes } from '../notes/NotesTab'
import { chapterCounter } from './chapterNames'
import { DockItem } from './DockItem'
import { ANNOUNCEMENTS, problemText } from './PlayerProvider'
import { SkipStepControl } from './PlayerSettings'
import { PositionSlider } from './PositionSlider'
import { SleepTimerControl } from './SleepTimerControl'
import { SkipButton } from './SkipButton'
import { SpeedControl } from './SpeedSheet'
import { clockTime } from './timeInWords'
import { usePlayer, useProgress, useWayBack } from './usePlayer'
import { VolumeControl } from './VolumeControl'
import { WayBackControl } from './WayBackControl'

/**
 * The player region: contracts/player.md section 2, as amended on 2026-12-05.
 * A compact bar (variant B on the design canvas) and, after it in source
 * order, an expanded view the bar's last button opens.
 *
 * A named section, so it is a landmark (FR-004), rendered only once something
 * has been loaded in this visit. It never moves focus (FR-031): not on
 * appearing, not on a chapter change, not on finishing, not on an error, and
 * not on expanding or collapsing, which leave focus on the toggle. The first
 * exception is a request from the book page's start controls (014 FR-006): the
 * view opens, focus goes to its heading, and when the view closes, by any
 * route, focus goes back to the control that asked, if it is still there. The
 * second is closing the book (015 FR-018): the player goes and focus moves to
 * the page's main heading, because the control that was focused goes with it.
 *
 * **No control exists twice.** While the view is open the bar renders none of
 * its transport or speed controls, because the view has them; below `40em` the
 * bar's skip forward, clock and speed are hidden, because the view has those
 * too. The volume (015) is in the bar from 60em while the view is closed, and
 * in the view otherwise, and nowhere at all where it is not offered. The way
 * back (012) follows the same rule: it is the next control after
 * the play button, in the bar's transport or the view's, whichever is drawn,
 * and the section says `data-way-back` while it is offered so the bar can make
 * room for its second line. Every button is an icon with its name in `aria-label`, and the names
 * are the contract's. Every icon is the canvas's own, from icons.tsx, at the
 * size contracts/icons.md gives for where it sits (006 FR-020).
 */
export function Player() {
  const player = usePlayer()
  const { state, toggle, skipBack, skipForward, skipIntervals, previous, next } = player
  const { pathname, search } = useLocation()
  const region = useRef<HTMLElement>(null)
  const toggleButton = useRef<HTMLButtonElement>(null)
  const barPlay = useRef<HTMLButtonElement>(null)
  const viewPlay = useRef<HTMLButtonElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // The control that asked for the view, to get focus back when it closes, and
  // whether focus is still owed to the heading (014 R6).
  const returnFocus = useRef<HTMLElement | null>(null)
  const focusHeading = useRef(false)
  const viewId = useId()
  const [expanded, setExpanded] = useState(false)
  // What closing the book said, shown for a few seconds where the player was
  // (015 FR-019), and whether focus is still owed to the page's heading.
  const [notice, setNotice] = useState<{ text: string; key: number } | null>(null)
  const noticeRef = useRef<HTMLParagraphElement>(null)
  const focusPage = useRef(false)
  const short = useShortViewport()
  const wayBackOffered = useWayBack() !== null

  const book = state.book

  // Sign-out removes the player, and a player that comes back starts closed.
  if (book === null && expanded) {
    setExpanded(false)
  }

  // A book that starts again ends the message at once.
  if (book !== null && notice !== null) {
    setNotice(null)
  }

  // Following a link, the bar's «Увійти» among them, leads to a page the view
  // would cover and keep inert, so a new address closes it.
  const address = pathname + search
  const [lastAddress, setLastAddress] = useState(address)

  if (address !== lastAddress) {
    setLastAddress(address)
    setExpanded(false)
  }

  useKeepContentAboveTheBar(region, book !== null)
  useKeepContentAboveTheBar(noticeRef, book === null && notice !== null)
  // Only while the view covers the page. At a short viewport the bar and the
  // view are in flow, cover nothing, and leave the page as reachable as ever.
  useInertPage(book !== null && expanded && !short)

  // The book page's start controls ask for the view (014 FR-006).
  const { fullPlayerRequests } = player

  useEffect(
    () =>
      fullPlayerRequests.subscribe((request) => {
        if (request.kind === 'open') {
          returnFocus.current = request.opener
          focusHeading.current = true
          setExpanded(true)
          return
        }

        // A followed link: focus belongs to its destination (016 R12).
        returnFocus.current = null
        focusHeading.current = false
        setExpanded(false)
      }),
    [fullPlayerRequests],
  )

  // After an expanded render, focus goes to the heading when a request opened
  // the view. The page becomes inert in this same commit, which is fine: the
  // heading is in the player and the control that was focused is not.
  useEffect(() => {
    if (expanded && focusHeading.current) {
      focusHeading.current = false
      heading.current?.focus()
    }
  }, [expanded])

  // When the view closes, by any route, focus goes back to the control that
  // opened it, if it is still in the document. Declared after `useInertPage`
  // on purpose: React runs a commit's passive cleanups before its setups, so
  // the page's `inert` is already lifted here, and focusing an inert element
  // would be refused.
  useEffect(() => {
    if (!expanded) {
      const opener = returnFocus.current

      returnFocus.current = null
      focusHeading.current = false

      if (opener?.isConnected) {
        opener.focus()
      }
    }
  }, [expanded])

  // After the return-focus effect, for the same reason: the page is inert while
  // the view is open, and React lifts that in this commit's cleanups before any
  // of these setups run, so the heading can take focus.
  useEffect(() => {
    if (book === null && focusPage.current) {
      focusPage.current = false
      focusMainHeading()
    }
  }, [book])

  // The message goes by itself.
  useEffect(() => {
    if (notice === null) {
      return
    }

    const timer = window.setTimeout(() => setNotice(null), NOTICE_MS)

    return () => window.clearTimeout(timer)
  }, [notice])

  if (book === null) {
    // Not live: the provider's region already said it, as the bar's status
    // lines are not live either, so it would be said twice.
    return notice === null ? null : (
      <p key={notice.key} ref={noticeRef} className="player-closed">
        {notice.text}
      </p>
    )
  }

  const chapters = book.chapters
  const index = chapters.findIndex((candidate) => candidate.position === state.chapterPosition)
  const chapter = chapters[index]
  const chapterTitle = chapter?.title ?? ''
  const before = chapters[index - 1]
  const after = chapters[index + 1]
  const sources = book.cover?.sources ?? []
  const smallest = sources.reduce<(typeof sources)[number] | undefined>(
    (found, source) => (found === undefined || source.width < found.width ? source : found),
    undefined,
  )
  const srcSet = sources.map((source) => `${source.url} ${source.width}w`).join(', ')
  const authors = book.authors.map((author) => author.name).join(', ')

  // The name is the action it will perform, which is how its state is
  // exposed: no aria-pressed, which would make «Відтворити, натиснуто»
  // ambiguous (research R14).
  const playName = state.playing ? 'Пауза' : 'Відтворити'
  const playIcon = (size: number) =>
    state.playing ? (
      <PauseIcon size={size} className="player__icon" />
    ) : (
      <PlayIcon size={size} className="player__icon" />
    )

  // FR-028 and FR-031: each names where it leads, and one with nowhere to go
  // says so and stays, focusable and inert, rather than vanishing.
  const single = chapters.length === 1
  const previousName = single
    ? 'Попереднього розділу немає'
    : before === undefined
      ? `Попередній розділ: ${chapterTitle}, з початку`
      : `Попередній розділ: ${before.title}`
  const nextName =
    after === undefined ? 'Наступного розділу немає' : `Наступний розділ: ${after.title}`

  // Escape closes the view only while focus is in the player, so it never
  // takes a key from the page. Focus on the toggle stays there; focus inside
  // the view would be left on nothing once the view closes, so it goes back to
  // the toggle, which is where the person opened the view from.
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || !expanded || event.defaultPrevented) {
      return
    }

    const wasInView = view.current?.contains(document.activeElement) ?? false

    setExpanded(false)

    // A view that a start control opened gives focus back to it instead.
    if (wasInView && returnFocus.current === null) {
      toggleButton.current?.focus()
    }
  }

  // The view's own focus is not owed anywhere after this: the page's heading
  // takes it (015 FR-018), and the control that opened the view is not asked.
  function closeBook() {
    returnFocus.current = null
    focusHeading.current = false

    const outcome = player.close()

    if (outcome === null) {
      return
    }

    focusPage.current = true
    setNotice({ text: outcome.text, key: Date.now() })
  }

  return (
    <section
      ref={region}
      className="player"
      data-expanded={expanded ? 'true' : undefined}
      data-way-back={wayBackOffered ? 'true' : undefined}
      aria-label="Програвач"
      onKeyDown={onKeyDown}
    >
      <div className="player__bar">
        <BarProgress />

        {smallest === undefined ? (
          <span className="player__cover player__cover--placeholder" aria-hidden="true" />
        ) : (
          // Decorative: the text beside it names the book.
          <img
            className="player__cover"
            src={smallest.url}
            srcSet={srcSet}
            sizes="40px"
            width={40}
            height={60}
            alt=""
          />
        )}

        <div className="player__titles">
          <p className="player__book" lang={book.language}>
            {book.title}
          </p>
          {state.problem === null ? (
            state.status === 'finished' ? (
              // Seen as well as heard, until something plays again. Not live:
              // the announcement region outside this section already said it,
              // and a second region would say it twice.
              <p className="player__status player__status--finished">{ANNOUNCEMENTS.finished}</p>
            ) : (
              <p className="player__chapter" lang={book.language}>
                {chapterTitle}
              </p>
            )
          ) : (
            // In place of the chapter line, so an error never makes the bar
            // taller. Not live: the announcement region outside this section
            // already said it.
            <p className="player__status">{problemText(state.problem, chapterTitle)}</p>
          )}
        </div>

        {state.problem === 'signedOut' && (
          <Link
            className="player__sign-in"
            to={`/sign-in?returnTo=${encodeURIComponent(pathname + search)}`}
          >
            Увійти
          </Link>
        )}

        {!expanded && (
          <div className="player__transport">
            <SkipButton
              direction="back"
              seconds={skipIntervals.back}
              onSkip={skipBack}
              size={24}
              strokeWidth={2}
            />
            <button
              ref={barPlay}
              type="button"
              className="player__button player__button--play"
              aria-label={playName}
              onClick={toggle}
            >
              {playIcon(22)}
            </button>
            <WayBackControl fallback={barPlay} />
            <SkipButton
              direction="forward"
              seconds={skipIntervals.forward}
              onSkip={skipForward}
              size={24}
              strokeWidth={2}
              className="player__wide-only"
            />
          </div>
        )}

        <div className="player__aside">
          {!expanded && (
            <>
              <BarClock />
              <VolumeControl variant="bar" />
              <SpeedControl variant="bar" />
            </>
          )}

          {/*
            Its name never changes; its state is aria-expanded, and the
            chevron says the same to the eye: up to open, down once open.
          */}
          <button
            ref={toggleButton}
            type="button"
            className="player__button player__toggle"
            aria-label="Розгорнути програвач"
            aria-expanded={expanded}
            aria-controls={viewId}
            onClick={() => {
              // Opened by the toggle, nothing is owed to any start control.
              if (!expanded) {
                returnFocus.current = null
              }

              setExpanded((open) => !open)
            }}
          >
            {expanded ? (
              <CollapseIcon size={22} className="player__icon" />
            ) : (
              <ExpandIcon size={22} className="player__icon" />
            )}
          </button>
        </div>
      </div>

      <div ref={view} id={viewId} className="player__view" hidden={!expanded}>
        {expanded && (
          <>
            {/*
              The cover, blurred and darkened, as the view's ground. Nothing
              with text sits on it directly: every block of text is on an
              opaque panel, or axe could not compute its contrast (CLAUDE.md).
            */}
            {smallest !== undefined && (
              <img className="player__backdrop" src={smallest.url} alt="" />
            )}

            <div className="player__scroller">
              <div className="player__layout">
                <div className="player__now">
                  {sources.length === 0 ? (
                    <span className="player__art player__art--placeholder" aria-hidden="true" />
                  ) : (
                    <img
                      className="player__art"
                      src={sources.reduce((a, b) => (a.width >= b.width ? a : b)).url}
                      srcSet={srcSet}
                      sizes="(min-width: 40em) 256px, 192px"
                      alt=""
                    />
                  )}

                  <div className="player__panel">
                    {/* Focusable by script only: it takes focus when a start control opens the view. */}
                    <h2
                      ref={heading}
                      className="player__heading"
                      tabIndex={-1}
                      lang={book.language}
                    >
                      {chapterTitle}
                    </h2>
                    {/* Said where the person has just been taken to, and not live: the region outside already said it. */}
                    {state.problem !== null && (
                      <p className="player__status player__status--view">
                        {problemText(state.problem, chapterTitle)}
                      </p>
                    )}
                    <p className="player__byline">
                      <span lang={book.language}>{book.title}</span>
                      {authors !== '' && (
                        <>
                          {' · '}
                          <span lang={book.language}>{authors}</span>
                        </>
                      )}
                    </p>

                    <ViewPosition book={book} chapterPosition={state.chapterPosition} />

                    <div className="player__transport player__transport--large">
                      <ChapterButton
                        name={previousName}
                        disabled={single}
                        onActivate={previous}
                        icon={<PreviousChapterIcon size={26} className="player__icon" />}
                      />
                      <SkipButton
                        direction="back"
                        seconds={skipIntervals.back}
                        onSkip={skipBack}
                        size={30}
                        strokeWidth={1.8}
                      />
                      <button
                        ref={viewPlay}
                        type="button"
                        className="player__button player__button--play"
                        aria-label={playName}
                        onClick={toggle}
                      >
                        {playIcon(32)}
                      </button>
                      <WayBackControl fallback={viewPlay} />
                      <SkipButton
                        direction="forward"
                        seconds={skipIntervals.forward}
                        onSkip={skipForward}
                        size={30}
                        strokeWidth={1.8}
                      />
                      <ChapterButton
                        name={nextName}
                        disabled={after === undefined}
                        onActivate={next}
                        icon={<NextChapterIcon size={26} className="player__icon" />}
                      />
                    </div>

                    <VolumeControl variant="view" />

                    {/*
                      The dock (011 research R6): equal items, each an icon above
                      the word that says its state, in one row from 40em and in
                      rows of three below it (015 FR-013). Speed, timer and skip
                      step open a sheet of one shape; Save is a toggle; «Закрити»
                      is neither and is always last. The note item is there for
                      a signed-in listener only (FR-021), between the timer and
                      Save.
                    */}
                    <div className="player-dock" role="group" aria-label="Дії програвача">
                      <SpeedControl variant="dock" />
                      <SleepTimerControl />
                      <NoteDockItem book={book} fallback={toggleButton} />
                      <SaveToggle slug={book.slug} variant="dock" />
                      <SkipStepControl />
                      <DockItem
                        icon={<CloseIcon size={22} className="dock-item__icon" />}
                        word={<span className="dock-item__word">Закрити</span>}
                        name="Закрити книжку"
                        onClick={closeBook}
                      />
                    </div>
                  </div>
                </div>

                <ChaptersAndNotes
                  book={book}
                  current={state.chapterPosition}
                  onStart={(position) => player.start(book, position, { cause: 'chapter' })}
                />
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

/**
 * Previous or next chapter. With nowhere to go it is `aria-disabled` rather
 * than `disabled`: it stays focusable, so focus on it is never lost when the
 * last chapter starts, and its name says why it does nothing (FR-031).
 */
function ChapterButton({
  name,
  disabled,
  onActivate,
  icon,
}: {
  name: string
  disabled: boolean
  onActivate: () => void
  icon: React.ReactNode
}) {
  return (
    <button
      type="button"
      className="player__button"
      aria-label={name}
      aria-disabled={disabled ? 'true' : undefined}
      onClick={disabled ? undefined : onActivate}
    >
      {icon}
    </button>
  )
}

/** The line along the bar's top edge. For the eye only: the slider says it in words. */
function BarProgress() {
  const { elapsed, duration } = useProgress()
  const share = duration > 0 ? Math.min(elapsed / duration, 1) : 0

  return (
    <div className="player__progress" aria-hidden="true">
      <span className="player__progress-fill" style={{ transform: `scaleX(${share})` }} />
    </div>
  )
}

function BarClock() {
  const { elapsed, duration } = useProgress()

  return (
    <span className="player__clock player__wide-only" aria-hidden="true">
      {clockTime(elapsed)} / {clockTime(duration)}
    </span>
  )
}

function ViewPosition({ book, chapterPosition }: { book: BookDetail; chapterPosition: number }) {
  const { seek } = usePlayer()
  const { elapsed, duration } = useProgress()

  return (
    <PositionSlider
      elapsed={elapsed}
      duration={duration}
      chapterOf={chapterCounter(book, chapterPosition)}
      onSeek={(seconds, kind) => seek(seconds, kind === 'move' ? { cause: 'slider' } : undefined)}
    />
  )
}

/** How long the closing message stays (015 FR-019). */
const NOTICE_MS = 6000

/**
 * Focus for a page that has just lost the player's control: its first main
 * heading, made focusable by script, or the main content if it has none.
 */
function focusMainHeading() {
  const main = document.getElementById('main')
  const heading = main?.querySelector<HTMLElement>('h1') ?? null

  if (heading !== null) {
    if (!heading.hasAttribute('tabindex')) {
      heading.setAttribute('tabindex', '-1')
    }

    heading.focus()
  } else {
    main?.focus()
  }
}

/**
 * While the bar, or the closing message that takes its place, is fixed to the
 * viewport, the body's bottom padding reaches from the element's top to the
 * bottom of the viewport, so the end of the page, the footer included, scrolls clear of it;
 * and the document's scroll padding is the same, so an element that takes focus
 * is never scrolled underneath it (WCAG 2.4.11). That is the element's height
 * plus the gap between it and the viewport's bottom: for the bar, whose bottom
 * is the viewport's, its height. When the element is static, at short
 * viewports, it covers nothing and both are dropped, as they are when there is
 * nothing to keep clear of.
 */
function useKeepContentAboveTheBar(region: React.RefObject<HTMLElement | null>, present: boolean) {
  useEffect(() => {
    const element = region.current

    if (!present || element === null) {
      return
    }

    const root = document.documentElement
    const body = document.body

    const update = () => {
      const box = element.getBoundingClientRect()
      const room =
        getComputedStyle(element).position === 'fixed'
          ? `${box.height + Math.max(0, window.innerHeight - box.bottom)}px`
          : ''

      root.style.scrollPaddingBottom = room
      body.style.paddingBottom = room
    }

    const observer = new ResizeObserver(update)
    observer.observe(element)
    window.addEventListener('resize', update)
    update()

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
      root.style.scrollPaddingBottom = ''
      body.style.paddingBottom = ''
    }
  }, [region, present])
}

/**
 * While the view covers the page, the page behind it is `inert`: Tab, a screen
 * reader's virtual cursor and a pointer all stop reaching what cannot be seen.
 * Lifted on collapse, on sign-out (the player goes) and on unmount alike, by
 * the effect's own cleanup.
 */
function useInertPage(active: boolean) {
  useEffect(() => {
    if (!active) {
      return
    }

    const covered = [...document.querySelectorAll<HTMLElement>('.site-header, #main, .site-footer')]

    for (const element of covered) {
      element.inert = true
    }

    return () => {
      for (const element of covered) {
        element.inert = false
      }
    }
  }, [active])
}

/** The same query player.css uses to stop pinning the bar (FR-033). */
const SHORT_VIEWPORT = '(max-height: 30em)'

function subscribeToViewport(onChange: () => void): () => void {
  const query = window.matchMedia(SHORT_VIEWPORT)

  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function useShortViewport(): boolean {
  return useSyncExternalStore(
    subscribeToViewport,
    () => window.matchMedia(SHORT_VIEWPORT).matches,
    () => false,
  )
}
