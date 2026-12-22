import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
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
