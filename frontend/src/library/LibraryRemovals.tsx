import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
import { useSession } from '../account/useSession'
import { hideStarted, removeSavedBook, saveBook, showStarted, type SavedBook } from '../api/library'
import type { ListeningPositionEntry } from '../api/listening'
import { CheckIcon, WarningIcon } from '../components/icons'
import { leaveToast } from '../components/focusMainHeading'
import { SavedBooksContext } from './SavedBooksProvider'
import { UndoToast } from './UndoToast'

/** What a press of «Прибрати» takes away, as the library page drew it. */
export type RemovalTarget =
  { list: 'saved'; entry: SavedBook } | { list: 'started'; entry: ListeningPositionEntry }

/** How a removal ended, for the page that asked: the card goes only on `removed`. */
export type RemovalOutcome = 'removed' | 'failed' | 'signedOut'

type Offer = { id: string; target: RemovalTarget; account: string }

type RemovalsValue = {
  /**
   * Takes a book off the list, and offers to put it back. Resolves when the server has
   * answered, so the page can move the card and focus after it (R8).
   */
  remove: (target: RemovalTarget) => Promise<RemovalOutcome>
  /** Told when a removal is undone, so a library page that is open puts the card back. */
  onRestored: (callback: (restored: RemovalTarget) => void) => () => void
}

const RemovalsContext = createContext<RemovalsValue | null>(null)

/** How long «повернуто» stays, as the other plain messages do (018 round 2). */
const RESTORED_STAYS = 4000

const FAILED = 'library-removal-failed'
const RESTORED = 'library-restored'

const REMOVE_FAILED = 'Не вдалося прибрати книжку. Перевірте з’єднання та спробуйте ще раз.'
const RESTORE_FAILED = {
  saved: 'Не вдалося повернути книжку. Збережіть її знову на сторінці книжки.',
  started: 'Не вдалося повернути книжку. Увімкніть її знову на сторінці книжки.',
} as const

function titleOf(target: RemovalTarget): string {
  return target.entry.book.title
}

function slugOf(target: RemovalTarget): string {
  return target.entry.book.slug
}

function removedText(target: RemovalTarget): string {
  return target.list === 'saved'
    ? `«${titleOf(target)}» прибрано зі збережених.`
    : `«${titleOf(target)}» прибрано з „Продовжити слухати“.`
}

/** A failure stays until it is dismissed, because it is the one thing the person has to act on. */
function showFailure(text: string) {
  toast.error(text, {
    id: FAILED,
    duration: Infinity,
    closeButton: true,
    icon: <WarningIcon size={20} className="player__icon" />,
  })
}

/**
 * Owns the one undo offer of a removal from the library page (023 R7). The `Toaster` is at the
 * root, so the message survives a navigation by itself; what has to survive with it is the
 * ability to restore, which is why this lives here and not in the library route.
 *
 * At most one offer exists. A new removal ends the current one (its removal stands, FR-017), and
 * so do another person signing in, the session ending and the session notice appearing, which
 * never stand together with another message (021). Navigation does nothing to it.
 *
 * Sonner calls a toast's `onDismiss` for a dismissal made by script as well as for a swipe, so
 * every end made here is marked and a swipe is told by the absence of the mark, the pattern of
 * `SiteMessage` and `Player`.
 */
export function LibraryRemovalsProvider({ children }: { children: ReactNode }) {
  const { session, notice, refresh } = useSession()
  const saved = useContext(SavedBooksContext)
  const account = session.state === 'signedIn' ? session.email : null

  if (saved === null) {
    throw new Error('LibraryRemovalsProvider was called outside SavedBooksProvider.')
  }

  // Read by the handlers and the promises, which run between renders.
  const latest = useRef({ account, learn: saved.learn, refresh })
  const offer = useRef<Offer | null>(null)
  const count = useRef(0)
  const endedByScript = useRef(new Set<string>())
  const listeners = useRef(new Set<(restored: RemovalTarget) => void>())

  useEffect(() => {
    latest.current = { account, learn: saved.learn, refresh }
  })

  /** Dismisses an offer's message, with focus handed back first if it is in it. */
  const end = useCallback((id: string) => {
    if (offer.current?.id === id) {
      offer.current = null
    }

    endedByScript.current.add(id)
    leaveToast()
    toast.dismiss(id)
  }, [])

  const restore = useCallback(
    async (id: string) => {
      const current = offer.current

      if (current?.id !== id) {
        return
      }

      const { target, account: owner } = current
      const slug = slugOf(target)
      const outcome =
        target.list === 'saved'
          ? await saveBook(slug, { savedAt: target.entry.savedAt })
          : await showStarted(slug)

      // Somebody else is here now: this answer is about the person who ended.
      if (latest.current.account !== owner) {
        return
      }

      // A request in flight finishes whatever became of the offer meanwhile: the server has
      // the book back (or has not), so the page and the toggles must hear of it. A newer offer
      // is not this one's to end.
      if (offer.current?.id === id) {
        end(id)
      }

      if (outcome === 'done') {
        if (target.list === 'saved') {
          latest.current.learn(slug, owner, true)
        }

        toast(`«${titleOf(target)}» повернуто.`, {
          id: RESTORED,
          duration: RESTORED_STAYS,
          closeButton: false,
          action: undefined,
          icon: <CheckIcon size={20} className="player__icon" />,
        })
        listeners.current.forEach((callback) => callback(target))
      } else if (outcome === 'signedOut') {
        // The site's own message says so; nothing of ours beside it.
        void latest.current.refresh()
      } else {
        showFailure(RESTORE_FAILED[target.list])
      }
    },
    [end],
  )

  const remove = useCallback(
    async (target: RemovalTarget): Promise<RemovalOutcome> => {
      const owner = latest.current.account

      if (owner === null) {
        return 'signedOut'
      }

      const slug = slugOf(target)
      const outcome =
        target.list === 'saved' ? await removeSavedBook(slug) : await hideStarted(slug)

      if (latest.current.account !== owner) {
        // Another person is here now; this answer is about the one that ended.
        return 'signedOut'
      }

      if (outcome === 'signedOut') {
        void latest.current.refresh()
        return 'signedOut'
      }

      // A book that is no longer listed has no position to hide, and is off the list either way.
      const removed = outcome === 'done' || (outcome === 'gone' && target.list === 'started')

      if (!removed) {
        // Not a removal: an offer already showing keeps its timer and stands beside this.
        showFailure(REMOVE_FAILED)
        return 'failed'
      }

      if (target.list === 'saved') {
        latest.current.learn(slug, owner, false)
      }

      if (offer.current !== null) {
        end(offer.current.id)
      }

      count.current += 1

      const id = `library-removal-${count.current}`

      offer.current = { id, target, account: owner }
      toast.custom(
        () => (
          <UndoToast text={removedText(target)} onUndo={() => restore(id)} onEnd={() => end(id)} />
        ),
        {
          id,
          duration: Infinity,
          classNames: { toast: 'toast--undo' },
          onDismiss: (dismissed) => {
            if (endedByScript.current.delete(String(dismissed.id))) {
              return
            }

            // A swipe: the message is gone and so is the chance to undo.
            if (offer.current?.id === id) {
              offer.current = null
            }
          },
        },
      )

      return 'removed'
    },
    [end, restore],
  )

  // Another person, no one, or the session's own notice ends the offer.
  useEffect(() => {
    if (offer.current !== null && (offer.current.account !== account || notice !== null)) {
      end(offer.current.id)
    }
  }, [account, notice, end])

  const value = useMemo<RemovalsValue>(
    () => ({
      remove,
      onRestored: (callback) => {
        listeners.current.add(callback)

        return () => {
          listeners.current.delete(callback)
        }
      },
    }),
    [remove],
  )

  return <RemovalsContext value={value}>{children}</RemovalsContext>
}

export function useRemovals(): RemovalsValue {
  const value = useContext(RemovalsContext)

  if (value === null) {
    throw new Error('useRemovals was called outside LibraryRemovalsProvider.')
  }

  return value
}
