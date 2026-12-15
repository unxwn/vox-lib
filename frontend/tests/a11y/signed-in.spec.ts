import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { luminanceOf } from './colour'
import { AUTHOR, BOOK, showWholePage, uncheckedContrast } from './pages'
import { accountAvatar, signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * The half of the site nothing has ever checked.
 *
 * Every browser assertion this suite makes has walked the anonymous variant:
 * axe, contrast, target size and focus have all only ever seen a page where the
 * account slot resolved to a single "Увійти" link. Signed in, that slot holds an
 * avatar and a panel with the address and a form, and it appears on every page,
 * so it is chrome the whole site carries and none of it had been measured
 * (SC-021).
 *
 * Serial, and one session for the file: registering, waiting for a message,
 * confirming and signing in is slow, and doing it per test would spend most of
 * the run in the post.
 */
/**
 * Where the session cookie is parked between establishing it once and reusing
 * it in every test below.
 */
const STATE = 'test-results/signed-in-state.json'

test.describe('while signed in', () => {
  test.describe.configure({ mode: 'serial' })

  let email = ''

  test.beforeAll(async ({ browser }) => {
    /*
      An explicitly empty context. `test.use` below points the page fixture at
      STATE, and that applies to anything this hook opens too — so the default
      context would try to read the file this hook exists to write.
    */
    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()

    email = await signIn(page)

    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  /** The pages whose chrome depends on who is looking. */
  const PAGES = [
    { name: 'the landing page', path: '/' },
    { name: 'the catalogue', path: '/books' },
    { name: "one book's page", path: `/books/${BOOK}` },
    { name: "one author's page", path: `/authors/${AUTHOR}` },
  ] as const

  for (const { name, path } of PAGES) {
    test(`${name} has no critical or serious violations while signed in`, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
      await showWholePage(page)

      const { violations } = await new AxeBuilder({ page }).analyze()
      const blocking = violations.filter(
        (violation) => violation.impact === 'critical' || violation.impact === 'serious',
      )

      expect(
        blocking.map((violation) => `${violation.id}: ${violation.help}`),
        `SC-022 allows no critical or serious violations on ${name}`,
      ).toEqual([])
    })

    test(`${name} leaves no contrast result unchecked while signed in`, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
      await showWholePage(page)

      const { incomplete } = await new AxeBuilder({ page }).analyze()

      /*
        SC-023, and the failure mode that matters more than a violation. An
        incomplete means axe stopped before it could decide — usually because a
        region above the decorated ground is not fully opaque — and incomplete
        is neither critical nor serious, so the assertion above would stay green
        while checking nothing. The signed-in banner is new chrome and is
        exactly the sort of thing that arrives translucent. The book page's hero
        is the one allowance, proved instead by hero-contrast.spec.ts (see
        uncheckedContrast).
      */
      const unchecked = await uncheckedContrast(page, incomplete)

      expect(unchecked, `axe could not compute contrast on ${name} while signed in`).toEqual([])
    })

    test(`${name} keeps its targets at 44 by 44 while signed in`, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
      await showWholePage(page)

      const small = await page.evaluate(() => {
        const described: string[] = []

        for (const element of document.querySelectorAll<HTMLElement>(
          'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
        )) {
          if (element.closest('[aria-hidden="true"]') !== null) {
            continue
          }

          const box = element.getBoundingClientRect()

          if (box.width === 0 && box.height === 0) {
            continue
          }

          if (getComputedStyle(element).clipPath.startsWith('inset(50%')) {
            continue
          }

          if (box.width < 44 || box.height < 44) {
            described.push(
              `${element.tagName.toLowerCase()} "${(element.textContent ?? '').trim().slice(0, 30)}"` +
                ` is ${Math.round(box.width)}x${Math.round(box.height)}`,
            )
          }
        }

        return described
      })

      expect(small, `${name} has ${small.length} targets below 44 by 44 while signed in`).toEqual(
        [],
      )
    })
  }

  test('the banner says who is signed in, and offers a way out', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const slot = page.locator('.session-menu__slot[data-session="signedIn"]')
    await expect(slot).toBeVisible()

    // 006 FR-035, 021. Up to two letters on screen; the whole address in the name, so a
    // person on a shared device hears who is signed in without opening anything.
    const avatar = accountAvatar(page)
    await expect(avatar).toHaveAttribute('data-initials', 'SI')
    await expect(avatar).toHaveAccessibleName(`Обліковий запис: ${email}`)

    // A disclosure, not a menu: it says whether it is open and what it opens.
    await expect(avatar).toHaveAttribute('aria-expanded', 'false')
    const panel = page.locator(`[id="${await avatar.getAttribute('aria-controls')}"]`)
    await expect(panel).toHaveCount(1)
    await expect(panel).toBeHidden()

    await avatar.click()

    await expect(avatar).toHaveAttribute('aria-expanded', 'true')
    await expect(panel).toBeVisible()
    await expect(panel).toContainText(email)
    await expect(panel.getByRole('button', { name: 'Вийти' })).toBeVisible()

    await avatar.click()

    await expect(avatar).toHaveAttribute('aria-expanded', 'false')
    await expect(panel).toBeHidden()

    // And no way in, because they are already in.
    await expect(slot.getByRole('link', { name: 'Увійти' })).toHaveCount(0)
  })

  test('the panel opens from the keyboard, and Escape gives focus back', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const avatar = accountAvatar(page)
    await avatar.focus()

    // FR-036: Enter and Space both open it, as on any button.
    await page.keyboard.press('Enter')
    await expect(avatar).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Space')
    await expect(avatar).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Space')
    await expect(avatar).toHaveAttribute('aria-expanded', 'true')

    // The three places, «Написати нам» and then «Вийти» (021 R7): the way out is
    // five Tabs from the avatar, and each stop is the one the panel draws.
    const panel = page.getByRole('navigation', { name: 'Обліковий запис' })

    for (const name of [
      'Моя бібліотека',
      'Історія прослуховування',
      'Мої нотатки',
      'Написати нам',
    ]) {
      await page.keyboard.press('Tab')
      await expect(panel.getByRole('link', { name })).toBeFocused()
    }

    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Вийти' })).toBeFocused()

    await page.keyboard.press('Escape')

    await expect(avatar).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('button', { name: 'Вийти' })).toBeHidden()
    await expect(avatar).toBeFocused()
  })

  test('a click elsewhere closes the panel and gives focus back', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const avatar = accountAvatar(page)
    await avatar.click()
    await expect(avatar).toHaveAttribute('aria-expanded', 'true')

    // Plain text, not a control: nothing the person chose takes the focus.
    await page.getByRole('heading', { level: 1 }).click()

    await expect(avatar).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('button', { name: 'Вийти' })).toBeHidden()
    await expect(avatar).toBeFocused()
  })

  test('a click on plain text further down the page leaves the page where it is', async ({
    page,
  }) => {
    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)

    const avatar = accountAvatar(page)
    await avatar.click()
    await expect(avatar).toHaveAttribute('aria-expanded', 'true')

    // Read further down with the panel still open, then click the description:
    // plain text, so focus would land on main, and giving it back to the
    // avatar must not drag the page back up to the banner.
    const description = page.locator('.book__description')
    await description.evaluate((element) => element.scrollIntoView({ block: 'center' }))
    const before = await page.evaluate(() => window.scrollY)
    expect(before, 'the page is scrolled down to begin with').toBeGreaterThan(100)

    await description.click()

    await expect(avatar).toHaveAttribute('aria-expanded', 'false')
    await expect(avatar).toBeFocused()
    expect(await page.evaluate(() => window.scrollY), 'the page did not jump').toBe(before)
  })

  test('tabbing out of the panel closes it', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const avatar = accountAvatar(page)
    await avatar.click()
    await page.getByRole('button', { name: 'Вийти' }).focus()

    // Left open, it would cover whatever focus moved to next.
    await page.keyboard.press('Tab')

    await expect(avatar).toHaveAttribute('aria-expanded', 'false')
  })

  test('the open panel is measured like the rest of the banner', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await accountAvatar(page).click()
    await expect(page.locator('.session-menu__panel')).toBeVisible()

    // Only the panel: open, it lies over the top of the page.
    const { violations, incomplete } = await new AxeBuilder({ page })
      .include('.session-menu__panel')
      .analyze()

    expect(
      violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([])

    /*
      axe cannot finish the contrast of text in a panel that drops out of the
      banner. It samples the elements under the text at several points, and
      under the panel those are the banner at some and the page column or the
      ground at others, so it stops with "partially overlaps other elements"
      whatever the panel's own fill. That is the one reason allowed here, and
      only because the pairs are then measured below instead, so nothing in the
      panel goes unchecked.
    */
    const otherReasons = incomplete
      .filter((result) => result.id === 'color-contrast')
      .flatMap((result) => result.nodes)
      .filter(
        (node) => !node.any.some((check) => check.data?.messageKey === 'elmPartiallyObscuring'),
      )
      .map((node) => node.html.slice(0, 120))

    expect(otherReasons, 'axe left panel contrast unchecked for another reason').toEqual([])

    const pairs = await page.locator('.session-menu__panel').evaluate((panel) => {
      const opaqueFill = (element: Element | null): string => {
        for (let at = element; at !== null; at = at.parentElement) {
          const fill = getComputedStyle(at).backgroundColor
          if (/^rgb\(/.test(fill)) {
            return fill
          }
        }
        return 'none'
      }

      return [
        panel.querySelector('.session-menu__label'),
        panel.querySelector('.session-menu__address'),
        panel.querySelector('.account-links__primary'),
        panel.querySelector('.account-links__row:not(.account-links__primary)'),
        panel.querySelector('.session-menu__row:not(.account-links__row)'),
        panel.querySelector('button'),
      ].map((element) => ({
        text: element?.textContent?.trim() ?? '',
        colour: element === null ? '' : getComputedStyle(element).color,
        fill: opaqueFill(element),
      }))
    })

    for (const { text, colour, fill } of pairs) {
      expect(fill, `«${text}» sits on an opaque fill`).toMatch(/^rgb\(/)

      const [high, low] = [luminanceOf(colour), luminanceOf(fill)].sort((a, b) => b - a)
      const ratio = (high + 0.05) / (low + 0.05)

      expect(ratio, `«${text}»: ${colour} on ${fill}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  test('the main navigation ends with «Моя бібліотека» for somebody signed in (011 FR-026)', async ({
    page,
  }) => {
    await page.goto('/books')
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    const links = page.getByRole('navigation', { name: 'Основна навігація' }).getByRole('link')

    await expect(links).toHaveText(['Каталог', 'Автори', 'Про проєкт', 'Моя бібліотека'])
  })

  test('«Моя бібліотека» is marked current on the library page, like the other links', async ({
    page,
  }) => {
    await page.goto('/library')
    await waitForHydration(page)

    const nav = page.getByRole('navigation', { name: 'Основна навігація' })

    await expect(nav.getByRole('link', { name: 'Моя бібліотека' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(nav.locator('a[aria-current="page"]')).toHaveCount(1)
  })

  test('its arrival moves no other link in the bar (011 FR-026)', async ({ page }) => {
    // The session read held back, so the bar can be measured before the answer
    // arrives and again after it: «Моя бібліотека» is the one thing that appears.
    let release: () => void = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))

    await page.route('**/api/account/session', async (route) => {
      await held
      await route.continue()
    })

    await page.goto('/books')

    const nav = page.getByRole('navigation', { name: 'Основна навігація' })
    const others = ['Каталог', 'Автори', 'Про проєкт']
    const measure = () =>
      Promise.all(others.map(async (name) => nav.getByRole('link', { name }).boundingBox()))

    await expect(nav.getByRole('link', { name: 'Каталог' })).toBeVisible()
    await expect(nav.getByRole('link', { name: 'Моя бібліотека' })).toHaveCount(0)

    const before = await measure()

    release()
    await expect(nav.getByRole('link', { name: 'Моя бібліотека' })).toBeVisible()

    expect(await measure(), 'the three links did not move or resize').toEqual(before)
  })

  test('the panel offers the three places between the address and «Вийти», and closes on following one', async ({
    page,
  }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const avatar = accountAvatar(page)
    const panel = page.locator('.session-menu__panel')

    await avatar.click()

    // In reading order (021 R7): the address, the three places, «Написати нам», the way out.
    await expect(
      panel.locator('.session-menu__address, .account-links__row, .session-menu__row'),
    ).toHaveText([
      email,
      'Моя бібліотека',
      'Історія прослуховування',
      'Мої нотатки',
      'Написати нам',
      'Вийти',
    ])

    const link = panel.getByRole('link', { name: 'Моя бібліотека' })

    await expect(link).toHaveAttribute('href', '/library')
    await expect(link).not.toHaveAttribute('aria-current', 'page')
    expect((await link.boundingBox())!.height, 'a 44 px target').toBeGreaterThanOrEqual(44)

    await link.click()

    await expect(page).toHaveURL(/\/library$/)
    await expect(avatar).toHaveAttribute('aria-expanded', 'false')
    await expect(panel).toBeHidden()

    await avatar.click()
    await expect(link).toHaveAttribute('aria-current', 'page')

    // Pressing it where it already points closes the panel and keeps focus
    // somewhere that exists.
    await link.click()
    await expect(avatar).toHaveAttribute('aria-expanded', 'false')
    await expect(avatar).toBeFocused()
  })

  test('the account controls are still the last stop in the banner', async ({ page }) => {
    await page.goto('/books')
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
    await waitForHydration(page)

    // FR-008 in the state it was never checked in: the way to sign out is
    // reached before the content begins, so nobody has to traverse a page to
    // leave. Since 006 that way starts at the avatar, the banner's last stop.
    await page.evaluate(() => document.body.focus())

    const reached: string[] = []

    for (let step = 0; step < 30; step++) {
      await page.keyboard.press('Tab')

      const inMain = await page.evaluate(
        () => document.getElementById('main')?.contains(document.activeElement) ?? false,
      )

      if (inMain) {
        break
      }

      reached.push(
        await page.evaluate(() => {
          const active = document.activeElement

          return active?.getAttribute('aria-label') ?? active?.textContent?.trim() ?? ''
        }),
      )
    }

    expect(reached.at(-1), 'the avatar is the last stop before the content').toBe(
      `Обліковий запис: ${email}`,
    )
  })
})
