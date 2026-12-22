import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { LONG_CHAPTER, TITLE, setPosition } from './library-fixture'
import { BOOK, showWholePage, uncheckedContrast } from './pages'
import { signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * User Story 3 of 008: «Продовжити слухати» at the end of the home page
 * (FR-023 to FR-025, FR-033, SC-002, SC-006).
 *
 * The catalogue has one recorded book, so "four of six" is proved by
 * `ListeningPositionListTests` (`limit`) and by the request assertion below,
 * not by seeding more recorded books, which would put «Можна слухати» on
 * extra cards of the catalogue's first page while `catalogue.spec.ts` runs in
 * parallel (CLAUDE.md, the catalogue is smaller than one page).
 */

const HEADING = 'Продовжити слухати'
const POSITIONS = /\/api\/account\/listening-positions(\?|$)/
const PLACE = { chapterPosition: LONG_CHAPTER.position, offsetSeconds: 600, finished: false }

/** The stops inside `main`, in order, reached by Tab from the top of the document. */
async function tabStopsInMain(page: Page): Promise<string[]> {
  await page.evaluate(() => document.body.focus())

  const stops: string[] = []
  let entered = false

  for (let step = 0; step < 40; step++) {
    await page.keyboard.press('Tab')

    const stop = await page.evaluate(() => {
      const active = document.activeElement

      return active !== null && (document.getElementById('main')?.contains(active) ?? false)
        ? (active.getAttribute('aria-label') ?? active.textContent?.trim() ?? '')
        : null
    })

    if (stop !== null) {
      entered = true
      stops.push(stop)
    } else if (entered) {
      break
    }
  }

  return stops
}

/**
 * The stops the two shelves add (024), in the order they are on the page, named as
 * `tabStopsInMain` names them. Read from the page rather than listed, because on the
 * dev server a browser fixture's book may be on «Нові надходження»; that Tab reaches
 * exactly these, in this order, is what the assertions below check.
 */
function shelfStops(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('.landing__shelf a, .landing__shelf button')].map(
      (element) => element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '',
    ),
  )
}

/**
 * A card's badge button names what it would do, and that word changes when the card
 * is focused (it reads the listener's place then: «Слухати» becomes «Продовжити»), so
 * a walk by Tab and a read of the page before it disagree on the last word only.
 */
function withoutAction(stops: string[]): string[] {
  return stops.map((stop) =>
    stop.replace(/(Слухати знову|Слухати|Продовжити|Зберегти|Відтворити|Пауза)$/, ''),
  )
}

/** The text of every live region on the page, which is what an announcement is made of. */
function liveTexts(page: Page): Promise<(string | null)[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('[role="status"], [role="alert"], [aria-live]')].map(
      (element) => element.textContent,
    ),
  )
}

test.describe('signed out', () => {
  test('the home page has no such section and only the shelves add tab stops', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()

    await expect(page.getByText(HEADING)).toHaveCount(0)
    await expect(page.locator('.landing__continue')).toHaveCount(0)
    expect(await tabStopsInMain(page)).toEqual([
      'Переглянути каталог',
      'Про проєкт',
      ...(await shelfStops(page)),
    ])
  })
})

test.describe('signed in', () => {
  test.describe.configure({ mode: 'serial' })

  const STATE = 'test-results/home-continue-state.json'

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  // First, because a position cannot be removed once it is written.
  test('with nothing started there is no section and no empty text', async ({ page }) => {
    const answered = page.waitForResponse((response) => POSITIONS.test(response.url()))

    await page.goto('/')
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
    await answered

    await expect(page.getByText(HEADING)).toHaveCount(0)
    await expect(page.locator('.landing__continue')).toHaveCount(0)
    await expect(page.getByRole('main')).not.toContainText('Ви ще не почали')
    expect(await tabStopsInMain(page)).toEqual([
      'Переглянути каталог',
      'Про проєкт',
      ...(await shelfStops(page)),
    ])
  })

  test('a book in progress adds the section after the shelves, and moves nothing', async ({
    page,
    context,
  }) => {
    await setPosition(context, BOOK, PLACE)

    // Held, so the page can be measured before and after the section arrives.
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    let asked = ''

    await page.route(POSITIONS, async (route) => {
      asked = route.request().url()
      await held
      await route.continue()
    })

    await page.goto('/')
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
    await expect.poll(() => asked).not.toBe('')

    const cta = page.getByRole('link', { name: 'Переглянути каталог' })
    // Both shelves stand above the section, so none of them may move either
    // (024 SC-006).
    const boxes = () =>
      Promise.all(
        [
          page.getByRole('heading', { level: 1 }),
          page.locator('.landing__lead'),
          cta,
          page.getByRole('heading', { level: 2, name: 'Радимо послухати' }),
          page.getByRole('heading', { level: 2, name: 'Нові надходження' }),
          page.locator('.landing__shelf .book-card').first(),
          page.locator('.landing__shelf .book-card').last(),
        ].map((locator) => locator.boundingBox()),
      )

    await cta.focus()

    const before = await boxes()
    const announced = await liveTexts(page)

    release()
    await expect(page.locator('.landing__continue')).toBeVisible()

    expect(
      await boxes(),
      'the heading, the lead, the way into the catalogue and both shelves stay put',
    ).toEqual(before)
    await expect(cta, 'focus stays where it was').toBeFocused()
    expect(await liveTexts(page), 'no live region changed').toEqual(announced)
    await expect(
      page.locator('.landing__continue').locator('[role="status"], [role="alert"], [aria-live]'),
    ).toHaveCount(0)

    // The request that fetched it asked for four of the books in progress.
    const query = new URL(asked).searchParams

    expect(query.get('finished')).toBe('false')
    expect(query.get('limit')).toBe('4')

    // After both shelves, as the last thing in the column.
    const section = page.locator('.landing > .landing__continue')

    await expect(section.getByRole('heading', { level: 2, name: HEADING })).toBeVisible()
    await expect(section.locator('.book-card')).toHaveCount(1)
    await expect(section.getByRole('heading', { level: 3 })).toHaveText([TITLE])
    await expect(section.getByRole('link', { name: 'Уся моя бібліотека' })).toHaveAttribute(
      'href',
      '/library',
    )
    await expect(page.locator('.landing > :last-child')).toHaveClass(/^landing__continue\b/)
    await expect(
      page.locator('.landing__continue').locator('xpath=preceding-sibling::*[1]'),
    ).toHaveAccessibleName('Нові надходження')
    await expect(
      page.locator('.landing__continue').locator('xpath=preceding-sibling::*[1]'),
    ).toHaveClass(/\blanding__shelf\b/)

    // From a fresh document: the focus above would be where Tab starts from.
    await page.reload()
    await waitForHydration(page)
    await expect(section.locator('.book-card')).toHaveCount(1)

    const stops = await tabStopsInMain(page)

    expect(withoutAction(stops)).toEqual(
      withoutAction([
        'Переглянути каталог',
        'Про проєкт',
        ...(await shelfStops(page)),
        'Уся моя бібліотека',
        TITLE,
        `Продовжити «${TITLE}»: ${LONG_CHAPTER.title}, 10 хвилин`,
      ]),
    )
  })

  test('resumes within 30 seconds of where it stopped, without leaving the page', async ({
    page,
    context,
  }) => {
    await setPosition(context, BOOK, PLACE)
    await page.goto('/')
    await waitForHydration(page)

    const button = page.locator('.landing__continue .continue__button')

    await button.click()

    await expect(page).toHaveURL(/\/$/)
    await expect(button).toHaveAccessibleName(`Пауза «${TITLE}»`)

    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const element = document.querySelector('audio')

            return element === null || element.paused ? -1 : element.currentTime
          }),
        { timeout: 15_000 },
      )
      .toBeGreaterThan(PLACE.offsetSeconds - 30)

    const at = await page.evaluate(() => document.querySelector('audio')!.currentTime)

    expect(Math.abs(at - PLACE.offsetSeconds)).toBeLessThanOrEqual(30)
  })

  test('fits at 320 px wide', async ({ page, context }) => {
    await setPosition(context, BOOK, PLACE)
    await page.setViewportSize({ width: 320, height: 900 })
    await page.goto('/')
    await waitForHydration(page)
    await expect(page.locator('.landing__continue .book-card')).toHaveCount(1)

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'no horizontal scrolling',
    ).toBe(true)

    // The card is narrowest here, and «Зараз звучить» is its longest label.
    await page.locator('.landing__continue .continue__button').click()
    const badge = page.locator('.landing__continue .book-card__availability')
    await expect(badge).toContainText('Зараз звучить')
    expect(
      await badge.evaluate((pill) => pill.scrollWidth <= pill.clientWidth),
      'the label fits its pill',
    ).toBe(true)
    const track = await page.locator('.landing__continue .book-progress__track').boundingBox()
    expect(track?.width ?? 0, 'the progress bar is a bar, not a dot').toBeGreaterThanOrEqual(48)
  })

  test('has no serious violation and no unchecked contrast', async ({ page, context }) => {
    await setPosition(context, BOOK, PLACE)
    await page.goto('/')
    await waitForHydration(page)
    await expect(page.locator('.landing__continue .book-card')).toHaveCount(1)
    await showWholePage(page)

    const { violations, incomplete } = await new AxeBuilder({ page }).analyze()

    expect(
      violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([])
    expect(
      (await uncheckedContrast(page, incomplete)).filter(
        (html) => !html.includes('skip-icon__number'),
      ),
    ).toEqual([])
  })
})
