import { useState, type RefObject } from 'react'
import { Link } from 'react-router'
import { WarningIcon } from '../components/icons'
import { SESSION_ENDED } from './messages'

/**
 * What a save says when the session has ended under it (013 contracts/ui.md
 * section 8): the text is still on this device, and the person has two ways
 * forward. Drawn above the field, in the note sheet and in a note's edit, and
 * focused when it appears, so a screen reader reads it where they are.
 *
 * «Увійти і зберегти» is a link to sign-in that returns to this book, where
 * the draft is restored (research R8); `onLeave` writes the draft and closes
 * the sheet or edit just before it is followed.
 *
 * «Скопіювати текст» writes the clipboard inside its own press and nothing
 * else on the site does (FR-014): a browser allows a page that only straight
 * after a press, and Safari refuses once a save has waited for the server, so
 * the owner's idea of copying by itself was not adopted. Nothing is awaited
 * before the write. Where it is refused, or there is no clipboard, the field is
 * focused with its text selected so the person can copy it themselves.
 */
export function SessionEnded({
  bookSlug,
  text,
  field,
  onLeave,
  messageRef,
}: {
  bookSlug: string
  text: string
  /** The note's field, which takes focus and a selection when copying is refused. */
  field: RefObject<HTMLTextAreaElement | null>
  onLeave: () => void
  messageRef: RefObject<HTMLDivElement | null>
}) {
  const [result, setResult] = useState<'' | 'copied' | 'refused'>('')

  function refused() {
    setResult('refused')
    field.current?.focus()
    field.current?.select()
  }

  function copy() {
    setResult('')

    if (navigator.clipboard === undefined) {
      refused()
      return
    }

    navigator.clipboard.writeText(text).then(() => setResult('copied'), refused)
  }

  return (
    <div className="session-ended">
      <div ref={messageRef} className="session-ended__message" role="alert" tabIndex={-1}>
        <WarningIcon size={20} className="session-ended__icon" />
        <p className="session-ended__text">
          {SESSION_ENDED.lost} {SESSION_ENDED.kept}
        </p>
      </div>

      <div className="session-ended__actions">
        <Link
          className="sheet__button sheet__button--primary"
          to={`/sign-in?returnTo=/books/${encodeURIComponent(bookSlug)}`}
          onClick={onLeave}
        >
          {SESSION_ENDED.signInAndSave}
        </Link>
        <button type="button" className="sheet__button" onClick={copy}>
          {SESSION_ENDED.copyText}
        </button>
      </div>

      <p className="session-ended__result" role="status">
        {result === 'copied'
          ? SESSION_ENDED.copied
          : result === 'refused'
            ? SESSION_ENDED.copyRefused
            : ''}
      </p>
    </div>
  )
}
