import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { BOOK, COMPILED_BOOK } from './pages'
import { signIn } from './session-fixture'
import { collapsePlayer, waitForHydration } from './support'

/**
 * What a book card says about itself beyond its title, and what its badge does
 * (2026-12-08).
 *
 * The availability badge explains itself on demand, that explanation is also the
 * title link's description, and pointing at the badge or focusing it turns it
 * into the action: «Зберегти» on a book with no recording, the listen offer on
 * one that has. The book in the player is marked on every page that lists it, in
 * words as well as by the ring, so the mark is not colour alone.
 */

const TITLE = 'Стратегія і тактика лідерства'
const SOON_TITLE = 'Євген Коновалець. Ода вождизму'
const LISTEN_HINT = 'Запис уже готовий. Приємного прослуховування!'
const SOON_HINT = 'Запис цієї книжки ще готується. Збережіть її, щоб не загубити.'
const SAVED = (slug: string) => `/api/account/saved-books/${slug}`

function card(page: Page, title: string) {
  return page.locator('.book-card').filter({ has: page.getByRole('link', { name: title }) })
}

function badge(page: Page, title: string) {
  return card(page, title).locator('button.book-card__button')
}

/** The state file's session, with the saved book put back as it was found. */
async function setSaved(context: BrowserContext, slug: string, saved: boolean) {
  await context.request.get('/api/account/antiforgery-token')
  const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')
  const headers = { 'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? '') }
  const response = saved
    ? await context.request.put(SAVED(slug), { headers })
    : await context.request.delete(SAVED(slug), { headers })

  expect(response.status()).toBe(204)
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

  test('pointing at the listen badge shows its hint and the action', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const label = badge(page, TITLE)
    const hint = card(page, TITLE).getByRole('tooltip')

    await expect(label).toHaveAccessibleName('Можна слухати')
    await expect(hint).toBeHidden()
    await label.hover()
    await expect(hint).toBeVisible()
    await expect(hint).toHaveText(LISTEN_HINT)
    await expect(label).toHaveAccessibleName('Слухати')
    await expect(label).toHaveAccessibleDescription(LISTEN_HINT)
  })

  test('pointing at the badge of a book with no recording offers «Зберегти»', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const label = badge(page, SOON_TITLE)
    const hint = card(page, SOON_TITLE).getByRole('tooltip')

    await expect(label).toHaveAccessibleName('Аудіо незабаром')
    await label.hover()
    await expect(hint).toHaveText(SOON_HINT)
    await expect(label).toHaveAccessibleName('Зберегти')
    await expect(label).toHaveAccessibleDescription(SOON_HINT)
  })

  test('the keyboard reaches the badge, which shows its hint and action', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const label = badge(page, TITLE)
    await expect(label).toBeVisible()
    await label.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')

    await expect(label).toBeFocused()
    await expect(card(page, TITLE).getByRole('tooltip')).toBeVisible()
    await expect(label).toHaveAccessibleName('Слухати')
    // The card's own outline is the title link's, not the badge's.
    await expect(card(page, TITLE)).not.toHaveCSS('outline-style', 'solid')
  })

  test('the hint shows while the title link has keyboard focus', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    await card(page, TITLE).getByRole('link', { name: TITLE }).focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')

    await expect(card(page, TITLE).getByRole('tooltip')).toBeVisible()
  })

  test('pressing the listen badge goes to sign-in and comes back', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const label = badge(page, TITLE)
    await label.hover()
    await label.click()

    await expect(page).toHaveURL(/\/sign-in\?returnTo=\/books$/)
  })

  test('pressing «Зберегти» goes to sign-in and comes back', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const label = badge(page, SOON_TITLE)
    await label.hover()
    await label.click()

    await expect(page).toHaveURL(/\/sign-in\?returnTo=\/books$/)
  })
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('the badge is the plain status label, with no action and no tooltip', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    // Chosen by the media query, so the label is what a touch screen gets.
    expect(
      await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches),
    ).toBe(false)
    await expect(page.locator('.book-card__button')).toHaveCount(0)
    await expect(page.locator('.book-card__availability button')).toHaveCount(0)

    await expect(card(page, TITLE).locator('.book-card__availability')).toHaveText('Можна слухати')
    await expect(card(page, SOON_TITLE).locator('.book-card__availability')).toHaveText(
      'Аудіо незабаром',
    )
    await expect(card(page, TITLE).getByRole('tooltip')).toBeHidden()
    // The sentence is still what the title link is described by.
    await expect(card(page, TITLE).getByRole('link', { name: TITLE })).toHaveAccessibleDescription(
      LISTEN_HINT,
    )
    await expect(
      card(page, SOON_TITLE).getByRole('link', { name: SOON_TITLE }),
    ).toHaveAccessibleDescription(SOON_HINT)
  })

  test('a tap on the badge opens the book, as a tap on the rest of the card does', async ({
    page,
  }) => {
    await page.goto('/books')
    await waitForHydration(page)

    await card(page, TITLE).locator('.book-card__availability').tap()
    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}$`))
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
    // The listen button opened the full player (014 FR-006); the page behind it is inert.
    await collapsePlayer(page)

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

  test('pressing «Зберегти» saves the book, and pressing «Збережено» takes it out', async ({
    page,
    context,
  }) => {
    await setSaved(context, COMPILED_BOOK, false)

    try {
      await page.goto('/books')
      await waitForHydration(page)

      const label = badge(page, SOON_TITLE)
      await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
      await label.hover()
      await expect(label).toHaveAccessibleName('Зберегти')
      await label.click()

      await expect
        .poll(async () => (await context.request.get(SAVED(COMPILED_BOOK))).status())
        .toBe(200)
      await expect(label).toHaveAccessibleName('Збережено')
      await expect(page).toHaveURL(/\/books$/)

      await label.click()
      await expect
        .poll(async () => (await context.request.get(SAVED(COMPILED_BOOK))).status())
        .toBe(404)
      await expect(label).toHaveAccessibleName('Зберегти')
    } finally {
      await setSaved(context, COMPILED_BOOK, false)
    }
  })

  test('a book already in the library offers «Збережено» when pointed at', async ({
    page,
    context,
  }) => {
    await setSaved(context, COMPILED_BOOK, true)

    try {
      await page.goto('/books')
      await waitForHydration(page)

      const label = badge(page, SOON_TITLE)
      await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
      await label.hover()
      await expect(label).toHaveAccessibleName('Збережено')
    } finally {
      await setSaved(context, COMPILED_BOOK, false)
    }
  })

  test('the listen badge starts, pauses and resumes the book without leaving the page', async ({
    page,
  }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()

    const label = badge(page, TITLE)
    await label.hover()
    await expect(label).toHaveAccessibleName(/^(Слухати|Продовжити|Слухати знову)$/)
    await label.click()

    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), {
        timeout: 10_000,
      })
      .toBe(false)
    await expect(page).toHaveURL(/\/books$/)
    await expect(card(page, TITLE)).toHaveClass(/book-card--now/)
    // The badge is redrawn in its new state under a pointer that has not moved,
    // and a loaded Chromium can take a while to apply :hover to it again. A
    // person's pointer moves; this one is moved onto it again.
    await label.hover()
    await expect(label).toHaveAccessibleName('Пауза')

    await label.click()
    await expect.poll(() => page.evaluate(() => document.querySelector('audio')?.paused)).toBe(true)
    await label.hover()
    await expect(label).toHaveAccessibleName('Відтворити')
    await expect(card(page, TITLE).locator('.book-card__status')).toHaveText('На паузі')
  })
})
