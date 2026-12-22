import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useSession } from '../account/useSession'
import type { ListeningPositionEntry } from '../api/listening'
import { readListeningPositions, readSavedBooks, type SavedBook } from '../api/library'
import { SITE_NAME } from '../brand'
import { BookList } from '../components/BookList'
import { ErrorState } from '../components/ErrorState'
import { leaveToast } from '../components/focusMainHeading'
import { StatePanel } from '../components/StatePanel'
import { SignedOutPanel } from '../library/LibraryStates'
import { ContinueListening } from '../library/ContinueListening'
import { LibraryFrame } from '../library/LibraryFrame'
import { insertNewestFirst } from '../library/listOrder'
import { useRemovals, type RemovalTarget } from '../library/LibraryRemovals'
import { RemoveButton } from '../library/RemoveButton'
import { SectionSkeleton } from '../loading/Skeleton'
import { useWaiting } from '../loading/useWaiting'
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
  const headingRef = useRef<HTMLHeadingElement>(null)
  // The address whose two lists have answered. Kept as the address, not as a flag, so a
  // different person signing in is never taken for the one whose lists these were.
  const [settledFor, setSettledFor] = useState<string | null>(null)
  const email = session.state === 'signedIn' ? session.email : null

  // One wait for the session and the two lists after it, so the page draws one
  // waiting face and never a second one when the first answer is in (020 R2, R4).
  const view = useWaiting(
    session.state === 'loading' || (session.state === 'signedIn' && settledFor !== email),
    { announce: 'Завантажуємо вашу бібліотеку…' },
  )

  return (
    <LibraryFrame headingRef={headingRef}>
      {view === 'waiting' && (
        <>
          <SectionSkeleton count={4} />
          <SectionSkeleton count={4} />
        </>
      )}

      {session.state === 'anonymous' && view === 'done' && <SignedOut />}

      {/* Keyed by the address: another person signing in, or this one signing
          out and back in, starts from nothing rather than from their books
          (FR-030). */}
      {session.state === 'signedIn' && (
        <Signed
          key={session.email}
          hold={view !== 'done'}
          onSettled={(settled) => setSettledFor(settled ? session.email : null)}
          onRetried={() => headingRef.current?.focus()}
        />
      )}
    </LibraryFrame>
  )
}

function SignedOut() {
  return (
    <div className="arrives">
      <SignedOutPanel returnTo="/library" />
    </div>
  )
}

/**
 * Always mounted for a listener, so its reads run while the page waits, and
 * drawn only once `hold` lets go: the skeleton above stands for it until then.
 */
function Signed({
  hold,
  onSettled,
  onRetried,
}: {
  hold: boolean
  onSettled: (settled: boolean) => void
  onRetried: () => void
}) {
  const { refresh } = useSession()
  // Which read this answer belongs to, so a retry shows the loading state
  // again without anything having to be cleared first.
  const [attempt, setAttempt] = useState(0)
  const [answer, setAnswer] = useState<{ attempt: number; lists: Lists }>()

  // Read once per mount and per retry, the two in parallel (ui section 5).
  useEffect(() => {
    let current = true

    onSettled(false)

    void Promise.all([
      readListeningPositions({ finished: false, hidden: false }),
      readSavedBooks(),
    ]).then(([started, saved]) => {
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
            onSettled(true)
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
      onSettled(true)

      // The retry's button is gone by now, and with it the focus.
      if (attempt > 0) {
        onRetried()
      }
    })

    return () => {
      current = false
    }
    // `refresh`, `onSettled` and `onRetried` are stable enough for one answer: the read is
    // made once per mount and per retry, not once per render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  if (hold || answer?.attempt !== attempt) {
    return null
  }

  if (answer.lists.status === 'failed') {
    return (
      <ErrorState
        title="Не вдалося завантажити вашу бібліотеку."
        onRetry={() => setAttempt((count) => count + 1)}
      />
    )
  }

  // Keyed by the read, so a retry starts the lists again from what it brought.
  return (
    <Sections
      key={attempt}
      initialStarted={answer.lists.started}
      initialSaved={answer.lists.saved}
    />
  )
}

/** Where focus goes after the lists change (contracts/ui.md section 3). */
type FocusTarget =
  | { list: 'started' | 'saved'; at: number | 'heading' }
  | { list: 'started' | 'saved'; slug: string }

/**
 * The two lists, which the person can take books off (023). They are state, seeded from the read,
 * so a removal changes what is drawn without a second request (R11).
 *
 * A card leaves only when the server has answered (R8), and focus then goes to the «Прибрати» now
 * at the same place, else the one before it, else the section's heading, in a layout effect so it
 * is there when the card is gone. An undo from anywhere comes back as an event of the removals
 * provider and the card returns to where the list's own order puts it (newest first, as the server
 * returns it), so it lands right even when the page was left and opened again meanwhile.
 */
function Sections({
  initialStarted,
  initialSaved,
}: {
  initialStarted: readonly ListeningPositionEntry[]
  initialSaved: readonly SavedBook[]
}) {
  const removals = useRemovals()
  const [started, setStarted] = useState(initialStarted)
  const [saved, setSaved] = useState(initialSaved)
  const startedSection = useRef<HTMLElement>(null)
  const savedSection = useRef<HTMLElement>(null)
  const startedHeading = useRef<HTMLHeadingElement>(null)
  const savedHeading = useRef<HTMLHeadingElement>(null)
  // The lists as last set, for the answers that land between renders: it is written together
  // with the state, so two answers in one tick each start from the other's result.
  const latest = useRef({ started: initialStarted, saved: initialSaved })
  const focus = useRef<FocusTarget | null>(null)

  function show(next: { started: readonly ListeningPositionEntry[]; saved: readonly SavedBook[] }) {
    latest.current = next
    setStarted(next.started)
    setSaved(next.saved)
  }

  useLayoutEffect(() => {
    const target = focus.current

    if (target === null) {
      return
    }

    focus.current = null

    const saving = target.list === 'saved'
    const buttons = [
      ...((saving ? savedSection : startedSection).current?.querySelectorAll<HTMLElement>(
        '.book-card__remove',
      ) ?? []),
    ]
    const heading = (saving ? savedHeading : startedHeading).current
    const at =
      'slug' in target
        ? (saving ? saved : started).findIndex((item) => item.book.slug === target.slug)
        : target.at

    // Out of the toast first, or Sonner hands focus back over this one (R9).
    leaveToast()

    if (at === 'heading') {
      heading?.focus()
    } else {
      buttons[at]?.focus()
    }
  }, [started, saved])

  useEffect(
    () =>
      removals.onRestored((restored) => {
        const slug = restored.entry.book.slug

        if (restored.list === 'saved') {
          if (latest.current.saved.some((item) => item.book.slug === slug)) {
            return
          }

          focus.current = { list: 'saved', slug }
          show({
            ...latest.current,
            saved: insertNewestFirst(latest.current.saved, restored.entry, (item) => item.savedAt),
          })
        } else {
          if (latest.current.started.some((item) => item.book.slug === slug)) {
            return
          }

          focus.current = { list: 'started', slug }
          show({
            ...latest.current,
            started: insertNewestFirst(
              latest.current.started,
              restored.entry,
              (item) => item.position.updatedAt,
            ),
          })
        }
      }),
    [removals],
  )

  /** Takes one card off after the server has said so, and says where focus goes. */
  async function remove(target: RemovalTarget) {
    const outcome = await removals.remove(target)

    if (outcome !== 'removed') {
      // The card never moved, and neither did focus.
      return
    }

    const slug = target.entry.book.slug
    const list = target.list === 'saved' ? latest.current.saved : latest.current.started
    const index = list.findIndex((item) => item.book.slug === slug)

    if (index < 0) {
      return
    }

    const left = list.length - 1

    focus.current = { list: target.list, at: left === 0 ? 'heading' : Math.min(index, left - 1) }

    if (target.list === 'saved') {
      show({
        ...latest.current,
        saved: latest.current.saved.filter((item) => item.book.slug !== slug),
      })
    } else {
      show({
        ...latest.current,
        started: latest.current.started.filter((item) => item.book.slug !== slug),
      })
    }
  }

  return (
    <div className="arrives">
      {/* Plain sections with no name, so they add no landmarks; their headings
          are how a screen reader moves between them. */}
      <section className="library__section" ref={startedSection}>
        <h2 className="library__heading" ref={startedHeading} tabIndex={-1}>
          Продовжити слухати
        </h2>
        {started.length === 0 ? (
          <Nothing>Ви ще не почали слухати жодної книжки.</Nothing>
        ) : (
          <ContinueListening
            entries={started}
            headingLevel={3}
            onRemove={(entry) => remove({ list: 'started', entry })}
          />
        )}
      </section>

      <section className="library__section" ref={savedSection}>
        <h2 className="library__heading" ref={savedHeading} tabIndex={-1}>
          Збережені
        </h2>
        {saved.length === 0 ? (
          <Nothing>
            Ви ще не зберегли жодної книжки. Натисніть «Зберегти» на сторінці книжки, і вона
            з’явиться тут.
          </Nothing>
        ) : (
          <BookList
            books={saved.map((item) => item.book)}
            headingLevel={3}
            cardClassName="book-card--removable"
            renderExtra={(book) => {
              const entry = saved.find((item) => item.book.slug === book.slug)

              return entry === undefined ? null : (
                <RemoveButton
                  title={book.title}
                  list="saved"
                  onRemove={() => remove({ list: 'saved', entry })}
                />
              )
            }}
          />
        )}
      </section>
    </div>
  )
}

function Nothing({ children }: { children: string }) {
  return (
    <StatePanel
      mark="empty"
      title="Поки порожньо"
      titleLevel={3}
      actions={
        <Link className="account-secondary" to="/books">
          Перейти до каталогу
        </Link>
      }
    >
      <p>{children}</p>
    </StatePanel>
  )
}
