import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useSession } from '../account/useSession'
import type { ListeningPositionEntry } from '../api/listening'
import { readListeningPositions } from '../api/library'
import { PaginationNextIcon } from '../components/icons'
import { ContinueListening } from './ContinueListening'

/** How many books the home page offers; the library page has the rest. */
const SHOWN = 4

/**
 * The end of the home page for a signed-in person with books in progress
 * (008 ui section 6).
 *
 * Until there is something to show it renders nothing at all: no heading, no
 * empty sentence, no error and no reserved space. That is what keeps the
 * prerendered document and every visitor's page exactly as they were, and a
 * failed read costs the person nothing they cannot reach from the library. It
 * never moves focus and never announces; the section simply appears.
 */
export function HomeContinue() {
  const { session } = useSession()

  // Keyed by the address, so another person signing in never briefly sees the
  // previous person's books (FR-030).
  return session.state === 'signedIn' ? <Started key={session.email} /> : null
}

function Started() {
  const [entries, setEntries] = useState<readonly ListeningPositionEntry[]>([])

  useEffect(() => {
    let current = true

    void readListeningPositions({ finished: false, hidden: false, limit: SHOWN }).then((list) => {
      if (current && list.state === 'read') {
        setEntries(list.body.items)
      }
    })

    return () => {
      current = false
    }
  }, [])

  if (entries.length === 0) {
    return null
  }

  return (
    <section className="landing__continue arrives">
      {/* The way to the rest beside the heading it continues, as a button-shaped
          link, so it reads as the next step and not as a footnote (2026-12-08). */}
      <div className="landing__continue-head">
        <h2>Продовжити слухати</h2>
        <Link className="pill-link" to="/library">
          Уся моя бібліотека
          <PaginationNextIcon size={16} className="pill-link__icon" />
        </Link>
      </div>
      <ContinueListening entries={entries} headingLevel={3} />
    </section>
  )
}
