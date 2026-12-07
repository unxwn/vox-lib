import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigationType } from 'react-router'
import { useSession } from '../account/useSession'
import type { ListeningPositionEntry } from '../api/listening'
import { readListeningPositions, readSavedBooks, type SavedBook } from '../api/library'
import { SITE_NAME } from '../brand'
import { BookList } from '../components/BookList'
import { ErrorState } from '../components/ErrorState'
import { LoadingState } from '../components/LoadingState'
import { ContinueListening } from '../library/ContinueListening'
import '../styles/catalogue.css'

export function meta() {
  // Personal to one person, like the account screens: no document is emitted
  // for it, and the tag keeps it out of an index if one is ever reached.
  return [
    { title: `Моя бібліотека · ${SITE_NAME}` },
    { name: 'robots', content: 'noindex, nofollow' },
  ]
}

type Lists =
  | { status: 'failed' }
  | {
      status: 'read'
      started: readonly ListeningPositionEntry[]
      saved: readonly SavedBook[]
    }

/**
 * The person's own books (008 ui section 5): the ones they started, then the
 * ones they saved.
 *
 * The heading is present in every state, so the page never looks empty while
 * it waits and a screen reader user always lands on something named.
 */
export default function LibraryRoute() {
  const { session } = useSession()
  const navigationType = useNavigationType()
  const location = useLocation()
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Only on PUSH, a link followed inside the application, as the catalogue and
  // the book page do. A first load, back and forward have not moved anything,
  // and the lists arriving later never move focus.
  useEffect(() => {
    if (navigationType === 'PUSH') {
      headingRef.current?.focus()
    }
  }, [navigationType, location.key])

  return (
    <div className="catalogue catalogue--cards library">
      <h1 ref={headingRef} tabIndex={-1} className="catalogue__heading">
        Моя бібліотека
      </h1>

      {session.state === 'loading' && <LoadingState label="Завантажуємо вашу бібліотеку…" />}

      {session.state === 'anonymous' && <SignedOut />}

      {/* Keyed by the address: another person signing in, or this one signing
          out and back in, starts from nothing rather than from their books
          (FR-030). */}
      {session.state === 'signedIn' && (
        <Signed key={session.email} onRetried={() => headingRef.current?.focus()} />
      )}
    </div>
  )
}

function SignedOut() {
  return (
    <div className="state state--empty">
      <p>
        Тут будуть книжки, які ви почали слухати або зберегли. Щоб побачити свою бібліотеку,
        увійдіть або створіть обліковий запис.
      </p>
      <p className="library__links">
        <Link to="/sign-in?returnTo=/library">Увійти</Link>
        <Link to="/register">Створити обліковий запис</Link>
      </p>
    </div>
  )
}

function Signed({ onRetried }: { onRetried: () => void }) {
  const { refresh } = useSession()
  // Which read this answer belongs to, so a retry shows the loading state
  // again without anything having to be cleared first.
  const [attempt, setAttempt] = useState(0)
  const [answer, setAnswer] = useState<{ attempt: number; lists: Lists }>()

  // Read once per mount and per retry, the two in parallel (ui section 5).
  useEffect(() => {
    let current = true

    void Promise.all([readListeningPositions({ finished: false }), readSavedBooks()]).then(
      ([started, saved]) => {
        if (!current) {
          return
        }

        if (started.state === 'signedOut' || saved.state === 'signedOut') {
          // The session ended, here or elsewhere, and retrying cannot help.
          // Reading it again turns the page into its signed-out state, which
          // unmounts this; the loading state holds until it does. A session
          // that still reads as signed in is no better than a failed read.
          void refresh().then((next) => {
            if (current && next.state === 'signedIn') {
              setAnswer({ attempt, lists: { status: 'failed' } })
            }
          })

          return
        }

        setAnswer({
          attempt,
          lists:
            started.state === 'read' && saved.state === 'read'
              ? { status: 'read', started: started.body.items, saved: saved.body.items }
              : { status: 'failed' },
        })

        // The retry's button is gone by now, and with it the focus.
        if (attempt > 0) {
          onRetried()
        }
      },
    )

    return () => {
      current = false
    }
    // `refresh` and `onRetried` are stable enough for one answer: the read is
    // made once per mount and per retry, not once per render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  if (answer?.attempt !== attempt) {
    return <LoadingState label="Завантажуємо вашу бібліотеку…" />
  }

  if (answer.lists.status === 'failed') {
    return (
      <ErrorState
        title="Не вдалося завантажити вашу бібліотеку."
        onRetry={() => setAttempt((count) => count + 1)}
      />
    )
  }

  const { started, saved } = answer.lists

  return (
    <>
      {/* Plain sections with no name, so they add no landmarks; their headings
          are how a screen reader moves between them. */}
      <section className="library__section">
        <h2 className="library__heading">Продовжити слухати</h2>
        {started.length === 0 ? (
          <Nothing>Ви ще не почали слухати жодної книжки.</Nothing>
        ) : (
          <ContinueListening entries={started} headingLevel={3} />
        )}
      </section>

      <section className="library__section">
        <h2 className="library__heading">Збережені</h2>
        {saved.length === 0 ? (
          <Nothing>
            Ви ще не зберегли жодної книжки. Натисніть «Зберегти» на сторінці книжки, і вона
            з’явиться тут.
          </Nothing>
        ) : (
          <BookList books={saved.map((item) => item.book)} headingLevel={3} />
        )}
      </section>
    </>
  )
}

function Nothing({ children }: { children: string }) {
  return (
    <div className="state state--empty">
      <p>{children}</p>
      <p>
        <Link to="/books">Перейти до каталогу</Link>
      </p>
    </div>
  )
}
