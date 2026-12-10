import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  GONE_CHAPTER,
  chapterCounter,
  chapterTitle,
  joinHeard,
  joinShown,
  namesChapter,
  placePieces,
  type NamedChapters,
} from '../../src/player/chapterNames.ts'

/** 016 data-model.md section 1: one module names a chapter, and the one-chapter rule is its own. */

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

/** The same chapters in another order: titles are found by position, not by index. */
const SHUFFLED: NamedChapters = {
  chapters: [3, 1, 2, 4, 5, 6, 7, 8].map((position) => ({
    position,
    title: TITLES[position - 1],
  })),
}

const ONE: NamedChapters = { chapters: [{ position: 1, title: 'Повний запис' }] }

describe('a chapter by its title', () => {
  test('found by position, in whatever order the book lists it', () => {
    assert.equal(chapterTitle(EIGHT, 3), 'Частина 1, розділ 2')
    assert.equal(chapterTitle(SHUFFLED, 3), 'Частина 1, розділ 2')
  })

  test('a chapter the book no longer has is named as gone', () => {
    assert.equal(chapterTitle(EIGHT, 99), 'розділ, якого вже немає')
    assert.equal(chapterTitle(EIGHT, 99), GONE_CHAPTER)
  })
})

describe('whether a chapter is named at all', () => {
  test('not in a book of one chapter, when it is that chapter', () => {
    assert.equal(namesChapter(EIGHT, 1), true)
    assert.equal(namesChapter(ONE, 1), false)
    assert.equal(namesChapter(ONE, 2), true)
  })
})

describe('a place', () => {
  test('is the title and the time, or the time alone in a book of one chapter', () => {
    assert.deepEqual(placePieces(EIGHT, { chapterPosition: 3, offsetSeconds: 354 }), [
      'Частина 1, розділ 2',
      '5:54',
    ])
    assert.deepEqual(placePieces(ONE, { chapterPosition: 1, offsetSeconds: 3753 }), ['1:02:33'])
  })

  test('in a chapter that is gone, says so', () => {
    assert.deepEqual(placePieces(ONE, { chapterPosition: 2, offsetSeconds: 0 }), [
      'розділ, якого вже немає',
      '0:00',
    ])
  })

  test('never holds a chapter number, only the title', () => {
    for (let position = 1; position <= 8; position++) {
      const [first] = placePieces(EIGHT, { chapterPosition: position, offsetSeconds: 1 })

      assert.equal(first, TITLES[position - 1])
    }
  })

  test('is shown with a dot and heard with a comma', () => {
    assert.equal(joinShown(['a', 'b']), 'a · b')
    assert.equal(joinHeard(['a', 'b']), 'a, b')
    assert.equal(joinShown(['a']), 'a')
  })
})

describe('the counter under the slider', () => {
  test('is «3 з 8», and absent for one chapter or a chapter that is not there', () => {
    assert.equal(chapterCounter(EIGHT, 3), '3 з 8')
    assert.equal(chapterCounter(EIGHT, 8), '8 з 8')
    assert.equal(chapterCounter(ONE, 1), null)
    assert.equal(chapterCounter(EIGHT, 99), null)
  })
})
