import assert from 'node:assert/strict'
import { afterEach, describe, test } from 'node:test'
import {
  DEFAULT_RATE,
  PLAYBACK_RATES,
  rateLabel,
  readPlaybackRate,
  writePlaybackRate,
} from '../../src/player/playbackRate.ts'

/**
 * The speeds on offer and what a remembered one reads as (011 research R13).
 * Speeds above 2× were once offered, so a device that remembers one reads it
 * as 2×, the nearest speed still on offer; anything else unknown is 1× as it
 * always was, and storage that refuses access is never an error.
 */

const KEY = 'voxlib.playbackRate'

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

describe('PLAYBACK_RATES', () => {
  test('are seven, from 0.5 to 2 in steps of a quarter', () => {
    assert.deepEqual(PLAYBACK_RATES, [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2])
  })

  test('are worded with the decimal comma', () => {
    assert.deepEqual(PLAYBACK_RATES.map(rateLabel), [
      '0,5×',
      '0,75×',
      '1×',
      '1,25×',
      '1,5×',
      '1,75×',
      '2×',
    ])
  })
})

describe('readPlaybackRate', () => {
  test('every speed on offer round-trips', () => {
    for (const rate of PLAYBACK_RATES) {
      useStorage()
      writePlaybackRate(rate)

      assert.equal(readPlaybackRate(), rate)
    }
  })

  test('a speed above 2 that was once on offer reads as 2', () => {
    for (const stored of ['2.25', '2.5', '2.75', '3']) {
      useStorage({ [KEY]: stored })

      assert.equal(readPlaybackRate(), 2, stored)
    }
  })

  test('anything else unknown, or nothing, reads as 1', () => {
    for (const stored of ['0.3', '0.6', '3.5', 'abc', '', '-1']) {
      useStorage({ [KEY]: stored })

      assert.equal(readPlaybackRate(), DEFAULT_RATE, stored)
    }

    useStorage()
    assert.equal(readPlaybackRate(), DEFAULT_RATE)
  })

  test('storage that refuses access is 1, never an error', () => {
    useStorage({}, true)

    assert.equal(readPlaybackRate(), DEFAULT_RATE)
    assert.doesNotThrow(() => writePlaybackRate(1.5))
  })
})
