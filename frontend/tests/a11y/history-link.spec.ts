import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { BOOK, uncheckedContrast } from './pages'
import { signIn } from './session-fixture'
import { collapsePlayer, expandPlayer, waitForHydration, collapseButton } from './support'

/**
 * 016 US3: a history entry leads to its chapter on the book page. The entry is
 * a link (a stretched one, with «Слухати звідси» lifted above it), the address
 * names the chapter with a fragment, and arriving marks and focuses the row.
 *
 * Serial, with one signed-in session for the file. Its first step listens to
 * «Частина 1, розділ 2» for a few seconds, which leaves a segment entry whose
 * play place is in position 3.
 */

const STATE = 'test-results/history-link-state.json'
const QUEUE = 'voxlib.pendingHistory'
const POSITIONS = 'voxlib.pendingPositions'
const SECOND = 'Частина 1, розділ 2'
const ROW = '#chapter-3'
const ENTRY = /^Слухали: Частина 1, розділ 2, 0:00 до 0:\d\d$/
const PAUSE_ENTRY = /^Пауза: Частина 1, розділ 2, 0:\d\d$/
const PLAY_FROM = /^Слухати звідси: Частина 1, розділ 2, 0:\d\d$/
const BOOK_PATH = `/books/${BOOK}`

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function audioState(page: Page) {
  return page.evaluate(() => {
    const audio = document.querySelector('audio')!

    return { paused: audio.paused, time: audio.currentTime }
  })
}

async function openBook(page: Page, path = BOOK_PATH) {
  await page.goto(path)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
}

/** Starts a chapter from its row; the press opens the full player, so it is folded again. */
async function startChapter(page: Page, title: string) {
  await openBook(page)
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

async function openHistory(page: Page) {
  await expandPlayer(page)
  await player(page).getByRole('tab', { name: 'Історія' }).click()
  await expect(player(page).getByRole('tab', { name: 'Історія' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
}

function entryLink(scope: Locator | Page) {
  return scope.getByRole('link', { name: ENTRY }).first()
}

function section(page: Page) {
  return page.getByRole('region', { name: 'Історія прослуховування' })
}

/** The page's own «Історія прослуховування», scrolled to. */
async function sectionLink(page: Page) {
  const link = entryLink(section(page))

  await link.scrollIntoViewIfNeeded()

  return link
}

async function toHome(page: Page) {
  await page.evaluate(() =>
    (
      window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
    ).__reactRouterDataRouter.navigate('/'),
  )
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
}

async function flush(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))

  for (const key of [QUEUE, POSITIONS]) {
    await expect
      .poll(() => page.evaluate((queue) => localStorage.getItem(queue), key), { timeout: 8_000 })
      .toBeNull()
  }
}

/** Where focus and the mark are after following an entry (FR-014, FR-018, FR-019). */
async function expectArrived(page: Page) {
  await expect(page).toHaveURL(new RegExp(`/books/${BOOK}#chapter-3$`))
  await expect(page.locator(ROW)).toHaveClass(/chapters__item--arrived/)
  await expect(page.locator(ROW)).toBeFocused()
  await expect(page.locator('.chapters__item--arrived')).toHaveCount(1)

  const row = await page.locator(ROW).boundingBox()
  const bar = await page.locator('section[aria-label="Програвач"] .player__bar').boundingBox()
  const height = await page.evaluate(() => window.innerHeight)

  expect(row, 'the row is on the page').not.toBeNull()
  expect(row!.y).toBeGreaterThanOrEqual(0)
  expect(row!.y + row!.height).toBeLessThanOrEqual(Math.min(height, bar?.y ?? height))

  await expect(
    player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true }),
  ).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('#main')).not.toHaveAttribute('inert', /.*/)
}

test.describe.configure({ mode: 'serial' })

test.describe('a history entry leads to its chapter', () => {
  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()

    await signIn(page)
    await startChapter(page, SECOND)
    await listenFor(page, 7)
    await pause(page)
    await flush(page)
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE, viewport: { width: 1440, height: 900 } })

  async function playerLoadedAway(page: Page) {
    await startChapter(page, SECOND)
    await toHome(page)
    await expandPlayer(page)
    await player(page).getByRole('tab', { name: 'Історія' }).click()
  }

  test('from the full player on another page, the entry folds it and opens the chapter', async ({
    page,
  }) => {
    await playerLoadedAway(page)
    await entryLink(player(page)).click()
    await expectArrived(page)
  })

  test('the same by keyboard', async ({ page }) => {
    await playerLoadedAway(page)
    await entryLink(player(page)).focus()
    await page.keyboard.press('Enter')
    await expectArrived(page)
  })

  test('from the full player on the book page itself', async ({ page }) => {
    await startChapter(page, SECOND)
    await openHistory(page)
    await page.evaluate(() => {
      ;(window as unknown as { __marker: number }).__marker = 1
    })
    await entryLink(player(page)).click()
    await expectArrived(page)
    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1)
  })

  test('from the book page’s own history section, without touching playback', async ({ page }) => {
    await startChapter(page, SECOND)
    await page.evaluate(() => {
      ;(window as unknown as { __marker: number }).__marker = 1
    })
    const before = (await audioState(page)).time
    const link = await sectionLink(page)

    await link.click()
    await expectArrived(page)

    expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1)
    await expect(section(page)).toBeAttached()
    expect((await audioState(page)).paused).toBe(false)
    await expect(player(page).locator('.player__bar')).toContainText(SECOND)
    expect((await audioState(page)).time).toBeGreaterThanOrEqual(before)
  })

  test('a second entry of the same chapter arrives as well, though the address does not change', async ({
    page,
  }) => {
    await startChapter(page, SECOND)
    await (await sectionLink(page)).click()
    await expectArrived(page)

    // Same address, so React Router makes this a replace; the row must still take focus.
    const other = section(page).getByRole('link', { name: PAUSE_ENTRY }).first()

    await other.scrollIntoViewIfNeeded()
    await other.click()
    await expect(page.locator(ROW)).toBeFocused()
    await expectArrived(page)

    // And the same entry again, after focus has gone elsewhere.
    await page.getByRole('heading', { level: 1 }).focus()
    await (await sectionLink(page)).click()
    await expectArrived(page)
  })

  test('the player’s list arrives too, with the page already at the address', async ({ page }) => {
    await startChapter(page, SECOND)
    await (await sectionLink(page)).click()
    await expectArrived(page)
    await openHistory(page)
    await entryLink(player(page)).click()
    await expectArrived(page)
  })

  test('«Слухати звідси» still plays from the place and does not navigate', async ({ page }) => {
    await openBook(page)

    const entry = section(page)
      .locator('.history-entry')
      .filter({ has: page.getByRole('link', { name: ENTRY }) })
    const button = entry.first().getByRole('button', { name: PLAY_FROM })

    await button.scrollIntoViewIfNeeded()

    const box = (await button.boundingBox())!
    const topmost = await page.evaluate(
      ([x, y]) => {
        const hit = document.elementFromPoint(x, y)

        return hit?.closest('.history-entry__play') != null
      },
      [box.x + box.width / 2, box.y + box.height / 2],
    )

    expect(topmost, 'the button is above the stretched link').toBe(true)
    await button.click()
    await expect.poll(async () => (await audioState(page)).paused, { timeout: 10_000 }).toBe(false)
    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}$`))
    await expect(page.locator('.chapters__item--arrived')).toHaveCount(0)
  })

  test('the card answers the pointer, except over «Слухати звідси»', async ({ page }) => {
    await openBook(page)

    const entry = section(page)
      .locator('.history-entry')
      .filter({ has: page.getByRole('link', { name: ENTRY }) })
      .first()
    const link = entry.locator('.history-entry__link')
    const underline = () => link.evaluate((element) => getComputedStyle(element).textDecorationLine)
    const fill = () => entry.evaluate((element) => getComputedStyle(element).backgroundColor)
    // The tokens' own values, resolved through a probe, so a palette change breaks nothing here.
    const resolved = (token: string) =>
      entry.evaluate((element, name) => {
        const probe = document.createElement('span')

        probe.style.backgroundColor = `var(${name})`
        element.append(probe)

        const colour = getComputedStyle(probe).backgroundColor

        probe.remove()
        return colour
      }, token)

    await entry.scrollIntoViewIfNeeded()
    // Raised like a selected row, and never underlined (019 FR-018).
    await link.hover()
    await expect.poll(fill).toBe(await resolved('--surface-raised'))
    expect(await underline()).toBe('none')
    await entry.getByRole('button', { name: PLAY_FROM }).hover()
    await expect.poll(fill).toBe(await resolved('--surface-sunk'))
    expect(await underline()).toBe('none')
  })

  test('the whole card is the link', async ({ page }) => {
    await startChapter(page, SECOND)
    await openHistory(page)

    // The details line is under the link's stretched ::after, which belongs to
    // the link and not to the line, so the pointer is put there by coordinates.
    const when = await player(page)
      .locator('.history-entry')
      .filter({ has: page.getByRole('link', { name: ENTRY }) })
      .first()
      .locator('.history-entry__when')
      .boundingBox()

    await page.mouse.click(when!.x + 4, when!.y + when!.height / 2)
    await expectArrived(page)
  })

  test('a modified click leaves the player as it was', async ({ page, context }) => {
    await playerLoadedAway(page)

    const opened = context.waitForEvent('page')

    await entryLink(player(page)).click({ modifiers: ['ControlOrMeta'] })

    const other = await opened

    expect(other.url()).toMatch(/#chapter-3$/)
    await expect(collapseButton(page)).toBeVisible()
    await other.close()
  })

  test('opening the address directly highlights the row', async ({ page }) => {
    await page.goto(`${BOOK_PATH}#chapter-3`)
    await waitForHydration(page)
    await expect(page.locator(ROW)).toHaveClass(/chapters__item--arrived/)
    await expect(page.locator(ROW)).toBeInViewport()
  })

  test('without scripts the address still opens at the row', async ({ browser }) => {
    const context = await browser.newContext({ storageState: STATE, javaScriptEnabled: false })
    const page = await context.newPage()

    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`${BOOK_PATH}#chapter-3`)

    const box = await page.locator(ROW).boundingBox()

    expect(box).not.toBeNull()
    expect(box!.y).toBeGreaterThanOrEqual(0)
    expect(box!.y).toBeLessThan(900)
    await expect(page.locator('.chapters__item--arrived')).toHaveCount(0)
    await context.close()
  })

  test('a gone chapter leads to the list’s heading', async ({ page }) => {
    const now = new Date().toISOString()

    await page.route(`**/api/account/listening-history/${BOOK}`, async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback()
        return
      }

      const response = await route.fetch()
      const json = (await response.json()) as { items: unknown[] }

      json.items.unshift({
        id: 'gone-016-link',
        kind: 'segment',
        cause: null,
        from: { chapterPosition: 99, offsetSeconds: 0 },
        to: { chapterPosition: 99, offsetSeconds: 354 },
        occurredAt: now,
        endedAt: now,
        durationSeconds: 354,
        revision: 0,
        deviceId: 'elsewhere-016',
      })
      await route.fulfill({ response, json })
    })

    await openBook(page)

    const link = section(page).getByRole('link', {
      name: 'Слухали: розділ, якого вже немає, 0:00 до 5:54',
    })

    await link.scrollIntoViewIfNeeded()
    await expect(link).toHaveAttribute('href', /#chapters$/)
    await link.click()
    await expect(page.locator('#chapters')).toBeFocused()
    await expect(page.locator('.chapters__item--arrived')).toHaveCount(0)
    // A read still in flight when the test ends would otherwise fail it.
    await page.unrouteAll({ behavior: 'ignoreErrors' })
  })

  test('calm without motion: no light, the still bar, and no gliding scroll', async ({ page }) => {
    await startChapter(page, SECOND)

    // The three ways of asking for no motion (019 FR-001, FR-020). Each applies
    // live, and the arrival is made under it.
    const modes = [
      { reducedMotion: 'reduce' },
      { reducedMotion: 'no-preference', forcedColors: 'active' },
      { reducedMotion: 'no-preference', forcedColors: 'none', contrast: 'more' },
    ] as const

    for (const mode of modes) {
      await page.emulateMedia(mode)
      await (await sectionLink(page)).click()
      await expectArrived(page)

      const row = page.locator(ROW)

      expect(
        await row.evaluate(
          (element) =>
            element.getAnimations().filter((animation) => animation.playState === 'running').length,
        ),
      ).toBe(0)
      expect(
        await row.evaluate((element) => getComputedStyle(element).borderInlineStartWidth),
      ).toBe('4px')
      expect(
        await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior),
      ).not.toBe('smooth')
    }
  })

  test('the mark is a shape, survives forced colours, and combines with the playing row', async ({
    page,
  }) => {
    await startChapter(page, SECOND)
    await (await sectionLink(page)).click()
    await expectArrived(page)
    await expect(page.locator(ROW)).toHaveAttribute('aria-current', 'true')

    const style = await page.locator(ROW).evaluate((row) => {
      const probe = document.createElement('span')

      probe.style.color = 'var(--link)'
      document.body.append(probe)

      const link = getComputedStyle(probe).color

      probe.remove()

      const computed = getComputedStyle(row)

      return {
        start: computed.borderInlineStartWidth,
        top: computed.borderTopWidth,
        color: computed.borderInlineStartColor,
        link,
      }
    })

    expect(style.start).toBe('4px')
    expect(style.top).toBe('1px')
    expect(style.color).toBe(style.link)

    await page.emulateMedia({ forcedColors: 'active' })

    const forced = await page.locator(ROW).evaluate((row) => {
      const computed = getComputedStyle(row)

      return {
        width: computed.borderInlineStartWidth,
        style: computed.borderInlineStartStyle,
        color: computed.borderInlineStartColor,
      }
    })

    expect(forced.width).toBe('4px')
    expect(forced.style).toBe('solid')
    expect(forced.color).not.toBe('rgba(0, 0, 0, 0)')
  })

  test('a short window still folds the player', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 400 })
    await playerLoadedAway(page)
    await entryLink(player(page)).click()
    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}#chapter-3$`))
    await expect(
      player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true }),
    ).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator(ROW)).toHaveClass(/chapters__item--arrived/)
  })

  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`the entry and the destination pass axe at ${viewport.width} pixels`, async ({
      page,
    }: {
      page: Page
      context?: BrowserContext
    }) => {
      await page.setViewportSize(viewport)
      await startChapter(page, SECOND)
      await openHistory(page)

      const link = entryLink(player(page))
      const entry = player(page)
        .locator('.history-entry')
        .filter({ has: page.getByRole('link', { name: ENTRY }) })
        .first()

      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)

      const play = entry.getByRole('button', { name: PLAY_FROM })
      const playBox = (await play.boundingBox())!

      expect(playBox.height).toBeGreaterThanOrEqual(44)
      expect(playBox.width).toBeGreaterThanOrEqual(44)

      await link.focus()
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
      await expect(link).toBeFocused()
      expect(await entry.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe(
        'solid',
      )

      const checked = async () => {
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

      // The panel scrolls by itself (018): a day's heading half scrolled out of it cannot be
      // measured by axe (elmPartiallyObscured), so it is measured from the top of the list.
      await page
        .locator('[role="tabpanel"]:not([hidden])')
        .evaluate((panel) => panel.scrollTo({ top: 0 }))
      await checked()
      await link.click()
      await expectArrived(page)
      await checked()
    })
  }
})
