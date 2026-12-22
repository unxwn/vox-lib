/**
 * What a «Зберегти» toggle is doing, as pure transitions (008 data-model,
 * "Saved states"). No React and no imports, so Node runs the unit test on it
 * directly.
 *
 * An entry holds three facts and one counter. `confirmed` is what the server
 * last said. `intended` is what is on screen, which the latest press asked
 * for. `sending` is whether a request is in flight; there is never more than
 * one per book, and it always carries the latest intent, which is what makes
 * rapid presses end in the last one whatever order the answers come in
 * (FR-007). `presses` counts presses, so a read that began before one can be
 * told apart from one that began after it.
 */
export type Entry = {
  /** Whether the stored state has been read for this visit. */
  status: 'unknown' | 'reading' | 'known'
  confirmed: boolean
  intended: boolean
  sending: boolean
  presses: number
}

/** The sentence to say, as a name; the wording is the component's. */
export type Message = 'added' | 'removed' | 'saveFailed' | 'removeFailed' | 'saveGone' | 'signedOut'

/** How a request ended, in the terms the sentences need. */
export type Outcome = 'done' | 'gone' | 'signedOut' | 'failed'

export type Step = {
  entry: Entry
  /** True when a request carrying `entry.intended` should be sent now. */
  send: boolean
  message?: Message
}

export const INITIAL: Entry = {
  status: 'unknown',
  confirmed: false,
  intended: false,
  sending: false,
  presses: 0,
}

/**
 * A press. While the state is not known it means "save": the button says
 * «Зберегти», and removing something the person was never shown would undo
 * what they did not see (FR-010). Otherwise it flips the state on screen. A
 * request is sent only when none is in flight; the answer to that one sends
 * the follow-up.
 */
export function press(entry: Entry): Step {
  const next: Entry = {
    ...entry,
    intended: entry.status === 'known' ? !entry.intended : true,
    presses: entry.presses + 1,
    sending: true,
  }

  return { entry: next, send: !entry.sending }
}

/**
 * The answer to a request that carried `sent`.
 *
 * Success confirms what was sent. If the person has pressed since, `intended`
 * differs and one more request goes out, and nothing is said yet; otherwise
 * the final state is stored and is announced. Failure puts the screen back to
 * what the server last confirmed and says why.
 */
export function settled(entry: Entry, sent: boolean, outcome: Outcome): Step {
  if (outcome === 'done') {
    const again = entry.intended !== sent

    return {
      entry: { ...entry, status: 'known', confirmed: sent, sending: again },
      send: again,
      message: again ? undefined : sent ? 'added' : 'removed',
    }
  }

  const reverted: Entry = { ...entry, intended: entry.confirmed, sending: false }

  switch (outcome) {
    case 'gone':
      return { entry: reverted, send: false, message: 'saveGone' }
    case 'signedOut':
      return { entry: reverted, send: false, message: 'signedOut' }
    default:
      return { entry: reverted, send: false, message: sent ? 'saveFailed' : 'removeFailed' }
  }
}

/**
 * What a write made elsewhere on the site (a removal from the library page, its undo) has just
 * stored. It counts as a press: a read already in flight began before it, so `readAnswered` drops
 * that answer instead of letting it overwrite this. A toggle's own request in flight is not
 * touched: its answer still settles by what the person last asked for.
 */
export function learned(entry: Entry, saved: boolean): Entry {
  return {
    ...entry,
    status: 'known',
    confirmed: saved,
    intended: saved,
    presses: entry.presses + 1,
  }
}

/** A read has been asked for. Only an entry that has no answer yet is "reading". */
export function reading(entry: Entry): Entry {
  return entry.status === 'unknown' ? { ...entry, status: 'reading' } : entry
}

/**
 * A read's answer, `saved` being null when it could not be read. It is applied
 * only if the person has not pressed since the read began, nothing is in
 * flight, and nothing was in flight when it began, because a write is newer
 * than anything the read could say, even one that has been confirmed since
 * (data-model "Saved states"); otherwise it is dropped.
 *
 * @param started the entry's `presses` and `sending` when the read began
 */
export function readAnswered(
  entry: Entry,
  started: { presses: number; sending: boolean },
  saved: boolean | null,
): Entry {
  const settledStatus = entry.status === 'reading' ? 'unknown' : entry.status

  if (entry.presses !== started.presses || entry.sending || started.sending) {
    return { ...entry, status: settledStatus }
  }

  return saved === null
    ? { ...entry, status: settledStatus }
    : { ...entry, status: 'known', confirmed: saved, intended: saved }
}
