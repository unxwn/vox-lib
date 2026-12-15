import { createContext, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { renewAntiforgeryToken } from '../api/account'

export type Session =
  | { state: 'loading' }
  | { state: 'anonymous' }
  | { state: 'signedIn'; email: string; isVerifiedBeneficiary: boolean }

/** What the site says when the session changed under the person (021 R9). */
export type SessionNotice = 'signedOut' | 'expired'

export type SessionContextValue = {
  session: Session
  /** `cause: 'signOut'` says the person ended it, so the notice is not «expired». */
  refresh: (options?: { cause?: 'signOut' }) => Promise<Session>
  notice: SessionNotice | null
  dismissNotice: () => void
}

type SessionBody = {
  signedIn: boolean
  email: string | null
  isVerifiedBeneficiary: boolean
}

export const SessionContext = createContext<SessionContextValue | null>(null)

/**
 * The one in-flight read of the session, shared by everyone who asks.
 *
 * Module level rather than component state, and that is the whole of FR-009.
 * The banner's account slot, a book page's sign-in prompt and anything else
 * that wants to know are separate components mounting at slightly different
 * moments; holding the promise per consumer means one request each, all of them
 * asking the same question and getting the same answer. Held as the promise and
 * not the answer, so two consumers mounting before the first response lands
 * still share one request.
 */
let inFlight: Promise<Session> | null = null

/**
 * The answer the last read settled on, kept beside the promise so a provider that
 * mounts afterwards starts from it. The root's `HydrateFallback` gives way to the page
 * as a new tree (020 R7), and a provider that began at `loading` again would take
 * the avatar and «Моя бібліотека» away for a frame. A page being hydrated reaches
 * its first render before any read has settled, so it still starts at `loading`.
 */
let settled: Session | null = null

/**
 * One read of the session, at most once per page view.
 *
 * An unreachable API is reported as anonymous rather than as an error: every
 * page uses this to decide whether to offer signing in or signing out, and a
 * page that cannot decide is worse than one that offers the sign-in link to
 * somebody who turns out to be signed in already.
 */
export function readSession(): Promise<Session> {
  inFlight ??= fetchSession().then(async (session) => {
    // A token cookie left from an earlier anonymous visit looks valid and is
    // not (research R8). Replaced before anyone is told who is signed in, so no
    // write from this page, a keepalive one included, ever carries it.
    if (session.state === 'signedIn') {
      await renewAntiforgeryToken()
    }

    // Not if a refresh has replaced this read meanwhile: its answer is the newer one.
    if (inFlight === read) {
      settled = session
    }

    return session
  })
  const read = inFlight
  return read
}

/**
 * For after something changed the session: signing out, or a sign-in that has
 * to be read back to find out whether the browser kept it. It discards the
 * shared answer, so the next read is a real one.
 */
export function refreshSession(): Promise<Session> {
  settled = null
  const read: Promise<Session> = fetchSession().then((session) => {
    if (inFlight === read) {
      settled = session
    }

    return session
  })
  inFlight = read
  return read
}

async function fetchSession(): Promise<Session> {
  try {
    const response = await fetch('/api/account/session', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })

    if (!response.ok) {
      return { state: 'anonymous' }
    }

    const body = (await response.json()) as SessionBody

    return body.signedIn && body.email !== null
      ? {
          state: 'signedIn',
          email: body.email,
          isVerifiedBeneficiary: body.isVerifiedBeneficiary,
        }
      : { state: 'anonymous' }
  } catch {
    return { state: 'anonymous' }
  }
}

/**
 * Reads the session once for the whole page and hands the answer to everybody.
 *
 * It is read after the page has loaded rather than built into the document
 * because the catalogue pages are prerendered and who is signed in is not a
 * property of a document. That is also why the session cookie can be
 * SameSite=Strict at no cost: this request is made from a page already served
 * by this site, so it is same-site even when the person arrived from elsewhere.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>(() => settled ?? { state: 'loading' })
  const [notice, setNotice] = useState<SessionNotice | null>(null)
  // The state the page last held, which a read's answer is compared with. Kept beside
  // the state and set where it is, so two answers arriving together each see the other.
  const held = useRef<Session>(session)

  // The notice follows a change from signed in to nobody (data-model section 2): the
  // person's own sign-out says so, anything else is a session that ended. Any signed-in
  // answer clears it, and an answer that changes nothing leaves it as it is.
  const apply = useCallback((next: Session, cause?: 'signOut') => {
    const before = held.current

    held.current = next
    setSession(next)
    setNotice((current) =>
      next.state === 'signedIn'
        ? null
        : before.state === 'signedIn' && next.state === 'anonymous'
          ? cause === 'signOut'
            ? 'signedOut'
            : 'expired'
          : current,
    )
  }, [])

  useEffect(() => {
    let cancelled = false

    void readSession().then((next) => {
      if (!cancelled) {
        apply(next)
      }
    })

    return () => {
      cancelled = true
    }
  }, [apply])

  const refresh = useCallback(
    async (options?: { cause?: 'signOut' }) => {
      const next = await refreshSession()
      apply(next, options?.cause)
      return next
    },
    [apply],
  )

  const dismissNotice = useCallback(() => setNotice(null), [])

  return (
    <SessionContext value={{ session, refresh, notice, dismissNotice }}>{children}</SessionContext>
  )
}
