import { recordingAccess } from '../api/listening'
import { PREVIEW_SECONDS } from '../notes/moment'

/**
 * Why a preview did not play, or that it did. `superseded` is for a call that a
 * newer preview, or `stop`, replaced while it waited for its address: nothing
 * is to be said about it.
 */
export type PreviewOutcome =
  'playing' | 'superseded' | 'signedOut' | 'notFound' | 'network' | 'unavailable'

/**
 * The note editor's three seconds of audio (013 research R1), on an audio
 * element of its own and never on the player's.
 *
 * **Why a second element.** A preview must leave the saved position, the way
 * back and the player's chapter and place as they were. On the player's own
 * element that would mean suspending, then undoing, everything that listens
 * to it: the pause that saves a position, the timer that saves while playing,
 * `ended` that advances a chapter, recovery, the sleep timer, the media
 * session, the history. This element has none of those listeners, so nothing
 * it does can be reported, now or when somebody adds another listener to the
 * player's own.
 *
 * It asks for its own short-lived address, plays from the chosen moment at the
 * listener's speed, and stops when the recording has played `PREVIEW_SECONDS`
 * from there. That is measured in the recording and not on the clock, so at 2×
 * the same three seconds of speech take half the time.
 */
export class PreviewPlayer {
  private element: HTMLAudioElement | null = null
  private unlocked = false
  /** Bumped by every `play` and every `stop`, so an answer to a replaced call is dropped. */
  private token = 0
  private release: (() => void) | null = null

  private onEnded: () => void = () => {}

  /** Tells `onEnded` when a preview runs out by itself, so the page can mirror a paused player again. */
  whenEnded(onEnded: () => void): void {
    this.onEnded = onEnded
  }

  attach(element: HTMLAudioElement | null): void {
    if (this.element !== element) {
      this.stop()
      this.element = element
      this.unlocked = false
    }
  }

  /**
   * Asks the empty element to play, once, inside the person's press: WebKit
   * lets an element play after an `await` only if it was asked to during a
   * gesture (005 research R5, the same reason the player's own `unlock`
   * exists). With no source the promise rejects, which is expected.
   */
  unlock(): void {
    if (this.element === null || this.unlocked) {
      return
    }

    this.unlocked = true
    this.element.play().catch(() => {})
  }

  async play(
    slug: string,
    chapterPosition: number,
    offsetSeconds: number,
    lengthSeconds: number,
    rate: number,
  ): Promise<PreviewOutcome> {
    this.halt()

    const mine = ++this.token
    const granted = await recordingAccess(slug, chapterPosition)

    if (mine !== this.token) {
      return 'superseded'
    }

    const element = this.element

    if (!granted.ok) {
      return granted.reason
    }

    if (element === null) {
      return 'unavailable'
    }

    // A moment at the chapter's end still gives three seconds to hear.
    const start = Math.min(offsetSeconds, Math.max(0, lengthSeconds - PREVIEW_SECONDS))
    const stopAt = start + PREVIEW_SECONDS

    const onTime = () => {
      if (element.currentTime >= stopAt) {
        this.finish()
      }
    }
    const onEnd = () => this.finish()

    element.addEventListener('timeupdate', onTime)
    element.addEventListener('ended', onEnd)
    element.addEventListener('error', onEnd)
    this.release = () => {
      element.removeEventListener('timeupdate', onTime)
      element.removeEventListener('ended', onEnd)
      element.removeEventListener('error', onEnd)
    }

    element.src = granted.value.url
    element.defaultPlaybackRate = rate
    element.playbackRate = rate
    element.preservesPitch = true
    element.currentTime = start

    try {
      await element.play()
    } catch {
      if (mine === this.token) {
        this.halt()

        return 'unavailable'
      }

      return 'superseded'
    }

    return mine === this.token ? 'playing' : 'superseded'
  }

  /** Ends any preview and drops an address still being asked for. True when there was a preview to end. */
  stop(): boolean {
    this.token++

    return this.halt()
  }

  /** A preview that ran out by itself. */
  private finish(): void {
    if (this.halt()) {
      this.token++
      this.onEnded()
    }
  }

  /** Pauses the element and takes the address off it, as the player does for a chapter it leaves. */
  private halt(): boolean {
    const element = this.element
    const active = this.release !== null

    this.release?.()
    this.release = null

    if (element !== null && (active || element.currentSrc !== '')) {
      element.pause()
      element.removeAttribute('src')
      element.load()
    }

    return active
  }
}
