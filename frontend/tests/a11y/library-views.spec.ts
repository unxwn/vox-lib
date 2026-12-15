import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type Route } from '@playwright/test'
import { recordPause, writeNote } from './library-fixture'
import { BOOK, COMPILED_BOOK, uncheckedContrast } from './pages'
import { signIn } from './session-fixture'
import { heardText, waitForHydration } from './support'

/**
 * 021 User Story 2: the library's history and notes across books (FR-025 to FR-028,
 * contracts/ui.md section 11). One account holds entries on two books; a second
 * holds nothing. Both are signed in once for the file.
 */

const STATE = 'test-results/library-views-state.json'
const EMPTY_STATE = 'test-results/library-views-empty-state.json'
const HISTORY = '/library/history'
const NOTES = '/library/notes'

async function open(page: Page, path: string) {
  await page.goto(path)
  await waitForHydration(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Моя бібліотека' })).toBeVisible()
}

function entries(page: Page) {
  return page.locator('.library-entry')
}

test.describe('a person with listening and notes on two books', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()

    await signIn(page)

    const now = Date.now()

    // BOOK is the newer of the two, so it comes first in the history and in the notes.
    await recordPause(
      context,
      COMPILED_BOOK,
      { chapterPosition: 1, offsetSeconds: 30 },
      new Date(now - 120_000),
    )
    await recordPause(
      context,
      BOOK,
      { chapterPosition: 2, offsetSeconds: 125 },
      new Date(now - 60_000),
    )
    await writeNote(context, COMPILED_BOOK, {
      chapterPosition: 1,
      offsetSeconds: 10,
      text: 'Перша нотатка',
    })
    await writeNote(context, BOOK, {
      chapterPosition: 2,
      offsetSeconds: 125,
      text: 'Друга нотатка',
    })
    await writeNote(context, BOOK, { chapterPosition: 1, offsetSeconds: 5, text: 'Третя нотатка' })

    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test('the bar of views names the current one on each view', async ({ page }) => {
    for (const [path, current] of [
      ['/library', 'Книжки'],
      [HISTORY, 'Історія'],
      [NOTES, 'Нотатки'],
    ] as const) {
      await open(page, path)

      const nav = page.getByRole('navigation', { name: 'Розділи бібліотеки' })

      await expect(nav.getByRole('link')).toHaveText(['Книжки', 'Історія', 'Нотатки'])
      await expect(nav.locator('[aria-current="page"]')).toHaveText(current)
    }
  })

  test('document titles name the view', async ({ page }) => {
    await open(page, HISTORY)
    await expect(page).toHaveTitle(/^Історія прослуховування · Моя бібліотека · /)
    await open(page, NOTES)
    await expect(page).toHaveTitle(/^Мої нотатки · Моя бібліотека · /)
  })

  test('the trail is one step deeper than the library', async ({ page }) => {
    await open(page, HISTORY)

    const trail = page.getByRole('navigation', { name: 'Навігаційний ланцюжок' })

    await expect(trail.getByRole('link')).toHaveText(['Головна', 'Моя бібліотека'])
    await expect(trail.locator('[aria-current="page"]')).toHaveText('Історія')
  })

  test('the history lists both books newest first under today, and an entry leads to its chapter', async ({
    page,
  }) => {
    await open(page, HISTORY)

    await expect(page.getByRole('heading', { level: 2, name: 'Сьогодні' })).toBeVisible()
    await expect(entries(page)).toHaveCount(2)

    const first = entries(page).nth(0)
    const second = entries(page).nth(1)

    await expect(first.getByRole('link')).toHaveAttribute('href', new RegExp(`${BOOK}#chapter-2$`))
    await expect(second.getByRole('link')).toHaveAttribute(
      'href',
      new RegExp(`${COMPILED_BOOK}#chapter-1$`),
    )
    await expect(first.locator('.library-cover')).toHaveAttribute('aria-hidden', 'true')

    await first.getByRole('link').click()
    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}#chapter-2$`))
  })

  test('the notes are two groups, the book changed last first, each with moments that lead to chapters', async ({
    page,
  }) => {
    await open(page, NOTES)

    const groups = page.locator('.library-book')

    await expect(groups).toHaveCount(2)

    const heading = groups.nth(0).getByRole('heading', { level: 2 })
    const link = heading.getByRole('link')

    // The link is named by the title alone; the count is heard after it, outside it.
    await expect(link).toHaveAttribute('href', `/books/${BOOK}#notes`)
    await expect(link).not.toContainText('нотаток')
    expect(await heardText(heading)).toMatch(/, нотаток: 2$/)
    await expect(
      groups.nth(1).getByRole('heading', { level: 2 }).getByRole('link'),
    ).toHaveAttribute('href', `/books/${COMPILED_BOOK}#notes`)

    // In book order: chapter 1 before chapter 2.
    await expect(groups.nth(0).locator('.library-note__text')).toHaveText([
      'Третя нотатка',
      'Друга нотатка',
    ])

    const moment = groups.nth(0).locator('.library-note__moment').nth(1)

    await expect(moment).toHaveAttribute('href', new RegExp(`${BOOK}#chapter-2$`))
    expect(await heardText(moment)).toMatch(/, 2:05$/)
    await moment.click()
    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}#chapter-2$`))
  })

  for (const [name, path, read, failed] of [
    ['history', HISTORY, '/api/account/listening-history', 'Не вдалося завантажити історію.'],
    ['notes', NOTES, '/api/account/notes', 'Не вдалося завантажити нотатки.'],
  ] as const) {
    test(`a failed ${name} read says so, and the retry reads again`, async ({ page }) => {
      let fail = true

      await page.route(
        (url) => url.pathname === read,
        (route) => (fail ? route.fulfill({ status: 500 }) : route.fallback()),
      )

      await open(page, path)
      await expect(page.getByRole('heading', { level: 2, name: failed })).toBeVisible()

      fail = false
      await page.getByRole('button', { name: 'Спробувати ще раз' }).click()

      await expect(page.getByRole('heading', { level: 2, name: failed })).toHaveCount(0)
      await expect(page.getByRole('heading', { level: 1, name: 'Моя бібліотека' })).toBeFocused()
      await expect(page.locator('.library-entry, .library-book').first()).toBeVisible()
    })
  }

  for (const [name, path, read, failed] of [
    ['history', HISTORY, '/api/account/listening-history', 'Не вдалося завантажити історію.'],
    ['notes', NOTES, '/api/account/notes', 'Не вдалося завантажити нотатки.'],
  ] as const) {
    test(`a ${name} retry that fails again still leaves focus on the page heading (SC-002)`, async ({
      page,
    }) => {
      await page.route(
        (url) => url.pathname === read,
        (route) => route.fulfill({ status: 500 }),
      )

      await open(page, path)
      await expect(page.getByRole('heading', { level: 2, name: failed })).toBeVisible()

      await page.getByRole('button', { name: 'Спробувати ще раз' }).click()

      await expect(page.getByRole('heading', { level: 2, name: failed })).toBeVisible()
      await expect(page.getByRole('heading', { level: 1, name: 'Моя бібліотека' })).toBeFocused()
    })
  }

  test('«Показати ще» appends the second page of the history and focuses its first entry', async ({
    page,
  }) => {
    await page.route(
      (url) => url.pathname === '/api/account/listening-history',
      async (route: Route) => {
        const cursor = new URL(route.request().url()).searchParams.get('cursor')
        // The second page is made from the first, which the real API answers.
        const first = new URL(route.request().url())

        first.searchParams.delete('cursor')

        const real = (await (await route.fetch({ url: first.toString() })).json()) as {
          items: { bookSlug: string; event: { id: string; endedAt: string; occurredAt: string } }[]
          books: unknown[]
          next: string | null
        }

        if (cursor === null) {
          await route.fulfill({ json: { ...real, next: 'second' } })

          return
        }

        const older = new Date(Date.now() - 86_400_000 * 2).toISOString()

        await route.fulfill({
          json: {
            ...real,
            items: real.items.map((item) => ({
              ...item,
              event: { ...item.event, id: crypto.randomUUID(), endedAt: older, occurredAt: older },
            })),
            next: null,
          },
        })
      },
    )

    await open(page, HISTORY)
    await expect(entries(page)).toHaveCount(2)

    await page.getByRole('button', { name: 'Показати ще' }).click()

    await expect(entries(page)).toHaveCount(4)
    await expect(entries(page).nth(2).getByRole('link')).toBeFocused()
    await expect(page.getByRole('button', { name: 'Показати ще' })).toHaveCount(0)
  })

  test('«Показати ще» appends the second page of the notes and focuses its first book', async ({
    page,
  }) => {
    await page.route(
      (url) => url.pathname === '/api/account/notes',
      async (route: Route) => {
        const asked = new URL(route.request().url()).searchParams.get('page')
        const first = new URL(route.request().url())

        first.searchParams.set('page', '1')

        const real = (await (await route.fetch({ url: first.toString() })).json()) as {
          items: { book: { slug: string; title: string }; notes: { id: string }[] }[]
        }

        if (asked === '1') {
          await route.fulfill({ json: { ...real, hasMore: true } })

          return
        }

        await route.fulfill({
          json: {
            hasMore: false,
            items: real.items.map((group) => ({
              ...group,
              book: {
                ...group.book,
                slug: `${group.book.slug}-2`,
                title: `${group.book.title} (2)`,
              },
              notes: group.notes.map((note) => ({ ...note, id: crypto.randomUUID() })),
            })),
          },
        })
      },
    )

    await open(page, NOTES)
    await expect(page.locator('.library-book')).toHaveCount(2)

    await page.getByRole('button', { name: 'Показати ще' }).click()

    await expect(page.locator('.library-book')).toHaveCount(4)
    await expect(page.locator('.library-book__link').nth(2)).toBeFocused()
    await expect(page.getByRole('button', { name: 'Показати ще' })).toHaveCount(0)
  })

  test('a book that moved to the front between the pages is drawn once, not twice', async ({
    page,
  }) => {
    await page.route(
      (url) => url.pathname === '/api/account/notes',
      async (route: Route) => {
        const asked = new URL(route.request().url()).searchParams.get('page')
        const first = new URL(route.request().url())

        first.searchParams.set('page', '1')

        const real = (await (await route.fetch({ url: first.toString() })).json()) as {
          items: unknown[]
        }

        // The second page repeats the first page's last book, as it does when another
        // device wrote a note between the two reads.
        await route.fulfill({
          json:
            asked === '1'
              ? { ...real, hasMore: true }
              : { hasMore: false, items: [real.items.at(-1)] },
        })
      },
    )

    await open(page, NOTES)
    await expect(page.locator('.library-book')).toHaveCount(2)

    await page.getByRole('button', { name: 'Показати ще' }).click()

    await expect(page.getByRole('button', { name: 'Показати ще' })).toHaveCount(0)
    await expect(page.locator('.library-book')).toHaveCount(2)
  })

  for (const [name, path] of [
    ['history', HISTORY],
    ['notes', NOTES],
  ] as const) {
    for (const width of [1440, 390]) {
      test(`the ${name} view has no critical or serious finding at ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await open(page, path)
        await expect(page.locator('.library-entry, .library-book').first()).toBeVisible()

        const results = await new AxeBuilder({ page }).analyze()

        expect(
          results.violations.filter(
            (violation) => violation.impact === 'critical' || violation.impact === 'serious',
          ),
        ).toEqual([])
        expect(await uncheckedContrast(page, results.incomplete)).toEqual([])
      })
    }

    test(`the ${name} view does not scroll sideways at 320`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await open(page, path)
      await expect(page.locator('.library-entry, .library-book').first()).toBeVisible()

      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      ).toBe(true)
    })
  }
})

test.describe('a person with nothing yet', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })

    await signIn(await context.newPage())
    await context.storageState({ path: EMPTY_STATE })
    await context.close()
  })

  test.use({ storageState: EMPTY_STATE })

  test('sees the empty states, each with a way to the catalogue', async ({ page }) => {
    await open(page, HISTORY)
    await expect(page.getByRole('heading', { level: 2, name: 'Історія порожня' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Перейти до каталогу' })).toHaveAttribute(
      'href',
      '/books',
    )

    await open(page, NOTES)
    await expect(page.getByRole('heading', { level: 2, name: 'Нотаток поки немає' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Перейти до каталогу' })).toHaveAttribute(
      'href',
      '/books',
    )
  })
})

test.describe('somebody who is signed out', () => {
  test.use({ storageState: undefined })

  for (const path of [HISTORY, NOTES]) {
    test(`${path} offers the way in, back to the same view`, async ({ page }) => {
      await open(page, path)

      await expect(
        page.getByRole('heading', { level: 2, name: 'Увійдіть, щоб побачити свою бібліотеку' }),
      ).toBeVisible()
      await expect(
        page.locator('#main').getByRole('link', { name: 'Увійти', exact: true }),
      ).toHaveAttribute('href', `/sign-in?returnTo=${path}`)
    })
  }
})
