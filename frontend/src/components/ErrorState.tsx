import { StatePanel } from './StatePanel'

type ErrorStateProps = {
  onRetry?: () => void
  /** What could not be loaded, as a sentence; the catalogue's unless a page says otherwise. */
  title?: string
}

/**
 * Shown when the catalogue could not be reached, which is the dropped connection
 * the specification raises as an edge case.
 *
 * role="alert" rather than "status": the visitor asked for something and did not
 * get it, so this interrupts. It says what failed and what to do about it, and
 * the retry is a real button so it can be reached by keyboard like anything else.
 * A thin wrapper over `StatePanel` since 021.
 */
export function ErrorState({
  onRetry,
  title = 'Не вдалося завантажити каталог.',
}: ErrorStateProps) {
  return (
    <StatePanel
      mark="problem"
      title={title}
      role="alert"
      actions={
        onRetry !== undefined && (
          <button type="button" className="account-secondary" onClick={onRetry}>
            Спробувати ще раз
          </button>
        )
      }
    >
      <p>Схоже, немає зв'язку із сервером. Перевірте з'єднання та спробуйте ще раз.</p>
    </StatePanel>
  )
}
