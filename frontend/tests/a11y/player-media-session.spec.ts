import { expect, test, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { pressSignOut, signIn } from './session-fixture'
import { clearSingleChapterBook, seedSingleChapterBook } from './single-chapter-fixture'
import { expectListenName, waitForHydration, collapsePlayer } from './support'

/**
 * User Story 2 from the lock screen, the system media controls and headphone
 * buttons: the automated half of SC-007 (contracts/player.md section 4,
 * research R15). Those controls reach a page only as Media Session actions, so
 * an init script records every handler the page registers and every position
 * it reports, and the spec invokes each of the seven actions as the platform
 * would and checks it does what the page's own control does. What each
 * platform actually shows is the manual pass in quickstart.md.
 *
 * Serial, with one session for the file, because signing in goes through a
 * mailbox and is slow. Signing out comes last, because it ends that session.
 */

const STATE = 'test-results/player-media-session-state.json'
const BOOK_PATH = `/books/${BOOK}`
/** BOOK's title, which every listening button's name ends with. */
const TITLE = 'Стратегія і тактика лідерства'

const ACTIONS = [
  'play',
  'pause',
  'seekbackward',
  'seekforward',
  'seekto',
  'previoustrack',
  'nexttrack',
] as const

type Recorded = {
  __handlers: Record<string, MediaSessionActionHandler | null>
  __positions: MediaPositionState[]
  __fastSeeks: number[]
  __emptied: number
}

function announcements(page: Page) {
  return page.locator('body > [role="status"]')
}

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function listenButton(page: Page) {
  return page.getByRole('main').locator('.listen__button')
}

async function audio(page: Page) {
  return page.evaluate(() => {
    const element = document.querySelector('audio')!

    return {
      paused: element.paused,
      currentTime: element.currentTime,
      duration: element.duration,
      playbackRate: element.playbackRate,
      hasSource: element.getAttribute('src') !== null,
    }
  })
}

async function expectPlaying(page: Page) {
  await expect.poll(async () => (await audio(page)).paused, { timeout: 10_000 }).toBe(false)
  await expect
    .poll(async () => (await audio(page)).currentTime, { timeout: 10_000 })
    .toBeGreaterThan(0)
}

/** How many chapter starts have emptied the element; see player-controls.spec.ts. */
function chapterStarts(page: Page) {
  return page.evaluate(() => (window as unknown as Recorded).__emptied)
}

async function expectNewChapterPlaying(page: Page, before: number) {
  await expect.poll(() => chapterStarts(page), { timeout: 10_000 }).toBeGreaterThan(before)
  await expectPlaying(page)
}

/** Invokes an action's handler as the platform would, with the details it would pass. */
async function act(page: Page, details: MediaSessionActionDetails) {
  await page.evaluate((given) => {
    const handler = (window as unknown as Recorded).__handlers[given.action]

    if (typeof handler !== 'function') {
      throw new Error(`No handler is registered for ${given.action}.`)
    }

    handler(given)
  }, details)
}

/** Which of the seven actions currently have a handler. */
function registered(page: Page) {
  return page.evaluate(
    (actions) =>
      Object.fromEntries(
        actions.map((action) => [
          action,
          typeof (window as unknown as Recorded).__handlers[action] === 'function',
        ]),
      ),
    [...ACTIONS],
  )
}

function lastPosition(page: Page) {
  return page.evaluate(() => (window as unknown as Recorded).__positions.at(-1))
}

/** Moves the element itself to `seconds` and waits until it plays on from there. */
async function playFrom(page: Page, seconds: number) {
  await expect
    .poll(async () => (await audio(page)).duration, { timeout: 10_000 })
    .toBeGreaterThan(0)
  await page.evaluate((at) => {
    document.querySelector('audio')!.currentTime = at
  }, seconds)
  await expect
    .poll(async () => (await audio(page)).currentTime, { timeout: 10_000 })
    .toBeGreaterThan(seconds)
  await expect.poll(async () => (await audio(page)).paused).toBe(false)
}

async function openBook(page: Page, path = BOOK_PATH) {
  await page.goto(path)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
}

async function startChapter(page: Page, title: string) {
  await openBook(page)
  await page
    .getByRole('main')
    .getByRole('button', { name: `Слухати розділ ${title}` })
    .click()
  await expectPlaying(page)
  await expect(player(page)).toContainText(title)
  // The chapter's play control opens the full player (014 FR-006); these specs start from the bar.
  await collapsePlayer(page)
}

test.describe('the lock screen and media keys, signed in', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const recorded = window as unknown as Recorded
      const session = navigator.mediaSession
      const setActionHandler = session.setActionHandler.bind(session)
      const setPositionState = session.setPositionState.bind(session)

      recorded.__handlers = {}
      recorded.__positions = []
      recorded.__fastSeeks = []
      recorded.__emptied = 0

      session.setActionHandler = (action, handler) => {
        recorded.__handlers[action] = handler
        setActionHandler(action, handler)
      }
      session.setPositionState = (state) => {
        if (state !== undefined) {
          recorded.__positions.push(state)
        }
        setPositionState(state)
      }

      // Chromium has no fastSeek, so the player's fallback to currentTime is
      // the only path it would ever take. One that records its calls proves
      // the player asks for a fast seek when the platform says it may.
      HTMLMediaElement.prototype.fastSeek = function (time: number) {
        recorded.__fastSeeks.push(time)
        this.currentTime = time
      }

      document.addEventListener('emptied', () => recorded.__emptied++, { capture: true })
    })
  })

  test('describes the chapter, the authors, the book and the cover', async ({ page }) => {
    await startChapter(page, 'Частина 1, розділ 1')

    const cover = (
      (await (await page.request.get(`/api/books/${BOOK}`)).json()) as {
        cover: { sources: { url: string; width: number }[] }
      }
    ).cover.sources

    const metadata = await page.evaluate(() => {
      const current = navigator.mediaSession.metadata!

      return {
        title: current.title,
        artist: current.artist,
        album: current.album,
        // `sizes` read back as "" when none was given, the dictionary's
        // default, so an empty one is how its absence shows here.
        artwork: current.artwork.map(({ src, sizes, type }) => ({ src, sizes, type })),
      }
    })

    expect(metadata).toEqual({
      title: 'Частина 1, розділ 1',
      artist: 'Джоко Віллінк',
      album: 'Стратегія і тактика лідерства',
      // No `sizes` (contracts/player.md section 4, amended 2026-12-05).
      artwork: cover.map((source) => ({ src: source.url, sizes: '', type: 'image/webp' })),
    })
    expect(metadata.artwork.length).toBeGreaterThan(0)

    // Every one of the seven actions, on a book of eight chapters.
    expect(await registered(page)).toEqual(
      Object.fromEntries(ACTIONS.map((action) => [action, true])),
    )
    expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe('playing')
  })

  test('play and pause act as the play/pause button does', async ({ page }) => {
    await startChapter(page, 'Вступ')

    await act(page, { action: 'pause' })
    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    await expect(player(page).getByRole('button', { name: 'Відтворити' })).toBeVisible()
    await expectListenName(listenButton(page), 'Відтворити', TITLE)
    expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe('paused')

    const pausedAt = (await audio(page)).currentTime
    expect((await lastPosition(page))?.position).toBeCloseTo(pausedAt, 0)

    await act(page, { action: 'play' })
    await expectPlaying(page)
    await expect(player(page).getByRole('button', { name: 'Пауза' })).toBeVisible()
    await expectListenName(listenButton(page), 'Пауза', TITLE)
    expect(await page.evaluate(() => navigator.mediaSession.playbackState)).toBe('playing')
    expect((await audio(page)).currentTime).toBeLessThan(pausedAt + 2)
  })

  test('play on a finished book starts its first chapter from the beginning', async ({ page }) => {
    await startChapter(page, 'Частина 2, розділ 4')
    await expect
      .poll(async () => (await audio(page)).duration, { timeout: 10_000 })
      .toBeGreaterThan(0)
    await page.evaluate(() => {
      const element = document.querySelector('audio')!
      element.currentTime = element.duration - 2
    })
    await expect(announcements(page)).toHaveText('Книжку завершено.', { timeout: 15_000 })
    await expect.poll(async () => (await audio(page)).paused).toBe(true)

    const starts = await chapterStarts(page)
    const save = page.waitForRequest(
      (request) => request.method() === 'PUT' && request.url().includes('/listening-positions/'),
    )
    await act(page, { action: 'play' })

    // A start like any other, saved at once as the first chapter, unfinished.
    expect((await save).postDataJSON()).toMatchObject({
      chapterPosition: 1,
      offsetSeconds: 0,
      finished: false,
    })
    await expectNewChapterPlaying(page, starts)
    expect((await audio(page)).currentTime).toBeLessThan(5)
    await expect(player(page)).toContainText('Вступ')
    await expect(player(page).getByText('Книжку завершено.')).toHaveCount(0)
    expect(await page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe('Вступ')
  })

  test('seek backward and forward move 10 seconds, as the buttons do, whatever offset is given', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')

    // As the skip buttons: 10 seconds at the default intervals.
    await playFrom(page, 100)
    await act(page, { action: 'seekforward' })
    await expect.poll(async () => (await audio(page)).currentTime).toBeGreaterThanOrEqual(110)
    expect((await audio(page)).currentTime).toBeLessThan(114)

    await playFrom(page, 200)
    await act(page, { action: 'seekbackward' })
    await expect.poll(async () => (await audio(page)).currentTime).toBeLessThan(194)
    expect((await audio(page)).currentTime).toBeGreaterThanOrEqual(190)

    // A platform's own step is ignored (006 research R7, which reverses 005
    // here): some platforms always pass a fixed one, which would contradict
    // the interval the listener chose. player-settings.spec.ts proves the
    // chosen intervals win over it too.
    await playFrom(page, 300)
    await act(page, { action: 'seekforward', seekOffset: 30 })
    await expect.poll(async () => (await audio(page)).currentTime).toBeGreaterThanOrEqual(310)
    expect((await audio(page)).currentTime).toBeLessThan(314)

    await playFrom(page, 400)
    await act(page, { action: 'seekbackward', seekOffset: 30 })
    await expect.poll(async () => (await audio(page)).currentTime).toBeLessThan(394)
    expect((await audio(page)).currentTime).toBeGreaterThanOrEqual(390)

    // At the start of the chapter, back stops there, as the button does.
    await playFrom(page, 3)
    await act(page, { action: 'seekbackward' })
    await expect.poll(async () => (await audio(page)).currentTime).toBeLessThan(2.5)
    await expect(player(page)).toContainText('Вступ')

    // Near the end, forward starts the next chapter, as the button does.
    await playFrom(page, (await audio(page)).duration - 5)
    const starts = await chapterStarts(page)
    await act(page, { action: 'seekforward' })
    await expectNewChapterPlaying(page, starts)
    await expect(player(page)).toContainText('Частина 1, розділ 1')
    await expect(announcements(page)).toHaveText('Розділ: Частина 1, розділ 1')
  })

  test('seek to moves as the position control does, fast when the platform asks', async ({
    page,
  }) => {
    await startChapter(page, 'Частина 1, розділ 1')
    await expect
      .poll(async () => (await audio(page)).duration, { timeout: 10_000 })
      .toBeGreaterThan(0)

    await act(page, { action: 'seekto', seekTime: 600 })
    await expect.poll(async () => (await audio(page)).currentTime).toBeGreaterThanOrEqual(600)
    expect((await audio(page)).currentTime).toBeLessThan(604)
    expect(await page.evaluate(() => (window as unknown as Recorded).__fastSeeks)).toEqual([])

    // The lock screen's own position bar follows the seek.
    await expect.poll(async () => (await lastPosition(page))?.position ?? 0).toBeGreaterThan(599)
    const reported = (await lastPosition(page))!
    expect(reported.playbackRate).toBe(1)
    expect(reported.duration).toBeCloseTo((await audio(page)).duration, 0)

    // While a platform scrubs, it says fastSeek, and the player takes it.
    await act(page, { action: 'seekto', seekTime: 11_040, fastSeek: true })
    await expect.poll(async () => (await audio(page)).currentTime).toBeGreaterThanOrEqual(11_040)
    expect(await page.evaluate(() => (window as unknown as Recorded).__fastSeeks)).toEqual([11_040])
    await expectPlaying(page)
    await expect(player(page)).toContainText('Частина 1, розділ 1')

    // A speed change is reported to the lock screen too.
    await player(page).locator('.player__bar .player__rate').click()
    await page
      .getByRole('dialog', { name: 'Швидкість' })
      .getByRole('radio', { name: '1,5×', exact: true })
      .click({ force: true })
    await expect.poll(async () => (await lastPosition(page))?.playbackRate).toBe(1.5)
  })

  test('previous and next track move between chapters as the chapter buttons do', async ({
    page,
  }) => {
    await startChapter(page, 'Частина 1, розділ 1')

    let starts = await chapterStarts(page)
    await act(page, { action: 'nexttrack' })
    await expectNewChapterPlaying(page, starts)
    expect((await audio(page)).currentTime).toBeLessThan(5)
    await expect(player(page)).toContainText('Частина 1, розділ 2')
    // The lock screen's tracks are chapter jumps (012 clarification Q2), so the
    // chapter is announced with the way back to where it was.
    await expect(announcements(page)).toHaveText(
      /^Розділ: Частина 1, розділ 2\. Можна повернутися до \d+:\d\d, Частина 1, розділ 1\.$/,
    )

    await playFrom(page, 60)
    starts = await chapterStarts(page)
    await act(page, { action: 'previoustrack' })
    await expectNewChapterPlaying(page, starts)
    expect((await audio(page)).currentTime).toBeLessThan(5)
    await expect(player(page)).toContainText('Частина 1, розділ 1')
    await expect(announcements(page)).toHaveText(
      /^Розділ: Частина 1, розділ 1\. Можна повернутися до \d+:\d\d, Частина 1, розділ 2\.$/,
    )

    // On the first chapter, previous restarts it.
    starts = await chapterStarts(page)
    await act(page, { action: 'previoustrack' })
    await expectNewChapterPlaying(page, starts)
    await expect(player(page)).toContainText('Вступ')
    await playFrom(page, 60)
    starts = await chapterStarts(page)
    await act(page, { action: 'previoustrack' })
    await expectNewChapterPlaying(page, starts)
    expect((await audio(page)).currentTime).toBeLessThan(5)
    await expect(player(page)).toContainText('Вступ')

    // On the last chapter, next does nothing, as the disabled button does.
    await startChapter(page, 'Частина 2, розділ 4')
    starts = await chapterStarts(page)
    await act(page, { action: 'nexttrack' })
    await page.waitForTimeout(1_000)
    expect(await chapterStarts(page)).toBe(starts)
    await expect(player(page)).toContainText('Частина 2, розділ 4')
    expect((await audio(page)).paused).toBe(false)
  })

  test('registers no previous or next track on a book of one chapter', async ({ page }) => {
    // A book of eight first, so the one-chapter book has handlers to take away.
    await startChapter(page, 'Вступ')
    expect(await registered(page)).toMatchObject({ previoustrack: true, nexttrack: true })

    const book = await seedSingleChapterBook()

    try {
      await page.evaluate(
        (to) =>
          (
            window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
          ).__reactRouterDataRouter.navigate(to),
        `/books/${book.slug}`,
      )
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(book.title)

      const starts = await chapterStarts(page)
      await listenButton(page).click()
      await expectNewChapterPlaying(page, starts)
      await expect(player(page)).toContainText(book.chapterTitle)

      await expect
        .poll(() => registered(page))
        .toEqual({
          play: true,
          pause: true,
          seekbackward: true,
          seekforward: true,
          seekto: true,
          previoustrack: false,
          nexttrack: false,
        })
      expect(await page.evaluate(() => navigator.mediaSession.metadata?.title)).toBe(
        book.chapterTitle,
      )
    } finally {
      await clearSingleChapterBook(book)
    }
  })

  // Last: it ends the session this file shares.
  test('signing out sets every handler to null and clears the lock screen', async ({ page }) => {
    await startChapter(page, 'Вступ')
    expect(Object.values(await registered(page)).every(Boolean)).toBe(true)

    await pressSignOut(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()
    await expect(player(page)).toHaveCount(0)

    expect(
      await page.evaluate(
        (actions) =>
          Object.fromEntries(
            actions.map((action) => [action, (window as unknown as Recorded).__handlers[action]]),
          ),
        [...ACTIONS],
      ),
    ).toEqual(Object.fromEntries(ACTIONS.map((action) => [action, null])))
    expect(
      await page.evaluate(() => ({
        state: navigator.mediaSession.playbackState,
        metadata: navigator.mediaSession.metadata,
      })),
    ).toEqual({ state: 'none', metadata: null })
    expect(await audio(page)).toMatchObject({ paused: true, hasSource: false })
  })
})
