import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { onBuiltSite, waitForHydration } from './support'

/**
 * 021 US7, FR-037 and FR-039: a page that throws while it is drawn still has the site
 * around it, and an address that matches nothing says so in the same card as the rest.
 */

/** Makes the About route's module throw while it renders, with no product code involved. */
async function breakAbout(page: Page) {
  await page.route('**/src/routes/about.tsx*', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: 'export default function About() { throw new Error("made to fail by a test") }\n',
    }),
  )
}

test.describe('a route that throws', () => {
  test.skip(
    onBuiltSite,
    'Breaks the route by answering its dev-server module address, which the built site does not have.',
  )

  test.beforeEach(async ({ page }) => {
    await breakAbout(page)
    await page.goto('/books')
    await waitForHydration(page)
    await page.getByRole('contentinfo').getByRole('link', { name: 'Про проєкт' }).click()
  })

  test('keeps the banner and the footer and says what to do', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1, name: 'Щось пішло не так' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('banner')).toBeVisible()
    await expect(page.getByRole('contentinfo')).toBeVisible()
    await expect(page.locator('main')).toContainText(
      'Сторінка не відкрилася через помилку на нашому боці. Спробуйте оновити її.',
    )

    const main = page.locator('main')

    await expect(main.getByRole('button', { name: 'Оновити сторінку' })).toBeVisible()
    await expect(main.getByRole('link', { name: 'На головну' })).toHaveAttribute('href', '/')
    await expect(main.getByRole('link', { name: 'Повідомити про помилку' })).toHaveAttribute(
      'href',
      '/feedback?kind=bug&from=%2Fabout',
    )
  })

  test('puts focus on the heading, as a page that arrived does', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1, name: 'Щось пішло не так' })).toBeFocused()
  })

  test('has no critical or serious accessibility violations', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1, name: 'Щось пішло не так' })).toBeVisible()

    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()

    expect(
      violations.filter((violation) => ['critical', 'serious'].includes(violation.impact ?? '')),
    ).toEqual([])
  })

  test('«Оновити сторінку» loads the page again', async ({ page }) => {
    await page.unroute('**/src/routes/about.tsx*')
    await page.getByRole('button', { name: 'Оновити сторінку' }).click()

    await expect(page.getByRole('heading', { level: 1, name: 'Про проєкт' })).toBeVisible()
  })
})

test.describe('an address that matches nothing', () => {
  test('is the 404 card, with the numeral drawn as decoration', async ({ page }) => {
    await page.goto('/no-such-page')
    await waitForHydration(page)

    const main = page.locator('main')

    await expect(
      page.getByRole('heading', { level: 1, name: 'Сторінку не знайдено' }),
    ).toBeVisible()
    await expect(main).toContainText('Можливо, посилання застаріло або сторінку перенесли.')

    const numeral = main.locator('.not-found__numeral')

    await expect(numeral).toHaveAttribute('aria-hidden', 'true')
    await expect(numeral).toHaveAttribute('data-numeral', '404')
    await expect(main.getByRole('link', { name: 'До каталогу' })).toHaveAttribute('href', '/books')
    await expect(main.getByRole('link', { name: 'На головну' })).toHaveAttribute('href', '/')
    await expect(main.getByRole('heading', { level: 2, name: 'Спробуйте пошукати' })).toBeVisible()
  })

  test('has no critical or serious accessibility violations', async ({ page }) => {
    await page.goto('/no-such-page')
    await waitForHydration(page)
    await expect(
      page.getByRole('heading', { level: 1, name: 'Сторінку не знайдено' }),
    ).toBeVisible()

    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()

    expect(
      violations.filter((violation) => ['critical', 'serious'].includes(violation.impact ?? '')),
    ).toEqual([])
  })

  test('a book and an author that are not there name what is missing', async ({ page }) => {
    await page.goto('/books/no-such-book')
    await expect(page.getByRole('heading', { level: 1, name: 'Книжку не знайдено' })).toBeVisible()

    await page.goto('/authors/no-such-author')
    await expect(page.getByRole('heading', { level: 1, name: 'Автора не знайдено' })).toBeVisible()
  })
})
