import assert from 'node:assert/strict'
import { afterEach, describe, test } from 'node:test'
import { readCustomMinutes, writeCustomMinutes } from '../../src/player/customSleepMinutes.ts'

/**
 * The last custom sleep time, remembered on this device (014 research R3).
 * Anything that is not a whole number of minutes from 1 to 480 reads as
 * nothing, and storage that refuses access is never an error.
 */

const KEY = 'voxlib.sleepTimerCustomMinutes'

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

describe('readCustomMinutes', () => {
  test('is nothing when nothing is stored', () => {
    useStorage()

    assert.equal(readCustomMinutes(), null)
  })

  test('reads a stored whole number of minutes', () => {
    useStorage({ [KEY]: '25' })

    assert.equal(readCustomMinutes(), 25)
  })

  test('reads anything else as nothing', () => {
    for (const stored of ['0', '481', '2.5', 'abc', '', '-5']) {
      useStorage({ [KEY]: stored })

      assert.equal(readCustomMinutes(), null, stored)
    }
  })

  test('storage that refuses access is nothing, never an error', () => {
    useStorage({}, true)

    assert.equal(readCustomMinutes(), null)
    assert.doesNotThrow(() => writeCustomMinutes(95))
  })
})

describe('writeCustomMinutes', () => {
  test('stores the minutes as a decimal string', () => {
    const store = useStorage()

    writeCustomMinutes(95)

    assert.equal(store.get(KEY), '95')
    assert.equal(readCustomMinutes(), 95)
  })
})
