import { useRef, useState, type FocusEvent } from 'react'
import { checkAddress, passwordShortBy, symbolsWord } from './fieldChecks'

/**
 * A field left for the submit button is not checked on the way: its reason would push
 * the button down between the press and the release, and the click would be lost. The
 * submit checks everything itself.
 */
function towardsSubmit(event?: FocusEvent): boolean {
  const next = event?.relatedTarget

  return next instanceof HTMLButtonElement && next.type === 'submit'
}

type Fields = 'email' | 'password'
type Errors = Partial<Record<Fields, string>>

/**
 * The address and password of an account form, with the checks 021 R3 asks for:
 * a field is checked when it is left (if it is not empty), once it shows a reason
 * it is checked on every change and the reason goes the moment it passes, and a
 * submit checks everything, names every reason and focuses the first rejected
 * field without sending anything. The API's own sentences still win when it
 * answers `invalid`.
 *
 * `withEmail` and `withPassword` say which of the two the form has (recovery asks for
 * an address only, a new password for a password only). `minimumLength` switches on the password's length check, which belongs to the
 * screens that choose a password (registration, a new password) and never to the
 * one that types an existing one.
 */
export function useAccountFields({
  minimumLength,
  withEmail = true,
  withPassword = true,
}: { minimumLength?: number; withEmail?: boolean; withPassword?: boolean } = {}) {
  const [email, setEmailValue] = useState('')
  const [password, setPasswordValue] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [revealed, setRevealed] = useState(false)
  const emailRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null)
  const passwordRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null)

  function shortReason(value: string): string | undefined {
    const short = minimumLength === undefined ? 0 : passwordShortBy(value, minimumLength)

    return short > 0 ? `Пароль закороткий: потрібно ще ${symbolsWord(short)}.` : undefined
  }

  function setField(field: Fields, error: string | undefined) {
    setErrors((held) => ({ ...held, [field]: error }))
  }

  function setEmail(value: string) {
    setEmailValue(value)

    if (errors.email !== undefined) {
      setField('email', checkAddress(value))
    }
  }

  function setPassword(value: string) {
    setPasswordValue(value)

    if (errors.password !== undefined) {
      setField('password', shortReason(value))
    }
  }

  function focusFirst(found: Errors) {
    if (found.email !== undefined) {
      emailRef.current?.focus()
    } else if (found.password !== undefined) {
      passwordRef.current?.focus()
    }
  }

  return {
    email,
    password,
    errors,
    revealed,
    setRevealed,
    setEmail,
    setPassword,
    emailRef,
    passwordRef,
    leaveEmail(event?: FocusEvent) {
      if (email !== '' && !towardsSubmit(event)) {
        setField('email', checkAddress(email))
      }
    },
    leavePassword(event?: FocusEvent) {
      if (password !== '' && !towardsSubmit(event)) {
        setField('password', shortReason(password))
      }
    },
    /** Checks every field the way a submit does; false means nothing may be sent. */
    validate(): boolean {
      const found: Errors = {}

      if (withEmail) {
        found.email =
          email.trim() === '' ? 'Вкажіть адресу електронної пошти.' : checkAddress(email)
      }

      if (withPassword) {
        found.password = password === '' ? 'Вкажіть пароль.' : shortReason(password)
      }

      setErrors(found)
      focusFirst(found)

      return found.email === undefined && found.password === undefined
    },
    /** The API's own sentences, which win over the page's. */
    rejected(fromServer: Record<string, string[]>) {
      const found: Errors = { email: fromServer.email?.[0], password: fromServer.password?.[0] }

      setErrors(found)
      focusFirst(found)
    },
    clearErrors() {
      setErrors({})
    },
    /** Hides the password again and forgets what it was: after a refusal, and at the start of a submit. */
    hide() {
      setRevealed(false)
    },
    clearPassword() {
      setPasswordValue('')
    },
    clearAll() {
      setErrors({})
      setRevealed(false)
    },
  }
}
