import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { BOOK, uncheckedContrast } from './pages'
import { signIn } from './session-fixture'
import { clearSingleChapterBook, seedSingleChapterBook } from './single-chapter-fixture'
import { collapsePlayer, expandPlayer, heardText, waitForHydration } from './support'

/**
 * 016: chapters named by their titles. US1 is every text that used to say
 * «розділ 3» (the history, the way back and its announcement, the counter, the
 * one-chapter book's texts); US2 is the chapter lists without a number column.
 *
 * Serial, with one signed-in session for the file, so its history starts empty
 * and each test adds to what the one before left.
 */

const STATE = 'test-results/chapter-titles-state.json'
const SECOND = 'Частина 1, розділ 2'
const NUMBERED = /(^|[^,] )розділ \d/

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function audioState(page: Page) {
  return page.evaluate(() => {
    const audio = document.querySelector('audio')!

    return { paused: audio.paused, time: audio.currentTime, duration: audio.duration }
  })
}

async function openBook(page: Page, path = `/books/${BOOK}`) {
  await page.goto(path)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
}

async function startChapter(page: Page, title: string, path?: string) {
  await openBook(page, path)
  await page
    .getByRole('main')
    .getByRole('button', { name: `Слухати розділ ${title}` })
    .click()
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 10_000 }).toBe(false)
  await collapsePlayer(page)
}

async function listenFor(page: Page, seconds: number) {
  const from = (await audioState(page)).time

  await expect
    .poll(async () => (await audioState(page)).time, { timeout: seconds * 1000 + 15_000 })
    .toBeGreaterThan(from + seconds)
}

async function pause(page: Page) {
  await player(page).getByRole('button', { name: 'Пауза' }).first().click()
  await expect.poll(async () => (await audioState(page)).paused).toBe(true)
}

/**
 * What closing the tab does: the page says it is going, and the pause it held
 * back for two minutes (it can be undone in that time) is recorded and sent.
 */
async function flushHistory(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('voxlib.pendingHistory')), {
      timeout: 8_000,
    })
    .toBeNull()
}

async function openHistory(page: Page) {
  await expandPlayer(page)
  await player(page).getByRole('tab', { name: 'Історія' }).click()
  await expect(player(page).getByRole('tab', { name: 'Історія' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
}

function historyPanel(page: Page) {
  return player(page).getByRole('tabpanel', { name: 'Історія' })
}

/** Starts recording what the polite region says; the returned function reads it back. */
async function recordAnnouncements(page: Page) {
  await page.evaluate(() => {
    const region = document.querySelector('body > [role="status"]')!
    const said: string[] = []

    ;(window as unknown as { __said: string[] }).__said = said
    new MutationObserver(() => {
      const text = region.textContent ?? ''

      if (text !== '') {
        said.push(text)
      }
    }).observe(region, { childList: true, characterData: true, subtree: true })
  })

  return () => page.evaluate(() => (window as unknown as { __said: string[] }).__said.slice())
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined })

  await signIn(await context.newPage())
  await context.storageState({ path: STATE })
  await context.close()
})

test.use({ storageState: STATE, viewport: { width: 1440, height: 900 } })

test.describe('chapters named by their titles', () => {
  test('a segment and its pause name the chapter by title', async ({ page }) => {
    await startChapter(page, SECOND)
    await listenFor(page, 7)
    await pause(page)
    await flushHistory(page)
    await openHistory(page)

    const entries = historyPanel(page).locator('.history-entry')
    const segment = entries.filter({ hasText: 'Слухали' }).first()
    const pauseEntry = entries.filter({ hasText: 'Пауза' }).first()
    const what = segment.locator('.history-entry__what')

    await expect(what).toBeVisible()
    expect(await heardText(what)).toMatch(/^Слухали: Частина 1, розділ 2, 0:\d\d до 0:\d\d$/)
    expect(await heardText(pauseEntry.locator('.history-entry__what'))).toMatch(
      /^Пауза: Частина 1, розділ 2, 0:\d\d$/,
    )
    await expect(what.locator('[aria-hidden="true"]').first()).toHaveText('·')
    await expect(what.locator('[lang]')).toHaveText([SECOND])
    await expect(
      segment.getByRole('button', { name: /^Слухати звідси: Частина 1, розділ 2, 0:\d\d$/ }),
    ).toBeVisible()

    const text = (await historyPanel(page).textContent()) ?? ''

    expect(text.replace(/\s+/g, ' ')).not.toMatch(NUMBERED)
  })

  test('the counter under the slider is a bare count', async ({ page }) => {
    await startChapter(page, SECOND)
    await expandPlayer(page)

    const times = player(page).locator('.player__times')

    await expect(times.locator('> span').nth(1)).toHaveText('3 з 8')
    await expect(times).toHaveAttribute('aria-hidden', 'true')
  })

  test('the way back names the chapter by title, and is said that way', async ({ page }) => {
    await startChapter(page, SECOND)
    await listenFor(page, 2)
    const said = await recordAnnouncements(page)

    await expandPlayer(page)
    await player(page).getByRole('tab', { name: 'Розділи' }).click()
    await player(page).getByRole('button', { name: 'Вступ', exact: true }).click()

    const wayBack = player(page).getByRole('button', { name: /^Повернутися до / })

    await expect(wayBack).toBeVisible()
    await expect(wayBack).toHaveAccessibleName(/^Повернутися до 0:\d\d, Частина 1, розділ 2$/)
    expect(await heardText(wayBack)).toMatch(/^Повернутися до 0:\d\d, Частина 1, розділ 2$/)
    // Only the title is in the book's language; the time stays in the page's.
    await expect(wayBack.locator('[lang]')).toHaveText(SECOND)
    await expect(wayBack.locator('[aria-hidden="true"]').filter({ hasText: '·' })).toHaveCount(1)
    await expect
      .poll(async () => await said())
      .toContainEqual(
        expect.stringMatching(
          /^Розділ: Вступ\. Можна повернутися до 0:\d\d, Частина 1, розділ 2\.$/,
        ),
      )
  })

  test('a book of one chapter names no chapter', async ({ page }) => {
    const book = await seedSingleChapterBook()

    try {
      const path = `/books/${book.slug}`

      await openBook(page, path)
      await page.getByRole('main').locator('.listen__button').click()
      await expect
        .poll(async () => (await audioState(page)).paused, { timeout: 10_000 })
        .toBe(false)
      await listenFor(page, 7)
      await pause(page)
      await flushHistory(page)
      await openHistory(page)

      const entry = historyPanel(page)
        .locator('.history-entry')
        .filter({ hasText: 'Слухали' })
        .first()
      const what = entry.locator('.history-entry__what')

      await expect(what).toBeVisible()
      const heard = await heardText(what)

      expect(heard).toMatch(/^Слухали: 0:\d\d до 0:\d\d$/)
      expect(heard).not.toContain(book.chapterTitle)
      await expect(entry.getByRole('button', { name: /^Слухати звідси: 0:\d\d$/ })).toBeVisible()
      await expect(player(page).locator('.player__times > span').nth(1)).toHaveText('')

      await collapsePlayer(page)
      await page.reload()
      await waitForHydration(page)
      await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()

      const listen = page.getByRole('main').locator('.listen__button')

      await expect(listen).toHaveAccessibleName(/^Продовжити: /)
      expect(await listen.getAttribute('aria-label')).not.toContain(book.chapterTitle)

      await listen.click()
      await expect
        .poll(async () => (await audioState(page)).paused, { timeout: 10_000 })
        .toBe(false)
      await expandPlayer(page)
      await player(page).getByRole('button', { name: 'Закрити книжку' }).click()
      await expect(page.locator('.toast__title')).toHaveText(
        /^Книжку закрито\. Місце збережено: 0:\d\d\.$/,
      )
    } finally {
      await clearSingleChapterBook(book)
    }
  })

  test('a gone chapter is named as gone, with nothing to play', async ({ page }) => {
    const now = new Date().toISOString()

    await page.route(`**/api/account/listening-history/${BOOK}`, async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback()
        return
      }

      const response = await route.fetch()
      const json = (await response.json()) as { items: unknown[] }

      json.items.unshift({
        id: 'gone-016',
        kind: 'pause',
        cause: null,
        from: null,
        to: { chapterPosition: 99, offsetSeconds: 354 },
        occurredAt: now,
        endedAt: now,
        durationSeconds: null,
        revision: 0,
        deviceId: 'elsewhere-016',
      })
      await route.fulfill({ response, json })
    })

    await startChapter(page, SECOND)
    await openHistory(page)

    const entry = historyPanel(page)
      .locator('.history-entry')
      .filter({ hasText: 'розділ, якого вже немає' })

    await expect(entry).toHaveCount(1)
    expect(await heardText(entry.locator('.history-entry__what'))).toBe(
      'Пауза: розділ, якого вже немає, 5:54',
    )
    await expect(entry.getByRole('button', { name: /^Слухати звідси/ })).toHaveCount(0)
    // A read still in flight when the test ends would otherwise fail it.
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  })

  test('passes axe with the new texts', async ({ page }) => {
    await startChapter(page, SECOND)
    await openHistory(page)

    const { violations, incomplete } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze()

    expect(violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])
    // The skip buttons' numbers are SVG text, which axe never measures (CLAUDE.md).
    expect(
      (await uncheckedContrast(page, incomplete)).filter(
        (html) => !html.includes('skip-icon__number'),
      ),
    ).toEqual([])
  })
})

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
] as const

test.describe('chapter lists without a number column', () => {
  for (const viewport of VIEWPORTS) {
    test(`the book page's list has no number column at ${viewport.width} pixels`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport)
      await openBook(page)

      await expect(page.locator('.chapters__number')).toHaveCount(0)

      const items = page.locator('.chapters__item')

      await expect(items).toHaveCount(8)

      const numeric = await items.evaluateAll(
        (rows) =>
          rows.filter((row) =>
            [...row.children].some((child) => /^\d+$/.test((child.textContent ?? '').trim())),
          ).length,
      )

      expect(numeric).toBe(0)
      await expect(
        page.getByRole('main').getByRole('list').filter({ has: items.first() }),
      ).toHaveRole('list')
      await expect(
        page
          .getByRole('main')
          .getByRole('list')
          .filter({ has: items.first() })
          .getByRole('listitem'),
      ).toHaveCount(8)

      const clipped = await page
        .locator('.chapters__title')
        .evaluateAll(
          (titles) =>
            titles.filter(
              (title) =>
                title.scrollWidth > title.clientWidth ||
                getComputedStyle(title).textOverflow === 'ellipsis',
            ).length,
        )

      expect(clipped).toBe(0)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'no sideways scroll',
      ).toBe(true)
    })

    test(`the player's list has no number column at ${viewport.width} pixels`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await startChapter(page, SECOND)
      await expandPlayer(page)
      await player(page).getByRole('tab', { name: 'Розділи' }).click()

      await expect(page.locator('.player__chapter-number')).toHaveCount(0)

      const buttons = player(page).locator('.player__chapter-button')

      await expect(buttons).toHaveCount(8)

      const shapes = await buttons.evaluateAll((all) =>
        all.map((button) => [...button.children].map((child) => child.className)),
      )

      for (const classes of shapes) {
        expect(classes).toEqual(['player__chapter-title', 'player__chapter-duration'])
      }

      const current = player(page).locator('.player__chapter-button[aria-current="true"]')
      const other = player(page).locator('.player__chapter-button:not([aria-current])').first()

      await expect(current).toHaveAccessibleName(SECOND)

      const edge = (locator: Locator) =>
        locator.evaluate((element) => getComputedStyle(element).borderTopColor)

      expect(await edge(current)).not.toBe(await edge(other))
    })
  }

  test('a long title wraps in the list and in the expanded heading', async ({ page }) => {
    const long =
      'Дуже довга назва розділу, яка має переноситися на кілька рядків і не обрізатися ніде на сторінці'

    await page.setViewportSize({ width: 390, height: 844 })
    await openBook(page)

    const wrapped = await page
      .locator('.chapters__title')
      .first()
      .evaluate((title, text) => {
        const oneLine = title.getBoundingClientRect().height

        title.textContent = text

        // A flex item is a block, so its rects are one box: count lines by height.
        return {
          lines: title.getBoundingClientRect().height / oneLine,
          fits: title.scrollWidth <= title.clientWidth,
        }
      }, long)

    expect(wrapped.lines).toBeGreaterThan(1.5)
    expect(wrapped.fits).toBe(true)

    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${SECOND}` })
      .click()
    await expandPlayer(page)

    const heading = await page.locator('.player__heading').evaluate((element, text) => {
      element.textContent = text

      const lineHeight = parseFloat(getComputedStyle(element).lineHeight)

      return {
        lines: element.getBoundingClientRect().height / lineHeight,
        fits: element.scrollWidth <= element.clientWidth,
      }
    }, long)

    expect(heading.lines).toBeGreaterThan(1.5)
    expect(heading.fits).toBe(true)
  })

  test('the lists pass axe at 390 pixels', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openBook(page)

    const analyse = async () => {
      const { violations, incomplete } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()

      expect(violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])
      // The skip buttons' numbers are SVG text, which axe never measures (CLAUDE.md).
      expect(
        (await uncheckedContrast(page, incomplete)).filter(
          (html) => !html.includes('skip-icon__number'),
        ),
      ).toEqual([])
    }

    await analyse()
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${SECOND}` })
      .click()
    await expandPlayer(page)
    await player(page).getByRole('tab', { name: 'Розділи' }).click()
    // The press on the tab goes to «Список» (022), with the list scrolled to the playing chapter
    // as it was; axe cannot measure the first row, which is then scrolled out under the head.
    await player(page)
      .locator('.player__chapters [role="tabpanel"]:not([hidden])')
      .evaluate((panel) => {
        panel.scrollTop = 0
      })
    await analyse()
  })
})
