import assert from 'node:assert/strict'
import { afterEach, describe, test } from 'node:test'
import {
  readSkipIntervals,
  SKIP_CHOICES,
  writeSkipIntervals,
} from '../../src/player/skipIntervals.ts'

/**
 * The parse and fallback rules of data-model.md section 3. Each side falls
 * back to 10 on its own, so a bad value on one side never costs the other its
 * choice, and storage that refuses access is the defaults, never an error.
 */

const KEY = 'voxlib.skipIntervals'

/** An in-memory `localStorage`, or one that throws on every access. */
function useStorage(entries: Record<string, string> = {}, throws = false) {
  const store = new Map(Object.entries(entries))
  const refuse = () => {
    throw new DOMException('The operation is insecure.', 'SecurityError')
  }

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: throws ? refuse : (key: string) => store.get(key) ?? null,
      setItem: throws ? refuse : (key: string, value: string) => void store.set(key, value),
    },
  })

  return store
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'localStorage')
})

describe('readSkipIntervals', () => {
  test('nothing stored is 10 back and 10 forward', () => {
    useStorage()

    assert.deepEqual(readSkipIntervals(), { back: 10, forward: 10 })
  })

  test('every choice on offer round-trips on both sides', () => {
    assert.deepEqual(SKIP_CHOICES, [5, 10, 15, 30])

    for (const back of SKIP_CHOICES) {
      for (const forward of SKIP_CHOICES) {
        useStorage()
        writeSkipIntervals({ back, forward })

        assert.deepEqual(readSkipIntervals(), { back, forward })
      }
    }
  })

  test('is written as the JSON pair the data model names', () => {
    const store = useStorage()

    writeSkipIntervals({ back: 15, forward: 30 })

    assert.equal(store.get(KEY), '{"back":15,"forward":30}')
  })

  test('a number not on offer falls back on its own side only', () => {
    useStorage({ [KEY]: '{"back":20,"forward":30}' })
    assert.deepEqual(readSkipIntervals(), { back: 10, forward: 30 })

    useStorage({ [KEY]: '{"back":5,"forward":-15}' })
    assert.deepEqual(readSkipIntervals(), { back: 5, forward: 10 })

    useStorage({ [KEY]: '{"back":"15","forward":7.5}' })
    assert.deepEqual(readSkipIntervals(), { back: 10, forward: 10 })
  })

  test('JSON that does not parse is the defaults', () => {
    useStorage({ [KEY]: '{"back":15,' })
    assert.deepEqual(readSkipIntervals(), { back: 10, forward: 10 })

    useStorage({ [KEY]: '15' })
    assert.deepEqual(readSkipIntervals(), { back: 10, forward: 10 })

    useStorage({ [KEY]: 'null' })
    assert.deepEqual(readSkipIntervals(), { back: 10, forward: 10 })
  })

  test('a missing side falls back, and the other keeps its choice', () => {
    useStorage({ [KEY]: '{"forward":30}' })
    assert.deepEqual(readSkipIntervals(), { back: 10, forward: 30 })

    useStorage({ [KEY]: '{"back":5}' })
    assert.deepEqual(readSkipIntervals(), { back: 5, forward: 10 })
  })

  test('storage that throws is the defaults, and writing to it is not an error', () => {
    useStorage({}, true)

    assert.deepEqual(readSkipIntervals(), { back: 10, forward: 10 })
    assert.doesNotThrow(() => writeSkipIntervals({ back: 30, forward: 5 }))
  })

  test('no storage at all, as while prerendering, is the defaults', () => {
    Reflect.deleteProperty(globalThis, 'localStorage')

    assert.deepEqual(readSkipIntervals(), { back: 10, forward: 10 })
  })
})
