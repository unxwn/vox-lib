import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { isJump, samePlace, type Place } from '../../src/history/places.ts'
import type { NamedChapters } from '../../src/player/chapterNames.ts'
import {
  cleared,
  heard,
  HEARD_STEP_CAP_MS,
  jumped,
  offerSentence,
  used,
  WAY_BACK_NONE,
  wayBackPieces,
  type WayBack,
} from '../../src/history/wayBack.ts'

/**
 * Research R1 and R2, and data-model.md "Way back state transitions": what is a
 * jump, and the one value the way back is, with plain places.
 */

const at = (chapterPosition: number, offsetSeconds: number): Place => ({
  chapterPosition,
  offsetSeconds,
})

function offered(state: WayBack) {
  assert.equal(state.kind, 'offered')

  return state as Extract<WayBack, { kind: 'offered' }>
}

describe('what is a jump', () => {
  test('another chapter is, at any offsets', () => {
    assert.equal(isJump(at(1, 100), at(2, 100)), true)
    assert.equal(isJump(at(4, 0), at(3, 3000)), true)
  })

  test('the same chapter is from 31 seconds apart, in either direction', () => {
    assert.equal(isJump(at(2, 100), at(2, 131)), true)
    assert.equal(isJump(at(2, 131), at(2, 100)), true)
  })

  test('the same chapter is not at 30 seconds or at none', () => {
    assert.equal(isJump(at(2, 100), at(2, 130)), false)
    assert.equal(isJump(at(2, 100), at(2, 100)), false)
  })

  test('samePlace is the same chapter within a tolerance', () => {
    assert.equal(samePlace(at(1, 10), at(1, 15), 5), true)
    assert.equal(samePlace(at(1, 10), at(1, 16), 5), false)
    assert.equal(samePlace(at(1, 10), at(2, 10), 5), false)
  })
})

describe('the transitions', () => {
  test('a jump from nothing offers the way back to where it left', () => {
    const state = offered(jumped(WAY_BACK_NONE, at(4, 1630), at(2, 185)))

    assert.equal(state.direction, 'back')
    assert.deepEqual(state.target, at(4, 1630))
    assert.deepEqual(state.from, at(2, 185))
    assert.equal(state.heardMs, 0)
  })

  test('a second jump replaces the target and starts the minute again', () => {
    const first = heard(jumped(WAY_BACK_NONE, at(4, 1630), at(2, 185)), 1_500)
    const state = offered(jumped(first, at(2, 185), at(6, 40)))

    assert.deepEqual(state.target, at(2, 185))
    assert.deepEqual(state.from, at(6, 40))
    assert.equal(state.direction, 'back')
    assert.equal(state.heardMs, 0)
  })

  test('using it offers the way forward to the place just left', () => {
    const back = jumped(WAY_BACK_NONE, at(4, 1630), at(2, 185))
    const forward = offered(used(back, at(2, 190)))

    assert.equal(forward.direction, 'forward')
    assert.deepEqual(forward.target, at(2, 190))
    assert.deepEqual(forward.from, at(4, 1630))
    assert.equal(forward.heardMs, 0)
  })

  test('using it again offers the way back', () => {
    const back = jumped(WAY_BACK_NONE, at(4, 1630), at(2, 185))
    const again = offered(used(used(back, at(2, 190)), at(4, 1631)))

    assert.equal(again.direction, 'back')
    assert.deepEqual(again.target, at(4, 1631))
  })

  test('using nothing offered stays nothing', () => {
    assert.deepEqual(used(WAY_BACK_NONE, at(1, 1)), WAY_BACK_NONE)
  })

  test('a minute of hearing ends it, and not a millisecond before', () => {
    let state = jumped(WAY_BACK_NONE, at(4, 1630), at(2, 185))

    // 29 full steps make 58 000 ms, and the last 1 999 ms make 59 999.
    for (let step = 0; step < 29; step++) {
      state = heard(state, HEARD_STEP_CAP_MS)
    }

    state = heard(state, HEARD_STEP_CAP_MS - 1)
    assert.equal(offered(state).heardMs, 59_999)
    assert.equal(heard(state, 1).kind, 'none')
  })

  test('one step is capped, so a tab that wakes late does not count its sleep', () => {
    const state = heard(jumped(WAY_BACK_NONE, at(4, 1630), at(2, 185)), 10_000)

    assert.equal(HEARD_STEP_CAP_MS, 2_000)
    assert.equal(offered(state).heardMs, HEARD_STEP_CAP_MS)
  })

  test('hearing nothing, or a negative time, adds nothing', () => {
    const state = jumped(WAY_BACK_NONE, at(4, 1630), at(2, 185))

    assert.equal(offered(heard(state, 0)).heardMs, 0)
    assert.equal(offered(heard(state, -50)).heardMs, 0)
  })

  test('hearing with nothing offered stays nothing', () => {
    assert.deepEqual(heard(WAY_BACK_NONE, 1000), WAY_BACK_NONE)
  })

  test('cleared is nothing', () => {
    assert.deepEqual(cleared(), WAY_BACK_NONE)
  })
})

describe('the words', () => {
  const TITLES = [
    'Вступ',
    'Частина 1, розділ 1',
    'Частина 1, розділ 2',
    'Частина 1, розділ 3',
    'Частина 2, розділ 1',
    'Частина 2, розділ 2',
    'Частина 2, розділ 3',
    'Частина 2, розділ 4',
  ]
  const EIGHT: NamedChapters = {
    chapters: TITLES.map((title, index) => ({ position: index + 1, title })),
  }
  const ONE: NamedChapters = { chapters: [{ position: 1, title: 'Повний запис' }] }

  test('another chapter is named by its title, after the time', () => {
    assert.deepEqual(wayBackPieces(at(3, 1630), 2, EIGHT), [
      'Повернутися до 27:10',
      'Частина 1, розділ 2',
    ])
    assert.deepEqual(wayBackPieces(at(1, 3723), 4, EIGHT), ['Повернутися до 1:02:03', 'Вступ'])
  })

  test('the same chapter names only the time', () => {
    assert.deepEqual(wayBackPieces(at(3, 1630), 3, EIGHT), ['Повернутися до 27:10'])
  })

  test('the time is a clock, with hours from an hour', () => {
    assert.deepEqual(wayBackPieces(at(1, 185), 1, EIGHT), ['Повернутися до 3:05'])
  })

  test('a book of one chapter never names it', () => {
    assert.deepEqual(wayBackPieces(at(1, 1630), 1, ONE), ['Повернутися до 27:10'])
  })

  test('the offer sentence adds the lead, a comma and a full stop', () => {
    assert.equal(
      offerSentence(at(3, 1630), 2, EIGHT),
      'Можна повернутися до 27:10, Частина 1, розділ 2.',
    )
    assert.equal(offerSentence(at(3, 1630), 3, EIGHT), 'Можна повернутися до 27:10.')
    assert.equal(offerSentence(at(1, 1630), 1, ONE), 'Можна повернутися до 27:10.')
  })
})
