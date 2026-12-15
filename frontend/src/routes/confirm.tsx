import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AccountScreen } from '../account/AccountScreen'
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
    { title: `Підтвердження адреси · ${SITE_NAME}` },
    { name: 'robots', content: 'noindex, nofollow' },
  ]
}

type Phase = 'incomplete' | 'working' | 'confirmed' | 'alreadyConfirmed' | 'expired' | 'unavailable'

const HEADINGS: Record<Phase, string> = {
  incomplete: 'Посилання неповне',
  working: 'Підтверджуємо адресу…',
  confirmed: 'Адресу підтверджено',
  alreadyConfirmed: 'Адресу вже підтверджено',
  expired: 'Посилання більше не дійсне',
  unavailable: 'Не вдалося підтвердити адресу',
}

const MARKS = {
  incomplete: 'problem',
  working: 'working',
  confirmed: 'success',
  alreadyConfirmed: 'info',
  expired: 'problem',
  unavailable: 'problem',
} as const

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The screen the link in the confirmation message points at.
 *
 * It confirms on load rather than asking the person to press a button. They
 * already acted, by following a link they were sent; asking again would be a
 * second step for no gain, and for someone navigating by screen reader every
 * extra step is a real cost. A link that lost a part in copying (no account, an
 * account that is not an id, no token) is said to be incomplete without asking
 * the API anything (021 R6).
 */
export default function ConfirmRoute() {
  const [parameters] = useSearchParams()
  const accountId = parameters.get('account') ?? ''
  const token = parameters.get('token') ?? ''
  const complete = GUID.test(accountId) && token !== ''

  const [phase, setPhase] = useState<Phase>(complete ? 'working' : 'incomplete')
  const [resent, setResent] = useState(false)
  // Bumped by «Спробувати ще раз», so the effect below runs again for the same link.
  const [attempt, setAttempt] = useState(0)

  // Focus follows the outcome, so a screen reader user is moved to the answer
  // rather than being left on a heading that says the work is still going on.
  const heading = useFocusOnChange<HTMLHeadingElement>(phase)

  useEffect(() => {
    if (!complete) {
      return
    }

    let cancelled = false

    void sendAccountRequest<{ outcome: string }>('/api/account/confirmations', 'POST', {
      accountId,
      token,
    }).then((result) => {
      if (cancelled) {
        return
      }

      if (result.ok) {
        setPhase(result.value.outcome === 'confirmed' ? 'confirmed' : 'alreadyConfirmed')
        return
      }

      setPhase(result.reason === 'linkExpired' ? 'expired' : 'unavailable')
    })

    return () => {
      cancelled = true
    }
  }, [accountId, token, complete, attempt])

  const problem = phase === 'expired' || phase === 'incomplete' || phase === 'unavailable'

  return (
    <AccountScreen>
      <Outcome
        mark={MARKS[phase]}
        heading={HEADINGS[phase]}
        headingRef={heading}
        primary={
          phase === 'confirmed' || phase === 'alreadyConfirmed' ? (
            <Link className="account-primary" to="/sign-in">
              Увійти
            </Link>
          ) : phase === 'expired' || phase === 'incomplete' ? (
            <ResendForm resent={resent} onResent={() => setResent(true)} />
          ) : phase === 'unavailable' ? (
            <button
              type="button"
              className="account-primary"
              onClick={() => {
                setPhase('working')
                setAttempt((count) => count + 1)
              }}
            >
              Спробувати ще раз
            </button>
          ) : undefined
        }
        secondary={
          <Link className="account-link" to="/books">
            Повернутися до каталогу
          </Link>
        }
      >
        <StatusRegion tone={problem ? 'alert' : 'status'}>
          {phase === 'working' && <p>Зачекайте, будь ласка.</p>}
          {phase === 'confirmed' && <p>Тепер можна увійти й слухати.</p>}
          {phase === 'alreadyConfirmed' && (
            <p>Цю адресу підтвердили раніше. Можна одразу входити.</p>
          )}
          {phase === 'expired' && (
            <p>Посилання діє 24 години й спрацьовує лише один раз. Попросіть новий лист.</p>
          )}
          {phase === 'incomplete' && (
            <p>
              Схоже, посилання скопіювалося не повністю. Відкрийте лист і натисніть кнопку в ньому
              ще раз або попросіть новий лист.
            </p>
          )}
          {phase === 'unavailable' && (
            <p>Не вдалося зв’язатися із сервером. Перевірте з’єднання.</p>
          )}
        </StatusRegion>
      </Outcome>
    </AccountScreen>
  )
}

/**
 * Every flow that waits on a message offers another one, because delivery is
 * outside this system's control and confirmation is on the critical path:
 * without a new link, an expired one is a dead end.
 */
function ResendForm({ resent, onResent }: { resent: boolean; onResent: () => void }) {
  const fields = useAccountFields({ withPassword: false })
  const action = usePendingAction()

  async function submit(event: React.FormEvent) {
    event.preventDefault()

    if (!fields.validate()) {
      return
    }

    const sent = await action.run(() =>
      sendAccountRequest('/api/account/confirmation-requests', 'POST', { email: fields.email }),
    )

    if (sent !== undefined) {
      onResent()
    }
  }

  if (resent) {
    return (
      <StatusRegion tone="status">
        <p>
          Якщо для цієї адреси є непідтверджений обліковий запис, ми надіслали новий лист із
          посиланням.
        </p>
      </StatusRegion>
    )
  }

  return (
    <form className="account__form" onSubmit={submit} noValidate>
      <FormField
        label="Адреса електронної пошти"
        type="email"
        name="email"
        value={fields.email}
        onChange={fields.setEmail}
        onBlur={fields.leaveEmail}
        autoComplete="username"
        maxLength={254}
        error={fields.errors.email}
        inputRef={fields.emailRef}
      />
      <div className="account__actions">
        <PendingButton
          type="submit"
          className="account-primary"
          pending={action.pending}
          shown={action.shown}
          pendingLabel="Надсилаємо…"
        >
          Надіслати новий лист
        </PendingButton>
      </div>
      <StatusRegion tone="status">
        {action.shown && <p className="visually-hidden">Надсилаємо…</p>}
      </StatusRegion>
    </form>
  )
}
