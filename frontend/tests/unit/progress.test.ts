import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { bookProgress, type BookProgress } from '../../src/catalogue/progress.ts'

/**
 * Every rule in data-model.md section 2. The book is the real one's shape:
 * eight chapters, listed out of order on purpose, because the rules follow the
 * chapter positions and not the order the list arrives in.
 */

const BOOK = {
  chapters: [
    { position: 3, runningTimeSeconds: 6355 },
    { position: 1, runningTimeSeconds: 1660 },
    { position: 2, runningTimeSeconds: 11096 },
    { position: 4, runningTimeSeconds: 3661 },
    { position: 5, runningTimeSeconds: 3715 },
    { position: 6, runningTimeSeconds: 3954 },
    { position: 7, runningTimeSeconds: 7056 },
    { position: 8, runningTimeSeconds: 6757 },
  ],
}

const TOTAL = 44254

function at(chapterPosition: number, offsetSeconds: number, finished = false) {
  return { chapterPosition, offsetSeconds, finished }
}

function started(progress: BookProgress) {
  assert.equal(progress.kind, 'started')

  return progress as Extract<BookProgress, { kind: 'started' }>
}

describe('bookProgress', () => {
  test('no position is nothing to show', () => {
    assert.deepEqual(bookProgress(BOOK, null), { kind: 'none' })
  })

  test('a position in a chapter the book does not have is unknown', () => {
    assert.deepEqual(bookProgress(BOOK, at(9, 30)), { kind: 'unknown' })
  })

  test('a position at the very start reads 1%: the person has begun', () => {
    const progress = started(bookProgress(BOOK, at(1, 0)))

    assert.equal(progress.percent, 1)
    assert.equal(progress.stopped, 1)
    assert.deepEqual(progress.chapters.get(1), { partial: 1 })
  })

  test('a few seconds read 1%', () => {
    assert.equal(started(bookProgress(BOOK, at(1, 5))).percent, 1)
  })

  test('one second before the end reads 99%, never 100', () => {
    const progress = started(bookProgress(BOOK, at(8, 6756)))

    assert.equal(progress.percent, 99)
    assert.deepEqual(progress.chapters.get(8), { partial: 99 })
  })

  test('the end of the last chapter without the finished flag still reads 99%', () => {
    assert.equal(started(bookProgress(BOOK, at(8, 6757))).percent, 99)
  })

  test('the share is what comes before the position, over the whole book', () => {
    // 27:40 of the introduction, then 754 seconds into chapter 2.
    const progress = started(bookProgress(BOOK, at(2, 754)))

    assert.equal(progress.percent, Math.round(((1660 + 754) / TOTAL) * 100))
    assert.equal(progress.percent, 5)
  })

  test('finished reads 100%, every chapter complete, and nothing stopped', () => {
    const progress = bookProgress(BOOK, at(8, 6757, true))

    assert.equal(progress.kind, 'finished')

    if (progress.kind !== 'finished') {
      return
    }

    assert.equal(progress.percent, 100)
    assert.equal(progress.chapters.size, 8)
    assert.ok([...progress.chapters.values()].every((state) => state === 'complete'))
    assert.equal('stopped' in progress, false)
  })

  test('chapters before the stopped one are complete, it is partial, and later ones are none', () => {
    const progress = started(bookProgress(BOOK, at(3, 6355 / 2)))

    assert.equal(progress.stopped, 3)
    assert.equal(progress.chapters.get(1), 'complete')
    assert.equal(progress.chapters.get(2), 'complete')
    assert.deepEqual(progress.chapters.get(3), { partial: 50 })

    for (const position of [4, 5, 6, 7, 8]) {
      assert.equal(progress.chapters.get(position), 'none', `chapter ${position}`)
    }
  })

  test('the offset is clamped to the chapter it is in', () => {
    const past = started(bookProgress(BOOK, at(1, 1660 + 3600)))

    // Counted as the end of the introduction, not an hour into chapter 2.
    assert.equal(past.percent, Math.round((1660 / TOTAL) * 100))
    assert.deepEqual(past.chapters.get(1), { partial: 99 })
    assert.equal(past.chapters.get(2), 'none')

    const before = started(bookProgress(BOOK, at(2, -30)))

    assert.equal(before.percent, Math.round((1660 / TOTAL) * 100))
    assert.deepEqual(before.chapters.get(2), { partial: 1 })
  })

  test('a book with no chapters shows nothing, finished or not', () => {
    assert.deepEqual(bookProgress({ chapters: [] }, at(1, 0)), { kind: 'none' })
    assert.deepEqual(bookProgress({ chapters: [] }, at(1, 0, true)), { kind: 'none' })
  })
})
