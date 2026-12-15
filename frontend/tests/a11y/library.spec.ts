import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { LONG_CHAPTER, TITLE, setPosition, setSaved } from './library-fixture'
import { BOOK, COMPILED_BOOK, showWholePage, uncheckedContrast } from './pages'
import { accountAvatar, openAccountPanel, pressSignOut, signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * User Story 2 of 008: «Моя бібліотека» (FR-011, FR-012, FR-015, FR-017 to
 * FR-022, FR-030 to FR-033).
 *
 * The catalogue has one recorded book, so a case that needs "nothing started"
 * gets an account of its own: a position cannot be removed once it is written.
 * Cases that only need the seeded state share one account and write what they
 * need first.
 */

const STARTED = 'Продовжити слухати'
const SAVED = 'Збережені'
// The last chapter's end, which is what the API takes as finishing the book.
const FINISHED = { chapterPosition: 8, offsetSeconds: 6757, finished: true }
const PLACE = { chapterPosition: LONG_CHAPTER.position, offsetSeconds: 600, finished: false }

function section(page: Page, name: string): Locator {
  return page.locator('section', { has: page.getByRole('heading', { level: 2, name }) })
}

function cardsIn(page: Page, name: string): Locator {
  return section(page, name).locator('.book-card')
}

async function openLibrary(page: Page) {
  await page.goto('/library')
  await waitForHydration(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Моя бібліотека' })).toBeVisible()
}

async function expectClean(page: Page, what: string) {
  await showWholePage(page)

  const { violations, incomplete } = await new AxeBuilder({ page }).analyze()

  expect(
    violations
      .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
      .map((violation) => `${violation.id}: ${violation.help}`),
    `no critical or serious violation ${what}`,
  ).toEqual([])
  // The skip arrows' numbers are SVG text, which axe cannot measure on any page
  // that draws them; player-layout.spec.ts measures them on the rendered fill.
  expect(
    (await uncheckedContrast(page, incomplete)).filter(
      (html) => !html.includes('skip-icon__number'),
    ),
    `no contrast left unchecked ${what}`,
  ).toEqual([])
}

test.describe('signed out', () => {
  test('says what the page is for and offers a way in, with no book', async ({ page }) => {
    await openLibrary(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()

    const main = page.getByRole('main')

    await expect(
      main.getByRole('heading', { level: 2, name: 'Увійдіть, щоб побачити свою бібліотеку' }),
    ).toBeVisible()
    await expect(main).toContainText(
      'Тут будуть книжки, які ви почали слухати або зберегли, історія прослуховування і ваші нотатки.',
    )
    await expect(main.getByRole('link', { name: 'Увійти' })).toHaveAttribute(
      'href',
      '/sign-in?returnTo=/library',
    )
    await expect(main.getByRole('link', { name: 'Створити обліковий запис' })).toBeVisible()
    await expect(page.locator('.book-card')).toHaveCount(0)
    // The signed-out panel's own title.
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(1)

    await expectClean(page, 'on the signed-out library')
  })

  test('is kept out of an index and carries a trail', async ({ page }) => {
    await openLibrary(page)

    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    )
    await expect(page).toHaveTitle(/^Моя бібліотека · /)

    const trail = page.getByRole('navigation', { name: 'Навігаційний ланцюжок' })

    await expect(trail.getByRole('listitem')).toHaveText(['Головна', 'Моя бібліотека'])
    await expect(trail.getByRole('link')).toHaveCount(1)
    await expect(trail.getByRole('link', { name: 'Головна' })).toHaveAttribute('href', '/')
  })

  test('does not take focus on a first load', async ({ page }) => {
    await openLibrary(page)
    await expect(page.getByRole('heading', { level: 1 })).not.toBeFocused()
  })
})

test.describe('a person with nothing yet', () => {
  test.describe.configure({ mode: 'serial' })

  const STATE = 'test-results/library-empty-state.json'

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test('sees both empty sentences, each with a way to the catalogue', async ({ page }) => {
    await openLibrary(page)

    // Each section's empty state is a titled panel of its own (021 FR-038).
    await expect(page.getByRole('heading', { level: 2 })).toHaveText([
      STARTED,
      'Поки порожньо',
      SAVED,
      'Поки порожньо',
    ])
    await expect(section(page, STARTED)).toContainText('Ви ще не почали слухати жодної книжки.')
    await expect(section(page, SAVED)).toContainText(
      'Ви ще не зберегли жодної книжки. Натисніть «Зберегти» на сторінці книжки, і вона з’явиться тут.',
    )

    for (const name of [STARTED, SAVED]) {
      await expect(
        section(page, name).getByRole('link', { name: 'Перейти до каталогу' }),
      ).toHaveAttribute('href', '/books')
    }

    await expect(page.locator('.book-card')).toHaveCount(0)
    await expectClean(page, 'on the empty library')
  })

  test('shows an error when either read fails, and the retry recovers', async ({ page }) => {
    for (const failing of ['saved-books', 'listening-positions']) {
      // Refused every time until released: the dev build runs an effect twice,
      // so a single refusal can be spent on the read that is thrown away.
      const address = new RegExp(`/api/account/${failing}(\\?|$)`)

      await page.route(address, (route) => route.abort('failed'))
      await openLibrary(page)

      const alert = page.getByRole('alert')

      await expect(alert).toContainText('Не вдалося завантажити вашу бібліотеку.')
      await expect(
        page.getByRole('heading', { level: 2, name: 'Не вдалося завантажити вашу бібліотеку.' }),
      ).toBeVisible()
      await expect(page.locator('.library__heading')).toHaveCount(0)
      await expectClean(page, `on the library when ${failing} fails`)

      await page.unroute(address)
      await page.getByRole('button', { name: 'Спробувати ще раз' }).click()

      // Each section's empty state is a titled panel of its own (021 FR-038).
      await expect(page.getByRole('heading', { level: 2 })).toHaveText([
        STARTED,
        'Поки порожньо',
        SAVED,
        'Поки порожньо',
      ])
      await expect(page.getByRole('alert')).toHaveCount(0)
      // The button that was pressed is gone, so focus goes to the page's heading
      // rather than to nothing.
      await expect(page.getByRole('heading', { level: 1, name: 'Моя бібліотека' })).toBeFocused()
    }
  })

  test('says nothing when the lists arrive (FR-033)', async ({ page }) => {
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })

    await page.route(/\/api\/account\/saved-books(\?|$)/, async (route) => {
      await held
      await route.continue()
    })

    await page.goto('/library')
    await waitForHydration(page)

    const loading = page.locator('.skeleton').first()

    await expect(loading).toBeVisible()

    const liveTexts = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('[role="status"], [role="alert"], [aria-live]')]
          .filter((element) => element.closest('.waiting-announcer') === null)
          .map((element) => element.textContent),
      )

    const before = await liveTexts()

    release()
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(4)
    await expect(loading).toHaveCount(0)

    expect(await liveTexts(), 'no live region changed').toEqual(before)
    await expect(
      page.getByRole('main').locator('[role="status"], [role="alert"], [aria-live]'),
    ).toHaveCount(0)
  })

  test('arriving through the avatar link focuses the heading and closes the panel', async ({
    page,
  }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    await openAccountPanel(page)
    await page
      .getByRole('navigation', { name: 'Обліковий запис' })
      .getByRole('link', { name: 'Моя бібліотека' })
      .click()

    await expect(page).toHaveURL(/\/library$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Моя бібліотека' })).toBeFocused()
    await expect(accountAvatar(page)).toHaveAttribute('aria-expanded', 'false')
  })
})

test.describe('a person with books started and saved', () => {
  test.describe.configure({ mode: 'serial' })

  const STATE = 'test-results/library-seeded-state.json'

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  // Every case begins from the same place, whatever an earlier one did to it.
  test.beforeEach(async ({ context }) => {
    await setSaved(context, COMPILED_BOOK, true)
    await setSaved(context, BOOK, true)
    await setPosition(context, BOOK, PLACE)
  })

  test('lists what was started first, then what was saved, the later first', async ({ page }) => {
    await openLibrary(page)

    await expect(page.getByRole('heading', { level: 2 })).toHaveText([STARTED, SAVED])
    // «Продовжити слухати» comes first, with the one book, and the stop named.
    await expect(cardsIn(page, STARTED)).toHaveCount(1)
    await expect(cardsIn(page, STARTED).getByRole('link', { name: TITLE })).toHaveAttribute(
      'href',
      `/books/${BOOK}`,
    )
    await expect(cardsIn(page, STARTED)).toContainText(`Ви зупинилися: ${LONG_CHAPTER.title}`)
    await expect(cardsIn(page, STARTED).getByRole('heading', { level: 3 })).toHaveCount(1)

    // Saved last is listed first; a book both saved and started is in both.
    const links = cardsIn(page, SAVED).getByRole('heading', { level: 3 }).getByRole('link')

    await expect(links).toHaveCount(2)
    await expect(links.nth(0)).toHaveAttribute('href', `/books/${BOOK}`)
    await expect(links.nth(1)).toHaveAttribute('href', `/books/${COMPILED_BOOK}`)
    await expect(section(page, SAVED).locator('.continue')).toHaveCount(0)

    await expectClean(page, 'on the full library')
  })

  test('shows the figure the book page shows (SC-003)', async ({ page }) => {
    await openLibrary(page)

    const onCard = (await cardsIn(page, STARTED).locator('.book-progress__text').textContent())!

    expect(onCard).toMatch(/^Прослухано \d+%$/)

    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)

    await expect(page.locator('.book-hero .book-progress__text')).toHaveText(onCard)
  })

  test('leaves out a book reported finished', async ({ page, context }) => {
    await setPosition(context, BOOK, FINISHED)
    await openLibrary(page)

    await expect(cardsIn(page, STARTED)).toHaveCount(0)
    await expect(section(page, STARTED)).toContainText('Ви ще не почали слухати жодної книжки.')
    // Saved is not affected by finishing.
    await expect(cardsIn(page, SAVED)).toHaveCount(2)
  })

  test('resumes within 30 seconds of where it stopped, without leaving the page', async ({
    page,
  }) => {
    await openLibrary(page)

    const button = cardsIn(page, STARTED).locator('.continue__button')

    await expect(button).toHaveText('Продовжити')
    await expect(button).toHaveAccessibleName(/^Продовжити «.+»: Частина 1, розділ 1, .+/)

    await button.click()

    await expect(page).toHaveURL(/\/library$/)
    await expect(button).toHaveAccessibleName(`Пауза «${TITLE}»`)
    await expect(button).toHaveText('Пауза')

    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const element = document.querySelector('audio')

            return element === null || element.paused ? -1 : element.currentTime
          }),
        { timeout: 15_000 },
      )
      .toBeGreaterThan(PLACE.offsetSeconds - 30)

    const at = await page.evaluate(() => document.querySelector('audio')!.currentTime)

    expect(Math.abs(at - PLACE.offsetSeconds)).toBeLessThanOrEqual(30)
    await expect(page.getByRole('region', { name: 'Програвач' })).toContainText(LONG_CHAPTER.title)

    // The card follows the player: paused, it offers to play again.
    await button.click()
    await expect(button).toHaveText('Відтворити')
    await expect(button).toHaveAccessibleName(`Відтворити «${TITLE}»`)
  })

  test('draws a focused button’s ring on the button and not around the card, in forced colours', async ({
    page,
  }) => {
    // Forced colours replaces a transparent outline with a system colour, so a
    // rule that hid the card's outline that way would draw it.
    await page.emulateMedia({ forcedColors: 'active' })
    await openLibrary(page)

    const card = cardsIn(page, STARTED).first()
    const button = card.locator('.continue__button')
    const outline = (target: Locator) =>
      target.evaluate((element) => {
        const style = getComputedStyle(element)

        // Drawn is a style other than none and a width above zero; a computed
        // width can read as set while the style says nothing is drawn.
        return style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) > 0
      })

    await button.focus()
    await expect(button).toBeFocused()
    expect(await button.evaluate((element) => element.matches(':focus-visible'))).toBe(true)

    expect(await outline(button), 'the button draws its ring').toBe(true)
    expect(await outline(card), 'the card is not outlined').toBe(false)

    // The title link is the card's own stop, and then the card is outlined.
    await card.getByRole('heading', { level: 3 }).getByRole('link').focus()
    expect(await outline(card), 'the card is outlined for its link').toBe(true)
  })

  test('fits at 320 px wide, which is what 400% zoom of 1280 px leaves', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 })
    await openLibrary(page)
    await expect(cardsIn(page, SAVED)).toHaveCount(2)

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'no horizontal scrolling',
    ).toBe(true)

    const overflowing = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.book-card')]
        .filter((card) => {
          const box = card.getBoundingClientRect()

          return [...card.querySelectorAll<HTMLElement>('.continue__button, a, p')].some(
            (inner) => {
              const innerBox = inner.getBoundingClientRect()

              return innerBox.right > box.right + 1 || innerBox.left < box.left - 1
            },
          )
        })
        .map((card) => card.textContent?.slice(0, 30)),
    )

    expect(overflowing, 'every card holds its own contents').toEqual([])
  })
})

test.describe('a session that ended elsewhere', () => {
  const STATE = 'test-results/library-ended-state.json'

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test('shows the signed-out state, not a connection error', async ({ page, context }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    // Signed out on the server only, as another tab or device would: this page
    // still believes it is signed in.
    await context.request.get('/api/account/antiforgery-token')

    const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')
    const ended = await context.request.delete('/api/account/session', {
      headers: { 'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? '') },
    })

    expect(ended.status(), 'the session is ended on the server').toBe(204)

    await openAccountPanel(page)
    await page
      .getByRole('navigation', { name: 'Обліковий запис' })
      .getByRole('link', { name: 'Моя бібліотека' })
      .click()

    await expect(page).toHaveURL(/\/library$/)
    await expect(page.getByRole('main')).toContainText('Тут будуть книжки')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Спробувати ще раз' })).toHaveCount(0)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()
  })
})

test.describe('signing out on the page', () => {
  const STATE = 'test-results/library-sign-out-state.json'

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test('removes every book and shows the signed-out state', async ({ page, context }) => {
    await setSaved(context, BOOK, true)
    await setPosition(context, BOOK, PLACE)
    await openLibrary(page)
    await expect(page.locator('.book-card')).toHaveCount(2)

    await pressSignOut(page)

    await expect(page.locator('.book-card')).toHaveCount(0)
    await expect(page.getByRole('main')).toContainText('Тут будуть книжки')
    await expect(page.getByRole('link', { name: 'Увійти' }).first()).toBeVisible()
    await expect(page.locator('.toast--session .toast__title')).toHaveText(
      'Ви вийшли з облікового запису.',
    )
  })
})
