import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { RELEASES, releaseDateInWords } from '../../src/changelog/releases.ts'
import { BOOK, showWholePage } from './pages'
import { heardText, waitForHydration } from './support'

/**
 * The «Що нового» page (025): every release newest first, each with its version heading,
 * its date in words and its changes, readable without scripts.
 */
test.describe("the what's new page", () => {
  test('headings are the page and then one per release, newest first', async ({ page }) => {
    await page.goto('/whats-new')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const headings = await page
      .getByRole('main')
      .getByRole('heading')
      .evaluateAll((all) =>
        all.map((heading) => ({
          level: Number(heading.tagName.slice(1)),
          text: (heading.textContent ?? '').trim(),
        })),
      )

    expect(headings).toEqual([
      { level: 1, text: 'Що нового' },
      ...RELEASES.map((release) => ({ level: 2, text: `Версія ${release.version}` })),
    ])
  })

  test('each release shows its date and its changes in order', async ({ page }) => {
    await page.goto('/whats-new')

    const sections = page.locator('section.whats-new__release')

    await expect(sections).toHaveCount(RELEASES.length)

    for (const [index, release] of RELEASES.entries()) {
      const section = sections.nth(index)
      const time = section.locator('time')

      await expect(time, `${release.version} has one date`).toHaveCount(1)
      await expect(time).toHaveAttribute('datetime', release.date)
      await expect(time).toHaveText(releaseDateInWords(release.date))
      await expect(section.locator('ul > li'), `${release.version} lists its changes`).toHaveText([
        ...release.changes,
      ])
    }
  })

  test('carries the trail Головна, Що нового', async ({ page }) => {
    await page.goto('/whats-new')

    await expect(
      page.getByRole('navigation', { name: 'Навігаційний ланцюжок' }).locator('li'),
    ).toHaveText(['Головна', 'Що нового'])
  })

  for (const width of [390, 1024, 1440]) {
    test(`has no critical or serious accessibility violations at ${width} pixels`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/whats-new')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await showWholePage(page)

      const { violations } = await new AxeBuilder({ page }).analyze()
      const blocking = violations.filter(
        (violation) => violation.impact === 'critical' || violation.impact === 'serious',
      )

      expect(blocking.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])
    })
  }

  test.describe('without scripts', () => {
    test.use({ javaScriptEnabled: false })

    test('shows every release and every change', async ({ page }) => {
      await page.goto('/whats-new')

      for (const release of RELEASES) {
        await expect(
          page.getByRole('heading', { level: 2, name: `Версія ${release.version}` }),
        ).toBeVisible()

        for (const change of release.changes) {
          await expect(page.getByText(change, { exact: true })).toBeVisible()
        }
      }
    })
  })
})

/**
 * The footer's version (025): on every page, one link, named from the same list the page
 * draws, reachable by keyboard and present without scripts.
 */
test.describe("the footer's version", () => {
  const name = `Версія ${RELEASES[0].version}, Що нового`

  for (const path of ['/', '/books', `/books/${BOOK}`, '/sign-in', '/no-such-page-exists']) {
    test(`${path} has one link to what's new, heard as its name`, async ({ page }) => {
      await page.goto(path)

      const links = page.getByRole('contentinfo').getByRole('link', { name })

      await expect(links).toHaveCount(1)
      await expect(links).toHaveAttribute('href', '/whats-new')
      expect(await heardText(links)).toBe(name)
    })
  }

  test('opens «Що нового» from the keyboard', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)

    await page.getByRole('contentinfo').getByRole('link', { name }).focus()
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/\/whats-new$/)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Що нового')
  })

  test('is at least 44 by 44 pixels', async ({ page }) => {
    await page.goto('/')

    const box = await page.getByRole('contentinfo').getByRole('link', { name }).boundingBox()

    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
  })

  test.describe('without scripts', () => {
    test.use({ javaScriptEnabled: false })

    for (const path of ['/', '/whats-new']) {
      test(`${path} still has the link`, async ({ page }) => {
        await page.goto(path)

        await expect(page.getByRole('contentinfo').getByRole('link', { name })).toHaveAttribute(
          'href',
          '/whats-new',
        )
      })
    }
  })
})
