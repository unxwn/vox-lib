import { useState } from 'react'
import { Link } from 'react-router'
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
  const [email, setEmail] = useState('')
  const action = usePendingAction()
  const [sent, setSent] = useState(false)
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [failure, setFailure] = useState<string>()

  const done = useFocusOnChange<HTMLHeadingElement>(sent)

  async function submit(event: React.FormEvent) {
    event.preventDefault()

    const result = await action.run(async () => {
      setErrors({})
      setFailure(undefined)

      return sendAccountRequest('/api/account/recovery-requests', 'POST', { email })
    })

    if (result === undefined) {
      return
    }

    if (result.ok) {
      setSent(true)
      return
    }

    if (result.reason === 'invalid') {
      setErrors(result.errors)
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
      <div className="account">
        <h1 className="account__heading" ref={done} tabIndex={-1}>
          Перевірте свою пошту
        </h1>
        <StatusRegion tone="status">
          <p>
            Якщо для адреси {email} є обліковий запис, ми надіслали лист із посиланням для
            встановлення нового пароля. Посилання дійсне 24 години й спрацює один раз.
          </p>
        </StatusRegion>
        <div className="account__links">
          <Link to="/sign-in">Повернутися до входу</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="account">
      <h1 className="account__heading">Відновлення доступу</h1>

      <p className="account__intro">
        Вкажіть адресу електронної пошти вашого облікового запису. Ми надішлемо посилання, за яким
        можна встановити новий пароль.
      </p>

      <form className="account__form" onSubmit={submit} noValidate>
        <FormField
          label="Адреса електронної пошти"
          type="email"
          name="email"
          value={email}
          onChange={setEmail}
          autoComplete="username"
          maxLength={254}
          error={errors.email?.[0]}
          autoFocus
        />

        <div className="account__actions">
          <PendingButton
            type="submit"
            pending={action.pending}
            shown={action.shown}
            pendingLabel="Надсилаємо…"
          >
            Надіслати посилання
          </PendingButton>
        </div>
      </form>

      <StatusRegion tone={failure === undefined ? 'status' : 'alert'}>
        {action.shown && <p className="visually-hidden">Надсилаємо…</p>}
        {failure !== undefined && <p>{failure}</p>}
      </StatusRegion>

      <div className="account__links">
        <Link to="/sign-in">Згадали пароль? Увійти</Link>
      </div>
    </div>
  )
}
