import type { ListeningPositionEntry } from '../api/listening'
import { ContinueCard } from './ContinueCard'

/**
 * The books in progress as a grid of cards, for the library page and the home
 * page. It holds no data of its own and renders nothing for an empty list; what
 * to say about that is the page's, because the two pages say different things.
 *
 * Given `onRemove`, every card carries «Прибрати»; the library page does and the home
 * page does not (023 FR-005).
 */
export function ContinueListening({
  entries,
  headingLevel,
  onRemove,
}: {
  entries: readonly ListeningPositionEntry[]
  headingLevel: 2 | 3
  onRemove?: (entry: ListeningPositionEntry) => Promise<void>
}) {
  return (
    <ul className="book-grid">
      {entries.map((entry) => (
        <ContinueCard
          key={entry.book.slug}
          entry={entry}
          headingLevel={headingLevel}
          onRemove={onRemove === undefined ? undefined : () => onRemove(entry)}
        />
      ))}
    </ul>
  )
}
