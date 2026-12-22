import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { toast } from 'sonner'
import type { BookDetail } from '../api/catalogue'
import {
  CheckIcon,
  CloseIcon,
  CollapseIcon,
  ExpandIcon,
  NextChapterIcon,
  PauseIcon,
  PlayIcon,
  PreviousChapterIcon,
} from '../components/icons'
import type { ListeningPosition } from '../api/listening'
import { listen } from '../library/listenAction'
import { usePresence } from '../motion/presence'
import { SaveToggle } from '../library/SaveToggle'
import { NoteDockItem } from '../notes/NoteSheet'
import { ChaptersAndNotes } from '../notes/NotesTab'
import { chapterCounter } from './chapterNames'
import { DockItem } from './DockItem'
import { ANNOUNCEMENTS, problemText } from './PlayerProvider'
import { SkipStepControl } from './PlayerSettings'
import { focusFor, openedByOf, type SheetOpening } from './PlayerSheet'
import { PositionSlider } from './PositionSlider'
import { SleepTimerControl } from './SleepTimerControl'
import { SkipButton } from './SkipButton'
import { SpeedControl } from './SpeedSheet'
import { useSession } from '../account/useSession'
import { focusMainHeading, leaveToast } from '../components/focusMainHeading'
import { useKeepClearOfToast } from '../components/useKeepClearOfToast'
import { RevealImg } from '../loading/RevealImg'
import { clockTime } from './timeInWords'
import { usePlayer, useProgress, useWayBack } from './usePlayer'
import { type Detent } from './sheetPosition'
import { usePlayerSheet } from './usePlayerSheet'
import { VolumeControl } from './VolumeControl'
import { WayBackControl } from './WayBackControl'

/**
 * The player region: contracts/player.md section 2, as amended on 2026-12-05.
 * A compact bar (variant B on the design canvas) and, after it in source
 * order, an expanded view the bar's last button opens.
 *
 * A named section, so it is a landmark (FR-004), rendered only once something
 * has been loaded in this visit. It never moves focus (FR-031) on appearing,
 * on a chapter change, on finishing or on an error. Opening the view is the
 * first exception: by the bar's toggle or by a book page's start control (014
 * FR-006) focus goes to the view's heading (018 FR-003), and when the view
 * closes, by «Згорнути» or Escape, focus goes back to the control that asked,
 * if it is still there, and otherwise to the toggle. The second exception is
 * closing the book (015 FR-018): the player goes and focus moves to the page's
 * main heading, because the control that was focused goes with it.
 *
 * **No control exists twice.** The bar is `display: none` while the view is
 * open (018 FR-001, from the region's `data-expanded`), so it renders its
 * transport, clock, volume and speed always and nothing in it is reachable
 * behind the view; below `40em` the bar's skip forward, clock and speed are
 * hidden, because the view has those too. The volume (015) is in the bar from
 * 60em while the view is closed, and in the view otherwise, and nowhere at all
 * where it is not offered. The way back (012) follows the same rule: it is the
 * next control after the play button, in the bar's transport or the view's,
 * whichever is drawn, and the section says `data-way-back` while it is offered
 * so the bar can make room for its second line. Every button is an icon with
 * its name in `aria-label`, and the names are the contract's. Every icon is the
 * canvas's own, from icons.tsx, at the size contracts/icons.md gives for where
 * it sits (006 FR-020).
 */
export function Player() {
  const player = usePlayer()
  const { notice: sessionNotice, dismissNotice: dismissSessionNotice } = useSession()
  const { state, toggle, skipBack, skipForward, skipIntervals, previous, next } = player
  // The toast's action runs long after the render that made it, so it reads the player as it is.
  const latestPlayer = useRef(player)

  useEffect(() => {
    latestPlayer.current = player
  })
  const { pathname, search } = useLocation()
  const region = useRef<HTMLElement>(null)
  const toggleButton = useRef<HTMLButtonElement>(null)
  const barPlay = useRef<HTMLButtonElement>(null)
  const viewPlay = useRef<HTMLButtonElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const listToggle = useRef<HTMLButtonElement>(null)
  // Ends the room kept under a scrolled list at «Список», when there is one.
  const endRoom = useRef<(() => void) | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // The control that asked for the view, to get focus back when it closes, and
  // whether focus is still owed to the heading (014 R6). `focusToggle` is set
  // by «Згорнути» and Escape: only they leave focus owed to the bar's toggle,
  // when no control asked for the view (018 R4).
  const returnFocus = useRef<HTMLElement | null>(null)
  const focusHeading = useRef(false)
  // How the view was asked for: a pointer's focus on the heading is drawn without a ring.
  const openedBy = useRef<SheetOpening>('keyboard')
  const focusToggle = useRef(false)
  const viewId = useId()
  const [expanded, setExpanded] = useState(false)
  // What closing the book said, shown where the player was until the listener
  // dismisses it, follows a link, starts a book or signs out (015 FR-019, 018
  // FR-030 to FR-035), with the book and the place it can continue from; and
  // whether focus is still owed to the page's heading, or to the bar's play
  // button after «Продовжити слухати».
  const [notice, setNotice] = useState<{
    text: string
    book: BookDetail
    place: ListeningPosition | null
    key: number
  } | null>(null)
  const focusPage = useRef(false)
  const closingToast = useRef(false)
  const endedByScript = useRef(new Set<string | number>())
  const focusBarPlay = useRef(false)
  const short = useShortViewport()
  const wayBackOffered = useWayBack() !== null
  // Focus, the page's `inert`, `aria-expanded` and Escape follow `expanded`, at
  // the press; only the picture of the view follows `present`, which stays true
  // while it leaves (019 FR-002, R6). The view is `inert` while it does, so it
  // is out of the accessibility tree, the tab order and hit testing.
  const presence = usePresence(expanded, view)

  const book = state.book

  // «Згорнути» and Escape: the one way the view closes by the listener's own
  // act. Focus is given back by the effect above.
  function collapse() {
    focusToggle.current = true
    setExpanded(false)
  }

  // The phone's sheet (022): where the scroller rests, and the fold, which is «Згорнути»'s.
  const sheet = usePlayerSheet({
    scroller,
    active: book !== null && expanded,
    onCollapse: collapse,
    onChange: rescueFocus,
  })
  // `inert` only in the band, and absent, not false, elsewhere (022 contracts/ui.md section 4).
  // `aria-hidden` with it, for the same parts: `inert` already takes them out of the tree, but
  // a locator or a tool that does not read it would count two play buttons.
  const listAway = sheet.inBand && sheet.detent === 'list'
  const playerAway = sheet.inBand && sheet.detent === 'player'

  // What becomes `inert` at the other resting place cannot keep focus (022 FR-015): the list
  // button, which is reachable at both, takes it before the move, while the part is still
  // focusable. `preventScroll`, or the focus would scroll the sheet it is about to move.
  function rescueFocus(next: Detent) {
    const active = document.activeElement
    const within = (selector: string) => active?.closest(selector) != null

    if (
      next === 'list'
        ? within('.player__controls') || within('.player__collapse')
        : within('.player__compact')
    ) {
      listToggle.current?.focus({ preventScroll: true })
    }

    // The list scrolled into the room under it at «Плеєр» keeps the room at «Список», or the
    // panel's scroll would clamp to 0 and every row would jump under the finger (022 R2). Held
    // until the next move to «Список»: back at «Плеєр» the band's own rule has the room, and
    // taking the attribute off before that render would clamp the scroll there.
    if (next === 'list') {
      endRoom.current?.()
      endRoom.current = keepRoom(scroller.current)
    }
  }

  // The × and Escape: the message goes, and focus, which was on it, goes to the
  // page's heading as it did when the book closed.
  function dismissNotice() {
    setNotice(null)
    endClosingToast()
    focusMainHeading()
  }

  // Sonner calls a toast's `onDismiss` for a dismissal made by script as well as for the ×, so
  // the one that is ours is marked, and the × (the only one that is not) is told by its absence.
  function endClosingToast() {
    if (closingToast.current) {
      closingToast.current = false
      endedByScript.current.add(closingToastId)
      toast.dismiss(closingToastId)
    }
  }

  // Sign-out removes the player, and a player that comes back starts closed.
  if (book === null && expanded) {
    setExpanded(false)
  }

  // A book that starts again ends the message at once.
  if (book !== null && notice !== null) {
    setNotice(null)
  }

  // Never two messages at once: the site's own, about the session, replaces this one
  // (021 FR-036); the toast goes with `notice`, as it does for every other way out.
  if (sessionNotice !== null && notice !== null) {
    setNotice(null)
  }

  // Following a link, the bar's «Увійти» among them, leads to a page the view
  // would cover and keep inert, so a new address closes it.
  const address = pathname + search
  const [lastAddress, setLastAddress] = useState(address)

  if (address !== lastAddress) {
    setLastAddress(address)
    setExpanded(false)
    setNotice(null)
  }

  // A place that is no longer kept (the listener signed out) is not offered.
  if (notice !== null && notice.place !== null && player.closedPlace(notice.book.slug) === null) {
    setNotice(null)
  }

  // The bar's height is frozen while the view is open: the bar is hidden then
  // and the region shrinks to its border, which would shorten the page behind
  // the view and move a page scrolled to its end (018 R2).
  useKeepContentAboveTheBar(region, book !== null, expanded)
  useKeepClearOfToast(book === null && notice !== null, '.toast--closing')
  // Only while the view covers the page. At a short viewport the bar and the
  // view are in flow, cover nothing, and leave the page as reachable as ever.
  useInertPage(book !== null && expanded && !short)
  useLockPageScroll(book !== null && expanded && !short)

  // The book page's start controls ask for the view (014 FR-006).
  const { fullPlayerRequests } = player

  useEffect(
    () =>
      fullPlayerRequests.subscribe((request) => {
        if (request.kind === 'open') {
          returnFocus.current = request.opener
          focusHeading.current = true
          openedBy.current = request.openedBy
          setExpanded(true)
          return
        }

        // A followed link: focus belongs to its destination (016 R12).
        returnFocus.current = null
        focusHeading.current = false
        focusToggle.current = false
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
      focusFor(heading.current, openedBy.current)
    }
  }, [expanded])

  // When the view closes, by any route, focus goes back to the control that
  // opened it, if it is still in the document, and when «Згорнути» or Escape
  // closed it and nothing asked for it, to the bar's toggle, which is shown
  // again in this commit (018 R4). Declared after `useInertPage` on purpose:
  // React runs a commit's passive cleanups before its setups, so the page's
  // `inert` is already lifted here, and focusing an inert element would be
  // refused.
  useEffect(() => {
    if (!expanded) {
      const opener = returnFocus.current
      const toggle = focusToggle.current

      returnFocus.current = null
      focusHeading.current = false
      focusToggle.current = false

      if (opener?.isConnected) {
        opener.focus()
      } else if (toggle) {
        toggleButton.current?.focus()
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

  // After «Продовжити слухати» the bar is back, and the press that asked for it
  // was on a control that is gone: focus goes to the bar's play button.
  useEffect(() => {
    if (book !== null && focusBarPlay.current) {
      focusBarPlay.current = false

      leaveToast()
      barPlay.current?.focus()
    }
  }, [book])

  // The closing message is a toast (018 round 2, T060): it is shown by `closeBook`, and it
  // goes when `notice` does, which is every way the old message went: a new address, a book
  // that starts again, a place no longer kept, sign-out. Its own × calls `dismissNotice` too.
  useEffect(() => {
    if (notice === null) {
      endClosingToast()
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [notice])

  // Escape inside the toast goes the way its × does, as it did for the message.
  useEffect(() => {
    if (notice === null) {
      return
    }

    function onEscape(event: globalThis.KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        event.target instanceof Element &&
        event.target.closest('.toast--closing') !== null
      ) {
        dismissNotice()
      }
    }

    document.addEventListener('keydown', onEscape)

    return () => document.removeEventListener('keydown', onEscape)
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [notice])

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
  // takes a key from the page.
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || !expanded || event.defaultPrevented) {
      return
    }

    collapse()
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
    // The closing message replaces a session message that is still up (021 FR-036); both
    // changes land in one render, so this one is not dropped by the rule above.
    dismissSessionNotice()
    setNotice({ ...outcome, key: Date.now() })
    closingToast.current = true
    showClosingToast(outcome, {
      onContinue: () => {
        focusBarPlay.current = true
        latestPlayer.current.unlock()
        listen(latestPlayer.current, outcome.book, false, outcome.place)
      },
      onHide: (id) => {
        // A message that went by script, or one already replaced by a later close, is not the ×.
        if (endedByScript.current.delete(id) || id !== closingToastId) {
          return
        }

        closingToast.current = false
        setNotice(null)
        focusMainHeading()
      },
    })
  }

  return (
    <section
      ref={region}
      className="player"
      data-expanded={expanded ? 'true' : undefined}
      data-view-leaving={presence.leaving ? 'true' : undefined}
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
          <RevealImg
            key={smallest.url}
            className="player__cover"
            fallback={
              <span className="player__cover player__cover--placeholder" aria-hidden="true" />
            }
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

        <div className="player__aside">
          <BarClock />
          <VolumeControl variant="bar" />
          <SpeedControl variant="bar" />

          {/*
            Its name never changes. It can only open the view, because the bar
            is hidden while the view is open (018 FR-001), so `aria-expanded`
            reads false whenever it can be read at all; the view's own
            «Згорнути» closes it.
          */}
          <button
            ref={toggleButton}
            type="button"
            className="player__button player__toggle"
            aria-label="Розгорнути програвач"
            aria-expanded={expanded}
            aria-controls={viewId}
            onClick={(event) => {
              // Opened by the toggle: nothing is owed to any start control, and
              // focus goes to the heading like every other opening (018 FR-003).
              returnFocus.current = null
              focusHeading.current = true
              openedBy.current = openedByOf(event)
              setExpanded(true)
            }}
          >
            <ExpandIcon size={22} className="player__icon" />
          </button>
        </div>
      </div>

      <div
        ref={view}
        id={viewId}
        className="player__view"
        hidden={!presence.present}
        inert={presence.leaving}
        data-leaving={presence.leaving ? 'true' : undefined}
        data-detent={sheet.inBand ? sheet.detent : undefined}
      >
        {presence.present && (
          <>
            <div ref={scroller} className="player__scroller">
              {/* The fold: empty, a screen tall, for a finger only (022). */}
              <div className="player__dismiss" aria-hidden="true" />

              <div className="player__sheet">
                {/*
                  The cover, blurred, as the view's ground: decoration (Constitution
                  I, 018 FR-012), so hidden from assistive technology and from
                  selection. Nothing with text sits on it except the stage, whose
                  scrim the pixel spec measures, and every other block of text is
                  on an opaque surface, or axe could not compute its contrast
                  (CLAUDE.md).
                */}
                {smallest !== undefined && (
                  <div className="player__backdrop-frame" aria-hidden="true">
                    <RevealImg
                      key={smallest.url}
                      className="player__backdrop"
                      src={smallest.url}
                      alt=""
                      aria-hidden="true"
                    />
                  </div>
                )}

                <div className="player__layout">
                  <div className="player__head">
                    {/* A hint for the swipe down (T057), for the eye only. */}
                    <span className="player__grabber" aria-hidden="true" />
                    <button
                      type="button"
                      className="player__collapse"
                      aria-label="Згорнути програвач"
                      inert={listAway}
                      aria-hidden={listAway ? true : undefined}
                      onClick={collapse}
                    >
                      <CollapseIcon size={22} className="player__icon" />
                      <span>Згорнути</span>
                    </button>

                    {/*
                      The head at «Список»: what is playing, and its button, while the cover and
                      the controls are scrolled away under it. A second play button, so it is
                      `inert` at «Плеєр» and the controls are at «Список»: one is reachable.
                    */}
                    <div
                      className="player__compact"
                      inert={playerAway}
                      aria-hidden={playerAway ? true : undefined}
                    >
                      {smallest === undefined ? (
                        <span
                          className="player__compact-cover player__art--placeholder"
                          aria-hidden="true"
                        />
                      ) : (
                        <img
                          className="player__compact-cover"
                          src={smallest.url}
                          width={32}
                          height={48}
                          alt=""
                        />
                      )}
                      <div className="player__compact-titles">
                        <p className="player__compact-book" lang={book.language}>
                          {book.title}
                        </p>
                        <p className="player__compact-chapter" lang={book.language}>
                          {chapterTitle}
                          <CompactClock />
                        </p>
                      </div>
                      <button
                        type="button"
                        className="player__button player__button--play"
                        aria-label={playName}
                        onClick={toggle}
                      >
                        {playIcon(24)}
                      </button>
                    </div>

                    <button
                      ref={listToggle}
                      type="button"
                      className="player__list-toggle"
                      aria-label="Список на весь екран"
                      aria-pressed={sheet.detent === 'list'}
                      onClick={() => sheet.moveTo(sheet.detent === 'list' ? 'player' : 'list')}
                    >
                      {sheet.detent === 'list' ? (
                        <CollapseIcon size={22} className="player__icon" />
                      ) : (
                        <ExpandIcon size={22} className="player__icon" />
                      )}
                    </button>
                  </div>

                  {/* The place of «Плеєр»: the head, the cover and the controls rows (022 R3). */}
                  <span className="player__snap" aria-hidden="true" />

                  <div className="player__cluster">
                    {sources.length === 0 ? (
                      <span className="player__art player__art--placeholder" aria-hidden="true" />
                    ) : (
                      <RevealImg
                        key={sources.reduce((a, b) => (a.width >= b.width ? a : b)).url}
                        className="player__art"
                        fallback={
                          <span
                            className="player__art player__art--placeholder"
                            aria-hidden="true"
                          />
                        }
                        src={sources.reduce((a, b) => (a.width >= b.width ? a : b)).url}
                        srcSet={srcSet}
                        sizes="(min-width: 60em) min(16.83vw - 1.39rem, 10.71vw + 4.11rem), 11rem"
                        alt=""
                      />
                    )}

                    <div
                      className="player__controls"
                      inert={listAway}
                      aria-hidden={listAway ? true : undefined}
                    >
                      <div className="player__stage">
                        {/* Focusable by script only: it takes focus whenever the view opens. */}
                        <h2
                          ref={heading}
                          className="player__heading"
                          tabIndex={-1}
                          lang={book.language}
                        >
                          {chapterTitle}
                        </h2>
                        {/*
                      Said where the person has just been taken to, and not live: the region
                      outside already said it. The bar is hidden while the view is open, so
                      «Увійти» is drawn here too and never twice (018 R12).
                    */}
                        {state.problem !== null && (
                          <p className="player__status player__status--view">
                            {problemText(state.problem, chapterTitle)}
                          </p>
                        )}
                        {state.problem === 'signedOut' && (
                          <Link
                            className="player__sign-in"
                            to={`/sign-in?returnTo=${encodeURIComponent(pathname + search)}`}
                          >
                            Увійти
                          </Link>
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

                        {/*
                      The volume and a second «Згорнути» in one row (018 round 2, T054): where
                      there is no volume control the pill stands alone, centred. Outlined and
                      never in the dock, which keeps «Закрити» to itself.
                    */}
                        <div className="player__near">
                          <VolumeControl variant="view" />
                          <button type="button" className="player__chevron" onClick={collapse}>
                            <CollapseIcon size={20} className="player__icon" />
                            <span>Згорнути</span>
                            <span className="visually-hidden-inline"> програвач</span>
                          </button>
                        </div>
                      </div>

                      {/*
                    The dock (011 research R6): equal items, each an icon above
                    the word that says its state, in one row where its column
                    has room for six whole words and in rows of three where it
                    has not (015 FR-013, 018 R6). Speed, timer and skip step
                    open a sheet of one shape; Save is a toggle; «Закрити» is
                    neither and is always last. The note item is there for a
                    signed-in listener only (FR-021), between the timer and
                    Save.
                  */}
                      <div className="player-dock" role="group" aria-label="Дії програвача">
                        <SpeedControl variant="dock" />
                        <SleepTimerControl />
                        <NoteDockItem book={book} fallback={heading} />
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

                    <ChaptersAndNotes
                      book={book}
                      current={state.chapterPosition}
                      onStart={(position) => player.start(book, position, { cause: 'chapter' })}
                      onWorkWithList={() => {
                        if (playerAway) {
                          sheet.moveTo('list')
                        }
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Where the bar's chevron was: a third «Згорнути», on a wide screen only. */}
            <button
              type="button"
              className="player__ghost"
              aria-label="Згорнути програвач"
              onClick={collapse}
            >
              <CollapseIcon size={20} className="player__icon" />
            </button>
          </>
        )}
      </div>
    </section>
  )
}

/** One toast for the closing message, so a second closing replaces the first. */
// One id per message: Sonner keeps a dismissed toast's flag when the same id is shown again
// during its exit, so a second close soon after a first would be removed as it appeared.
let closingToastId: string | number = 'book-closed'

/**
 * What closing the book says (015 FR-019, 018 round 2 T060), as a toast that stays until it
 * is dismissed: the sentence with a check, «Продовжити слухати» (or «Слухати знову з
 * початку» for a finished book) where a place was kept, and Sonner's close button, named
 * «Сховати повідомлення» by the Toaster. Nothing says it a second time: the toast region is
 * the polite one, and the provider no longer announces it.
 */
/**
 * The list's room (the `::after` the band gives the selected panel at «Плеєр») stays while
 * the panel is scrolled into it, at «Список» too (022 R2): without it the eight rows fit the
 * panel and its scroll clamps to 0 mid-gesture. `data-room` holds it, and it ends when the
 * list no longer reaches into the room, so nothing clamps, or at the next move to «Список».
 * Returns what ends it, or null if the panel is at its start.
 */
function keepRoom(scroller: HTMLElement | null): (() => void) | null {
  const panel = scroller?.querySelector<HTMLElement>(
    ".player__chapters > [role='tabpanel']:not([hidden]), .player__chapters > .player__chapter-list",
  )

  if (!panel || panel.scrollTop <= 0) {
    return null
  }

  const room = parseFloat(getComputedStyle(panel, '::after').height)

  function onScroll() {
    if (panel!.scrollTop <= Math.max(0, panel!.scrollHeight - room - panel!.clientHeight)) {
      end()
    }
  }

  function end() {
    panel!.removeEventListener('scroll', onScroll)
    panel!.removeAttribute('data-room')
  }

  panel.setAttribute('data-room', '')
  panel.addEventListener('scroll', onScroll, { passive: true })

  return end
}

function showClosingToast(
  outcome: { text: string; book: BookDetail; place: ListeningPosition | null },
  { onContinue, onHide }: { onContinue: () => void; onHide: (id: string | number) => void },
) {
  closingToastId = `book-closed-${Date.now()}`
  toast(outcome.text, {
    id: closingToastId,
    duration: Infinity,
    closeButton: true,
    icon: <CheckIcon size={20} className="player__icon" />,
    classNames: { toast: 'toast--closing' },
    onDismiss: (dismissed) => onHide(dismissed.id),
    action:
      outcome.place === null
        ? undefined
        : {
            label: outcome.place.finished ? 'Слухати знову з початку' : 'Продовжити слухати',
            onClick: onContinue,
          },
  })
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

/** The compact row's clock: its own component, so only it renders each second. */
function CompactClock() {
  const { elapsed } = useProgress()

  return <span aria-hidden="true"> · {clockTime(elapsed)}</span>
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
function useKeepContentAboveTheBar(
  region: React.RefObject<HTMLElement | null>,
  present: boolean,
  frozen = false,
) {
  // Read by the observer, and not a dependency: freezing must not tear the
  // padding down and set it up again, which is the very thing it holds still.
  const held = useRef(frozen)

  useEffect(() => {
    held.current = frozen
  }, [frozen])

  useEffect(() => {
    const element = region.current

    if (!present || element === null) {
      return
    }

    const root = document.documentElement
    const body = document.body

    const update = () => {
      if (held.current) {
        return
      }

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
 * While the view covers the page, the page behind it does not scroll: the root
 * is `overflow: hidden` by an attribute (player.css), which keeps its scroll
 * position, so collapsing finds the page where it was (018 R3). Containment on
 * the view's own scrollers is not enough: a wheel over a part of the view that
 * does not scroll chains to the document.
 *
 * Never call `scrollIntoView` from inside the view: an element with
 * `overflow: hidden` is still scrollable by script, and it would move the
 * locked page. Scroll the panel's list by its own `scrollTop` (R10).
 */
function useLockPageScroll(active: boolean) {
  useEffect(() => {
    if (!active) {
      return
    }

    const root = document.documentElement
    // The room the page's scrollbar takes, read before the lock removes it, and
    // given back as padding so the page behind does not widen (018 R3).
    const scrollbar = window.innerWidth - root.clientWidth

    if (scrollbar > 0) {
      document.body.style.paddingInlineEnd = `${scrollbar}px`
    }

    root.dataset.playerOpen = ''

    return () => {
      delete root.dataset.playerOpen
      document.body.style.paddingInlineEnd = ''
    }
  }, [active])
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
