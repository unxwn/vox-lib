import { useId, useState, type Ref } from 'react'
import { Link } from 'react-router'
import type { BookDetail } from '../api/catalogue'
import { readSession, useSession } from '../account/useSession'
import { usePlayer } from '../player/usePlayer'

type ListenControlProps = {
  book: BookDetail
  /** The area's first button, for the book page to focus on arriving from sign-in. */
  buttonRef?: Ref<HTMLButtonElement>
}

/**
 * The book page's listening area: contracts/player.md section 1, without the
 * offer to continue (User Story 3).
 *
 * **The first button is one element in every state.** Only its name,
 * `aria-expanded` and `aria-controls` change, so a focused button that turns
 * from «Слухати» into «Пауза», or from the disclosure into «Слухати» when the
 * session resolves, keeps focus. Rendering a different button per state would
 * drop focus to the body each time.
 *
 * Nothing here takes focus on its own; the book page does that once, on
 * arriving from sign-in.
 */
export function ListenControl({ book, buttonRef }: ListenControlProps) {
  const { session } = useSession()
  const player = usePlayer()
  const [open, setOpen] = useState(false)
  const explanationId = useId()

  // FR-007: no control at all, for anyone. Not a disabled one either, which
  // would invite a listener to hunt for a way to enable it.
  if (!book.hasRecording) {
    return <p className="listen listen--absent">Аудіо для цієї книжки ще немає.</p>
  }

  const loadedHere = player.state.book?.slug === book.slug
  const signedIn = session.state === 'signedIn'

  // An unknown session is treated as anonymous until it resolves (scenario 7).
  const name = loadedHere ? (player.state.playing ? 'Пауза' : 'Відтворити') : 'Слухати'

  async function activate() {
    if (loadedHere) {
      player.toggle()
      return
    }

    if (signedIn) {
      player.unlock()
      player.start(book, book.chapters[0].position)
      return
    }

    // While the session is unknown, wait for it and act on the answer. Never
    // fetch audio for somebody who turns out to be anonymous. The unlock comes
    // first, inside the gesture: after the await it would be too late to count.
    if (session.state === 'loading') {
      player.unlock()

      if ((await readSession()).state === 'signedIn') {
        player.start(book, book.chapters[0].position)
        return
      }
    }

    setOpen((previous) => !previous)
  }

  const disclosure = !signedIn && !loadedHere

  return (
    <div className="listen">
      <button
        key="listen"
        ref={buttonRef}
        type="button"
        className="listen__button"
        aria-expanded={disclosure ? open : undefined}
        aria-controls={disclosure ? explanationId : undefined}
        onClick={() => void activate()}
      >
        {/* Decorative: the name is the text beside it. */}
        <svg className="listen__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            fill="currentColor"
            d={name === 'Пауза' ? 'M6 5h4v14H6zm8 0h4v14h-4z' : 'M8 5v14l11-7z'}
          />
        </svg>
        {name}
      </button>

      {/* Directly after the button, so the next Tab reaches its links (FR-008). */}
      <div id={explanationId} className="listen__explanation" hidden={!disclosure || !open}>
        <p>Щоб слухати, увійдіть або створіть обліковий запис.</p>
        <p className="listen__links">
          <Link to={`/sign-in?returnTo=/books/${book.slug}`}>Увійти</Link>
          <Link to="/register">Створити обліковий запис</Link>
        </p>
      </div>
    </div>
  )
}
