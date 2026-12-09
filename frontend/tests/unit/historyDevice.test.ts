import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { readOwnPlace, writeOwnPlace, type DeviceStorage } from '../../src/history/device.ts'

/** 012 research R10: the place this device itself saved, over a fake storage. */

function memory(): DeviceStorage & { values: Map<string, string> } {
  const values = new Map<string, string>()

  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
  }
}

describe('own places', () => {
  test('a place is read back for the same account and book only', () => {
    const storage = memory()

    writeOwnPlace('a@x.test', 'book', { chapterPosition: 2, offsetSeconds: 30 }, storage)

    assert.deepEqual(readOwnPlace('a@x.test', 'book', storage), {
      chapterPosition: 2,
      offsetSeconds: 30,
    })
    assert.equal(readOwnPlace('b@x.test', 'book', storage), null)
    assert.equal(readOwnPlace('a@x.test', 'other', storage), null)
  })

  test('a later save of the same book replaces the place', () => {
    const storage = memory()

    writeOwnPlace('a@x.test', 'book', { chapterPosition: 1, offsetSeconds: 5 }, storage)
    writeOwnPlace('a@x.test', 'book', { chapterPosition: 3, offsetSeconds: 9 }, storage)

    assert.deepEqual(readOwnPlace('a@x.test', 'book', storage), {
      chapterPosition: 3,
      offsetSeconds: 9,
    })
  })

  test('only the fifty most recently saved books of an account are kept', () => {
    const storage = memory()
    let clock = 0

    for (let index = 0; index < 52; index++) {
      writeOwnPlace(
        'a@x.test',
        `book-${index}`,
        { chapterPosition: 1, offsetSeconds: index },
        storage,
        () => ++clock,
      )
    }

    assert.equal(readOwnPlace('a@x.test', 'book-0', storage), null)
    assert.equal(readOwnPlace('a@x.test', 'book-1', storage), null)
    assert.notEqual(readOwnPlace('a@x.test', 'book-2', storage), null)
    assert.notEqual(readOwnPlace('a@x.test', 'book-51', storage), null)
  })

  test('storage that is missing, broken or refuses is never an error', () => {
    assert.equal(readOwnPlace('a@x.test', 'book', null), null)
    assert.doesNotThrow(() =>
      writeOwnPlace('a@x.test', 'book', { chapterPosition: 1, offsetSeconds: 1 }, null),
    )

    const broken: DeviceStorage = {
      getItem: () => '{not json',
      setItem: () => {
        throw new Error('full')
      },
    }

    assert.equal(readOwnPlace('a@x.test', 'book', broken), null)
    assert.doesNotThrow(() =>
      writeOwnPlace('a@x.test', 'book', { chapterPosition: 1, offsetSeconds: 1 }, broken),
    )
  })
})
