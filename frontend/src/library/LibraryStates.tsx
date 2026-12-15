import { Link } from 'react-router'
import { StatePanel } from '../components/StatePanel'

/** A library view for somebody who is not signed in (021 contracts/ui.md §11). */
export function SignedOutPanel({ returnTo }: { returnTo: string }) {
  return (
    <StatePanel
      mark="account"
      title="Увійдіть, щоб побачити свою бібліотеку"
      actions={
        <>
          <Link className="account-primary" to={`/sign-in?returnTo=${returnTo}`}>
            Увійти
          </Link>
          <Link className="account-secondary" to="/register">
            Створити обліковий запис
          </Link>
        </>
      }
    >
      <p>
        Тут будуть книжки, які ви почали слухати або зберегли, історія прослуховування і ваші
        нотатки.
      </p>
    </StatePanel>
  )
}

/** A read that did not answer: a sentence, and a button that reads again. */
export function FailedPanel({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <StatePanel
      mark="problem"
      title={title}
      role="alert"
      actions={
        <button type="button" className="account-secondary" onClick={onRetry}>
          Спробувати ще раз
        </button>
      }
    >
      <p>Схоже, немає зв’язку із сервером.</p>
    </StatePanel>
  )
}
