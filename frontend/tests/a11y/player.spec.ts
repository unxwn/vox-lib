import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { goodPassword } from './account-support'
import { BOOK, COMPILED_BOOK } from './pages'
import { freshSession, pressSignOut, signIn } from './session-fixture'
import {
  clearSingleChapterBook,
  seedSingleChapterBook,
  type SingleChapterBook,
} from './single-chapter-fixture'
import { collapsePlayer, expectListenName, waitForHydration } from './support'

/**
 * User Story 1: play a chapter. Every acceptance scenario, against the real
 * stack: the API grants, storage serves the generated stand-ins, and the one
 * audio element plays them.
 *
 * Serial, with one session for the file, because signing in goes through a
 * mailbox and is slow. The anonymous scenarios run in their own contexts.
 */

const STATE = 'test-results/player-state.json'
const BOOK_PATH = `/books/${BOOK}`
/** BOOK's title, which every listening button's name ends with. */
const TITLE = 'Стратегія і тактика лідерства'
const GRANT = /\/api\/books\/[^/]+\/chapters\/\d+\/recording$/
const SESSION = /\/api\/account\/session$/

/** The player's own announcements: the status region outside its section. */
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
    const element = document.querySelector('audio')

    return element === null
      ? null
      : {
          paused: element.paused,
          currentTime: element.currentTime,
          duration: element.duration,
          hasSource: element.getAttribute('src') !== null,
        }
  })
}

async function expectPlaying(page: Page) {
  await expect.poll(async () => (await audio(page))?.paused, { timeout: 10_000 }).toBe(false)
  await expect
    .poll(async () => (await audio(page))?.currentTime ?? 0, { timeout: 10_000 })
    .toBeGreaterThan(0)
}

/** Waits for the duration to be known, then moves to `secondsBeforeEnd` from the end. */
async function nearTheEnd(page: Page, secondsBeforeEnd: number) {
  await expect
    .poll(async () => (await audio(page))?.duration ?? NaN, { timeout: 10_000 })
    .toBeGreaterThan(0)
  await page.evaluate((seconds) => {
    const element = document.querySelector('audio')!
    element.currentTime = element.duration - seconds
  }, secondsBeforeEnd)
}

/** Starts recording what the live region says; the returned function reads it back. */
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

/** Plays the real book's last chapter to its end and waits until the player says so. */
async function finishTheBook(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

  await page
    .getByRole('main')
    .getByRole('button', { name: 'Слухати розділ Частина 2, розділ 4' })
    .click()
  await expectPlaying(page)
  // The chapter's play control opened the full player (014 FR-006); the book's
  // end is read from the folded bar.
  await collapsePlayer(page)

  const said = await recordAnnouncements(page)

  await nearTheEnd(page, 2)

  await expect(announcements(page)).toHaveText('Книжку завершено.', { timeout: 15_000 })
  await expect.poll(async () => (await audio(page))?.paused).toBe(true)

  return said
}

/** Records every lock-screen handler the page registers, so the spec can invoke them. */
async function wrapMediaSession(page: Page) {
  await page.addInitScript(() => {
    const handlers: Record<string, MediaSessionActionHandler | null> = {}
    const session = navigator.mediaSession
    const original = session.setActionHandler.bind(session)

    ;(window as unknown as { __mediaHandlers: typeof handlers }).__mediaHandlers = handlers
    session.setActionHandler = (action, handler) => {
      handlers[action] = handler
      original(action, handler)
    }
  })
}

test.describe('playing a chapter, signed in', () => {
  test.describe.configure({ mode: 'serial' })

  /** The file's account, for signing in again after a session made to end. */
  let email = ''

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()

    email = await signIn(page)

    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test.beforeEach(async ({ page, context }) => {
    // One test signs in again through «Увійти», which ends the stored session.
    await freshSession(context, email)
    await wrapMediaSession(page)
  })

  test('starts from the focused «Слухати» in one activation, within 3 seconds', async ({
    page,
  }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    const button = listenButton(page)
    await expectListenName(button, 'Слухати', TITLE)
    await expect(button).not.toHaveAttribute('aria-expanded')

    // The element exists once the page has hydrated, and nothing is on it
    // before anybody asks (FR-006).
    await page.waitForSelector('audio', { state: 'attached' })
    expect((await audio(page))?.hasSource).toBe(false)

    await button.focus()
    await page.evaluate(() => {
      const element = document.querySelector('audio')!
      const timing = window as unknown as { __pressedAt?: number; __playingAt?: number }

      document.addEventListener('keydown', () => (timing.__pressedAt ??= performance.now()), {
        capture: true,
      })
      element.addEventListener('playing', () => (timing.__playingAt ??= performance.now()), {
        once: true,
      })
    })
    await page.keyboard.press('Enter')

    // SC-001.
    const elapsed = await page.waitForFunction(
      () => {
        const timing = window as unknown as { __pressedAt?: number; __playingAt?: number }
        return timing.__playingAt !== undefined && timing.__pressedAt !== undefined
          ? timing.__playingAt - timing.__pressedAt
          : false
      },
      undefined,
      { timeout: 10_000 },
    )
    expect(await elapsed.jsonValue()).toBeLessThan(3_000)

    // 014 FR-006 supersedes 005's focus rule for this press: the full player
    // opens with focus on its heading, and closing it gives focus back to the
    // same element, now named for what it will do.
    await expect(page.locator('.player__heading')).toBeFocused()
    await collapsePlayer(page)
    await expect(button).toBeFocused()
    await expectListenName(button, 'Пауза', TITLE)

    // The bar names the book and the chapter.
    await expect(player(page)).toContainText('Стратегія і тактика лідерства')
    await expect(player(page)).toContainText('Вступ')
    await expect(player(page).getByRole('button', { name: 'Пауза' })).toBeVisible()

    // The book page's live state (FR-040).
    const item = page.getByRole('main').locator('li[aria-current="true"]')
    await expect(item).toHaveCount(1)
    await expect(item).toContainText('Вступ')
    await expect(item).toContainText('Зараз грає')

    // The lock screen names the chapter, the authors and the book.
    const metadata = await page.evaluate(() => {
      const current = navigator.mediaSession.metadata
      return { title: current?.title, artist: current?.artist, album: current?.album }
    })
    expect(metadata).toEqual({
      title: 'Вступ',
      artist: 'Джоко Віллінк',
      album: 'Стратегія і тактика лідерства',
    })

    // Nothing the player did moved the keyboard.
    await expect(button).toBeFocused()
  })

  test('asks the element to play inside the gesture, before the session is known', async ({
    page,
  }) => {
    // Every play() the page makes, with the source the element had at the time.
    await page.addInitScript(() => {
      const marks = window as unknown as { __plays: (string | null)[] }
      const original = HTMLMediaElement.prototype.play

      marks.__plays = []
      HTMLMediaElement.prototype.play = function () {
        marks.__plays.push(this.getAttribute('src'))
        return original.call(this)
      }
    })

    // The session's answer is held back, so the click lands while it is unknown.
    let answer!: () => void
    const held = new Promise<void>((resolve) => (answer = resolve))
    await page.route(SESSION, async (route) => {
      if (route.request().method() === 'GET') {
        await held
      }

      await route.continue()
    })

    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await page.waitForSelector('audio', { state: 'attached' })
    await expect(page.locator('.session-menu__slot[data-session="loading"]')).toBeAttached()

    await listenButton(page).click()

    // The unlocking play, on an element with no source yet, already made in the
    // click itself rather than after the session answered (research R5).
    expect(
      await page.evaluate(() => (window as unknown as { __plays: unknown[] }).__plays),
    ).toEqual([null])

    answer()
    await expectPlaying(page)
    await expect(player(page)).toContainText('Вступ')
  })

  test('pauses and plays on from the same point, from the page and the lock screen', async ({
    page,
  }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    await listenButton(page).click()
    await expectPlaying(page)

    const toggle = player(page).getByRole('button', { name: 'Пауза' })
    await toggle.click()
    await expect(player(page).getByRole('button', { name: 'Відтворити' })).toBeVisible()
    await expect.poll(async () => (await audio(page))?.paused).toBe(true)

    const pausedAt = (await audio(page))!.currentTime
    await page.waitForTimeout(500)
    expect((await audio(page))!.currentTime).toBe(pausedAt)

    await player(page).getByRole('button', { name: 'Відтворити' }).click()
    await expectPlaying(page)
    const resumedAt = (await audio(page))!.currentTime
    expect(resumedAt).toBeGreaterThanOrEqual(pausedAt)
    expect(resumedAt).toBeLessThan(pausedAt + 2)

    // The lock screen's pause and play act exactly as the button does.
    await page.evaluate(() =>
      (
        window as unknown as { __mediaHandlers: Record<string, MediaSessionActionHandler> }
      ).__mediaHandlers.pause({ action: 'pause' }),
    )
    await expect(player(page).getByRole('button', { name: 'Відтворити' })).toBeVisible()
    await expect.poll(async () => (await audio(page))?.paused).toBe(true)
    await expectListenName(listenButton(page), 'Відтворити', TITLE)

    await page.evaluate(() =>
      (
        window as unknown as { __mediaHandlers: Record<string, MediaSessionActionHandler> }
      ).__mediaHandlers.play({ action: 'play' }),
    )
    await expectPlaying(page)
    await expect(player(page).getByRole('button', { name: 'Пауза' })).toBeVisible()
    await expectListenName(listenButton(page), 'Пауза', TITLE)
  })

  test('keeps playing, on the same element, through ten in-site navigations', async ({ page }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    await listenButton(page).click()
    await expectPlaying(page)

    await page.evaluate(() => {
      const element = document.querySelector('audio')!
      const marked = window as unknown as { __audio: HTMLAudioElement; __pauses: number }

      marked.__audio = element
      marked.__pauses = 0
      element.addEventListener('pause', () => marked.__pauses++)
    })

    // Search, an author, another book, the account screens, the catalogue.
    const journey = [
      '/books',
      `/search?q=${encodeURIComponent('Коновалець')}`,
      '/authors',
      '/authors/dzhoko-villink',
      `/books/${COMPILED_BOOK}`,
      '/about',
      '/register',
      '/sign-in',
      '/',
      BOOK_PATH,
    ]

    let previous = (await audio(page))!.currentTime

    for (const path of journey) {
      await page.evaluate(
        (to) =>
          (
            window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
          ).__reactRouterDataRouter.navigate(to),
        path,
      )
      await expect(page).toHaveURL(new RegExp(`${path.replace(/[?]/g, '\\?')}$`))
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForTimeout(300)

      const now = await page.evaluate(() => {
        const marked = window as unknown as { __audio: HTMLAudioElement; __pauses: number }
        const element = document.querySelector('audio')

        return {
          same: element === marked.__audio,
          paused: element?.paused,
          pauses: marked.__pauses,
          currentTime: element?.currentTime ?? 0,
        }
      })

      expect(now.same, `the same audio element on ${path}`).toBe(true)
      expect(now.paused, `still playing on ${path}`).toBe(false)
      expect(now.pauses, `never paused on the way to ${path}`).toBe(0)
      expect(now.currentTime, `time moved on at ${path}`).toBeGreaterThan(previous)
      await expect(player(page)).toBeVisible()

      previous = now.currentTime
    }
  })

  test('a chapter of another book replaces what was playing', async ({ page }) => {
    const other = await seedSingleChapterBook()

    try {
      await replaces(page, other)
    } finally {
      await clearSingleChapterBook(other)
    }
  })

  test('the chapter list starts a chapter, and the next one follows on its own', async ({
    page,
  }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    // Scenario 2: each chapter can be started, and each control names its chapter.
    const main = page.getByRole('main')
    await expect(main.getByRole('button', { name: /^Слухати розділ / })).toHaveCount(8)

    await main.getByRole('button', { name: 'Слухати розділ Вступ' }).click()
    await expectPlaying(page)

    await nearTheEnd(page, 2)

    // FR-005, announced.
    await expect(announcements(page)).toHaveText('Розділ: Частина 1, розділ 1', {
      timeout: 15_000,
    })
    await expect(player(page)).toContainText('Частина 1, розділ 1')
    await expect(main.locator('li[aria-current="true"]')).toContainText('Частина 1, розділ 1')
    await expectPlaying(page)
  })

  test('says the book is finished after its last chapter, shows it, and starts nothing else', async ({
    page,
  }) => {
    const said = await finishTheBook(page)
    const region = player(page)

    // Shown as well as said, in place of the chapter title (contracts/player.md
    // section 2, 13a), and inside no live region, so it is said only once.
    const shown = region.getByText('Книжку завершено.', { exact: true })
    await expect(shown).toBeVisible()
    await expect(region).not.toContainText('Частина 2, розділ 4')
    await expect(
      region.locator('[aria-live], [role="status"], [role="alert"], [role="log"]'),
    ).toHaveCount(0)
    await page.waitForTimeout(1_000)
    expect(await said()).toEqual(['Книжку завершено.'])

    // It fits the bar at 320 px, whole, without making the bar taller.
    const barHeight = await region.locator('.player__bar').evaluate((bar) => bar.clientHeight)
    await page.setViewportSize({ width: 320, height: 640 })
    await expect(shown).toBeVisible()
    expect(
      await shown.evaluate(
        (line) => line.scrollWidth <= line.clientWidth && line.scrollHeight <= line.clientHeight,
      ),
    ).toBe(true)
    expect(await region.locator('.player__bar').evaluate((bar) => bar.clientHeight)).toBe(barHeight)

    await expect(region.getByRole('button', { name: 'Відтворити' })).toBeVisible()
    await expectListenName(listenButton(page), 'Слухати знову з початку', TITLE)

    // SC-006 with the finished state shown.
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(
      violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([])
  })

  test('play on a finished book starts its first chapter from the beginning', async ({ page }) => {
    const said = await finishTheBook(page)

    const grant = page.waitForRequest((request) => GRANT.test(new URL(request.url()).pathname))
    await player(page).getByRole('button', { name: 'Відтворити' }).click()

    expect(new URL((await grant).url()).pathname).toMatch(/\/chapters\/1\/recording$/)
    await expectPlaying(page)
    expect((await audio(page))!.currentTime).toBeLessThan(5)
    await expect(player(page)).toContainText('Вступ')
    await expect(player(page).getByText('Книжку завершено.')).toHaveCount(0)
    await expectListenName(listenButton(page), 'Пауза', TITLE)
    expect(await said()).toEqual(['Книжку завершено.', 'Розділ: Вступ'])
  })

  test('a book with no recording says so and offers no way to listen', async ({ page }) => {
    await page.goto(`/books/${COMPILED_BOOK}`)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    const main = page.getByRole('main')

    await expect(main.getByText('Аудіо для цієї книжки незабаром.')).toBeVisible()
    // The one control left is 008's «Зберегти», which a book whose audio is
    // coming can have; nothing in it plays.
    await expect(main.getByRole('button')).toHaveCount(1)
    await expect(main.getByRole('button')).toHaveAccessibleName('Зберегти в мою бібліотеку')
  })

  test('has no critical or serious violations with the player present', async ({ page }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    await listenButton(page).click()
    await expectPlaying(page)

    const { violations } = await new AxeBuilder({ page }).analyze()

    expect(
      violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([])
  })

  test('has none either once the session has ended under the player', async ({ page }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    // The session ending elsewhere is what puts the player in front of a
    // signed-out person: the next grant answers 401.
    await page.route(GRANT, (route) => route.fulfill({ status: 401 }))
    await listenButton(page).click()

    await expect(player(page)).toContainText('Сеанс завершився. Увійдіть, щоб слухати далі.')

    const { violations } = await new AxeBuilder({ page }).analyze()

    expect(
      violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([])
  })

  test('signing in again from the bar clears «Сеанс завершився», and playing resumes', async ({
    page,
  }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    // The session ending elsewhere: the grant answers 401, and the session
    // read that follows finds nobody signed in.
    await page.route(GRANT, (route) => route.fulfill({ status: 401 }))
    await page.route(SESSION, (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { signedIn: false, email: null, isVerifiedBeneficiary: false } })
        : route.fallback(),
    )
    await listenButton(page).click()

    await expect(player(page)).toContainText('Сеанс завершився. Увійдіть, щоб слухати далі.')
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()

    await page.unroute(GRANT)
    await page.unroute(SESSION)

    await player(page).getByRole('link', { name: 'Увійти', exact: true }).click()
    await page.getByLabel('Адреса електронної пошти').fill(email)
    await page.getByLabel('Пароль', { exact: true }).fill(goodPassword)
    await page.getByRole('button', { name: 'Увійти', exact: true }).click()

    await expect(page).toHaveURL(BOOK_PATH)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    // Neither the problem nor its «Увійти» is true any more.
    await expect(player(page)).not.toContainText('Сеанс завершився')
    await expect(player(page).getByRole('link', { name: 'Увійти' })).toHaveCount(0)
    await expect(player(page)).toContainText('Вступ')

    await player(page).getByRole('button', { name: 'Відтворити', exact: true }).click()
    await expectPlaying(page)
  })

  // Before the real sign-out below, which ends the session this file shares.
  test('a sign-out that fails leaves the person listening', async ({ page }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    await listenButton(page).click()
    await expectPlaying(page)
    // The listen button opened the full player (014 FR-006); the banner behind it is inert.
    await collapsePlayer(page)

    await page.route(SESSION, (route) =>
      route.request().method() === 'DELETE' ? route.fulfill({ status: 500 }) : route.continue(),
    )
    const reread = page.waitForResponse(
      (response) => SESSION.test(response.url()) && response.request().method() === 'GET',
    )

    await pressSignOut(page)
    await reread

    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
    await expect(player(page)).toBeVisible()
    await expectPlaying(page)
  })

  test('signing out stops playback and removes the player', async ({ page }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

    await listenButton(page).click()
    await expectPlaying(page)
    // The press opens the full player and the page behind it is inert (014 FR-006).
    await collapsePlayer(page)

    await pressSignOut(page)

    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()
    await expect(player(page)).toHaveCount(0)
    expect(await audio(page)).toMatchObject({ paused: true, hasSource: false })
    expect(
      await page.evaluate(() => ({
        state: navigator.mediaSession.playbackState,
        metadata: navigator.mediaSession.metadata,
      })),
    ).toEqual({ state: 'none', metadata: null })

    // The room the bar took at the end of the page goes with it. The session message that
    // signing out raised keeps room of its own (021), so it is dismissed first.
    await page
      .locator('.toast--session')
      .getByRole('button', { name: 'Сховати повідомлення' })
      .click()
    await expect(page.locator('.toast--session')).toHaveCount(0)
    expect(await page.evaluate(() => getComputedStyle(document.body).paddingBottom)).toBe('0px')
  })
})

test.describe('the listening area, signed out', () => {
  test('is a disclosure that explains, keeps focus, and fetches nothing', async ({ page }) => {
    const grants: string[] = []
    page.on('request', (request) => {
      if (GRANT.test(new URL(request.url()).pathname)) {
        grants.push(request.url())
      }
    })

    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()

    const button = listenButton(page)
    await expectListenName(button, 'Слухати', TITLE)
    await expect(button).toHaveAttribute('aria-expanded', 'false')

    await button.focus()
    await page.keyboard.press('Enter')

    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await expect(button).toBeFocused()

    const explanation = page.locator(`#${await button.getAttribute('aria-controls')}`)
    await expect(explanation).toBeVisible()
    await expect(explanation).toContainText('Щоб слухати, увійдіть або створіть обліковий запис.')

    // The next Tab reaches the way in.
    await page.keyboard.press('Tab')
    await expect(page.getByRole('main').getByRole('link', { name: 'Увійти' })).toBeFocused()
    await expect(page.getByRole('main').getByRole('link', { name: 'Увійти' })).toHaveAttribute(
      'href',
      `/sign-in?returnTo=/books/${BOOK}`,
    )
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Створити обліковий запис' }),
    ).toHaveAttribute('href', '/register')

    // Activating it again closes it (FR-008).
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(button).toHaveAttribute('aria-expanded', 'false')
    await expect(explanation).toBeHidden()

    expect(grants, 'no address is asked for on behalf of a visitor').toEqual([])
    expect((await audio(page))?.hasSource).toBe(false)
    await expect(player(page)).toHaveCount(0)

    // SC-006, signed out, with the explanation open.
    await page.keyboard.press('Enter')
    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(
      violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([])
  })

  test('returns to the book after signing in, with focus on «Слухати» and nothing playing', async ({
    browser,
  }) => {
    // An account to sign in to, made in a context of its own.
    const setup = await browser.newContext({ storageState: undefined })
    const email = await signIn(await setup.newPage())
    await setup.close()

    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()

    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()

    await listenButton(page).click()
    await page.getByRole('main').getByRole('link', { name: 'Увійти' }).click()

    await expect(page).toHaveURL(/\/sign-in\?returnTo=/)
    await page.getByLabel('Адреса електронної пошти').fill(email)
    await page.getByLabel('Пароль', { exact: true }).fill(goodPassword)
    await page.getByRole('button', { name: 'Увійти' }).click()

    // FR-009: the same book, with focus on its listening control.
    await expect(page).toHaveURL(new RegExp(`${BOOK_PATH}$`))
    await expect(listenButton(page)).toBeFocused()
    await expectListenName(listenButton(page), 'Слухати', TITLE)

    // FR-006: signing in started nothing.
    expect(await audio(page)).toMatchObject({ paused: true, hasSource: false })
    await expect(player(page)).toHaveCount(0)

    await context.close()
  })
})

/** Plays the real book, then a chapter of `other`, and checks the second replaced the first. */
async function replaces(page: Page, other: SingleChapterBook) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

  await listenButton(page).click()
  await expectPlaying(page)
  await expect(player(page)).toContainText('Стратегія і тактика лідерства')

  await page.evaluate(
    (to) =>
      (
        window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
      ).__reactRouterDataRouter.navigate(to),
    `/books/${other.slug}`,
  )
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(other.title)

  // Another book is not loaded, so its control starts rather than toggles.
  await expectListenName(listenButton(page), 'Слухати', other.title)
  await listenButton(page).click()

  await expect(player(page)).toContainText(other.title)
  await expect(player(page)).not.toContainText('Стратегія і тактика лідерства')
  await expect(announcements(page)).toHaveText(`Розділ: ${other.chapterTitle}`)
  await expectPlaying(page)
  await expectListenName(listenButton(page), 'Пауза', other.title)
}
