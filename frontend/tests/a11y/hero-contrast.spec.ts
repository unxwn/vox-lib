import { expect, test, type Page } from '@playwright/test'
import { decodePng, luminance, luminanceOf } from './colour'
import { BOOK } from './pages'
import { waitForHydration } from './support'

/**
 * FR-019: every piece of text in the book page's hero meets its contrast floor
 * whatever the cover behind it, measured on the rendered pixels (006 research
 * R4).
 *
 * axe cannot do this. The hero's backdrop is a blurred copy of the cover, and
 * axe stops at a background image and reports the text over it as incomplete,
 * which is why contrast.spec.ts excuses `.book-hero` and nothing else. This is
 * what that excuse rests on, and it is stricter than axe would be: it does not
 * use the book's own cover but the worst ones there can be, a pure white one
 * and a fully saturated one, served in place of the real cover.
 *
 * For each text box in the hero it takes the text's computed colour, then
 * screenshots the hero with all text made transparent, so what is left under
 * each box is only what the text sits on, and computes the WCAG ratio against
 * every pixel there. The lowest ratio has to clear 4.5, or 3 for large text.
 */

const BOOK_PATH = `/books/${BOOK}`
const COVERS = new RegExp(`/vox-lib-covers/covers/${BOOK}-\\d+\\.webp$`)

const FIXTURES = [
  { name: 'a pure white cover', fill: '#ffffff' },
  { name: 'a saturated yellow cover', fill: '#ffff00' },
  { name: 'a saturated magenta cover', fill: '#ff00ff' },
]

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'phone', width: 390, height: 1600 },
]

type TextBox = {
  text: string
  x: number
  y: number
  width: number
  height: number
  colour: string
  large: boolean
}

function ratio(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/** Every line box of visible text in the hero, with the colour it is drawn in. */
async function textBoxes(page: Page): Promise<TextBox[]> {
  return page.evaluate(() => {
    const hero = document.querySelector('.book-hero')

    if (hero === null) {
      return []
    }

    const boxes: TextBox[] = []
    const walker = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT)

    while (walker.nextNode()) {
      const node = walker.currentNode
      const text = (node.textContent ?? '').trim()
      const element = node.parentElement

      // Visually hidden text is not drawn, so it has no contrast to meet.
      if (text === '' || element === null || element.closest('.visually-hidden') !== null) {
        continue
      }

      const style = getComputedStyle(element)

      if (style.visibility !== 'visible') {
        continue
      }

      const size = parseFloat(style.fontSize)
      const weight = Number(style.fontWeight)
      const range = document.createRange()
      range.selectNodeContents(node)

      for (const rect of range.getClientRects()) {
        if (rect.width < 1 || rect.height < 1) {
          continue
        }

        boxes.push({
          text,
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
          colour: style.color,
          // WCAG's large text: 24 px, or 18.66 px and bold.
          large: size >= 24 || (size >= 18.66 && weight >= 700),
        })
      }
    }

    return boxes
  })
}

for (const viewport of VIEWPORTS) {
  for (const fixture of FIXTURES) {
    test(`hero text clears its floor over ${fixture.name} (${viewport.name})`, async ({ page }) => {
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="240">' +
        `<rect width="160" height="240" fill="${fixture.fill}"/></svg>`

      await page.route(COVERS, (route) =>
        route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg }),
      )
      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      await page.goto(BOOK_PATH)
      await waitForHydration(page)

      // The visitor's explanation, open, so its text is measured too.
      const listen = page.getByRole('main').locator('.listen__button')
      await listen.click()
      await expect(listen).toHaveAttribute('aria-expanded', 'true')
      await page.mouse.move(0, 0)

      // The backdrop is drawn from the fixture, and has arrived.
      const backdrop = page.locator('.book-hero__backdrop')
      await expect(backdrop).toHaveCount(1)
      await backdrop.evaluate(async (element) => {
        const url = /url\("?(.*?)"?\)/.exec(getComputedStyle(element).backgroundImage)?.[1]
        const image = new Image()
        image.src = url ?? ''
        await image.decode()
      })
      await page.evaluate(() => document.fonts.ready)

      const hero = (await page.locator('.book-hero').boundingBox())!
      expect(hero.y + hero.height, 'the whole hero is in the viewport').toBeLessThanOrEqual(
        viewport.height,
      )

      const boxes = await textBoxes(page)
      expect(boxes.length, 'the hero has text to measure').toBeGreaterThan(8)

      // Only what is under the text from here on.
      await page.addStyleTag({
        content:
          '.book-hero, .book-hero * { color: transparent !important; ' +
          '-webkit-text-fill-color: transparent !important; text-shadow: none !important; ' +
          'text-decoration-color: transparent !important; }',
      })

      // The backdrop really is there: a patch of the hero with no text on it is
      // lighter than the plain ground, or this would be measuring nothing.
      const ground = luminanceOf(
        await page.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue('--ground').trim(),
        ),
      )

      let pixels = decodePng(await page.screenshot({ type: 'png' }))
      const patch = () => {
        const x = Math.round(hero.x + hero.width - 8)
        const y = Math.round(hero.y + hero.height / 2)
        const at = (y * pixels.width + x) * 4

        return luminance(pixels.data[at], pixels.data[at + 1], pixels.data[at + 2])
      }

      for (let attempt = 0; attempt < 20 && patch() < ground * 1.5; attempt++) {
        await page.waitForTimeout(100)
        pixels = decodePng(await page.screenshot({ type: 'png' }))
      }

      expect(
        patch(),
        `the backdrop from ${fixture.name} is drawn behind the hero (luminance above the ground)`,
      ).toBeGreaterThan(ground * 1.5)

      const failures: string[] = []

      for (const box of boxes) {
        const text = luminanceOf(box.colour)
        const floor = box.large ? 3 : 4.5
        let worst = Number.POSITIVE_INFINITY

        const left = Math.max(0, Math.floor(box.x))
        const top = Math.max(0, Math.floor(box.y))
        const right = Math.min(pixels.width, Math.ceil(box.x + box.width))
        const bottom = Math.min(pixels.height, Math.ceil(box.y + box.height))

        for (let y = top; y < bottom; y++) {
          for (let x = left; x < right; x++) {
            const at = (y * pixels.width + x) * 4
            const under = luminance(pixels.data[at], pixels.data[at + 1], pixels.data[at + 2])

            worst = Math.min(worst, ratio(text, under))
          }
        }

        if (worst < floor) {
          failures.push(`«${box.text.slice(0, 40)}» ${box.colour}: ${worst.toFixed(2)} < ${floor}`)
        }
      }

      expect(
        failures,
        `FR-019. Hero text over ${fixture.name} below its contrast floor. The backdrop's ` +
          'darkening (--player-backdrop) and the scrim over it (--hero-scrim) are what ' +
          'bound it; one of them has weakened.',
      ).toEqual([])
    })
  }
}
