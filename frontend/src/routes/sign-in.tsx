import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AccountScreen } from '../account/AccountScreen'
import { FormMessage } from '../account/FormMessage'
import { Outcome } from '../account/Outcome'
import { useAccountFields } from '../account/useAccountFields'
import { FormField } from '../components/FormField'
import { StatusRegion } from '../components/StatusRegion'
import { sendAccountRequest, signIn } from '../api/account'
import { useSession } from '../account/useSession'
import { PendingButton, usePendingAction } from '../loading/PendingButton'
import { SITE_NAME } from '../brand'
import '../styles/account.css'

export function meta() {
  return [{ title: `Вхід · ${SITE_NAME}` }, { name: 'robots', content: 'noindex, nofollow' }]
}

type Failure =
  | { kind: 'message'; text: string }
  /** The password was right but the address is unconfirmed, so offer another message. */
  | { kind: 'notConfirmed'; text: string }
  /** The browser accepted the sign-in and then discarded the session. */
  | { kind: 'sessionNotKept' }

/**
 * Where to go after signing in: `returnTo` when it is a path on this site, and
 * the front page otherwise. One leading slash, not two, and no backslash, which
 * is the whole defence against sending the person to another site (research
 * R17).
 */
function returnPath(returnTo: string | null): string {
  return returnTo !== null &&
    returnTo.startsWith('/') &&
    !returnTo.startsWith('//') &&
    !returnTo.includes('\\')
    ? returnTo
    : '/'
}

export default function SignInRoute() {
  const navigate = useNavigate()
  const [parameters] = useSearchParams()
  const { session, refresh } = useSession()

  const fields = useAccountFields()
  const { email, password } = fields
  const action = usePendingAction()
  const resend = usePendingAction()
  const [failure, setFailure] = useState<Failure>()
  const [resent, setResent] = useState(false)
  // «Увійти з іншою адресою»: the person asked for the form although somebody is signed in.
  const [showForm, setShowForm] = useState(false)
  const formEmail = useRef<HTMLInputElement | HTMLTextAreaElement>(null)

  const returnTo = parameters.get('returnTo')
  const context =
    parameters.get('reason') === 'expired'
      ? 'Сеанс завершився. Увійдіть знову, щоб продовжити.'
      : returnPath(returnTo) !== '/'
        ? 'Увійдіть, щоб продовжити.'
        : 'Увійдіть, щоб слухати аудіокниги й продовжувати з того місця, де зупинилися.'
  const carried = returnPath(returnTo) === '/' ? '' : `?returnTo=${encodeURIComponent(returnTo!)}`

  // 021 R5: while the session is being read the form shows, so a visitor who is
  // not signed in never sees the outcome flash; and the outcome replaces the form
  // only if the read says so before anything was typed.
  const alreadySignedIn =
    session.state === 'signedIn' && !showForm && email === '' && password === ''

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    // FR-005: hidden again at the start of every submit, one the page refuses included.
    fields.hide()

    if (!fields.validate()) {
      return
    }

    // What follows the request is done once the button is released, not before (020 R10).
    const answer = await action.run(async () => {
      fields.clearErrors()
      setFailure(undefined)
      setResent(false)

      const result = await signIn(email, password)

      // refresh, not read: see below. Done inside the wait so the button holds until the
      // banner knows who is signed in.
      return { result, session: result.ok ? await refresh() : undefined }
    })

    if (answer === undefined) {
      return
    }

    const { result, session: next } = answer

    if (result.ok) {
      // FR-019. The API said yes and set the cookie; if reading the session back
      // shows nobody, this browser is discarding it. Private browsing and
      // blocked site data both look like this, and the alternative is returning
      // the person silently to a form they just filled in correctly, which is
      // indistinguishable from a wrong password.
      // refresh, not read. The session is read once per page view and shared,
      // so a plain read returns the answer this page loaded with — which was
      // "anonymous", because signing in is what just changed it. That reports a
      // correct password as a browser refusing to keep the session. It also
      // updates the banner, which is the other thing that has to stop saying
      // "Увійти" the moment this succeeds.
      if (next?.state !== 'signedIn') {
        setFailure({ kind: 'sessionNotKept' })
        return
      }

      // Back where the person came from, with focus on the listening area
      // there (FR-009). Signing in never starts playback (FR-006).
      await navigate(returnPath(returnTo), { state: { focus: 'listen' } })
      return
    }

    switch (result.reason) {
      case 'invalid':
        fields.rejected(result.errors)
        return
      case 'notConfirmed':
        setFailure({ kind: 'notConfirmed', text: result.detail })
        return
      case 'notRecognised':
        // The password is emptied and the address kept, so the next try is a retype.
        fields.clearPassword()
        setFailure({ kind: 'message', text: result.detail })
        return
      case 'tooManyAttempts':
        setFailure({ kind: 'message', text: result.detail })
        return
      default:
        setFailure({
          kind: 'message',
          text: 'Не вдалося зв’язатися із сервером. Перевірте з’єднання та спробуйте ще раз.',
        })
    }
  }

  async function resendConfirmation() {
    const sent = await resend.run(() =>
      sendAccountRequest('/api/account/confirmation-requests', 'POST', { email }),
    )

    if (sent !== undefined) {
      setResent(true)
    }
  }

  if (alreadySignedIn) {
    return (
      <AccountScreen>
        <Outcome
          mark="info"
          heading="Ви вже увійшли"
          primary={
            <Link className="account-primary" to="/library">
              Моя бібліотека
            </Link>
          }
          secondary={
            <button
              type="button"
              className="account-secondary"
              onClick={() => {
                setShowForm(true)
                // The form mounts on this render; focus follows once it is there.
                window.setTimeout(() => formEmail.current?.focus())
              }}
            >
              Увійти з іншою адресою
            </button>
          }
        >
          <p>Ви увійшли як {session.email}.</p>
        </Outcome>
      </AccountScreen>
    )
  }

  const message =
    failure === undefined
      ? undefined
      : failure.kind === 'sessionNotKept'
        ? 'Вхід виконано, але цей браузер не зберігає сеанс. Найчастіше так буває в приватному вікні або коли заблоковано дані сайтів. Дозвольте зберігати дані для цього сайту або скористайтеся звичайним вікном.'
        : resent
          ? 'Ми надіслали новий лист із посиланням для підтвердження. Перевірте також теку «Спам».'
          : failure.text

  return (
    <AccountScreen
      heading="Вхід"
      intro={context}
      after={
        <>
          <p>Ще не маєте облікового запису?</p>
          <Link className="account-secondary" to={`/register${carried}`}>
            Створити обліковий запис
          </Link>
        </>
      }
    >
      <form className="account__form" onSubmit={submit} noValidate>
        {/* An alert in the document from the first render, drawn as a box only with a sentence in it. */}
        <FormMessage
          actions={
            failure?.kind === 'notConfirmed' && !resent ? (
              <PendingButton
                type="button"
                className="account-secondary"
                pending={resend.pending}
                shown={resend.shown}
                pendingLabel="Надсилаємо…"
                onClick={resendConfirmation}
              >
                Надіслати лист ще раз
              </PendingButton>
            ) : undefined
          }
        >
          {message}
        </FormMessage>

        <FormField
          label="Адреса електронної пошти"
          type="email"
          name="email"
          value={email}
          onChange={fields.setEmail}
          onBlur={fields.leaveEmail}
          autoComplete="username"
          maxLength={254}
          error={fields.errors.email}
          inputRef={(node) => {
            fields.emailRef.current = node
            formEmail.current = node
          }}
          autoFocus
        />

        <FormField
          label="Пароль"
          type="password"
          name="password"
          value={password}
          onChange={fields.setPassword}
          // current-password, not new-password: this tells a password manager to
          // offer what it already has rather than to generate something.
          autoComplete="current-password"
          maxLength={256}
          error={fields.errors.password}
          inputRef={fields.passwordRef}
          reveal
          revealed={fields.revealed}
          onReveal={fields.setRevealed}
        />

        <Link className="account-screen__forgot" to="/forgot-password">
          Забули пароль?
        </Link>

        <div className="account__actions">
          <PendingButton
            type="submit"
            className="account-primary"
            pending={action.pending}
            shown={action.shown}
            pendingLabel="Входимо…"
          >
            Увійти
          </PendingButton>
        </div>
      </form>

      {/* Progress is read out, not drawn: the button shows it (020). */}
      <StatusRegion tone="status">
        {action.shown && <p className="visually-hidden">Входимо…</p>}
        {resend.shown && <p className="visually-hidden">Надсилаємо…</p>}
      </StatusRegion>
    </AccountScreen>
  )
}
