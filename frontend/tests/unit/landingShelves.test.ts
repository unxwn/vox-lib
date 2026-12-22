import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { landingShelves } from '../../src/catalogue/landingShelves.ts'

/**
 * Which shelves the home page draws and which carries «Увесь каталог»
 * (024 FR-009, FR-011, acceptance 1.4 and 2.3). The built page's shelves cannot
 * be emptied from a browser test, so the cases live here.
 */

function book(slug: string) {
  return {
    slug,
    title: slug,
    authors: [],
    cover: null,
    chapterCount: 1,
    totalRunningTimeSeconds: 60,
    hasRecording: false,
  }
}

const A = book('a')
const B = book('b')
const C = book('c')

describe('landingShelves', () => {
  test('both lists give two shelves, the link on the second only', () => {
    const shelves = landingShelves({ recommended: [A, B], newArrivals: [C] })

    assert.deepEqual(
      shelves.map((shelf) => [shelf.title, shelf.withCatalogueLink]),
      [
        ['Радимо послухати', false],
        ['Нові надходження', true],
      ],
    )
    assert.deepEqual(shelves[0]?.books, [A, B])
    assert.deepEqual(shelves[1]?.books, [C])
  })

  test('only recommendations give one shelf, which carries the link', () => {
    const shelves = landingShelves({ recommended: [A], newArrivals: [] })

    assert.deepEqual(
      shelves.map((shelf) => [shelf.title, shelf.withCatalogueLink]),
      [['Радимо послухати', true]],
    )
  })

  test('only new arrivals give one shelf, which carries the link', () => {
    const shelves = landingShelves({ recommended: [], newArrivals: [B, C] })

    assert.deepEqual(
      shelves.map((shelf) => [shelf.title, shelf.withCatalogueLink]),
      [['Нові надходження', true]],
    )
    assert.deepEqual(shelves[0]?.books, [B, C])
  })

  test('neither gives no shelf and no link', () => {
    assert.deepEqual(landingShelves({ recommended: [], newArrivals: [] }), [])
  })
})
