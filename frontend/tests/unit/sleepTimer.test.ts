import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  accessibleName,
  arm,
  chapterRemainingMs,
  due,
  face,
  fadeGain,
  fading,
  hold,
  remaining,
  run,
  SLEEP_CHOICES,
  view,
  type SleepTimer,
} from '../../src/player/sleepTimer.ts'

/**
 * The rules of data-model.md sections 2 to 4, with plain numbers for `now`.
 * Nothing here reads a clock.
 */

const MINUTE = 60_000

/** A timer of minutes with `left` ms remaining at the moment it was last held or armed. */
function held(minutes: 15 | 30 | 45 | 60, left: number): SleepTimer {
  return { kind: 'minutes', minutes, remainingMs: left, since: null }
}

describe('arming', () => {
  test('lists the six choices in the menu order', () => {
    assert.deepEqual([...SLEEP_CHOICES], ['off', 15, 30, 45, 60, 'chapter'])
  })

  test('every time starts at its full length, running only while playing', () => {
    for (const minutes of [15, 30, 45, 60] as const) {
      assert.deepEqual(arm(minutes, true, 1000), {
        kind: 'minutes',
        minutes,
        remainingMs: minutes * MINUTE,
        since: 1000,
      })
      assert.deepEqual(arm(minutes, false, 1000), {
        kind: 'minutes',
        minutes,
        remainingMs: minutes * MINUTE,
        since: null,
      })
    }
  })

  test('the chapter choice and off carry no time', () => {
    assert.deepEqual(arm('chapter', true, 5), { kind: 'chapter' })
    assert.deepEqual(arm('off', true, 5), { kind: 'off' })
  })

  test('choosing the same time again starts over', () => {
    const first = arm(30, true, 0)
    const later = hold(first, 20 * MINUTE)

    assert.equal(remaining(later, 20 * MINUTE), 10 * MINUTE)
    assert.equal(remaining(arm(30, false, 20 * MINUTE), 20 * MINUTE), 30 * MINUTE)
  })
})

describe('counting and holding', () => {
  test('remaining falls while running', () => {
    const timer = arm(15, true, 100)

    assert.equal(remaining(timer, 100), 15 * MINUTE)
    assert.equal(remaining(timer, 100 + MINUTE), 14 * MINUTE)
  })

  test('remaining is unchanged while held, however much time passes', () => {
    const timer = held(15, 5 * MINUTE)

    assert.equal(remaining(timer, 0), 5 * MINUTE)
    assert.equal(remaining(timer, 99 * MINUTE), 5 * MINUTE)
  })

  test('holding folds in what has elapsed, and running again continues from it', () => {
    const paused = hold(arm(15, true, 0), 4 * MINUTE)

    assert.equal(paused.kind === 'minutes' && paused.since, null)
    assert.equal(remaining(paused, 60 * MINUTE), 11 * MINUTE)

    const resumed = run(paused, 60 * MINUTE)

    assert.equal(remaining(resumed, 60 * MINUTE), 11 * MINUTE)
    assert.equal(remaining(resumed, 61 * MINUTE), 10 * MINUTE)
  })

  test('running a running timer and holding a held one change nothing', () => {
    const running = arm(15, true, 0)
    const paused = held(15, MINUTE)

    assert.equal(run(running, 5), running)
    assert.equal(hold(paused, 5), paused)
  })

  test('the other kinds are never changed by either', () => {
    for (const timer of [{ kind: 'off' }, { kind: 'chapter' }] as const) {
      assert.equal(run(timer, 1), timer)
      assert.equal(hold(timer, 1), timer)
    }
  })

  test('remaining never goes below zero', () => {
    assert.equal(remaining(arm(15, true, 0), 99 * MINUTE), 0)
  })
})

describe('due', () => {
  test('is true at exactly zero and false 1 ms before', () => {
    const timer = arm(15, true, 0)

    assert.equal(due(timer, 15 * MINUTE), true)
    assert.equal(due(timer, 15 * MINUTE - 1), false)
    assert.equal(due(timer, 20 * MINUTE), true)
  })

  test('is never true for the other kinds, or for a held timer with time left', () => {
    assert.equal(due({ kind: 'off' }, 1e9), false)
    assert.equal(due({ kind: 'chapter' }, 1e9), false)
    assert.equal(due(held(15, 1), 1e9), false)
  })
})

describe('what the control shows', () => {
  const at = (left: number) => held(30, left)
  const cases: [string, number, string, string][] = [
    ['30:00 exactly', 30 * MINUTE, 'Таймер 30:00', 'Таймер сну: ще 30 хвилин'],
    ['29:59.4', 29 * MINUTE + 59_400, 'Таймер 30:00', 'Таймер сну: ще 30 хвилин'],
    ['1:00.0', MINUTE, 'Таймер 1:00', 'Таймер сну: ще 1 хвилина'],
    ['0:59.9', 59_900, 'Таймер 1:00', 'Таймер сну: менше хвилини'],
    ['0:00.2', 200, 'Таймер 0:01', 'Таймер сну: менше хвилини'],
    ['60:00', 60 * MINUTE, 'Таймер 1:00:00', 'Таймер сну: ще 60 хвилин'],
  ]

  for (const [name, left, expectedFace, expectedName] of cases) {
    test(`at ${name}`, () => {
      assert.equal(face(at(left), 0), expectedFace)
      assert.equal(accessibleName(at(left), 0), expectedName)
    })
  }

  test('off and the chapter choice', () => {
    assert.equal(face({ kind: 'off' }, 0), 'Таймер')
    assert.equal(accessibleName({ kind: 'off' }, 0), 'Таймер сну: вимкнено')
    assert.equal(face({ kind: 'chapter' }, 0), 'Таймер: до кінця розділу')
    assert.equal(accessibleName({ kind: 'chapter' }, 0), 'Таймер сну: до кінця розділу')
  })

  test('the noun takes the form its number asks for', () => {
    const nouns: [number, string][] = [
      [1, 'хвилина'],
      [2, 'хвилини'],
      [5, 'хвилин'],
      [11, 'хвилин'],
      [21, 'хвилина'],
      [24, 'хвилини'],
      [60, 'хвилин'],
    ]

    for (const [count, noun] of nouns) {
      assert.equal(accessibleName(at(count * MINUTE), 0), `Таймер сну: ще ${count} ${noun}`)
    }
  })

  test('the face follows a running timer', () => {
    const timer = arm(30, true, 0)

    assert.equal(face(timer, 0), 'Таймер 30:00')
    assert.equal(face(timer, 6_000), 'Таймер 29:54')
  })
})

describe('the fade', () => {
  test('follows a square curve over the last 10 seconds', () => {
    const gains: [number, number][] = [
      [12_000, 1],
      [10_000, 1],
      [7_500, 0.5625],
      [5_000, 0.25],
      [2_500, 0.0625],
      [0, 0],
      [-1, 0],
    ]

    for (const [ms, gain] of gains) {
      assert.equal(fadeGain(ms), gain)
    }
  })

  test('the chapter has its real time left at the current speed', () => {
    assert.equal(chapterRemainingMs({ duration: 100, currentTime: 70, playbackRate: 1 }), 30_000)
    assert.equal(chapterRemainingMs({ duration: 100, currentTime: 70, playbackRate: 2 }), 15_000)
    assert.equal(chapterRemainingMs({ duration: NaN, currentTime: 0, playbackRate: 1 }), Infinity)
  })

  test('a timer of minutes fades only while running and inside the last 10 seconds', () => {
    const timer = arm(15, true, 0)

    assert.equal(fading(timer, 15 * MINUTE - 10_001, null), false)
    assert.equal(fading(timer, 15 * MINUTE - 9_999, null), true)
    assert.equal(fading(hold(timer, 15 * MINUTE - 5_000), 15 * MINUTE, null), false)
  })

  test('the chapter choice fades only while audio plays and inside the last 10 seconds', () => {
    const timer: SleepTimer = { kind: 'chapter' }

    assert.equal(fading(timer, 0, 9_999), true)
    assert.equal(fading(timer, 0, 10_000), false)
    assert.equal(fading(timer, 0, null), false)
    assert.equal(fading({ kind: 'off' }, 0, 1), false)
  })
})

describe('the view', () => {
  test('is the same object until something shown changes', () => {
    const timer = arm(30, true, 0)
    const first = view(null, timer, 0, false)

    assert.equal(view(first, timer, 100, false), first)
    assert.equal(view(first, timer, 999, false), first)
    assert.notEqual(view(first, timer, 1_000, false), first)
    assert.notEqual(view(first, timer, 0, true), first)
  })

  test('carries the menu choice, the face and the name', () => {
    assert.deepEqual(view(null, arm(45, false, 0), 0, false), {
      choice: 45,
      face: 'Таймер 45:00',
      name: 'Таймер сну: ще 45 хвилин',
      fading: false,
    })
    assert.equal(view(null, { kind: 'off' }, 0, false).choice, 'off')
    assert.equal(view(null, { kind: 'chapter' }, 0, false).choice, 'chapter')
  })
})
