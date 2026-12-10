import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { decodePng, luminance, luminanceOf } from './colour'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { collapsePlayer, expandPlayer, waitForHydration } from './support'

/**
 * FR-033 with the player on screen. No other spec sees the region, because it
 * exists only once something has been played, so every layout obligation the
 * rest of the suite proves for a page is proved here again for the bar: target
 * size, contrast that axe can actually compute, forced colours, 320px, short
 * viewports, the scroll padding that keeps focused content out from under it,
 * the body padding that lets the footer scroll clear of it, and its one fixed
 * height (contracts/player.md section 2, research R13).
 *
 * The expanded view is checked the same way (T056a): target size, contrast,
 * forced colours and 320px with it open, and on its own terms, covering the
 * viewport above the bar and scrolling inside itself, or in flow with nothing
 * inert when the viewport is short.
 */

const STATE = 'test-results/player-layout-state.json'
const MINIMUM = 44
const INTERACTIVE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
const REGION = 'section[aria-label="Програвач"]'

/** The book page, where playback starts, and one other page the player follows to. */
const PAGES = [
  { name: "the book's page", path: `/books/${BOOK}` },
  { name: 'the catalogue', path: '/books' },
] as const

/**
 * What the sleep timer shows in the expanded view (009, 011): `sheet` has its
 * sheet open, and `longest` has the dock item wearing its longest word, the
 * generated «До кінця», which is the widest the row ever gets.
 */
type TimerState = 'sheet' | 'longest'

/**
 * Each page with the bar alone, then with the expanded view open over it: the
 * view brings controls, text and a blurred backdrop the bar does not have, so
 * every check that applies to both runs on both. The expanded view is also
 * checked with the timer sheet open and with the timer's longest word, because
 * the dock item and its sheet are controls like any other in it.
 */
const STATES: { name: string; path: string; expanded: boolean; timer?: TimerState }[] =
  PAGES.flatMap(({ name, path }) => [
    { name, path, expanded: false },
    { name: `${name}, with the view expanded`, path, expanded: true },
    { name: `${name}, with the timer sheet open`, path, expanded: true, timer: 'sheet' },
    {
      name: `${name}, with the timer showing its longest word`,
      path,
      expanded: true,
      timer: 'longest',
    },
  ])

async function startPlayback(page: Page, path: string, expanded = false, timer?: TimerState) {
  await page.goto(`/books/${BOOK}`)
  await waitForHydration(page)
  // Attached, not visible: below 40em the account slot is in the page and not
  // drawn (011 FR-022), and this is only waiting for the session to resolve.
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()

  await page.getByRole('main').locator('.listen__button').click()
  await expect(page.locator(REGION)).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
    .toBe(false)
  // The book page's listen button opened the full player (014 FR-006); the
  // layouts here are measured from the folded bar, and expanded on request.
  await collapsePlayer(page)

  if (path !== `/books/${BOOK}`) {
    await page.evaluate(
      (to) =>
        (
          window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
        ).__reactRouterDataRouter.navigate(to),
      path,
    )
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }

  await expect(page.locator(REGION)).toBeVisible()

  if (expanded) {
    await expand(page)
  }

  if (timer !== undefined) {
    await page
      .locator(REGION)
      .getByRole('group', { name: 'Дії програвача' })
      .getByRole('button', { name: /^Таймер сну: / })
      .click()
    await expect(page.getByRole('dialog', { name: 'Таймер сну' })).toBeVisible()

    if (timer === 'longest') {
      await page
        .getByRole('dialog', { name: 'Таймер сну' })
        .getByRole('radio', { name: 'До кінця розділу', exact: true })
        .click({ force: true })
      await expect(
        page.locator(REGION).getByRole('button', { name: 'Таймер сну: до кінця розділу' }),
      ).toBeVisible()
    }
  }
}

/**
 * Opens the expanded view from the bar's toggle, unless the chapter's play
 * control has opened it already (014 FR-006).
 */
async function expand(page: Page) {
  await expandPlayer(page)
  await expect(page.locator(`${REGION} .player__view`)).toBeVisible()
}

/**
 * Makes a jump from the book page's chapter list, which offers the way back
 * (012), to a chapter far from the one playing.
 */
async function offerWayBack(page: Page) {
  const main = page.getByRole('main')
  // Whichever of the first and last chapters is not the one playing: the
  // account's saved place carries over from test to test, so playback may
  // already be in the last one.
  const lastIsPlaying =
    (await main.locator('li[aria-current="true"]').count()) > 0 &&
    (await main.locator('li[aria-current="true"]').textContent())!.includes('Частина 2, розділ 4')

  await main
    .getByRole('button', {
      name: lastIsPlaying ? 'Слухати розділ Вступ' : 'Слухати розділ Частина 2, розділ 4',
    })
    .click()
  // The chapter's play control opened the full player (014 FR-006); the bar is what is measured.
  await collapsePlayer(page)
  await expect(page.locator(`${REGION} .way-back`)).toBeVisible()
  await expect(page.locator(REGION)).toHaveAttribute('data-way-back', 'true')
}

/** Where the footer and the bar are once the page is scrolled to its very end. */
async function atTheEnd(page: Page) {
  return page.evaluate((region) => {
    window.scrollTo(0, document.documentElement.scrollHeight)

    const footer = document.querySelector('.site-footer')!.getBoundingClientRect()
    const bar = document.querySelector(region)?.getBoundingClientRect()

    return {
      footerTop: footer.top,
      footerBottom: footer.bottom,
      barTop: bar?.top ?? window.innerHeight,
      viewport: window.innerHeight,
    }
  }, REGION)
}

/** The `--player-bar` token in pixels, resolved by the browser. */
function tokenHeight(page: Page) {
  return page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.height = 'var(--player-bar)'
    document.body.append(probe)
    const height = probe.getBoundingClientRect().height
    probe.remove()
    return height
  })
}

/**
 * axe's contrast results for the region, and the skip numbers checked by hand.
 *
 * The number inside a skip arrow (006 FR-021) is SVG `<text>`, and axe never
 * measures text inside an SVG: it counts the `<svg>` behind it as an image it
 * cannot read ("imgNode", or "bgOverlap" with the arrow's paths over it),
 * whatever the colours. So exactly those nodes, for exactly those reasons, are
 * taken out of the incompletes, and replaced by a measurement: the number's
 * painted fill against the first opaque fill behind it, at the 4.5:1 small
 * text floor. Any other incomplete still fails, the skip numbers included if
 * axe gives any other reason.
 *
 * With the timer sheet open, text the sheet covers is reported as "bgOverlap"
 * (and the separator left in a covered line as "shortTextContent"): it is
 * partly hidden behind an opaque panel, which axe cannot see through.
 * Those nodes, and only those the sheet's box actually covers, are taken out
 * when `sheetOpen` is set; the closed states measure the same text, and every
 * item in the sheet is still measured, with no exemption of its own.
 */
async function contrastInRegion(page: Page, sheetOpen = false) {
  const { violations, incomplete } = await new AxeBuilder({ page })
    .include(REGION)
    .withRules(['color-contrast'])
    .analyze()

  const nodes = incomplete.flatMap((result) => result.nodes)
  const coveredBySheet = sheetOpen
    ? await page.evaluate(
        (targets) => {
          const sheet = document.querySelector('.sheet')?.getBoundingClientRect()

          return targets.map((target) => {
            const box = document.querySelector(target)?.getBoundingClientRect()

            return (
              sheet !== undefined &&
              box !== undefined &&
              box.left < sheet.right &&
              box.right > sheet.left &&
              box.top < sheet.bottom &&
              box.bottom > sheet.top
            )
          })
        },
        nodes.map((node) => String(node.target[0])),
      )
    : nodes.map(() => false)
  const inSvg = (node: (typeof nodes)[number]) =>
    String(node.target.at(-1)).includes('.skip-icon__number') &&
    node.any.some((check) => ['imgNode', 'bgOverlap'].includes(check.data?.messageKey))

  return {
    violations: violations.flatMap((result) => result.nodes.map((node) => node.html.slice(0, 100))),
    incomplete: nodes
      .filter(
        (node, index) =>
          !inSvg(node) &&
          !(
            coveredBySheet[index] &&
            node.any.some((check) =>
              ['bgOverlap', 'shortTextContent'].includes(check.data?.messageKey),
            )
          ),
      )
      .map((node) => node.html.slice(0, 100)),
    skipNumbers: await skipNumbersBelowFloor(page),
  }
}

/** Every skip number in the region whose fill falls below 4.5:1 against what is behind it. */
async function skipNumbersBelowFloor(page: Page): Promise<string[]> {
  const drawn = await page.evaluate((region) => {
    const transparent = (colour: string) =>
      colour === 'transparent' || /^rgba\(.*,\s*0\)$/.test(colour.replace(/\s+/g, ' '))

    return [...document.querySelectorAll(`${region} .skip-icon__number`)]
      .filter((text) => text.getBoundingClientRect().width > 0)
      .map((text) => {
        let behind = 'none'

        for (let at = text.parentElement; at !== null; at = at.parentElement) {
          const fill = getComputedStyle(at).backgroundColor

          if (!transparent(fill)) {
            behind = fill
            break
          }
        }

        return {
          name: text.closest('button')?.getAttribute('aria-label') ?? '',
          fill: getComputedStyle(text).fill,
          behind,
        }
      })
  }, REGION)

  if (drawn.length === 0) {
    return ['no skip number was found to check']
  }

  return drawn
    .map(({ name, fill, behind }) => {
      const [high, low] = [luminanceOf(fill), luminanceOf(behind)].sort((a, b) => b - a)
      return { name, fill, behind, ratio: (high + 0.05) / (low + 0.05) }
    })
    .filter(({ ratio }) => ratio < 4.5)
    .map(
      ({ name, fill, behind, ratio }) => `«${name}»: ${fill} on ${behind} is ${ratio.toFixed(2)}`,
    )
}

test.describe('the player region', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  for (const { name, path, expanded, timer } of STATES) {
    test(`gives every control a 44 by 44 target on ${name}`, async ({ page }) => {
      await startPlayback(page, path, expanded, timer)

      const small = await page.evaluate(
        ({ region, selector, minimum }) =>
          [...document.querySelector(region)!.querySelectorAll(selector)]
            .map((element) => ({ element, box: element.getBoundingClientRect() }))
            .filter(({ box }) => box.width < minimum || box.height < minimum)
            .map(
              ({ element, box }) =>
                `${element.tagName.toLowerCase()} "${element.getAttribute('aria-label') ?? element.textContent}" ` +
                `is ${Math.round(box.width)}x${Math.round(box.height)}`,
            ),
        { region: REGION, selector: INTERACTIVE, minimum: MINIMUM },
      )

      expect(small).toEqual([])
    })

    test(`has contrast axe can measure, and passes it, on ${name}`, async ({ page }) => {
      await startPlayback(page, path, expanded, timer)

      // Zero incompletes as well as zero violations: a translucent bar over the
      // decorated ground would turn every result here into an incomplete, and a
      // count of violations alone would stay green while checking nothing.
      expect(await contrastInRegion(page, timer === 'sheet')).toEqual({
        violations: [],
        incomplete: [],
        skipNumbers: [],
      })
    })

    test(`keeps its icons and its contrast in forced colours and more contrast on ${name}`, async ({
      page,
    }) => {
      await startPlayback(page, path, expanded, timer)

      // Forced colours: axe's contrast rule is meaningless here (CLAUDE.md), so
      // it is off, and what is checked is that each icon is still drawn.
      await page.emulateMedia({ forcedColors: 'active' })

      const { violations } = await new AxeBuilder({ page })
        .include(REGION)
        .disableRules(['color-contrast'])
        .analyze()
      expect(
        violations
          .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
          .map((violation) => violation.id),
      ).toEqual([])

      const buttons = page.locator(`${REGION} button`)
      const count = await buttons.count()
      expect(count).toBeGreaterThan(0)

      for (let index = 0; index < count; index++) {
        const button = buttons.nth(index)
        const icon = button.locator('svg')

        if ((await icon.count()) === 0) {
          continue
        }

        // Under the open sheet, a button the sheet's box covers cannot be
        // seen, and its screenshot is the sheet. Every other icon is checked,
        // and so is every one inside the sheet.
        const covered = await button.evaluate((element) => {
          const sheet = document.querySelector('.sheet')

          if (sheet === null || sheet.contains(element)) {
            return false
          }

          const a = element.getBoundingClientRect()
          const b = sheet.getBoundingClientRect()

          return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
        })

        if (covered) {
          continue
        }

        const pixels = decodePng(await icon.screenshot())
        const lums = new Set<number>()

        for (let at = 0; at < pixels.data.length; at += 4) {
          lums.add(
            Math.round(luminance(pixels.data[at], pixels.data[at + 1], pixels.data[at + 2]) * 100),
          )
        }

        expect(
          lums.size,
          `the icon in «${await button.getAttribute('aria-label')}» is painted under forced colours`,
        ).toBeGreaterThan(1)
      }

      // Contrast is proved where axe and the browser agree on the colours.
      await page.emulateMedia({ forcedColors: 'none', contrast: 'more' })
      expect(await contrastInRegion(page, timer === 'sheet')).toEqual({
        violations: [],
        incomplete: [],
        skipNumbers: [],
      })
    })

    test(`fits 320 pixels without scrolling sideways on ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await startPlayback(page, path, expanded, timer)

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        viewport: window.innerWidth,
      }))

      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.viewport)

      // The view scrolls inside itself, so it could hide its own sideways
      // overflow from the document: it must wrap instead.
      if (expanded) {
        const scroller = await page
          .locator(`${REGION} .player__scroller`)
          .evaluate((element) => ({ scrollWidth: element.scrollWidth, width: element.clientWidth }))

        expect(scroller.scrollWidth).toBeLessThanOrEqual(scroller.width)

        // The dock is one row that fits inside the screen, and every item in
        // it keeps a full target (SC-001; 008 ui section 2 for «Зберегти»).
        const items = await page
          .locator(`${REGION} .player-dock .dock-item`)
          .evaluateAll((elements) =>
            elements.map((element) => {
              const box = element.getBoundingClientRect()

              return { height: box.height, left: box.left, right: box.right }
            }),
          )
        const viewport = await page.evaluate(() => window.innerWidth)

        expect(items.length).toBe(6)
        for (const item of items) {
          expect(item.height).toBeGreaterThanOrEqual(MINIMUM)
          expect(item.left).toBeGreaterThanOrEqual(0)
          expect(item.right).toBeLessThanOrEqual(viewport)
        }
      }
    })
  }

  // SC-001, as 015 clarification 1 amends it: the dock is equal items with
  // whole words at every width the site is designed for, whatever its items
  // say, in one row from 40em and in rows of three below it. Measured with the
  // timer's longest word and again with the book saved, whose «Збережено» is
  // the widest word the row ever holds.
  for (const width of [320, 390, 768, 1024, 1440]) {
    for (const saved of [false, true]) {
      test(`keeps the dock to equal items with whole words, one row from 40em and rows of three on phones and in the narrow two-column view, at ${width} pixels${saved ? ' with the book saved' : ''}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 })
        await startPlayback(page, `/books/${BOOK}`, true, 'longest')

        const dockItem = page
          .locator(REGION)
          .getByRole('group', { name: 'Дії програвача' })
          .locator('.dock-item')

        if (saved) {
          // Whatever the account's last test left behind: start from unsaved.
          if (
            (await dockItem.nth(3).getAttribute('aria-label')) === 'Збережено в моїй бібліотеці'
          ) {
            await dockItem.nth(3).click()
            await expect(dockItem.nth(3)).toHaveAccessibleName('Зберегти в мою бібліотеку')
          }

          await dockItem.nth(3).click()
          await expect(
            page.locator(REGION).getByRole('button', { name: 'Збережено в моїй бібліотеці' }),
          ).toBeVisible()
        }

        const dock = await page.locator(`${REGION} .player-dock`).evaluate((element) => {
          const items = [...element.querySelectorAll<HTMLElement>('.dock-item')]
          const inner = element.getBoundingClientRect()
          const tops = items.map((item) => Math.round(item.getBoundingClientRect().top))

          return {
            count: items.length,
            tops: new Set(tops).size,
            perRow: [...new Set(tops)].map((top) => tops.filter((at) => at === top).length),
            heights: new Set(items.map((item) => Math.round(item.getBoundingClientRect().height)))
              .size,
            widths: items.map((item) => item.getBoundingClientRect().width),
            // The word fits its item, and the item fits the dock.
            clipped: items
              .filter((item) => {
                const word = item.querySelector<HTMLElement>('.dock-item__word')!
                const box = item.getBoundingClientRect()

                return (
                  word.scrollWidth > word.clientWidth ||
                  box.left < inner.left ||
                  box.right > inner.right
                )
              })
              .map((item) => item.getAttribute('aria-label')),
            inViewport: inner.left >= 0 && inner.right <= window.innerWidth,
          }
        })

        expect(dock.count).toBe(6)

        // Rows of three on a phone, and where the view is two columns and the
        // panel is narrower than six items need (60em to 70em).
        if (width >= 640 && !(width >= 960 && width < 1120)) {
          expect(dock.tops, 'one row').toBe(1)
        } else {
          expect(dock.tops, 'two rows').toBe(2)
          expect(dock.perRow, 'three to a row').toEqual([3, 3])
        }

        expect(dock.heights, 'one height').toBe(1)
        expect(Math.max(...dock.widths) - Math.min(...dock.widths), 'equal widths').toBeLessThan(
          1.5,
        )
        expect(dock.clipped).toEqual([])
        expect(dock.inViewport).toBe(true)

        if (saved) {
          // Put back, so the tests after this one in the serial file see «Зберегти».
          await dockItem.nth(3).click()
          await expect(
            page.locator(REGION).getByRole('button', { name: 'Зберегти в мою бібліотеку' }),
          ).toBeVisible()
        }
      })
    }
  }

  for (const { name, path } of PAGES) {
    test(`opens the view in flow, with nothing inert, at a viewport shorter than 30em on ${name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1024, height: 400 })
      await startPlayback(page, path, true)

      const layout = await page.evaluate((region) => {
        const view = document.querySelector(`${region} .player__view`)!

        return {
          region: getComputedStyle(document.querySelector(region)!).position,
          view: getComputedStyle(view).position,
          viewTop: view.getBoundingClientRect().top + window.scrollY,
          barBottom:
            document.querySelector(`${region} .player__bar`)!.getBoundingClientRect().bottom +
            window.scrollY,
          mainBottom:
            document.getElementById('main')!.getBoundingClientRect().bottom + window.scrollY,
          inert: [...document.querySelectorAll<HTMLElement>('[inert]')].map(
            (element) => element.tagName,
          ),
        }
      }, REGION)

      expect(layout.region).toBe('static')
      expect(layout.view).not.toBe('fixed')
      expect(layout.view).not.toBe('absolute')
      // After the bar, which is after main: it covers nothing.
      expect(layout.viewTop).toBeGreaterThanOrEqual(layout.barBottom - 1)
      expect(layout.viewTop).toBeGreaterThanOrEqual(layout.mainBottom)
      expect(layout.inert).toEqual([])
      expect(await page.evaluate(() => getComputedStyle(document.body).paddingBottom)).toBe('0px')
    })

    test(`covers the viewport above the bar and scrolls inside itself at 375 by 667 on ${name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 375, height: 667 })
      await startPlayback(page, path, true)

      const box = await page.evaluate((region) => {
        const view = document.querySelector(`${region} .player__view`)!.getBoundingClientRect()
        const bar = document.querySelector(`${region} .player__bar`)!.getBoundingClientRect()
        const scroller = document.querySelector(`${region} .player__scroller`)!

        return {
          top: view.top,
          bottom: view.bottom,
          barTop: bar.top,
          overflowY: getComputedStyle(scroller).overflowY,
          scrollHeight: scroller.scrollHeight,
          clientHeight: scroller.clientHeight,
        }
      }, REGION)

      // From the top of the viewport down to the bar, which stays below it.
      expect(Math.abs(box.top)).toBeLessThanOrEqual(1)
      expect(Math.abs(box.bottom - box.barTop)).toBeLessThanOrEqual(1)
      expect(box.overflowY).toBe('auto')
      // A phone's height does not hold the controls and eight chapters, so the
      // view has somewhere to scroll to.
      expect(box.scrollHeight).toBeGreaterThan(box.clientHeight)

      // The wheel over the view moves the view and leaves the page where it is.
      const pageBefore = await page.evaluate(() => window.scrollY)
      await page.mouse.move(187, 200)
      await page.mouse.wheel(0, 4000)

      await expect
        .poll(() =>
          page.locator(`${REGION} .player__scroller`).evaluate((element) => element.scrollTop),
        )
        .toBeGreaterThan(0)
      expect(await page.evaluate(() => window.scrollY)).toBe(pageBefore)

      // And its last chapter can be scrolled into sight above the bar.
      const last = page.locator(`${REGION} .player__chapter-list button`).last()
      await last.scrollIntoViewIfNeeded()
      const lastBox = await last.boundingBox()
      expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(box.barTop + 1)
    })

    test(`keeps only cover, titles, skip back, play/pause and the toggle in the bar at 375 pixels on ${name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 375, height: 667 })
      await startPlayback(page, path)

      const shown = await page.evaluate((region) => {
        const bar = document.querySelector(`${region} .player__bar`)!
        const visible = (element: Element) => element.checkVisibility()

        return {
          controls: [...bar.querySelectorAll('a[href], button, input, select, textarea')]
            .filter(visible)
            .map((element) => element.getAttribute('aria-label') ?? element.textContent),
          cover: [...bar.querySelectorAll('.player__cover')].filter(visible).length,
          titles: [...bar.querySelectorAll('.player__book, .player__chapter')]
            .filter(visible)
            .map((element) => element.textContent),
          clock: [...bar.querySelectorAll('.player__clock')].filter(visible).length,
        }
      }, REGION)

      expect(shown).toEqual({
        controls: ['Назад на 10 секунд', 'Пауза', 'Розгорнути програвач'],
        cover: 1,
        titles: ['Стратегія і тактика лідерства', 'Вступ'],
        clock: 0,
      })
    })

    test(`stops pinning at a viewport shorter than 30em on ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 1024, height: 400 })
      await startPlayback(page, path)

      expect(
        await page.locator(REGION).evaluate((region) => getComputedStyle(region).position),
      ).toBe('static')

      // In flow it covers nothing, so it reserves no room either.
      expect(await page.evaluate(() => getComputedStyle(document.body).paddingBottom)).toBe('0px')
    })

    test(`shows the whole footer above the bar at the end of the page on ${name}`, async ({
      page,
    }) => {
      await startPlayback(page, path)

      expect(
        await page.locator(REGION).evaluate((region) => getComputedStyle(region).position),
      ).toBe('fixed')

      // A pixel's allowance for subpixel layout; anything more is the bar
      // covering the footer.
      const end = await atTheEnd(page)
      expect(end.footerTop).toBeGreaterThanOrEqual(0)
      expect(end.footerBottom).toBeLessThanOrEqual(end.barTop + 1)
    })

    test(`keeps one bar height whatever the cover's proportions on ${name}`, async ({ page }) => {
      await startPlayback(page, path)

      const expected = await tokenHeight(page)
      const measure = () =>
        page.locator(`${REGION} .player__bar`).evaluate((bar) => {
          const cover = bar.querySelector('.player__cover')!.getBoundingClientRect()
          return {
            bar: bar.getBoundingClientRect().height,
            cover: { width: cover.width, height: cover.height },
          }
        })

      // The real cover, which is portrait.
      const portrait = await measure()
      expect(portrait.bar).toBeCloseTo(expected, 1)

      // A landscape one in its place, three times wider than it is tall.
      await page
        .locator(`${REGION} img.player__cover`)
        .evaluate(async (image: HTMLImageElement) => {
          image.removeAttribute('srcset')
          image.src =
            'data:image/svg+xml,' +
            encodeURIComponent(
              '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="300" height="100" fill="gray"/></svg>',
            )
          await image.decode()
        })
      expect(
        await page
          .locator(`${REGION} img.player__cover`)
          .evaluate((image: HTMLImageElement) => image.naturalWidth / image.naturalHeight),
      ).toBeGreaterThan(2)

      expect(await measure()).toEqual(portrait)
    })

    test(`never covers what has focus while pinned on ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 1024, height: 600 })
      await startPlayback(page, path)

      expect(
        await page.locator(REGION).evaluate((region) => getComputedStyle(region).position),
      ).toBe('fixed')

      // The last thing in main a keyboard can reach, scrolled so that it is
      // inside the viewport but under the bar. Off screen entirely, Chromium
      // centres it on focus and the padding is never tested; here only the
      // scroll padding makes focusing it bring it out (WCAG 2.4.11).
      const covered = await page.evaluate((region) => {
        const bar = document.querySelector(region)!
        const focusable = [
          ...document
            .getElementById('main')!
            .querySelectorAll<HTMLElement>(
              'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
            ),
        ].filter((element) => element.getClientRects().length > 0)
        const last = focusable[focusable.length - 1]

        const underTheBar = window.innerHeight - bar.getBoundingClientRect().height / 2
        window.scrollBy(0, last.getBoundingClientRect().top - underTheBar)
        last.focus()

        return {
          bottom: last.getBoundingClientRect().bottom,
          barTop: bar.getBoundingClientRect().top,
        }
      }, REGION)

      expect(covered.bottom).toBeLessThanOrEqual(covered.barTop)
    })

    test(`reserves no room and leaves no gap with no player on ${name}`, async ({ page }) => {
      await page.goto(path)
      await waitForHydration(page)
      await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
      await expect(page.locator(REGION)).toHaveCount(0)

      expect(
        await page.evaluate(() => ({
          body: getComputedStyle(document.body).paddingBottom,
          root: getComputedStyle(document.documentElement).paddingBottom,
        })),
      ).toEqual({ body: '0px', root: '0px' })

      const end = await atTheEnd(page)
      expect(Math.abs(end.footerBottom - end.viewport)).toBeLessThanOrEqual(1)
    })
  }

  // 012: a way back offered makes the bar two lines. Nothing may be covered by
  // it, and nothing may overflow it, at any width the site is designed for.
  for (const width of [320, 390, 768, 1440]) {
    test(`draws the way back under every other bar control, inside the bar, at ${width} pixels`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await startPlayback(page, `/books/${BOOK}`)
      await offerWayBack(page)

      const layout = await page.evaluate((region) => {
        const bar = document.querySelector(`${region} .player__bar`)!
        const control = bar.querySelector('.way-back')!.getBoundingClientRect()
        const others = [...bar.querySelectorAll('a[href], button, input')]
          .filter((element) => !element.classList.contains('way-back') && element.checkVisibility())
          .map((element) => element.getBoundingClientRect())
        const box = bar.getBoundingClientRect()

        return {
          controlTop: control.top,
          controlHeight: control.height,
          controlLeft: control.left,
          controlRight: control.right,
          barLeft: box.left,
          barRight: box.right,
          lowestOther: Math.max(...others.map((other) => other.bottom)),
          scrollWidth: document.documentElement.scrollWidth,
          viewport: window.innerWidth,
          regionHeight: document.querySelector(region)!.getBoundingClientRect().height,
          bodyPadding: parseFloat(getComputedStyle(document.body).paddingBottom),
        }
      }, REGION)

      // Below every other control, not beside any of them.
      expect(layout.controlTop).toBeGreaterThanOrEqual(layout.lowestOther - 1)
      expect(layout.controlHeight).toBeGreaterThanOrEqual(MINIMUM)
      expect(layout.controlLeft).toBeGreaterThanOrEqual(layout.barLeft)
      expect(layout.controlRight).toBeLessThanOrEqual(layout.barRight + 1)
      expect(layout.scrollWidth).toBeLessThanOrEqual(layout.viewport)

      // The page's room for the bar followed it to its new height.
      expect(layout.bodyPadding).toBeCloseTo(layout.regionHeight, 0)
      expect(layout.regionHeight).toBeGreaterThan(await tokenHeight(page))

      // And the end of the page can be scrolled fully above the taller bar.
      const end = await atTheEnd(page)
      expect(end.footerTop).toBeGreaterThanOrEqual(0)
      expect(end.footerBottom).toBeLessThanOrEqual(end.barTop + 1)
    })
  }

  test('draws the way back between the transport and the dock in the expanded view', async ({
    page,
  }) => {
    await startPlayback(page, `/books/${BOOK}`)
    await offerWayBack(page)
    await expand(page)

    const layout = await page.evaluate((region) => {
      const control = document.querySelector(`${region} .way-back`)!.getBoundingClientRect()
      const play = document
        .querySelector(`${region} .player__transport--large .player__button--play`)!
        .getBoundingClientRect()
      const dock = document.querySelector(`${region} .player-dock`)!.getBoundingClientRect()

      return {
        controlTop: control.top,
        controlBottom: control.bottom,
        playBottom: play.bottom,
        dockTop: dock.top,
        centre: (control.left + control.right) / 2,
        playCentre: (play.left + play.right) / 2,
      }
    }, REGION)

    expect(layout.controlTop).toBeGreaterThanOrEqual(layout.playBottom - 1)
    expect(layout.controlBottom).toBeLessThanOrEqual(layout.dockTop + 1)
    // Centred under the transport, as the play button is.
    expect(Math.abs(layout.centre - layout.playCentre)).toBeLessThanOrEqual(2)
    // The bar renders none of its transport meanwhile: the control exists once.
    await expect(page.locator('.way-back')).toHaveCount(1)
  })
})
