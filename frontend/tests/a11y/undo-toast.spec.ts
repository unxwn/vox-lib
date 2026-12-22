import { expect, test, type Locator, type Page } from '@playwright/test'
import { setSaved } from './library-fixture'
import {
  clearRemovableBooks,
  freshTag,
  seedRemovableBooks,
  type RemovableBook,
} from './removal-fixture'
import { freshSession, pressSignOut, signIn } from './session-fixture'
import { navigateInSite, waitForHydration } from './support'

/**
 * The undo message of a removal (023): its own eight-second timer, held by a pointer, by focus
 * and by a hidden tab, the ring round its ×, and a message that outlives the page it came from.
 * The clock is installed before the first navigation and moved in steps of at most a minute.
 */

const STATE = 'test-results/undo-toast-state.json'
const SAVED = 'Збережені'
const OFFER = '[data-sonner-toast].toast--undo:not([data-removed="true"])'
const TOAST = '[data-sonner-toast]:not([data-removed="true"])'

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

async function openLibrary(page: Page, books: RemovableBook[]) {
  for (const book of books) {
    await setSaved(page.context(), book.slug, true)
  }

  await page.goto('/library')
  await waitForHydration(page)
  await expect(section(page, SAVED).locator('.book-card')).toHaveCount(books.length)
}

/** Removes a book and waits for the message that offers it back. */
async function removeAndWait(page: Page, book: RemovableBook) {
  await removeSaved(page, book).click()
  // The one that is replaced is still on its way out for a moment, so the new one is asked for
  // by its words, and then the old one is waited out.
  await expect(page.locator(OFFER).filter({ hasText: `«${book.title}» прибрано` })).toHaveCount(1)
  await expect(page.locator(OFFER)).toHaveCount(1)
}

/** Moves the fake clock in steps no longer than a minute. */
async function advance(page: Page, milliseconds: number) {
  for (let left = milliseconds; left > 0; left -= 60_000) {
    await page.clock.runFor(Math.min(left, 60_000))
  }
}

test.describe('the undo message', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    address = await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE, viewport: { width: 1440, height: 900 } })

  test.beforeEach(async ({ context, page }) => {
    tag = freshTag()
    await freshSession(context, address)
    await page.clock.install()
  })

  test.afterEach(async () => {
    await clearRemovableBooks(tag)
  })

  test('goes after eight seconds, and not before', async ({ page }) => {
    const books = await seedRemovableBooks(tag, 2)

    await openLibrary(page, books)
    await removeAndWait(page, books[0])

    await advance(page, 7000)
    await expect(page.locator(OFFER)).toHaveCount(1)

    await advance(page, 1500)
    await expect(page.locator(OFFER)).toHaveCount(0)
    // Gone from the page too: letting it go is not an undo.
    await expect(section(page, SAVED).locator('.book-card')).toHaveCount(1)
  })

  test('holds while a pointer rests on it, and goes eight seconds of free time later', async ({
    page,
  }) => {
    const books = await seedRemovableBooks(tag, 2)

    await openLibrary(page, books)
    await removeAndWait(page, books[0])

    const box = await page.locator(OFFER).boundingBox()

    await page.mouse.move(box!.x + 12, box!.y + 12)
    await advance(page, 3000)
    await page.mouse.move(box!.x + 12, box!.y + 12)
    await advance(page, 20_000)
    await expect(page.locator(OFFER)).toHaveCount(1)
    await expect(page.locator(OFFER).locator('.undo')).toHaveAttribute('data-paused', 'true')

    await page.mouse.move(5, 5)
    await expect(page.locator(OFFER).locator('.undo')).not.toHaveAttribute('data-paused', 'true')
    await advance(page, 4000)
    await expect(page.locator(OFFER)).toHaveCount(1)
    await advance(page, 2500)
    await expect(page.locator(OFFER)).toHaveCount(0)
  })

  test('holds while focus is inside it, entered by Alt+T', async ({ page }) => {
    const books = await seedRemovableBooks(tag, 3)

    await openLibrary(page, books)
    await removeAndWait(page, books[1])

    await page.keyboard.press('Alt+T')
    await page.keyboard.press('Tab')
    await expect(page.locator(OFFER)).toContainText('прибрано')
    await expect
      .poll(() =>
        page.evaluate(() => document.activeElement?.closest('[data-sonner-toast]') !== null),
      )
      .toBe(true)

    await advance(page, 30_000)
    await expect(page.locator(OFFER)).toHaveCount(1)
    await expect(page.locator(OFFER).locator('.undo')).toHaveAttribute('data-paused', 'true')

    // Focus leaves, and the time that was left runs out.
    await page.locator('h1').evaluate((heading) => {
      heading.tabIndex = -1
      heading.focus()
    })
    await expect(page.locator(OFFER).locator('.undo')).not.toHaveAttribute('data-paused', 'true')
    await advance(page, 9000)
    await expect(page.locator(OFFER)).toHaveCount(0)
  })

  test('the × ends it and focus goes back to where it was', async ({ page }) => {
    const books = await seedRemovableBooks(tag, 3)

    await openLibrary(page, books)
    await removeAndWait(page, books[1])

    // After the removal focus is on the next card's «Прибрати».
    await expect(removeSaved(page, books[0])).toBeFocused()

    await page.keyboard.press('Alt+T')
    await page.keyboard.press('Tab')
    await page.locator(OFFER).getByRole('button', { name: 'Сховати повідомлення' }).focus()
    await page.keyboard.press('Enter')

    await expect(page.locator(OFFER)).toHaveCount(0)
    await expect(removeSaved(page, books[0])).toBeFocused()
    // Ended is not undone.
    await expect(section(page, SAVED).locator('.book-card')).toHaveCount(2)
  })

  test('Escape inside it ends it', async ({ page }) => {
    const books = await seedRemovableBooks(tag, 2)

    await openLibrary(page, books)
    await removeAndWait(page, books[0])
    await page.locator(OFFER).getByRole('button', { name: 'Повернути' }).focus()
    await page.keyboard.press('Escape')

    await expect(page.locator(OFFER)).toHaveCount(0)
    await expect(section(page, SAVED).locator('.book-card')).toHaveCount(1)
  })

  test('a second removal replaces the first, and the first stays removed', async ({ page }) => {
    const books = await seedRemovableBooks(tag, 3)

    await openLibrary(page, books)
    await removeAndWait(page, books[1])
    await removeAndWait(page, books[0])

    await expect(page.locator(OFFER)).toHaveCount(1)
    await expect(page.locator(OFFER)).toContainText(`«${books[0].title}» прибрано`)
    expect(await titlesIn(page, SAVED)).toEqual([books[2].title])
  })

  test('survives a navigation, and «Повернути» there puts the book back in its place', async ({
    page,
  }) => {
    const books = await seedRemovableBooks(tag, 3)

    await openLibrary(page, books)
    await removeAndWait(page, books[1])

    await navigateInSite(page, '/authors')
    await expect(page.getByRole('heading', { level: 1, name: 'Автори' })).toBeVisible()
    await expect(page.locator(OFFER)).toHaveCount(1)

    // Not at eight seconds' time either: the timer, not the page, ends it.
    await advance(page, 3000)
    await page.locator(OFFER).getByRole('button', { name: 'Повернути' }).click()

    await expect(
      page.locator(TOAST).filter({ hasText: `«${books[1].title}» повернуто.` }),
    ).toHaveCount(1)

    // Sonner takes a frame and a short delay to remove a dismissed message, and both are on the
    // fake clock.
    await advance(page, 1000)
    await expect(page.locator(OFFER)).toHaveCount(0)

    await navigateInSite(page, '/library')
    await expect(section(page, SAVED).locator('.book-card')).toHaveCount(3)
    expect(await titlesIn(page, SAVED)).toEqual([books[2].title, books[1].title, books[0].title])
  })

  test('signing out ends it, and the session message stands alone', async ({ page }) => {
    const books = await seedRemovableBooks(tag, 2)

    await openLibrary(page, books)
    await removeAndWait(page, books[0])
    await pressSignOut(page)

    await expect(page.locator('.toast--session')).toHaveCount(1)
    await expect(page.locator(OFFER)).toHaveCount(0)
    await expect(page.locator(TOAST)).toHaveCount(1)
  })

  test.describe('motion', () => {
    test('the ring runs while it is on and holds while paused, with motion allowed', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' })

      const books = await seedRemovableBooks(tag, 2)

      await openLibrary(page, books)
      await removeAndWait(page, books[0])

      const ring = page.locator(OFFER).locator('.toast__ring')

      await expect
        .poll(() => ring.evaluate((element) => element.getAnimations().map((a) => a.playState)))
        .toEqual(['running'])

      await page.locator(OFFER).getByRole('button', { name: 'Повернути' }).focus()
      await expect
        .poll(() => ring.evaluate((element) => element.getAnimations().map((a) => a.playState)))
        .toEqual(['paused'])
    })

    test('with motion off the ring is still and full, and the message still goes', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })

      const books = await seedRemovableBooks(tag, 2)

      await openLibrary(page, books)
      await removeAndWait(page, books[0])

      const ring = page.locator(OFFER).locator('.toast__ring')

      expect(await ring.evaluate((element) => element.getAnimations().length)).toBe(0)
      await expect(ring).toHaveCSS('stroke-dashoffset', '0px')

      await advance(page, 7000)
      await expect(page.locator(OFFER)).toHaveCount(1)
      await advance(page, 1500)
      await expect(page.locator(OFFER)).toHaveCount(0)
    })

    test('in forced colours the ring and both buttons are drawn in system colours', async ({
      page,
    }) => {
      await page.emulateMedia({ forcedColors: 'active' })

      const books = await seedRemovableBooks(tag, 2)

      await openLibrary(page, books)
      await removeAndWait(page, books[0])

      const drawn = await page.locator(OFFER).evaluate((offer) => {
        const probe = (property: 'color' | 'borderColor', value: string) => {
          const element = document.createElement('span')

          element.style[property] = value
          document.body.append(element)

          const computed = getComputedStyle(element)[property]

          element.remove()

          return computed
        }
        const stroke = (selector: string) => getComputedStyle(offer.querySelector(selector)!).stroke
        const border = (selector: string) =>
          getComputedStyle(offer.querySelector(selector)!).borderColor

        return {
          ring: stroke('.toast__ring'),
          canvasText: probe('color', 'CanvasText'),
          action: border('.toast__button'),
          close: border('.toast__close'),
          buttonText: probe('borderColor', 'ButtonText'),
        }
      })

      expect(drawn.ring).toBe(drawn.canvasText)
      expect(drawn.action).toBe(drawn.buttonText)
      expect(drawn.close).toBe(drawn.canvasText)
      expect(drawn.ring).not.toBe('rgba(0, 0, 0, 0)')
    })
  })
})
