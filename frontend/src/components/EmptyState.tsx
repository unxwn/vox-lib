import { Link } from 'react-router'
import { StatePanel } from './StatePanel'

type EmptyStateProps = {
  /** What the visitor was looking at, so the message can say why it is empty. */
  reason: 'catalogue-is-empty' | 'no-such-page'
}

/**
 * Shown when there is nothing to list. FR-007 asks for more than a blank space:
 * it has to name why nothing is here and offer a way onward, on a page that is
 * still navigable, so nobody is left at a dead end wondering whether the page
 * finished loading. A thin wrapper over `StatePanel` since 021.
 */
export function EmptyState({ reason }: EmptyStateProps) {
  return (
    <StatePanel
      mark="empty"
      title={reason === 'catalogue-is-empty' ? 'Каталог поки порожній' : 'Такої сторінки немає'}
      actions={
        <Link className="account-primary" to="/books">
          Повернутися на початок каталогу
        </Link>
      }
    >
      {reason === 'catalogue-is-empty' ? (
        <p>У каталозі поки немає жодної книжки. Щойно з'являться перші записи, вони будуть тут.</p>
      ) : (
        <p>Такої сторінки каталогу немає. Можливо, ви перейшли за застарілим посиланням.</p>
      )}
    </StatePanel>
  )
}
