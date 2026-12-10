import assert from 'node:assert/strict'
import { afterEach, describe, test } from 'node:test'
import {
  afterArrow,
  DEFAULT_VOLUME,
  fromSlider,
  gainOf,
  muteActionName,
  percentInWords,
  percentLabel,
  probeVolume,
  readVolume,
  sliderValue,
  toggleMute,
  writeVolume,
} from '../../src/player/volume.ts'

/**
 * The volume choice (015 research R2, R3): a level that is never 0 and a mute
 * flag, so a slider at 0 is muted with the level kept and unmuting always
 * brings back something audible. Anything the device remembers that is not a
 * valid choice reads as the default, and storage that refuses access is never
 * an error.
 */

const KEY = 'voxlib.volume'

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

describe('the choice', () => {
  test('starts at full volume, not muted', () => {
    assert.deepEqual(DEFAULT_VOLUME, { level: 100, muted: false })
  })

  test('the slider shows the level, or 0 while muted', () => {
    assert.equal(sliderValue({ level: 60, muted: false }), 60)
    assert.equal(sliderValue({ level: 60, muted: true }), 0)
  })

  test('moving the slider sets the level and unmutes; 0 mutes and keeps the level', () => {
    assert.deepEqual(fromSlider({ level: 60, muted: false }, 40), { level: 40, muted: false })
    assert.deepEqual(fromSlider({ level: 60, muted: false }, 0), { level: 60, muted: true })
    assert.deepEqual(fromSlider({ level: 60, muted: true }, 5), { level: 5, muted: false })
  })

  test('any whole level is kept, a fraction is rounded, and 0 to 100 is clamped', () => {
    assert.deepEqual(fromSlider({ level: 60, muted: false }, 43), { level: 43, muted: false })
    assert.deepEqual(fromSlider({ level: 60, muted: false }, 43.6), { level: 44, muted: false })
    assert.deepEqual(fromSlider({ level: 60, muted: false }, 120), { level: 100, muted: false })
    assert.deepEqual(fromSlider({ level: 60, muted: false }, -5), { level: 60, muted: true })
  })

  test('an arrow moves five, within 0 to 100; other keys are left to the range', () => {
    assert.equal(afterArrow(43, 'ArrowRight'), 48)
    assert.equal(afterArrow(43, 'ArrowUp'), 48)
    assert.equal(afterArrow(43, 'ArrowLeft'), 38)
    assert.equal(afterArrow(43, 'ArrowDown'), 38)
    assert.equal(afterArrow(98, 'ArrowRight'), 100)
    assert.equal(afterArrow(2, 'ArrowLeft'), 0)
    assert.equal(afterArrow(0, 'ArrowRight'), 5)
    assert.equal(afterArrow(43, 'Home'), null)
    assert.equal(afterArrow(43, 'PageUp'), null)
  })

  test('the button flips mute and keeps the level', () => {
    assert.deepEqual(toggleMute({ level: 60, muted: false }), { level: 60, muted: true })
    assert.deepEqual(toggleMute({ level: 60, muted: true }), { level: 60, muted: false })
  })

  test('the gain is the level as a fraction, or silence while muted', () => {
    assert.equal(gainOf({ level: 60, muted: false }), 0.6)
    assert.equal(gainOf({ level: 60, muted: true }), 0)
    assert.equal(gainOf({ level: 100, muted: false }), 1)
  })
})

describe('the words', () => {
  test('the button is named for what it does', () => {
    assert.equal(muteActionName({ level: 60, muted: false }), 'Вимкнути звук')
    assert.equal(muteActionName({ level: 60, muted: true }), 'Увімкнути звук')
  })

  test('the percent takes the plural form its number asks for', () => {
    const said: Record<number, string> = {
      0: '0 відсотків',
      1: '1 відсоток',
      2: '2 відсотки',
      5: '5 відсотків',
      11: '11 відсотків',
      21: '21 відсоток',
      100: '100 відсотків',
    }

    for (const [value, words] of Object.entries(said)) {
      assert.equal(percentInWords(Number(value)), words)
    }
  })

  test('the percent as it is drawn', () => {
    assert.equal(percentLabel(60), '60%')
  })
})

describe('readVolume and writeVolume', () => {
  test('nothing stored is the default', () => {
    useStorage()

    assert.deepEqual(readVolume(), DEFAULT_VOLUME)
  })

  test('a valid choice is read back', () => {
    useStorage({ [KEY]: '{"level":40,"muted":true}' })

    assert.deepEqual(readVolume(), { level: 40, muted: true })
  })

  test('anything invalid is the default', () => {
    for (const stored of [
      '{"level":0,"muted":false}',
      '{"level":42.5,"muted":false}',
      '{"level":105,"muted":false}',
      '{"level":"40","muted":false}',
      '{"level":40}',
      'not json',
    ]) {
      useStorage({ [KEY]: stored })

      assert.deepEqual(readVolume(), DEFAULT_VOLUME, stored)
    }
  })

  test('a choice is stored as exactly that JSON', () => {
    const store = useStorage()

    writeVolume({ level: 40, muted: true })

    assert.equal(store.get(KEY), '{"level":40,"muted":true}')
  })

  test('storage that refuses access is the default, never an error', () => {
    useStorage({}, true)

    assert.deepEqual(readVolume(), DEFAULT_VOLUME)
    assert.doesNotThrow(() => writeVolume({ level: 40, muted: false }))
  })
})

describe('probeVolume', () => {
  test('an element that keeps what it is given is honoured, and is left as it was', () => {
    const element = { volume: 1 }

    assert.equal(probeVolume(element), true)
    assert.equal(element.volume, 1)
  })

  test('an element that ignores the write, as iOS does, is not', () => {
    const element = {
      get volume() {
        return 1
      },
      set volume(_value: number) {},
    }

    assert.equal(probeVolume(element), false)
  })

  test('an element whose setter throws is not', () => {
    const element = {
      get volume() {
        return 1
      },
      set volume(_value: number) {
        throw new DOMException('Not allowed.', 'NotSupportedError')
      },
    }

    assert.equal(probeVolume(element), false)
  })
})
