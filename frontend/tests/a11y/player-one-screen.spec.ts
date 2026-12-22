import { expect, test, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import {
  collapseButton,
  collapsePlayer,
  expandPlayer,
  isExpanded,
  waitForHydration,
} from './support'

/**
 * User Story 1 of 018: the expanded player fits one screen, with nothing over
 * it (FR-001 to FR-011, SC-001, SC-002).
 *
 * At each of the five sizes of SC-001, with the eight-chapter book and nothing
 * else offered: every control is inside the viewport, nothing in the view
 * scrolls but the panel's list, the bar is not shown, the page behind does not
 * move, and the columns are the ones the width calls for. Then the focus
 * rules: every opening lands on the heading, and «Згорнути» and Escape give it
 * back to the opener or to the bar's toggle.
 *
 * The two phone sizes use a touch device: a phone has no volume row (015 offers
 * it to a hovering fine pointer only), and the arithmetic of 018 R6 that makes
 * 375 by 667 fit is the arithmetic without it.
 *
 * Serial, with one session for the file, because signing in goes through a
 * mailbox and is slow.
 */

const STATE = 'test-results/player-one-screen-state.json'
const BOOK_PATH = `/books/${BOOK}`
const REGION = 'section[aria-label="Програвач"]'
const CONTROLS = 'button, a[href], input, [role="tab"]'

type Size = {
  name: string
  width: number
  height: number
  columns: 1 | 2
  /** Whole chapter rows the panel must show (phones only). */
  rows: number
}

const DESKTOPS: Size[] = [
  { name: '1440 × 900', width: 1440, height: 900, columns: 2, rows: 0 },
  { name: '1280 × 800', width: 1280, height: 800, columns: 2, rows: 0 },
  { name: '1920 × 1080', width: 1920, height: 1080, columns: 2, rows: 0 },
  { name: '1024 × 768', width: 1024, height: 768, columns: 2, rows: 0 },
]

const PHONES: Size[] = [
  { name: '390 × 844', width: 390, height: 844, columns: 1, rows: 2 },
  { name: '375 × 667', width: 375, height: 667, columns: 1, rows: 1 },
]

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function bar(page: Page) {
  return page.locator(`${REGION} .player__bar`)
}

/** Starts the book from its page and waits for it to play. The view opens itself (014 FR-006). */
async function startBook(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
  await page.getByRole('main').locator('.listen__button').click()
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
    .toBe(false)
  await expect(collapseButton(page)).toBeVisible()
}

/** Started, paused and the view opened by the bar's toggle, as a listener who folded it and came back. */
async function openByToggle(page: Page) {
  await startBook(page)
  await page.locator(`${REGION} .player__view`).getByRole('button', { name: 'Пауза' }).click()
  await collapsePlayer(page)
  await player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true }).click()
  await expect(collapseButton(page)).toBeVisible()
}

type Box = { x: number; y: number; width: number; height: number }

async function box(page: Page, selector: string): Promise<Box> {
  const found = await page.locator(selector).first().boundingBox()

  expect(found, `${selector} is drawn`).not.toBeNull()

  return found!
}

function expectSize(size: Size, touch: boolean) {
  test(`at ${size.name} every control is on screen and only the panel's list scrolls`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: size.width, height: size.height })
    await openByToggle(page)

    const result = await page.evaluate((selector) => {
      const viewport = { width: window.innerWidth, height: window.innerHeight }
      const outside: string[] = []

      for (const element of document.querySelectorAll<HTMLElement>(
        `.player__view :is(${selector})`,
      )) {
        const style = getComputedStyle(element)
        const rect = element.getBoundingClientRect()

        if (style.visibility === 'hidden' || rect.width === 0 || rect.height === 0) {
          continue
        }

        // A chapter row or a note scrolls inside the panel and is clipped by it.
        if (element.closest('[role="tabpanel"]') !== null) {
          continue
        }

        if (
          rect.left < -0.5 ||
          rect.top < -0.5 ||
          rect.right > viewport.width + 0.5 ||
          rect.bottom > viewport.height + 0.5
        ) {
          outside.push(
            `${element.getAttribute('aria-label') ?? element.textContent?.trim()} ` +
              `${Math.round(rect.left)},${Math.round(rect.top)},${Math.round(rect.right)},${Math.round(rect.bottom)}`,
          )
        }
      }

      const view = document.querySelector<HTMLElement>('.player__view')!
      const scroller = document.querySelector<HTMLElement>('.player__scroller')!
      const tabpanel = document.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])')!

      return {
        outside,
        viewScroll: [view.scrollHeight, view.clientHeight],
        scrollerScroll: [scroller.scrollHeight, scroller.clientHeight],
        tabpanelOverflow: getComputedStyle(tabpanel).overflowY,
        tabpanelScroll: [tabpanel.scrollHeight, tabpanel.clientHeight],
        locked: 'playerOpen' in document.documentElement.dataset,
        pageScroll: window.scrollY,
      }
    }, CONTROLS)

    expect(result.outside, 'controls outside the viewport').toEqual([])
    expect(result.viewScroll[0], 'the view does not scroll').toBeLessThanOrEqual(
      result.viewScroll[1] + 1,
    )
    if (size.columns === 2) {
      expect(
        result.scrollerScroll[0],
        'the view does not scroll inside itself',
      ).toBeLessThanOrEqual(result.scrollerScroll[1] + 1)
    }

    // A phone's view is a sheet (022): it scrolls by design, and the list scrolls by itself only at
    // «Список», so at «Плеєр», where this looks, the panel's own overflow is hidden.
    expect(result.tabpanelOverflow).toBe(size.columns === 2 ? 'auto' : 'hidden')
    expect(result.locked, 'the page is locked').toBe(true)

    // The bar is not shown and cannot be reached.
    await expect(bar(page)).toBeHidden()
    await expect(
      page.getByRole('button', { name: 'Розгорнути програвач', exact: true }),
    ).toHaveCount(0)

    // A wheel over the cover leaves the page where it was.
    await page.mouse.move(size.width / 2, size.height / 3)
    await page.mouse.wheel(0, 2000)
    await page.waitForTimeout(100)
    expect(await page.evaluate(() => window.scrollY)).toBe(result.pageScroll)

    // The columns.
    const art = await box(page, '.player__art')
    const stage = await box(page, '.player__stage')
    const dock = await box(page, '.player-dock')
    const panel = await box(page, '.player__chapters')

    if (size.columns === 2) {
      expect(art.y + art.height, 'cover above stage').toBeLessThanOrEqual(stage.y + 1)
      expect(
        Math.max(art.x + art.width, stage.x + stage.width),
        'panel right of them',
      ).toBeLessThanOrEqual(panel.x + 1)
      expect(panel.height, 'the panel is the full height').toBeGreaterThan(size.height * 0.8)
    } else {
      expect(art.y + art.height).toBeLessThanOrEqual(stage.y + 1)
      expect(stage.y + stage.height).toBeLessThanOrEqual(dock.y + 1)
      expect(dock.y + dock.height).toBeLessThanOrEqual(panel.y + 1)
      expect(panel.y + panel.height, 'the panel runs to the bottom edge').toBeGreaterThanOrEqual(
        size.height - 1,
      )
    }

    // The cluster of «Редизайн 2» (018 round 2, T052): the cover is the board's size, the
    // centred box is no wider than the board's, and the controls' column is the box's. At
    // 1440 × 900 the cover gives up 4px of the board's 220 × 330 since round 3 ends the cluster
    // above the bar's line.
    if (size.width === 1440) {
      expect(art.width).toBeGreaterThan(214)
      expect(art.width).toBeLessThan(222)
      expect(art.height).toBeGreaterThan(322)
      expect(art.height).toBeLessThan(332)
    }

    // At 1024 × 768 the cover is what gives the bar's strip its height: 128 × 193 since round 3,
    // where the board drew 150 × 225.
    if (size.width === 1024) {
      expect(art.width).toBeGreaterThan(126)
      expect(art.width).toBeLessThan(131)
      expect(art.height).toBeGreaterThan(190)
      expect(art.height).toBeLessThan(196)
    }

    if (size.columns === 2) {
      const cluster = await box(page, '.player__cluster')
      const left = Math.min(art.x, stage.x, dock.x)
      const right = panel.x + panel.width

      expect(left, 'the cluster starts at the cluster box').toBeGreaterThanOrEqual(cluster.x - 1)
      expect(right, 'the panel ends at the cluster box').toBeLessThanOrEqual(
        cluster.x + cluster.width + 1,
      )
      expect(
        Math.abs(cluster.x - (size.width - (cluster.x + cluster.width))),
        'the cluster is centred',
      ).toBeLessThanOrEqual(2)
      expect(cluster.width, 'a cluster, not the width of the screen').toBeLessThanOrEqual(
        size.width - 2 * 32 + 1,
      )
    }

    // The phones: the tabs and whole rows are on screen, as far as the screen goes; the rest is
    // below it, one push away (022 SC-002).
    if (size.columns === 1) {
      const shown = await page.evaluate(() => {
        const tabs = document.querySelector<HTMLElement>('.player-tabs')!.getBoundingClientRect()
        const rows = [
          ...document.querySelectorAll<HTMLElement>('[role="tabpanel"]:not([hidden]) li'),
        ].filter((row) => {
          const rect = row.getBoundingClientRect()

          return rect.top >= 0 && rect.bottom <= window.innerHeight
        })

        return {
          tabsInside: tabs.top >= 0 && tabs.bottom <= window.innerHeight,
          rows: rows.length,
        }
      })

      expect(shown.tabsInside, 'the tab list is on screen').toBe(true)
      expect(shown.rows, 'whole chapter rows the panel shows').toBeGreaterThanOrEqual(size.rows)
    }

    // Nothing here depends on a pointer: the touch flag only decides the volume row.
    expect(await page.locator('.volume--view').count()).toBe(touch ? 0 : 1)
  })
}

test.describe('the expanded player fits one screen, signed in', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  for (const size of DESKTOPS) {
    expectSize(size, false)
  }

  test.describe('on a phone', () => {
    for (const size of PHONES) {
      test.describe(size.name, () => {
        test.use({
          viewport: { width: size.width, height: size.height },
          hasTouch: true,
          isMobile: true,
        })

        expectSize(size, true)
      })
    }
  })

  test.describe('focus and the page behind', () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
    })

    test('opening by the toggle puts focus on the heading, and «Згорнути» and Escape bring the bar back', async ({
      page,
    }) => {
      await openByToggle(page)
      await expect(page.locator('.player__heading')).toBeFocused()
      expect(await isExpanded(page)).toBe(true)

      // «Згорнути» has no state of its own: it only exists while the view is open.
      await expect(collapseButton(page)).not.toHaveAttribute('aria-expanded', /.*/)

      await collapseButton(page).click()
      await expect(
        player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true }),
      ).toBeFocused()
      await expect(page.locator('html')).not.toHaveAttribute('data-player-open', /.*/)

      await expandPlayer(page)
      await page.keyboard.press('Escape')
      await expect(
        player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true }),
      ).toBeFocused()
      await expect(bar(page)).toBeVisible()
    })

    // 018 round 2, T054: three controls collapse the view, and each does what the top left one
    // does, by the keyboard as by a pointer: the bar's toggle takes focus.
    for (const [name, selector] of [
      ['the top left «Згорнути»', 'button.player__collapse'],
      ['the pill beside the volume', 'button.player__chevron'],
      ['the ghost at the corner', 'button.player__ghost'],
    ]) {
      test(`${name} collapses the view and gives focus to the bar's toggle`, async ({ page }) => {
        await openByToggle(page)

        const control = player(page).locator(selector)

        await expect(control).toHaveAccessibleName('Згорнути програвач')
        await control.focus()
        await page.keyboard.press('Enter')

        await expect(
          player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true }),
        ).toBeFocused()
        await expect(bar(page)).toBeVisible()
        expect(await isExpanded(page)).toBe(false)
        await expect(page.locator('html')).not.toHaveAttribute('data-player-open', /.*/)
      })
    }

    test('the pill and the ghost are drawn as the design has them (018 round 2, T054)', async ({
      page,
    }) => {
      await openByToggle(page)
      // Off every control: the toggle's click left the pointer where the ghost now is.
      await page.mouse.move(700, 5)

      const pill = await box(page, '.player__chevron')
      const volume = await box(page, '.volume--view')
      const ghost = await box(page, '.player__ghost')
      const dock = await box(page, '.player-dock')
      const style = await page.evaluate(() => {
        const read = (selector: string) => {
          const found = getComputedStyle(document.querySelector(selector)!)

          return { fill: found.backgroundColor, border: found.borderTopWidth }
        }

        return { pill: read('.player__chevron'), ghost: read('.player__ghost') }
      })

      expect(pill.height, 'the pill is a 44px target').toBeGreaterThanOrEqual(44)
      expect(style.pill.fill, 'outlined, never filled').toBe('rgba(0, 0, 0, 0)')
      expect(style.pill.border).toBe('1px')
      expect(Math.abs(pill.y + pill.height / 2 - (volume.y + volume.height / 2))).toBeLessThan(2)
      expect(pill.x, 'in one row with the volume, after it').toBeGreaterThan(
        volume.x + volume.width,
      )
      expect(pill.y + pill.height, 'above the dock, which keeps «Закрити»').toBeLessThan(dock.y)
      expect(ghost.width).toBe(48)
      expect(ghost.height).toBe(48)
      expect(ghost.x + ghost.width, 'at the right').toBeGreaterThan(1440 - 40)
      expect(ghost.y + ghost.height, 'at the bottom').toBeGreaterThan(900 - 40)

      // Round 3: the panel ends above the bar's line and the ghost stands below it.
      const panel = await box(page, '.player__chapters')

      expect(panel.y + panel.height, 'the panel ends above the bar line').toBeLessThanOrEqual(
        900 - 76 + 1,
      )
      expect(panel.y + panel.height, 'the panel ends above the ghost').toBeLessThan(ghost.y)
      expect(style.ghost.fill, 'translucent').toMatch(/^rgba\(/)
      await expect(player(page).getByRole('button', { name: 'Закрити книжку' })).toHaveCount(1)
    })

    test('opened from the book page, «Згорнути» returns focus to «Слухати»', async ({ page }) => {
      await startBook(page)
      await expect(page.locator('.player__heading')).toBeFocused()

      await collapseButton(page).click()
      await expect(page.getByRole('main').locator('.listen__button')).toBeFocused()
    })

    for (const [width, height] of [
      [1280, 800],
      [1440, 900],
    ]) {
      test(`at ${width} × ${height} the view is the viewport's width and the backdrop reaches the edge (FR-004)`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height })
        await openByToggle(page)

        const edge = await page.evaluate(() => ({
          view: document.querySelector('.player__view')!.getBoundingClientRect().width,
          viewport: window.innerWidth,
          atEdge:
            document
              .elementFromPoint(window.innerWidth - 2, window.innerHeight / 2)
              ?.closest('.player__view') !== null,
        }))

        expect(edge.view, 'the view is as wide as the viewport').toBe(edge.viewport)
        expect(edge.atEdge, 'the view is what is drawn at the right edge').toBe(true)
      })
    }

    test('at 1024 × 500 the backdrop stays on the screen when the view scrolls to its end (022 R4)', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1024, height: 500 })
      await openByToggle(page)

      const frame = await page.evaluate(async () => {
        const scroller = document.querySelector('.player__scroller') as HTMLElement

        scroller.scrollTop = scroller.scrollHeight
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))

        const rect = document.querySelector('.player__backdrop-frame')!.getBoundingClientRect()

        return { scrolls: scroller.scrollTop, top: rect.top, bottom: rect.bottom }
      })

      expect(frame.scrolls, 'the view does scroll here').toBeGreaterThan(0)
      expect(frame.top).toBeCloseTo(0, 0)
      expect(frame.bottom).toBeCloseTo(500, 0)
    })

    test('after the bar was folded by the keyboard, a click on its toggle draws no ring on the heading (FR-003)', async ({
      page,
    }) => {
      await openByToggle(page)
      await page.keyboard.press('Escape')
      await expect(
        player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true }),
      ).toBeFocused()

      await player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true }).click()

      await expect(page.locator('.player__heading')).toBeFocused()
      expect(await page.evaluate(() => document.activeElement?.matches(':focus-visible'))).toBe(
        false,
      )
    })

    test('a click does not draw a ring on the heading (FR-003)', async ({ page }) => {
      await startBook(page)
      await collapsePlayer(page)
      await player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true }).click()

      await expect(page.locator('.player__heading')).toBeFocused()
      expect(await page.evaluate(() => document.activeElement?.matches(':focus-visible'))).toBe(
        false,
      )
    })

    test('the page is where it was after collapsing, from the very end of a page (R2)', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 520 })
      await startBook(page)
      await collapsePlayer(page)

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await page.waitForTimeout(150)
      const before = await page.evaluate(() => window.scrollY)

      expect(before, 'the page scrolls at this size').toBeGreaterThan(0)

      await expandPlayer(page)
      await page.waitForTimeout(150)
      expect(await page.evaluate(() => window.scrollY)).toBe(before)

      await collapsePlayer(page)
      await page.waitForTimeout(150)
      expect(await page.evaluate(() => window.scrollY)).toBe(before)
    })

    test('below 30em tall the view is in the page, nothing is inert and the bar is still hidden', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1024, height: 400 })
      await startBook(page)

      await expect(bar(page)).toBeHidden()
      await expect(page.locator('html')).not.toHaveAttribute('data-player-open', /.*/)
      await expect(page.locator('#main')).toHaveJSProperty('inert', false)
      expect(
        await page
          .locator(`${REGION} .player__view`)
          .evaluate((view) => getComputedStyle(view).position),
      ).toBe('relative')
    })

    test('with the session ended under the open view, «Увійти» is in the view once', async ({
      page,
    }) => {
      await openByToggle(page)

      await page.route(/\/api\/books\/[^/]+\/chapters\/\d+\/recording$/, (route) =>
        route.fulfill({ status: 401 }),
      )
      await page.route(/\/api\/account\/session$/, (route) =>
        route.request().method() === 'GET'
          ? route.fulfill({ json: { signedIn: false, email: null, isVerifiedBeneficiary: false } })
          : route.fallback(),
      )
      await player(page)
        .getByRole('button', { name: /^Наступний розділ: / })
        .click()

      await expect(player(page)).toContainText('Сеанс завершився. Увійдіть, щоб слухати далі.')
      await expect(player(page).getByRole('link', { name: 'Увійти', exact: true })).toHaveCount(1)
      await expect(player(page).getByRole('link', { name: 'Увійти', exact: true })).toBeVisible()
    })

    test('with the playing chapter the last of eight, its row is inside the panel after opening (R10)', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await startBook(page)

      const rows = page.locator('[role="tabpanel"]:not([hidden]) li')

      await rows.last().getByRole('button').click()
      await collapsePlayer(page)
      await player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true }).click()

      const inside = await page.evaluate(() => {
        const area = document
          .querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])')!
          .getBoundingClientRect()
        const row = document
          .querySelector<HTMLElement>('[role="tabpanel"]:not([hidden]) [aria-current="true"]')!
          .getBoundingClientRect()

        return row.top >= area.top - 0.5 && row.bottom <= area.bottom + 0.5
      })

      expect(inside).toBe(true)
    })

    test('resizing across the column bands keeps the selected tab and its focus', async ({
      page,
    }) => {
      await openByToggle(page)

      const notes = page.getByRole('tab', { name: /^Нотатки/ })

      await notes.click()
      await notes.focus()

      for (const [width, height] of [
        [1100, 800],
        [600, 800],
      ]) {
        await page.setViewportSize({ width, height })
        await expect(notes).toHaveAttribute('aria-selected', 'true')
        await expect(notes).toBeFocused()
      }
    })
  })
})
