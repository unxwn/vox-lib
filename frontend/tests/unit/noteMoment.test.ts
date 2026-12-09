import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  clampMoment,
  NUDGES,
  nudge,
  parseClock,
  PREVIEW_SECONDS,
  sliderDelta,
  sliderMax,
} from '../../src/notes/moment.ts'

/**
 * The moment editor's arithmetic (013 research R4 and R5): what a typed time
 * means, where a nudge or a key may take the moment, and the slider's grid.
 */

describe('parseClock', () => {
  test('reads minutes and seconds, with or without surrounding space', () => {
    assert.equal(parseClock('0:05'), 5)
    assert.equal(parseClock('32:50'), 1970)
    assert.equal(parseClock(' 32:50 '), 1970)
  })

  test('takes a full stop in place of the colon', () => {
    assert.equal(parseClock('32.50'), 1970)
  })

  test('lets the minutes run past an hour and reads hours when there are three parts', () => {
    assert.equal(parseClock('75:10'), 4510)
    assert.equal(parseClock('1:02:30'), 3750)
  })

  test('refuses what is not a time', () => {
    for (const text of [
      '',
      '   ',
      'abc',
      '1:60',
      '1:2',
      '1:60:00',
      '1:02:60',
      '-1:00',
      '1:02:30:00',
      '12',
    ]) {
      assert.equal(parseClock(text), null, `«${text}»`)
    }
  })
})

describe('clampMoment', () => {
  test('keeps a moment inside the chapter', () => {
    assert.equal(clampMoment(5000, 4510), 4510)
    assert.equal(clampMoment(-3, 100), 0)
    assert.equal(clampMoment(40, 100), 40)
  })
})

describe('nudge', () => {
  test("moves by the step and stops at the chapter's edges", () => {
    assert.equal(nudge(33, -5, 100), 28)
    assert.equal(nudge(3, -5, 100), 0)
    assert.equal(nudge(98, 5, 100), 100)
  })

  test('offers the four steps the contract names, and a preview of three seconds', () => {
    assert.deepEqual([...NUDGES], [-15, -5, 5, 15])
    assert.equal(PREVIEW_SECONDS, 3)
  })
})

describe('sliderDelta', () => {
  test('maps the arrows to five seconds and Shift with them to fifteen', () => {
    assert.equal(sliderDelta('ArrowLeft', false), -5)
    assert.equal(sliderDelta('ArrowDown', false), -5)
    assert.equal(sliderDelta('ArrowRight', false), 5)
    assert.equal(sliderDelta('ArrowUp', false), 5)
    assert.equal(sliderDelta('ArrowLeft', true), -15)
    assert.equal(sliderDelta('ArrowDown', true), -15)
    assert.equal(sliderDelta('ArrowRight', true), 15)
    assert.equal(sliderDelta('ArrowUp', true), 15)
  })

  test('maps the page keys to a minute and Home and End to the edges', () => {
    assert.equal(sliderDelta('PageDown', false), -60)
    assert.equal(sliderDelta('PageUp', false), 60)
    assert.equal(sliderDelta('Home', false), 'start')
    assert.equal(sliderDelta('End', false), 'end')
  })

  test('leaves every other key alone', () => {
    assert.equal(sliderDelta('a', false), undefined)
    assert.equal(sliderDelta('Tab', false), undefined)
  })
})

describe('sliderMax', () => {
  test("rounds the chapter's length up to the grid", () => {
    assert.equal(sliderMax(4512), 4515)
    assert.equal(sliderMax(4510), 4510)
    assert.equal(sliderMax(0), 0)
  })
})
