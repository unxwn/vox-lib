import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { insertNewestFirst } from '../../src/library/listOrder.ts'

const at = (name: string, time: string) => ({ name, time })
const timeOf = (entry: { time: string }) => entry.time

const list = [
  at('c', '2026-03-03T10:00:00Z'),
  at('b', '2026-03-02T10:00:00Z'),
  at('a', '2026-03-01T10:00:00Z'),
]

const names = (entries: readonly { name: string }[]) => entries.map((entry) => entry.name)

describe('putting a book back in a newest-first list', () => {
  it('goes between the newer and the older entries', () => {
    const back = at('x', '2026-03-02T12:00:00Z')

    assert.deepEqual(names(insertNewestFirst(list, back, timeOf)), ['c', 'x', 'b', 'a'])
  })

  it('goes first when it is the newest and last when it is the oldest', () => {
    assert.deepEqual(names(insertNewestFirst(list, at('n', '2026-04-01T00:00:00Z'), timeOf)), [
      'n',
      'c',
      'b',
      'a',
    ])
    assert.deepEqual(names(insertNewestFirst(list, at('o', '2025-01-01T00:00:00Z'), timeOf)), [
      'c',
      'b',
      'a',
      'o',
    ])
  })

  it('goes into an empty list', () => {
    assert.deepEqual(names(insertNewestFirst([], at('x', '2026-03-02T12:00:00Z'), timeOf)), ['x'])
  })

  it('compares moments, not spellings of them', () => {
    const back = at('x', '2026-03-02T10:00:00.500+00:00')

    assert.deepEqual(names(insertNewestFirst(list, back, timeOf)), ['c', 'x', 'b', 'a'])
  })

  it('goes after an entry with the same time', () => {
    const back = at('x', '2026-03-02T10:00:00Z')

    assert.deepEqual(names(insertNewestFirst(list, back, timeOf)), ['c', 'b', 'x', 'a'])
  })
})
