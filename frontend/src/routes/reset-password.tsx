import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AccountScreen } from '../account/AccountScreen'
import { FormMessage } from '../account/FormMessage'
import { Outcome } from '../account/Outcome'
import { PasswordRule } from '../account/PasswordRule'
import { useAccountFields } from '../account/useAccountFields'
import { FormField } from '../components/FormField'
import { StatusRegion } from '../components/StatusRegion'
import { PendingButton, usePendingAction } from '../loading/PendingButton'
import { sendAccountRequest } from '../api/account'
import { usePasswordPolicy } from '../account/usePasswordPolicy'
import { useFocusOnChange } from '../account/useFocusOnChange'
import { SITE_NAME } from '../brand'
import '../styles/account.css'

export function meta() {
  return [
    { title: `Новий пароль · ${SITE_NAME}` },
    { name: 'robots', content: 'noindex, nofollow' },
  ]
}

type Phase = 'incomplete' | 'editing' | 'done' | 'expired'

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The screen the recovery link points at.
 *
 * The requirements are stated here before the form is submitted, exactly as they
 * are when registering. This is the one place a person is choosing a password
 * under pressure, having already lost access once, so learning the rule only
 * after being refused is the worst possible moment for it. A link that lost a part
 * is incomplete and asks the API nothing (021 R6).
 */
export default function ResetPasswordRoute() {
  const [parameters] = useSearchParams()
  const policy = usePasswordPolicy()
  const fields = useAccountFields({
    withEmail: false,
    minimumLength: policy?.minimumLength,
  })

  const accountId = parameters.get('account') ?? ''
  const token = parameters.get('token') ?? ''

  const [phase, setPhase] = useState<Phase>(
    GUID.test(accountId) && token !== '' ? 'editing' : 'incomplete',
  )
  const action = usePendingAction()
  const [failure, setFailure] = useState<string>()

  const heading = useFocusOnChange<HTMLHeadingElement>(phase === 'done' || phase === 'expired')

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    // FR-005: hidden again at the start of every submit, one the page refuses included.
    fields.hide()

    if (!fields.validate()) {
      return
    }

    const result = await action.run(async () => {
      fields.clearErrors()
      setFailure(undefined)

      return sendAccountRequest('/api/account/recoveries', 'POST', {
        accountId,
        token,
        password: fields.password,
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
      fields.rejected(result.errors)
      return
    }

    setFailure('Не вдалося зв’язатися із сервером. Перевірте з’єднання та спробуйте ще раз.')
  }

  if (phase === 'done') {
    return (
      <AccountScreen>
        <Outcome
          mark="success"
          heading="Пароль змінено"
          headingRef={heading}
          primary={
            <Link className="account-primary" to="/sign-in">
              Увійти
            </Link>
          }
        >
          <StatusRegion tone="status">
            <p>Тепер можна увійти з новим паролем. Усі сеанси на інших пристроях завершено.</p>
          </StatusRegion>
        </Outcome>
      </AccountScreen>
    )
  }

  if (phase === 'expired' || phase === 'incomplete') {
    return (
      <AccountScreen>
        <Outcome
          mark="problem"
          heading={phase === 'expired' ? 'Посилання більше не дійсне' : 'Посилання неповне'}
          headingRef={heading}
          primary={
            <Link className="account-primary" to="/forgot-password">
              Надіслати нове посилання
            </Link>
          }
        >
          <StatusRegion tone="alert">
            {phase === 'expired' ? (
              <p>Посилання діє 24 години й спрацьовує лише один раз. Попросіть нове посилання.</p>
            ) : (
              <p>
                Схоже, посилання скопіювалося не повністю. Відкрийте лист і натисніть кнопку в ньому
                ще раз або попросіть нове посилання.
              </p>
            )}
          </StatusRegion>
        </Outcome>
      </AccountScreen>
    )
  }

  return (
    <AccountScreen
      heading="Новий пароль"
      intro="Придумайте новий пароль для свого облікового запису."
    >
      <form className="account__form" onSubmit={submit} noValidate>
        <FormMessage>{failure}</FormMessage>

        <FormField
          label="Новий пароль"
          type="password"
          name="password"
          value={fields.password}
          onChange={fields.setPassword}
          onBlur={fields.leavePassword}
          autoComplete="new-password"
          maxLength={256}
          error={fields.errors.password}
          inputRef={fields.passwordRef}
          reveal
          revealed={fields.revealed}
          onReveal={fields.setRevealed}
          rule={
            policy === undefined ? undefined : (
              <PasswordRule policy={policy} value={fields.password} />
            )
          }
          hint={policy === undefined ? 'Пароль має бути достатньо довгим.' : undefined}
          autoFocus
        />

        <div className="account__actions">
          <PendingButton
            type="submit"
            className="account-primary"
            pending={action.pending}
            shown={action.shown}
            pendingLabel="Зберігаємо новий пароль…"
          >
            Встановити пароль
          </PendingButton>
        </div>
      </form>

      <StatusRegion tone="status">
        {action.shown && <p className="visually-hidden">Зберігаємо новий пароль…</p>}
      </StatusRegion>
    </AccountScreen>
  )
}
