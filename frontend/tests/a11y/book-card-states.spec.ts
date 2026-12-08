import { expect, test, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * What a book card says about itself beyond its title (2026-12-08).
 *
 * The availability label explains itself on demand, and that explanation is
 * also the title link's description, so a screen reader hears what a sighted
 * person reads by pointing. And the book in the player is marked on every page
 * that lists it, in words as well as by the ring, so the mark is not colour
 * alone.
 */

const TITLE = 'Стратегія і тактика лідерства'
const LISTEN_HINT = 'Запис уже готовий: відкрийте книжку і слухайте з будь-якого розділу.'
const SOON_HINT = 'Книжка вже в каталозі, запис ще готується. Збережіть її, щоб не загубити.'

function card(page: Page, title: string) {
  return page.locator('.book-card').filter({ has: page.getByRole('link', { name: title }) })
}

test.describe('a signed-out visitor', () => {
  test('every card link is described by what its label means', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const links = page.locator('.book-card__title a')
    const count = await links.count()
    expect(count).toBeGreaterThan(0)

    for (let index = 0; index < count; index++) {
      await expect(links.nth(index)).toHaveAccessibleDescription(
        new RegExp(`^(${LISTEN_HINT}|${SOON_HINT})$`),
      )
    }
  })

  test('pointing at a label shows its hint, and clicking it opens the book', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const label = card(page, TITLE).locator('.book-card__availability')
    const hint = card(page, TITLE).getByRole('tooltip')

    await expect(hint).toBeHidden()
    await label.hover()
    await expect(hint).toBeVisible()
    await expect(hint).toHaveText(LISTEN_HINT)

    await label.click()
    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}$`))
  })

  test('the hint shows while the title link has keyboard focus', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    await card(page, TITLE).getByRole('link', { name: TITLE }).focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')

    await expect(card(page, TITLE).getByRole('tooltip')).toBeVisible()
  })
})

test.describe('a listener', () => {
  test.describe.configure({ mode: 'serial' })

  const STATE = 'test-results/book-card-states-state.json'

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test('the playing book is marked on the catalogue, in words, and only that one', async ({
    page,
  }) => {
    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
    await page.getByRole('main').locator('.listen__button').click()
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), {
        timeout: 10_000,
      })
      .toBe(false)

    // Through the router, so the player and what it plays survive the move.
    await page.locator(`header a[href="/books"]`).first().click()
    await expect(page).toHaveURL(/\/books$/)

    const playing = card(page, TITLE)
    await expect(playing).toHaveClass(/book-card--now/)
    await expect(playing.locator('.book-card__availability')).toContainText('Зараз звучить')
    await expect(page.locator('.book-card--now')).toHaveCount(1)

    // Paused, it still says which book is in the player.
    await page.locator('.player__bar .player__button--play').click()
    await expect(playing.locator('.book-card__availability')).toContainText('На паузі')
  })
})
