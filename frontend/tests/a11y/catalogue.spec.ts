import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { clearPagingCatalogue, seedPagingCatalogue } from './paging-fixture'
import { BOOK } from './pages'
import { onBuiltSite, waitForHydration } from './support'

/**
 * The catalogue, checked the way it is actually used. Principle I is not
 * satisfied by markup that looks right: focus movement and live region
 * announcements only behave correctly in a real browser, so these run in one.
 *
 * The catalogue now lives at /books rather than at the root, which is the front
 * door. And it holds four books, so everything about paging is checked against
 * the fixture in paging-fixture.ts instead — four books against a page size of
 * twenty would leave those assertions passing by having no subject.
 */

/** The accessible name of the element the keyboard is currently on. */
async function focused(page: Page) {
  return page.evaluate(() => {
    const element = document.activeElement
    if (element === null || element === document.body) {
      return null
    }
    return {
      tag: element.tagName.toLowerCase(),
      text: (element.textContent ?? '').trim(),
      href: element.getAttribute('href'),
    }
  })
}

test.describe('the catalogue list', () => {
  test('has no critical or serious accessibility violations', async ({ page }) => {
    await page.goto('/books')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const { violations } = await new AxeBuilder({ page }).analyze()
    const blocking = violations.filter(
      (violation) => violation.impact === 'critical' || violation.impact === 'serious',
    )

    expect(
      blocking.map((violation) => `${violation.id}: ${violation.help}`),
      'SC-022 allows no critical or serious violations',
    ).toEqual([])
  })

  test('every book on the page is reachable by keyboard, with no trap', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const bookLinks = page.locator('.book-card__title a')
    const bookCount = await bookLinks.count()
    expect(bookCount, 'the catalogue lists its books').toBeGreaterThan(0)

    const expected = await bookLinks.evaluateAll((links) =>
      links.map((link) => link.getAttribute('href')),
    )

    // Tab from the top and record where focus lands. The bound is generous but
    // finite: a focus trap shows up as never reaching the last book rather than
    // as a hang.
    await page.evaluate(() => document.body.focus())
    const reached = new Set<string>()
    const missingOutline: string[] = []

    for (let step = 0; step < 200 && reached.size < bookCount; step++) {
      await page.keyboard.press('Tab')
      const current = await focused(page)

      if (current?.href != null && expected.includes(current.href)) {
        reached.add(current.href)

        // SC-024 asks for a visible focus indicator, not merely a focusable
        // element. 006 FR-008 moves it from the title to the whole card, so it
        // is the card's outline that has to be drawn, in a visible colour.
        const card = await page.evaluate(() => {
          const element = document.activeElement?.closest('.book-card')
          if (element == null) {
            return null
          }
          const styles = getComputedStyle(element)
          return {
            width: styles.outlineWidth,
            style: styles.outlineStyle,
            colour: styles.outlineColor,
          }
        })

        if (
          card === null ||
          card.style === 'none' ||
          card.width === '0px' ||
          card.colour === 'rgba(0, 0, 0, 0)'
        ) {
          missingOutline.push(current.href)
        }
      }
    }

    expect([...reached].sort(), 'every book is reachable by keyboard alone').toEqual(
      [...expected].filter((href): href is string => href !== null).sort(),
    )
    expect(missingOutline, 'every focused card shows a focus indicator around it').toEqual([])
  })

  test('each card is two tab stops, its title and its badge', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const cards = page.locator('.book-card')
    const cardCount = await cards.count()
    expect(cardCount, 'the catalogue lists its books').toBeGreaterThan(0)

    // SC-002, as amended on 2026-12-08 when the availability badge became a
    // button: the stops between the header and the pagination are the books and
    // their badges and nothing else. Starting from the page heading skips the
    // trail, which sits above the heading and is not part of the list; from
    // there every Tab has to land on a card's title and then its badge, and the
    // one after the last card has to leave the grid.
    await expect(page.locator('button.book-card__button')).toHaveCount(cardCount)
    await page.getByRole('heading', { level: 1 }).focus()

    const visited: number[] = []

    for (let step = 0; step <= cardCount * 2; step++) {
      await page.keyboard.press('Tab')
      visited.push(
        await page.evaluate(() => {
          const card = document.activeElement?.closest('.book-card')
          return card == null ? -1 : [...document.querySelectorAll('.book-card')].indexOf(card)
        }),
      )
    }

    expect(visited, 'a title and a badge per card, in order, then out of the grid').toEqual([
      ...Array.from({ length: cardCount }, (_, index) => [index, index]).flat(),
      -1,
    ])
  })

  test('every card shows its title, credits, running time and availability', async ({ page }) => {
    await page.goto('/books')

    const cards = page.locator('.book-card')
    expect(await cards.count()).toBeGreaterThan(0)

    for (const card of await cards.all()) {
      const href = await card.locator('.book-card__title a').getAttribute('href')

      // FR-004: the title is the link and names it.
      await expect(card.getByRole('link')).toHaveCount(1)
      await expect(card.getByRole('link')).toHaveAccessibleName(
        (await card.locator('.book-card__title').textContent()) ?? '',
      )

      // FR-005: the credits are text, never a second link inside the first.
      await expect(card.locator('.book-card__authors')).not.toBeEmpty()
      await expect(card.locator('.book-card__authors a')).toHaveCount(0)

      // 011 FR-027: under the title only the running time remains.
      await expect(card.locator('.book-card__meta')).toHaveText(/^\d+ (год|хв)/)
      await expect(card.locator('.book-card__meta')).not.toContainText(/слухати|незабаром/)

      // FR-006 and 011 FR-027: exactly one label, in words, and the right one,
      // on the cover. Only BOOK has a recording in the development catalogue.
      await expect(card.locator('.book-card__availability')).toHaveCount(1)
      const listen = card.getByText('Можна слухати', { exact: true })
      const soon = card.getByText('Аудіо незабаром', { exact: true })

      if (href === `/books/${BOOK}`) {
        await expect(listen).toBeVisible()
        await expect(soon).toHaveCount(0)
      } else {
        await expect(soon).toBeVisible()
        await expect(listen).toHaveCount(0)
      }
    }
  })

  // SC-006: the label's corner is the same distance from its cover's corner on
  // every card, at every width, whatever the cover looks like, and the label
  // lies inside the cover.
  for (const width of [1440, 390]) {
    test(`every availability label sits at the same offset from its cover's corner at ${width} pixels`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/books')
      await waitForHydration(page)

      const offsets = await page.locator('.book-card').evaluateAll((cards) =>
        cards.map((card) => {
          const cover = card.querySelector('.cover-frame')!.getBoundingClientRect()
          const label = card.querySelector('.book-card__availability')!.getBoundingClientRect()

          return {
            left: Math.round((label.left - cover.left) * 10) / 10,
            top: Math.round((label.top - cover.top) * 10) / 10,
            inside: label.right <= cover.right && label.bottom <= cover.bottom,
          }
        }),
      )

      expect(offsets.length).toBeGreaterThan(1)
      expect(new Set(offsets.map((offset) => `${offset.left} ${offset.top}`)).size).toBe(1)
      expect(offsets.every((offset) => offset.inside)).toBe(true)
      // The label sits inside the corner, not on it.
      expect(offsets[0].left).toBeGreaterThan(0)
      expect(offsets[0].top).toBeGreaterThan(0)
    })
  }

  test('a click on the credits opens the book, not the author', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const card = page.locator('.book-card').filter({
      has: page.locator(`a[href="/books/${BOOK}"]`),
    })

    // FR-004 and acceptance scenario 5: anywhere on the card, the names included.
    // A real pointer at the names, not a locator click: Playwright would refuse,
    // correctly, because what is under the pointer there is the stretched link
    // and not the names, which is the behaviour being tested.
    const credits = card.locator('.book-card__authors')
    await credits.scrollIntoViewIfNeeded()
    const names = await credits.boundingBox()
    expect(names).not.toBeNull()
    await page.mouse.click(names!.x + names!.width / 2, names!.y + names!.height / 2)

    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}$`))
  })

  test('every cover frame in a row is the same size, at 2:3', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/books')

    const frames = await page.locator('.book-card .cover-frame').evaluateAll((elements) =>
      elements.map((element) => {
        const box = element.getBoundingClientRect()
        return { top: Math.round(box.top), width: box.width, height: box.height }
      }),
    )

    expect(frames.length).toBeGreaterThan(1)

    // SC-003, whatever the covers' own proportions: the four real ones run
    // from 0.640 to 0.753 wide against tall.
    const rows = new Map<number, typeof frames>()
    for (const frame of frames) {
      rows.set(frame.top, [...(rows.get(frame.top) ?? []), frame])
    }

    for (const row of rows.values()) {
      for (const frame of row) {
        expect(Math.abs(frame.width - row[0].width)).toBeLessThan(0.5)
        expect(Math.abs(frame.height - row[0].height)).toBeLessThan(0.5)
        expect(frame.height / frame.width).toBeCloseTo(1.5, 1)
      }
    }
  })

  test('there are no filter chips and no visible count above the grid', async ({ page }) => {
    await page.goto('/books')
    await expect(page.locator('.book-card').first()).toBeVisible()

    // FR-007. The canvas has no chips; nothing in the catalogue's body is a
    // control other than the cards (their badges) and the pages.
    await expect(
      page
        .locator('main')
        .locator(
          'button:not(.book-card__button), input, select, [role="checkbox"], [aria-pressed]',
        ),
    ).toHaveCount(0)

    // The count is still announced (004 FR-014), so the status region is there,
    // but it is not drawn.
    const status = page.locator('main').getByRole('status')
    await expect(status).toHaveText(/Сторінка 1 з/)
    const box = await status.boundingBox()
    expect(box === null || (box.width <= 1 && box.height <= 1), 'the count is not shown').toBe(true)
  })

  test('pagination appears only when there is a second page', async ({ page }) => {
    await page.goto('/books')

    // Read from the page itself rather than assumed, because the paging spec
    // below seeds a second page while other files run beside it.
    const status = await page.locator('main').getByRole('status').textContent()
    const pageCount = Number(/Сторінка \d+ з (\d+)/.exec(status ?? '')?.[1])
    const pagination = page.getByRole('navigation', { name: 'Сторінки каталогу' })

    if (pageCount === 1) {
      await expect(pagination).toHaveCount(0)
    } else {
      await expect(pagination).toBeVisible()
    }
  })

  test('a compiler is labelled as one, and an author is not', async ({ page }) => {
    await page.goto('/books')

    // FR-066. A name beside a book is read as its author unless something says
    // otherwise, so labelling that would add noise to every book; leaving a
    // compiler unlabelled states something untrue about who wrote it.
    await expect(page.getByText('упорядник').first()).toBeVisible()
    await expect(page.getByText('(автор)')).toHaveCount(0)
  })

  test('the document declares Ukrainian', async ({ page }) => {
    await page.goto('/books')

    await expect(page.locator('html')).toHaveAttribute('lang', 'uk')
  })
})

/**
 * These share one seeded catalogue and run in order, because they all read the
 * same rows and the fixture writes to the database the dev server is serving.
 */
test.describe('paging the catalogue', () => {
  test.describe.configure({ mode: 'serial' })
  test.skip(
    onBuiltSite,
    'The first catalogue page is fixed at build time, so seeded books never reach it; paging is proved on the dev server.',
  )

  let totalBooks = 0

  test.beforeAll(async () => {
    totalBooks = await seedPagingCatalogue()
  })

  test.afterAll(async () => {
    await clearPagingCatalogue()
  })

  test('the first page says where the visitor is', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const status = page.getByRole('status').filter({ hasText: 'Сторінка' })

    await expect(status).toHaveText(/Сторінка 1 з 2/)
    await expect(status).toHaveText(new RegExp(String(totalBooks)))
  })

  test('focus moves to the results heading when the page changes', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    await page.getByRole('link', { name: 'Наступна' }).click()
    await expect(page).toHaveURL(/\/books\/page\/2$/)

    // FR-019. Without this, following a pagination link leaves focus on a link
    // that no longer exists and a screen reader user restarts from the page
    // furniture, several stops from the books they asked for.
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })

  test('the new position and result count are announced politely', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const status = page.getByRole('status').filter({ hasText: 'Сторінка' })
    await expect(status).toHaveText(/Сторінка 1 з 2/)

    await page.getByRole('link', { name: 'Наступна' }).click()

    // A polite region, so it is read at the next pause rather than cutting in.
    await expect(status).toHaveText(/Сторінка 2 з 2/)
    await expect(status).toHaveText(new RegExp(String(totalBooks)))
  })

  test('the pagination is a named landmark whose links carry real addresses', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const pagination = page.getByRole('navigation', { name: 'Сторінки каталогу' })
    await expect(pagination).toBeVisible()

    const hrefs = await pagination
      .locator('a')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')))

    expect(hrefs.length).toBeGreaterThan(0)
    expect(hrefs.every((href) => href !== null && href !== '#')).toBe(true)

    // FR-030: the first page has one address, and it is not /books/page/1.
    expect(hrefs).not.toContain('/books/page/1')
  })
})
