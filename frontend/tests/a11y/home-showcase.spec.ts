import AxeBuilder from '@axe-core/playwright'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { showWholePage } from './pages'
import { signIn } from './session-fixture'
import { onBuiltSite, waitForHydration } from './support'

/**
 * 024: the home page as a showcase. «Радимо послухати» holds the books the owner
 * marked, in the owner's order; «Нові надходження» holds the newest others, with
 * «Увесь каталог» at its end. Both are in the page as it is delivered.
 *
 * The exact books are asserted only on the built site. Browser fixtures insert
 * books with an addition time of now, so while one exists on the dev server it
 * is the newest book and leads «Нові надходження» (024 R7); there the specs
 * assert the rules, against what `/api/showcase` answers.
 */

const RECOMMENDED = 'Радимо послухати'
const NEW = 'Нові надходження'

const RECOMMENDED_TITLES = [
  'Стратегія і тактика лідерства',
  'Щоденник сотника Устима. Як козаки Кавказ воювали',
]
const NEW_TITLES = [
  'Євген Коновалець. Ода вождизму',
  'Людина на перехресті. Роздуми про екзистенційний інтелект',
]

type Summary = { slug: string; title: string }
type Shelves = { recommended: Summary[]; newArrivals: Summary[] }

async function readShelves(request: APIRequestContext): Promise<Shelves> {
  const response = await request.get('/api/showcase')

  expect(response.ok(), 'the showcase is read').toBe(true)

  return (await response.json()) as Shelves
}

function shelf(page: Page, name: string) {
  return page.getByRole('region', { name, exact: true })
}

function titles(page: Page, name: string) {
  return shelf(page, name).getByRole('heading', { level: 3 }).allInnerTexts()
}

test.describe('the home page showcase', () => {
  test("«Радимо послухати» is a named region after the buttons, holding the books in the owner's order", async ({
    page,
    request,
  }) => {
    await page.goto('/')

    const region = shelf(page, RECOMMENDED)

    await expect(region).toBeVisible()
    await expect(region.getByRole('heading', { level: 2, name: RECOMMENDED })).toBeVisible()

    // After the two buttons, in the DOM as on the screen (FR-001, FR-014).
    await expect(page.locator('.landing__actions + .landing__shelf')).toHaveCount(1)
    await expect(page.locator('.landing__shelf').first()).toHaveAccessibleName(RECOMMENDED)

    if (onBuiltSite) {
      expect(await titles(page, RECOMMENDED)).toEqual(RECOMMENDED_TITLES)
    } else {
      const { recommended } = await readShelves(request)

      expect(recommended.length).toBeGreaterThan(0)
      expect(await titles(page, RECOMMENDED)).toEqual(recommended.map((book) => book.title))
    }

    // One link per card, named by its title (FR-010).
    await expect(
      region.getByRole('heading', { level: 3 }).first().getByRole('link'),
    ).toHaveAttribute('href', /^\/books\/[a-z0-9-]+$/)
  })

  test('«Нові надходження» follows it, and no book is on both shelves', async ({
    page,
    request,
  }) => {
    await page.goto('/')

    const names = await page
      .locator('.landing > .landing__shelf')
      .evaluateAll((sections) =>
        sections.map((section) => section.querySelector('h2')?.textContent ?? ''),
      )

    expect(names, 'the shelves, in order').toEqual([RECOMMENDED, NEW])

    const recommended = await titles(page, RECOMMENDED)
    const arrivals = await titles(page, NEW)

    if (onBuiltSite) {
      expect(arrivals).toEqual(NEW_TITLES)
    } else {
      const shelves = await readShelves(request)

      expect(arrivals.length).toBeLessThanOrEqual(4)
      expect(recommended.length).toBeLessThanOrEqual(8)
      expect(arrivals).toEqual(shelves.newArrivals.map((book) => book.title))
    }

    expect(
      recommended.filter((title) => arrivals.includes(title)),
      'no book is on both shelves',
    ).toEqual([])

    const hrefs = await page
      .locator('.landing__shelf .book-card__title a')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')))

    expect(new Set(hrefs).size, 'no book appears twice on the page').toBe(hrefs.length)
  })

  test('«Увесь каталог» is with «Нові надходження», leads to the catalogue and is the only one', async ({
    page,
  }) => {
    await page.goto('/')
    await waitForHydration(page)

    await expect(page.getByRole('link', { name: 'Увесь каталог' })).toHaveCount(1)
    await expect(shelf(page, RECOMMENDED).getByRole('link', { name: 'Увесь каталог' })).toHaveCount(
      0,
    )

    const link = shelf(page, NEW).getByRole('link', { name: 'Увесь каталог' })

    await expect(link).toHaveAttribute('href', '/books')
    await link.click()
    await expect(page).toHaveURL(/\/books$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Каталог')
  })

  test('one Tab from «Про проєкт» reaches the first recommended book', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)

    await page.locator('.landing__actions').getByRole('link', { name: 'Про проєкт' }).focus()
    await page.keyboard.press('Tab')

    await expect(
      shelf(page, RECOMMENDED).getByRole('heading', { level: 3 }).first().getByRole('link'),
    ).toBeFocused()
  })

  test('keeps the heading, the lead and both buttons, in their order, above the shelves', async ({
    page,
  }) => {
    await page.goto('/')

    const order = await page
      .locator('.landing > *')
      .evaluateAll((children) => children.map((child) => child.className || child.tagName))

    expect(order.slice(0, 4)).toEqual([
      'catalogue__heading',
      'landing__lead',
      'about__example',
      'landing__actions',
    ])
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Аудіокниги українською')
    await expect(page.locator('.landing__actions a')).toHaveText([
      'Переглянути каталог',
      'Про проєкт',
    ])
  })

  test('is the same for a signed-in listener', async ({ page, browser, request }) => {
    // The built site's pages are fixed, so the two visits can be compared with each other. On the
    // dev server a fixture another spec inserts between two loads changes «Нові надходження», so
    // each visit is compared with one read of the API taken in the same step instead.
    async function shelves(visitor: Page) {
      const seen = [await titles(visitor, RECOMMENDED), await titles(visitor, NEW)]

      if (onBuiltSite) return { seen, expected: undefined }

      const answer = await readShelves(request)

      return {
        seen,
        expected: [
          answer.recommended.map((book) => book.title),
          answer.newArrivals.map((book) => book.title),
        ],
      }
    }

    await page.goto('/')
    const before = await shelves(page)

    const context = await browser.newContext({ storageState: undefined })
    const signed = await context.newPage()

    await signIn(signed)
    await signed.goto('/')
    await waitForHydration(signed)
    await expect(signed.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    const after = await shelves(signed)

    expect(before.seen, 'the anonymous visit shows what the API answered').toEqual(
      before.expected ?? before.seen,
    )
    expect(after.seen, 'the signed-in visit shows what the API answered').toEqual(
      after.expected ?? before.seen,
    )
    await context.close()
  })

  test('nothing on a shelf announces or takes focus on its own', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()

    await expect(
      page.locator('.landing__shelf').locator('[role="status"], [role="alert"], [aria-live]'),
    ).toHaveCount(0)
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY')
  })

  test('fits at 390 px with two cards to a row', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 })
    await page.goto('/')
    await waitForHydration(page)

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'no horizontal scrolling',
    ).toBe(true)

    for (const grid of await page.locator('.landing__shelf .book-grid').all()) {
      const columns = await grid.evaluate(
        (element) => getComputedStyle(element).gridTemplateColumns.split(' ').length,
      )

      expect(columns, 'two cards to a row').toBe(2)
    }
  })

  for (const width of [1440, 1024, 390]) {
    test(`has no serious violation and no unchecked contrast in the shelves at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      await waitForHydration(page)
      await expect(page.locator('.landing__shelf .book-card').first()).toBeVisible()
      await showWholePage(page, width)

      const { violations, incomplete } = await new AxeBuilder({ page }).analyze()

      expect(
        violations
          .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
          .map((violation) => `${violation.id}: ${violation.help}`),
      ).toEqual([])
      expect(
        incomplete
          .filter((result) => result.id === 'color-contrast')
          .flatMap((result) => result.nodes)
          .filter(
            (node) => node.html.includes('book-card') || node.target.join(' ').includes('shelf'),
          )
          .map((node) => node.html.slice(0, 120)),
        'every contrast check in the shelves is decided',
      ).toEqual([])
    })
  }
})

// FR-012: the shelves are in the page as it is delivered.
test.describe('without scripts', () => {
  test.use({ javaScriptEnabled: false })

  test('both shelves, their cards and «Увесь каталог» are there, and the links work', async ({
    page,
  }) => {
    await page.goto('/')

    await expect(shelf(page, RECOMMENDED)).toBeVisible()
    await expect(shelf(page, NEW)).toBeVisible()
    await expect(shelf(page, RECOMMENDED).getByRole('heading', { level: 3 })).not.toHaveCount(0)

    const first = shelf(page, RECOMMENDED)
      .getByRole('heading', { level: 3 })
      .first()
      .getByRole('link')

    await expect(first).toHaveAttribute('href', /^\/books\/[a-z0-9-]+$/)
    await expect(shelf(page, NEW).getByRole('link', { name: 'Увесь каталог' })).toHaveAttribute(
      'href',
      '/books',
    )

    await first.click()
    await expect(page).toHaveURL(/\/books\/[a-z0-9-]+$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })
})
