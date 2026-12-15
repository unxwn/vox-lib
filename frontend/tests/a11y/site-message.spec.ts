import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { luminanceOf } from './colour'
import { BOOK, uncheckedContrast } from './pages'
import { freshSession, pressSignOut, signIn } from './session-fixture'
import { collapsePlayer, expandPlayer, waitForHydration } from './support'

/**
 * The site says when the session changed (021 US6): a toast through the one Toaster,
 * with the closing message's behaviour. Serial, one account for the file, and each
 * test its own session, because signing out ends the one the next test would hold.
 */

const STATE = 'test-results/site-message-state.json'
const BOOK_PATH = `/books/${BOOK}`
const SIGNED_OUT = 'Ви вийшли з облікового запису.'
const EXPIRED = 'Сеанс завершився. Увійдіть знову, щоб продовжити.'
const SAVE = 'Зберегти в мою бібліотеку'
const LIVE = '[data-sonner-toast]:not([data-removed="true"])'
const SESSION = '.toast--session:not([data-removed="true"])'

let address = ''

function drawer(page: Page) {
  return page.getByRole('dialog', { name: 'Меню' })
}

/** The session ends under the page, and the next thing the page asks of the API finds out. */
async function endSession(page: Page) {
  const context = page.context()
  const keep = (await context.cookies()).filter((cookie) => cookie.name === 'XSRF-TOKEN')

  // The page's own reads are still in flight after it settles, each carries the cookie and
  // may be answered with a renewed one, which would undo the deletion; so it is repeated
  // until it holds for a moment.
  await expect(async () => {
    await context.clearCookies()
    await context.addCookies(keep)
    await page.waitForTimeout(400)

    expect((await context.cookies()).map((cookie) => cookie.name)).not.toContain('vox_lib_session')
  }).toPass({ timeout: 10_000 })
}

/** Presses «Зберегти» on the book page, which is a request the page makes anyway. */
async function pressSave(page: Page) {
  await page.getByRole('main').getByRole('button', { name: SAVE }).first().click()
}

async function onBook(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
}

async function expireOnBook(page: Page) {
  await onBook(page)
  await endSession(page)
  await pressSave(page)
  await expect(page.locator(SESSION)).toBeVisible()
}

test.describe('the site message', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    address = await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE, viewport: { width: 1440, height: 900 } })

  test.beforeEach(async ({ context }) => {
    await freshSession(context, address)
  })

  test('signing out from the panel says so, once, in the polite region, and stays', async ({
    page,
  }) => {
    await page.clock.install()
    await page.goto('/books')
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
    await pressSignOut(page)

    const message = page.locator(SESSION)
    const region = page.locator('section[aria-live="polite"]').filter({ has: message })

    await expect(message).toHaveCount(1)
    await expect(message.locator('.toast__title')).toHaveText(SIGNED_OUT)
    await expect(region).toHaveAccessibleName('Сповіщення')
    await expect(message.locator('svg').first()).toBeVisible()
    await expect(message.getByRole('link', { name: 'Увійти знову' })).toHaveAttribute(
      'href',
      '/sign-in',
    )
    await expect(message.getByRole('button', { name: 'Сховати повідомлення' })).toBeVisible()

    // No timer: it is still there two minutes on.
    for (let step = 0; step < 2; step += 1) {
      await page.clock.runFor(60_000)
    }

    await expect(message).toBeVisible()
  })

  test('signing out from the drawer at 390 says so as well', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/books')
    await waitForHydration(page)
    await expect(page.getByRole('button', { name: 'Меню' })).toBeVisible()
    await page.getByRole('button', { name: 'Меню' }).click()
    await drawer(page).getByRole('button', { name: 'Вийти' }).click()

    await expect(page.locator(SESSION).locator('.toast__title')).toHaveText(SIGNED_OUT)
    await expect(page.locator(SESSION)).toHaveCount(1)
  })

  test('an ended session says so, offers the way back to the book, and stands alone', async ({
    page,
  }) => {
    await expireOnBook(page)

    const message = page.locator(SESSION)

    await expect(message.locator('.toast__title')).toHaveText(EXPIRED)

    const link = message.getByRole('link', { name: 'Увійти', exact: true })

    await expect(link).toHaveAttribute(
      'href',
      `/sign-in?returnTo=${encodeURIComponent(BOOK_PATH)}&reason=expired`,
    )
    // The saved-book toast that said the same thing in other words is gone.
    await expect(page.locator(LIVE)).toHaveCount(1)
  })

  test('is never two at once: a closed book, then an ended session, leaves the session message', async ({
    page,
  }) => {
    await onBook(page)
    await page.getByRole('main').getByRole('button', { name: 'Слухати розділ Вступ' }).click()
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
      .toBe(false)
    await expandPlayer(page)
    await page
      .getByRole('region', { name: 'Програвач' })
      .getByRole('group', { name: 'Дії програвача' })
      .getByRole('button', { name: 'Закрити книжку', exact: true })
      .click()
    await expect(page.locator('.toast--closing:not([data-removed="true"])')).toBeVisible()

    await pressSignOut(page)

    await expect(page.locator(SESSION)).toBeVisible()
    await expect(page.locator(LIVE)).toHaveCount(1)
  })

  test('is never two at once: an ended session, then a closed book, leaves the closing message', async ({
    page,
  }) => {
    await onBook(page)
    await page.getByRole('main').getByRole('button', { name: 'Слухати розділ Вступ' }).click()
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
      .toBe(false)
    await collapsePlayer(page)
    await endSession(page)
    await pressSave(page)
    await expect(page.locator(SESSION)).toBeVisible()

    await expandPlayer(page)
    await page
      .getByRole('region', { name: 'Програвач' })
      .getByRole('group', { name: 'Дії програвача' })
      .getByRole('button', { name: 'Закрити книжку', exact: true })
      .click()

    await expect(page.locator('.toast--closing:not([data-removed="true"])')).toBeVisible()
    await expect(page.locator(SESSION)).toHaveCount(0)
    await expect(page.locator(LIVE)).toHaveCount(1)
  })

  test('with a book in the bar the message stands above the bar', async ({ page }) => {
    await onBook(page)
    await page.getByRole('main').getByRole('button', { name: 'Слухати розділ Вступ' }).click()
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
      .toBe(false)
    await collapsePlayer(page)
    await endSession(page)
    await pressSave(page)

    const message = page.locator(SESSION)

    await expect(message).toBeVisible()
    await expect(message).toHaveCSS('opacity', '1')

    const box = (await message.boundingBox())!
    const bar = (await page.getByRole('region', { name: 'Програвач' }).boundingBox())!

    expect(box.y + box.height).toBeLessThanOrEqual(bar.y + 0.5)
  })

  test('with a book in the bar, dismissing the message leaves the bar its room', async ({
    page,
  }) => {
    await onBook(page)
    await page.getByRole('main').getByRole('button', { name: 'Слухати розділ Вступ' }).click()
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
      .toBe(false)
    await collapsePlayer(page)
    await endSession(page)
    await pressSave(page)

    const message = page.locator(SESSION)

    await expect(message).toBeVisible()
    await message.getByRole('button', { name: 'Сховати повідомлення' }).click()
    await expect(message).toHaveCount(0)

    const bar = page.getByRole('region', { name: 'Програвач' })
    const barHeight = (await bar.boundingBox())!.height

    await expect
      .poll(() => page.evaluate(() => parseFloat(document.body.style.paddingBottom || '0')))
      .toBeGreaterThanOrEqual(barHeight - 0.5)

    await page.getByRole('contentinfo').getByRole('link').last().scrollIntoViewIfNeeded()

    const barTop = (await bar.boundingBox())!.y
    const link = (await page.getByRole('contentinfo').getByRole('link').last().boundingBox())!

    expect(link.y + link.height).toBeLessThanOrEqual(barTop + 0.5)
  })

  test('goes on its own link and on any change of address', async ({ page }) => {
    await expireOnBook(page)
    await page.locator(SESSION).getByRole('link', { name: 'Увійти', exact: true }).click()
    await expect(page).toHaveURL(/\/sign-in\?returnTo=.*&reason=expired$/)
    await expect(page.locator(SESSION)).toHaveCount(0)
  })

  test('goes when the person moves on to another page', async ({ page }) => {
    await expireOnBook(page)
    await page.getByRole('banner').getByRole('link', { name: 'Автори' }).click()
    await expect(page).toHaveURL(/\/authors$/)
    await expect(page.locator(SESSION)).toHaveCount(0)
  })

  for (const entry of ['Tab from the last footer link', 'Alt+T']) {
    for (const leave of ['× by Enter', 'Escape']) {
      test(`focus goes to the page heading after ${leave}, entered by ${entry}`, async ({
        page,
      }) => {
        await expireOnBook(page)

        const message = page.locator(SESSION)
        const heading = page.locator('#main h1').first()

        if (entry === 'Alt+T') {
          await page.getByRole('link', { name: 'Каталог' }).first().focus()
          await page.keyboard.press('Alt+KeyT')
        } else {
          await page.locator('footer a').last().focus()
          await page.keyboard.press('Tab')
        }

        await expect
          .poll(() =>
            page.evaluate(
              () => !!document.activeElement?.closest('[data-sonner-toast], [data-sonner-toaster]'),
            ),
          )
          .toBe(true)

        await message.getByRole('button', { name: 'Сховати повідомлення' }).focus()
        await page.keyboard.press(leave === 'Escape' ? 'Escape' : 'Enter')

        await expect(message).toHaveCount(0)
        await expect(heading).toBeFocused()
      })
    }
  }

  test('appears with motion when motion is allowed and at once when it is reduced', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expireOnBook(page)
    expect(
      await page
        .locator(SESSION)
        .evaluate((element) => getComputedStyle(element).transitionDuration),
    ).not.toBe('0s')

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await pressSave(page)
    await expect(page.locator(SESSION)).toBeVisible()
    expect(
      await page
        .locator(SESSION)
        .evaluate((element) => getComputedStyle(element).transitionDuration),
    ).toBe('0s')
    expect(await page.locator(SESSION).evaluate((element) => element.getAnimations().length)).toBe(
      0,
    )
  })

  for (const { width, height } of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`passes axe with the message on screen at ${width} pixels`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await expireOnBook(page)

      const message = page.locator(SESSION)

      await expect(message).toHaveCSS('opacity', '1')

      const { violations, incomplete } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()

      expect(violations.map((violation) => violation.id)).toEqual([])

      const unchecked = await uncheckedContrast(page, incomplete)
      const reasons = incomplete
        .filter((result) => result.id === 'color-contrast')
        .flatMap((result) => result.nodes)
        .filter((node) => node.html.includes('toast'))
        .flatMap((node) => node.any.map((check) => check.data?.messageKey))

      expect(reasons.filter((reason) => reason !== 'elmPartiallyObscured')).toEqual([])
      expect(unchecked.filter((html) => !html.includes('toast'))).toEqual([])

      const pair = await message.evaluate((element) => ({
        colour: getComputedStyle(element).color,
        fill: getComputedStyle(element).backgroundColor,
      }))
      const [high, low] = [luminanceOf(pair.colour), luminanceOf(pair.fill)].sort((a, b) => b - a)

      expect((high + 0.05) / (low + 0.05), `${pair.colour} on ${pair.fill}`).toBeGreaterThanOrEqual(
        4.5,
      )
    })
  }
})

test('nothing is said on a first visit that finds nobody signed in', async ({ page }) => {
  await page.goto('/books')
  await waitForHydration(page)
  await expect(page.getByRole('banner').getByRole('link', { name: 'Увійти' })).toBeVisible()
  await expect(page.locator('.toast--session')).toHaveCount(0)
})
