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
  SLEEP_PRESETS,
  view,
  canExtend,
  durationLabel,
  extend,
  extendToNextChapter,
  nextStep,
  parseMinutes,
  presetsWith,
  type SleepTimer,
} from '../../src/player/sleepTimer.ts'

/**
 * The rules of data-model.md sections 2 to 4, with plain numbers for `now`.
 * Nothing here reads a clock.
 */

const MINUTE = 60_000

/** A timer of minutes with `left` ms remaining at the moment it was last held or armed. */
function held(minutes: number, left: number): SleepTimer {
  return { kind: 'minutes', minutes, remainingMs: left, since: null }
}

describe('arming', () => {
  test('lists the presets in the sheet order', () => {
    assert.deepEqual([...SLEEP_PRESETS], [10, 15, 20, 30, 45, 60, 'chapter'])
  })

  test('every time starts at its full length, running only while playing', () => {
    for (const minutes of [10, 25, 60, 95] as const) {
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
    assert.deepEqual(arm('chapter', true, 5), { kind: 'chapter', ends: 1 })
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
    for (const timer of [{ kind: 'off' }, { kind: 'chapter', ends: 1 }] as const) {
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
    assert.equal(due({ kind: 'chapter', ends: 1 }, 1e9), false)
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
    assert.equal(face({ kind: 'chapter', ends: 1 }, 0), 'Таймер: до кінця розділу')
    assert.equal(accessibleName({ kind: 'chapter', ends: 1 }, 0), 'Таймер сну: до кінця розділу')
    assert.equal(
      accessibleName({ kind: 'chapter', ends: 2 }, 0),
      'Таймер сну: до кінця наступного розділу',
    )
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
    const timer: SleepTimer = { kind: 'chapter', ends: 1 }

    assert.equal(fading(timer, 0, 9_999), true)
    assert.equal(fading(timer, 0, 10_000), false)
    assert.equal(fading(timer, 0, null), false)
    // With a chapter still to go after this one, nothing fades at this one's end.
    assert.equal(fading({ kind: 'chapter', ends: 2 }, 0, 5_000), false)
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
      ends: 0,
      canAdd5: true,
      canAdd15: true,
    })
    assert.equal(view(null, { kind: 'off' }, 0, false).choice, 'off')
    assert.equal(view(null, { kind: 'chapter', ends: 1 }, 0, false).choice, 'chapter')
    assert.equal(view(null, { kind: 'chapter', ends: 2 }, 0, false).ends, 2)
    assert.equal(view(null, { kind: 'off' }, 0, false).ends, 0)
  })

  test('changes when the room to extend changes', () => {
    const near = held(480, 470 * MINUTE)
    const first = view(null, near, 0, false)

    assert.equal(first.canAdd5, true)
    assert.equal(first.canAdd15, false)
    assert.equal(view(first, held(480, 475 * MINUTE + 1), 0, false).canAdd5, false)
  })
})

describe('the lengths', () => {
  test('are worded short', () => {
    const labels: [number, string][] = [
      [10, '10 хв'],
      [60, '1 год'],
      [95, '1 год 35 хв'],
      [480, '8 год'],
      [125, '2 год 5 хв'],
    ]

    for (const [minutes, label] of labels) {
      assert.equal(durationLabel(minutes), label)
    }
  })

  test('the remembered one joins the presets in order, and never twice', () => {
    assert.deepEqual(presetsWith(null), [10, 15, 20, 30, 45, 60, 'chapter'])
    assert.deepEqual(presetsWith(25), [10, 15, 20, 25, 30, 45, 60, 'chapter'])
    assert.deepEqual(presetsWith(30), [10, 15, 20, 30, 45, 60, 'chapter'])
    assert.deepEqual(presetsWith(95), [10, 15, 20, 30, 45, 60, 95, 'chapter'])
  })
})

describe('the custom time', () => {
  test('moves to the next or previous multiple of 5, within 1 and 480', () => {
    const steps: [number, 1 | -1, number][] = [
      [23, 1, 25],
      [23, -1, 20],
      [25, 1, 30],
      [25, -1, 20],
      [1, -1, 1],
      [3, -1, 1],
      [478, 1, 480],
      [480, 1, 480],
    ]

    for (const [value, direction, expected] of steps) {
      assert.equal(nextStep(value, direction), expected, `${value} ${direction}`)
    }
  })

  test('is read from digits, from 1 to 480', () => {
    assert.deepEqual(parseMinutes('95'), { ok: true, minutes: 95 })
    assert.deepEqual(parseMinutes('007'), { ok: true, minutes: 7 })
    assert.deepEqual(parseMinutes('480'), { ok: true, minutes: 480 })

    for (const text of ['', '0', '481', 'abc', '2.5']) {
      assert.deepEqual(parseMinutes(text), { ok: false }, text)
    }
  })

  test('arms at any length', () => {
    assert.deepEqual(arm(95, true, 0), {
      kind: 'minutes',
      minutes: 95,
      remainingMs: 5_700_000,
      since: 0,
    })
  })
})

describe('extending', () => {
  test('adds to what is left and keeps counting or holding as it was', () => {
    const paused = extend(held(10, 7 * MINUTE), 15, 0)

    assert.deepEqual(paused, held(10, 22 * MINUTE))

    const running = extend(arm(10, true, 100), 5, 100 + MINUTE)

    assert.equal(running.kind === 'minutes' && running.since, 100)
    assert.equal(remaining(running, 100 + MINUTE), 14 * MINUTE)
  })

  test('stops at 8 hours', () => {
    assert.equal(remaining(extend(held(480, 470 * MINUTE), 15, 0), 0), 480 * MINUTE)
  })

  test('leaves a timer that is not of minutes as it is', () => {
    const chapter: SleepTimer = { kind: 'chapter', ends: 1 }

    assert.equal(extend(chapter, 5, 0), chapter)
    assert.equal(extend({ kind: 'off' }, 5, 0).kind, 'off')
  })

  test('is offered only while the result stays within 8 hours', () => {
    assert.equal(canExtend(held(480, 470 * MINUTE), 5, 0), true)
    assert.equal(canExtend(held(480, 470 * MINUTE), 15, 0), false)
    assert.equal(canExtend(held(480, 465 * MINUTE), 15, 0), true)
    assert.equal(canExtend({ kind: 'chapter', ends: 1 }, 5, 0), false)
  })

  test('the chapter choice reaches one chapter further, once', () => {
    assert.deepEqual(extendToNextChapter({ kind: 'chapter', ends: 1 }), {
      kind: 'chapter',
      ends: 2,
    })

    const twice: SleepTimer = { kind: 'chapter', ends: 2 }
    const off: SleepTimer = { kind: 'off' }

    assert.equal(extendToNextChapter(twice), twice)
    assert.equal(extendToNextChapter(off), off)
  })
})
