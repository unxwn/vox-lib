import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { detentAt, isFold, willFold } from '../../src/player/sheetPosition.ts'

/** 022 data-model.md section 2: the resting place from the scroll position, and the fold. */

describe('detentAt', () => {
  // The sheet's top at 844 (a dismiss area one screen tall), the list's at 1500.
  const sheetTop = 844
  const listTop = 1500
  const middle = (sheetTop + listTop) / 2

  test('is the player before the middle', () => {
    assert.equal(detentAt(sheetTop, sheetTop, listTop), 'player')
    assert.equal(detentAt(middle - 1, sheetTop, listTop), 'player')
  })

  test('is the list exactly on the middle and past it', () => {
    assert.equal(detentAt(middle, sheetTop, listTop), 'list')
    assert.equal(detentAt(listTop, sheetTop, listTop), 'list')
  })

  test('works without a dismiss area', () => {
    assert.equal(detentAt(0, 0, 600), 'player')
    assert.equal(detentAt(300, 0, 600), 'list')
  })
})

describe('isFold', () => {
  test('folds at the top of the scroll, with a dismiss area, once placed', () => {
    assert.equal(isFold(0, 844, true), true)
  })

  test('allows one pixel and a half at the edge', () => {
    assert.equal(isFold(1, 844, true), true)
    assert.equal(isFold(1.5, 844, true), false)
  })

  test('never folds without a dismiss area', () => {
    assert.equal(isFold(0, 0, true), false)
  })

  test('never folds before the sheet is placed', () => {
    assert.equal(isFold(0, 844, false), false)
  })

  test('does not fold from the resting places', () => {
    assert.equal(isFold(844, 844, true), false)
    assert.equal(isFold(1500, 844, true), false)
  })
})

describe('willFold', () => {
  // The dismiss area ends at 844: its middle with the sheet is 422.
  test('folds a release before the middle that is not heading back to the sheet', () => {
    assert.equal(willFold(300, 844, true, -40), true)
    assert.equal(willFold(300, 844, true, 0), true)
    assert.equal(willFold(421, 844, true, -1), true)
  })

  test('does not fold a release heading back toward the sheet', () => {
    assert.equal(willFold(300, 844, true, 12), false)
  })

  test('gives up a pull let go at or past the middle', () => {
    assert.equal(willFold(422, 844, true, -40), false)
    assert.equal(willFold(844, 844, true, -40), false)
    assert.equal(willFold(1200, 844, true, -40), false)
  })

  test('never folds without a dismiss area, or before the sheet is placed', () => {
    assert.equal(willFold(0, 0, true, -1), false)
    assert.equal(willFold(300, 844, false, -1), false)
  })
})
