import { useCallback, useEffect, useRef, useState } from 'react'
import type { ListRead } from '../api/library'
import { useSession } from '../account/useSession'

/**
 * A list read a page at a time (021 R10): the first page on mount, then one more on
 * request. A page that says the session has ended calls `refresh()`, which turns
 * the view into its signed-out state, and one that fails leaves what is shown
 * where it is. The list is a snapshot: it does not subscribe to the providers that
 * record history and notes, so a new entry shows on the next visit.
 *
 * `read` takes the cursor of the page wanted (`undefined` for the first) and
 * `after` says, from a page and the cursor it was read with, what follows it, or
 * `null` when nothing does.
 */
export type Paged<P> = {
  status: 'loading' | 'ready' | 'failed' | 'signedOut'
  pages: readonly P[]
  hasMore: boolean
  /** Reads the next page; resolves when it is appended or has failed. */
  more: () => Promise<boolean>
  /** Reads the first page again, after a failure. */
  retry: () => void
}

export function usePagedRead<P, C>(
  read: (cursor: C | undefined) => Promise<ListRead<P>>,
  after: (page: P, cursor: C | undefined) => C | null,
): Paged<P> {
  const { refresh } = useSession()
  const [pages, setPages] = useState<readonly P[]>([])
  const [status, setStatus] = useState<Paged<P>['status']>('loading')
  const [attempt, setAttempt] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const cursor = useRef<C | null>(null)
  const alive = useRef(true)

  // The reader and the continuation are read from refs, so the effect runs once
  // per mount and per retry and never because a caller wrote them inline.
  const readRef = useRef(read)
  const afterRef = useRef(after)
  const refreshRef = useRef(refresh)

  useEffect(() => {
    readRef.current = read
    afterRef.current = after
    refreshRef.current = refresh
  })

  useEffect(() => {
    alive.current = true

    return () => {
      alive.current = false
    }
  }, [])

  useEffect(() => {
    let current = true

    void readRef.current(undefined).then((answer) => {
      if (!current) {
        return
      }

      if (answer.state === 'signedOut') {
        setStatus('signedOut')
        void refreshRef.current()

        return
      }

      if (answer.state === 'failed') {
        setStatus('failed')

        return
      }

      cursor.current = afterRef.current(answer.body, undefined)
      setHasMore(cursor.current !== null)
      setPages([answer.body])
      setStatus('ready')
    })

    return () => {
      current = false
    }
  }, [attempt])

  const more = useCallback(async () => {
    if (cursor.current === null) {
      return false
    }

    const wanted = cursor.current
    const answer = await readRef.current(wanted)

    if (!alive.current) {
      return false
    }

    if (answer.state === 'signedOut') {
      setStatus('signedOut')
      void refreshRef.current()

      return false
    }

    if (answer.state === 'failed') {
      return false
    }

    cursor.current = afterRef.current(answer.body, wanted)
    setHasMore(cursor.current !== null)
    setPages((held) => [...held, answer.body])

    return true
  }, [])

  const retry = useCallback(() => {
    setStatus('loading')
    setAttempt((count) => count + 1)
  }, [])

  return { status, pages, hasMore, more, retry }
}
