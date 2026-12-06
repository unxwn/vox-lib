import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { PLAYBACK_RATES, rateLabel } from './playbackRate'
import { PlayerChapterList } from './PlayerChapterList'
import { ANNOUNCEMENTS, problemText } from './PlayerProvider'
import { PositionSlider } from './PositionSlider'
import { clockTime } from './timeInWords'
import { usePlayer, useProgress } from './usePlayer'

/**
 * The player region: contracts/player.md section 2, as amended on 2026-12-05.
 * A compact bar (variant B on the design canvas) and, after it in source
 * order, an expanded view the bar's last button opens.
 *
 * A named section, so it is a landmark (FR-004), rendered only once something
 * has been loaded in this visit. It never moves focus (FR-031): not on
 * appearing, not on a chapter change, not on finishing, not on an error, and
 * not on expanding or collapsing, which leave focus on the toggle.
 *
 * **No control exists twice.** While the view is open the bar renders none of
 * its transport or speed controls, because the view has them; below `40em` the
 * bar's skip forward, clock and speed are hidden, because the view has those
 * too. Every button is an icon with its name in `aria-label`, and the names
 * are the contract's.
 */
export function Player() {
  const player = usePlayer()
  const { state, toggle, skipBack, skipForward, previous, next, setRate } = player
  const { pathname, search } = useLocation()
  const region = useRef<HTMLElement>(null)
  const toggleButton = useRef<HTMLButtonElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const viewId = useId()
  const [expanded, setExpanded] = useState(false)
  const short = useShortViewport()

  const book = state.book

  // Sign-out removes the player, and a player that comes back starts closed.
  if (book === null && expanded) {
    setExpanded(false)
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
  // Only while the view covers the page. At a short viewport the bar and the
  // view are in flow, cover nothing, and leave the page as reachable as ever.
  useInertPage(book !== null && expanded && !short)

  if (book === null) {
    return null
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
  const playIcon = state.playing ? <PauseIcon /> : <PlayIcon />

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

    if (wasInView) {
      toggleButton.current?.focus()
    }
  }

  return (
    <section
      ref={region}
      className="player"
      data-expanded={expanded ? 'true' : undefined}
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
            <button
              type="button"
              className="player__button"
              aria-label="Назад на 10 секунд"
              onClick={skipBack}
            >
              <SkipBackIcon />
            </button>
            <button
              type="button"
              className="player__button player__button--play"
              aria-label={playName}
              onClick={toggle}
            >
              {playIcon}
            </button>
            <button
              type="button"
              className="player__button player__wide-only"
              aria-label="Вперед на 10 секунд"
              onClick={skipForward}
            >
              <SkipForwardIcon />
            </button>
          </div>
        )}

        <div className="player__aside">
          {!expanded && (
            <>
              <BarClock />
              <SpeedControl rate={state.rate} onChange={setRate} className="player__wide-only" />
            </>
          )}

          {/*
            Its name never changes; its state is aria-expanded, and the
            chevron turns to say the same to the eye.
          */}
          <button
            ref={toggleButton}
            type="button"
            className="player__button player__toggle"
            aria-label="Розгорнути програвач"
            aria-expanded={expanded}
            aria-controls={viewId}
            onClick={() => setExpanded((open) => !open)}
          >
            <ChevronIcon />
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
                    <h2 className="player__heading" lang={book.language}>
                      {chapterTitle}
                    </h2>
                    <p className="player__byline">
                      <span lang={book.language}>{book.title}</span>
                      {authors !== '' && (
                        <>
                          {' · '}
                          <span lang={book.language}>{authors}</span>
                        </>
                      )}
                    </p>

                    <ViewPosition chapterNumber={index + 1} chapterCount={chapters.length} />

                    <div className="player__transport player__transport--large">
                      <ChapterButton
                        name={previousName}
                        disabled={single}
                        onActivate={previous}
                        icon={<PreviousIcon />}
                      />
                      <button
                        type="button"
                        className="player__button"
                        aria-label="Назад на 10 секунд"
                        onClick={skipBack}
                      >
                        <SkipBackIcon />
                      </button>
                      <button
                        type="button"
                        className="player__button player__button--play"
                        aria-label={playName}
                        onClick={toggle}
                      >
                        {playIcon}
                      </button>
                      <button
                        type="button"
                        className="player__button"
                        aria-label="Вперед на 10 секунд"
                        onClick={skipForward}
                      >
                        <SkipForwardIcon />
                      </button>
                      <ChapterButton
                        name={nextName}
                        disabled={after === undefined}
                        onActivate={next}
                        icon={<NextIcon />}
                      />
                    </div>

                    {/* The sleep timer and saving to a library, drawn on the
                        canvas beside it, are later features. */}
                    <div className="player__actions">
                      <SpeedControl rate={state.rate} onChange={setRate} />
                    </div>
                  </div>
                </div>

                <PlayerChapterList
                  book={book}
                  current={state.chapterPosition}
                  onStart={(position) => player.start(book, position)}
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

/** Speed: a native select, styled as a pill with a gauge icon (research R14, amended). */
function SpeedControl({
  rate,
  onChange,
  className,
}: {
  rate: number
  onChange: (rate: number) => void
  className?: string
}) {
  const id = useId()

  return (
    <div className={className === undefined ? 'player__speed' : `player__speed ${className}`}>
      <label className="visually-hidden" htmlFor={id}>
        Швидкість відтворення
      </label>
      <GaugeIcon />
      <select
        id={id}
        className="player__speed-select"
        value={String(rate)}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {PLAYBACK_RATES.map((option) => (
          <option key={option} value={String(option)}>
            {rateLabel(option)}
          </option>
        ))}
      </select>
    </div>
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

function ViewPosition({
  chapterNumber,
  chapterCount,
}: {
  chapterNumber: number
  chapterCount: number
}) {
  const { seek } = usePlayer()
  const { elapsed, duration } = useProgress()

  return (
    <PositionSlider
      elapsed={elapsed}
      duration={duration}
      chapterOf={`Розділ ${chapterNumber} з ${chapterCount}`}
      onSeek={seek}
    />
  )
}

/**
 * While the bar is fixed to the bottom of the viewport, the body's bottom
 * padding is its height, so the end of the page, the footer included, scrolls
 * clear of it; and the document's scroll padding is the same, so an element
 * that takes focus is never scrolled underneath it (WCAG 2.4.11). When the bar
 * is static, at short viewports, it covers nothing and both are dropped, as
 * they are when there is no player at all.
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
      const room =
        getComputedStyle(element).position === 'fixed'
          ? `${element.getBoundingClientRect().height}px`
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

// Icons: drawn in currentColor, so forced colours repaint them with the
// button's text, and aria-hidden, because each button's name is its label.

function Icon({ children, filled = false }: { children: React.ReactNode; filled?: boolean }) {
  return (
    <svg
      className="player__icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

function PlayIcon() {
  return (
    <Icon filled>
      <path d="M8 5v14l11-7z" />
    </Icon>
  )
}

function PauseIcon() {
  return (
    <Icon filled>
      <path d="M6 5h4v14H6zm8 0h4v14h-4z" />
    </Icon>
  )
}

function SkipBackIcon() {
  return (
    <Icon>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
      <path d="M10 10v5M13 10h2v5h-2z" strokeWidth="1.5" />
    </Icon>
  )
}

function SkipForwardIcon() {
  return (
    <Icon>
      <path d="M21 12a9 9 0 1 1-3-6.7" />
      <path d="M21 4v5h-5" />
      <path d="M10 10v5M13 10h2v5h-2z" strokeWidth="1.5" />
    </Icon>
  )
}

function PreviousIcon() {
  return (
    <Icon filled>
      <path d="M6 5h2v14H6zM20 5v14L9 12z" />
    </Icon>
  )
}

function NextIcon() {
  return (
    <Icon filled>
      <path d="M16 5h2v14h-2zM4 5v14l11-7z" />
    </Icon>
  )
}

function ChevronIcon() {
  return (
    <Icon>
      <path d="M6 15l6-6 6 6" />
    </Icon>
  )
}

function GaugeIcon() {
  return (
    <Icon>
      <path d="M4 17a8 8 0 1 1 16 0" />
      <path d="M12 17l4-5" />
    </Icon>
  )
}
