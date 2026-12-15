import { useRef } from 'react'
import type { BookDetail } from '../api/catalogue'
import { HistoryIcon } from '../components/icons'
import { ListRowsSkeleton } from '../loading/Skeleton'
import { useWaiting } from '../loading/useWaiting'
import { ClearHistory } from './ClearHistory'
import { useBookHistory } from './HistoryProvider'
import { HistoryList } from './HistoryList'
import { HISTORY_TEXT } from './messages'

/**
 * The player's «Історія» tab (012 contracts/ui.md section 2): the loading
 * text, the failure, the empty state, or the list. Reads when it is selected,
 * through the shared store, so entries recorded on this device while it is
 * open appear without a read and without being announced. Clearing sits at the
 * end of the list, and focus goes to the panel when it has emptied the list.
 */
export function HistoryTab({ book }: { book: BookDetail }) {
  const { status, items, deviceId } = useBookHistory(book.slug)
  const panel = useRef<HTMLDivElement>(null)
  // Only an empty list waits: one already shown is never replaced by a shape (020 FR-014).
  const view = useWaiting(items.length === 0 && status !== 'ready' && status !== 'failed', {
    announce: HISTORY_TEXT.loading,
  })

  if (view === 'waiting') {
    return <ListRowsSkeleton variant="history" count={3} />
  }

  if (view === 'blank') {
    return <div className="history-tab" />
  }

  if (items.length === 0 && status !== 'ready') {
    return (
      <p className="notes-note" role="alert">
        {HISTORY_TEXT.loadFailed}
      </p>
    )
  }

  return (
    <div ref={panel} className="history-tab" tabIndex={-1}>
      {items.length === 0 ? (
        <div className="notes-empty">
          <HistoryIcon size={28} className="notes-empty__icon" />
          <p className="notes-empty__text">{HISTORY_TEXT.empty}</p>
        </div>
      ) : (
        <>
          <HistoryList
            book={book}
            events={items}
            isOtherDevice={(event) => deviceId !== null && event.deviceId !== deviceId}
          />
          <ClearHistory slug={book.slug} onCleared={() => panel.current?.focus()} />
        </>
      )}
    </div>
  )
}
