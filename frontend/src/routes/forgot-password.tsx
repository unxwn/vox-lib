import { useState } from 'react'
import { Link } from 'react-router'
import { AccountScreen } from '../account/AccountScreen'
import { FormMessage } from '../account/FormMessage'
import { Outcome } from '../account/Outcome'
import { useAccountFields } from '../account/useAccountFields'
import { FormField } from '../components/FormField'
import { StatusRegion } from '../components/StatusRegion'
import { PendingButton, usePendingAction } from '../loading/PendingButton'
import { sendAccountRequest } from '../api/account'
import { useFocusOnChange } from '../account/useFocusOnChange'
import { SITE_NAME } from '../brand'
import '../styles/account.css'

export function meta() {
  return [
    { title: `Відновлення доступу · ${SITE_NAME}` },
    { name: 'robots', content: 'noindex, nofollow' },
  ]
}

/**
 * Asking for a way back in.
 *
 * The answer is the same whether or not the address has an account, and the
 * wording says so plainly rather than implying that a message is definitely on
 * its way. Anything more specific here would tell whoever typed the address
 * whether it is registered.
 */
export default function ForgotPasswordRoute() {
  const fields = useAccountFields({ withPassword: false })
  const { email } = fields
  const action = usePendingAction()
  const resend = usePendingAction()
  const [sent, setSent] = useState(false)
  const [resent, setResent] = useState(false)
  const [resendFailure, setResendFailure] = useState<string | undefined>(undefined)
  const [failure, setFailure] = useState<string>()

  const done = useFocusOnChange<HTMLHeadingElement>(sent)

  async function ask() {
    return sendAccountRequest('/api/account/recovery-requests', 'POST', { email })
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()

    if (!fields.validate()) {
      return
    }

    const result = await action.run(async () => {
      fields.clearErrors()
      setFailure(undefined)

      return ask()
    })

    if (result === undefined) {
      return
    }

    if (result.ok) {
      setSent(true)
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

  if (sent) {
    return (
      <AccountScreen>
        <Outcome
          mark="mail"
          heading="Перевірте пошту"
          headingRef={done}
          primary={
            <Link className="account-primary" to="/sign-in">
              Повернутися до входу
            </Link>
          }
          secondary={
            resent ? undefined : (
              <PendingButton
                type="button"
                className="account-secondary"
                pending={resend.pending}
                shown={resend.shown}
                pendingLabel="Надсилаємо…"
                onClick={async () => {
                  setResendFailure(undefined)

                  const again = await resend.run(ask)

                  if (again?.ok) {
                    setResent(true)
                  } else if (again !== undefined) {
                    setResendFailure(
                      again.reason === 'tooManyAttempts'
                        ? again.detail
                        : 'Не вдалося надіслати лист ще раз. Перевірте з’єднання та спробуйте ще раз.',
                    )
                  }
                }}
              >
                Надіслати ще раз
              </PendingButton>
            )
          }
        >
          <StatusRegion tone="status">
            <p>
              Якщо для адреси <strong>{email}</strong> є обліковий запис, ми надіслали лист із
              посиланням для нового пароля. Посилання діє 24 години й спрацює один раз.
            </p>
            {resent && <p>Ми надіслали лист ще раз.</p>}
          </StatusRegion>
          <StatusRegion tone="alert">
            {resendFailure !== undefined && <p>{resendFailure}</p>}
          </StatusRegion>
        </Outcome>
      </AccountScreen>
    )
  }

  return (
    <AccountScreen
      heading="Відновлення доступу"
      intro="Вкажіть адресу свого облікового запису, і ми надішлемо посилання для нового пароля."
      after={
        <>
          <p>Згадали пароль?</p>
          <Link className="account-secondary" to="/sign-in">
            Увійти
          </Link>
        </>
      }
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
          inputRef={fields.emailRef}
          autoFocus
        />

        <div className="account__actions">
          <PendingButton
            type="submit"
            className="account-primary"
            pending={action.pending}
            shown={action.shown}
            pendingLabel="Надсилаємо…"
          >
            Надіслати посилання
          </PendingButton>
        </div>
      </form>

      <StatusRegion tone="status">
        {action.shown && <p className="visually-hidden">Надсилаємо…</p>}
      </StatusRegion>
    </AccountScreen>
  )
}
