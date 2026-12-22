import {
  createContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import type { BookDetail } from '../api/catalogue'
import { useSession } from '../account/useSession'
import type { ListeningPosition } from '../api/listening'
import { useHistoryActions } from '../history/HistoryProvider'
import { readOwnPlace } from '../history/device'
import { isJump, samePlace, type JumpCause, type Place } from '../history/places'
import {
  cleared,
  heard,
  jumped,
  offerSentence,
  used,
  WAY_BACK_NONE,
  type WayBack,
} from '../history/wayBack'
import { useFinePointer } from '../useFinePointer'
import { useHydrated } from '../useHydrated'
import { joinHeard, placePieces } from './chapterNames'
import * as mediaSession from './mediaSession'
import { DEFAULT_RATE, readPlaybackRate, writePlaybackRate } from './playbackRate'
import { PositionSync, type Snapshot } from './positionSync'
import type { SheetOpening } from './PlayerSheet'
import { PreviewPlayer, type PreviewOutcome } from './preview'
import { needsRecovery, RecordingAddresses, type GrantFailure } from './recordingAccess'
import { readSkipIntervals, writeSkipIntervals, type SkipIntervals } from './skipIntervals'
import {
  accessibleName,
  arm,
  chapterRemainingMs,
  due,
  extend,
  extendToNextChapter,
  fadeGain,
  fading,
  hold,
  remaining,
  run,
  running,
  TICK_MS,
  TIMER_OFF,
  view,
  type SleepChoice,
  type SleepTimer,
  type SleepTimerView,
} from './sleepTimer'
import {
  DEFAULT_VOLUME,
  fromSlider,
  gainOf,
  probeVolume,
  readVolume,
  toggleMute as toggledMute,
  writeVolume,
  type VolumeChoice,
} from './volume'

/** The states in data-model.md, "Player state". */
export type PlayerStatus =
  'idle' | 'loading' | 'playing' | 'paused' | 'recovering' | 'failed' | 'finished' | 'signedOut'

/** Why the player stopped, when it stopped on its own. Shown in its status line. */
export type PlayerProblem = 'unplayable' | 'unavailable' | 'networkLost' | 'signedOut'

export type PlayerState = {
  status: PlayerStatus
  /** The book the player was started from. Null until something is loaded in this visit. */
  book: BookDetail | null
  chapterPosition: number
  /**
   * What the play/pause control offers: true while playing or about to, when it
   * says «Пауза». The person's intent rather than the element's state, so the
   * name changes the moment they act rather than when the network answers.
   */
  playing: boolean
  problem: PlayerProblem | null
  /** The playback speed, 0.5 to 3, as remembered on this device (FR-018). */
  rate: number
}

/** Where playback is in the loaded chapter, in whole seconds. */
export type Progress = { elapsed: number; duration: number }

/** The position, for `useSyncExternalStore`. */
export type ProgressSource = {
  read: () => Progress
  subscribe: (listener: () => void) => () => void
}

/**
 * The position, kept apart from `PlayerState` because it changes every second
 * while playing. In state it would re-render everything that reads the player,
 * the book page included, once a second; here only the slider, the clock and
 * the progress line subscribe to it.
 */
class ProgressStore implements ProgressSource {
  private value: Progress = { elapsed: 0, duration: 0 }
  private readonly listeners = new Set<() => void>()

  read = (): Progress => this.value

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  set(elapsed: number, duration: number): void {
    const next = { elapsed: Math.floor(elapsed), duration: Math.floor(duration) }

    if (next.elapsed === this.value.elapsed && next.duration === this.value.duration) {
      return
    }

    this.value = next
    this.listeners.forEach((listener) => listener())
  }
}

/** What the sleep timer's control shows, for `useSyncExternalStore`. */
export type SleepTimerSource = {
  read: () => SleepTimerView
  subscribe: (listener: () => void) => () => void
}

/**
 * The sleep timer's state and what its control shows, kept apart from
 * `PlayerState` for the reason `ProgressStore` is: the visible countdown
 * changes every second, and in state it would re-render everything that reads
 * the player. It notifies only when the view changes (research R10), so the
 * control renders once a second while counting and not at all while held.
 */
class SleepTimerStore implements SleepTimerSource {
  timer: SleepTimer = TIMER_OFF
  private current: SleepTimerView = view(null, TIMER_OFF, 0, false)
  private readonly listeners = new Set<() => void>()

  read = (): SleepTimerView => this.current

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  set(timer: SleepTimer, now: number, isFading: boolean): void {
    this.timer = timer
    this.refresh(now, isFading)
  }

  refresh(now: number, isFading: boolean): void {
    const next = view(this.current, this.timer, now, isFading)

    if (next !== this.current) {
      this.current = next
      this.listeners.forEach((listener) => listener())
    }
  }
}

/** What the volume control shows, and whether it is offered at all. */
export type VolumeView = { choice: VolumeChoice; offered: boolean }

/** The volume, for `useSyncExternalStore`. */
export type VolumeSource = {
  read: () => VolumeView
  subscribe: (listener: () => void) => () => void
}

/**
 * The volume choice and whether the control is offered (015 research R1, R3),
 * kept apart from `PlayerState` for the reason `SleepTimerStore` is: a drag
 * changes it on every `input` event, and in state it would re-render everything
 * that reads the player, the book page included.
 *
 * Offered means a hovering fine pointer and a browser that honours volume
 * writes. Each is false until it has been found true, so the control is never
 * offered on a guess. It notifies only when what a reader sees changes.
 */
class VolumeStore implements VolumeSource {
  private choice: VolumeChoice = DEFAULT_VOLUME
  private finePointer = false
  private honoured = false
  private current: VolumeView = { choice: DEFAULT_VOLUME, offered: false }
  private readonly listeners = new Set<() => void>()

  read = (): VolumeView => this.current

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  setChoice(choice: VolumeChoice): void {
    this.choice = choice
    this.refresh()
  }

  setFinePointer(finePointer: boolean): void {
    this.finePointer = finePointer
    this.refresh()
  }

  setHonoured(honoured: boolean): void {
    this.honoured = honoured
    this.refresh()
  }

  private refresh(): void {
    const offered = this.finePointer && this.honoured

    if (offered !== this.current.offered || this.choice !== this.current.choice) {
      this.current = { choice: this.choice, offered }
      this.listeners.forEach((listener) => listener())
    }
  }
}

/**
 * What the book page's start controls and a history entry ask of the full
 * player (014 R6, 016 R12): to open, with focus given back to `opener` when it
 * closes, or to fold, owing focus to nobody because the destination of a
 * followed link takes it. `openedBy` says whether a pointer or the keyboard asked, so the
 * view's heading takes focus without a ring after a pointer (018 FR-003).
 */
export type FullPlayerRequest =
  { kind: 'open'; opener: HTMLElement | null; openedBy: SheetOpening } | { kind: 'collapse' }

/**
 * Requests to the player region. One way and nothing remembered: a request is
 * delivered to the player region if it is listening and is gone otherwise, so a
 * request that finds no listener cannot open the view later, on some other page.
 */
export type FullPlayerRequestSource = {
  subscribe: (listener: (request: FullPlayerRequest) => void) => () => void
}

class FullPlayerRequests implements FullPlayerRequestSource {
  private readonly listeners = new Set<(request: FullPlayerRequest) => void>()

  subscribe = (listener: (request: FullPlayerRequest) => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private emit(request: FullPlayerRequest): void {
    this.listeners.forEach((listener) => listener(request))
  }

  open = (opener: HTMLElement | null, openedBy: SheetOpening = 'keyboard'): void =>
    this.emit({ kind: 'open', opener, openedBy })

  collapse = (): void => this.emit({ kind: 'collapse' })
}

/** The way back, for `useSyncExternalStore`. */
export type WayBackSource = {
  read: () => WayBack
  subscribe: (listener: () => void) => () => void
}

/**
 * The way back (012 research R2), kept apart from `PlayerState` for the reason
 * `ProgressStore` is: the minute it counts changes with every `timeupdate`, and
 * in state it would re-render everything that reads the player. What it hands
 * to subscribers changes only when the offer appears, changes direction or
 * target, or goes, so nothing renders while the minute runs down.
 */
class WayBackStore implements WayBackSource {
  /** The whole state, minute included. */
  private state: WayBack = WAY_BACK_NONE
  /** What subscribers read: the state as of the last change they could see. */
  private shown: WayBack = WAY_BACK_NONE
  private readonly listeners = new Set<() => void>()

  read = (): WayBack => this.shown

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  get current(): WayBack {
    return this.state
  }

  set(next: WayBack): void {
    this.state = next

    const visible =
      next.kind === 'none' || this.shown.kind === 'none'
        ? next.kind !== this.shown.kind
        : next.direction !== this.shown.direction || !samePlace(next.target, this.shown.target, 0)

    if (visible) {
      this.shown = next
      this.listeners.forEach((listener) => listener())
    }
  }

  /** Audio played for `deltaMs` more since the last time it was told. */
  hear(deltaMs: number): void {
    if (this.state.kind === 'offered') {
      this.set(heard(this.state, deltaMs))
    }
  }
}

/**
 * What opening the note sheet took from the player (011 FR-011): the moment the
 * note belongs to, and what is needed to give playback back afterwards.
 */
export type NoteHold = {
  chapterPosition: number
  offsetSeconds: number
  /** True when audio was meant to be playing as the sheet opened. */
  wasPlaying: boolean
  /** Which stretch of playback decisions the hold was made in; see `noteEpoch`. */
  epoch: number
}

/**
 * What a move says about itself. A `cause` makes it a jump the way back may
 * offer a return from: only a person's deliberate move to a place gets one
 * (012 research R1), never a skip, an auto-advance, a recovery or the timer.
 */
export type MoveOptions = {
  cause?: JumpCause
  /**
   * For `resume` of a book that is not the one loaded: the device that saved
   * the position being continued from, or null when it named none (012
   * research R10). One that is not this device's own makes the move a
   * continuation, which the history records and may offer a way back from.
   */
  savedBy?: string | null
}

export type PlayerContextValue = {
  state: PlayerState
  /** Loads a chapter from its beginning and plays it. Only ever from a person's action. */
  start: (book: BookDetail, chapterPosition: number, options?: MoveOptions) => void
  /**
   * Loads a chapter and plays it from a saved point, or from its beginning if
   * the recording turns out to be shorter than that (spec edge case). Only ever
   * from a person's action.
   */
  resume: (
    book: BookDetail,
    chapterPosition: number,
    offsetSeconds: number,
    options?: MoveOptions,
  ) => void
  /**
   * Asks the element to play once, so the platform lets it play from then on.
   * Call it synchronously in the handler of a person's gesture, before any
   * await, whenever that gesture may lead to `start` (research R5).
   */
  unlock: () => void
  toggle: () => void
  /**
   * The chosen back interval earlier, or to the chapter's start if less has
   * been played.
   */
  skipBack: () => void
  /**
   * The chosen forward interval later, or the next chapter's start if less
   * remains; on the last chapter, its end.
   */
  skipForward: () => void
  /** How far the skip buttons and the lock screen's skips jump, in seconds (006 FR-029). */
  skipIntervals: SkipIntervals
  /** Applies a pair of intervals at once and remembers it on this device (006 FR-030). */
  setSkipIntervals: (intervals: SkipIntervals) => void
  /** Starts the chapter before this one; on the first chapter, restarts it. */
  previous: () => void
  /** Starts the chapter after this one. Does nothing on the last. */
  next: () => void
  /** Moves to a point in the chapter, replacing the address first if it has lapsed. */
  seek: (seconds: number, options?: { fast?: boolean; cause?: JumpCause }) => void
  /** Applies a speed at once and remembers it on this device. */
  setRate: (rate: number) => void
  progress: ProgressSource
  /**
   * Asks the player region to open its full view, with focus inside it, and to
   * give focus back to `opener` when it closes (014 FR-006, FR-007). Only the
   * book page's start controls call it: every other way of starting playback
   * leaves the view as it was (FR-008). `openedBy` is how the press came (default the
   * keyboard, which draws the ring).
   */
  openFullPlayer: (opener: HTMLElement | null, openedBy?: SheetOpening) => void
  /** Folds the full player to its bar, owing focus to nobody (016 FR-017). A no-op when folded. */
  collapseFullPlayer: () => void
  /** Where the player region hears those requests. */
  fullPlayerRequests: FullPlayerRequestSource
  /** The sleep timer as its control shows it (009). */
  sleepTimer: SleepTimerSource
  /** The volume choice, and whether the control is offered on this device (015). */
  volume: VolumeSource
  /**
   * Moves the volume to a slider value, 0 to 100 (015 FR-004, FR-005): any
   * level above 0 unmutes at that level, 0 mutes and keeps the level. Applied
   * at once to the book and the note preview, remembered on this device, and
   * the listener's own action: it ends a sleep timer that is fading (FR-011).
   */
  setVolume: (value: number) => void
  /** Mutes, or brings back the level that was chosen; ends a fade as `setVolume` does. */
  toggleMute: () => void
  /** The way back after a jump, for its control (012). */
  wayBack: WayBackSource
  /**
   * Returns to the place the way back offers, and offers the way the other
   * way. Only ever from a person's action.
   */
  takeWayBack: () => void
  /**
   * Applies a menu choice: a time starts at its full length, counting at once
   * if audio is playing and otherwise when it next plays; choosing the same
   * time again starts over.
   */
  setSleepTimer: (choice: SleepChoice) => void
  /**
   * Extends a running timer without closing anything (014 R4): by 5 or 15
   * minutes up to 8 hours, or «До кінця розділу» by one chapter. Ends the
   * fade as choosing another time does, and says the new state once.
   */
  extendSleepTimer: (by: 5 | 15 | 'chapter') => void
  /**
   * Pauses for the note sheet, if audio was playing, and says where it is: the
   * chapter and the whole second the note will belong to.
   */
  pauseForNote: () => NoteHold
  /**
   * Plays on after the note sheet closes, but only if audio was playing when it
   * opened and nothing has decided otherwise meanwhile: another chapter loaded,
   * a failure, or a person pressing play themselves.
   */
  resumeAfterNote: (hold: NoteHold) => void
  /**
   * Plays three seconds of a chapter from a moment for the note editor, on an
   * audio element of its own (013 research R1). Call it synchronously from the
   * press, so the element is unlocked before the first await. If the player is
   * playing it is paused first and stays paused afterwards: nothing resumes on
   * its own. The player's position, chapter, saves and way back are never
   * touched. Resolves once the preview has started, or with why it could not.
   */
  preview: (
    book: BookDetail,
    chapterPosition: number,
    offsetSeconds: number,
  ) => Promise<PreviewOutcome>
  /** Ends a preview that is still playing, and one still being asked for. */
  stopPreview: () => void
  /** Says something politely, in the one status region (FR-017 of 011). */
  announce: (text: string) => void
  /** Pauses and saves the position, with anything still queued. For before signing out. */
  pauseAndSave: () => Promise<void>
  /**
   * Stops, forgets everything, the account's undelivered positions included,
   * and removes the player. For after signing out.
   */
  clear: () => void
  /**
   * Ends listening to the book (015 FR-015): stops, saves the place at once as
   * leaving the page does, ends the sleep timer and the way back, and removes
   * the player. Returns what was said, for the message that shows it, the book
   * it was said of and the place kept for it (null when nothing was saved: no
   * account), so the message can offer to continue (018 R14); or null when
   * nothing was loaded. Only ever from a person's action.
   */
  close: () => { text: string; book: BookDetail; place: ListeningPosition | null } | null
  /**
   * The place a book was closed at, for the rest of the visit, or null (015
   * FR-017). It wins over every read of the book's saved place until the book
   * is played again or the listener signs out, because a read made a moment
   * after closing can arrive before the save, and a list read when its page
   * opened is older still.
   */
  closedPlace: (slug: string) => ListeningPosition | null
}

export const PlayerContext = createContext<PlayerContextValue | null>(null)

const IDLE: PlayerState = {
  status: 'idle',
  book: null,
  chapterPosition: 1,
  playing: false,
  problem: null,
  rate: DEFAULT_RATE,
}

/** Everything the player ever says: contracts/player.md section 3, and nothing else. */
export const ANNOUNCEMENTS = {
  chapter: (title: string) => `Розділ: ${title}`,
  finished: 'Книжку завершено.',
  unplayable: (title: string) => `Не вдається відтворити розділ «${title}». Інші розділи доступні.`,
  unavailable: 'Аудіо зараз недоступне. Спробуйте пізніше.',
  networkLost: 'Зв’язок втрачено. Відтворення зупинено.',
  signedOut: 'Сеанс завершився. Увійдіть, щоб слухати далі.',
  sleepTimerStopped: 'Таймер сну зупинив відтворення.',
  sleepTimerOff: 'Таймер сну вимкнено.',
  /**
   * «Книжку закрито. Місце збережено: Вступ, 12:05.», said once as the player goes
   * (015 FR-019); «… Місце збережено: 12:05.» for a book of one chapter (016 FR-009).
   */
  closed: (place: string) => `Книжку закрито. Місце збережено: ${place}.`,
  /** With the session ended nothing is saved, so nothing is said to have been. */
  closedUnsaved: 'Книжку закрито.',
  /** «Можна повернутися до 27:10, Частина 1, розділ 2.», said once after a jump. */
  wayBack: offerSentence,
  /** «Продовжено з іншого пристрою. Можна повернутися до 0:30, Вступ.» */
  continued: (offer: string) => `Продовжено з іншого пристрою. ${offer}`,
} as const

export function problemText(problem: PlayerProblem, chapterTitle: string): string {
  switch (problem) {
    case 'unplayable':
      return ANNOUNCEMENTS.unplayable(chapterTitle)
    case 'unavailable':
      return ANNOUNCEMENTS.unavailable
    case 'networkLost':
      return ANNOUNCEMENTS.networkLost
    case 'signedOut':
      return ANNOUNCEMENTS.signedOut
  }
}

type Loaded = { book: BookDetail; position: number }

/**
 * The speed on the element, with the pitch kept natural (FR-018). Set as the
 * default rate too, which is what the element falls back to on its next load.
 */
function applyRate(audio: HTMLAudioElement, rate: number): void {
  audio.defaultPlaybackRate = rate
  audio.playbackRate = rate
  audio.preservesPitch = true
}

type SnapshotSource = {
  loaded: RefObject<Loaded | null>
  lastKnownTime: RefObject<number>
  finished: RefObject<boolean>
  wantsToPlay: RefObject<boolean>
}

/**
 * What a save reports. It reads the player's refs when asked, so it is current
 * whenever a trigger fires, the page closing included.
 */
function snapshotReader(source: SnapshotSource): () => Snapshot | null {
  return () => {
    const current = source.loaded.current

    return current === null
      ? null
      : {
          bookSlug: current.book.slug,
          chapterPosition: current.position,
          offsetSeconds: Math.floor(source.lastKnownTime.current),
          finished: source.finished.current,
          playing: source.wantsToPlay.current,
        }
  }
}

function titleOf(loaded: Loaded): string {
  return loaded.book.chapters.find((chapter) => chapter.position === loaded.position)?.title ?? ''
}

function indexOf(loaded: Loaded): number {
  return loaded.book.chapters.findIndex((chapter) => chapter.position === loaded.position)
}

/**
 * The recording's own length once the element knows it, and the length the
 * catalogue gives until then, so the slider has a range from the first moment.
 */
function durationOf(audio: HTMLAudioElement, loaded: Loaded): number {
  if (Number.isFinite(audio.duration) && audio.duration > 0) {
    return audio.duration
  }

  return loaded.book.chapters[indexOf(loaded)]?.runningTimeSeconds ?? 0
}

/**
 * The one audio element and everything that drives it, mounted once above the
 * routes so in-site navigation never interrupts playback (FR-003).
 *
 * The element is rendered after hydration and never replaced or unmounted: an
 * element unlocked by a gesture has to be the one that keeps playing (research
 * R5). It has no `controls`, so it is neither visible nor in the accessibility
 * tree, and no `crossorigin`, so storage needs no CORS and nothing reads the
 * bytes from script.
 *
 * Nothing here ever starts playback on its own (FR-006): every path to `play()`
 * begins with a person's action on the page, the lock screen or headphones, or
 * is the continuation of one (recovery, auto-advance).
 */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const hydrated = useHydrated()
  const { session, refresh } = useSession()
  const [state, setState] = useState<PlayerState>(IDLE)
  const [announcement, setAnnouncement] = useState('')

  const audioRef = useRef<HTMLAudioElement>(null)
  /** The note editor's preview element: nothing that saves or reports the position listens to it. */
  const previewRef = useRef<HTMLAudioElement>(null)
  const [addresses] = useState(() => new RecordingAddresses())
  const [progress] = useState(() => new ProgressStore())
  const [sleep] = useState(() => new SleepTimerStore())
  const [volume] = useState(() => new VolumeStore())
  const [fullPlayer] = useState(() => new FullPlayerRequests())
  const [wayBack] = useState(() => new WayBackStore())
  /**
   * The volume the fade began from, which is the listener's chosen one, while
   * a fade is on, and whether the element refused to take a lower one for this
   * stop (research R5).
   */
  const fade = useRef<{ before: number } | null>(null)
  const fadeRefused = useRef(false)
  /**
   * Set by `interrupt` for the rest of the task that called it, so a chapter
   * change in the same handler can say «Таймер сну вимкнено.» in its own
   * announcement; the live region keeps only the last text of a batch.
   */
  const offPending = useRef(false)
  /**
   * The way back's sentence for a jump in progress, waiting to be said with
   * the chapter's own announcement, or alone from the microtask if the jump
   * does not change chapter (research R4). Taken by whichever comes first.
   */
  const wayBackPending = useRef<string | null>(null)
  /** When the last `timeupdate` of audio that was playing came, for the way back's minute. */
  const lastTick = useRef<number | null>(null)
  /** The interval that exists only while the timer has something to count or watch (research R2). */
  const sleepInterval = useRef<number | undefined>(undefined)
  /** The latest `checkSleep`, so the interval never calls a stale one. */
  const sleepCheck = useRef<() => void>(() => {})
  /** The speed, mirrored from `state.rate` for the element's handlers. */
  const rate = useRef(DEFAULT_RATE)
  // Read once on mount. While prerendering there is no storage and this is
  // the defaults; nothing drawn from it exists before something is loaded,
  // which only happens after hydration, so no markup can disagree with it.
  const [skipIntervals, setSkipIntervalsState] = useState(readSkipIntervals)

  /** What is loaded, for event handlers that must not read stale state. */
  const loaded = useRef<Loaded | null>(null)
  /** The person's intent, mirrored from `state.playing` for the same reason. */
  const wantsToPlay = useRef(false)
  const [previewer] = useState(() => new PreviewPlayer())
  /**
   * Bumped by whatever decides what plays: loading a chapter, a stop on a
   * problem, a play, clearing the player. A note sheet's pause belongs to the
   * epoch it was made in, and its resume is dropped in any other.
   */
  const noteEpoch = useRef(0)
  const lastKnownTime = useRef(0)
  /**
   * Where each book was closed, for the rest of the visit (015 R9), with the
   * account that closed it: a place is that account's and nobody else's.
   */
  const closedPlaces = useRef(new Map<string, { owner: string; place: ListeningPosition }>())
  /** True once the last chapter has played to its end, until anything moves the position. */
  const finished = useRef(false)
  /**
   * A saved point to start from once the recording's real length is known, or
   * null. Not given to the element as its start position, because a point past
   * the end would end the chapter at once and advance to the next.
   */
  const startOnMetadata = useRef<number | null>(null)
  const startedOnce = useRef(false)
  const unlocked = useRef(false)
  /** Bumped by every load, so an answer to a superseded one is dropped. */
  const loadToken = useRef(0)
  /**
   * True from a chapter switch until the new chapter's address is on the
   * element. Until then every element event belongs to the chapter being left
   * and is ignored: an `ended` from it must not advance past the one just
   * picked.
   */
  const switching = useRef(false)
  /** The text last given to the live region, and the timer repeating it. */
  const spoken = useRef('')
  const repeatTimer = useRef<number | undefined>(undefined)

  const [sync] = useState(() => new PositionSync())

  // The history's recorder and delivery (012 research R6). Every call passes the
  // signed-in account from `accountRef`, which is the session's, and does
  // nothing for a visitor, who has no history.
  const history = useHistoryActions()
  const accountRef = useRef<string | null>(null)
  /**
   * Set when the sleep timer's stop has been recorded as a `timerStop`, so the
   * `pause` it causes is not also recorded as a pause (research R5).
   */
  const stopRecorded = useRef(false)
  const recordNow = useCallback((act: (owner: string) => void) => {
    const owner = accountRef.current

    if (owner !== null) {
      act(owner)
    }
  }, [])
  /** The place the player is at, from its own refs, for the recorder's refresh and stops. */
  const placeOf = useCallback((): Place | null => {
    const current = loaded.current

    return current === null
      ? null
      : { chapterPosition: current.position, offsetSeconds: Math.floor(lastKnownTime.current) }
  }, [])

  // A live region added when it first speaks is often missed, so this one is
  // always there and only its text changes. Repeating the same text clears it
  // first, or nothing would be announced the second time.
  const announce = useCallback((text: string) => {
    window.clearTimeout(repeatTimer.current)

    if (spoken.current === text) {
      setAnnouncement('')
      repeatTimer.current = window.setTimeout(() => setAnnouncement(text), 100)
    } else {
      setAnnouncement(text)
    }

    spoken.current = text
  }, [])

  const stopWith = useCallback(
    (problem: PlayerProblem) => {
      const current = loaded.current

      if (current === null) {
        return
      }

      noteEpoch.current++
      wantsToPlay.current = false
      audioRef.current?.pause()

      const status: PlayerStatus =
        problem === 'signedOut' ? 'signedOut' : problem === 'networkLost' ? 'paused' : 'failed'

      setState((previous) => ({ ...previous, status, playing: false, problem }))
      announce(problemText(problem, titleOf(current)))
    },
    [announce],
  )

  const fail = useCallback(
    (reason: GrantFailure) => {
      switch (reason) {
        case 'signedOut':
          stopWith('signedOut')
          // The session ended somewhere else; the header has to stop saying
          // the person is signed in.
          void refresh()
          return
        case 'network':
          stopWith('networkLost')
          return
        case 'unavailable':
          // Nothing can be played, so saying that other chapters can would
          // be false.
          stopWith('unavailable')
          return
        case 'notFound':
          stopWith('unplayable')
      }
    },
    [refresh, stopWith],
  )

  /**
   * Grants, sets `src`, restores a position, and plays if the person still
   * wants it playing by the time the address arrives.
   */
  const load = useCallback(
    async (target: Loaded, startAt: number, usePrefetched = false) => {
      const audio = audioRef.current

      if (audio === null) {
        return
      }

      const token = ++loadToken.current
      const { result, issuedAt } = await addresses.grant(
        target.book.slug,
        target.position,
        usePrefetched,
      )

      if (token !== loadToken.current) {
        return
      }

      if (!result.ok) {
        fail(result.reason)
        return
      }

      addresses.apply(audio, result.value, issuedAt)
      // Loading a new address resets the element's speed in some browsers, so
      // the remembered one goes back on with every address (research R16).
      applyRate(audio, rate.current)
      switching.current = false

      if (startAt > 0 && startOnMetadata.current === null) {
        // Before metadata this sets the default start position, which is
        // exactly what is wanted.
        audio.currentTime = startAt
      }

      lastKnownTime.current = startAt

      if (!wantsToPlay.current) {
        setState((previous) => ({ ...previous, status: 'paused' }))
        return
      }

      audio.play().catch((error: unknown) => {
        // AbortError means a newer load replaced this one, which is not a
        // failure. Anything else means the browser refused to play.
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }

        if (token === loadToken.current) {
          wantsToPlay.current = false
          setState((previous) => ({ ...previous, status: 'paused', playing: false }))
        }
      })
    },
    [addresses, fail],
  )

  const playOn = useCallback(() => {
    const audio = audioRef.current
    const current = loaded.current

    if (audio === null || current === null) {
      return
    }

    noteEpoch.current++
    wantsToPlay.current = true
    addresses.resetRecovery()
    setState((previous) => ({ ...previous, playing: true, problem: null }))

    // After a pause long enough for the address to lapse, or after a failure,
    // the address is replaced first and the position restored, so the play
    // that follows is never refused by storage (contracts/player.md section 5).
    if (addresses.isExpired() || audio.error !== null) {
      setState((previous) => ({ ...previous, status: 'loading' }))
      void load(current, lastKnownTime.current)
      return
    }

    audio.play().catch(() => {
      // Refused by the browser, or replaced by a newer load; the element's own
      // events say which state it ended up in.
    })
  }, [addresses, load])

  const pause = useCallback(() => {
    wantsToPlay.current = false
    audioRef.current?.pause()
    setState((previous) =>
      previous.status === 'loading' || previous.status === 'playing'
        ? { ...previous, status: 'paused', playing: false }
        : { ...previous, playing: false },
    )
  }, [])

  const audioPlaying = useCallback(() => {
    const audio = audioRef.current

    return audio !== null && !audio.paused && !audio.ended
  }, [])

  /** True while the volume should be falling: the last seconds before a stop. */
  const fadingNow = useCallback(
    (timer: SleepTimer, now: number) => {
      const audio = audioRef.current

      return fading(timer, now, audioPlaying() ? chapterRemainingMs(audio!) : null)
    },
    [audioPlaying],
  )

  /**
   * What the elements' volume should be: the listener's choice where the
   * control is offered, and full everywhere else, so a device without the
   * control is never left silent with no way back (015 FR-010).
   */
  const chosenGain = useCallback(() => {
    const { choice, offered } = volume.read()

    return offered ? gainOf(choice) : 1
  }, [volume])

  /**
   * Puts the chosen volume on the book's element and the note preview's (015
   * FR-007), skipping a write that would change nothing so that a platform
   * that ignores writes is not asked again and again. Where the control is
   * offered the book's element is read back, and a write that did not take
   * ends the control for the rest of the visit (FR-002).
   */
  const applyVolume = useCallback(() => {
    const gain = chosenGain()

    // The book's element belongs to the fade while one is on: it carries on
    // from the new choice and puts that back, and nothing here may write over
    // it or read it back as if it were the choice.
    if (fade.current !== null) {
      fade.current = { before: gain }

      if (previewRef.current !== null && Math.abs(previewRef.current.volume - gain) > 0.001) {
        previewRef.current.volume = gain
      }

      return
    }

    for (const element of [audioRef.current, previewRef.current]) {
      if (element !== null && Math.abs(element.volume - gain) > 0.001) {
        element.volume = gain
      }
    }

    const book = audioRef.current

    if (volume.read().offered && book !== null && Math.abs(book.volume - gain) > 0.01) {
      volume.setHonoured(false)
    }
  }, [chosenGain, volume])

  /** Puts the chosen volume back and forgets the fade, however it ended (FR-021, 015 FR-011). */
  const restoreVolume = useCallback(() => {
    if (audioRef.current !== null && fade.current !== null) {
      audioRef.current.volume = chosenGain()
    }

    fade.current = null
    fadeRefused.current = false
  }, [chosenGain])

  /**
   * One step of the fade: the chosen volume, times the curve at the time
   * left. Read back after every write, because iOS accepts the write and
   * ignores it; then the fade is dropped for this stop and the stop itself
   * comes at the same moment (FR-023), and the control, if there was one, goes
   * (015 FR-002). The site sets the volume nowhere else but here and in
   * `applyVolume`, both from `chosenGain`.
   */
  const stepFade = useCallback(
    (timer: SleepTimer, now: number) => {
      const audio = audioRef.current

      if (audio === null || fadeRefused.current) {
        return
      }

      const left = timer.kind === 'minutes' ? remaining(timer, now) : chapterRemainingMs(audio)
      const before = fade.current?.before ?? chosenGain()
      const gain = before * fadeGain(left)

      audio.volume = gain

      if (Math.abs(audio.volume - gain) > 0.01) {
        audio.volume = before
        fade.current = null
        fadeRefused.current = true
        volume.setHonoured(false)
        return
      }

      fade.current = { before }
    },
    [chosenGain, volume],
  )

  /**
   * Replaces the timer and keeps the interval in step with it: one exists
   * only while a timer of minutes is running or the chapter choice has audio
   * to fade, so a held or absent timer costs nothing.
   */
  const applySleep = useCallback(
    (next: SleepTimer) => {
      const now = performance.now()

      sleep.set(next, now, fadingNow(next, now))

      if (running(next) || (next.kind === 'chapter' && audioPlaying())) {
        sleepInterval.current ??= window.setInterval(() => sleepCheck.current(), TICK_MS)
      } else {
        window.clearInterval(sleepInterval.current)
        sleepInterval.current = undefined
      }
    },
    [audioPlaying, fadingNow, sleep],
  )

  /**
   * Refreshes what the control shows, and stops playback when a timer of
   * minutes has run out. The stop is the page's own `pause`, so the position is
   * saved by the element's `pause` event exactly as for the pause control
   * (FR-010, research R4), and the timer is off before the pause so that event
   * finds nothing to hold.
   */
  const checkSleep = useCallback(() => {
    const now = performance.now()

    if (due(sleep.timer, now)) {
      const stoppedAt = placeOf()

      if (stoppedAt !== null) {
        stopRecorded.current = true
        recordNow((owner) => history.record.timerStopped(owner, stoppedAt))
      }

      applySleep(TIMER_OFF)
      pause()
      restoreVolume()
      announce(ANNOUNCEMENTS.sleepTimerStopped)
      return
    }

    const isFading = fadingNow(sleep.timer, now)

    if (isFading) {
      stepFade(sleep.timer, now)
    } else if (fade.current !== null) {
      restoreVolume()
    }

    sleep.refresh(now, isFading)
  }, [
    announce,
    applySleep,
    fadingNow,
    history,
    pause,
    placeOf,
    recordNow,
    restoreVolume,
    sleep,
    stepFade,
  ])

  useEffect(() => {
    sleepCheck.current = checkSleep
  }, [checkSleep])

  useEffect(
    () => () => {
      window.clearInterval(sleepInterval.current)
    },
    [],
  )

  const setSleepTimer = useCallback(
    (choice: SleepChoice) => {
      const audio = audioRef.current
      // Playing, not merely unpaused: while buffering no audio is heard, and
      // the timer waits for the element's `playing` event as it would after a
      // pause.
      const playing =
        audio !== null &&
        !audio.paused &&
        !audio.ended &&
        audio.readyState >= audio.HAVE_FUTURE_DATA

      restoreVolume()
      applySleep(arm(choice, playing, performance.now()))
    },
    [applySleep, restoreVolume],
  )

  const extendSleepTimer = useCallback(
    (by: 5 | 15 | 'chapter') => {
      const now = performance.now()
      const next =
        by === 'chapter' ? extendToNextChapter(sleep.timer) : extend(sleep.timer, by, now)

      if (next === sleep.timer) {
        return
      }

      restoreVolume()
      applySleep(next)
      announce(`${accessibleName(next, now)}.`)
    },
    [announce, applySleep, restoreVolume, sleep],
  )

  /**
   * Takes the chapter being left off the element: it stops, its address and
   * position go, and its events are ignored until the next address is applied.
   * Without this, a grant that fails leaves the old chapter's audio on the
   * element for the next «Відтворити» to resume under the new title.
   */
  const detach = useCallback(() => {
    const audio = audioRef.current

    switching.current = true
    addresses.expire()

    if (audio !== null && audio.hasAttribute('src')) {
      // Removing the attribute alone keeps the old resource playing; load()
      // with no source pauses without a `pause` event and empties the element.
      audio.removeAttribute('src')
      audio.load()
    }
  }, [addresses])

  /**
   * Moves to another chapter and plays it from its beginning, or from
   * `resumeAt`, a saved point, once the recording's length is known.
   *
   * With `play: false` the chapter is loaded and held there, paused, and with
   * `announce: false` its title is not said: the sleep timer's stop at the end
   * of a chapter (009 FR-016), which must not be heard and says only that the
   * timer stopped. Everything else, the save of the chapter start included, is
   * the same as for any chapter change.
   */
  const switchTo = useCallback(
    (
      target: Loaded,
      usePrefetched: boolean,
      resumeAt?: number,
      { play = true, announce: say = true }: { play?: boolean; announce?: boolean } = {},
    ) => {
      const title = titleOf(target)

      // Another book is never a jump: its way back is gone, and a sentence
      // still waiting for the old book's jump is never said.
      const newBook = loaded.current !== null && loaded.current.book.slug !== target.book.slug

      // Played again: its place is the player's from here on, not the one it was
      // closed at (015 FR-017).
      closedPlaces.current.delete(target.book.slug)

      if (newBook) {
        wayBack.set(cleared())
        wayBackPending.current = null

        // The old book's last place, then the end of its segment and of a
        // pause that was pending (research R5).
        const leaving = placeOf()

        recordNow((owner) => {
          if (leaving !== null) {
            history.record.progress(owner, leaving)
          }

          history.record.bookChanged()
        })
      }

      if (startedOnce.current && say) {
        const chapterSaid =
          wayBackPending.current === null
            ? ANNOUNCEMENTS.chapter(title)
            : `${ANNOUNCEMENTS.chapter(title)}. ${wayBackPending.current}`

        announce(offPending.current ? `${ANNOUNCEMENTS.sleepTimerOff} ${chapterSaid}` : chapterSaid)
        offPending.current = false
        wayBackPending.current = null
      }

      lastTick.current = null

      // Another book's place is saved before it stops being the one loaded:
      // after this, every save reports the new book, and up to 15 seconds of
      // the old one's listening since its last save would be lost.
      if (newBook) {
        void sync.save()
      }

      startedOnce.current = true
      loaded.current = target
      noteEpoch.current++
      wantsToPlay.current = play
      lastKnownTime.current = resumeAt ?? 0
      startOnMetadata.current = resumeAt ?? null
      finished.current = false
      addresses.resetRecovery()
      detach()
      progress.set(resumeAt ?? 0, target.book.chapters[indexOf(target)]?.runningTimeSeconds ?? 0)
      setState((previous) => ({
        status: 'loading',
        book: target.book,
        chapterPosition: target.position,
        playing: play,
        problem: null,
        rate: previous.rate,
      }))

      mediaSession.describe(target.book, title)

      // A chapter change is saved at once, from its beginning. Starting the
      // book again this way is what turns a finished book unfinished (FR-026).
      // Resuming changes nothing that is saved, so it reports nothing.
      if (resumeAt === undefined) {
        void sync.save()
      }

      void load(target, resumeAt ?? 0, usePrefetched)
    },
    [addresses, announce, detach, history, load, placeOf, progress, recordNow, sync, wayBack],
  )

  /**
   * Every play action: the bar, the expanded view, the book page and the lock
   * screen. On a finished book it starts the first chapter from its beginning
   * rather than replaying the end of the last one, and that start is saved at
   * once, so the book is unfinished from that moment (FR-026).
   */
  const play = useCallback(() => {
    const current = loaded.current

    if (current !== null && finished.current) {
      switchTo({ book: current.book, position: current.book.chapters[0].position }, false)
    } else {
      playOn()
    }
  }, [playOn, switchTo])

  const toggle = useCallback(() => {
    if (wantsToPlay.current) {
      pause()
    } else {
      play()
    }
  }, [pause, play])

  /**
   * Says what is waiting to be said, once: the sleep timer's «вимкнено» and a
   * way back's sentence, together, because the live region keeps only the last
   * text of a batch. A chapter change takes them into its own announcement
   * first (`switchTo`); this is for a move that stays in the chapter.
   */
  const sayPending = useCallback(() => {
    const parts: string[] = []

    if (offPending.current) {
      parts.push(ANNOUNCEMENTS.sleepTimerOff)
      offPending.current = false
    }

    if (wayBackPending.current !== null) {
      parts.push(wayBackPending.current)
      wayBackPending.current = null
    }

    if (parts.length > 0) {
      announce(parts.join(' '))
    }
  }, [announce])

  /** Where playback is: the loaded chapter and the whole second the player knows of. */
  const placeNow = useCallback((): Place | null => {
    const current = loaded.current

    return current === null
      ? null
      : { chapterPosition: current.position, offsetSeconds: Math.floor(lastKnownTime.current) }
  }, [])

  /**
   * The jump rule (012 research R1), in the one place it is decided. A move
   * with a cause, in the book already loaded, that lands in another chapter or
   * more than 30 seconds away leaves the place it left as the way back. It runs
   * **before** the move changes anything, because the place left is read from
   * the player's own refs, and the move overwrites them.
   *
   * The way back's own moves are not jumps but its transitions: pressing it
   * offers the way the other way, to the place just left, wherever that is.
   */
  const noteJump = useCallback(
    (cause: JumpCause | undefined, to: Place) => {
      const from = placeNow()
      const current = loaded.current

      if (cause === undefined || from === null || current === null) {
        return
      }

      if (cause === 'back' || cause === 'forward') {
        wayBack.set(used(wayBack.current, from))
      } else if (isJump(from, to)) {
        wayBack.set(jumped(wayBack.current, from, to))
      } else {
        return
      }

      // The same jump, for the history. A segment that was playing carries on
      // from the new place, which the element may not say with a `playing`.
      recordNow((owner) => {
        history.record.jumped(owner, current.book.slug, from, to, cause)

        if (wantsToPlay.current) {
          history.record.playing(owner, current.book.slug, to)
        }
      })

      wayBackPending.current = ANNOUNCEMENTS.wayBack(from, to.chapterPosition, current.book)
      queueMicrotask(sayPending)
    },
    [history, placeNow, recordNow, sayPending, wayBack],
  )

  /**
   * Moves within the loaded chapter. When the address has lapsed, or the
   * element failed, or a chapter switch is still waiting for its address, the
   * address is replaced first and the position given to it, so a seek after a
   * long pause is never refused by storage (contracts/player.md section 5).
   */
  const seekTo = useCallback(
    (seconds: number, fast = false, cause?: JumpCause) => {
      const audio = audioRef.current
      const current = loaded.current

      if (audio === null || current === null) {
        return
      }

      const duration = durationOf(audio, current)
      const target = Math.min(Math.max(seconds, 0), duration)

      noteJump(cause, { chapterPosition: current.position, offsetSeconds: Math.floor(target) })
      lastKnownTime.current = target
      startOnMetadata.current = null
      finished.current = false
      progress.set(target, duration)
      addresses.resetRecovery()

      // Moving back into a finished book makes it an unfinished one again.
      setState((previous) =>
        previous.status === 'finished' ? { ...previous, status: 'paused' } : previous,
      )

      if (switching.current || addresses.isExpired() || audio.error !== null) {
        if (wantsToPlay.current) {
          setState((previous) => ({ ...previous, status: 'loading' }))
        }

        void load(current, target)
        return
      }

      if (fast && typeof audio.fastSeek === 'function') {
        audio.fastSeek(target)
      } else {
        audio.currentTime = target
      }
    },
    [addresses, load, noteJump, progress],
  )

  /** The chapter `offset` places from the loaded one, if the book has it. */
  const neighbour = useCallback((offset: number): Loaded | null => {
    const current = loaded.current

    if (current === null) {
      return null
    }

    const chapter = current.book.chapters[indexOf(current) + offset]

    return chapter === undefined ? null : { book: current.book, position: chapter.position }
  }, [])

  const skip = useCallback(
    (seconds: number) => {
      const audio = audioRef.current
      const current = loaded.current

      if (audio === null || current === null) {
        return
      }

      const duration = durationOf(audio, current)
      const target = lastKnownTime.current + seconds

      if (seconds > 0 && target > duration) {
        const following = neighbour(1)

        if (following !== null) {
          switchTo(following, false)
        } else {
          seekTo(duration)
        }

        return
      }

      seekTo(target)
    },
    [neighbour, seekTo, switchTo],
  )

  const skipBack = useCallback(() => skip(-skipIntervals.back), [skip, skipIntervals.back])
  const skipForward = useCallback(() => skip(skipIntervals.forward), [skip, skipIntervals.forward])

  const setSkipIntervals = useCallback((intervals: SkipIntervals) => {
    writeSkipIntervals(intervals)
    setSkipIntervalsState(intervals)
  }, [])

  // A restart of the first chapter is a start like any other: from its
  // beginning, on a fresh address, playing.
  const previous = useCallback(() => {
    const target = neighbour(-1) ?? loaded.current

    if (target !== null) {
      noteJump('chapter', { chapterPosition: target.position, offsetSeconds: 0 })
      switchTo(target, false)
    }
  }, [neighbour, noteJump, switchTo])

  const next = useCallback(() => {
    const target = neighbour(1)

    if (target !== null) {
      noteJump('chapter', { chapterPosition: target.position, offsetSeconds: 0 })
      switchTo(target, false)
    }
  }, [neighbour, noteJump, switchTo])

  const setRate = useCallback((value: number) => {
    rate.current = value
    writePlaybackRate(value)

    if (audioRef.current !== null) {
      applyRate(audioRef.current, value)
    }

    setState((previous) => ({ ...previous, rate: value }))
  }, [])

  // WebKit lifts the element's gesture restriction for good once it has been
  // asked to play during a gesture, so every later play on it succeeds, after a
  // refresh, on auto-advance and from the lock screen (research R5). Only a call
  // inside the gesture counts, which is why this is separate from `start`: a
  // caller that has to await something first unlocks before it, and `unlocked`
  // is never spent by a call that came too late to work. With no source yet the
  // promise rejects, which is expected.
  const unlock = useCallback(() => {
    const audio = audioRef.current

    if (audio === null || unlocked.current) {
      return
    }

    unlocked.current = true
    audio.play().catch(() => {})
  }, [])

  const start = useCallback(
    (book: BookDetail, chapterPosition: number, options?: MoveOptions) => {
      if (audioRef.current === null) {
        return
      }

      if (loaded.current?.book.slug === book.slug) {
        noteJump(options?.cause, { chapterPosition, offsetSeconds: 0 })
      }

      switchTo({ book, position: chapterPosition }, false)
    },
    [noteJump, switchTo],
  )

  const resume = useCallback(
    (book: BookDetail, chapterPosition: number, offsetSeconds: number, options?: MoveOptions) => {
      if (audioRef.current === null) {
        return
      }

      const offset = Math.max(0, offsetSeconds)
      const to: Place = { chapterPosition, offsetSeconds: offset }

      if (loaded.current?.book.slug === book.slug) {
        noteJump(options?.cause, to)
        switchTo({ book, position: chapterPosition }, false, offset)

        return
      }

      // Continuing from a place another device saved. This device's own last
      // place is read first, before anything this move does can overwrite it.
      const owner = accountRef.current
      const continuing =
        owner !== null && options?.savedBy != null && options.savedBy !== history.deviceId(owner)
      const own = continuing ? readOwnPlace(owner, book.slug) : null

      switchTo({ book, position: chapterPosition }, false, offset)

      if (!continuing) {
        return
      }

      // After the switch, which clears the previous book's way back and ends its segment.
      recordNow((account) => history.record.continued(account, book.slug, own, to))

      if (own !== null && isJump(own, to)) {
        wayBack.set(jumped(wayBack.current, own, to))
        // Said in place of the chapter's own announcement: the last of a batch wins.
        announce(ANNOUNCEMENTS.continued(ANNOUNCEMENTS.wayBack(own, chapterPosition, book)))
      }
    },
    [announce, history, noteJump, recordNow, switchTo, wayBack],
  )

  /**
   * A person's action during the fade ends the timer: the volume comes back at
   * once and «Таймер сну вимкнено.» is said, so someone who reaches for the
   * player in the last ten seconds is not left with a timer they just
   * overrode (FR-022). Outside the fade it does nothing (FR-013).
   *
   * The announcement waits for the end of the task, because the action that
   * follows may change chapter, and two announcements in one handler leave
   * only the second. A chapter change takes it into its own (`switchTo`);
   * otherwise it is said here, from the microtask.
   */
  const interrupt = useCallback(() => {
    if (!fadingNow(sleep.timer, performance.now())) {
      return
    }

    applySleep(TIMER_OFF)
    restoreVolume()
    offPending.current = true
    // Through `sayPending`, so a way back's sentence from the same action is
    // said in the same breath, after this one.
    queueMicrotask(sayPending)
  }, [applySleep, fadingNow, restoreVolume, sayPending, sleep])

  // Every action a person can take on the player, as the page, the lock screen
  // and headphones reach it. The timer's own stop, the end of a chapter,
  // recovery and saving call the internal functions above, so the timer never
  // interrupts itself (research R6).
  const actToggle = useCallback(() => {
    interrupt()
    toggle()
  }, [interrupt, toggle])

  const actSkipBack = useCallback(() => {
    interrupt()
    skipBack()
  }, [interrupt, skipBack])

  const actSkipForward = useCallback(() => {
    interrupt()
    skipForward()
  }, [interrupt, skipForward])

  const actPrevious = useCallback(() => {
    interrupt()
    previous()
  }, [interrupt, previous])

  const actNext = useCallback(() => {
    interrupt()
    next()
  }, [interrupt, next])

  const actSeek = useCallback(
    (seconds: number, options?: { fast?: boolean; cause?: JumpCause }) => {
      interrupt()
      seekTo(seconds, options?.fast, options?.cause)
    },
    [interrupt, seekTo],
  )

  const actSetRate = useCallback(
    (value: number) => {
      interrupt()
      setRate(value)
    },
    [interrupt, setRate],
  )

  /**
   * A volume or mute change is a person's action, so it ends a fade first
   * (015 FR-011): `interrupt` puts the old choice back and says the timer is
   * off, and the new choice is applied after it, so the new choice stands. A
   * drag calls this on every `input` event, and only the first can find a fade.
   */
  const setVolume = useCallback(
    (value: number) => {
      interrupt()

      const before = volume.read().choice
      const next = fromSlider(before, value)

      volume.setChoice(next)

      // A drag fires on every `input` event, and most leave the choice as it was.
      if (next.level !== before.level || next.muted !== before.muted) {
        writeVolume(next)
      }

      applyVolume()
    },
    [applyVolume, interrupt, volume],
  )

  const toggleMute = useCallback(() => {
    interrupt()

    const next = toggledMute(volume.read().choice)

    volume.setChoice(next)
    writeVolume(next)
    applyVolume()
  }, [applyVolume, interrupt, volume])

  const actPause = useCallback(() => {
    interrupt()
    pause()
  }, [interrupt, pause])

  const actStart = useCallback(
    (target: BookDetail, chapterPosition: number, options?: MoveOptions) => {
      interrupt()
      start(target, chapterPosition, options)
    },
    [interrupt, start],
  )

  const actResume = useCallback(
    (target: BookDetail, chapterPosition: number, offsetSeconds: number, options?: MoveOptions) => {
      interrupt()
      resume(target, chapterPosition, offsetSeconds, options)
    },
    [interrupt, resume],
  )

  /**
   * Presses the way back or the way forward: to the target, which may be in
   * another chapter, with the cause that names the direction. `noteJump` turns
   * the offer around, because it is the place just left that is offered next.
   */
  const actTakeWayBack = useCallback(() => {
    const offer = wayBack.current
    const current = loaded.current

    if (offer.kind !== 'offered' || current === null) {
      return
    }

    const { target, direction } = offer

    // Inside the gesture, as everywhere playback starts.
    unlock()

    if (!current.book.chapters.some((chapter) => chapter.position === target.chapterPosition)) {
      wayBack.set(cleared())
      return
    }

    interrupt()

    if (target.chapterPosition === current.position) {
      seekTo(target.offsetSeconds, false, direction)
    } else {
      noteJump(direction, target)
      switchTo(
        { book: current.book, position: target.chapterPosition },
        false,
        target.offsetSeconds,
      )
    }
  }, [interrupt, noteJump, seekTo, switchTo, unlock, wayBack])

  const pauseForNote = useCallback((): NoteHold => {
    const wasPlaying = wantsToPlay.current
    const hold = {
      chapterPosition: loaded.current?.position ?? 1,
      // The second the clock shows, which is also the one the dock's name says.
      offsetSeconds: progress.read().elapsed,
      wasPlaying,
    }

    if (wasPlaying) {
      interrupt()
      pause()
    }

    // After the pause, which is not a decision that cancels the resume.
    return { ...hold, epoch: noteEpoch.current }
  }, [interrupt, pause, progress])

  const resumeAfterNote = useCallback(
    (hold: NoteHold) => {
      if (hold.wasPlaying && hold.epoch === noteEpoch.current && !wantsToPlay.current) {
        playOn()
      }
    },
    [playOn],
  )

  const preview = useCallback(
    (book: BookDetail, chapterPosition: number, offsetSeconds: number) => {
      // First, inside the press, before anything is awaited.
      previewer.unlock()

      // The player's own element must already be paused when the other one
      // plays: iOS pauses one when another starts, and its `pause` handler
      // would then fire from the platform. The pause saves the position it
      // truly has. `noteEpoch` is left alone, so a note sheet's hold made
      // before the preview still resumes playback when it closes.
      if (wantsToPlay.current) {
        interrupt()
        pause()
      }

      const length =
        book.chapters.find((chapter) => chapter.position === chapterPosition)?.runningTimeSeconds ??
        0

      return previewer.play(book.slug, chapterPosition, offsetSeconds, length, rate.current)
    },
    [interrupt, pause, previewer],
  )

  const stopPreview = useCallback(() => {
    // Ending a preview by hand is the same event as one ending by itself.
    if (previewer.stop() && loaded.current !== null && !wantsToPlay.current) {
      mediaSession.mirror('paused')
    }
  }, [previewer])

  const pauseAndSave = useCallback(async () => {
    if (loaded.current !== null) {
      pause()
      await sync.save()
    }

    // A pause still pending is committed, so signing out loses nothing.
    history.record.hidden()

    await Promise.all([sync.flush(), history.flush()])
  }, [history, pause, sync])

  /**
   * Everything that puts the player back to nothing loaded, shared by `clear`
   * and `close`: the element is emptied, every ref and store forgets the book,
   * the timer and the way back go, and the player is removed from the page.
   * What it leaves alone is what signing out adds and closing must not do: the
   * account's undelivered positions and history, and what the live region says.
   */
  const unload = useCallback(() => {
    const audio = audioRef.current

    loadToken.current++
    noteEpoch.current++
    previewer.stop()
    loaded.current = null
    switching.current = false
    wantsToPlay.current = false
    startedOnce.current = false
    lastKnownTime.current = 0
    startOnMetadata.current = null
    finished.current = false
    addresses.reset()
    wayBack.set(cleared())
    wayBackPending.current = null
    lastTick.current = null
    applySleep(TIMER_OFF)
    restoreVolume()

    if (audio !== null) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }

    mediaSession.reset()
    progress.set(0, 0)
    // The speed belongs to the device, not to the session, so it outlives one.
    setState({ ...IDLE, rate: rate.current })
  }, [addresses, applySleep, previewer, progress, restoreVolume, wayBack])

  const clear = useCallback(() => {
    sync.forget()
    recordNow((owner) => history.forget(owner))
    closedPlaces.current.clear()
    unload()
    window.clearTimeout(repeatTimer.current)
    spoken.current = ''
    setAnnouncement('')
  }, [history, recordNow, sync, unload])

  /**
   * Closes the book (015 R8). The place is saved here and the pause recorded
   * here, because the element's own events find nothing loaded once `unload`
   * has run and would do neither. The save is the one leaving the page makes,
   * queued on the device first and sent with `keepalive`, so a press on a slow
   * connection does not wait for it: the player goes at once. The closed place
   * is kept for the rest of the visit (R9), but only with an account, and what
   * is said says "saved" only then, because with the session ended nothing is
   * sent, and the place queued when it ended is what the next sign-in sends.
   */
  const close = useCallback((): {
    text: string
    book: BookDetail
    place: ListeningPosition | null
  } | null => {
    const current = loaded.current
    const audio = audioRef.current

    if (current === null) {
      return null
    }

    // The freshest place there is: the element's own, when it holds this
    // chapter and nothing is waiting to be applied. Otherwise the place the
    // player was asked to start from is the one that stands.
    if (
      audio !== null &&
      !switching.current &&
      startOnMetadata.current === null &&
      audio.readyState > 0
    ) {
      lastKnownTime.current = audio.currentTime
    }

    const place = placeOf()
    const wasPlaying = wantsToPlay.current
    const account = accountRef.current

    wantsToPlay.current = false
    applySleep(TIMER_OFF)
    void sync.save({ keepalive: true })
    recordNow((owner) => {
      if (wasPlaying && place !== null) {
        history.record.paused(owner, place)
      }

      history.record.bookChanged()
    })
    void history.flush()

    let kept: ListeningPosition | null = null

    if (account !== null && place !== null) {
      kept = {
        chapterPosition: place.chapterPosition,
        offsetSeconds: place.offsetSeconds,
        finished: finished.current,
        updatedAt: new Date().toISOString(),
        deviceId: null,
        // A report made as the book closes is a listen, and a listen shows the book (023).
        hidden: false,
      }
      closedPlaces.current.set(current.book.slug, { owner: account, place: kept })
    }

    unload()

    const text =
      account !== null && place !== null
        ? ANNOUNCEMENTS.closed(joinHeard(placePieces(current.book, place)))
        : ANNOUNCEMENTS.closedUnsaved

    // Not announced here: the sentence is shown as a toast, and the toast region says it.
    return { text, book: current.book, place: kept }
  }, [applySleep, history, placeOf, recordNow, sync, unload])

  // The preview element is attached to its player once it exists. The player's
  // own place is not the preview's, so when one ends by itself a platform that
  // showed it in its media notification is told, as it was before, that the book
  // is paused. Not when the player is playing: that play ended the preview, and
  // the book is what plays.
  useEffect(() => {
    previewer.attach(previewRef.current)
    previewer.whenEnded(() => {
      if (loaded.current !== null && !wantsToPlay.current) {
        mediaSession.mirror('paused')
      }
    })

    return () => previewer.attach(null)
  }, [hydrated, previewer])

  // Saving runs only for somebody signed in (P3 scenario 8), and signing in,
  // on page load or on this page, sends what was left queued.
  const account = session.state === 'signedIn' ? session.email : null

  useEffect(() => {
    if (accountRef.current !== account) {
      // A session that ended under the page never went through `clear`, and
      // whoever signs in next must not be offered the first account's places.
      closedPlaces.current.clear()
    }

    accountRef.current = account
    sync.setAccount(account)
  }, [account, sync])

  // Read during render, so it answers for the account of this render rather
  // than the one the effect above last saw, and changes with it so that what
  // reads it renders again.
  const closedPlace = useCallback(
    (slug: string): ListeningPosition | null => {
      const closed = closedPlaces.current.get(slug)

      return closed !== undefined && closed.owner === account ? closed.place : null
    },
    [account],
  )

  // Signed in again after the session ended under the player: «Сеанс
  // завершився» and its «Увійти» are no longer true, so the player waits,
  // paused, for «Відтворити», which asks for a new address.
  const [knownAccount, setKnownAccount] = useState(account)

  if (account !== knownAccount) {
    setKnownAccount(account)

    if (account !== null && state.problem === 'signedOut') {
      setState({ ...state, status: 'paused', problem: null })
    }
  }

  useEffect(
    () =>
      sync.start(snapshotReader({ loaded, lastKnownTime, finished, wantsToPlay }), () => {
        // Every fifteen seconds: the open segment's end moves, and a pause
        // that has lasted two minutes becomes an event (research R5).
        const at = placeOf()
        const slug = loaded.current?.book.slug

        recordNow((owner) => {
          if (at !== null && slug !== undefined && wantsToPlay.current && !switching.current) {
            history.record.playing(owner, slug, at)
            history.record.progress(owner, at)
          }

          history.record.tick()
        })
      }),
    [history, placeOf, recordNow, sync],
  )

  // The history's delivery: every minute while playing, and on the page being hidden.
  useEffect(() => history.attach(() => wantsToPlay.current), [history])

  // The volume (015): what the device remembers and whether its browser honours
  // writes, found once after hydration, and the pointer, followed as it changes
  // (a laptop folded into a tablet loses the control). The store tells
  // `applyVolume` when what is offered or chosen changes, which also puts the
  // volume back to full when the control goes.
  const finePointer = useFinePointer()

  useEffect(() => {
    if (!hydrated) {
      return
    }

    volume.setHonoured(probeVolume(document.createElement('audio')))
    volume.setChoice(readVolume())
  }, [hydrated, volume])

  useEffect(() => {
    volume.setFinePointer(finePointer)
  }, [finePointer, volume])

  useEffect(() => {
    if (!hydrated) {
      return
    }

    applyVolume()

    return volume.subscribe(applyVolume)
  }, [applyVolume, hydrated, volume])

  // The remembered speed, read once in the browser: storage does not exist
  // while the document is being prerendered.
  useEffect(() => {
    if (!hydrated) {
      return
    }

    rate.current = readPlaybackRate()
    setState((previous) => ({ ...previous, rate: rate.current }))
  }, [hydrated])

  // The lock screen, the system controls and headphones act through the same
  // actions as the page's own controls (contracts/player.md section 4). Play
  // and pause are the two halves of the page's toggle, so a lock-screen play
  // after a long pause takes the same expired-address refresh as the button.
  // Registered again for each book, because previous and next exist only on a
  // book with more than one chapter.
  const book = state.book

  useEffect(() => {
    if (book === null) {
      return
    }

    mediaSession.handle(
      {
        play: () => {
          if (!wantsToPlay.current) {
            play()
          }
        },
        pause: () => {
          if (wantsToPlay.current) {
            actPause()
          }
        },
        skipBack: actSkipBack,
        skipForward: actSkipForward,
        seek: (seconds, fast) => actSeek(seconds, { fast, cause: 'slider' }),
        previous: actPrevious,
        next: actNext,
      },
      book.chapters.length,
    )
  }, [actNext, actPause, actPrevious, actSeek, actSkipBack, actSkipForward, book, play])

  // The element's events, attached once. Every handler reads refs, so none of
  // them can act on a book or chapter that has since been replaced, and none
  // acts while a switch is waiting for its address.
  useEffect(() => {
    const audio = audioRef.current

    if (audio === null) {
      return
    }

    const onPlaying = () => {
      // A play from the lock screen or a headphone button ends any preview: the
      // book is what plays now.
      previewer.stop()

      if (loaded.current === null || switching.current) {
        return
      }

      lastTick.current = null
      stopRecorded.current = false

      const at = placeOf()

      if (at !== null) {
        recordNow((owner) =>
          history.record.playing(owner, loaded.current!.book.slug, {
            ...at,
            offsetSeconds: Math.floor(audio.currentTime),
          }),
        )
      }

      addresses.resetRecovery()
      wantsToPlay.current = true
      // Playing a finished book again, from wherever, makes it unfinished.
      finished.current = false
      // Here as well as on `play`: the unlocking play() of a first start
      // leaves the element unpaused, so the play() that follows its address
      // fires no `play` event, and the lock screen would go on saying `none`.
      mediaSession.mirror('playing')
      setState((previous) => ({ ...previous, status: 'playing', playing: true, problem: null }))
    }

    // The sleep timer counts only while audio plays: it runs on `playing` and
    // holds on everything that stops the sound, waiting for data and the
    // detach of a chapter switch (`emptied`) included. Unlike the handlers
    // around it these ignore `switching`, because holding is exactly right
    // while a switch waits for its address. The deadline is on
    // `performance.now()`, which is monotonic, so a throttled page that wakes
    // late stops at once and a changed device clock changes nothing.
    const onSleepRun = () => applySleep(run(sleep.timer, performance.now()))
    const onSleepHold = () => {
      applySleep(hold(sleep.timer, performance.now()))
      // Whatever stopped the sound, the next sound is at full volume; a fade
      // that is still due begins again from the curve.
      restoreVolume()
    }

    const onPlay = () => {
      if (loaded.current !== null && !switching.current) {
        mediaSession.mirror('playing')
        mediaSession.position(audio)
      }
    }

    // The slider, the clock and the progress line, and the lock screen's own
    // position bar, at the moments each can have gone wrong.
    const onPosition = (event: Event) => {
      const current = loaded.current

      if (current === null || switching.current) {
        return
      }

      // A saved point is applied once the real length is known: at or past
      // the end, the chapter starts from its beginning instead (spec edge case).
      if (event.type === 'loadedmetadata' && startOnMetadata.current !== null) {
        const from = startOnMetadata.current < audio.duration ? startOnMetadata.current : 0

        startOnMetadata.current = null
        lastKnownTime.current = from
        audio.currentTime = from
      }

      progress.set(audio.currentTime, durationOf(audio, current))

      if (event.type !== 'durationchange') {
        mediaSession.position(audio)
      }
    }

    const onPause = () => {
      const current = loaded.current

      if (current === null || switching.current) {
        return
      }

      lastTick.current = null

      mediaSession.mirror('paused')
      mediaSession.position(audio)

      // Paused by the platform (a headphone unplugged, another app taking
      // audio) as well as by this page. The end of a chapter pauses too, and
      // `ended` decides what follows; so does a failed request, and recovery
      // decides what follows that.
      if (!audio.ended && audio.error === null) {
        // A stop the sleep timer made was recorded as that, not as a pause.
        if (stopRecorded.current) {
          stopRecorded.current = false
        } else {
          recordNow((owner) =>
            history.record.paused(owner, {
              chapterPosition: current.position,
              offsetSeconds: Math.floor(audio.currentTime),
            }),
          )
        }

        wantsToPlay.current = false
        setState((previous) =>
          previous.status === 'playing'
            ? { ...previous, status: 'paused', playing: false }
            : previous,
        )
        void sync.save()
      }
    }

    // A seek past what is buffered opens a new request, and if that request
    // fails the seek never completes. The position asked for is the one to
    // come back to, not the one before it.
    const onSeeking = () => {
      if (loaded.current !== null && !switching.current) {
        lastKnownTime.current = audio.currentTime
      }
    }

    const onTimeUpdate = () => {
      const current = loaded.current

      // Until a saved point is applied, the element is at 0 and says so.
      if (current === null || switching.current || startOnMetadata.current !== null) {
        return
      }

      lastKnownTime.current = audio.currentTime
      progress.set(audio.currentTime, durationOf(audio, current))

      // The way back's minute counts audio that is playing, between two
      // `timeupdate`s of it; a paused element's one adds nothing.
      const now = performance.now()

      if (!audio.paused && lastTick.current !== null) {
        wayBack.hear(now - lastTick.current)
      }

      lastTick.current = audio.paused ? null : now

      const index = indexOf(current)

      addresses.prefetchNear(audio, current.book.slug, current.book.chapters[index + 1]?.position)
    }

    const onEnded = () => {
      const current = loaded.current

      if (current === null || switching.current) {
        return
      }

      const index = current.book.chapters.findIndex(
        (chapter) => chapter.position === current.position,
      )
      const next = current.book.chapters[index + 1]

      const endedAt = placeOf()

      if (next === undefined) {
        if (endedAt !== null) {
          recordNow((owner) => history.record.ended(owner, endedAt))
        }

        wantsToPlay.current = false
        finished.current = true
        setState((previous) => ({ ...previous, status: 'finished', playing: false }))
        announce(ANNOUNCEMENTS.finished)
        void sync.save()
        // The book is over, and «Книжку завершено.» is all that is said (FR-012).
        applySleep(TIMER_OFF)
        return
      }

      // «До кінця розділу» (009 FR-016): the next chapter is loaded and held
      // at its beginning, paused, and that start is saved, so none of it is
      // heard and the book page offers to continue from it. Only the timer's
      // stop is said, not the chapter it holds.
      //
      // Extended by one chapter (014 R4), this end is only passed: the next
      // chapter plays on as any chapter does, and the stop waits for the one
      // after it.
      if (sleep.timer.kind === 'chapter' && sleep.timer.ends === 2) {
        applySleep({ kind: 'chapter', ends: 1 })
      } else if (sleep.timer.kind === 'chapter') {
        if (endedAt !== null) {
          recordNow((owner) => history.record.timerStopped(owner, endedAt))
        }

        switchTo({ book: current.book, position: next.position }, true, undefined, {
          play: false,
          announce: false,
        })
        applySleep(TIMER_OFF)
        announce(ANNOUNCEMENTS.sleepTimerStopped)
        return
      }

      // The marker for the history; the segment carries on across it (SC-003).
      recordNow((owner) =>
        history.record.chapterAdvanced(owner, { chapterPosition: next.position, offsetSeconds: 0 }),
      )

      // FR-005, on the address fetched in the last minute.
      switchTo({ book: current.book, position: next.position }, true)
    }

    const onTrouble = (event: Event) => {
      const current = loaded.current

      if (
        current === null ||
        switching.current ||
        !needsRecovery(event, audio, addresses.isExpired())
      ) {
        return
      }

      // One attempt per episode; a second failure means the chapter cannot be
      // played, and the player stays on it, paused (research R4).
      if (!addresses.takeRecovery()) {
        stopWith('unplayable')
        return
      }

      setState((previous) => ({ ...previous, status: 'recovering' }))
      void load(current, lastKnownTime.current)
    }

    // Losing the connection mid-play is said once, and playback stops rather
    // than running on into a buffer that will not be refilled.
    const onOffline = () => {
      if (loaded.current !== null && wantsToPlay.current) {
        stopWith('networkLost')
      }
    }

    audio.addEventListener('playing', onPlaying)
    audio.addEventListener('playing', onSleepRun)
    audio.addEventListener('pause', onSleepHold)
    audio.addEventListener('waiting', onSleepHold)
    audio.addEventListener('ended', onSleepHold)
    audio.addEventListener('emptied', onSleepHold)
    audio.addEventListener('timeupdate', checkSleep)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('seeking', onSeeking)
    audio.addEventListener('seeked', onPosition)
    audio.addEventListener('loadedmetadata', onPosition)
    audio.addEventListener('durationchange', onPosition)
    audio.addEventListener('ratechange', onPosition)
    audio.addEventListener('timeupdate', onTimeUpdate)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onTrouble)
    audio.addEventListener('waiting', onTrouble)
    audio.addEventListener('stalled', onTrouble)
    window.addEventListener('offline', onOffline)

    return () => {
      audio.removeEventListener('playing', onPlaying)
      audio.removeEventListener('playing', onSleepRun)
      audio.removeEventListener('pause', onSleepHold)
      audio.removeEventListener('waiting', onSleepHold)
      audio.removeEventListener('ended', onSleepHold)
      audio.removeEventListener('emptied', onSleepHold)
      audio.removeEventListener('timeupdate', checkSleep)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('seeking', onSeeking)
      audio.removeEventListener('seeked', onPosition)
      audio.removeEventListener('loadedmetadata', onPosition)
      audio.removeEventListener('durationchange', onPosition)
      audio.removeEventListener('ratechange', onPosition)
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onTrouble)
      audio.removeEventListener('waiting', onTrouble)
      audio.removeEventListener('stalled', onTrouble)
      window.removeEventListener('offline', onOffline)
    }
  }, [
    hydrated,
    addresses,
    announce,
    applySleep,
    checkSleep,
    history,
    load,
    placeOf,
    previewer,
    progress,
    recordNow,
    restoreVolume,
    sleep,
    stopWith,
    switchTo,
    sync,
    wayBack,
  ])

  return (
    <PlayerContext
      value={{
        state,
        start: actStart,
        resume: actResume,
        unlock,
        toggle: actToggle,
        skipBack: actSkipBack,
        skipForward: actSkipForward,
        skipIntervals,
        setSkipIntervals,
        previous: actPrevious,
        next: actNext,
        seek: actSeek,
        setRate: actSetRate,
        progress,
        openFullPlayer: fullPlayer.open,
        collapseFullPlayer: fullPlayer.collapse,
        fullPlayerRequests: fullPlayer,
        sleepTimer: sleep,
        volume,
        setVolume,
        toggleMute,
        wayBack,
        takeWayBack: actTakeWayBack,
        setSleepTimer,
        extendSleepTimer,
        pauseForNote,
        resumeAfterNote,
        preview,
        stopPreview,
        announce,
        pauseAndSave,
        clear,
        close,
        closedPlace,
      }}
    >
      {children}

      {/*
        Outside the player's own section and present from the first render, so
        it is in place before it ever has anything to say (FR-030). It says only
        the texts in ANNOUNCEMENTS.
      */}
      <div className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {hydrated && <audio ref={audioRef} preload="none" />}
      {/* The note editor's preview (013 R1): a second element, so nothing that listens to the first can see it. */}
      {hydrated && <audio ref={previewRef} preload="none" />}
    </PlayerContext>
  )
}
