import { expect, test, type Locator, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { collapsePlayer, expandPlayer, waitForHydration } from './support'

/**
 * User Story 3 of 018: a reset badge on the dock's speed and sleep timer items
 * (FR-016 to FR-024).
 *
 * While the speed is not 1× the speed item carries a small round button that
 * puts it back, and while a timer runs the timer item carries one that turns it
 * off. A press opens no sheet, says the change once through the player's status
 * region, and leaves focus on the item. The badge is never drawn on the bar's
 * speed pill, is at least 24 by 24 (WCAG 2.5.8) and leaves its item a 44 by 44
 * rectangle it does not cover.
 *
 * Serial, with one session for the file, because signing in goes through a
 * mailbox and is slow. The clock test installs `page.clock` before the first
 * navigation and moves it in steps of at most a minute (CLAUDE.md).
 */

const STATE = 'test-results/player-reset-state.json'
const BOOK_PATH = `/books/${BOOK}`
const REGION = 'section[aria-label="Програвач"]'

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function dock(page: Page) {
  return player(page).getByRole('group', { name: 'Дії програвача' })
}

function speedItem(page: Page) {
  return dock(page).getByRole('button', { name: /^Швидкість: / })
}

function timerItem(page: Page) {
  return dock(page).getByRole('button', { name: /^Таймер сну: / })
}

function speedBadge(page: Page) {
  return dock(page).getByRole('button', { name: 'Скинути швидкість до 1×' })
}

function timerBadge(page: Page) {
  return dock(page).getByRole('button', { name: 'Вимкнути таймер сну' })
}

/** The player's one status region, which says what no visible text does. */
function status(page: Page) {
  return page.locator('body > [role="status"]')
}

async function start(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
  await page.getByRole('main').locator('.listen__button').click()
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
    .toBe(false)
  await expandPlayer(page)
  await expect(dock(page)).toBeVisible()
}

/** Sets a speed through the sheet, by keyboard (Space chooses; Enter would too), and closes it. */
async function setSpeed(page: Page, label: string) {
  await speedItem(page).focus()
  await page.keyboard.press('Enter')
  const sheet = page.getByRole('dialog', { name: 'Швидкість' })

  await expect(sheet).toBeVisible()
  await sheet.getByRole('radio', { name: label, exact: true }).focus()
  await page.keyboard.press('Space')
  await expect(sheet.getByRole('radio', { name: label, exact: true })).toBeChecked()
  await sheet.getByRole('button', { name: 'Закрити' }).click()
  await expect(sheet).toHaveCount(0)
}

/** Starts a timer by choosing a chip, by keyboard (a choice closes the sheet). */
async function setTimer(page: Page, label: string) {
  await timerItem(page).focus()
  await page.keyboard.press('Enter')
  const sheet = page.getByRole('dialog', { name: 'Таймер сну' })

  await expect(sheet).toBeVisible()
  await sheet.getByRole('radio', { name: label, exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(sheet).toHaveCount(0)
}

test.describe('the reset badges on the dock', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE, viewport: { width: 1440, height: 900 } })

  test('shows no badge at 1× with no timer', async ({ page }) => {
    await start(page)

    await expect(page.locator('.dock-reset')).toHaveCount(0)
    await expect(speedItem(page)).toHaveAccessibleName('Швидкість: 1×')
  })

  test('puts the speed back to 1× with a click: no sheet, said once, focus on the item', async ({
    page,
  }) => {
    await start(page)
    await setSpeed(page, '1,5×')

    await expect(speedItem(page)).toHaveAccessibleName('Швидкість: 1,5×')
    await expect(speedBadge(page)).toBeVisible()
    expect(await page.evaluate(() => document.querySelector('audio')!.playbackRate)).toBe(1.5)

    await speedBadge(page).click()

    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(speedItem(page)).toHaveAccessibleName('Швидкість: 1×')
    await expect(speedItem(page)).toBeFocused()
    await expect(speedBadge(page)).toHaveCount(0)
    await expect(status(page)).toHaveText('Швидкість: 1×.')
    expect(await page.evaluate(() => document.querySelector('audio')!.playbackRate)).toBe(1)
  })

  test('a click on the badge after Tab put focus on the item leaves the item with no ring', async ({
    page,
  }) => {
    await start(page)
    await setSpeed(page, '1,5×')

    await speedItem(page).focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(speedItem(page)).toBeFocused()

    await speedBadge(page).click()

    await expect(speedItem(page)).toHaveAccessibleName('Швидкість: 1×')
    await expect(speedItem(page)).toBeFocused()
    expect(await page.evaluate(() => document.activeElement?.matches(':focus-visible'))).toBe(false)
  })

  test('puts the speed back by keyboard: Tab from the item reaches the badge', async ({ page }) => {
    await start(page)
    await setSpeed(page, '2×')

    await speedItem(page).focus()
    await page.keyboard.press('Tab')
    await expect(speedBadge(page)).toBeFocused()
    await page.keyboard.press('Enter')

    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(speedItem(page)).toBeFocused()
    await expect(speedItem(page)).toHaveAccessibleName('Швидкість: 1×')
    await expect(status(page)).toHaveText('Швидкість: 1×.')
  })

  for (const choice of ['15 хв', 'До кінця розділу']) {
    test(`turns a timer off from its badge: ${choice}`, async ({ page }) => {
      await start(page)
      await setTimer(page, choice)

      await expect(timerBadge(page)).toBeVisible()
      await timerBadge(page).click()

      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(timerItem(page)).toHaveAccessibleName('Таймер сну: вимкнено')
      await expect(timerItem(page)).toBeFocused()
      await expect(timerBadge(page)).toHaveCount(0)
      await expect(status(page)).toHaveText('Таймер сну вимкнено.')
    })
  }

  test('keeps the Tab order: speed, its badge, timer, its badge, the next item', async ({
    page,
  }) => {
    await start(page)
    await setSpeed(page, '1,5×')
    await setTimer(page, '15 хв')

    await speedItem(page).focus()

    const names: string[] = []

    for (let step = 0; step < 4; step += 1) {
      await page.keyboard.press('Tab')
      names.push(
        await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? ''),
      )
    }

    expect(names.slice(0, 3)).toEqual([
      'Скинути швидкість до 1×',
      expect.stringMatching(/^Таймер сну: /),
      'Вимкнути таймер сну',
    ])
    expect(names[3]).not.toMatch(/^(Швидкість|Таймер сну|Скинути|Вимкнути)/)
  })

  test('has no badge on the bar when collapsed', async ({ page }) => {
    await start(page)
    await setSpeed(page, '1,5×')
    await collapsePlayer(page)

    await expect(page.locator(`${REGION} .player__rate`)).toContainText('1,5×')
    await expect(page.locator(`${REGION} .player__bar .dock-reset`)).toHaveCount(0)
  })

  for (const size of [
    { name: '1440', width: 1440, height: 900, touch: false },
    { name: '1280', width: 1280, height: 800, touch: false },
    { name: '390', width: 390, height: 844, touch: true },
  ]) {
    test.describe(`at ${size.name}`, () => {
      test.use({
        viewport: { width: size.width, height: size.height },
        hasTouch: size.touch,
        isMobile: size.touch,
      })

      test('draws each badge at least 24 by 24 and leaves its item a 44 by 44 rectangle', async ({
        page,
      }) => {
        await start(page)
        await setSpeed(page, '1,5×')
        await setTimer(page, '15 хв')

        for (const [item, badge] of [
          [speedItem(page), speedBadge(page)],
          [timerItem(page), timerBadge(page)],
        ]) {
          const outer = (await item.boundingBox())!
          const small = (await badge.boundingBox())!

          expect(small.width).toBeGreaterThanOrEqual(24)
          expect(small.height).toBeGreaterThanOrEqual(24)

          // The badge sits over the item's upper right corner, so what it leaves
          // is the item's full height beside it, or its full width below it.
          const besideIt = small.x - outer.x
          const aboveIt = small.y - outer.y

          expect(
            (besideIt >= 44 && outer.height >= 44) || (aboveIt >= 44 && outer.width >= 44),
            `${outer.width} by ${outer.height} item, badge at ${besideIt}, ${aboveIt}`,
          ).toBe(true)
          expect(outer.width).toBeGreaterThanOrEqual(44)
          expect(outer.height).toBeGreaterThanOrEqual(44)
        }
      })

      // 018 round 2, T055: the badge is laid over the corner, 24px, 2px in from the top and the
      // right, and the item's icon and word do not move when it comes or goes.
      test('lays a 24px badge over the corner and moves nothing in its item', async ({ page }) => {
        await start(page)

        const iconOf = async (item: Locator) => (await item.locator('svg').first().boundingBox())!
        const wordOf = async (item: Locator) =>
          (await item.locator('.dock-item__word').boundingBox())!
        const before = { icon: await iconOf(speedItem(page)), word: await wordOf(speedItem(page)) }

        await setSpeed(page, '1,5×')
        await setTimer(page, '15 хв')

        for (const [item, badge] of [
          [speedItem(page), speedBadge(page)],
          [timerItem(page), timerBadge(page)],
        ]) {
          const outer = (await item.boundingBox())!
          const small = (await badge.boundingBox())!

          expect(small.width).toBe(24)
          expect(small.height).toBe(24)
          expect(small.y - outer.y, 'two pixels from the top').toBeCloseTo(2, 0)
          expect(outer.x + outer.width - (small.x + small.width), 'and from the right').toBeCloseTo(
            2,
            0,
          )
        }

        // The icon's own box is where it was, to the pixel, and on one line with an item
        // that has no badge.
        const after = await iconOf(speedItem(page))
        const plain = await iconOf(dock(page).getByRole('button', { name: /^Нотатка/ }))

        expect(after.x).toBeCloseTo(before.icon.x, 0)
        expect(after.y).toBeCloseTo(before.icon.y, 0)
        expect((await wordOf(speedItem(page))).y).toBeCloseTo(before.word.y, 0)
        expect(after.y, 'icons on one line').toBeCloseTo(plain.y, 0)
        expect((await iconOf(timerItem(page))).y).toBeCloseTo(plain.y, 0)

        await speedBadge(page).click()
        await timerBadge(page).click()

        const back = await iconOf(speedItem(page))

        expect(back.x).toBeCloseTo(before.icon.x, 0)
        expect(back.y).toBeCloseTo(before.icon.y, 0)
      })
    })
  }

  test('is visible under forced colours', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    await start(page)
    await setSpeed(page, '1,5×')

    const border = await speedBadge(page).evaluate((badge) => {
      const style = getComputedStyle(badge)

      return { color: style.borderTopColor, width: style.borderTopWidth }
    })

    expect(border.width).not.toBe('0px')
    expect(border.color).not.toBe('rgba(0, 0, 0, 0)')
  })

  test('moves focus to the item when the timer ends by itself with its badge focused', async ({
    page,
  }) => {
    await page.clock.install()
    await start(page)
    await page.clock.pauseAt(Date.now() + 1000)
    await setTimer(page, '10 хв')
    await timerBadge(page).focus()

    for (let left = 10 * 60_000 + 5_000; left > 0; left -= 60_000) {
      await page.clock.runFor(Math.min(left, 60_000))
    }

    await expect(timerBadge(page)).toHaveCount(0)
    await expect(timerItem(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    await expect(timerItem(page)).toBeFocused()
  })
})
