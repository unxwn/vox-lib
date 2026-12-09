import { useRef } from 'react'
import type { BookDetail } from '../api/catalogue'
import { HistoryIcon } from '../components/icons'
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

  if (items.length === 0 && status !== 'ready') {
    return (
      <p className="notes-note" role={status === 'failed' ? 'alert' : undefined}>
        {status === 'failed' ? HISTORY_TEXT.loadFailed : HISTORY_TEXT.loading}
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
