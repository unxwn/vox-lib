import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, test } from 'node:test'

/**
 * 004 FR-032: catalogue pages must be readable without scripts.
 *
 * `catalogue-page.tsx` is a `clientLoader` today, because React Router refuses a
 * `loader` on a route that prerendering emits no document for, and four books
 * against a page size of twenty leave no address for it. The day the catalogue
 * outgrows one page, page two exists and, read in the browser, is blank without
 * scripts. Until now that obligation lived in a comment and in CLAUDE.md, and in
 * nothing that fails. This is the thing that fails.
 *
 * Both numbers are read from where they are written, so neither can drift from
 * what the site really does.
 */

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

/** The books that will be listed: every one in the seed files that is published. */
function publishedBooks(booksJson: string): number {
  const books: { publicationState: string }[] = JSON.parse(booksJson)

  return books.filter((book) => book.publicationState === 'Published').length
}

/** `PageRequest.FixedPageSize`, as the backend declares it. */
function pageSize(source: string): number {
  const found = /\bFixedPageSize\s*=\s*(\d+)\s*;/.exec(source)

  assert.ok(found, 'PageRequest.cs no longer declares FixedPageSize = <number>; update this test')

  return Number(found[1])
}

/** Whether a route module exports a server-side `loader`, comments and `clientLoader` aside. */
function exportsLoader(source: string): boolean {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

  return /\bexport\s+(?:async\s+)?(?:function|const)\s+loader\b/.test(code)
}

describe('the catalogue outgrowing one page (004 T116, FR-032)', () => {
  test('a catalogue larger than a page serves its pages from `loader`, not `clientLoader`', () => {
    const books = publishedBooks(read('../../../backend/src/VoxLib.Dal/Seed/books.json'))
    const size = pageSize(read('../../../backend/src/VoxLib.Model/Common/PageRequest.cs'))

    if (books <= size) {
      return
    }

    assert.ok(
      exportsLoader(read('../../src/routes/catalogue-page.tsx')),
      `The seed holds ${books} published books and a page holds ${size}, so catalogue page two now ` +
        'exists. In frontend/src/routes/catalogue-page.tsx change `export async function clientLoader` ' +
        'back to `export async function loader`: as a clientLoader the page is rendered in the ' +
        'browser only, and without scripts it is empty (004 FR-032). `catalogue-paths.mjs` then ' +
        'emits the page addresses, which is what React Router needs to accept a loader on it.',
    )
  })

  describe('the checks themselves', () => {
    test('counts only published books', () => {
      const books = [{ publicationState: 'Published' }, { publicationState: 'Draft' }]

      assert.equal(publishedBooks(JSON.stringify(books)), 1)
    })

    test('reads the page size from the declaration', () => {
      assert.equal(pageSize('public const int FixedPageSize = 20;'), 20)
    })

    test('tells `loader` from `clientLoader` and from a comment that names it', () => {
      assert.equal(exportsLoader('export async function loader() {}'), true)
      assert.equal(exportsLoader('export const loader = async () => {}'), true)
      assert.equal(exportsLoader('export async function clientLoader() {}'), false)
      assert.equal(
        exportsLoader(
          '/** becomes `export async function loader` */\nexport async function clientLoader() {}',
        ),
        false,
      )
    })
  })
})
