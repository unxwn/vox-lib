import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  CHAPTERS_ANCHOR_ID,
  chapterAnchorId,
  chapterFromHash,
  chapterHref,
} from '../../src/catalogue/chapterAnchor.ts'

/** 016 data-model.md section 4: the address that names a chapter on the book page. */

describe('the chapter address', () => {
  test('a row is chapter-<position>, and the list has its own', () => {
    assert.equal(chapterAnchorId(3), 'chapter-3')
    assert.equal(CHAPTERS_ANCHOR_ID, 'chapters')
  })

  test('a link names the chapter, or the list when the chapter has gone', () => {
    assert.equal(
      chapterHref('stratehiia-i-taktyka-liderstva', 3),
      '/books/stratehiia-i-taktyka-liderstva#chapter-3',
    )
    assert.equal(chapterHref('a b', null), '/books/a%20b#chapters')
  })

  test('a hash names a chapter only as #chapter-<positive integer>', () => {
    assert.equal(chapterFromHash('#chapter-3'), 3)
    assert.equal(chapterFromHash('#chapter-12'), 12)

    for (const hash of [
      '',
      '#',
      '#chapters',
      '#chapter-0',
      '#chapter-03',
      '#chapter-x',
      '#chapter-3a',
      'chapter-3',
      '#main',
    ]) {
      assert.equal(chapterFromHash(hash), null, hash)
    }
  })
})
