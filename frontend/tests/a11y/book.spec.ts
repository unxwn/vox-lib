import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { BOOK as REAL_BOOK, COMPILED_BOOK } from './pages'
import {
  clearSparseBooks,
  DRAFT,
  IN_ANOTHER_LANGUAGE,
  seedSparseBooks,
  WITHOUT_CHAPTERS,
  WITHOUT_DESCRIPTION,
} from './sparse-books-fixture'
import { expectListenName, waitForHydration } from './support'

/**
 * One book's page. The journey this covers, catalogue to chapter list, is the
 * whole of SC-001, so what is checked here is the shape a screen reader
 * navigates by: the heading levels, the chapter list and its count, and where
 * focus lands on arrival.
 *
 * These catch violations and regressions. They do not replace the manual pass on
 * VoiceOver and TalkBack recorded in manual-verification.md.
 */

/** A real book: Ukrainian, with a description, a cover and one credit. */
const BOOK = `/books/${REAL_BOOK}`

test.describe('one book', () => {
  /*
    Serial, because the sparse cases below share seeded rows in the database the
    dev server is reading. Under the default parallelism Playwright splits one
    file across workers, each runs beforeAll and afterAll for itself, and one
    worker's cleanup deletes the books another worker is still reading.
  */
  test.describe.configure({ mode: 'serial' })

  // The sparse cases below need books the real catalogue does not contain, and
  // they are seeded once for the file rather than per test.
  test.beforeAll(async () => {
    await seedSparseBooks()
  })

  test.afterAll(async () => {
    await clearSparseBooks()
  })

  test('has no critical or serious accessibility violations', async ({ page }) => {
    await page.goto(BOOK)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const { violations } = await new AxeBuilder({ page }).analyze()
    const blocking = violations.filter(
      (violation) => violation.impact === 'critical' || violation.impact === 'serious',
    )

    expect(
      blocking.map((violation) => `${violation.id}: ${violation.help}`),
      'SC-002 allows no critical or serious violations',
    ).toEqual([])
  })

  test('is titled by the book and sectioned without skipping a heading level', async ({ page }) => {
    await page.goto(BOOK)

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Стратегія і тактика лідерства',
    )

    // A screen reader moves through a page by its headings, so the levels have
    // to describe the real structure: one h1 naming the book, and sections
    // under it at h2. A jump from h1 to h3 reads as a missing section.
    const levels = await page
      .locator('h1, h2, h3, h4, h5, h6')
      .evaluateAll((headings) => headings.map((heading) => Number(heading.tagName.slice(1))))

    expect(levels[0], 'the page starts at h1').toBe(1)
    expect(
      levels.filter((level) => level === 1),
      'exactly one h1',
    ).toHaveLength(1)
    levels.forEach((level, index) => {
      if (index > 0) {
        expect(level - levels[index - 1], 'no heading level is skipped').toBeLessThanOrEqual(1)
      }
    })

    // The title in the hero, then the sections below it in reading order
    // (006 FR-014): the description, the chapters, the details.
    await expect(page.locator('.book-hero').getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText([
      'Про книжку',
      'Розділи',
      'Деталі',
    ])
  })

  test('announces the chapters as a list with its count', async ({ page }) => {
    await page.goto(BOOK)

    // getByRole('list') is the assertion, not a locator convenience: it passes
    // only if the chapters really are a list to assistive technology, which is
    // what gives a screen reader the item count and lets its user jump between
    // items.
    const chapters = page.getByRole('list').filter({ has: page.locator('.chapters__item') })

    await expect(chapters).toBeVisible()
    // Eight: the real chapters arrived with the audio (FR-038) and replaced the
    // single chapter FR-065 seeded in their place.
    await expect(chapters.getByRole('listitem')).toHaveCount(8)

    // The count the page states and the number of items it renders are the same
    // fact, so a reader is never told four and shown three: in the details
    // panel, and in the hero's facts line.
    await expect(page.getByText('Розділів', { exact: true }).locator('..')).toContainText('8')
    await expect(page.locator('.book-hero__facts')).toContainText('8 розділів')
  })

  test('a book with no chapters says so instead of leaving an empty list', async ({ page }) => {
    await page.goto(`/books/${WITHOUT_CHAPTERS}`)

    await expect(page.locator('.chapters__empty')).toBeVisible()
    await expect(
      page.getByRole('list').filter({ has: page.locator('.chapters__item') }),
    ).toHaveCount(0)
  })

  test('a book with no description says so rather than showing a gap', async ({ page }) => {
    await page.goto(`/books/${WITHOUT_DESCRIPTION}`)

    await expect(page.locator('.book__description--absent')).toBeVisible()
  })

  test('focus lands on the book when it is reached from the catalogue', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    await page.getByRole('link', { name: /Стратегія і тактика лідерства/ }).click()
    await expect(page).toHaveURL(new RegExp(`/books/${REAL_BOOK}$`))

    // FR-019 applied to arriving at a book: without this the keyboard is left
    // on a link that no longer exists.
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })

  test('offers a visitor «Слухати» as a disclosure, and plays nothing', async ({ page }) => {
    await page.goto(BOOK)
    await waitForHydration(page)

    const main = page.getByRole('main')
    const listen = main.getByRole('button', { name: 'Слухати' })
    await expectListenName(listen, 'Слухати', 'Стратегія і тактика лідерства')

    // Where 004 said an account was needed: the same control a signed-in
    // person finds, which explains itself when activated (FR-008).
    await expect(listen).toHaveAttribute('aria-expanded', 'false')
    await listen.click()
    await expect(listen).toHaveAttribute('aria-expanded', 'true')
    await expect(
      main.getByText('Щоб слухати, увійдіть або створіть обліковий запис.'),
    ).toBeVisible()
    await expect(main.getByRole('link', { name: 'Створити обліковий запис' })).toHaveAttribute(
      'href',
      '/register',
    )

    // Nothing to listen to and nothing playing: no player, no slider, and no
    // address on the one audio element.
    await expect(page.getByRole('region', { name: 'Програвач' })).toHaveCount(0)
    await expect(main.getByRole('slider')).toHaveCount(0)
    expect(
      await page.evaluate(() => document.querySelector('audio')?.getAttribute('src') ?? null),
    ).toBeNull()
  })

  for (const width of [1440, 390]) {
    test(`«Зберегти» starts the line under the first listening button, at ${width}`, async ({
      page,
    }) => {
      // 020 clarification 7: the first button has a line to itself, because the offer
      // that replaces «Слухати» is far wider and would push «Зберегти» along. So
      // «Зберегти» starts the second line, at the button's own start, and the
      // explanation stays under both.
      await page.setViewportSize({ width, height: 900 })
      await page.goto(BOOK)
      await waitForHydration(page)

      const main = page.getByRole('main')
      const listen = main.getByRole('button', { name: /^Слухати/ })
      const save = main.getByRole('button', { name: 'Зберегти в мою бібліотеку' })

      await listen.click()
      const explanation = main.getByText('Щоб слухати, увійдіть або створіть обліковий запис.')
      await expect(explanation).toBeVisible()

      const [l, s, e] = await Promise.all(
        [listen, save, explanation].map(async (it) => (await it.boundingBox())!),
      )
      expect(s.y).toBeGreaterThanOrEqual(l.y + l.height)
      expect(Math.abs(s.x - l.x)).toBeLessThan(1)
      expect(e.y).toBeGreaterThanOrEqual(l.y + l.height)
    })
  }

  test('a visitor sees the chapters numbered, with no play button (020 FR-008)', async ({
    page,
  }) => {
    await page.goto(BOOK)
    await waitForHydration(page)

    const rows = page.locator('.chapters__item')
    const count = await rows.count()

    expect(count).toBeGreaterThan(1)

    for (let index = 0; index < count; index++) {
      const number = rows.nth(index).locator('.chapters__number')

      await expect(number).toHaveText(String(index + 1))
      await expect(number).toHaveAttribute('aria-hidden', 'true')
    }

    await expect(rows.locator('.chapters__play')).toHaveCount(0)
  })

  test('a book with no recording says so above «Зберегти»', async ({ page }) => {
    await page.goto(`/books/${COMPILED_BOOK}`)
    await waitForHydration(page)

    const main = page.getByRole('main')
    const sentence = await main.getByText('Аудіо для цієї книжки незабаром.').boundingBox()
    const save = await main.getByRole('button', { name: 'Зберегти в мою бібліотеку' }).boundingBox()

    expect(save!.y).toBeGreaterThan(sentence!.y + sentence!.height)
    expect(Math.abs(save!.x - sentence!.x)).toBeLessThan(2)
  })

  test('a book with no recording says so, and offers no way to listen', async ({ page }) => {
    await page.goto(`/books/${COMPILED_BOOK}`)
    await waitForHydration(page)

    const main = page.getByRole('main')

    // FR-007. Not a disabled button either: a disabled control still appears
    // in a screen reader's list of controls and invites a listener to hunt for
    // a way to enable it. Scoped to main, because the banner carries the
    // search form's submit button on every page. The one button is 008's
    // «Зберегти», which a book whose audio is coming can have (008 FR-001):
    // nothing in it plays, and it is never disabled.
    await expect(main.getByText('Аудіо для цієї книжки незабаром.')).toBeVisible()
    await expect(main.getByRole('button')).toHaveCount(1)
    await expect(main.getByRole('button')).toHaveAccessibleName('Зберегти в мою бібліотеку')
    await expect(main.getByRole('button')).toBeEnabled()
    await expect(main.getByRole('slider')).toHaveCount(0)
  })

  test('declares the book language on its own content, leaving the interface Ukrainian', async ({
    page,
  }) => {
    await page.goto(`/books/${IN_ANOTHER_LANGUAGE}`)

    // FR-018: the document stays Ukrainian because the furniture around the
    // book is, while the book's own words are marked as English so a screen
    // reader switches voice for them rather than reading English with Ukrainian
    // pronunciation.
    await expect(page.locator('html')).toHaveAttribute('lang', 'uk')
    await expect(page.getByRole('heading', { level: 1 })).toHaveAttribute('lang', 'en')

    // The credited names are the book's words, but a credit's role label,
    // «(упорядник)», is the site's: so the language goes on each name, and the
    // credit around it, where the label sits, stays Ukrainian.
    const credits = page.getByRole('main').locator('.author-link')
    await expect(credits.first()).toBeVisible()

    for (const credit of await credits.all()) {
      await expect(credit.getByRole('link')).toHaveAttribute('lang', 'en')
      expect(
        await credit.evaluate((element) => element.closest('[lang]')?.getAttribute('lang')),
      ).toBe('uk')
    }

    // 017: a book not in Ukrainian says its language, on the facts line and in
    // the details panel; a Ukrainian one says neither.
    await expect(page.locator('.book-hero__facts')).toHaveText(/, англійська$/)
    await expect(
      page.getByRole('complementary', { name: 'Деталі' }).locator('dt', { hasText: /^Мова$/ }),
    ).toHaveCount(1)
  })

  test('an unknown book says what could not be found and offers a way back', async ({ page }) => {
    await page.goto('/books/no-such-book-at-all')

    await expect(page.getByRole('heading', { level: 1 })).toContainText('не знайдено')
    await expect(page.getByRole('link', { name: /Повернутися до каталогу/ })).toBeVisible()
  })

  test('an unpublished book is not reachable at its own address', async ({ page }) => {
    await page.goto(`/books/${DRAFT}`)

    await expect(page.getByRole('heading', { level: 1 })).toContainText('не знайдено')
  })

  test('a compiler is credited as one beside their name', async ({ page }) => {
    await page.goto(`/books/${COMPILED_BOOK}`)

    // FR-066, as visible text rather than only in the response: an author needs
    // no label because it is what a reader assumes; a compiler does, because
    // assuming it there would be wrong.
    const credits = page.getByRole('main').locator('.book__authors')

    await expect(credits).toContainText('упорядник')
    await expect(credits.getByRole('link')).toHaveAttribute('href', /\/authors\//)
  })
})
