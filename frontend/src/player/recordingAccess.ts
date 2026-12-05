import { recordingAccess, type GrantResult, type RecordingAccess } from '../api/listening'

/**
 * The life of a recording's address on the client: contracts/player.md section 5
 * and research R4.
 *
 * An address is disposable. It is replaced at the moments where replacing it
 * cannot be heard (a chapter start, a play after a pause, a seek), fetched ahead
 * of time for the next chapter so auto-advance never waits on the network with
 * the screen locked, and replaced once as a recovery when a request with it
 * fails. Nothing here parses, stores or logs the address itself.
 */

/** Taken off the server's lifetime, so an address is replaced well before it lapses. */
const MARGIN_MS = 60_000

/** How close to a chapter's end the next chapter's address is fetched. */
const PREFETCH_WINDOW_SECONDS = 60

export type GrantFailure = Exclude<GrantResult, { ok: true }>['reason']

type Prefetched = { key: string; issuedAt: number; result: Promise<GrantResult> }

/** An answer from the grant endpoint, with when it was asked for on this device's clock. */
export type Issued = { result: GrantResult; issuedAt: number }

/**
 * Relative, from this device's monotonic clock, so a device whose wall clock is
 * wrong still refreshes in time.
 */
function deadlineOf(issuedAt: number, access: RecordingAccess): number {
  return issuedAt + access.expiresInSeconds * 1000 - MARGIN_MS
}

function keyOf(slug: string, position: number): string {
  return `${slug}#${position}`
}

/**
 * Whether an element event calls for a fresh address. An `error` does, unless
 * it is `MEDIA_ERR_ABORTED`, which is the element dropping a load the player
 * itself replaced. `waiting` and `stalled` do only once the address may have
 * lapsed: before that they are ordinary buffering.
 */
export function needsRecovery(event: Event, audio: HTMLAudioElement, expired: boolean): boolean {
  // Before any address is on the element there is nothing to recover: the
  // unlocking play() in a gesture fires `waiting` on an element with no source.
  if (audio.currentSrc === '') {
    return false
  }

  if (event.type === 'error') {
    return audio.error !== null && audio.error.code !== MediaError.MEDIA_ERR_ABORTED
  }

  return (event.type === 'waiting' || event.type === 'stalled') && expired
}

export class RecordingAddresses {
  /** `performance.now()` after which the current address is treated as expired. */
  private deadline = 0
  private prefetched: Prefetched | undefined
  private recoveryUsed = false

  /**
   * An address for one chapter. Fresh, unless `usePrefetched` and the next
   * chapter's address was fetched ahead of time and has not lapsed since.
   */
  async grant(slug: string, position: number, usePrefetched = false): Promise<Issued> {
    const prefetched = this.prefetched
    this.prefetched = undefined

    if (usePrefetched && prefetched?.key === keyOf(slug, position)) {
      const result = await prefetched.result

      if (result.ok && performance.now() < deadlineOf(prefetched.issuedAt, result.value)) {
        return { result, issuedAt: prefetched.issuedAt }
      }
    }

    const issuedAt = performance.now()

    return { result: await recordingAccess(slug, position), issuedAt }
  }

  /** Puts an address on the element and starts its clock. */
  apply(audio: HTMLAudioElement, access: RecordingAccess, issuedAt: number): void {
    this.deadline = deadlineOf(issuedAt, access)
    audio.src = access.url
  }

  isExpired(): boolean {
    return performance.now() >= this.deadline
  }

  /** The address on the element was taken off it, so the next play needs a fresh one. */
  expire(): void {
    this.deadline = 0
  }

  /**
   * In the last minute of a chapter, fetches the next chapter's address, once.
   * The page may be suspended on a locked phone once audio stops, and an
   * `ended` handler that first waits for a fetch is how auto-advance silently
   * fails there.
   */
  prefetchNear(audio: HTMLAudioElement, slug: string, nextPosition: number | undefined): void {
    if (nextPosition === undefined || !Number.isFinite(audio.duration)) {
      return
    }

    const key = keyOf(slug, nextPosition)

    if (this.prefetched?.key === key) {
      return
    }

    if (audio.duration - audio.currentTime <= PREFETCH_WINDOW_SECONDS) {
      this.prefetched = {
        key,
        issuedAt: performance.now(),
        result: recordingAccess(slug, nextPosition),
      }
    }
  }

  /** One recovery per episode of failure. False once it has been spent. */
  takeRecovery(): boolean {
    if (this.recoveryUsed) {
      return false
    }

    this.recoveryUsed = true
    return true
  }

  /** A successful `playing` ends the episode, and a person's own action starts a new one. */
  resetRecovery(): void {
    this.recoveryUsed = false
  }

  reset(): void {
    this.deadline = 0
    this.prefetched = undefined
    this.recoveryUsed = false
  }
}
