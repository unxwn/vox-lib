import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { BOOK, uncheckedContrast } from './pages'
import { signIn } from './session-fixture'
import { collapsePlayer, expandPlayer, waitForHydration } from './support'

/**
 * The volume control (015 US1), against the real stack: a group «Гучність» with
 * a speaker button and a slider, in the bar from 60em and in a row of the
 * expanded view, on a hovering fine pointer whose browser honours volume writes
 * and nowhere else.
 *
 * Serial, with one session for the file, because signing in goes through a
 * mailbox and is slow. Each test's fresh context starts with no `voxlib.volume`;
 * a reload inside a test keeps it.
 */

const STATE = 'test-results/player-volume-state.json'
const REGION = 'section[aria-label="Програвач"]'
const BOOK_PATH = `/books/${BOOK}`
const MINIMUM = 44

/** Starts the book from its page and folds the full player the press opened (014 FR-006). */
async function start(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
  await page.getByRole('main').locator('.listen__button').click()
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
    .toBe(false)
  await collapsePlayer(page)
}

/** The volume of every audio element, the book's first and the note preview's second. */
function volumes(page: Page): Promise<number[]> {
  return page.evaluate(() => [...document.querySelectorAll('audio')].map((audio) => audio.volume))
}

function group(scope: Locator | Page) {
  return scope.getByRole('group', { name: 'Гучність', exact: true })
}

function slider(scope: Locator | Page) {
  return scope.getByRole('slider', { name: 'Рівень гучності', exact: true })
}

function bar(page: Page) {
  return page.locator(`${REGION} .player__bar`)
}

/** The element the toggle's `aria-controls` names. */
async function view(page: Page): Promise<Locator> {
  const id = await page
    .getByRole('region', { name: 'Програвач' })
    .getByRole('button', { name: 'Розгорнути програвач', exact: true })
    .getAttribute('aria-controls')

  return page.locator(`[id="${id}"]`)
}

/** Reaches `level` from the end: End, then arrows left, five per press. */
async function reach(page: Page, level: number) {
  const control = slider(bar(page))

  await control.focus()
  await page.keyboard.press('End')

  for (let left = (100 - level) / 5; left > 0; left--) {
    await page.keyboard.press('ArrowLeft')
  }

  await expect(control).toHaveValue(String(level))
}

test.describe('the volume control, signed in', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE, viewport: { width: 1440, height: 900 } })

  test('sits in the bar between the clock and the speed, named as the contract gives it', async ({
    page,
  }) => {
    await start(page)

    const controls = group(bar(page))

    await expect(controls).toHaveCount(1)
    await expect(controls.getByRole('button')).toHaveAccessibleName('Вимкнути звук')

    const range = slider(controls)

    await expect(range).toHaveValue('100')
    await expect(range).toHaveAttribute('aria-valuetext', '100 відсотків')

    const order = await page.evaluate((region) => {
      const root = document.querySelector(region)!
      const clock = root.querySelector('.player__clock')!
      const volume = root.querySelector('.player__bar [role="group"]')!
      const rate = root.querySelector('.player__rate')!
      const before = (a: Element, b: Element) =>
        Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

      return { clockFirst: before(clock, volume), rateLast: before(volume, rate) }
    }, REGION)

    expect(order).toEqual({ clockFirst: true, rateLast: true })

    const bubble = page.locator(`${REGION} .volume__bubble`)

    await expect(bubble).not.toBeVisible()
    await range.focus()
    await expect(bubble).toBeVisible()
    await expect(bubble).toHaveText('100%')

    await page.keyboard.press('Tab')
    await expect(bubble).not.toBeVisible()
  })

  test('keys move it by five, Home and End reach the ends', async ({ page }) => {
    await start(page)

    const controls = group(bar(page))
    const range = slider(controls)

    await range.focus()
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('ArrowLeft')
    await expect(range).toHaveAttribute('aria-valuetext', '90 відсотків')
    for (const volume of await volumes(page)) {
      expect(volume).toBeCloseTo(0.9, 2)
    }

    await page.keyboard.press('Home')
    await expect(range).toHaveValue('0')
    await expect(controls).toHaveAttribute('data-muted', '')
    await expect(controls.getByRole('button')).toHaveAccessibleName('Увімкнути звук')
    expect(await volumes(page)).toEqual([0, 0])

    await page.keyboard.press('End')
    await expect(range).toHaveValue('100')
    await expect(controls).not.toHaveAttribute('data-muted')
    await expect(controls.getByRole('button')).toHaveAccessibleName('Вимкнути звук')
  })

  test('a drag stops on any whole percent, and an arrow then moves five from there', async ({
    page,
  }) => {
    await start(page)

    const range = slider(group(bar(page)))

    await range.fill('43')
    await expect(range).toHaveValue('43')
    for (const volume of await volumes(page)) {
      expect(volume).toBeCloseTo(0.43, 2)
    }

    await range.focus()
    await page.keyboard.press('ArrowRight')
    await expect(range).toHaveValue('48')
  })

  test('mutes and gives back the level', async ({ page }) => {
    await start(page)
    await reach(page, 60)

    const controls = group(bar(page))
    const button = controls.getByRole('button')
    const range = slider(controls)

    await button.click()
    expect(await volumes(page)).toEqual([0, 0])
    await expect(range).toHaveValue('0')
    await expect(button).toHaveAccessibleName('Увімкнути звук')

    await button.click()
    for (const volume of await volumes(page)) {
      expect(volume).toBeCloseTo(0.6, 2)
    }
    await expect(range).toHaveValue('60')
    await expect(button).toHaveAccessibleName('Вимкнути звук')

    // Home mutes with the level kept, so the button brings 60 back.
    await range.focus()
    await page.keyboard.press('Home')
    await expect(range).toHaveValue('0')
    await button.click()
    await expect(range).toHaveValue('60')
  })

  test('moving the slider while muted unmutes at its value', async ({ page }) => {
    await start(page)
    await reach(page, 60)

    const controls = group(bar(page))
    const range = slider(controls)

    await controls.getByRole('button').click()
    await expect(controls).toHaveAttribute('data-muted', '')

    await range.focus()
    await page.keyboard.press('ArrowRight')
    await expect(range).toHaveValue('5')
    await expect(controls).not.toHaveAttribute('data-muted')
    for (const volume of await volumes(page)) {
      expect(volume).toBeCloseTo(0.05, 2)
    }
  })

  test('is remembered on this device', async ({ page }) => {
    await start(page)
    await reach(page, 40)

    await start(page)
    await expect(slider(bar(page))).toHaveValue('40')
    await expect.poll(() => volumes(page)).toEqual([0.4, 0.4])
    expect(await page.evaluate(() => localStorage.getItem('voxlib.volume'))).toBe(
      '{"level":40,"muted":false}',
    )

    await group(bar(page)).getByRole('button').click()
    await start(page)
    await expect(slider(bar(page))).toHaveValue('0')
    await expect(group(bar(page)).getByRole('button')).toHaveAccessibleName('Увімкнути звук')
    await expect.poll(() => volumes(page)).toEqual([0, 0])
  })

  test('is never drawn twice', async ({ page }) => {
    await start(page)
    await expandPlayer(page)

    const expanded = await view(page)

    await expect(group(bar(page))).toHaveCount(0)
    await expect(group(expanded)).toHaveCount(1)
    await expect(group(expanded).locator('.volume__value')).toHaveText('100%')
    await expect(slider(page)).toHaveCount(1)

    const order = await page.evaluate(() => {
      const row = document.querySelector('.volume--view')!
      const transport = document.querySelector('.player__transport--large')!
      const dock = document.querySelector('.player-dock')!
      const before = (a: Element, b: Element) =>
        Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

      return { afterTransport: before(transport, row), beforeDock: before(row, dock) }
    })

    expect(order).toEqual({ afterTransport: true, beforeDock: true })

    await collapsePlayer(page)
    await expect(group(bar(page))).toHaveCount(1)
  })

  test('needs room in the bar', async ({ page }) => {
    await start(page)

    await page.setViewportSize({ width: 959, height: 800 })
    await expect(group(bar(page))).toBeHidden()
    expect(
      await page
        .locator(`${REGION} .player__bar .player__roomy-only`)
        .evaluate((element) => getComputedStyle(element).display),
    ).toBe('none')
    await expandPlayer(page)
    await expect(group(await view(page))).toBeVisible()
    await collapsePlayer(page)

    for (const [width, height] of [
      [960, 800],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height })
      await expect(group(bar(page))).toBeVisible()

      const fit = await page.evaluate(() => ({
        titles: document.querySelector('.player__titles')!.getBoundingClientRect().width,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }))

      expect(fit.titles, `the titles at ${width}`).toBeGreaterThanOrEqual(160)
      expect(fit.scrollWidth).toBeLessThanOrEqual(fit.innerWidth)
    }
  })

  test('is absent on a touch device, and leaves the volume full', async ({ browser }) => {
    const context = await browser.newContext({
      storageState: STATE,
      hasTouch: true,
      isMobile: true,
      viewport: { width: 1024, height: 768 },
    })

    await context.addInitScript(() =>
      localStorage.setItem('voxlib.volume', '{"level":30,"muted":true}'),
    )

    const page = await context.newPage()

    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
    await page.getByRole('main').locator('.listen__button').click()
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), {
        timeout: 10_000,
      })
      .toBe(false)

    await expect(page.getByRole('group', { name: 'Гучність' })).toHaveCount(0)
    await expandPlayer(page)
    await expect(page.getByRole('group', { name: 'Гучність' })).toHaveCount(0)
    expect(await volumes(page)).toEqual([1, 1])

    await context.close()
  })

  test('is absent where volume writes are ignored (an iPad with a trackpad)', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
        configurable: true,
        get: () => 1,
        set: () => {},
      })
    })
    await start(page)

    await expect(group(bar(page))).toHaveCount(0)
    await expandPlayer(page)
    await expect(group(await view(page))).toHaveCount(0)
  })

  test('touches no key outside its own controls', async ({ page }) => {
    await start(page)
    await reach(page, 60)

    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    for (const key of ['ArrowUp', 'ArrowDown', 'm', 'M']) {
      await page.keyboard.press(key)
    }

    for (const volume of await volumes(page)) {
      expect(volume).toBeCloseTo(0.6, 2)
    }
    await expect(slider(bar(page))).toHaveValue('60')
  })

  for (const { width, height, inBar } of [
    { width: 1440, height: 900, inBar: true },
    { width: 1024, height: 768, inBar: true },
    { width: 390, height: 844, inBar: false },
  ]) {
    test(`passes axe, keeps its targets, and its contrast is measured at ${width} pixels`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await start(page)

      const states: { name: string; scope: string }[] = []

      if (inBar) {
        await slider(bar(page)).focus()
        await expect(page.locator(`${REGION} .volume__bubble`)).toBeVisible()
        states.push({ name: 'the bar with the bubble', scope: `${REGION} .player__bar .volume` })
      } else {
        await expect(group(bar(page))).toBeHidden()
      }

      for (const { name, scope } of states) {
        const { violations, incomplete } = await new AxeBuilder({ page })
          .include(scope)
          .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
          .analyze()

        expect(
          violations.map((violation) => violation.id),
          name,
        ).toEqual([])
        expect(
          incomplete
            .filter((result) => result.id === 'color-contrast')
            .flatMap((result) => result.nodes.map((node) => node.html.slice(0, 120))),
          name,
        ).toEqual([])

        await expectTargets(page, scope)
      }

      await expandPlayer(page)

      // The new row only: the rest of the view, skip numbers drawn as SVG text
      // included, is measured by player-layout.spec.ts.
      const scope = `${REGION} .volume--view`
      const { violations, incomplete } = await new AxeBuilder({ page })
        .include(scope)
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()

      expect(violations.map((violation) => violation.id)).toEqual([])
      expect(await uncheckedContrast(page, incomplete)).toEqual([])
      await expectTargets(page, `${REGION} .volume--view`)
    })
  }

  test('goes for the visit once a write is ignored (FR-002)', async ({ page }) => {
    // Honoured until the page says otherwise, then ignored, as a platform that changes its mind.
    await page.addInitScript(() => {
      let held = 1

      Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
        configurable: true,
        get: () => held,
        set: (value: number) => {
          if (!(window as unknown as { __ignoreVolume?: boolean }).__ignoreVolume) {
            held = value
          }
        },
      })
    })
    await start(page)
    await expect(group(bar(page))).toBeVisible()

    await page.evaluate(() => {
      ;(window as unknown as { __ignoreVolume: boolean }).__ignoreVolume = true
    })
    await slider(bar(page)).focus()
    await page.keyboard.press('ArrowLeft')

    await expect(group(bar(page))).toHaveCount(0)
    await expandPlayer(page)
    await expect(group(await view(page))).toHaveCount(0)
  })
})

/** Every button and slider under `scope` is at least 44 pixels in each direction that matters. */
async function expectTargets(page: Page, scope: string) {
  const sizes = await page.evaluate((selector) => {
    const root = document.querySelector(selector)!

    return [...root.querySelectorAll<HTMLElement>('.volume__mute, .volume__slider')].map(
      (element) => {
        const box = element.getBoundingClientRect()

        return {
          kind: element.className,
          width: box.width,
          height: box.height,
        }
      },
    )
  }, scope)

  expect(sizes.length).toBeGreaterThan(0)

  for (const size of sizes) {
    expect(size.height, size.kind).toBeGreaterThanOrEqual(MINIMUM)

    if (size.kind.includes('mute')) {
      expect(size.width, size.kind).toBeGreaterThanOrEqual(MINIMUM)
    }
  }
}
