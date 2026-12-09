import AxeBuilder from '@axe-core/playwright'
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test'
import { goodPassword } from './account-support'
import { BOOK, COMPILED_BOOK, uncheckedContrast } from './pages'
import { pressSignOut, signIn } from './session-fixture'
import { endSessionUnderPage, expandPlayer, waitForHydration } from './support'

/**
 * User Story 1 of 008: «Зберегти» in the book page's hero and in the expanded
 * player, its pressed state, what it says, and what it offers a visitor
 * (FR-001 to FR-010, FR-030, FR-033).
 *
 * Serial, with one account for the file, because signing in goes through a
 * mailbox and is slow. Every test begins from a book that is not saved, which
 * it arranges through the API, so the order does not matter.
 */

const STATE = 'test-results/save-toggle-state.json'
const SAVED = (slug: string) => `/api/account/saved-books/${slug}`
const PUT_OR_DELETE = /\/api\/account\/saved-books\/[^/]+$/
const NAME = 'Зберегти в мою бібліотеку'
const REGION = 'section[aria-label="Програвач"]'

function hero(page: Page): Locator {
  return page.locator('.book-hero')
}

function heroToggle(page: Page): Locator {
  return hero(page).getByRole('button', { name: NAME })
}

/** The hero's status region: the toggle's own, which is the one beside it. */
function heroStatus(page: Page): Locator {
  return hero(page).locator('.save .status')
}

function expandedToggle(page: Page): Locator {
  // Not by name: in the dock the name follows the word, «Збережено» once saved.
  return page.locator(`${REGION} .player-dock .save__button`)
}

async function token(context: BrowserContext): Promise<string> {
  await context.request.get('/api/account/antiforgery-token')
  const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')

  return decodeURIComponent(cookie?.value ?? '')
}

/** Whether the API holds the book as saved for the signed-in account. */
async function isSaved(context: BrowserContext, slug: string): Promise<boolean> {
  return (await context.request.get(SAVED(slug))).status() === 200
}

/** Puts the book in the state the test needs, through the API, whatever it was. */
async function setSaved(context: BrowserContext, slug: string, saved: boolean) {
  const headers = { 'X-XSRF-TOKEN': await token(context) }
  const response = saved
    ? await context.request.put(SAVED(slug), { headers })
    : await context.request.delete(SAVED(slug), { headers })

  expect(response.status(), 'the API accepts the change').toBe(204)
}

async function openBook(page: Page, slug = BOOK) {
  await page.goto(`/books/${slug}`)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
  // Known: the page has read the state, which `aria-pressed` being present says.
  await expect(heroToggle(page)).toHaveAttribute('aria-pressed', /^(true|false)$/)
}

async function playAndExpand(page: Page) {
  await page
    .getByRole('main')
    .getByRole('button', { name: 'Слухати розділ Вступ', exact: true })
    .click()
  await expect(page.getByRole('region', { name: 'Програвач' })).toContainText('Вступ')
  // The chapter's play control opens the full player (014 FR-006).
  await expandPlayer(page)
  await expect(expandedToggle(page)).toBeVisible()
}

async function expectNoBlockingViolations(page: Page, what: string) {
  const { violations, incomplete } = await new AxeBuilder({ page }).analyze()

  expect(
    violations
      .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
      .map((violation) => `${violation.id}: ${violation.help}`),
    `no critical or serious violation on ${what}`,
  ).toEqual([])
  // The skip arrows' numbers are SVG text, which axe cannot measure on any page
  // that draws them; player-layout.spec.ts measures them on the rendered fill.
  const unchecked = (await uncheckedContrast(page, incomplete)).filter(
    (html) => !html.includes('skip-icon__number'),
  )

  expect(unchecked, `no contrast left unchecked on ${what}`).toEqual([])
}

test.describe('signed in', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test.beforeEach(async ({ context }) => {
    await setSaved(context, BOOK, false)
    await setSaved(context, COMPILED_BOOK, false)
  })

  test('the hero toggle saves and removes with the keyboard, says so, and keeps focus', async ({
    page,
    context,
  }) => {
    await openBook(page)

    const toggle = heroToggle(page)

    await expect(toggle).toHaveText('Зберегти')
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await expect(toggle.locator('path[fill="currentColor"]')).toHaveCount(0)
    // Directly after the listen controls, and before the progress.
    await expect(
      hero(page).locator('.book-hero__actions > :nth-child(1) .listen__button'),
    ).toHaveCount(1)
    await expect(hero(page).locator('.book-hero__actions > :nth-child(2)')).toContainText(
      'Зберегти',
    )

    await toggle.focus()
    await page.keyboard.press('Enter')

    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect(toggle).toBeFocused()
    await expect(toggle.locator('path[fill="currentColor"]')).toHaveCount(1)
    await expect(heroStatus(page)).toHaveText('Додано до моєї бібліотеки')
    await expect(heroStatus(page)).toHaveAttribute('role', 'status')
    await expect.poll(() => isSaved(context, BOOK)).toBe(true)

    await page.reload()
    await waitForHydration(page)
    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'true')

    await heroToggle(page).focus()
    await page.keyboard.press('Enter')

    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(heroToggle(page)).toBeFocused()
    await expect(heroStatus(page)).toHaveText('Прибрано з моєї бібліотеки')
    await expect.poll(() => isSaved(context, BOOK)).toBe(false)
  })

  test('a book without a recording can be saved too', async ({ page, context }) => {
    await openBook(page, COMPILED_BOOK)

    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'false')
    await heroToggle(page).click()

    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(heroStatus(page)).toHaveText('Додано до моєї бібліотеки')
    await expect.poll(() => isSaved(context, COMPILED_BOOK)).toBe(true)
  })

  test('the expanded player holds the same toggle in its dock, in step with the hero', async ({
    page,
    context,
  }) => {
    await openBook(page)
    await playAndExpand(page)

    const toggle = expandedToggle(page)

    await expect(toggle).toHaveText('Зберегти')
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    // An item of the dock after speed, the timer and the note, and before the skip step.
    await expect(page.locator(`${REGION} .player-dock .dock-item`).nth(3)).toHaveAccessibleName(
      NAME,
    )

    await toggle.click()

    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    // The dock tells the state in its word, as its other items do (011 FR-003),
    // and the name still contains the word it shows.
    await expect(toggle).toHaveText('Збережено')
    await expect(toggle).toHaveAccessibleName('Збережено в моїй бібліотеці')
    await expect(toggle.locator('path[fill="currentColor"]')).toHaveCount(1)
    // Only the pressed instance speaks; the hero changes state silently.
    await expect(toggle.locator('xpath=..').locator('.status')).toHaveText(
      'Додано до моєї бібліотеки',
    )
    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(heroStatus(page)).toHaveText('')
    await expect.poll(() => isSaved(context, BOOK)).toBe(true)

    await page.getByRole('button', { name: 'Розгорнути програвач', exact: true }).click()
    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'true')

    // And the other way: a press in the hero shows in the expanded view.
    await heroToggle(page).click()
    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'false')
    await page.getByRole('button', { name: 'Розгорнути програвач', exact: true }).click()
    await expect(expandedToggle(page)).toHaveAttribute('aria-pressed', 'false')
    await expect(expandedToggle(page)).toHaveText('Зберегти')
    await expect(expandedToggle(page)).toHaveAccessibleName(NAME)
    await expect(expandedToggle(page).locator('xpath=..').locator('.status')).toHaveText('')
  })

  test('the dock’s toggle claims no disclosure once the session has ended under the player', async ({
    page,
  }) => {
    await openBook(page)
    await playAndExpand(page)

    // The session ends; the page learns it from the next refusal, which is a press.
    await endSessionUnderPage(page)
    await expandedToggle(page).click()

    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeAttached()
    // The explanation belongs to the hero, which is behind the view; a dock item
    // that pointed at it would name an element that is not there.
    await expect(expandedToggle(page)).not.toHaveAttribute('aria-expanded', /.*/)
    await expect(expandedToggle(page)).not.toHaveAttribute('aria-controls', /.*/)
  })

  test('three quick presses end in the third press’s state, on the server too', async ({
    page,
    context,
  }) => {
    // Slow answers, so all three presses land while the first is in flight.
    await page.route(PUT_OR_DELETE, async (route: Route) => {
      await new Promise((resolve) => setTimeout(resolve, 400))
      await route.continue()
    })

    await openBook(page)

    const toggle = heroToggle(page)

    await toggle.click()
    await toggle.click()
    await toggle.click()

    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect(heroStatus(page)).toHaveText('Додано до моєї бібліотеки', { timeout: 10_000 })
    await expect.poll(() => isSaved(context, BOOK)).toBe(true)

    // Two presses, the other way: the follow-up request undoes the first.
    await toggle.click()
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect(heroStatus(page)).toHaveText('Додано до моєї бібліотеки', { timeout: 10_000 })
    await expect.poll(() => isSaved(context, BOOK)).toBe(true)
  })

  test('a save that fails is put back and said, and a book that has gone is named', async ({
    page,
    context,
  }) => {
    await openBook(page)

    await page.route(PUT_OR_DELETE, (route) => route.abort('failed'), { times: 1 })
    await heroToggle(page).click()

    await expect(heroStatus(page)).toHaveText(
      'Не вдалося зберегти книжку. Перевірте з’єднання та спробуйте ще раз.',
    )
    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'false')
    expect(await isSaved(context, BOOK)).toBe(false)

    await page.route(
      PUT_OR_DELETE,
      (route) =>
        route.fulfill({
          status: 404,
          contentType: 'application/problem+json',
          body: JSON.stringify({ title: 'No such book', status: 404 }),
        }),
      { times: 1 },
    )
    await heroToggle(page).click()

    await expect(heroStatus(page)).toHaveText(
      'Цієї книжки більше немає в каталозі, тож її не вдалося зберегти.',
    )
    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'false')

    // A removal that fails keeps the book saved.
    await setSaved(context, BOOK, true)
    await openBook(page)
    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'true')
    await page.route(PUT_OR_DELETE, (route) => route.abort('failed'), { times: 1 })
    await heroToggle(page).click()

    await expect(heroStatus(page)).toHaveText(
      'Не вдалося прибрати книжку. Перевірте з’єднання та спробуйте ще раз.',
    )
    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'true')
  })

  test('has no serious violation and nothing left unchecked, in both states, hero and player', async ({
    page,
  }) => {
    await openBook(page)
    await expectNoBlockingViolations(page, 'the hero, not saved')

    await heroToggle(page).click()
    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(heroStatus(page)).toHaveText('Додано до моєї бібліотеки')
    await expectNoBlockingViolations(page, 'the hero, saved')

    await playAndExpand(page)
    await expect(expandedToggle(page)).toHaveAttribute('aria-pressed', 'true')
    await expectNoBlockingViolations(page, 'the expanded player, saved')

    await expandedToggle(page).click()
    await expect(expandedToggle(page)).toHaveAttribute('aria-pressed', 'false')
    await expectNoBlockingViolations(page, 'the expanded player, not saved')
  })
})

test.describe('not signed in', () => {
  test('the toggle is a disclosure with the way in, and nothing is stored', async ({ page }) => {
    const writes: string[] = []

    page.on('request', (request) => {
      if (request.url().includes('/api/account/saved-books')) {
        writes.push(`${request.method()} ${request.url()}`)
      }
    })

    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()

    const toggle = heroToggle(page)
    const explanation = hero(page).locator('.save__explanation')

    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(toggle).not.toHaveAttribute('aria-pressed', /.*/)
    await expect(explanation).toBeHidden()

    await toggle.click()

    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(explanation).toBeVisible()
    await expect(explanation.getByRole('link', { name: 'Увійти' })).toHaveAttribute(
      'href',
      `/sign-in?returnTo=/books/${BOOK}`,
    )
    await expect(
      explanation.getByRole('link', { name: 'Створити обліковий запис' }),
    ).toHaveAttribute('href', '/register')

    // The very next Tab reaches «Увійти».
    await toggle.focus()
    await page.keyboard.press('Tab')
    await expect(explanation.getByRole('link', { name: 'Увійти' })).toBeFocused()

    await expectNoBlockingViolations(page, 'the disclosure open')

    expect(writes, 'nothing is asked of or sent to the library').toEqual([])
  })

  test('signing in through it returns to the book, unsaved, and a press then saves', async ({
    page,
    context,
    browser,
  }) => {
    // A second account, made in its own context, so this tab starts as a visitor.
    const maker = await browser.newContext({ storageState: undefined })
    const email = await signIn(await maker.newPage())
    await maker.close()

    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()

    await heroToggle(page).click()
    await hero(page).locator('.save__explanation').getByRole('link', { name: 'Увійти' }).click()

    await page.getByLabel('Адреса електронної пошти').fill(email)
    await page.getByLabel('Пароль').fill(goodPassword)
    await page.getByRole('button', { name: 'Увійти' }).click()

    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}$`))
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'false')
    expect(await isSaved(context, BOOK), 'nothing was saved on the person’s behalf').toBe(false)

    // Pressed at once, with no reload: the token renewed by signing in is the
    // one this request carries (research R5).
    await heroToggle(page).click()

    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'true')
    await expect(heroStatus(page)).toHaveText('Додано до моєї бібліотеки')
    await expect.poll(() => isSaved(context, BOOK)).toBe(true)

    // Signing out and in as somebody else, in this tab, shows nothing of the
    // first person's library (FR-030).
    await pressSignOut(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()
    await expect(heroToggle(page)).toHaveAttribute('aria-expanded', 'false')

    const other = await browser.newContext({ storageState: undefined })
    const otherEmail = await signIn(await other.newPage())
    await other.close()

    // The second person's read of the book is held, so what the toggle shows
    // while it is outstanding is the store's own, not an answer's. Nothing of
    // the first person's save may be on screen then, which an answer arriving
    // at once would hide (FR-030).
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    let reached: () => void = () => undefined
    const asked = new Promise<void>((resolve) => {
      reached = resolve
    })

    await page.route(
      (url) => url.pathname === SAVED(BOOK),
      async (route: Route) => {
        if (route.request().method() !== 'GET') {
          await route.fallback()
          return
        }

        reached()
        await held
        await route.continue()
      },
    )

    await heroToggle(page).click()
    await hero(page).locator('.save__explanation').getByRole('link', { name: 'Увійти' }).click()
    await page.getByLabel('Адреса електронної пошти').fill(otherEmail)
    await page.getByLabel('Пароль').fill(goodPassword)
    await page.getByRole('button', { name: 'Увійти' }).click()

    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}$`))
    await asked
    await expect(heroToggle(page)).not.toHaveAttribute('aria-pressed', 'true')

    release()

    await expect(heroToggle(page)).toHaveAttribute('aria-pressed', 'false')
  })
})
