import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * User Story 2 of 006: the book page shows how much of the book the person
 * has heard, in the hero and per chapter, and only to the person who heard it
 * (FR-012 to FR-018).
 *
 * The figures are computed from the real book's chapter running times, which
 * are fixed by the seed: the introduction is 1660 seconds, chapter 2 is 11096,
 * and the book is 44254 in all.
 *
 * Serial, with one account for the file, because signing in goes through a
 * mailbox and is slow. Every signed-in test writes the position it needs first,
 * as of now, so the order of the tests does not matter (005 FR-024).
 */

const STATE = 'test-results/book-progress-state.json'
const BOOK_PATH = `/books/${BOOK}`
const POSITION_PATH = `/api/account/listening-positions/${BOOK}`
const POSITION = /\/api\/account\/listening-positions\//

const INTRODUCTION = 1660
const CHAPTER_TWO = 11096
const TOTAL = 44254

/** The rounding FR-012 names, for a book that is not finished. */
function percent(heard: number, of: number): number {
  return Math.max(1, Math.min(99, Math.round((heard / of) * 100)))
}

function hero(page: Page): Locator {
  return page.locator('.book-hero')
}

function rows(page: Page): Locator {
  return page.getByRole('main').locator('.chapters__item')
}

/** Writes a position through the API, as of now, so it wins over anything saved before. */
async function save(
  context: BrowserContext,
  position: { chapterPosition: number; offsetSeconds: number; finished: boolean },
): Promise<void> {
  await context.request.get('/api/account/antiforgery-token')
  const token = (await context.cookies()).find((cookie) => cookie.name === 'XSRF-TOKEN')

  const response = await context.request.put(POSITION_PATH, {
    headers: { 'X-XSRF-TOKEN': decodeURIComponent(token?.value ?? '') },
    data: { ...position, updatedAt: new Date().toISOString() },
  })

  expect(response.status(), 'the API accepts the position').toBe(204)
}

/** Opens the book signed in and waits until the page has read the saved position. */
async function openBook(page: Page) {
  const read = page.waitForResponse(
    (response) => POSITION.test(response.url()) && response.request().method() === 'GET',
  )

  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
  await read
}

/** No figure, no bar, and no chapter carrying a mark of any kind (FR-013). */
async function expectNoProgress(page: Page) {
  await expect(hero(page).getByText(/Прослухано/)).toHaveCount(0)
  await expect(page.locator('.book-progress__track')).toHaveCount(0)
  await expect(page.locator('.chapters__progress-track')).toHaveCount(0)
  await expect(page.getByText('Ви зупинилися тут')).toHaveCount(0)
  await expect(rows(page).filter({ hasText: 'прослухано' })).toHaveCount(0)
}

test.describe('the book page for anybody', () => {
  test('the hero holds the only h1, the credits as links, and one line of facts', async ({
    page,
  }) => {
    await page.goto(BOOK_PATH)

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(hero(page).getByRole('heading', { level: 1 })).toHaveText(
      'Стратегія і тактика лідерства',
    )
    await expect(hero(page).getByRole('link', { name: 'Джоко Віллінк' })).toHaveAttribute(
      'href',
      '/authors/dzhoko-villink',
    )
    // 011 FR-028: one comma-joined line, no eyebrow above the title and no
    // separator glyphs to hide from a reader; no language for a Ukrainian book (017).
    await expect(hero(page).locator('.book-hero__facts')).toHaveText('12 год 18 хв, 8 розділів')
    await expect(hero(page).locator('.book-hero__kind')).toHaveCount(0)
    await expect(hero(page).getByText('Аудіокнига', { exact: true })).toHaveCount(0)

    // The trail is drawn once, inside the hero.
    await expect(page.getByRole('navigation', { name: 'Навігаційний ланцюжок' })).toHaveCount(1)
    await expect(
      hero(page).getByRole('navigation', { name: 'Навігаційний ланцюжок' }),
    ).toBeVisible()
  })

  test('the details panel lists the credits, running time and chapters, and no language or narrator', async ({
    page,
  }) => {
    await page.goto(BOOK_PATH)

    const details = page.getByRole('complementary', { name: 'Деталі' })
    await expect(details).toBeVisible()

    const value = (term: string) =>
      details
        .locator('dt', { hasText: new RegExp(`^${term}$`) })
        .locator('xpath=following-sibling::dd')

    await expect(value('Автор').getByRole('link', { name: 'Джоко Віллінк' })).toHaveAttribute(
      'href',
      '/authors/dzhoko-villink',
    )
    await expect(value('Тривалість')).toHaveText('12 год 18 хв')
    await expect(value('Розділів')).toHaveText('8')
    await expect(details.locator('dt', { hasText: 'Мова' })).toHaveCount(0)
    await expect(details.locator('dt', { hasText: 'Озвучує' })).toHaveCount(0)
  })

  test('a visitor who is not signed in sees no progress', async ({ page }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()

    await expectNoProgress(page)
  })
})

test.describe('the book page for somebody listening', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()

    await signIn(page)

    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test('a book never started shows no progress', async ({ page }) => {
    // The account is new, so nothing has been saved for it yet.
    await openBook(page)

    await expectNoProgress(page)
  })

  test('partway through, the hero and every chapter say how far', async ({ page, context }) => {
    await save(context, { chapterPosition: 2, offsetSeconds: 754, finished: false })
    await openBook(page)

    const share = percent(INTRODUCTION + 754, TOTAL)
    await expect(hero(page).locator('.book-progress__text')).toHaveText(`Прослухано ${share}%`)
    await expect(hero(page).locator('.book-progress__track')).toHaveAttribute('aria-hidden', 'true')

    // Chapter 1: heard to the end, and said so in words (FR-016).
    await expect(rows(page).nth(0).locator('.visually-hidden')).toHaveText(', прослухано')

    // Chapter 2: the share heard, and where the person stopped, visibly.
    const stopped = rows(page).nth(1)
    await expect(stopped.locator('.visually-hidden')).toHaveText(
      `, прослухано ${percent(754, CHAPTER_TWO)}%`,
    )
    await expect(stopped.getByText('Ви зупинилися тут')).toBeVisible()
    // The words are in the progress cell now, so the cell is read and only its bar is
    // hidden (020 R7.5).
    await expect(stopped.locator('.chapters__progress')).toContainText('Ви зупинилися тут')
    await expect(stopped.locator('.chapters__progress-track')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    await expect(page.getByText('Ви зупинилися тут')).toHaveCount(1)

    // Chapters 3 to 8: nothing.
    for (let index = 2; index < 8; index++) {
      await expect(rows(page).nth(index)).not.toContainText('прослухано')
      await expect(rows(page).nth(index).locator('.chapters__progress-track')).toHaveCount(0)
    }
  })

  test('a finished book reads 100%, every chapter heard, and nowhere stopped', async ({
    page,
    context,
  }) => {
    await save(context, { chapterPosition: 8, offsetSeconds: 6757, finished: true })
    await openBook(page)

    await expect(hero(page).locator('.book-progress__text')).toHaveText('Прослухано 100%')
    await expect(rows(page)).toHaveCount(8)

    for (let index = 0; index < 8; index++) {
      await expect(rows(page).nth(index).locator('.visually-hidden')).toHaveText(', прослухано')
    }

    await expect(page.getByText('Ви зупинилися тут')).toHaveCount(0)
  })

  test('the progress slot keeps its height while the position is read', async ({
    page,
    context,
  }) => {
    await save(context, { chapterPosition: 2, offsetSeconds: 754, finished: false })

    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route(POSITION, async (route) => {
      if (route.request().method() === 'GET') {
        await held
      }

      await route.fallback()
    })

    const asked = page.waitForRequest(
      (request) => POSITION.test(request.url()) && request.method() === 'GET',
    )
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await asked

    const slot = hero(page).locator('.book-progress')
    const title = hero(page).getByRole('heading', { level: 1 })
    const listen = page.getByRole('main').locator('.listen__button')
    const before = {
      slot: await slot.boundingBox(),
      title: await title.boundingBox(),
      listen: await listen.boundingBox(),
    }

    expect(before.slot?.height ?? 0, 'the slot is reserved before the answer').toBeGreaterThan(0)

    release()
    await expect(slot).toHaveText(/Прослухано/)

    // The figure arrived without moving the title or the button the person
    // may be reaching for. The slot itself may move down, if the offer to
    // continue wraps «Слухати з початку» onto a line of its own, but it does
    // not change height.
    expect(await title.boundingBox()).toEqual(before.title)
    expect((await listen.boundingBox())?.y).toBe(before.listen?.y)
    expect((await slot.boundingBox())?.height).toBe(before.slot?.height)
  })

  test('while the book plays, the progress follows the player without a reload', async ({
    page,
    context,
  }) => {
    await save(context, { chapterPosition: 2, offsetSeconds: 754, finished: false })
    await openBook(page)

    const text = hero(page).locator('.book-progress__text')
    await expect(text).toHaveText(`Прослухано ${percent(INTRODUCTION + 754, TOTAL)}%`)

    // Continue, then move well into the chapter the way the slider does.
    await page.getByRole('main').locator('.listen__button').click()
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), {
        timeout: 10_000,
      })
      .toBe(false)
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')?.duration ?? NaN), {
        timeout: 10_000,
      })
      .toBeGreaterThan(0)
    await page.evaluate(() => {
      document.querySelector('audio')!.currentTime = 6000
    })

    await expect(text).toHaveText(`Прослухано ${percent(INTRODUCTION + 6000, TOTAL)}%`, {
      timeout: 10_000,
    })
    await expect(rows(page).nth(1).locator('.visually-hidden')).toHaveText(
      `, прослухано ${percent(6000, CHAPTER_TWO)}%`,
    )

    await page
      .getByRole('region', { name: 'Програвач' })
      .getByRole('button', { name: 'Пауза' })
      .click()
  })
})
