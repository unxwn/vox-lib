import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { detentAt, isFold } from '../../src/player/sheetPosition.ts'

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
