import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import type { WireEvent } from '../../src/history/event.ts'
import {
  dequeue,
  dropBook,
  enqueue,
  forget,
  pending,
  pendingBooks,
  QUEUE_KEY,
  type Entry,
  type StorageLike,
} from '../../src/history/historyQueue.ts'

/** 012 research R7: the queue of events not yet delivered, over a fake storage. */

function memory(): StorageLike & { values: Map<string, string> } {
  const values = new Map<string, string>()

  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  }
}

function event(id: string, minute: number, revision = 0): WireEvent {
  const at = new Date(Date.UTC(2026, 11, 8, 12, minute)).toISOString()

  return {
    id,
    kind: 'segment',
    cause: null,
    from: { chapterPosition: 1, offsetSeconds: 0 },
    to: { chapterPosition: 1, offsetSeconds: 60 * revision },
    occurredAt: at,
    endedAt: at,
    durationSeconds: 60 * revision,
    revision,
  }
}

function entry(
  id: string,
  minute: number,
  revision = 0,
  account = 'a@x.test',
  bookSlug = 'book',
): Entry {
  return { account, bookSlug, deviceId: 'device', event: event(id, minute, revision) }
}

describe('historyQueue', () => {
  test('enqueue upserts by id and keeps the higher revision', () => {
    const storage = memory()

    enqueue(storage, entry('s', 0, 1))
    enqueue(storage, entry('s', 0, 3))
    enqueue(storage, entry('s', 0, 2))

    const queued = pending(storage, 'a@x.test', 'book')

    assert.equal(queued.length, 1)
    assert.equal(queued[0].event.revision, 3)
  })

  test('pending returns this account and book in occurredAt order', () => {
    const storage = memory()

    enqueue(storage, entry('late', 9))
    enqueue(storage, entry('early', 1))
    enqueue(storage, entry('other-book', 5, 0, 'a@x.test', 'other'))
    enqueue(storage, entry('other-account', 5, 0, 'b@x.test'))

    assert.deepEqual(
      pending(storage, 'a@x.test', 'book').map((queued) => queued.event.id),
      ['early', 'late'],
    )
    assert.deepEqual(pendingBooks(storage, 'a@x.test').sort(), ['book', 'other'])
  })

  test('more than 500 for one account and book drops the oldest', () => {
    const storage = memory()

    for (let index = 0; index < 500; index += 1) {
      const at = new Date(Date.UTC(2026, 11, 8, 12, 0, index)).toISOString()

      enqueue(storage, {
        account: 'a@x.test',
        bookSlug: 'book',
        deviceId: 'device',
        event: { ...event(`e${index}`, 0), occurredAt: at, endedAt: at },
      })
    }

    enqueue(storage, entry('newest', 59))

    const ids = pending(storage, 'a@x.test', 'book').map((queued) => queued.event.id)

    assert.equal(ids.length, 500)
    assert.ok(!ids.includes('e0'))
    assert.ok(ids.includes('newest'))
  })

  test('dequeue removes an entry only if its revision is not newer than the one sent', () => {
    const storage = memory()

    enqueue(storage, entry('s', 0, 2))
    enqueue(storage, entry('done', 1, 0))
    dequeue(storage, [entry('s', 0, 1), entry('done', 1, 0)])

    assert.deepEqual(
      pending(storage, 'a@x.test', 'book').map((queued) => [
        queued.event.id,
        queued.event.revision,
      ]),
      [['s', 2]],
    )

    dequeue(storage, [entry('s', 0, 2)])

    assert.deepEqual(pending(storage, 'a@x.test', 'book'), [])
    assert.equal(storage.values.has(QUEUE_KEY), false)
  })

  test('dropBook and forget remove only what they name', () => {
    const storage = memory()

    enqueue(storage, entry('a1', 1))
    enqueue(storage, entry('a2', 2, 0, 'a@x.test', 'other'))
    enqueue(storage, entry('b1', 3, 0, 'b@x.test'))

    dropBook(storage, 'a@x.test', 'book')

    assert.deepEqual(pending(storage, 'a@x.test', 'book'), [])
    assert.equal(pending(storage, 'a@x.test', 'other').length, 1)
    assert.equal(pending(storage, 'b@x.test', 'book').length, 1)

    forget(storage, 'a@x.test')

    assert.deepEqual(pendingBooks(storage, 'a@x.test'), [])
    assert.equal(pending(storage, 'b@x.test', 'book').length, 1)
  })

  test('another version or invalid JSON reads as empty', () => {
    const storage = memory()

    storage.setItem(QUEUE_KEY, JSON.stringify({ version: 2, entries: [entry('s', 0)] }))
    assert.deepEqual(pending(storage, 'a@x.test', 'book'), [])

    storage.setItem(QUEUE_KEY, '{not json')
    assert.deepEqual(pending(storage, 'a@x.test', 'book'), [])
  })

  test('a storage whose methods throw never throws', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    }

    assert.doesNotThrow(() => {
      enqueue(broken, entry('s', 0))
      dequeue(broken, [entry('s', 0)])
      dropBook(broken, 'a@x.test', 'book')
      forget(broken, 'a@x.test')
    })
    assert.deepEqual(pending(broken, 'a@x.test', 'book'), [])
    assert.deepEqual(pendingBooks(broken, 'a@x.test'), [])
  })
})
