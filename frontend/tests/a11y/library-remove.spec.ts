import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { luminanceOf } from './colour'
import { setPosition, setSaved } from './library-fixture'
import {
  clearRemovableBooks,
  freshTag,
  seedRemovableBooks,
  type RemovableBook,
} from './removal-fixture'
import { freshSession, signIn } from './session-fixture'
import { endSessionUnderPage, navigateInSite, waitForHydration } from './support'

/**
 * Removing a book from the library page (023): «Прибрати» on the cards of «Збережені» and
 * «Продовжити слухати», where focus goes, and what the message says. Serial, one account for the
 * file and a session of its own for each test; every test seeds the books it needs and deletes
 * them again, which takes their saves and positions with them.
 */

const STATE = 'test-results/library-remove-state.json'
const SAVED = 'Збережені'
const STARTED = 'Продовжити слухати'
const OFFER = '[data-sonner-toast].toast--undo:not([data-removed="true"])'
const TOAST = '[data-sonner-toast]:not([data-removed="true"])'
const PLACE = { chapterPosition: 1, offsetSeconds: 600, finished: false }

let address = ''
let tag = ''

function section(page: Page, name: string): Locator {
  return page.locator('section', { has: page.getByRole('heading', { level: 2, name }) })
}

function titlesIn(page: Page, name: string): Promise<string[]> {
  return section(page, name).locator('.book-card__title').allInnerTexts()
}

function removeSaved(page: Page, book: RemovableBook): Locator {
  return page.getByRole('button', { name: `Прибрати «${book.title}» зі збережених` })
}

function removeStarted(page: Page, book: RemovableBook): Locator {
  return page.getByRole('button', { name: `Прибрати «${book.title}» з „Продовжити слухати“` })
}

/** Saves the books one after the other, so the first saved is the oldest and sorts last. */
async function saveAll(page: Page, books: RemovableBook[]) {
  for (const book of books) {
    await setSaved(page.context(), book.slug, true)
  }
}

async function openLibrary(page: Page) {
  await page.goto('/library')
  await waitForHydration(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Моя бібліотека' })).toBeVisible()
  await expect(section(page, SAVED)).toBeVisible()
}

test.describe('removing a book from the library page', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    address = await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE, viewport: { width: 1440, height: 900 } })

  test.beforeEach(async ({ context }) => {
    tag = freshTag()
    await freshSession(context, address)
  })

  test.afterEach(async () => {
    await clearRemovableBooks(tag)
  })

  test('removing the middle one leaves two, focus on the next «Прибрати», and offers it back', async ({
    page,
  }) => {
    const books = await seedRemovableBooks(tag, 3)
    const [first, second, third] = books

    await saveAll(page, books)
    await openLibrary(page)

    // Newest saved first.
    expect(await titlesIn(page, SAVED)).toEqual([third.title, second.title, first.title])

    await removeSaved(page, second).click()

    await expect.poll(() => titlesIn(page, SAVED)).toEqual([third.title, first.title])
    await expect(removeSaved(page, first)).toBeFocused()

    const offer = page.locator(OFFER)

    await expect(offer).toHaveCount(1)
    await expect(offer).toContainText(`«${second.title}» прибрано зі збережених.`)
    await expect(offer.getByRole('button', { name: 'Повернути' })).toBeVisible()
    await expect(offer.getByRole('button', { name: 'Сховати повідомлення' })).toBeVisible()
  })

  test('«Повернути» puts the card back where it was, with focus on its «Прибрати»', async ({
    page,
  }) => {
    const books = await seedRemovableBooks(tag, 3)
    const [first, second, third] = books

    await saveAll(page, books)
    await openLibrary(page)
    await removeSaved(page, second).click()
    await expect(page.locator(OFFER)).toHaveCount(1)

    await page.locator(OFFER).getByRole('button', { name: 'Повернути' }).click()

    await expect.poll(() => titlesIn(page, SAVED)).toEqual([third.title, second.title, first.title])
    await expect(removeSaved(page, second)).toBeFocused()
    await expect(page.locator(TOAST)).toHaveCount(1)
    await expect(page.locator(TOAST)).toContainText(`«${second.title}» повернуто.`)

    // The order is the stored one: it survives a reload.
    await page.reload()
    await waitForHydration(page)
    await expect(section(page, SAVED)).toBeVisible()
    expect(await titlesIn(page, SAVED)).toEqual([third.title, second.title, first.title])
  })

  test('«Повернути» after leaving the page and coming back puts the card in its own place', async ({
    page,
  }) => {
    const books = await seedRemovableBooks(tag, 4)
    const [first, second, third, fourth] = books

    await saveAll(page, books)
    await openLibrary(page)
    expect(await titlesIn(page, SAVED)).toEqual([
      fourth.title,
      third.title,
      second.title,
      first.title,
    ])

    await removeSaved(page, second).click()
    await expect.poll(() => titlesIn(page, SAVED)).toEqual([fourth.title, third.title, first.title])
    await expect(page.locator(OFFER)).toHaveCount(1)

    // The message outlives the page: leave, and come back to a list read afresh.
    await navigateInSite(page, '/')
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()
    await navigateInSite(page, '/library')
    await expect(section(page, SAVED)).toBeVisible()
    await expect.poll(() => titlesIn(page, SAVED)).toEqual([fourth.title, third.title, first.title])
    await expect(page.locator(OFFER)).toHaveCount(1)

    await page.locator(OFFER).getByRole('button', { name: 'Повернути' }).click()

    await expect
      .poll(() => titlesIn(page, SAVED))
      .toEqual([fourth.title, third.title, second.title, first.title])
  })

  test('a restore still on its way finishes when another book is removed meanwhile', async ({
    page,
  }) => {
    const books = await seedRemovableBooks(tag, 3)
    const [first, second, third] = books
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })

    await saveAll(page, books)
    await openLibrary(page)
    await removeSaved(page, second).click()
    await expect(page.locator(OFFER)).toContainText(second.title)

    // Hold the restore of the second book until the first has been removed.
    await page.route(`**/api/account/saved-books/${second.slug}`, async (route) => {
      if (route.request().method() === 'PUT') {
        await gate
      }

      await route.continue()
    })
    await page.locator(OFFER).getByRole('button', { name: 'Повернути' }).click()
    await expect(page.locator(OFFER).getByRole('button', { name: 'Повернути' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )

    await removeSaved(page, first).click()
    await expect(page.locator(OFFER)).toContainText(first.title)
    await expect.poll(() => titlesIn(page, SAVED)).toEqual([third.title])

    release()

    await expect.poll(() => titlesIn(page, SAVED)).toEqual([third.title, second.title])
    await expect(
      page.locator(TOAST).filter({ hasText: `«${second.title}» повернуто.` }),
    ).toHaveCount(1)
    // The one offer left is still the second removal's.
    await expect(page.locator(OFFER)).toContainText(first.title)

    // The toggle of the restored book knows it is saved, without asking the server again.
    await navigateInSite(page, `/books/${second.slug}`)
    await expect(page.getByRole('heading', { level: 1, name: second.title })).toBeVisible()
    await expect(
      page.getByRole('main').getByRole('button', { name: 'Зберегти в мою бібліотеку' }).first(),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  test('removing the only saved book shows the empty state, with focus on the heading', async ({
    page,
  }) => {
    const [only] = await seedRemovableBooks(tag, 1)

    await saveAll(page, [only])
    await openLibrary(page)
    await removeSaved(page, only).click()

    const heading = page.getByRole('heading', { level: 2, name: SAVED })

    await expect(heading).toBeFocused()
    await expect(section(page, SAVED)).toContainText('Ви ще не зберегли жодної книжки.')
    await expect(page.locator('.book-card')).toHaveCount(0)
  })

  test('a book that is saved and started stays in «Продовжити слухати» when it leaves «Збережені»', async ({
    page,
  }) => {
    const [both] = await seedRemovableBooks(tag, 1)

    await saveAll(page, [both])
    await setPosition(page.context(), both.slug, PLACE)
    await openLibrary(page)
    await expect(section(page, STARTED).locator('.book-card')).toHaveCount(1)

    await removeSaved(page, both).click()

    await expect(section(page, SAVED).locator('.book-card')).toHaveCount(0)
    await expect(section(page, STARTED).locator('.book-card')).toHaveCount(1)
  })

  test('offline, the card stays, focus stays and the error message stays', async ({
    page,
    context,
  }) => {
    const books = await seedRemovableBooks(tag, 2)

    await saveAll(page, books)
    await openLibrary(page)
    await context.route('**/api/account/saved-books/**', (route) => route.abort())

    const button = removeSaved(page, books[0])

    await button.click()

    const failure = page.locator(`${TOAST}.toast--error`)

    await expect(failure).toContainText(
      'Не вдалося прибрати книжку. Перевірте з’єднання та спробуйте ще раз.',
    )
    await expect(page.locator(OFFER)).toHaveCount(0)
    await expect(section(page, SAVED).locator('.book-card')).toHaveCount(2)
    await expect(button).toBeFocused()
    await expect(button).not.toHaveAttribute('aria-disabled', 'true')

    // No timer: it is still there after the offer's time.
    await page.waitForTimeout(500)
    await expect(failure).toBeVisible()
    await expect(failure.getByRole('button', { name: 'Сховати повідомлення' })).toBeVisible()
  })

  test('an ended session leaves the session message, and no offer', async ({ page }) => {
    const books = await seedRemovableBooks(tag, 2)

    await saveAll(page, books)
    await openLibrary(page)
    await endSessionUnderPage(page)

    await removeSaved(page, books[0]).click()

    await expect(page.locator('.toast--session')).toHaveCount(1)
    await expect(page.locator('.toast--session')).toContainText('Сеанс завершився')
    await expect(page.locator(OFFER)).toHaveCount(0)
  })

  test('a double press removes once', async ({ page }) => {
    const books = await seedRemovableBooks(tag, 2)
    const removals: string[] = []

    await saveAll(page, books)
    await openLibrary(page)
    page.on('request', (request) => {
      if (request.method() === 'DELETE' && request.url().includes('/api/account/saved-books/')) {
        removals.push(request.url())
      }
    })

    await removeSaved(page, books[1]).dblclick()

    await expect(page.locator(OFFER)).toHaveCount(1)
    await expect(section(page, SAVED).locator('.book-card')).toHaveCount(1)
    expect(removals).toHaveLength(1)
  })

  test('the book page offers «Зберегти» again afterwards', async ({ page }) => {
    const [book] = await seedRemovableBooks(tag, 1)

    await saveAll(page, [book])
    await openLibrary(page)
    await removeSaved(page, book).click()
    await expect(page.locator(OFFER)).toHaveCount(1)

    await navigateInSite(page, `/books/${book.slug}`)

    await expect(page.getByRole('heading', { level: 1, name: book.title })).toBeVisible()
    await expect(
      page.getByRole('main').getByRole('button', { name: 'Зберегти в мою бібліотеку' }).first(),
    ).toBeVisible()
  })

  test.describe('«Продовжити слухати»', () => {
    /** Two started books; the second is the more recent, so it comes first. */
    async function startTwo(page: Page) {
      const books = await seedRemovableBooks(tag, 2)

      await setPosition(page.context(), books[0].slug, PLACE)
      await setPosition(page.context(), books[1].slug, PLACE)

      return books
    }

    test('removing the first leaves focus on the other «Прибрати», and the home page forgets it', async ({
      page,
    }) => {
      const [older, newer] = await startTwo(page)

      await openLibrary(page)
      expect(await titlesIn(page, STARTED)).toEqual([newer.title, older.title])

      await removeStarted(page, newer).click()

      await expect.poll(() => titlesIn(page, STARTED)).toEqual([older.title])
      await expect(removeStarted(page, older)).toBeFocused()
      await expect(page.locator(OFFER)).toContainText(
        `«${newer.title}» прибрано з „Продовжити слухати“.`,
      )

      await page.goto('/')
      await waitForHydration(page)
      await expect(
        page.locator('.landing__continue').getByRole('link', { name: older.title }),
      ).toBeVisible()
      await expect(page.getByRole('link', { name: newer.title })).toHaveCount(0)
      // The home page has no «Прибрати» (FR-005).
      await expect(page.getByRole('button', { name: /^Прибрати/ })).toHaveCount(0)
    })

    test('the book page still offers «Продовжити» from the same place', async ({ page }) => {
      const [, newer] = await startTwo(page)

      await openLibrary(page)
      await removeStarted(page, newer).click()
      await expect(page.locator(OFFER)).toHaveCount(1)

      await navigateInSite(page, `/books/${newer.slug}`)

      await expect(page.getByRole('heading', { level: 1, name: newer.title })).toBeVisible()
      await expect(
        page
          .getByRole('main')
          .getByRole('button', { name: `Продовжити: 10 хвилин «${newer.title}»` })
          .first(),
      ).toBeVisible()
    })

    test('listening again brings it back on the next read', async ({ page }) => {
      const [older, newer] = await startTwo(page)

      await openLibrary(page)
      await removeStarted(page, newer).click()
      await expect.poll(() => titlesIn(page, STARTED)).toEqual([older.title])

      await setPosition(page.context(), newer.slug, { ...PLACE, offsetSeconds: 700 })
      await page.reload()
      await waitForHydration(page)
      await expect(section(page, STARTED).locator('.book-card')).toHaveCount(2)
      expect(await titlesIn(page, STARTED)).toEqual([newer.title, older.title])
    })

    test('«Повернути» puts it back in its place, with focus on its «Прибрати»', async ({
      page,
    }) => {
      const [older, newer] = await startTwo(page)

      await openLibrary(page)
      await removeStarted(page, newer).click()
      await expect.poll(() => titlesIn(page, STARTED)).toEqual([older.title])

      await page.locator(OFFER).getByRole('button', { name: 'Повернути' }).click()

      await expect.poll(() => titlesIn(page, STARTED)).toEqual([newer.title, older.title])
      await expect(removeStarted(page, newer)).toBeFocused()
    })

    test('a book that is started and saved stays in «Збережені»', async ({ page }) => {
      const [both] = await seedRemovableBooks(tag, 1)

      await saveAll(page, [both])
      await setPosition(page.context(), both.slug, PLACE)
      await openLibrary(page)
      await removeStarted(page, both).click()

      await expect(section(page, STARTED).locator('.book-card')).toHaveCount(0)
      await expect(section(page, SAVED).locator('.book-card')).toHaveCount(1)
    })

    test('another browser of the same account no longer lists it', async ({
      page,
      browser,
      context,
    }) => {
      const [older, newer] = await startTwo(page)

      await openLibrary(page)
      await removeStarted(page, newer).click()
      await expect(page.locator(OFFER)).toHaveCount(1)

      const other = await browser.newContext({ storageState: await context.storageState() })
      const elsewhere = await other.newPage()

      await openLibrary(elsewhere)
      expect(await titlesIn(elsewhere, STARTED)).toEqual([older.title])
      await other.close()
    })

    test('offline, the card stays with focus on its «Прибрати» and the error message stays', async ({
      page,
      context,
    }) => {
      const [, newer] = await startTwo(page)

      await openLibrary(page)
      await context.route('**/api/account/listening-positions/**/hidden', (route) => route.abort())

      const button = removeStarted(page, newer)

      await button.click()

      const failure = page.locator(`${TOAST}.toast--error`)

      await expect(failure).toContainText('Не вдалося прибрати книжку.')
      await expect(section(page, STARTED).locator('.book-card')).toHaveCount(2)
      await expect(button).toBeFocused()
      await page.waitForTimeout(500)
      await expect(failure).toBeVisible()
    })
  })

  test.describe('several in a row', () => {
    /** The «Прибрати» that has focus: its name, which holds the book's title. */
    function focusedRemove(page: Page): Promise<string | null> {
      return page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? null)
    }

    test('by keyboard from «Збережені», focus is on the next «Прибрати» each time and one message stands', async ({
      page,
    }) => {
      const books = await seedRemovableBooks(tag, 5)

      await saveAll(page, books)
      await openLibrary(page)

      // Newest saved first: Д, Г, В, Б, А.
      const order = [...books].reverse()

      await removeSaved(page, order[0]).focus()

      for (let removed = 1; removed <= 4; removed += 1) {
        await page.keyboard.press('Enter')
        await expect(section(page, SAVED).locator('.book-card')).toHaveCount(5 - removed)

        const next = order[removed]

        await expect(removeSaved(page, next)).toBeFocused()
        expect(await focusedRemove(page)).toBe(`Прибрати «${next.title}» зі збережених`)
        // The one that is replaced goes in a moment; a second never stays beside the new one.
        await expect(page.locator(OFFER)).toHaveCount(1)
        await expect(page.locator(OFFER)).toContainText(`«${order[removed - 1].title}» прибрано`)
      }

      expect(await titlesIn(page, SAVED)).toEqual([order[4].title])
    })

    test('by keyboard from «Продовжити слухати», the same holds', async ({ page }) => {
      const books = await seedRemovableBooks(tag, 3)

      for (const book of books) {
        await setPosition(page.context(), book.slug, PLACE)
      }

      await openLibrary(page)

      // Most recently listened first: В, Б, А.
      const order = [...books].reverse()

      await removeStarted(page, order[0]).focus()

      for (let removed = 1; removed <= 2; removed += 1) {
        await page.keyboard.press('Enter')
        await expect(section(page, STARTED).locator('.book-card')).toHaveCount(3 - removed)

        const next = order[removed]

        await expect(removeStarted(page, next)).toBeFocused()
        expect(await focusedRemove(page)).toBe(`Прибрати «${next.title}» з „Продовжити слухати“`)
        await expect(page.locator(OFFER)).toHaveCount(1)
      }
    })

    test('nothing above the removed card moves (SC-006)', async ({ page }) => {
      const books = await seedRemovableBooks(tag, 5)

      await saveAll(page, books)
      await setPosition(page.context(), books[0].slug, PLACE)
      await openLibrary(page)

      const order = [...books].reverse()
      const stable = page.locator(
        'header, h1, h2.library__heading, section:has(> h2:has-text("Збережені")) .book-card:nth-child(-n+2)',
      )
      const boxes = () =>
        stable.evaluateAll((elements) =>
          elements.map((element) => {
            const { x, y, width, height } = element.getBoundingClientRect()

            // On the page, not in the window: focus scrolls the removed card's neighbour into view.
            return [
              Math.round(x + window.scrollX),
              Math.round(y + window.scrollY),
              Math.round(width),
              Math.round(height),
            ]
          }),
        )
      const before = await boxes()

      // The third card of the saved list: two cards stand before it.
      await removeSaved(page, order[2]).click()
      await expect(page.locator(OFFER)).toHaveCount(1)
      await expect(section(page, SAVED).locator('.book-card')).toHaveCount(4)

      expect(await boxes()).toEqual(before)
    })
  })

  test('at 390 every «Прибрати» is on show and a finger wide, nothing scrolls sideways', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })

    const books = await seedRemovableBooks(tag, 3)

    await saveAll(page, books)
    await setPosition(page.context(), books[0].slug, PLACE)
    await openLibrary(page)

    const buttons = page.getByRole('button', { name: /^Прибрати «/ })

    // Three saved and one started.
    await expect(buttons).toHaveCount(4)

    for (const button of await buttons.all()) {
      await expect(button).toBeVisible()
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    }

    // The started card's two buttons share the card's width, one under the other or side by side
    // but inside it.
    const card = section(page, STARTED).locator('.book-card').first()
    const cardBox = (await card.boundingBox())!
    const remove = (await removeStarted(page, books[0]).boundingBox())!

    expect(remove.x + remove.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 1)

    await removeSaved(page, books[2]).click()
    await expect(page.locator(OFFER)).toHaveCount(1)

    const undo = page.locator(OFFER).getByRole('button', { name: 'Повернути' })
    const close = page.locator(OFFER).getByRole('button', { name: 'Сховати повідомлення' })
    const [undoBox, closeBox] = [(await undo.boundingBox())!, (await close.boundingBox())!]

    // One row: their middles are on one line.
    expect(
      Math.abs(undoBox.y + undoBox.height / 2 - (closeBox.y + closeBox.height / 2)),
    ).toBeLessThan(4)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'the page does not scroll sideways',
    ).toBe(true)
  })

  test.describe('high contrast', () => {
    async function setUp(page: Page) {
      const books = await seedRemovableBooks(tag, 3)

      await saveAll(page, books)
      await setPosition(page.context(), books[0].slug, PLACE)
      await openLibrary(page)
      await removeSaved(page, books[1]).click()
      await expect(page.locator(OFFER)).toHaveCount(1)

      return books
    }

    test('under forced colours nothing but contrast fails, and the names match what is drawn', async ({
      page,
    }) => {
      await page.emulateMedia({ forcedColors: 'active' })
      await setUp(page)

      const { violations } = await new AxeBuilder({ page })
        .disableRules(['color-contrast'])
        .analyze()

      expect(
        violations
          .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
          .map((violation) => `${violation.id}: ${violation.help}`),
      ).toEqual([])
      expect(violations.map((violation) => violation.id)).not.toContain(
        'label-content-name-mismatch',
      )
    })

    test('under more contrast axe passes, and each «Прибрати» border is 3:1 against its card', async ({
      page,
    }) => {
      await page.emulateMedia({ contrast: 'more' })
      await setUp(page)

      const { violations } = await new AxeBuilder({ page }).analyze()

      expect(
        violations
          .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
          .map((violation) => `${violation.id}: ${violation.help}`),
      ).toEqual([])

      // axe does not measure the contrast of a control's edge, so it is measured here from the
      // computed border and the first opaque colour behind the button.
      const pairs = await page.getByRole('button', { name: /^Прибрати «/ }).evaluateAll((buttons) =>
        buttons.map((button) => {
          let surface = 'rgba(0, 0, 0, 0)'

          for (let node: Element | null = button; node !== null; node = node.parentElement) {
            const colour = getComputedStyle(node).backgroundColor

            if (colour !== 'rgba(0, 0, 0, 0)' && colour !== 'transparent') {
              surface = colour
              break
            }
          }

          return { border: getComputedStyle(button).borderTopColor, surface }
        }),
      )

      expect(pairs.length).toBeGreaterThan(0)

      for (const { border, surface } of pairs) {
        const [light, dark] = [luminanceOf(border), luminanceOf(surface)].sort((a, b) => b - a)

        expect((light + 0.05) / (dark + 0.05), `${border} on ${surface}`).toBeGreaterThanOrEqual(3)
      }
    })
  })

  test('has no critical or serious axe violation while the message shows', async ({ page }) => {
    const books = await seedRemovableBooks(tag, 3)

    await saveAll(page, books)
    await openLibrary(page)
    await removeSaved(page, books[1]).click()
    await expect(page.locator(OFFER)).toHaveCount(1)
    await expect(page.locator(OFFER)).toHaveCSS('opacity', '1')

    const { violations } = await new AxeBuilder({ page }).analyze()

    expect(
      violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.help}`),
      'no critical or serious violation with the undo message showing',
    ).toEqual([])
  })
})

test.describe('signed out', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('the library offers no «Прибрати» to a visitor who is not signed in', async ({ page }) => {
    await page.goto('/library')
    await waitForHydration(page)

    await expect(
      page.getByRole('heading', { level: 2, name: 'Увійдіть, щоб побачити свою бібліотеку' }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: /^Прибрати/ })).toHaveCount(0)
  })
})
