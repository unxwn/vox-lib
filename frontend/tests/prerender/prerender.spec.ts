import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { withoutFixtures } from './catalogue-read'
import { RELEASES, releaseDateInWords } from '../../src/changelog/releases.ts'

/**
 * Assertions about what the build emitted, rather than about a running browser.
 *
 * FR-028 has two halves and this is the first: a page that was never generated
 * cannot be indexed. The account screens are personal to one person and are
 * deliberately absent from the prerender list, so the build must emit no
 * document for any of them, and must emit the single-page fallback that serves
 * them instead.
 *
 * The fallback assertion is the one that matters operationally. Nothing in this
 * repository serves the built frontend yet, and whatever eventually does has to
 * answer unknown paths with that file rather than a 404, or every account screen
 * will fail to load on a fresh visit in production while working perfectly in
 * development.
 */
const build = 'build/client'

const accountRoutes = [
  'register',
  'confirm',
  'sign-in',
  'forgot-password',
  'reset-password',
  'library',
]

test.describe('what the build emits', () => {
  test.skip(
    !existsSync(`${build}/index.html`),
    'Run pnpm --filter frontend build first: these assertions are about build output.',
  )

  for (const route of accountRoutes) {
    test(`no document is generated for /${route}`, () => {
      expect(
        existsSync(`${build}/${route}/index.html`),
        `/${route} is personal to one person and must not be prerendered. FR-028.`,
      ).toBe(false)
    })
  }

  test('the single-page fallback exists, so the account screens can be served at all', () => {
    // Written to __spa-fallback.html rather than index.html because / is itself
    // prerendered as the catalogue.
    expect(existsSync(`${build}/__spa-fallback.html`)).toBe(true)
  })

  test('the catalogue is still prerendered with its content in the document', () => {
    const document = readFileSync(`${build}/index.html`, 'utf8')

    // The account work must not have disturbed the reason 001 prerenders at all.
    expect(document).toContain('<title>')
    expect(document.length).toBeGreaterThan(1000)
  })
})

/** A document's readable text: tags dropped, entities decoded, whitespace collapsed. */
const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function textOf(document: string): string {
  const body = document
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
      if (name.startsWith('#x')) return String.fromCodePoint(parseInt(name.slice(2), 16))
      if (name.startsWith('#')) return String.fromCodePoint(Number(name.slice(1)))

      return entities[name.toLowerCase()] ?? whole
    })

  return squash(body)
}

function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/**
 * FR-032 and SC-012: the pages that are meant to be readable without running a
 * script actually were emitted, and carry their content rather than a shell.
 *
 * Checked against what the API says exists rather than against a list written
 * here, so the build and the catalogue cannot drift apart without this noticing.
 */
test.describe('the documents the build emits for readers', () => {
  test.skip(
    !existsSync(`${build}/index.html`),
    'Run pnpm --filter frontend build first: these assertions are about build output.',
  )

  const apiOrigin = process.env.VOXLIB_API_ORIGIN ?? 'http://localhost:5080'

  test('the landing page, the catalogue and the about page are real documents', () => {
    for (const [name, path] of [
      ['the landing page', 'index.html'],
      ['the catalogue', 'books/index.html'],
      ['the about page', 'about/index.html'],
      ["the what's new page", 'whats-new/index.html'],
    ]) {
      expect(existsSync(`${build}/${path}`), `${name} is emitted as a document`).toBe(true)
    }

    // Content, not a shell: a document that exists but carries nothing is
    // exactly as useless to a crawler as no document at all.
    expect(readFileSync(`${build}/books/index.html`, 'utf8')).toContain('Каталог аудіокниг')
    expect(readFileSync(`${build}/index.html`, 'utf8')).toContain('бібліотека українських')

    const whatsNew = textOf(readFileSync(`${build}/whats-new/index.html`, 'utf8'))

    expect(whatsNew).toContain('Що нового')
    expect(whatsNew).toContain(`Версія ${RELEASES[0].version}`)
    expect(whatsNew).toContain(releaseDateInWords(RELEASES[0].date))
  })

  test("every emitted document carries the footer's version link (025 SC-002, FR-013)", () => {
    function documents(directory: string): string[] {
      return readdirSync(directory).flatMap((name) => {
        const path = `${directory}/${name}`

        if (statSync(path).isDirectory()) {
          return documents(path)
        }

        return name === 'index.html' ? [path] : []
      })
    }

    const found = documents(build)

    expect(found.length).toBeGreaterThan(1)

    for (const path of found) {
      const document = readFileSync(path, 'utf8')

      expect(document, path).toContain('href="/whats-new"')
      expect(textOf(document), path).toContain(`Версія ${RELEASES[0].version}`)
    }
  })

  test('every published book has its own document, carrying its own title', async ({ request }) => {
    const response = await request.get(`${apiOrigin}/api/books`)
    const page = (await response.json()) as { items: { slug: string; title: string }[] }

    expect(page.items.length, 'the catalogue holds books to check').toBeGreaterThan(0)

    for (const book of withoutFixtures(page.items)) {
      const file = `${build}/books/${book.slug}/index.html`

      expect(existsSync(file), `${book.slug} is emitted as a document`).toBe(true)
      expect(readFileSync(file, 'utf8'), `${book.slug} carries its own title`).toContain(book.title)
    }
  })

  test('every published book has its title and description as text in its document', async ({
    request,
  }) => {
    const response = await request.get(`${apiOrigin}/api/books`)
    const page = (await response.json()) as { items: { slug: string; title: string }[] }

    for (const { slug, title } of withoutFixtures(page.items)) {
      const book = (await (await request.get(`${apiOrigin}/api/books/${slug}`)).json()) as {
        description: string | null
      }

      expect(book.description, `${slug} has a description to find`).toBeTruthy()

      const text = textOf(readFileSync(`${build}/books/${slug}/index.html`, 'utf8'))

      expect(text, `${slug} carries its title as text`).toContain(squash(title))
      expect(text, `${slug} carries its description as text`).toContain(squash(book.description!))
    }
  })

  test('every author has their own document, carrying their own name', async ({ request }) => {
    const response = await request.get(`${apiOrigin}/api/authors`)
    const index = (await response.json()) as { items: { slug: string; name: string }[] }

    expect(index.items.length, 'the catalogue credits somebody').toBeGreaterThan(0)
    expect(existsSync(`${build}/authors/index.html`), 'the author index is emitted').toBe(true)

    for (const author of withoutFixtures(index.items)) {
      const file = `${build}/authors/${author.slug}/index.html`

      expect(existsSync(file), `${author.slug} is emitted as a document`).toBe(true)
      expect(readFileSync(file, 'utf8'), `${author.slug} carries their name`).toContain(author.name)
    }
  })

  test('the landing page carries nothing of the signed-in section (008 SC-006)', () => {
    // «Продовжити слухати» is on the page only for a signed-in person with a
    // book in progress, and is drawn in the browser. The document is the
    // visitor's, and has to be the same as it was before the section existed.
    const document = readFileSync(`${build}/index.html`, 'utf8')

    expect(document).not.toContain('Продовжити слухати')
    expect(document).not.toContain('Уся моя бібліотека')
    expect(document).not.toContain('landing__continue')
  })

  test('the landing page carries both shelves as markup, with no arrival animation (024 FR-012)', () => {
    // Read before any script runs: the shelves are the same for every visitor, so
    // they are in the document, as the catalogue's own cards are. Counted as markup,
    // because the hydration data repeats every title.
    const document = readFileSync(`${build}/index.html`, 'utf8')

    for (const text of ['Радимо послухати', 'Нові надходження', 'Увесь каталог']) {
      expect(document, `${text} is in the landing page`).toContain(text)
    }

    for (const title of [
      'Стратегія і тактика лідерства',
      'Щоденник сотника Устима',
      'Євген Коновалець. Ода вождизму',
      'Людина на перехресті',
    ]) {
      expect(document, `${title} is on a shelf`).toContain(title)
    }

    expect(document.match(/class="landing__shelf"/g)).toHaveLength(2)
    expect(document.match(/<li class="book-card/g)).toHaveLength(4)
    expect(document).toContain('href="/books/stratehiia-i-taktyka-liderstva"')

    // 020 FR-019: an animation also runs on a first paint, so nothing a document
    // already holds may carry one.
    const shelves = document.slice(document.indexOf('class="landing__shelf"'))

    expect(shelves.slice(0, shelves.indexOf('</main>'))).not.toMatch(/\barrives\b/)
  })

  test('the search results are not emitted, because they depend on a query', () => {
    expect(existsSync(`${build}/search/index.html`)).toBe(false)
  })

  test('no prerendered document contains a waiting state (020 FR-019)', () => {
    // A skeleton, the navigation bar, a hidden image, a pending button and an
    // arrival's fade are all drawn in the browser. One of them in a document would
    // show on every first paint and to every visitor without scripts, and an
    // animation also runs on a first paint, so `arrives` must never be there.
    // Matched as a class or an attribute, not as a word: a book's description may
    // use the word.
    const waiting = /class="[^"]*\b(skeleton|nav-progress|arrives)\b|\bdata-(reveal|fill|pending)\b/

    function documents(directory: string): string[] {
      return readdirSync(directory).flatMap((name) => {
        const path = `${directory}/${name}`

        if (statSync(path).isDirectory()) {
          return documents(path)
        }

        return name === 'index.html' ? [path] : []
      })
    }

    const found = documents(build)

    expect(found.length).toBeGreaterThan(1)

    for (const path of found) {
      expect(readFileSync(path, 'utf8'), path).not.toMatch(waiting)
    }
  })

  test('both typefaces are preloaded in the landing page (020 R11)', () => {
    const document = readFileSync(`${build}/index.html`, 'utf8')

    for (const face of ['fixel-text', 'fixel-display']) {
      expect(document).toMatch(
        new RegExp(`<link[^>]*rel="preload"[^>]*href="/fonts/${face}\\.woff2"`),
      )
    }
  })
})
