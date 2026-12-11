import AxeBuilder from '@axe-core/playwright'
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
  type Request,
} from '@playwright/test'
import { elapsedInWords } from '../../src/player/timeInWords'
import { BOOK } from './pages'
import { pressSignOut, signIn, signedInAddress } from './session-fixture'
import { clearSingleChapterBook, seedSingleChapterBook } from './single-chapter-fixture'
import { collapsePlayer, expectListenName, waitForHydration } from './support'

/**
 * User Story 3: continue where you stopped, on any device. Against the real
 * stack: the player saves to the API, and the book page reads it back.
 *
 * "Two devices" are two browser contexts holding the same session, which is
 * what two browsers signed in to one account look like to the API.
 *
 * Serial, with one account for the file, because signing in goes through a
 * mailbox and is slow. Every test that depends on a saved position writes the
 * one it needs first, with the time of writing, so the order of the tests does
 * not matter: a later report always wins over whatever an earlier test left
 * (FR-024), and a report from a page an earlier test closed is older still.
 */

const STATE = 'test-results/listening-position-state.json'
const BOOK_PATH = `/books/${BOOK}`
/** BOOK's title, which every listening button's name ends with. */
const TITLE = 'Стратегія і тактика лідерства'
const POSITION_PATH = `/api/account/listening-positions/${BOOK}`
const POSITION = /\/api\/account\/listening-positions\//
const QUEUE = 'voxlib.pendingPositions'

/** The real book's chapters and their running times, as the catalogue gives them. */
const INTRODUCTION = { position: 1, title: 'Вступ', seconds: 1660 }
const LONG_CHAPTER = { position: 2, title: 'Частина 1, розділ 1' }
const LAST_CHAPTER = { position: 8, title: 'Частина 2, розділ 4' }

type Position = {
  chapterPosition: number
  offsetSeconds: number
  finished: boolean
  updatedAt: string
}

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

/** The area's first button, one element in every state. */
function listenButton(page: Page) {
  return page.getByRole('main').locator('.listen__button')
}

function startAgainButton(page: Page) {
  return page
    .getByRole('main')
    .getByRole('button', { name: `Слухати з початку «${TITLE}»`, exact: true })
}

function announcements(page: Page) {
  return page.locator('body > [role="status"]')
}

async function audio(page: Page) {
  return page.evaluate(() => {
    const element = document.querySelector('audio')

    return element === null
      ? null
      : { paused: element.paused, currentTime: element.currentTime, duration: element.duration }
  })
}

async function expectPlaying(page: Page) {
  await expect.poll(async () => (await audio(page))?.paused, { timeout: 10_000 }).toBe(false)
  await expect
    .poll(async () => (await audio(page))?.currentTime ?? 0, { timeout: 10_000 })
    .toBeGreaterThan(0)
}

/** Moves the element to `seconds`, the way the position slider does, and lets it play on. */
async function seekTo(page: Page, seconds: number) {
  await expect
    .poll(async () => (await audio(page))?.duration ?? NaN, { timeout: 10_000 })
    .toBeGreaterThan(0)
  await page.evaluate((to) => {
    document.querySelector('audio')!.currentTime = to
  }, seconds)
  await expect
    .poll(async () => (await audio(page))?.currentTime ?? 0, { timeout: 10_000 })
    .toBeGreaterThan(seconds + 1)
}

/** The position the API holds for this account, or null. */
async function saved(request: APIRequestContext): Promise<Position | null> {
  const response = await request.get(POSITION_PATH)

  return response.status() === 200 ? ((await response.json()) as Position) : null
}

/** Writes a position through the API, as of now, so it wins over anything saved before. */
async function save(context: BrowserContext, position: Omit<Position, 'updatedAt'>): Promise<void> {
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

function isSave(request: Request): boolean {
  return POSITION.test(request.url()) && request.method() === 'PUT'
}

/** The next save the page makes, once the API has answered it. */
async function nextSave(page: Page): Promise<Position> {
  const response = await page.waitForResponse((candidate) => isSave(candidate.request()))

  expect(response.status(), 'the API accepts the save').toBe(204)

  return reported(response.request())
}

function reported(request: Request): Position {
  return request.postDataJSON() as Position
}

async function signedInContext(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({ storageState: STATE })
}

test.describe('continuing where you stopped', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()

    await signIn(page)

    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test('a book never started offers only «Слухати»', async ({ page }) => {
    // The account is new, so nothing has been saved for it yet.
    const answers: number[] = []
    page.on('response', (response) => {
      if (POSITION.test(response.url())) {
        answers.push(response.status())
      }
    })

    await openBook(page)

    expect(answers).toEqual([404])
    await expectListenName(listenButton(page), 'Слухати', TITLE)
    await expect(startAgainButton(page)).toHaveCount(0)
  })

  test('the place reached in one browser is offered in another, and accepting starts there', async ({
    browser,
  }) => {
    const first = await signedInContext(browser)
    const second = await signedInContext(browser)

    try {
      // Device A listens from a point well into the introduction and pauses.
      const a = await first.newPage()
      await openBook(a)
      await listenButton(a).click()
      await expectPlaying(a)
      await seekTo(a, 600)

      const paused = nextSave(a)
      await player(a).getByRole('button', { name: 'Пауза' }).click()
      expect(await paused).toMatchObject({
        chapterPosition: INTRODUCTION.position,
        finished: false,
      })

      const stoppedAt = (await audio(a))!.currentTime

      // SC-008: device B is offered the same chapter, within 30 seconds.
      const position = await saved(second.request)
      expect(position?.chapterPosition).toBe(INTRODUCTION.position)
      expect(Math.abs(position!.offsetSeconds - stoppedAt)).toBeLessThanOrEqual(30)

      const b = await second.newPage()
      await openBook(b)

      const button = listenButton(b)
      await expectListenName(
        button,
        `Продовжити: ${INTRODUCTION.title}, ${elapsedInWords(position!.offsetSeconds)}`,
        TITLE,
      )
      await expect(startAgainButton(b)).toBeVisible()
      await expectListenName(startAgainButton(b), 'Слухати з початку', TITLE)

      // P3 scenario 9: the offer appeared and nothing moved the keyboard.
      expect(await b.evaluate(() => document.activeElement === document.body)).toBe(true)

      // Accepting it from the keyboard keeps focus on the same element, which
      // now pauses what it started.
      await button.focus()
      await b.keyboard.press('Enter')
      await expectListenName(button, 'Пауза', TITLE)
      // 014 FR-006 supersedes 005's rule here: the full player opens with
      // focus on its heading, and closing it gives focus back to the button.
      await expect(b.locator('.player__heading')).toBeFocused()
      await collapsePlayer(b)
      await expect(button).toBeFocused()
      await expect(startAgainButton(b)).toHaveCount(0)

      await expectPlaying(b)
      await expect(player(b)).toContainText(INTRODUCTION.title)
      const startedAt = (await audio(b))!.currentTime
      expect(startedAt).toBeGreaterThanOrEqual(position!.offsetSeconds)
      expect(Math.abs(startedAt - stoppedAt)).toBeLessThanOrEqual(30)
    } finally {
      await first.close()
      await second.close()
    }
  })

  test('the most recent listening wins when the first browser comes back', async ({ browser }) => {
    const first = await signedInContext(browser)
    const second = await signedInContext(browser)

    try {
      // A stops early in the introduction, and keeps its page open.
      const a = await first.newPage()
      await openBook(a)
      await listenButton(a).click()
      await expectPlaying(a)
      await seekTo(a, 300)
      const pausedA = nextSave(a)
      await player(a).getByRole('button', { name: 'Пауза' }).click()
      await pausedA

      // B then listens further, later.
      const b = await second.newPage()
      await openBook(b)
      await expect(listenButton(b)).toHaveAccessibleName(/^Продовжити: Вступ, 5 хвилин/)
      await listenButton(b).click()
      await expectPlaying(b)
      await seekTo(b, 1200)
      const pausedB = nextSave(b)
      await player(b).getByRole('button', { name: 'Пауза' }).click()
      const stoppedAt = (await pausedB).offsetSeconds
      expect((await saved(first.request))?.offsetSeconds).toBe(stoppedAt)

      // A comes back to the book. Leaving the old page reports nothing: its
      // position has not changed since it was saved, and sending it again as
      // new would undo B's (FR-024).
      const late: Position[] = []
      a.on('request', (request) => {
        if (isSave(request)) {
          late.push(reported(request))
        }
      })

      await openBook(a)
      await expectListenName(
        listenButton(a),
        `Продовжити: ${INTRODUCTION.title}, ${elapsedInWords(stoppedAt)}`,
        TITLE,
      )
      expect(late).toEqual([])
      expect((await saved(first.request))?.offsetSeconds).toBe(stoppedAt)
    } finally {
      await first.close()
      await second.close()
    }
  })

  test('saves every 15 seconds while playing', async ({ page }) => {
    await page.clock.install()
    await openBook(page)

    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${LONG_CHAPTER.title}` })
      .click()
    await expectPlaying(page)
    await seekTo(page, 100)

    // Nothing pauses and nothing changes chapter here, so only the timer can
    // make this save.
    const periodic = page.waitForRequest(
      (request) => isSave(request) && reported(request).offsetSeconds >= 100,
    )
    await page.clock.runFor(15_000)

    expect(reported(await periodic)).toMatchObject({
      chapterPosition: LONG_CHAPTER.position,
      finished: false,
    })
  })

  test('closing the page mid-play leaves a point within 30 seconds of where it stopped', async ({
    browser,
  }) => {
    const context = await signedInContext(browser)

    try {
      const page = await context.newPage()
      await openBook(page)
      await page
        .getByRole('main')
        .getByRole('button', { name: `Слухати розділ ${LONG_CHAPTER.title}` })
        .click()
      await expectPlaying(page)
      await seekTo(page, 3000)

      const last = (await audio(page))!.currentTime
      await page.close({ runBeforeUnload: true })

      // SC-009.
      await expect
        .poll(async () => (await saved(context.request))?.offsetSeconds ?? 0, { timeout: 10_000 })
        .toBeGreaterThanOrEqual(Math.floor(last) - 30)

      const position = await saved(context.request)
      expect(position?.chapterPosition).toBe(LONG_CHAPTER.position)
      expect(position!.offsetSeconds).toBeLessThanOrEqual(last + 5)
    } finally {
      await context.close()
    }
  })

  test('a position reached offline is kept and saved when the connection returns', async ({
    page,
    context,
  }) => {
    await openBook(page)
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${LONG_CHAPTER.title}` })
      .click()
    await expectPlaying(page)
    await seekTo(page, 2000)

    await context.setOffline(true)
    await expect(announcements(page)).toHaveText('Зв’язок втрачено. Відтворення зупинено.')

    // The save the pause made could not be sent, so it is queued on the device.
    await expect
      .poll(() =>
        page.evaluate(
          (key) =>
            (
              JSON.parse(localStorage.getItem(key) ?? 'null') as {
                entries: (Position & { bookSlug: string })[]
              } | null
            )?.entries ?? [],
          QUEUE,
        ),
      )
      .toEqual([
        expect.objectContaining({
          bookSlug: BOOK,
          chapterPosition: LONG_CHAPTER.position,
          finished: false,
        }),
      ])

    const queued = await page.evaluate(
      (key) => (JSON.parse(localStorage.getItem(key)!) as { entries: Position[] }).entries[0],
      QUEUE,
    )
    expect(queued.offsetSeconds).toBeGreaterThanOrEqual(2000)
    expect((await saved(context.request))?.offsetSeconds).not.toBe(queued.offsetSeconds)

    // FR-023: back online, the queued position is sent and leaves the queue.
    await context.setOffline(false)

    await expect
      .poll(async () => (await saved(context.request))?.offsetSeconds, { timeout: 10_000 })
      .toBe(queued.offsetSeconds)
    await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), QUEUE)).toBeNull()
  })

  test('a finished book is offered again from the beginning', async ({ page }) => {
    await openBook(page)
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${LAST_CHAPTER.title}` })
      .click()
    await expectPlaying(page)
    await page.evaluate(() => {
      const element = document.querySelector('audio')!
      element.currentTime = element.duration - 2
    })

    await expect(announcements(page)).toHaveText('Книжку завершено.', { timeout: 15_000 })
    await expect
      .poll(async () => (await saved(page.request))?.finished, { timeout: 10_000 })
      .toBe(true)

    // FR-026.
    await openBook(page)
    await expectListenName(listenButton(page), 'Слухати знову з початку', TITLE)
    await expect(startAgainButton(page)).toHaveCount(0)

    // Starting again makes it unfinished, from the first chapter.
    const again = page.waitForRequest(isSave)
    await listenButton(page).click()
    expect(reported(await again)).toMatchObject({
      chapterPosition: INTRODUCTION.position,
      offsetSeconds: 0,
      finished: false,
    })
    await expectPlaying(page)
    await expect(player(page)).toContainText(INTRODUCTION.title)
  })

  test('the listen area on a finished book still loaded starts it again from the beginning', async ({
    page,
  }) => {
    await openBook(page)
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${LAST_CHAPTER.title}` })
      .click()
    await expectPlaying(page)
    // The chapter's play control opened the full player (014 FR-006); the page
    // behind it is inert, so it is folded before the page is used.
    await collapsePlayer(page)
    await page.evaluate(() => {
      const element = document.querySelector('audio')!
      element.currentTime = element.duration - 2
    })

    await expect(announcements(page)).toHaveText('Книжку завершено.', { timeout: 15_000 })
    await expect(player(page).getByText('Книжку завершено.', { exact: true })).toBeVisible()
    await expect
      .poll(async () => (await saved(page.request))?.finished, { timeout: 10_000 })
      .toBe(true)

    // The same element, renamed for what it now does (FR-026, FR-040).
    const button = listenButton(page)
    await expectListenName(button, 'Слухати знову з початку', TITLE)

    const again = page.waitForRequest(isSave)
    await button.focus()
    await page.keyboard.press('Enter')

    expect(reported(await again)).toMatchObject({
      chapterPosition: INTRODUCTION.position,
      offsetSeconds: 0,
      finished: false,
    })
    await expectPlaying(page)
    expect((await audio(page))!.currentTime).toBeLessThan(5)
    // 014 FR-006: the full player takes focus, and gives it back on closing.
    await expect(page.locator('.player__heading')).toBeFocused()
    await collapsePlayer(page)
    await expect(button).toBeFocused()
    await expectListenName(button, 'Пауза', TITLE)
    await expect(player(page)).toContainText(INTRODUCTION.title)
    await expect(player(page).getByText('Книжку завершено.')).toHaveCount(0)
    await expect
      .poll(async () => (await saved(page.request))?.chapterPosition, { timeout: 10_000 })
      .toBe(INTRODUCTION.position)
    expect((await saved(page.request))?.finished).toBe(false)
  })

  test('a saved point past the end of the recording starts the chapter from its beginning', async ({
    page,
    context,
  }) => {
    await save(context, {
      chapterPosition: INTRODUCTION.position,
      offsetSeconds: INTRODUCTION.seconds + 3600,
      finished: false,
    })

    await openBook(page)
    await expect(listenButton(page)).toHaveAccessibleName(/^Продовжити: Вступ, 1 година/)
    await listenButton(page).click()

    await expectPlaying(page)
    // The view the press opens lists every chapter, so look at the bar (014 FR-006).
    await collapsePlayer(page)
    await expect(player(page)).toContainText(INTRODUCTION.title)
    await expect(player(page)).not.toContainText(LONG_CHAPTER.title)
    expect((await audio(page))!.currentTime).toBeLessThan(30)
  })

  test('the offer appears without taking focus from the heading', async ({ page, context }) => {
    await save(context, {
      chapterPosition: LONG_CHAPTER.position,
      offsetSeconds: 754,
      finished: false,
    })

    await page.goto('/books')
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    // A link followed inside the site, which focuses the book's heading.
    const read = page.waitForResponse(
      (response) => POSITION.test(response.url()) && response.request().method() === 'GET',
    )
    await page.evaluate(
      (to) =>
        (
          window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
        ).__reactRouterDataRouter.navigate(to),
      BOOK_PATH,
    )
    await read

    await expectListenName(
      listenButton(page),
      'Продовжити: Частина 1, розділ 1, 12 хвилин 34 секунди',
      TITLE,
    )
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()

    // In reading order: the offer, «Зберегти», then the other choice (005 FR-025 as
    // 020 clarification 7 amended it: «Слухати з початку» comes last, where its
    // arrival moves nothing).
    for (let step = 0; step < 10; step++) {
      if (await listenButton(page).evaluate((element) => element === document.activeElement)) {
        break
      }

      await page.keyboard.press('Tab')
    }

    await expect(listenButton(page)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('button', { name: 'Зберегти в мою бібліотеку' })).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(startAgainButton(page)).toBeFocused()
  })

  test('starting from the beginning hands focus to «Пауза», never to the body', async ({
    page,
    context,
  }) => {
    await save(context, {
      chapterPosition: LONG_CHAPTER.position,
      offsetSeconds: 754,
      finished: false,
    })

    await openBook(page)
    await expect(startAgainButton(page)).toBeVisible()

    const fromStart = page.waitForRequest(isSave)
    await startAgainButton(page).focus()
    await page.keyboard.press('Enter')

    await expect(startAgainButton(page)).toHaveCount(0)
    // The press opens the full player, which takes focus (014 FR-006); folding it gives focus
    // back to «Пауза», never to the body.
    await collapsePlayer(page)
    await expect(listenButton(page)).toBeFocused()
    await expectListenName(listenButton(page), 'Пауза', TITLE)

    expect(reported(await fromStart)).toMatchObject({
      chapterPosition: INTRODUCTION.position,
      offsetSeconds: 0,
      finished: false,
    })
    await expectPlaying(page)
    await expect(player(page)).toContainText(INTRODUCTION.title)
  })

  test('«Слухати» pressed before the saved position arrives waits for it and continues there', async ({
    page,
    context,
  }) => {
    await save(context, {
      chapterPosition: LONG_CHAPTER.position,
      offsetSeconds: 754,
      finished: false,
    })

    // The read is held back until after the press, so the button still says
    // «Слухати» when it is pressed.
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route(POSITION, async (route) => {
      if (route.request().method() === 'GET') {
        await held
      }

      await route.fallback()
    })

    const saves: Position[] = []
    page.on('request', (request) => {
      if (isSave(request)) {
        saves.push(reported(request))
      }
    })

    const asked = page.waitForRequest(
      (request) => POSITION.test(request.url()) && request.method() === 'GET',
    )
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
    await asked

    await expectListenName(listenButton(page), 'Слухати', TITLE)
    await listenButton(page).click()
    await page.waitForTimeout(500)
    release()

    await expectPlaying(page)
    await expect(player(page)).toContainText(LONG_CHAPTER.title)
    await expect
      .poll(async () => (await audio(page))?.currentTime ?? 0, { timeout: 10_000 })
      .toBeGreaterThanOrEqual(754)

    // Nothing started the book over, so nothing reported that it had.
    expect(saves.filter((position) => position.chapterPosition === INTRODUCTION.position)).toEqual(
      [],
    )
    expect(await saved(context.request)).toMatchObject({
      chapterPosition: LONG_CHAPTER.position,
      offsetSeconds: 754,
    })
  })

  test('with the saved position unreadable, «Слухати» plays from the start and saves nothing over it', async ({
    page,
    context,
  }) => {
    await save(context, {
      chapterPosition: LONG_CHAPTER.position,
      offsetSeconds: 754,
      finished: false,
    })

    await page.route(POSITION, (route) =>
      route.request().method() === 'GET' ? route.fulfill({ status: 503 }) : route.fallback(),
    )

    const saves: Position[] = []
    page.on('request', (request) => {
      if (isSave(request)) {
        saves.push(reported(request))
      }
    })

    await openBook(page)
    await expectListenName(listenButton(page), 'Слухати', TITLE)
    await listenButton(page).click()

    await expectPlaying(page)
    await expect(player(page)).toContainText(INTRODUCTION.title)
    await page.waitForTimeout(1_000)

    expect(saves).toEqual([])
    expect(await saved(context.request)).toMatchObject({
      chapterPosition: LONG_CHAPTER.position,
      offsetSeconds: 754,
    })
  })

  test('a save about a book the API does not have leaves the queue', async ({ page }) => {
    await openBook(page)
    const account = await signedInAddress(page)

    // As if the book had been unlisted since this report was queued.
    await page.route(POSITION, (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({ status: 404, json: { title: 'No such book' } })
        : route.fallback(),
    )
    await page.evaluate(
      ([key, entry]) => localStorage.setItem(key, JSON.stringify({ version: 1, entries: [entry] })),
      [
        QUEUE,
        {
          account,
          bookSlug: BOOK,
          chapterPosition: LONG_CHAPTER.position,
          offsetSeconds: 30,
          finished: false,
          updatedAt: new Date().toISOString(),
        },
      ] as const,
    )

    const refused = page.waitForResponse(
      (response) => isSave(response.request()) && response.status() === 404,
    )
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await refused

    // Sending it again could never succeed, so it is not kept to be sent again.
    await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), QUEUE)).toBeNull()
  })

  test('starting another book saves the place reached in the one it replaces', async ({
    page,
    context,
  }) => {
    const other = await seedSingleChapterBook()

    try {
      await openBook(page)
      await page
        .getByRole('main')
        .getByRole('button', { name: `Слухати розділ ${LONG_CHAPTER.title}` })
        .click()
      await expectPlaying(page)
      await seekTo(page, 1500)

      // No pause and no timer: only the switch can save this.
      const left = page.waitForRequest(
        (request) => isSave(request) && request.url().endsWith(`/listening-positions/${BOOK}`),
        { timeout: 10_000 },
      )

      await page.evaluate(
        (to) =>
          (
            window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
          ).__reactRouterDataRouter.navigate(to),
        `/books/${other.slug}`,
      )
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(other.title)
      await listenButton(page).click()

      const report = reported(await left)
      expect(report).toMatchObject({ chapterPosition: LONG_CHAPTER.position, finished: false })
      expect(report.offsetSeconds).toBeGreaterThanOrEqual(1500)

      await expect(player(page)).toContainText(other.title)
      await expect
        .poll(async () => (await saved(context.request))?.offsetSeconds, { timeout: 10_000 })
        .toBe(report.offsetSeconds)
    } finally {
      await clearSingleChapterBook(other)
    }
  })

  test('has no critical or serious violations with the offer shown', async ({ page, context }) => {
    await save(context, {
      chapterPosition: LONG_CHAPTER.position,
      offsetSeconds: 754,
      finished: false,
    })

    await openBook(page)
    await expect(startAgainButton(page)).toBeVisible()

    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(
      violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([])

    // Both buttons are measured, not skipped (CLAUDE.md, axe and background-image).
    const { incomplete } = await new AxeBuilder({ page })
      .include('.listen')
      .withRules(['color-contrast'])
      .analyze()
    expect(incomplete.map((result) => result.id)).toEqual([])
  })

  // Last, because signing out ends the session this file shares.
  test('signing out saves the position first', async ({ page }) => {
    await openBook(page)
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${LONG_CHAPTER.title}` })
      .click()
    await expectPlaying(page)
    await seekTo(page, 4000)

    // Every answer, in the order they arrive.
    const answers: { what: string; status: number; position?: Position }[] = []
    page.on('response', (response) => {
      const request = response.request()

      if (isSave(request)) {
        answers.push({ what: 'save', status: response.status(), position: reported(request) })
      } else if (/\/api\/account\/session$/.test(request.url()) && request.method() === 'DELETE') {
        answers.push({ what: 'sign-out', status: response.status() })
      }
    })

    await pressSignOut(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()
    await expect(player(page)).toHaveCount(0)

    // The save answered before the session ended, from where playback stopped.
    const signOut = answers.findIndex((answer) => answer.what === 'sign-out')
    expect(signOut).toBeGreaterThan(0)
    const last = answers[signOut - 1]
    expect(last).toMatchObject({
      what: 'save',
      status: 204,
      position: { chapterPosition: LONG_CHAPTER.position, finished: false },
    })
    expect(last.position!.offsetSeconds).toBeGreaterThanOrEqual(4000)
  })
})

test.describe('signing out before a save is answered', () => {
  test('leaves nothing of the account queued on the device', async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })

    try {
      const page = await context.newPage()
      await signIn(page)
      await openBook(page)
      await page
        .getByRole('main')
        .getByRole('button', { name: `Слухати розділ ${LONG_CHAPTER.title}` })
        .click()
      await expectPlaying(page)
      await collapsePlayer(page)
      await seekTo(page, 500)

      // The save signing out makes is answered only after signing out has
      // stopped waiting for it, and then with a failure worth sending again.
      await page.route(POSITION, async (route) => {
        if (route.request().method() !== 'PUT') {
          await route.fallback()
          return
        }

        await new Promise((resolve) => setTimeout(resolve, 3_000))
        await route.fulfill({ status: 503 })
      })
      const answered = page.waitForResponse((response) => isSave(response.request()), {
        timeout: 10_000,
      })

      await pressSignOut(page)
      await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()
      await expect(player(page)).toHaveCount(0)

      expect((await answered).status()).toBe(503)
      await page.waitForTimeout(500)

      // Nothing of theirs, their address included, waits to be sent later.
      expect(await page.evaluate((key) => localStorage.getItem(key), QUEUE)).toBeNull()
    } finally {
      await context.close()
    }
  })
})

test.describe('an anonymous visitor', () => {
  test('causes no read and no write of a position (P3 scenario 8)', async ({ page }) => {
    const touched: string[] = []
    page.on('request', (request) => {
      if (POSITION.test(request.url())) {
        touched.push(`${request.method()} ${request.url()}`)
      }
    })

    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()
    await expectListenName(listenButton(page), 'Слухати', TITLE)
    await expect(startAgainButton(page)).toHaveCount(0)

    await listenButton(page).click()
    await expect(listenButton(page)).toHaveAttribute('aria-expanded', 'true')

    // Leaving the page is a save trigger for somebody signed in.
    await page.goto('/books')
    await waitForHydration(page)

    expect(touched).toEqual([])
    expect(await page.evaluate((key) => localStorage.getItem(key), QUEUE)).toBeNull()
  })
})
