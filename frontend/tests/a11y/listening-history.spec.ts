import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { pressSignOut, signIn } from './session-fixture'
import { waitForHydration, collapsePlayer, heardTexts } from './support'

/**
 * User Story 2 of 012: the history of listening to one book (FR-008 to FR-011,
 * FR-015 to FR-018, research R5 to R7, contracts/ui.md section 2).
 *
 * One fresh account signs in once for the file, so its history starts empty, and
 * the tests run in order on it: each one adds to what the one before left, and
 * looks at the newest entries only, which is where its own actions land. A note
 * at 0:20 of the first chapter gives a jump from a note somewhere to go.
 */

const STATE = 'test-results/listening-history-state.json'
const QUEUE = 'voxlib.pendingHistory'
const FIRST_CHAPTER = 'Вступ'
const SECOND_CHAPTER = 'Частина 1, розділ 1'
const NOTE_AT = 20

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function historyPanel(page: Page) {
  return player(page).getByRole('tabpanel', { name: 'Історія' })
}

function entries(page: Page) {
  return historyPanel(page).locator('.history-entry')
}

/** The sentences of the newest `count` entries, as a person reads them. */
async function newest(page: Page, count: number) {
  const whats = historyPanel(page).locator('.history-entry__what')

  await expect(whats.nth(count - 1)).toBeVisible()

  const texts = (await heardTexts(whats)).slice(0, count)

  // The link's real accessible name, which the browser builds, is the heard text:
  // the hidden comma and «до» must not bring a space of their own (016 R2).
  for (const [at, text] of texts.entries()) {
    await expect(whats.nth(at).getByRole('link')).toHaveAccessibleName(text)
  }

  return texts
}

function audioState(page: Page) {
  return page.evaluate(() => {
    const audio = document.querySelector('audio')!

    return { paused: audio.paused, time: audio.currentTime, duration: audio.duration }
  })
}

async function openBook(page: Page) {
  await page.goto(`/books/${BOOK}`)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
}

async function startChapter(page: Page, chapter: string) {
  await openBook(page)
  await page
    .getByRole('main')
    .getByRole('button', { name: `Слухати розділ ${chapter}` })
    .click()
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 10_000 }).toBe(false)
  // The chapter's play control opens the full player (014 FR-006); these specs start from the bar.
  await collapsePlayer(page)
}

async function playFrom(page: Page, seconds: number) {
  await expect
    .poll(async () => (await audioState(page)).duration, { timeout: 10_000 })
    .toBeGreaterThan(seconds)
  await page.evaluate((at) => {
    document.querySelector('audio')!.currentTime = at
  }, seconds)
  await expect
    .poll(async () => (await audioState(page)).time, { timeout: 10_000 })
    .toBeGreaterThan(seconds)
}

async function expand(page: Page) {
  const toggle = player(page).getByRole('button', { name: 'Розгорнути програвач' })

  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click()
  }

  await expect(player(page).getByRole('slider', { name: 'Позиція в розділі' })).toBeVisible()
}

async function openHistory(page: Page) {
  await expand(page)
  await player(page).getByRole('tab', { name: 'Історія' }).click()
  await expect(player(page).getByRole('tab', { name: 'Історія' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
}

async function pause(page: Page) {
  await player(page).getByRole('button', { name: 'Пауза' }).first().click()
  await expect.poll(async () => (await audioState(page)).paused).toBe(true)
}

async function resume(page: Page) {
  await player(page).getByRole('button', { name: 'Відтворити' }).first().click()
  await expect.poll(async () => (await audioState(page)).paused).toBe(false)
}

type Item = { id: string; kind: string; deviceId: string; endedAt: string }

/** What the server holds for the book, newest first. */
async function stored(context: BrowserContext): Promise<Item[]> {
  const response = await context.request.get(`/api/account/listening-history/${BOOK}`)

  expect(response.status()).toBe(200)

  return ((await response.json()) as { items: Item[] }).items
}

async function storedCount(context: BrowserContext) {
  return (await stored(context)).length
}

async function antiforgeryHeader(context: BrowserContext) {
  await context.request.get('/api/account/antiforgery-token')
  const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')

  return { 'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? '') }
}

/** Plays for `seconds` of real time. */
async function listenFor(page: Page, seconds: number) {
  const from = (await audioState(page)).time

  await expect
    .poll(async () => (await audioState(page)).time, { timeout: seconds * 1000 + 15_000 })
    .toBeGreaterThan(from + seconds)
}

async function seriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .include('section[aria-label="Програвач"]')
    .analyze()
  // The contrast of the tab itself, which axe has to be able to read: the skip
  // buttons' numbers are SVG text it never measures (CLAUDE.md), so they are out.
  const { violations: tooLow, incomplete } = await new AxeBuilder({ page })
    .include('[role="tabpanel"]:not([hidden])')
    .withRules(['color-contrast'])
    .analyze()

  return {
    serious: [
      ...violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.help}`),
      ...tooLow.map((violation) => `${violation.id}: ${violation.help}`),
    ],
    contrast: incomplete.flatMap((result) => result.nodes.map((node) => node.html.slice(0, 80))),
  }
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined })

  await signIn(await context.newPage())

  const written = await context.request.post(`/api/account/notes/${BOOK}`, {
    headers: await antiforgeryHeader(context),
    data: { chapterPosition: 1, offsetSeconds: NOTE_AT, text: 'Місце для переходу' },
  })

  expect(written.status()).toBe(201)

  await context.storageState({ path: STATE })
  await context.close()
})

test.describe('the history, signed in', () => {
  test.use({ storageState: STATE })

  // What a person's closing the tab does: the page says it is going, and what is
  // queued is sent. A context closed without it would take the queue with it
  // and the next test would start from whatever happened to arrive.
  test.afterEach(async ({ page }) => {
    if (page.isClosed()) {
      return
    }

    await page.evaluate(() => window.dispatchEvent(new Event('pagehide'))).catch(() => {})
    await expect
      .poll(() => page.evaluate((key) => localStorage.getItem(key), QUEUE).catch(() => null), {
        timeout: 8_000,
      })
      .toBeNull()
  })

  test('a new account has the tab and its empty state, and nothing to clear', async ({ page }) => {
    await startChapter(page, FIRST_CHAPTER)
    await pause(page)
    await openHistory(page)

    const tablist = player(page).getByRole('tablist', { name: 'Розділи, нотатки та історія' })

    await expect(tablist.getByRole('tab')).toHaveText(['Розділи', 'Нотатки1', 'Історія'])
    await expect(historyPanel(page)).toContainText('Тут з’явиться, як ви слухали цю книжку')
    await expect(entries(page)).toHaveCount(0)

    const { serious, contrast } = await seriousViolations(page)

    expect(serious, 'empty state').toEqual([])
    expect(contrast).toEqual([])
  })

  test('listening, then a pause of more than two minutes, is one segment and one pause', async ({
    page,
    context,
  }) => {
    test.slow()

    const base = await storedCount(context)

    await page.clock.install()
    await startChapter(page, FIRST_CHAPTER)
    await listenFor(page, 7)
    await pause(page)

    // Past the two minutes a pause can be undone in, in steps of at most a minute.
    for (let step = 0; step < 3; step += 1) {
      await page.clock.fastForward('01:00')
    }

    await openHistory(page)

    const [pauseText, listened] = await newest(page, 2)

    expect(pauseText).toMatch(/^Пауза: Вступ, 0:\d\d$/)
    expect(listened).toMatch(/^Слухали: Вступ, 0:00 до 0:\d\d$/)
    await expect(entries(page)).toHaveCount(base + 2)
    await expect(
      historyPanel(page).getByRole('heading', { level: 3, name: 'Сьогодні' }),
    ).toBeVisible()

    // Delivered, once each.
    await expect.poll(() => storedCount(context), { timeout: 15_000 }).toBe(base + 2)
  })

  test('pausing and playing again at once adds no entry', async ({ page, context }) => {
    const base = await storedCount(context)

    await startChapter(page, FIRST_CHAPTER)
    await listenFor(page, 6)
    await pause(page)
    await resume(page)
    await listenFor(page, 2)
    await pause(page)
    await openHistory(page)

    // One new segment, and no pause for the quick one.
    await expect(entries(page)).toHaveCount(base + 1)
    // The pause it ends on is still undoable, so it is not an entry yet.
    expect((await newest(page, 1))[0]).toMatch(/^Слухали: /)
    await expect.poll(() => storedCount(context), { timeout: 15_000 }).toBe(base + 1)
  })

  test('a jump from a note is «Перехід з нотатки», with both places', async ({ page }) => {
    await startChapter(page, SECOND_CHAPTER)
    await playFrom(page, 120)
    await expand(page)
    await player(page)
      .getByRole('tab', { name: /^Нотатки/ })
      .click()
    await player(page)
      .getByRole('button', { name: new RegExp(`^Слухати з 0:${NOTE_AT}, `) })
      .first()
      .click()
    await player(page).getByRole('tab', { name: 'Історія' }).click()

    const [jump] = await newest(page, 1)

    expect(jump).toMatch(/^Перехід з нотатки: Частина 1, розділ 1, 2:\d\d до Вступ, 0:2\d$/)
    // Said by a screen reader as «до», with the arrow itself hidden from it.
    await expect(entries(page).first().locator('.history-entry__arrow')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    await expect(entries(page).first().locator('.visually-hidden')).toHaveText('до')
  })

  test('the sleep timer’s stop is «Таймер сну зупинив», and not also a pause', async ({ page }) => {
    test.slow()

    await page.clock.install()
    await startChapter(page, FIRST_CHAPTER)
    await expand(page)
    await listenFor(page, 6)

    const pill = player(page)
      .getByRole('group', { name: 'Дії програвача' })
      .getByRole('button', { name: /^Таймер сну: / })

    await pill.focus()
    await page.keyboard.press('Enter')

    const sheet = page.getByRole('dialog', { name: 'Таймер сну' })

    await sheet.getByRole('radio', { name: '15 хв', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(sheet).toHaveCount(0)

    for (let step = 0; step < 16; step += 1) {
      await page.clock.runFor(60_000)
    }

    await expect.poll(async () => (await audioState(page)).paused).toBe(true)
    await player(page).getByRole('tab', { name: 'Історія' }).click()

    // The frozen clock ran sixteen minutes ahead of the server's, which caps
    // both times at its own now, so the two tie and their order is the id's.
    // What matters is that these two are the newest, and that no pause is one.
    const [first, second] = (await newest(page, 2)).sort()

    expect(first).toMatch(/^Слухали: Вступ, 0:00 до 0:\d\d$/)
    expect(second).toMatch(/^Таймер сну зупинив: Вступ, \d+:\d\d$/)
  })

  test('an automatic start of the next chapter is «Почався: Частина 1, розділ 1»', async ({
    page,
  }) => {
    test.slow()

    await startChapter(page, FIRST_CHAPTER)
    await expand(page)

    const duration = (await audioState(page)).duration

    await playFrom(page, Math.floor(duration) - 3)
    await expect(player(page).locator('.player__chapter, .player__heading').first()).toHaveText(
      SECOND_CHAPTER,
      { timeout: 15_000 },
    )
    await player(page).getByRole('tab', { name: 'Історія' }).click()

    expect(await newest(page, 2)).toContain('Почався: Частина 1, розділ 1')
  })

  test('«Слухати звідси» moves playback there as a jump, and the way back undoes it', async ({
    page,
  }) => {
    await startChapter(page, SECOND_CHAPTER)
    await playFrom(page, 120)
    await openHistory(page)

    const earlier = entries(page)
      .filter({ has: page.getByRole('link', { name: /^Слухали: Вступ, 0:00 / }) })
      .first()
    const play = earlier.getByRole('button', { name: /^Слухати звідси: Вступ, / })

    await expect(play).toHaveText('Слухати звідси')
    await play.click()

    await expect(player(page).locator('.player__chapter, .player__heading').first()).toHaveText(
      FIRST_CHAPTER,
    )
    await expect(player(page).getByRole('button', { name: /^Повернутися до / })).toBeVisible()
    await expect(play).toBeFocused()
    expect((await newest(page, 1))[0]).toMatch(/^Перехід з історії: Частина 1, розділ 1, /)
  })

  test('a reload keeps every entry, and the server holds each id once', async ({
    page,
    context,
  }) => {
    const items = await stored(context)
    const ids = items.map((item) => item.id)

    expect(ids.length).toBeGreaterThan(5)
    expect(new Set(ids).size).toBe(ids.length)

    await openBook(page)
    await page.getByRole('main').locator('.listen__button').click()
    await expect.poll(async () => (await audioState(page)).paused, { timeout: 10_000 }).toBe(false)
    await pause(page)
    await openHistory(page)

    // Read back from the server: every one of them, and none made up. This
    // context is a new device, so pressing «Продовжити» on a position another
    // one saved is itself an entry (012 research R10).
    await expect(entries(page)).toHaveCount(ids.length + 1)
    expect((await newest(page, 1))[0]).toMatch(/^Продовжили з іншого пристрою: /)
  })

  test('offline, entries appear in the open tab at once, and arrive once each when back', async ({
    page,
    context,
  }) => {
    test.slow()

    await startChapter(page, FIRST_CHAPTER)
    await playFrom(page, 100)
    await openHistory(page)

    await expect(entries(page).first()).toBeVisible()

    const before = await entries(page).count()
    const known = (await stored(context)).map((item) => item.id)

    await context.setOffline(true)

    const slider = player(page).getByRole('slider', { name: 'Позиція в розділі' })

    await slider.fill('400')

    await expect.poll(() => entries(page).count()).toBeGreaterThan(before)
    expect((await newest(page, 1))[0]).toMatch(/^Перехід повзунком: /)

    // Queued on the device, in the shape the delivery sends.
    await expect
      .poll(() =>
        page.evaluate(
          (key) =>
            (JSON.parse(localStorage.getItem(key) ?? 'null') as { entries: unknown[] } | null)
              ?.entries.length ?? 0,
          QUEUE,
        ),
      )
      .toBeGreaterThan(0)

    await context.setOffline(false)

    await expect
      .poll(async () => (await stored(context)).filter((item) => !known.includes(item.id)).length, {
        timeout: 20_000,
      })
      .toBeGreaterThan(0)
    await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), QUEUE)).toBeNull()

    const ids = (await stored(context)).map((item) => item.id)

    expect(new Set(ids).size).toBe(ids.length)
  })

  test('the history tab and its buttons are accessible and at least 44 pixels tall', async ({
    page,
  }) => {
    await startChapter(page, FIRST_CHAPTER)
    await playFrom(page, 30)
    await openHistory(page)

    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 })

      const { serious, contrast } = await seriousViolations(page)

      expect(serious, `with entries, ${width}px`).toEqual([])
      expect(contrast, `contrast, ${width}px`).toEqual([])
    }

    const buttons = historyPanel(page).locator('.history-entry__play')

    await expect(buttons.first()).toBeVisible()

    for (const box of await buttons.evaluateAll((all) =>
      all.map((button) => button.getBoundingClientRect().height),
    )) {
      expect(box).toBeGreaterThanOrEqual(44)
    }
  })
})

test('signing out with entries still queued leaves none of them on the device', async ({
  browser,
}) => {
  test.slow()

  // Its own account in its own context: signing out ends the session on the
  // server, and the saved one belongs to every other test in the file.
  const context = await browser.newContext({ storageState: undefined })
  const page = await context.newPage()

  await signIn(page)
  await startChapter(page, FIRST_CHAPTER)
  await playFrom(page, 100)
  await expand(page)

  // Delivery refused, so what is recorded stays queued.
  await page.route('**/api/account/listening-history/*/events', (route) => route.abort())
  await player(page).getByRole('slider', { name: 'Позиція в розділі' }).fill('400')

  await expect
    .poll(() =>
      page.evaluate(
        (key) =>
          (JSON.parse(localStorage.getItem(key) ?? 'null') as { entries: unknown[] } | null)
            ?.entries.length ?? 0,
        QUEUE,
      ),
    )
    .toBeGreaterThan(0)

  // The expanded view covers the banner; the person closes it to reach the account.
  await player(page).getByRole('button', { name: 'Розгорнути програвач' }).click()
  await pressSignOut(page)

  await expect(player(page)).toHaveCount(0)
  expect(await page.evaluate((key) => localStorage.getItem(key), QUEUE)).toBeNull()

  await context.close()
})
