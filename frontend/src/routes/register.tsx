import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AccountScreen } from '../account/AccountScreen'
import { FormMessage } from '../account/FormMessage'
import { Outcome } from '../account/Outcome'
import { PasswordRule } from '../account/PasswordRule'
import { useAccountFields } from '../account/useAccountFields'
import { useSession } from '../account/useSession'
import { FormField } from '../components/FormField'
import { ClockIcon, NoteIcon, PlayIcon } from '../components/icons'
import { StatusRegion } from '../components/StatusRegion'
import { PendingButton, usePendingAction } from '../loading/PendingButton'
import { sendAccountRequest, type AccountResult } from '../api/account'
import { usePasswordPolicy } from '../account/usePasswordPolicy'
import { useFocusOnChange } from '../account/useFocusOnChange'
import { SITE_NAME } from '../brand'
import '../styles/account.css'

export function meta() {
  return [
    { title: `Створити обліковий запис · ${SITE_NAME}` },
    // FR-028. The page is also absent from the prerender list, so no document
    // for it is ever emitted; this covers a crawler that reaches it through the
    // single-page fallback.
    { name: 'robots', content: 'noindex, nofollow' },
  ]
}

type Phase = 'editing' | 'sent'

/** What an account gives, beside the form from 64em and after it below (021 contracts/ui.md §5). */
function Benefits() {
  return (
    <aside className="account-screen__aside" aria-labelledby="register-benefits">
      <h2 id="register-benefits">Що дає обліковий запис</h2>
      <ul>
        <li>
          <PlayIcon size={20} />
          Слухати будь-яку книжку з каталогу.
        </li>
        <li>
          <ClockIcon size={20} />
          Продовжувати з того самого місця на телефоні й комп’ютері.
        </li>
        <li>
          <NoteIcon size={20} />
          Записувати нотатки до моментів і бачити історію прослуховування.
        </li>
      </ul>
    </aside>
  )
}

export default function RegisterRoute() {
  const policy = usePasswordPolicy()
  const { session } = useSession()
  const [parameters] = useSearchParams()
  const fields = useAccountFields({ minimumLength: policy?.minimumLength })
  const { email, password } = fields

  const [phase, setPhase] = useState<Phase>('editing')
  const [failure, setFailure] = useState<string>()
  const [resent, setResent] = useState(false)
  const action = usePendingAction()
  const resend = usePendingAction()
  const [showForm, setShowForm] = useState(false)
  const formEmail = useRef<HTMLInputElement | HTMLTextAreaElement>(null)

  const done = useFocusOnChange<HTMLHeadingElement>(phase === 'sent')
  const returnTo = parameters.get('returnTo')
  const carried = returnTo === null ? '' : `?returnTo=${encodeURIComponent(returnTo)}`

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    // FR-005: hidden again at the start of every submit, one the page refuses included.
    fields.hide()

    if (!fields.validate()) {
      return
    }

    const result: AccountResult<void> | undefined = await action.run(async () => {
      fields.clearErrors()
      setFailure(undefined)

      return sendAccountRequest('/api/account/registrations', 'POST', { email, password })
    })

    if (result === undefined) {
      return
    }

    if (result.ok) {
      setPhase('sent')
      return
    }

    if (result.reason === 'invalid') {
      fields.rejected(result.errors)
      return
    }

    setFailure(
      result.reason === 'tooManyAttempts'
        ? result.detail
        : 'Не вдалося зв’язатися із сервером. Перевірте з’єднання та спробуйте ще раз.',
    )
  }

  async function resendLetter() {
    const sent = await resend.run(() =>
      sendAccountRequest('/api/account/confirmation-requests', 'POST', { email }),
    )

    if (sent !== undefined) {
      setResent(true)
    }
  }

  // 021 R5: the form shows while the session is read, and the outcome replaces it
  // only if the read says so before anything was typed.
  if (
    session.state === 'signedIn' &&
    !showForm &&
    phase === 'editing' &&
    email === '' &&
    password === ''
  ) {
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

  // The success state replaces the form entirely. Leaving the form on the page
  // invites a second submission, and the person has nothing left to do here:
  // the next step is in their inbox.
  if (phase === 'sent') {
    return (
      <AccountScreen>
        <Outcome
          mark="mail"
          heading="Перевірте пошту"
          headingRef={done}
          primary={
            <Link className="account-primary" to="/sign-in">
              Перейти до входу
            </Link>
          }
        >
          <StatusRegion tone="status">
            <p>
              Ми надіслали лист на <strong>{email}</strong>.
            </p>
            <p>
              Натисніть у ньому «Підтвердити адресу». Посилання діє 24 години й спрацює один раз.
            </p>
          </StatusRegion>
        </Outcome>

        {/*
          Delivery is outside this system's control and confirmation is on the
          critical path, so every flow that waits on a message offers another
          one. Without this, a message lost to a spam filter or to an outage
          leaves a person with an account they can never use.
        */}
        <div className="account-screen__after account-screen__after--help">
          <h2>Лист не надійшов?</h2>
          <p>Перевірте теку «Спам» або «Промоакції».</p>
          {resent ? (
            <StatusRegion tone="status">
              <p>Ми надіслали лист ще раз.</p>
            </StatusRegion>
          ) : (
            <PendingButton
              type="button"
              className="account-secondary"
              pending={resend.pending}
              shown={resend.shown}
              pendingLabel="Надсилаємо…"
              onClick={resendLetter}
            >
              Надіслати ще раз
            </PendingButton>
          )}
          <button
            type="button"
            className="account-screen__change"
            onClick={() => {
              // Back to the form with the address kept and the password empty.
              fields.clearPassword()
              fields.clearAll()
              setResent(false)
              setPhase('editing')
              window.setTimeout(() => formEmail.current?.focus())
            }}
          >
            Змінити адресу
          </button>
        </div>
      </AccountScreen>
    )
  }

  return (
    <AccountScreen
      heading="Створити обліковий запис"
      intro="Обліковий запис потрібен, щоб слухати. Каталог відкритий для всіх і без нього."
      after={
        <>
          <p>Уже маєте обліковий запис?</p>
          <Link className="account-secondary" to={`/sign-in${carried}`}>
            Увійти
          </Link>
        </>
      }
      aside={<Benefits />}
    >
      <form className="account__form" onSubmit={submit} noValidate>
        <FormMessage>{failure}</FormMessage>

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
          onBlur={fields.leavePassword}
          autoComplete="new-password"
          maxLength={256}
          error={fields.errors.password}
          inputRef={fields.passwordRef}
          reveal
          revealed={fields.revealed}
          onReveal={fields.setRevealed}
          // Stated before the form is submitted, not only after a failure.
          // FR-002; 021 draws it as a checklist.
          rule={
            policy === undefined ? undefined : <PasswordRule policy={policy} value={password} />
          }
          hint={policy === undefined ? 'Пароль має бути достатньо довгим.' : undefined}
        />

        <div className="account__actions">
          <PendingButton
            type="submit"
            className="account-primary"
            pending={action.pending}
            shown={action.shown}
            pendingLabel="Створюємо обліковий запис…"
          >
            Створити обліковий запис
          </PendingButton>
        </div>
      </form>

      <StatusRegion tone="status">
        {action.shown && <p className="visually-hidden">Створюємо обліковий запис…</p>}
      </StatusRegion>
    </AccountScreen>
  )
}
