import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { FormField } from '../components/FormField'
import { StatusRegion } from '../components/StatusRegion'
import { PendingButton, usePendingAction } from '../loading/PendingButton'
import { sendAccountRequest } from '../api/account'
import { describePolicy, usePasswordPolicy } from '../account/usePasswordPolicy'
import { useFocusOnChange } from '../account/useFocusOnChange'
import { SITE_NAME } from '../brand'
import '../styles/account.css'

export function meta() {
  return [
    { title: `Новий пароль · ${SITE_NAME}` },
    { name: 'robots', content: 'noindex, nofollow' },
  ]
}

type Phase = 'editing' | 'done' | 'expired'

/**
 * The screen the recovery link points at.
 *
 * The requirements are stated here before the form is submitted, exactly as they
 * are when registering. This is the one place a person is choosing a password
 * under pressure, having already lost access once, so learning the rule only
 * after being refused is the worst possible moment for it.
 */
export default function ResetPasswordRoute() {
  const [parameters] = useSearchParams()
  const policy = usePasswordPolicy()

  const [password, setPassword] = useState('')
  const [phase, setPhase] = useState<Phase>('editing')
  const action = usePendingAction()
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [failure, setFailure] = useState<string>()

  const accountId = parameters.get('account') ?? ''
  const token = parameters.get('token') ?? ''

  const heading = useFocusOnChange<HTMLHeadingElement>(phase === 'done' || phase === 'expired')

  async function submit(event: React.FormEvent) {
    event.preventDefault()

    const result = await action.run(async () => {
      setErrors({})
      setFailure(undefined)

      return sendAccountRequest('/api/account/recoveries', 'POST', {
        accountId,
        token,
        password,
      })
    })

    if (result === undefined) {
      return
    }

    if (result.ok) {
      setPhase('done')
      return
    }

    if (result.reason === 'linkExpired') {
      setPhase('expired')
      return
    }

    if (result.reason === 'invalid') {
      setErrors(result.errors)
      return
    }

    setFailure('Не вдалося зв’язатися із сервером. Перевірте з’єднання та спробуйте ще раз.')
  }

  if (phase === 'done') {
    return (
      <div className="account">
        <h1 className="account__heading" ref={heading} tabIndex={-1}>
          Пароль змінено
        </h1>
        <StatusRegion tone="status">
          <p>
            Тепер можна увійти з новим паролем. Усі сеанси, відкриті раніше на інших пристроях,
            завершено.
          </p>
        </StatusRegion>
        <div className="account__links">
          <Link to="/sign-in">Увійти</Link>
        </div>
      </div>
    )
  }

  if (phase === 'expired') {
    return (
      <div className="account">
        <h1 className="account__heading" ref={heading} tabIndex={-1}>
          Посилання більше не дійсне
        </h1>
        <StatusRegion tone="alert">
          <p>Термін дії посилання минув або його вже було використано. Попросіть нове посилання.</p>
        </StatusRegion>
        <div className="account__links">
          <Link to="/forgot-password">Надіслати нове посилання</Link>
        </div>
      </div>
    )
  }

  return (
    <div className="account">
      <h1 className="account__heading">Новий пароль</h1>

      <form className="account__form" onSubmit={submit} noValidate>
        <FormField
          label="Новий пароль"
          type="password"
          name="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          maxLength={256}
          error={errors.password?.[0]}
          hint={describePolicy(policy)}
          autoFocus
        />

        <div className="account__actions">
          <PendingButton
            type="submit"
            pending={action.pending}
            shown={action.shown}
            pendingLabel="Зберігаємо новий пароль…"
          >
            Встановити пароль
          </PendingButton>
        </div>
      </form>

      <StatusRegion tone={failure === undefined ? 'status' : 'alert'}>
        {action.shown && <p className="visually-hidden">Зберігаємо новий пароль…</p>}
        {failure !== undefined && <p>{failure}</p>}
      </StatusRegion>
    </div>
  )
}
