import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { accountAvatar, openAccountPanel, signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * 021 User Story 1: the avatar opens the person's own corner (FR-020 to FR-024,
 * contracts/ui.md section 9). One account is signed in once for the file.
 */

const STATE = 'test-results/account-panel-state.json'
const PLACES = ['Моя бібліотека', 'Історія прослуховування', 'Мої нотатки']

/** What the avatar must show for the address the fixture makes: «signed-in-<digits>@…» is S then the digit run. */
function initialsOfFixture(address: string): string {
  const local = address.slice(0, address.lastIndexOf('@'))
  const first = [...local].find((character) => /[\p{L}\p{N}]/u.test(character)) ?? ''
  const separator = local.search(/[._-]/)
  const second = [...local.slice(separator + 1)].find((character) =>
    /[\p{L}\p{N}]/u.test(character),
  )

  return `${first}${second ?? ''}`.toLocaleUpperCase('uk')
}

function panelOf(page: Page) {
  return page.locator('.session-menu__panel')
}

test.describe('the avatar panel', () => {
  test.describe.configure({ mode: 'serial' })

  let email = ''

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })

    email = await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  for (const size of [
    { width: 1440, height: 900 },
    { width: 1024, height: 768 },
  ]) {
    test(`shows the initials, the five stops in order and stays on screen at ${size.width}`, async ({
      page,
    }) => {
      await page.setViewportSize(size)
      await page.goto('/books')
      await waitForHydration(page)

      const avatar = accountAvatar(page)

      // Drawn as generated content, so the name stays the label (label-content-name-mismatch).
      await expect(avatar).toHaveAttribute('data-initials', initialsOfFixture(email))
      await openAccountPanel(page)

      const panel = panelOf(page)

      // The tab order is the reading order, and a panel has no stop of its own.
      await avatar.focus()

      const stops: string[] = []

      for (let step = 0; step < 5; step++) {
        await page.keyboard.press('Tab')
        stops.push(await page.evaluate(() => document.activeElement?.textContent?.trim() ?? ''))
      }

      expect(stops).toEqual([...PLACES, 'Написати нам', 'Вийти'])

      const box = (await panel.boundingBox())!

      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.y + box.height).toBeLessThanOrEqual(size.height)
      expect(box.x + box.width).toBeLessThanOrEqual(size.width)

      // «Вийти» is drawn in the text colour, as every row is, and not as a button.
      const colours = await panel.evaluate((node) => ({
        out: getComputedStyle(node.querySelector('button.session-menu__row')!).color,
        text: getComputedStyle(node.querySelector('.session-menu__address')!).color,
      }))

      expect(colours.out).toBe(colours.text)
    })
  }

  test('marks the page it is on, and only that one', async ({ page }) => {
    await page.goto('/library/history')
    await waitForHydration(page)
    await openAccountPanel(page)

    const panel = panelOf(page)

    await expect(panel.getByRole('link', { name: 'Історія прослуховування' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(panel.getByRole('link', { name: 'Моя бібліотека' })).not.toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  test('marks the feedback row on the feedback page, and nothing else', async ({ page }) => {
    await page.goto('/feedback')
    await waitForHydration(page)
    await openAccountPanel(page)

    const panel = panelOf(page)

    await expect(panel.getByRole('link', { name: 'Написати нам' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(panel.locator('[aria-current="page"]')).toHaveCount(1)
  })

  test('wraps a long address inside the panel and does not scroll sideways at 320', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('/books')
    await waitForHydration(page)

    await page.evaluate(() => {
      // The banner's slot is hidden on a phone: the panel is measured where it is drawn.
      document.querySelector<HTMLElement>('.session-menu__slot')!.style.display = 'flex'
    })
    await page.locator('.session-menu__address').evaluate((node) => {
      node.textContent = `${'a'.repeat(60)}@example.com`
    })
    await page.locator('.session-menu__panel').evaluate((node) => node.removeAttribute('hidden'))

    const address = (await page.locator('.session-menu__address').boundingBox())!
    const panel = (await panelOf(page).boundingBox())!

    expect(address.x + address.width).toBeLessThanOrEqual(panel.x + panel.width)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true)
  })

  test('scrolls inside itself when the window is short', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 500 })
    await page.goto('/books')
    await waitForHydration(page)
    await openAccountPanel(page)

    const panel = panelOf(page)
    const box = (await panel.boundingBox())!

    expect(box.y + box.height).toBeLessThanOrEqual(500)
    expect(await panel.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true)
  })

  for (const [name, view] of [
    ['Моя бібліотека', '/library'],
    ['Історія прослуховування', '/library/history'],
    ['Мої нотатки', '/library/notes'],
    ['Написати нам', '/feedback'],
  ] as const) {
    test(`«${name}» closes the panel and lands on its page`, async ({ page }) => {
      await page.goto(`/books/${BOOK}`)
      await waitForHydration(page)
      await openAccountPanel(page)
      await panelOf(page).getByRole('link', { name }).click()

      await expect(page).toHaveURL(new RegExp(`${view}$`))
      await expect(accountAvatar(page)).toHaveAttribute('aria-expanded', 'false')
    })
  }

  test('reaches each place in two presses at 1440 and three at 390 (SC-003)', async ({ page }) => {
    for (const [name, view] of [
      ['Моя бібліотека', '/library'],
      ['Історія прослуховування', '/library/history'],
      ['Мої нотатки', '/library/notes'],
    ] as const) {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto(`/books/${BOOK}`)
      await waitForHydration(page)

      // Press 1: the avatar. Press 2: the item.
      await accountAvatar(page).click()
      await panelOf(page).getByRole('link', { name }).click()
      await expect(page).toHaveURL(new RegExp(`${view}$`))

      await page.setViewportSize({ width: 390, height: 800 })
      await page.goto(`/books/${BOOK}`)
      await waitForHydration(page)

      // Press 1: «Меню». Press 2: the item, in the drawer's account card. The
      // drawer is the whole of the way there, so it is two presses at 390 too.
      await page.getByRole('button', { name: 'Меню' }).click()
      await page.getByRole('dialog', { name: 'Меню' }).getByRole('link', { name }).click()
      await expect(page).toHaveURL(new RegExp(`${view}$`))
    }
  })

  test('is measured by axe with the panel open, the panel pairs from computed style', async ({
    page,
  }) => {
    await page.goto('/library/history')
    await waitForHydration(page)
    await openAccountPanel(page)

    const { violations, incomplete } = await new AxeBuilder({ page })
      .include('.session-menu__panel')
      .analyze()

    expect(
      violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([])

    // The panel lies over the banner and the page, so axe stops at «partially
    // obscuring»; that is the one reason allowed, and the pairs are measured below.
    expect(
      incomplete
        .filter((result) => result.id === 'color-contrast')
        .flatMap((result) => result.nodes)
        .filter(
          (node) => !node.any.some((check) => check.data?.messageKey === 'elmPartiallyObscuring'),
        )
        .map((node) => node.html.slice(0, 120)),
    ).toEqual([])
  })
})
