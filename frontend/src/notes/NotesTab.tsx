import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type Ref,
} from 'react'
import type { BookDetail } from '../api/catalogue'
import { NoteIcon } from '../components/icons'
import { HistoryTab } from '../history/HistoryTab'
import { HISTORY_TEXT } from '../history/messages'
import { ListRowsSkeleton } from '../loading/Skeleton'
import { useWaiting } from '../loading/useWaiting'
import { PlayerChapterList } from '../player/PlayerChapterList'
import { openedByOf } from '../player/PlayerSheet'
import { clockTime } from '../player/timeInWords'
import { useProgress } from '../player/usePlayer'
import { NOTE_PROBLEMS } from './messages'
import { useNoteComposer } from './NoteSheet'
import { NoteList } from './NoteList'
import { useBookNotes } from './NotesProvider'

type Tab = 'chapters' | 'notes' | 'history'

const TABS: readonly Tab[] = ['chapters', 'notes', 'history']

/**
 * The panel beside the player's controls: the chapter list, and for a
 * signed-in listener the tab bar «Розділи» / «Нотатки» / «Історія» over it (011
 * FR-009, 012 research R13).
 * Signed out there is no tab bar and no note control of any kind (FR-021), and
 * the panel is the chapter list it always was. A note being written when the
 * session ends is the one thing that keeps the tabs (`kept`): they go when it
 * is closed, and focus, which the close would leave on nothing, comes to the
 * panel.
 */
export function ChaptersAndNotes({
  book,
  current,
  onStart,
  onWorkWithList,
}: {
  book: BookDetail
  current: number
  onStart: (position: number) => void
  /**
   * The listener is about to work with the list: a pointer chose a tab, or keyboard focus
   * entered the list. The phone player takes it to «Список» (022 FR-013); anywhere else it
   * is not given.
   */
  onWorkWithList?: () => void
}) {
  const { signedIn, kept } = useBookNotes(book.slug, { refresh: false })
  const tabbed = signedIn || kept
  const panel = useRef<HTMLDivElement>(null)
  const was = useRef(tabbed)

  useEffect(() => {
    if (was.current && !tabbed && document.activeElement === document.body) {
      panel.current?.focus()
    }

    was.current = tabbed
  })

  return tabbed ? (
    <TabbedPanel
      ref={panel}
      book={book}
      current={current}
      onStart={onStart}
      onWorkWithList={onWorkWithList}
    />
  ) : (
    <div
      ref={panel}
      className="player__chapters"
      tabIndex={-1}
      onFocus={(event) => workWithList(event, onWorkWithList)}
    >
      <PlayerChapterList book={book} current={current} onStart={onStart} />
    </div>
  )
}

/**
 * Keyboard focus that lands in the selected tab's panel or in the signed-out list is the
 * listener starting to work with the list (022 FR-013). Only a focus the browser draws a ring
 * for: a press on a row also focuses it, and starts the chapter, which is not that.
 */
function workWithList(event: FocusEvent<HTMLElement>, onWorkWithList: (() => void) | undefined) {
  if (
    onWorkWithList !== undefined &&
    event.target.closest('[role="tabpanel"], .player__chapter-list') !== null &&
    event.target.matches(':focus-visible')
  ) {
    onWorkWithList()
  }
}

/**
 * The APG tabs pattern: one tab in the page's tab order (the selected one),
 * the arrows, Home and End move between tabs and select as they go, and each
 * panel is named by its tab. «Розділи» is selected whenever the view opens.
 */
function TabbedPanel({
  book,
  current,
  onStart,
  onWorkWithList,
  ref,
}: {
  book: BookDetail
  current: number
  onStart: (position: number) => void
  onWorkWithList?: () => void
  ref: Ref<HTMLDivElement>
}) {
  const ids = useId()
  const [selected, setSelected] = useState<Tab>('chapters')
  const tabs = useRef<Record<Tab, HTMLButtonElement | null>>({
    chapters: null,
    notes: null,
    history: null,
  })
  const { notes } = useBookNotes(book.slug)

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const at = TABS.indexOf(selected)
    const target =
      event.key === 'ArrowRight'
        ? TABS[(at + 1) % TABS.length]
        : event.key === 'ArrowLeft'
          ? TABS[(at + TABS.length - 1) % TABS.length]
          : event.key === 'Home'
            ? TABS[0]
            : event.key === 'End'
              ? TABS[TABS.length - 1]
              : undefined

    if (target !== undefined) {
      event.preventDefault()
      setSelected(target)
      tabs.current[target]?.focus()
    }
  }

  // A pointer's choice of a tab is the start of work with the list; the arrows among the tabs are not.
  function choose(tab: Tab, event: { detail: number }) {
    setSelected(tab)

    if (openedByOf(event) === 'pointer') {
      onWorkWithList?.()
    }
  }

  const tabId = (tab: Tab) => `${ids}-tab-${tab}`
  const panelId = (tab: Tab) => `${ids}-panel-${tab}`

  return (
    <div
      ref={ref}
      className="player__chapters"
      tabIndex={-1}
      onFocus={(event) => workWithList(event, onWorkWithList)}
    >
      <div
        className="player-tabs"
        role="tablist"
        aria-label={HISTORY_TEXT.tabListName}
        onKeyDown={onKeyDown}
      >
        <button
          ref={(element) => {
            tabs.current.chapters = element
          }}
          id={tabId('chapters')}
          type="button"
          role="tab"
          className="player-tab"
          aria-selected={selected === 'chapters'}
          aria-controls={panelId('chapters')}
          tabIndex={selected === 'chapters' ? 0 : -1}
          onClick={(event) => choose('chapters', event)}
        >
          Розділи
        </button>
        <button
          ref={(element) => {
            tabs.current.notes = element
          }}
          id={tabId('notes')}
          type="button"
          role="tab"
          className="player-tab"
          aria-selected={selected === 'notes'}
          aria-controls={panelId('notes')}
          tabIndex={selected === 'notes' ? 0 : -1}
          onClick={(event) => choose('notes', event)}
        >
          Нотатки
          {notes.length > 0 && <span className="count">{notes.length}</span>}
        </button>
        <button
          ref={(element) => {
            tabs.current.history = element
          }}
          id={tabId('history')}
          type="button"
          role="tab"
          className="player-tab"
          aria-selected={selected === 'history'}
          aria-controls={panelId('history')}
          tabIndex={selected === 'history' ? 0 : -1}
          onClick={(event) => choose('history', event)}
        >
          {HISTORY_TEXT.tab}
        </button>
      </div>

      <div
        id={panelId('chapters')}
        role="tabpanel"
        aria-labelledby={tabId('chapters')}
        hidden={selected !== 'chapters'}
      >
        {selected === 'chapters' && (
          <PlayerChapterList book={book} current={current} onStart={onStart} heading={false} />
        )}
      </div>

      <div
        id={panelId('notes')}
        role="tabpanel"
        aria-labelledby={tabId('notes')}
        hidden={selected !== 'notes'}
      >
        {selected === 'notes' && <NotesTab book={book} />}
      </div>

      <div
        id={panelId('history')}
        role="tabpanel"
        aria-labelledby={tabId('history')}
        hidden={selected !== 'history'}
      >
        {selected === 'history' && <HistoryTab book={book} />}
      </div>
    </div>
  )
}

/**
 * The notes tab's content: the way to write one at this moment, and the notes
 * in book order, or when there are none an explanation of what a note is
 * (FR-018).
 */
function NotesTab({ book }: { book: BookDetail }) {
  const { status, notes } = useBookNotes(book.slug, { refresh: false })
  const add = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const { compose, sheet } = useNoteComposer(book)
  // Only an empty list waits: one already shown is never replaced by a shape (020 FR-014).
  const view = useWaiting(notes.length === 0 && status !== 'ready' && status !== 'failed', {
    announce: 'Завантажуємо нотатки…',
  })

  if (view === 'waiting') {
    return <ListRowsSkeleton variant="note" count={3} />
  }

  if (view === 'blank') {
    return <div className="notes-tab" />
  }

  if (notes.length === 0 && status !== 'ready') {
    return (
      <p className="notes-note" role="alert">
        {NOTE_PROBLEMS.loadFailed}
      </p>
    )
  }

  return (
    <div ref={panel} className="notes-tab" tabIndex={-1}>
      {notes.length === 0 ? (
        <div className="notes-empty">
          <NoteIcon size={28} className="notes-empty__icon" />
          <p className="notes-empty__text">
            Запишіть думку, цитату чи завдання. Нотатка запам'ятає хвилину, і звідти можна буде
            слухати знову.
          </p>
          <div className="notes-add">
            <button
              ref={add}
              type="button"
              className="sheet__button sheet__button--primary"
              onClick={(event) => compose(add, undefined, openedByOf(event))}
            >
              Записати нотатку
            </button>
            <NoteMoment />
          </div>
        </div>
      ) : (
        <>
          <div className="notes-add">
            <button
              ref={add}
              type="button"
              className="sheet__button"
              onClick={(event) => compose(add, undefined, openedByOf(event))}
            >
              <NoteIcon size={18} />
              Записати нотатку
            </button>
            <NoteMoment />
          </div>
          <NoteList book={book} notes={notes} onEmpty={() => panel.current?.focus()} />
        </>
      )}

      {sheet}
    </div>
  )
}

/**
 * Where a note would be written, beside the button and not in it. The clock
 * changes every second, and a name that changed that often would be said again
 * by a screen reader each time (011 FR-024); as plain text outside the button
 * it is read when somebody reads that far and not otherwise. Only this
 * re-renders for it.
 */
function NoteMoment() {
  const { elapsed } = useProgress()

  return <span className="notes-add__moment">на {clockTime(elapsed)}</span>
}
