import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { RELEASES, releaseDateInWords } from '../../src/changelog/releases.ts'
import { showWholePage } from './pages'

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
