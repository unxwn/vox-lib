import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useSession } from '../account/useSession'
import { usePlayer } from '../player/usePlayer'
import { useHistoryActions } from './HistoryProvider'
import { HISTORY_CLEAR } from './messages'

/**
 * «Очистити історію цієї книжки», with its question in place (012
 * contracts/ui.md section 2 "Clearing"), for the player's tab and the book
 * page's section alike. The button is replaced by a group that asks once, and
 * focus goes to «Скасувати», the way a note's removal asks. Escape and
 * «Скасувати» put it back and give focus back to the button. A failure stays in
 * the group, spoken as an alert. Success is the caller's: `onCleared` runs once
 * the list is empty, and the caller decides where focus goes, because what it
 * is on has gone with the list.
 */
export function ClearHistory({ slug, onCleared }: { slug: string; onCleared: () => void }) {
  const { session } = useSession()
  const { clear } = useHistoryActions()
  const { announce } = usePlayer()
  const [asking, setAsking] = useState(false)
  const [problem, setProblem] = useState('')
  const button = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const was = useRef(false)
  const busy = useRef(false)

  // Moves focus once the control it goes to is on the page.
  useEffect(() => {
    if (asking) {
      cancel.current?.focus()
    } else if (was.current) {
      button.current?.focus()
    }

    was.current = asking
  }, [asking])

  function close() {
    setAsking(false)
    setProblem('')
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      // Not the expanded player's own Escape, which would collapse it.
      event.preventDefault()
      event.stopPropagation()
      close()
    }
  }

  async function confirm() {
    if (busy.current || session.state !== 'signedIn') {
      return
    }

    busy.current = true

    const result = await clear(slug, session.email)

    busy.current = false

    if (result === 'done') {
      announce(HISTORY_CLEAR.done)
      onCleared()
      return
    }

    setProblem(result === 'signedOut' ? HISTORY_CLEAR.signedOut : HISTORY_CLEAR.failed)
    cancel.current?.focus()
  }

  if (!asking) {
    return (
      <button
        ref={button}
        type="button"
        className="sheet__button history-clear"
        onClick={() => setAsking(true)}
      >
        {HISTORY_CLEAR.button}
      </button>
    )
  }

  return (
    <div
      className="note__confirm history-clear"
      role="group"
      aria-label={HISTORY_CLEAR.groupName}
      onKeyDown={onKeyDown}
    >
      <p className="note__question">{HISTORY_CLEAR.question}</p>
      <div className="note__actions">
        <button type="button" className="sheet__button sheet__button--danger" onClick={confirm}>
          {HISTORY_CLEAR.confirm}
        </button>
        <button ref={cancel} type="button" className="sheet__button" onClick={close}>
          {HISTORY_CLEAR.cancel}
        </button>
      </div>
      <p className="note-problem" role="alert">
        {problem}
      </p>
    </div>
  )
}
