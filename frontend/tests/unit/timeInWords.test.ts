import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  clockTime,
  elapsedInWords,
  positionInWords,
  totalInWords,
} from '../../src/player/timeInWords.ts'

/**
 * The Ukrainian rules research R18 names, one count at a time: 1 and 21 take
 * the singular, 2 and 22 the "few" form, 5, 11, 12, 14, 25 and 111 the "many"
 * form, and after «з» the genitive, which is singular only after 1.
 */

const HOUR = 3600
const MINUTE = 60

type Expected = Record<number, string>

const NOMINATIVE: Record<'hours' | 'minutes' | 'seconds', Expected> = {
  hours: {
    1: '1 година',
    2: '2 години',
    5: '5 годин',
    11: '11 годин',
    12: '12 годин',
    14: '14 годин',
    21: '21 година',
    22: '22 години',
    25: '25 годин',
    111: '111 годин',
  },
  minutes: {
    1: '1 хвилина',
    2: '2 хвилини',
    5: '5 хвилин',
    11: '11 хвилин',
    12: '12 хвилин',
    14: '14 хвилин',
    21: '21 хвилина',
    22: '22 хвилини',
    25: '25 хвилин',
    111: '1 година 51 хвилина',
  },
  seconds: {
    1: '1 секунда',
    2: '2 секунди',
    5: '5 секунд',
    11: '11 секунд',
    12: '12 секунд',
    14: '14 секунд',
    21: '21 секунда',
    22: '22 секунди',
    25: '25 секунд',
    111: '1 хвилина 51 секунда',
  },
}

const GENITIVE: Record<'hours' | 'minutes' | 'seconds', Expected> = {
  hours: {
    1: 'з 1 години',
    2: 'з 2 годин',
    5: 'з 5 годин',
    11: 'з 11 годин',
    12: 'з 12 годин',
    14: 'з 14 годин',
    21: 'з 21 години',
    22: 'з 22 годин',
    25: 'з 25 годин',
    111: 'з 111 годин',
  },
  minutes: {
    1: 'з 1 хвилини',
    2: 'з 2 хвилин',
    5: 'з 5 хвилин',
    11: 'з 11 хвилин',
    12: 'з 12 хвилин',
    14: 'з 14 хвилин',
    21: 'з 21 хвилини',
    22: 'з 22 хвилин',
    25: 'з 25 хвилин',
    111: 'з 1 години 51 хвилини',
  },
  seconds: {
    1: 'з 1 секунди',
    2: 'з 2 секунд',
    5: 'з 5 секунд',
    11: 'з 11 секунд',
    12: 'з 12 секунд',
    14: 'з 14 секунд',
    21: 'з 21 секунди',
    22: 'з 22 секунд',
    25: 'з 25 секунд',
    111: 'з 1 хвилини 51 секунди',
  },
}

const UNIT = { hours: HOUR, minutes: MINUTE, seconds: 1 } as const

describe('elapsed time, in the nominative', () => {
  for (const [unit, cases] of Object.entries(NOMINATIVE)) {
    for (const [count, expected] of Object.entries(cases)) {
      test(`${count} ${unit}`, () => {
        assert.equal(elapsedInWords(Number(count) * UNIT[unit as keyof typeof UNIT]), expected)
      })
    }
  }
})

describe('total time, in the genitive after «з»', () => {
  for (const [unit, cases] of Object.entries(GENITIVE)) {
    for (const [count, expected] of Object.entries(cases)) {
      test(`${count} ${unit}`, () => {
        assert.equal(totalInWords(Number(count) * UNIT[unit as keyof typeof UNIT]), expected)
      })
    }
  }
})

describe('zero parts', () => {
  test('are left out between the others', () => {
    assert.equal(elapsedInWords(HOUR + 5), '1 година 5 секунд')
    assert.equal(totalInWords(2 * HOUR + 30), 'з 2 годин 30 секунд')
  })

  test('are left out at either end', () => {
    assert.equal(elapsedInWords(3 * HOUR), '3 години')
    assert.equal(elapsedInWords(4 * MINUTE + 22), '4 хвилини 22 секунди')
  })

  test('leave «0 секунд» when everything is zero', () => {
    assert.equal(elapsedInWords(0), '0 секунд')
    assert.equal(totalInWords(0), 'з 0 секунд')
  })

  test('a fraction of a second is not counted', () => {
    assert.equal(elapsedInWords(59.9), '59 секунд')
  })
})

describe('a position', () => {
  test('is the contract example', () => {
    assert.equal(positionInWords(12 * MINUTE + 30, 45 * MINUTE), '12 хвилин 30 секунд з 45 хвилин')
  })

  test('joins all three units on each side', () => {
    assert.equal(
      positionInWords(33 * MINUTE + 12, 3 * HOUR + 4 * MINUTE + 56),
      '33 хвилини 12 секунд з 3 годин 4 хвилин 56 секунд',
    )
    assert.equal(
      positionInWords(HOUR + 21 * MINUTE + 1, 21 * HOUR + 21 * MINUTE + 21),
      '1 година 21 хвилина 1 секунда з 21 години 21 хвилини 21 секунди',
    )
  })
})

describe('the clock', () => {
  test('has no hours below an hour', () => {
    assert.equal(clockTime(0), '0:00')
    assert.equal(clockTime(5), '0:05')
    assert.equal(clockTime(33 * MINUTE + 12), '33:12')
  })

  test('pads minutes and seconds once there are hours', () => {
    assert.equal(clockTime(3 * HOUR + 4 * MINUTE + 56), '3:04:56')
    assert.equal(clockTime(HOUR), '1:00:00')
  })
})
