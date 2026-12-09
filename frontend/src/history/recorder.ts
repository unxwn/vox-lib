import type { EventKind, WireEvent } from './event.ts'
import { MIN_SEGMENT_MS, PAUSE_MERGE_MS, SAME_PLACE_SECONDS } from './limits.ts'
import { samePlace, type JumpCause, type Place } from './places.ts'

/**
 * How listening becomes events: 012 research R5 and data-model.md "Segment
 * states". A few meaningful events per book instead of a tick every few seconds:
 *
 * - one **segment** per continuous stretch of listening, kept up to date under
 *   one id with a growing revision, so the server holds the latest and a closed
 *   page loses at most one refresh;
 * - a **pause** only when playback did not resume at the same place within two
 *   minutes (a pause and play at once is not an event);
 * - a **jump**, a **chapterAdvanced** marker, a **timerStop**, a **continued**.
 *
 * It decides and does nothing else: events leave through `emit`, which the
 * history provider points at the delivery queue. Nothing here reads the clock
 * or makes an id by itself, so the unit tests drive it with plain numbers.
 * Pure of React and of the DOM, so Node's type stripping runs them.
 */

export type RecorderDeps = {
  /** Milliseconds since the epoch. */
  now: () => number
  newId: () => string
  emit: (bookSlug: string, event: WireEvent) => void
}

type Segment = {
  id: string
  bookSlug: string
  from: Place
  to: Place
  occurredAt: number
  /** Playing time so far, in milliseconds. */
  playedMs: number
  /** When the playing time was last brought up to date; null while paused. */
  since: number | null
  /** Revisions emitted so far: the next one's number. Nothing is emitted before MIN_SEGMENT_MS. */
  revision: number
  pause: { at: number; stamp: number; place: Place } | null
}

export class HistoryRecorder {
  private segment: Segment | null = null
  /** The last time issued, so that two events never share a millisecond (research R5). */
  private lastStamp = 0

  private deps: RecorderDeps

  constructor(deps: RecorderDeps) {
    this.deps = deps
  }

  /** Where events go, for an owner that only learns it after the recorder exists. */
  setEmit(emit: RecorderDeps['emit']): void {
    this.deps = { ...this.deps, emit }
  }

  /** Playback is running at `place`. */
  playing(bookSlug: string, place: Place): void {
    const open = this.segment

    if (open !== null && open.bookSlug !== bookSlug) {
      this.bookChanged()
    }

    const current = this.segment

    if (current === null) {
      this.open(bookSlug, place)

      return
    }

    if (current.pause === null) {
      // Already playing: a recovery or a new address, not a new stretch.
      return
    }

    const { at, place: pausedAt } = current.pause

    if (this.deps.now() - at <= PAUSE_MERGE_MS && samePlace(place, pausedAt, SAME_PLACE_SECONDS)) {
      current.pause = null
      current.since = this.deps.now()

      return
    }

    this.commitPause()
    this.close()
    this.open(bookSlug, place)
  }

  /** The refresh every fifteen seconds while playing: the segment's end moves. */
  progress(place: Place): void {
    const open = this.segment

    if (open === null || open.pause !== null) {
      return
    }

    this.count(open)
    open.to = place
    this.update(open)
  }

  /** The listener paused at `place`. Whether that is an event waits for what happens next. */
  paused(place: Place): void {
    const open = this.segment

    if (open === null || open.pause !== null) {
      return
    }

    this.count(open)
    open.since = null
    open.to = place
    this.update(open)
    open.pause = { at: this.deps.now(), stamp: this.stamp(), place }
  }

  /** The next chapter started by itself; the segment carries on across it. */
  chapterAdvanced(place: Place): void {
    const open = this.segment

    if (open === null) {
      return
    }

    this.count(open)
    open.to = place
    this.update(open)
    this.emitInstant(open.bookSlug, 'chapterAdvanced', place)
  }

  /**
   * Playback was moved on purpose from `from` to `to`. Recorded whether or not
   * a segment is open: a jump made while paused, after the pause was committed,
   * is still a jump.
   */
  jumped(bookSlug: string, from: Place, to: Place, cause: JumpCause): void {
    const open = this.segment

    if (open !== null && open.bookSlug === bookSlug) {
      // A pause pending before a jump is not an event: the listener moved on.
      open.pause = null
      this.count(open)
      open.to = from
      this.close()
    }

    this.emitInstant(bookSlug, 'jump', to, { from, cause })
  }

  /** The sleep timer stopped playback: a stop, not a pause. */
  timerStopped(place: Place): void {
    const open = this.segment

    if (open === null) {
      return
    }

    open.pause = null
    this.count(open)
    open.to = place
    this.close()
    this.emitInstant(open.bookSlug, 'timerStop', place)
  }

  /** Playback continued from a position another device saved. No segment is involved yet. */
  continued(bookSlug: string, from: Place | null, to: Place): void {
    this.emitInstant(bookSlug, 'continued', to, { from })
  }

  /** The last chapter ended. */
  ended(place: Place): void {
    const open = this.segment

    if (open === null) {
      return
    }

    open.pause = null
    this.count(open)
    open.to = place
    this.close()
  }

  /** The refresh's other half: a pause that has lasted two minutes becomes an event. */
  tick(): void {
    const pause = this.segment?.pause

    if (pause != null && this.deps.now() - pause.at >= PAUSE_MERGE_MS) {
      this.commitPause()
      this.close()
    }
  }

  /** The page was hidden: a pending pause may never be seen again, so it is committed. */
  hidden(): void {
    if (this.segment?.pause != null) {
      this.commitPause()
      this.close()
    }
  }

  /** Another book was loaded: the old book's pause and segment end here. */
  bookChanged(): void {
    if (this.segment?.pause != null) {
      this.commitPause()
    }

    if (this.segment !== null) {
      this.count(this.segment)
      this.close()
    }
  }

  /**
   * The book's history was cleared: its open segment, and a pause waiting to
   * become an event, are forgotten without emitting. The next stretch of
   * playing opens a segment with a new id, which the server's note of the clear
   * does not hold back.
   */
  bookCleared(bookSlug: string): void {
    if (this.segment?.bookSlug === bookSlug) {
      this.segment = null
    }
  }

  /** Forgets everything without emitting: signing out. */
  reset(): void {
    this.segment = null
  }

  private open(bookSlug: string, place: Place): void {
    this.segment = {
      id: this.deps.newId(),
      bookSlug,
      from: place,
      to: place,
      occurredAt: this.stamp(),
      playedMs: 0,
      since: this.deps.now(),
      revision: 0,
      pause: null,
    }
  }

  /** Adds the time played since the last count. */
  private count(segment: Segment): void {
    if (segment.since !== null) {
      const now = this.deps.now()

      segment.playedMs += Math.max(0, now - segment.since)
      segment.since = now
    }
  }

  /** Emits the segment as it stands, once it has played long enough to be worth saying. */
  private update(segment: Segment): void {
    if (segment.playedMs < MIN_SEGMENT_MS) {
      return
    }

    const endedAt = this.stamp()

    this.deps.emit(segment.bookSlug, {
      id: segment.id,
      kind: 'segment',
      cause: null,
      from: segment.from,
      to: segment.to,
      occurredAt: new Date(segment.occurredAt).toISOString(),
      endedAt: new Date(endedAt).toISOString(),
      durationSeconds: Math.floor(segment.playedMs / 1000),
      revision: segment.revision,
    })
    segment.revision += 1
  }

  /**
   * Ends the open segment, with a last update when it played long enough. A
   * segment that is paused was already brought up to date at the pause, and
   * saying more now would move its end to when the pause was committed.
   */
  private close(): void {
    if (this.segment !== null) {
      if (this.segment.since !== null) {
        this.update(this.segment)
      }

      this.segment = null
    }
  }

  private commitPause(): void {
    const open = this.segment

    if (open?.pause != null) {
      this.emitAt(open.bookSlug, 'pause', open.pause.place, open.pause.stamp)
    }
  }

  private emitInstant(
    bookSlug: string,
    kind: EventKind,
    to: Place,
    extra: { from?: Place | null; cause?: JumpCause } = {},
  ): void {
    this.emitAt(bookSlug, kind, to, this.stamp(), extra)
  }

  private emitAt(
    bookSlug: string,
    kind: EventKind,
    to: Place,
    at: number,
    extra: { from?: Place | null; cause?: JumpCause } = {},
  ): void {
    const time = new Date(at).toISOString()

    this.deps.emit(bookSlug, {
      id: this.deps.newId(),
      kind,
      cause: extra.cause ?? null,
      from: extra.from ?? null,
      to,
      occurredAt: time,
      endedAt: time,
      durationSeconds: null,
      revision: 0,
    })
  }

  /** The clock, but never the same millisecond twice, so events keep their order. */
  private stamp(): number {
    this.lastStamp = Math.max(this.deps.now(), this.lastStamp + 1)

    return this.lastStamp
  }
}
