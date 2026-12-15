import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * The phone header and the drawer behind «Меню» (011 User Story 3, FR-022 to
 * FR-026, research R7).
 *
 * Below 40em the header is the site name, «Пошук» and «Меню» on one line, and
 * everything else lives in a modal drawer. Without scripts «Меню» is a link to
 * the footer's site map, which holds every destination the drawer does.
 */

const PHONE = { width: 390, height: 844 }

function menuButton(page: Page) {
  return page.locator('.site-header').getByRole('button', { name: 'Меню', exact: true })
}

function drawer(page: Page) {
  return page.getByRole('dialog', { name: 'Меню' })
}

async function openDrawer(page: Page) {
  await menuButton(page).click()
  await expect(drawer(page)).toBeVisible()
}

test.describe('the phone header', () => {
  test.use({ viewport: PHONE })

  test('is one line: the name, «Пошук» and «Меню», and no navigation links', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const header = page.locator('.site-header')

    await expect(header.getByRole('link', { name: 'AUDIO library' })).toBeVisible()
    await expect(header.getByRole('link', { name: 'Пошук' })).toBeVisible()
    await expect(menuButton(page)).toBeVisible()

    // The navigation and the account are not drawn, so neither is read nor
    // reached while the drawer is shut.
    await expect(header.getByRole('navigation', { name: 'Основна навігація' })).toBeHidden()
    await expect(header.locator('.session-menu__slot')).toBeHidden()
    await expect(header.getByRole('link', { name: 'Каталог' })).toBeHidden()

    // One line: the three controls share a row.
    const rows = await Promise.all(
      [
        header.getByRole('link', { name: 'AUDIO library' }),
        header.getByRole('link', { name: 'Пошук' }),
        menuButton(page),
      ].map(async (control) => {
        const box = (await control.boundingBox())!
        return Math.round(box.y + box.height / 2)
      }),
    )

    expect(new Set(rows).size, 'wordmark, «Пошук» and «Меню» share one line').toBe(1)
    expect(
      (await header.boundingBox())!.height,
      'the banner is one control tall, not two lines',
    ).toBeLessThan(80)
  })

  test('stays one line at 320 pixels, which is 400% zoom of 1280', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 })
    await page.goto('/books')
    await waitForHydration(page)

    expect((await page.locator('.site-header').boundingBox())!.height).toBeLessThan(80)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'no horizontal scrolling',
    ).toBe(true)
  })

  test('«Меню» says whether the drawer is open', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(menuButton(page)).toHaveAttribute('aria-haspopup', 'dialog')

    await openDrawer(page)
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'true')
  })

  test('the search field opens on its own line below the header row', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    await page.locator('.site-header').getByRole('link', { name: 'Пошук' }).click()

    const field = page.getByRole('searchbox', { name: 'Пошук у каталозі' })
    await expect(field).toBeFocused()

    const toggle = (await page.locator('.site-search-toggle').boundingBox())!
    const fieldBox = (await field.boundingBox())!

    expect(fieldBox.y, 'the field is below «Пошук», not beside it').toBeGreaterThan(
      toggle.y + toggle.height - 1,
    )
  })
})

test.describe('the drawer, signed out', () => {
  test.use({ viewport: PHONE })

  test('opens with focus inside, holds the sections and the account block', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await openDrawer(page)

    const links = drawer(page).getByRole('navigation', { name: 'Меню сайту' })

    // FR-023: in this order, and no «Моя бібліотека» for somebody signed out.
    await expect(links.getByRole('link')).toHaveText([
      'Каталог',
      'Автори',
      'Про проєкт',
      'Написати нам',
      'Повідомити про помилку',
    ])

    await expect(drawer(page).getByRole('link', { name: 'Увійти' })).toBeVisible()
    await expect(drawer(page).getByRole('link', { name: 'Створити обліковий запис' })).toBeVisible()

    const focused = await page.evaluate(() => document.activeElement?.closest('dialog') !== null)
    expect(focused, 'focus moved into the drawer').toBe(true)
  })

  test('every destination in the drawer is in the footer’s site map too', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await openDrawer(page)

    const inDrawer = await drawer(page)
      .locator('a[href]')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')))
    const inMap = await page
      .locator('#site-map a[href]')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')))

    expect(inDrawer.length).toBeGreaterThan(6)
    expect(inMap).toEqual(expect.arrayContaining(inDrawer))
  })

  test('marks the current section visually and to assistive technology', async ({ page }) => {
    await page.goto('/authors')
    await waitForHydration(page)
    await openDrawer(page)

    const current = drawer(page).locator('a[aria-current="page"]')

    await expect(current).toHaveCount(1)
    await expect(current).toHaveText('Автори')
  })

  test('Tab cycles inside and the page behind cannot be reached', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await openDrawer(page)

    const stops = await drawer(page).evaluate(
      (element) => [...element.querySelectorAll<HTMLElement>('a[href], button')].length,
    )
    expect(stops).toBeGreaterThan(4)

    for (let step = 0; step < stops + 2; step++) {
      await page.keyboard.press('Tab')
      // Inside the drawer, or on the body at the moment the ring passes through
      // the browser's own controls; never on the page behind.
      expect(
        await page.evaluate(
          () =>
            document.activeElement === document.body ||
            document.activeElement?.closest('dialog') != null,
        ),
        `Tab stop ${step + 1} is still inside the drawer`,
      ).toBe(true)
    }
  })

  for (const [how, close] of [
    ['Escape', (page: Page) => page.keyboard.press('Escape')],
    ['«Закрити меню»', (page: Page) => page.getByRole('button', { name: 'Закрити меню' }).click()],
    ['a press on the dimmed page', (page: Page) => page.mouse.click(20, 400)],
  ] as const) {
    test(`${how} closes it and gives focus back to «Меню»`, async ({ page }) => {
      await page.goto('/books')
      await waitForHydration(page)
      await openDrawer(page)

      await close(page)

      await expect(drawer(page)).toHaveCount(0)
      await expect(menuButton(page)).toBeFocused()
      await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false')
    })
  }

  test('following «Автори» closes the drawer and lands on the authors page', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await openDrawer(page)

    await drawer(page).getByRole('link', { name: 'Автори' }).click()

    await expect(page).toHaveURL(/\/authors$/)
    await expect(drawer(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('widening to the desktop layout closes it', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await openDrawer(page)

    await page.setViewportSize({ width: 1280, height: 800 })

    await expect(drawer(page)).toHaveCount(0)
    await expect(
      page.locator('.site-header').getByRole('navigation', { name: 'Основна навігація' }),
    ).toBeVisible()
    await expect(menuButton(page)).toBeHidden()
  })

  test('has no critical or serious axe violations and no unchecked contrast', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await openDrawer(page)

    const { violations, incomplete } = await new AxeBuilder({ page }).analyze()

    expect(
      violations
        .filter((item) => item.impact === 'critical' || item.impact === 'serious')
        .map((item) => `${item.id}: ${item.help}`),
    ).toEqual([])
    expect(
      incomplete.filter((item) => item.id === 'color-contrast').map((item) => item.id),
      'every text in the drawer is on an opaque fill axe can read',
    ).toEqual([])
  })

  test('every control in it is a 44 pixel target', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await openDrawer(page)

    const small = await drawer(page).evaluate((element) =>
      [...element.querySelectorAll<HTMLElement>('a[href], button')]
        .map((control) => ({
          name: control.textContent?.trim(),
          box: control.getBoundingClientRect(),
        }))
        .filter(({ box }) => box.width < 44 || box.height < 44)
        .map(({ name }) => name),
    )

    expect(small).toEqual([])
  })
})

test.describe('without scripts', () => {
  test.use({ viewport: PHONE, javaScriptEnabled: false })

  test('«Меню» is a link to the site map, which holds every section', async ({ page }) => {
    await page.goto('/books')

    const menu = page.locator('.site-header').getByRole('link', { name: 'Меню' })

    await expect(menu).toBeVisible()
    await expect(menu).toHaveAttribute('href', '#site-map')

    const map = page.locator('#site-map')

    // Everything the drawer holds for somebody signed out (FR-025), the
    // account block's two links included: without scripts there is no drawer.
    for (const name of [
      'Каталог',
      'Автори',
      'Про проєкт',
      'Написати нам',
      'Повідомити про помилку',
      'Увійти',
      'Створити обліковий запис',
    ]) {
      await expect(map.getByRole('link', { name })).toHaveCount(1)
    }

    await expect(map.getByRole('link', { name: 'Увійти' })).toHaveAttribute('href', '/sign-in')
    await expect(map.getByRole('link', { name: 'Створити обліковий запис' })).toHaveAttribute(
      'href',
      '/register',
    )
  })
})

test.describe('the drawer, signed in', () => {
  test.describe.configure({ mode: 'serial' })

  const STATE = 'test-results/nav-drawer-state.json'
  let email = ''

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({
      storageState: undefined,
      // The wide layout, where signing in is done: the avatar the fixture waits
      // for is not drawn on a phone, which is what this file's tests then use.
      viewport: { width: 1280, height: 800 },
    })
    email = await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE, viewport: PHONE })

  test('holds the account card first, then the sections, and «Вийти» last', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await expect(menuButton(page)).toBeVisible()
    await openDrawer(page)

    // «Моя бібліотека» is in the account card now (021 R7), not among the sections.
    await expect(
      drawer(page).getByRole('navigation', { name: 'Меню сайту' }).getByRole('link'),
    ).toHaveText(['Каталог', 'Автори', 'Про проєкт', 'Написати нам', 'Повідомити про помилку'])

    const card = drawer(page).getByRole('group', { name: 'Ваш обліковий запис' })

    await expect(card.getByText(email)).toBeVisible()
    await expect(card.getByRole('link')).toHaveText([
      'Моя бібліотека',
      'Історія прослуховування',
      'Мої нотатки',
    ])

    // The account card comes before the sections and the way out after them, in
    // the page's order and so in the tab ring's.
    const order = await drawer(page).evaluate((dialog) =>
      ['.nav-drawer__top', '.nav-drawer__account', '.nav-drawer__nav', '.nav-drawer__end'].map(
        (selector) => dialog.querySelector(selector)!.getBoundingClientRect().top,
      ),
    )

    expect(order).toEqual([...order].sort((a, b) => a - b))
    await expect(
      drawer(page).locator('.nav-drawer__end').getByRole('button', { name: 'Вийти' }),
    ).toBeVisible()
    await expect(drawer(page).getByRole('link', { name: 'Увійти' })).toHaveCount(0)
  })

  test('has no critical or serious axe violations', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await expect(menuButton(page)).toBeVisible()
    await openDrawer(page)

    const { violations, incomplete } = await new AxeBuilder({ page }).analyze()

    expect(
      violations
        .filter((item) => item.impact === 'critical' || item.impact === 'serious')
        .map((item) => `${item.id}: ${item.help}`),
    ).toEqual([])
    expect(incomplete.filter((item) => item.id === 'color-contrast')).toEqual([])
  })

  test('marks «Моя бібліотека» current on the library page', async ({ page }) => {
    await page.goto('/library')
    await waitForHydration(page)
    await openDrawer(page)

    await expect(drawer(page).locator('a[aria-current="page"]')).toHaveText('Моя бібліотека')
  })

  test('a sign-out that fails says nothing of success, closes, and is asked once', async ({
    page,
  }) => {
    let asked = 0

    await page.route('**/api/account/session', async (route) => {
      if (route.request().method() !== 'DELETE') {
        return route.fallback()
      }

      asked++
      await new Promise((resolve) => setTimeout(resolve, 500))
      return route.fulfill({ status: 500, body: '' })
    })

    await page.goto('/books')
    await waitForHydration(page)
    await expect(menuButton(page)).toBeVisible()
    await openDrawer(page)

    // Two presses while the first is in flight.
    await drawer(page).getByRole('button', { name: 'Вийти' }).dblclick()

    await expect(drawer(page)).toHaveCount(0)
    expect(asked, 'one request, not one per press').toBe(1)
    await expect(page.locator('.toast--session')).toHaveCount(0)

    // Still signed in.
    await page.unroute('**/api/account/session')
    await openDrawer(page)
    await expect(drawer(page).getByRole('button', { name: 'Вийти' })).toBeVisible()
  })

  // Last: it ends the session the others share.
  test('«Вийти» signs out and says so', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await expect(menuButton(page)).toBeVisible()
    await openDrawer(page)

    await drawer(page).getByRole('button', { name: 'Вийти' }).click()

    await expect(page.locator('.toast--session .toast__title')).toHaveText(
      'Ви вийшли з облікового запису.',
    )
    await expect(drawer(page)).toHaveCount(0)

    await openDrawer(page)
    await expect(drawer(page).getByRole('link', { name: 'Увійти' })).toBeVisible()
  })
})
