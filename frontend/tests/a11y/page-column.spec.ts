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
 * And a panel of text is no wider than a line of prose (`--measure-prose`,
 * 45rem), because the prose inside it stops there: a wider panel is the same
 * empty band, moved inside the panel.
 */
const INSET = 16
const MEASURE = 720
const WIDTHS = [1440, 1024, 390]

for (const width of WIDTHS) {
  for (const { name, path, settled } of PAGES_IN_SCOPE) {
    test(`at ${width}px, ${name} fills its column`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto(path)
      await expect(page.locator(settled).first()).toBeVisible()

      const gaps = await page.evaluate(() => {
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

            return {
              region: child.className,
              textPanel: child.matches('.catalogue:not(.catalogue--cards), .account'),
              content: Math.round(content),
              left: Math.round(inner.left - outer.left),
              right: Math.round(outer.right - inner.right),
            }
          })
      })

      for (const gap of gaps) {
        expect(gap.left, `${gap.region}: plain ground to its left`).toBeLessThanOrEqual(INSET)
        expect(gap.right, `${gap.region}: plain ground to its right`).toBeLessThanOrEqual(INSET)

        if (gap.textPanel) {
          expect(gap.content, `${gap.region}: wider than its text`).toBeLessThanOrEqual(MEASURE)
        }
      }
    })
  }
}
