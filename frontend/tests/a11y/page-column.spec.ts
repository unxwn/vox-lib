import { expect, test } from '@playwright/test'
import { PAGES_IN_SCOPE } from './pages'

/**
 * The content column is never wider than what it holds.
 *
 * Its fill is the flat ground, opaque so axe stops there (see contrast.spec.ts),
 * so every pixel of width it has beyond its content is a band of plain ground
 * without the gutters' decoration. Twice a page shipped with one: a 960px panel
 * left-aligned in the 1240px column on the front page, and the 594px account
 * forms centred in it. Neither fails an accessibility rule and neither is
 * visible in a narrow viewport, so this measures it at each width.
 *
 * Every region in the column has to reach both of its edges, less the trail's
 * inset (`--space-4`, 16px). The trail itself is exempt: it is text on the
 * column's fill, not a region.
 *
 * And the text of a panel fills it (2026-12-08: the panels are as wide as the
 * catalogue's, the whole column). A paragraph capped narrower than its panel is
 * the same empty band, moved inside the panel, so each paragraph's box has to
 * reach the panel's content width.
 */
const INSET = 16
const FILL_TOLERANCE = 2
const WIDTHS = [1440, 1024, 390]

for (const width of WIDTHS) {
  for (const { name, path, settled } of PAGES_IN_SCOPE) {
    test(`at ${width}px, ${name} fills its column`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(path)
      await expect(page.locator(settled).first()).toBeVisible()

      const gaps = await page.evaluate((tolerance) => {
        const column = document.querySelector('.page-column')

        if (column === null) {
          return []
        }

        const outer = column.getBoundingClientRect()

        return [...column.children]
          .filter((child) => !child.matches('.breadcrumbs'))
          .map((child) => {
            const inner = child.getBoundingClientRect()
            const style = getComputedStyle(child)
            const content =
              child.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)

            const textPanel = child.matches('.catalogue:not(.catalogue--cards), .account')
            // Prose only: a paragraph in a flex or grid cell is sized by its
            // cell, and a status or a list of links by what it holds.
            const narrow = textPanel
              ? [...child.querySelectorAll('p')]
                  .filter((paragraph) => {
                    const parent = getComputedStyle(paragraph.parentElement!).display

                    return (
                      parent === 'block' &&
                      paragraph.closest('.status, .account__links, .field') === null
                    )
                  })
                  .map((paragraph) => ({
                    text: (paragraph.textContent ?? '').slice(0, 30),
                    width: Math.round(paragraph.getBoundingClientRect().width),
                  }))
                  .filter((paragraph) => paragraph.width < Math.round(content) - tolerance)
              : []

            return {
              region: child.className,
              textPanel,
              narrow,
              content: Math.round(content),
              left: Math.round(inner.left - outer.left),
              right: Math.round(outer.right - inner.right),
            }
          })
      }, FILL_TOLERANCE)

      for (const gap of gaps) {
        expect(gap.left, `${gap.region}: plain ground to its left`).toBeLessThanOrEqual(INSET)
        expect(gap.right, `${gap.region}: plain ground to its right`).toBeLessThanOrEqual(INSET)

        expect(
          gap.narrow,
          `${gap.region}: a paragraph stops short of the panel's ${gap.content}px`,
        ).toEqual([])
      }
    })
  }
}

/**
 * FR-041, SC-006: at 320 by 640 nothing scrolls sideways on the account screens, the
 * feedback form, the library's views or the 404.
 */
const NARROW = [
  '/sign-in',
  '/register',
  '/confirm',
  '/forgot-password',
  '/reset-password',
  '/feedback',
  '/library',
  '/library/history',
  '/library/notes',
  '/no-such-page-exists',
]

for (const path of NARROW) {
  test(`at 320px, ${path} does not scroll sideways`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto(path)
    await expect(page.locator('main h1').first()).toBeVisible()

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0)
  })
}
