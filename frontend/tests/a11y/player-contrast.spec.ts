import { expect, test, type Page } from '@playwright/test'
import { decodePng, luminance, luminanceOf, type Pixels } from './colour'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { collapseButton, waitForHydration } from './support'

/**
 * 018 FR-012 to FR-015, SC-003: the stage of the expanded player, the block
 * from the heading down to the volume row, is a card in the cover's own colour over the
 * book's own blurred cover, and meets its contrast floors on the rendered
 * pixels whatever the cover.
 *
 * axe cannot measure it. The backdrop is an image, axe stops at a background
 * image and reports the text over it as incomplete, which is why
 * `uncheckedContrast()` excuses `.player__stage` and `.book-hero` and nothing
 * else. This is what that excuse rests on, and it is stricter than axe would be:
 * it serves the worst covers there can be, a pure white one and fully saturated
 * yellow and magenta ones, in place of the real cover.
 *
 * For every text box and every icon in the stage it takes the colour the thing
 * is drawn in, screenshots the view with the text, the icons and the sliders
 * made invisible, so what is left under each box is only what it sits on, and
 * computes the WCAG ratio against every pixel there. Text clears 4.5, or 3 when
 * large; icons and the slider clear 3. A patch of backdrop with nothing on it
 * proves the backdrop is really drawn, brighter than the ground and in the
 * cover's hue: without that, a near black backdrop would pass every floor. And
 * the focus ring keeps 3:1 against what is just outside it over the same covers.
 *
 * A failure names `--player-backdrop` and `--player-glass`, which bound it.
 */

const STATE = 'test-results/player-contrast-state.json'
const BOOK_PATH = `/books/${BOOK}`
const COVERS = new RegExp(`/vox-lib-covers/covers/${BOOK}-\\d+\\.webp$`)
const REGION = 'section[aria-label="Програвач"]'

type Fixture = { name: string; fill: string; hue: 'any' | 'magenta' | 'yellow' }

const FIXTURES: Fixture[] = [
  { name: 'a pure white cover', fill: '#ffffff', hue: 'any' },
  { name: 'a saturated yellow cover', fill: '#ffff00', hue: 'yellow' },
  { name: 'a saturated magenta cover', fill: '#ff00ff', hue: 'magenta' },
]

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, touch: false },
  { name: 'phone', width: 390, height: 844, touch: true },
]

type Measured = {
  label: string
  x: number
  y: number
  width: number
  height: number
  colour: string
  floor: number
}

function ratio(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

function at(pixels: Pixels, x: number, y: number): [number, number, number] {
  const index = (Math.round(y) * pixels.width + Math.round(x)) * 4

  return [pixels.data[index], pixels.data[index + 1], pixels.data[index + 2]]
}

/** Every text box, icon and slider in the stage, with the colour it is drawn in and the floor it owes. */
async function measured(page: Page): Promise<Measured[]> {
  return page.evaluate(() => {
    const stage = document.querySelector('.player__stage')

    if (stage === null) {
      return []
    }

    const out: Measured[] = []
    const action = getComputedStyle(document.documentElement).getPropertyValue('--action').trim()
    const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT)

    while (walker.nextNode()) {
      const node = walker.currentNode
      const text = (node.textContent ?? '').trim()
      const element = node.parentElement

      // Visually hidden text is not drawn, so it has no contrast to meet.
      if (text === '' || element === null || element.closest('.visually-hidden') !== null) {
        continue
      }

      // An svg's own text is measured with the icon it belongs to.
      if (element.closest('svg') !== null) {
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

        out.push({
          label: `text «${text.slice(0, 40)}»`,
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
          colour: style.color,
          // WCAG's large text: 24 px, or 18.66 px and bold.
          floor: size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5,
        })
      }
    }

    for (const icon of stage.querySelectorAll('button svg')) {
      const button = icon.closest('button')!
      const rect = icon.getBoundingClientRect()

      if (rect.width < 1 || rect.height < 1) {
        continue
      }

      out.push({
        label: `icon of «${button.getAttribute('aria-label')}»`,
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
        colour: getComputedStyle(button).color,
        floor: 3,
      })
    }

    for (const slider of stage.querySelectorAll('input[type="range"]')) {
      const rect = slider.getBoundingClientRect()

      out.push({
        label: `slider «${slider.getAttribute('aria-label') ?? ''}»`,
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
        colour: action,
        floor: 3,
      })
    }

    return out
  })
}

/** The ring's pixels against the 2 px just outside it, on the four sides of the focused element. */
async function ringContrast(page: Page, pixels: Pixels, locator: ReturnType<Page['locator']>) {
  const box = (await locator.boundingBox())!
  const { width, offset } = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement)

    return {
      width: parseFloat(style.getPropertyValue('--focus-width')),
      offset: parseFloat(style.getPropertyValue('--focus-offset')),
    }
  })
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  const ring = offset + width / 2
  const beyond = offset + width + 1

  const sides = [
    [cx, box.y - ring, cx, box.y - beyond],
    [cx, box.y + box.height + ring, cx, box.y + box.height + beyond],
    [box.x - ring, cy, box.x - beyond, cy],
    [box.x + box.width + ring, cy, box.x + box.width + beyond, cy],
  ]

  return Math.min(
    ...sides.map(([rx, ry, ox, oy]) => {
      const [r1, g1, b1] = at(pixels, rx, ry)
      const [r2, g2, b2] = at(pixels, ox, oy)

      return ratio(luminance(r1, g1, b1), luminance(r2, g2, b2))
    }),
  )
}

test.describe('the expanded player over the worst covers', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  for (const viewport of VIEWPORTS) {
    test.describe(viewport.name, () => {
      test.use({
        viewport: { width: viewport.width, height: viewport.height },
        hasTouch: viewport.touch,
        isMobile: viewport.touch,
      })

      for (const fixture of FIXTURES) {
        test(`the stage clears its floors over ${fixture.name}`, async ({ page }) => {
          const svg =
            '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="240">' +
            `<rect width="160" height="240" fill="${fixture.fill}"/></svg>`

          await page.route(COVERS, (route) =>
            route.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg }),
          )
          await page.goto(BOOK_PATH)
          await waitForHydration(page)
          await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()

          // The view opens itself from the book page's start control (014 FR-006).
          await page.getByRole('main').locator('.listen__button').click()
          await expect(collapseButton(page)).toBeVisible()
          await expect
            .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), {
              timeout: 10_000,
            })
            .toBe(false)
          await page
            .locator(`${REGION} .player__view`)
            .getByRole('button', { name: 'Пауза' })
            .click()
          await page.mouse.move(0, 0)

          // The backdrop is drawn from the fixture, and has arrived.
          const backdrop = page.locator('.player__backdrop')
          await expect(backdrop).toHaveCount(1)
          await backdrop.evaluate((element) => (element as HTMLImageElement).decode())
          await page.evaluate(() => document.fonts.ready)

          const boxes = await measured(page)

          expect(boxes.length, 'the stage has things to measure').toBeGreaterThan(12)

          const art = (await page.locator('.player__art').boundingBox())!
          const collapse = (await collapseButton(page).boundingBox())!

          // The focus ring first, with everything still drawn: «Згорнути», then the play button.
          const rings: string[] = []

          await page.locator('.player__heading').focus()
          // On a phone the list button (022) stands between «Згорнути» and the heading, so it is
          // measured on the way: it is over the same backdrop and carries the same halo.
          const toggle = page.locator('.player__list-toggle')

          for (let press = 0; press < 3; press++) {
            await page.keyboard.press('Shift+Tab')

            if (await toggle.evaluate((element) => element === document.activeElement)) {
              const onToggle = decodePng(await page.screenshot({ type: 'png' }))
              const ofToggle = await ringContrast(page, onToggle, toggle)

              if (ofToggle < 3) {
                rings.push(`the list button ${ofToggle.toFixed(2)} < 3`)
              }
            }

            if (
              await collapseButton(page).evaluate((element) => element === document.activeElement)
            ) {
              break
            }
          }

          await expect(collapseButton(page)).toBeFocused()
          let shot = decodePng(await page.screenshot({ type: 'png' }))
          let worstRing = await ringContrast(page, shot, collapseButton(page))

          if (worstRing < 3) {
            rings.push(`«Згорнути» ${worstRing.toFixed(2)} < 3`)
          }

          const play = page.locator(`${REGION} .player__view`).getByRole('button', {
            name: 'Відтворити',
            exact: true,
          })

          await page.locator('.player__heading').focus()
          for (let press = 0; press < 10; press++) {
            await page.keyboard.press('Tab')
            if (
              (await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) ===
              'Відтворити'
            ) {
              break
            }
          }
          await expect(play).toBeFocused()
          shot = decodePng(await page.screenshot({ type: 'png' }))
          worstRing = await ringContrast(page, shot, play)

          if (worstRing < 3) {
            rings.push(`the play button ${worstRing.toFixed(2)} < 3`)
          }

          expect(
            rings,
            `FR-013. The focus ring over ${fixture.name} loses its 3:1 against what is just ` +
              'outside it. The ring carries a --ground halo (player.css); it has weakened.',
          ).toEqual([])

          // Only what is under the text, the icons and the sliders from here on.
          await page
            .locator('body')
            .click({ position: { x: 1, y: 1 } })
            .catch(() => undefined)
          await page.addStyleTag({
            content:
              '.player__stage, .player__stage * { color: transparent !important; ' +
              '-webkit-text-fill-color: transparent !important; text-shadow: none !important; ' +
              'text-decoration-color: transparent !important; } ' +
              '.player__stage svg, .player__stage input[type="range"] { visibility: hidden !important; }',
          })

          const ground = luminanceOf(
            await page.evaluate(() =>
              getComputedStyle(document.documentElement).getPropertyValue('--ground').trim(),
            ),
          )

          // The patch where nothing is drawn: desktop, between «Згорнути» and the cover's top and
          // centred on the cover; phone, between the view's left edge and the cover, at its middle.
          const patchAt = viewport.touch
            ? { x: art.x / 2, y: art.y + art.height / 2 }
            : { x: art.x + art.width / 2, y: (collapse.y + collapse.height + art.y) / 2 }

          const patch = (pixels: Pixels) => {
            let r = 0
            let g = 0
            let b = 0

            for (let dy = -4; dy <= 4; dy++) {
              for (let dx = -4; dx <= 4; dx++) {
                const [pr, pg, pb] = at(pixels, patchAt.x + dx, patchAt.y + dy)

                r += pr
                g += pg
                b += pb
              }
            }

            return [r / 81, g / 81, b / 81] as const
          }

          let pixels: Pixels = decodePng(await page.screenshot({ type: 'png' }))

          for (let attempt = 0; attempt < 20; attempt++) {
            const [r, g, b] = patch(pixels)

            if (luminance(r, g, b) >= ground * 1.5) {
              break
            }

            await page.waitForTimeout(100)
            pixels = decodePng(await page.screenshot({ type: 'png' }))
          }

          const [mr, mg, mb] = patch(pixels)

          expect(
            luminance(mr, mg, mb),
            `FR-012. The backdrop from ${fixture.name} is drawn, and lighter than the ground: ` +
              'a bare patch of it is at least 1.5 times as luminous. Raise --player-backdrop.',
          ).toBeGreaterThanOrEqual(ground * 1.5)

          if (fixture.hue === 'magenta') {
            expect(mr, 'red keeps the magenta hue').toBeGreaterThanOrEqual(2 * mg)
            expect(mb, 'blue keeps the magenta hue').toBeGreaterThanOrEqual(2 * mg)
          }

          if (fixture.hue === 'yellow') {
            expect(mr, 'red keeps the yellow hue').toBeGreaterThanOrEqual(2 * mb)
            expect(mg, 'green keeps the yellow hue').toBeGreaterThanOrEqual(2 * mb)
          }

          // A second bare patch, inside the stage on the transport row, midway between the
          // stage's left edge and the previous-chapter button: the glass is the cover's colour,
          // deeper, not a navy or black patch (018 review T067, round 3).
          const stageBox = (await page.locator('.player__stage').boundingBox())!
          const previous = (await page
            .locator('.player__transport--large .player__button')
            .first()
            .boundingBox())!
          const inner = {
            x: (stageBox.x + previous.x) / 2,
            y: previous.y + previous.height / 2,
          }
          let ir = 0
          let ig = 0
          let ib = 0

          for (let dy = -4; dy <= 4; dy++) {
            for (let dx = -4; dx <= 4; dx++) {
              const [pr, pg, pb] = at(pixels, inner.x + dx, inner.y + dy)

              ir += pr / 81
              ig += pg / 81
              ib += pb / 81
            }
          }

          const share = luminance(ir, ig, ib) / luminance(mr, mg, mb)

          // The share of the bare backdrop's luminance that reaches the transport row. The
          // card (a grey of 44 blended by luminosity) measures 0.143 to 0.351 over the three
          // covers on desktop; the floor catches a card taken towards black. The hue checks
          // below are what prove the card keeps the cover's colour.
          expect(
            share,
            `018 review T067. The transport row of the stage shows only ${share.toFixed(3)} of ` +
              `the bare backdrop's luminance over ${fixture.name}: --player-glass is too dark.`,
          ).toBeGreaterThanOrEqual(0.12)

          if (process.env.CONTRAST_LOG) {
            console.log(`SHARE ${viewport.name} ${fixture.name}: ${share.toFixed(3)}`)
          }

          if (fixture.hue === 'magenta') {
            expect(ir, 'inside the stage, red keeps the magenta hue').toBeGreaterThanOrEqual(2 * ig)
            expect(ib, 'inside the stage, blue keeps the magenta hue').toBeGreaterThanOrEqual(
              2 * ig,
            )
          }

          if (fixture.hue === 'yellow') {
            expect(ir, 'inside the stage, red keeps the yellow hue').toBeGreaterThanOrEqual(2 * ib)
            expect(ig, 'inside the stage, green keeps the yellow hue').toBeGreaterThanOrEqual(
              2 * ib,
            )
          }

          const failures: string[] = []
          const margins: string[] = []

          for (const box of boxes) {
            const drawn = luminanceOf(box.colour)
            let worst = Number.POSITIVE_INFINITY

            const left = Math.max(0, Math.floor(box.x))
            const top = Math.max(0, Math.floor(box.y))
            const right = Math.min(pixels.width, Math.ceil(box.x + box.width))
            const bottom = Math.min(pixels.height, Math.ceil(box.y + box.height))

            for (let y = top; y < bottom; y++) {
              for (let x = left; x < right; x++) {
                const [r, g, b] = at(pixels, x, y)

                worst = Math.min(worst, ratio(drawn, luminance(r, g, b)))
              }
            }

            margins.push(
              `${(worst - box.floor).toFixed(3)} ${box.label} ${worst.toFixed(2)}/${box.floor}`,
            )

            if (worst < box.floor) {
              failures.push(`${box.label} ${box.colour}: ${worst.toFixed(2)} < ${box.floor}`)
            }
          }

          // CONTRAST_LOG=1 prints the three tightest pairs, to write into the token's comment.
          if (process.env.CONTRAST_LOG) {
            console.log(
              `MARGINS ${viewport.name} ${fixture.name}: ` +
                margins
                  .sort((a, b) => parseFloat(a) - parseFloat(b))
                  .slice(0, 3)
                  .join(' | '),
            )
          }

          expect(
            failures,
            `FR-013. The stage over ${fixture.name} is below its contrast floor. The backdrop ` +
              '(--player-backdrop) and the glass over it (--player-glass) are what bound it; ' +
              'one of them has weakened.',
          ).toEqual([])
        })
      }
    })
  }
})
