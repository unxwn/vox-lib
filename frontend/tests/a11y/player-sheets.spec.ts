import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * User Story 1 of 011: the dock of actions in the expanded player and the one
 * shape of sheet its items open (FR-001 to FR-008, research R4 to R6).
 *
 * Speed, sleep timer and skip step each open a sheet with a title, a close
 * button and native radios drawn as chips. Per sheet: opened with the keyboard,
 * focus on the checked chip (the first one for a timer that is not running),
 * the arrows change the value live, Enter commits and closes the speed and
 * timer sheets and not the skip one, Escape, the close button and a press on
 * the backdrop close, focus goes back to the dock item, axe finds nothing with
 * the sheet open, and the sheet stands above its item on a wide screen and
 * rises from the bottom on a phone.
 *
 * Serial, with one session for the file, because signing in goes through a
 * mailbox and is slow. Each test starts in a fresh context made from the saved
 * session, so no test inherits another's speed, timer or skip step.
 */

const STATE = 'test-results/player-sheets-state.json'
const BOOK_PATH = `/books/${BOOK}`

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function dock(page: Page) {
  return player(page).getByRole('group', { name: 'Дії програвача' })
}

/** The dock's items by the beginning of their names. */
const ITEMS = {
  speed: /^Швидкість: /,
  timer: /^Таймер сну: /,
  skip: /^Крок перемотки: /,
}

function item(page: Page, which: keyof typeof ITEMS) {
  return dock(page).getByRole('button', { name: ITEMS[which] })
}

async function startAndExpand(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  // Attached, not visible: below 40em the account slot is in the page and not
  // drawn (011 FR-022), and this is only waiting for the session to resolve.
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
  await page.getByRole('main').getByRole('button', { name: 'Слухати розділ Вступ' }).click()
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
    .toBe(false)
  const toggle = player(page).getByRole('button', { name: 'Розгорнути програвач' })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(dock(page)).toBeVisible()
}

async function box(locator: Locator) {
  const found = await locator.boundingBox()

  if (found === null) {
    throw new Error('Expected a visible element to measure.')
  }

  return found
}

/** A point on the backdrop: inside the viewport and outside the sheet's box. */
async function backdropPoint(page: Page, sheet: Locator) {
  const { x, y } = await box(sheet)
  const viewport = page.viewportSize()!

  return { x: x > 40 ? 8 : viewport.width - 8, y: y > 40 ? 8 : viewport.height - 8 }
}

test.describe('the dock and its sheets, signed in', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test('speed: opens from the keyboard, arrows preview, Enter applies and closes', async ({
    page,
  }) => {
    await startAndExpand(page)
    const opener = item(page, 'speed')

    await expect(opener).toHaveAccessibleName('Швидкість: 1×')
    await expect(opener).toHaveAttribute('aria-haspopup', 'dialog')
    await expect(opener).toHaveAttribute('aria-expanded', 'false')

    await opener.focus()
    await page.keyboard.press('Enter')

    const sheet = page.getByRole('dialog', { name: 'Швидкість' })
    await expect(sheet).toBeVisible()
    await expect(opener).toHaveAttribute('aria-expanded', 'true')
    await expect(sheet.getByRole('button', { name: 'Закрити', exact: true })).toBeVisible()
    await expect(sheet.getByRole('radio')).toHaveText(['', '', '', '', '', '', ''])
    await expect(sheet.locator('.chip__face')).toHaveText([
      '0,5×',
      '0,75×',
      '1× звичайна',
      '1,25×',
      '1,5×',
      '1,75×',
      '2×',
    ])
    await expect(sheet.getByText("Запам'ятовується на цьому пристрої.")).toBeVisible()

    // One compact row of equal segments, 1× in bold, and nothing else: no
    // captions, and a tip that is plain text (2026-12-08).
    const boxes = await sheet
      .locator('.chip')
      .evaluateAll((chips) => chips.map((chip) => chip.getBoundingClientRect().toJSON()))

    expect(new Set(boxes.map((box) => Math.round(box.top))).size, 'one row').toBe(1)
    expect(
      Math.max(...boxes.map((box) => box.width)) - Math.min(...boxes.map((box) => box.width)),
    ).toBeLessThanOrEqual(1.5)
    await expect(sheet.getByText('Повільніше')).toHaveCount(0)
    await expect(sheet.getByText('Швидше', { exact: true })).toHaveCount(0)
    await expect(sheet.locator('.chip--default .chip__face')).toHaveCSS('font-weight', '700')
    await expect(sheet.locator('.sheet__tip')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')

    // Focus is on the checked chip.
    await expect(sheet.getByRole('radio', { name: '1× звичайна', exact: true })).toBeFocused()
    await expect(sheet.getByRole('radio', { name: '1× звичайна', exact: true })).toBeChecked()

    // An arrow previews: the speed changes, the sheet stays, the dock follows.
    await page.keyboard.press('ArrowRight')
    await expect(sheet.getByRole('radio', { name: '1,25×', exact: true })).toBeChecked()
    await expect(sheet).toBeVisible()
    await expect(opener).toHaveAccessibleName('Швидкість: 1,25×')
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')!.playbackRate))
      .toBe(1.25)

    // Space changes nothing about the sheet being open either.
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Space')
    await expect(sheet).toBeVisible()
    await expect(opener).toHaveAccessibleName('Швидкість: 1,5×')

    // Enter chooses and stays, too: only the sheet's own ways close it.
    await page.keyboard.press('Enter')
    await expect(sheet).toBeVisible()
    await expect(sheet.getByRole('radio', { name: '1,5×', exact: true })).toBeFocused()
    expect(await page.evaluate(() => localStorage.getItem('voxlib.playbackRate'))).toBe('1.5')

    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(opener).toBeFocused()
    await expect(opener).toHaveAttribute('aria-expanded', 'false')
    await expect(opener).toContainText('1,5×')
  })

  test('speed: a press on a chip applies it and the sheet stays, and the bar offers the same sheet', async ({
    page,
  }) => {
    await startAndExpand(page)
    const opener = item(page, 'speed')

    await opener.click()
    const sheet = page.getByRole('dialog', { name: 'Швидкість' })
    const chosen = sheet.getByRole('radio', { name: '1,75×', exact: true })
    await chosen.click({ force: true })
    await expect(sheet).toBeVisible()
    await expect(chosen).toBeChecked()
    await expect(chosen).toBeFocused()
    await expect(opener).toHaveAccessibleName('Швидкість: 1,75×')
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')!.playbackRate))
      .toBe(1.75)

    // Its own close button closes it, and focus goes back.
    await sheet.getByRole('button', { name: 'Закрити', exact: true }).click()
    await expect(sheet).toHaveCount(0)
    await expect(opener).toBeFocused()

    // Collapsed, the bar's own button opens the same sheet, above itself.
    const toggle = player(page).getByRole('button', { name: 'Розгорнути програвач' })
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')

    const barButton = player(page).locator('.player__bar .player__rate')
    await expect(barButton).toHaveAccessibleName('Швидкість: 1,75×')
    await expect(barButton).toHaveAttribute('aria-haspopup', 'dialog')
    await barButton.click()

    const barSheet = page.getByRole('dialog', { name: 'Швидкість' })
    await expect(barSheet).toBeVisible()
    await expect(barSheet.getByRole('radio', { name: '1,75×', exact: true })).toBeChecked()
    expect((await box(barSheet)).y + (await box(barSheet)).height).toBeLessThanOrEqual(
      (await box(barButton)).y,
    )

    await barSheet.getByRole('radio', { name: '0,75×', exact: true }).click({ force: true })
    await expect(barSheet).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(barSheet).toHaveCount(0)
    await expect(barButton).toBeFocused()
    await expect(barButton).toHaveAccessibleName('Швидкість: 0,75×')
  })

  test('speed: a remembered 2,5× plays at 2× and says so', async ({ page }) => {
    await page.goto(BOOK_PATH)
    await page.evaluate(() => localStorage.setItem('voxlib.playbackRate', '2.5'))
    await startAndExpand(page)

    await expect(item(page, 'speed')).toHaveAccessibleName('Швидкість: 2×')
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')!.playbackRate))
      .toBe(2)
  })

  test('timer: opens on the first chip, a chip starts it and closes, «Вимкнути» stops it', async ({
    page,
  }) => {
    await startAndExpand(page)
    const opener = item(page, 'timer')

    await expect(opener).toHaveAccessibleName('Таймер сну: вимкнено')
    await expect(opener).toContainText('Таймер')

    await opener.focus()
    await page.keyboard.press('Enter')

    const sheet = page.getByRole('dialog', { name: 'Таймер сну' })
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('.chip__face')).toHaveText([
      '15 хв',
      '30 хв',
      '45 хв',
      '1 год',
      'До кінця розділу',
    ])
    // No timer: nothing is chosen, and focus is on the first chip.
    await expect(sheet.getByRole('radio', { checked: true })).toHaveCount(0)
    await expect(sheet.getByRole('radio', { name: '15 хв', exact: true })).toBeFocused()
    await expect(sheet.getByText('Зупиниться через')).toHaveCount(0)

    // The arrows choose, which starts the timer: the sheet stays and shows it.
    await page.keyboard.press('ArrowDown')
    await expect(sheet.getByRole('radio', { name: '30 хв', exact: true })).toBeChecked()
    await expect(sheet.getByText('Зупиниться через')).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Вимкнути', exact: true })).toBeVisible()

    await page.keyboard.press('Enter')
    await expect(sheet).toHaveCount(0)
    await expect(opener).toBeFocused()
    await expect(opener).toHaveAccessibleName(/^Таймер сну: ще (29|30) хвилин/)
    // The dock shows the clock where the word was.
    await expect
      .poll(() =>
        opener.locator('.dock-item__word').evaluate((e) => getComputedStyle(e, '::after').content),
      )
      .toMatch(/^"(29|30):\d\d"$/)

    // Open again: the running timer is shown, and «Вимкнути» stops it.
    await opener.click()
    await expect(sheet.getByText('Зупиниться через')).toBeVisible()
    await expect(sheet.getByRole('radio', { name: '30 хв', exact: true })).toBeFocused()
    await sheet.getByRole('button', { name: 'Вимкнути', exact: true }).click()
    await expect(sheet).toHaveCount(0)
    await expect(opener).toBeFocused()
    await expect(opener).toHaveAccessibleName('Таймер сну: вимкнено')
    await expect(opener).toContainText('Таймер')

    // «До кінця розділу» is a chip like the others.
    await opener.click()
    await sheet.getByRole('radio', { name: 'До кінця розділу', exact: true }).click({ force: true })
    await expect(sheet).toHaveCount(0)
    await expect(opener).toHaveAccessibleName('Таймер сну: до кінця розділу')
  })

  test('skip step: two groups, both changeable before closing, the buttons follow at once', async ({
    page,
  }) => {
    await startAndExpand(page)
    const opener = item(page, 'skip')

    await expect(opener).toHaveAccessibleName('Крок перемотки: назад 10 секунд, вперед 10 секунд')

    await opener.focus()
    await page.keyboard.press('Enter')

    const sheet = page.getByRole('dialog', { name: 'Крок перемотки' })
    await expect(sheet).toBeVisible()
    const back = sheet.getByRole('group', { name: 'Назад' })
    const forward = sheet.getByRole('group', { name: 'Вперед' })

    for (const group of [back, forward]) {
      await expect(group.locator('.chip__face')).toHaveText(['5 с', '10 с', '15 с', '30 с'])
      await expect(group.getByRole('radio', { name: '10 с', exact: true })).toBeChecked()
    }

    // Focus on the checked chip of the back group; six keystrokes set both.
    await expect(back.getByRole('radio', { name: '10 с', exact: true })).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Tab')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')

    await expect(back.getByRole('radio', { name: '15 с', exact: true })).toBeChecked()
    await expect(forward.getByRole('radio', { name: '30 с', exact: true })).toBeChecked()

    // Enter does not close this one: it holds two choices set together.
    await page.keyboard.press('Enter')
    await expect(sheet).toBeVisible()

    // Applied with the sheet still open.
    await expect(page.getByRole('button', { name: 'Назад на 15 секунд' })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Вперед на 30 секунд' })).toHaveCount(1)

    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(opener).toBeFocused()
    await expect(opener).toHaveAccessibleName('Крок перемотки: назад 15 секунд, вперед 30 секунд')
  })

  for (const which of ['speed', 'timer', 'skip'] as const) {
    test(`${which}: Escape, the close button and a press outside each close it and give focus back`, async ({
      page,
    }) => {
      await startAndExpand(page)
      const opener = item(page, which)
      const sheet = page.getByRole('dialog')

      // Escape closes the sheet and not the view behind it.
      await opener.click()
      await expect(sheet).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(sheet).toHaveCount(0)
      await expect(opener).toBeFocused()
      await expect(
        player(page).getByRole('button', { name: 'Розгорнути програвач' }),
      ).toHaveAttribute('aria-expanded', 'true')

      // The close button.
      await opener.click()
      await sheet.getByRole('button', { name: 'Закрити', exact: true }).click()
      await expect(sheet).toHaveCount(0)
      await expect(opener).toBeFocused()

      // A press on the dimmed page.
      await opener.click()
      await expect(sheet).toBeVisible()
      const at = await backdropPoint(page, sheet)
      await page.mouse.click(at.x, at.y)
      await expect(sheet).toHaveCount(0)
      await expect(opener).toBeFocused()
      await expect(opener).toHaveAttribute('aria-expanded', 'false')
    })

    test(`${which}: has no violations open, and contrast axe can measure`, async ({ page }) => {
      await startAndExpand(page)
      await item(page, which).click()
      await expect(page.getByRole('dialog')).toBeVisible()

      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(
        violations
          .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
          .map((violation) => `${violation.id}: ${violation.help}`),
      ).toEqual([])

      const inSheet = await new AxeBuilder({ page }).include('.sheet').analyze()
      expect(inSheet.violations.map((violation) => violation.id)).toEqual([])
      expect(
        inSheet.incomplete
          .filter((result) => result.id === 'color-contrast')
          .flatMap((result) => result.nodes.map((node) => node.html.slice(0, 100))),
      ).toEqual([])
    })

    test(`${which}: stands above its dock item at 1440, and rises from the bottom at 390`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await startAndExpand(page)
      const opener = item(page, which)
      const sheet = page.getByRole('dialog')

      await opener.click()
      await expect(sheet).toBeVisible()
      const wide = await box(sheet)
      const anchor = await box(opener)

      expect(wide.y + wide.height, 'the sheet ends above the item').toBeLessThanOrEqual(anchor.y)
      expect(wide.x).toBeGreaterThanOrEqual(0)
      expect(wide.x + wide.width).toBeLessThanOrEqual(1440)
      // Centred on the item, unless the viewport's edge keeps it in.
      const centre = wide.x + wide.width / 2
      const wanted = anchor.x + anchor.width / 2
      expect(Math.abs(centre - wanted) < 2 || wide.x < 20 || wide.x + wide.width > 1420).toBe(true)

      await page.keyboard.press('Escape')
      await page.setViewportSize({ width: 390, height: 844 })
      await opener.click()
      await expect(sheet).toBeVisible()

      const narrow = await box(sheet)
      expect(narrow.y + narrow.height, 'touches the bottom of the screen').toBeCloseTo(844, 0)
      expect(narrow.width, 'the full width').toBeCloseTo(390, 0)
      await expect(sheet.locator('.sheet__grabber')).toBeVisible()
    })
  }

  test('every chip is a 44px target, and no sheet scrolls sideways at 320', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await startAndExpand(page)

    for (const which of ['speed', 'timer', 'skip'] as const) {
      await item(page, which).click()
      const sheet = page.getByRole('dialog')
      await expect(sheet).toBeVisible()

      const sizes = await sheet.locator('.chip').evaluateAll((chips) =>
        chips.map((chip) => {
          const found = chip.getBoundingClientRect()
          const radio = chip.querySelector('input')!.getBoundingClientRect()
          const face = chip.querySelector('.chip__face')!

          return {
            height: found.height,
            radio: radio.height,
            fits: face.scrollWidth <= face.clientWidth,
          }
        }),
      )

      for (const size of sizes) {
        expect(size.height).toBeGreaterThanOrEqual(44)
        expect(size.radio).toBeGreaterThanOrEqual(44)
        expect(size.fits, `${which}: a chip's label fits it`).toBe(true)
      }

      expect(
        await sheet.evaluate((element) => element.scrollWidth - element.clientWidth),
      ).toBeLessThanOrEqual(0)
      await page.keyboard.press('Escape')
    }
  })

  test('a checked chip is told by a heavier edge in forced colours, and by its mark', async ({
    page,
  }) => {
    await startAndExpand(page)
    await item(page, 'speed').click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('.chip__check')).toHaveCount(1)

    await page.emulateMedia({ forcedColors: 'active' })
    const edges = await sheet
      .locator('.chip__face')
      .evaluateAll((faces) =>
        faces.map((face) => parseFloat(getComputedStyle(face).borderTopWidth)),
      )

    expect(edges).toEqual([1, 1, 3, 1, 1, 1, 1])
  })
})
