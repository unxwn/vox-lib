import { expect, test, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { waitForHydration, collapsePlayer } from './support'

/**
 * SC-004 and research R4: an address that lapses or is refused mid-chapter is
 * replaced without the listener doing anything, once per episode; a second
 * failure, an ended session and a lost connection are each said once.
 *
 * Route interception stands in for fifteen minutes passing: a storage request
 * answered `403` is exactly what an expired signature gets, and a grant
 * rewritten to `expiresInSeconds: 0` is one the client must treat as lapsed.
 */

const STATE = 'test-results/player-recovery-state.json'
const BOOK_PATH = `/books/${BOOK}`
const GRANT = /\/api\/books\/[^/]+\/chapters\/\d+\/recording$/
const STORAGE = /\/vox-lib-audio\/recordings\//
const SESSION = /\/api\/account\/session$/

function announcements(page: Page) {
  return page.locator('body > [role="status"]')
}

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

async function audio(page: Page) {
  return page.evaluate(() => {
    const element = document.querySelector('audio')!
    return { paused: element.paused, currentTime: element.currentTime, src: element.src }
  })
}

async function expectPlaying(page: Page) {
  await expect.poll(async () => (await audio(page)).paused, { timeout: 10_000 }).toBe(false)
  await expect
    .poll(async () => (await audio(page)).currentTime, { timeout: 10_000 })
    .toBeGreaterThan(0)
}

async function openBook(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
}

/** Waits for the duration to be known, then moves to `secondsBeforeEnd` from the end. */
async function nearTheEnd(page: Page, secondsBeforeEnd: number) {
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')!.duration), {
      timeout: 10_000,
    })
    .toBeGreaterThan(0)
  await page.evaluate((seconds) => {
    const element = document.querySelector('audio')!
    element.currentTime = element.duration - seconds
  }, secondsBeforeEnd)
}

async function startChapter(page: Page, title: string) {
  await page
    .getByRole('main')
    .getByRole('button', { name: `Слухати розділ ${title}` })
    .click()
  // The chapter's play control opens the full player (014 FR-006); these specs start from the bar.
  await collapsePlayer(page)
}

test.describe('keeping playback alive', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test('a storage request refused mid-play is recovered at the same point, unasked', async ({
    page,
  }) => {
    await openBook(page)
    await startChapter(page, 'Частина 1, розділ 1')
    await expectPlaying(page)

    const grants: string[] = []
    page.on('request', (request) => {
      if (GRANT.test(new URL(request.url()).pathname)) {
        grants.push(request.url())
      }
    })

    // The next request to storage is refused, as an expired signature is. A
    // seek past what is buffered is what makes the element open one.
    let refused = 0
    await page.route(STORAGE, async (route) => {
      if (refused === 0) {
        refused++
        await route.fulfill({ status: 403, body: 'expired' })
        return
      }

      await route.continue()
    })

    const target = 5_000
    await page.evaluate((seconds) => {
      document.querySelector('audio')!.currentTime = seconds
    }, target)

    await expect.poll(() => refused, { timeout: 10_000 }).toBe(1)
    await expect.poll(() => grants.length, { timeout: 10_000 }).toBe(1)
    await expectPlaying(page)

    const resumed = (await audio(page)).currentTime
    expect(resumed).toBeGreaterThanOrEqual(target - 1)
    expect(resumed).toBeLessThanOrEqual(target + 2)
    await expect(player(page).getByRole('button', { name: 'Пауза' })).toBeVisible()
    await expect(announcements(page)).toHaveText('')
  })

  test('a play after the address has lapsed fetches a fresh one first', async ({ page }) => {
    await openBook(page)

    // The first grant is handed over already expired.
    let rewritten = false
    await page.route(GRANT, async (route) => {
      const response = await route.fetch()
      const body = (await response.json()) as { url: string; expiresInSeconds: number }

      if (!rewritten) {
        rewritten = true
        body.expiresInSeconds = 0
      }

      await route.fulfill({ response, json: body })
    })

    // When each grant was asked for, on the same clock the page reads.
    const order: number[] = []
    page.on('request', (request) => {
      if (GRANT.test(new URL(request.url()).pathname)) {
        order.push(Date.now())
      }
    })

    await startChapter(page, 'Вступ')
    await expectPlaying(page)
    expect(order).toHaveLength(1)

    await player(page).getByRole('button', { name: 'Пауза' }).click()
    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    const pausedAt = (await audio(page)).currentTime

    await page.evaluate(() => {
      const seen = window as unknown as { __playedAt?: number; __reloadedAt?: number }
      const element = document.querySelector('audio')!

      element.addEventListener('loadstart', () => (seen.__reloadedAt ??= Date.now()))
      element.addEventListener('play', () => (seen.__playedAt ??= Date.now()))
    })

    await player(page).getByRole('button', { name: 'Відтворити' }).click()
    await expectPlaying(page)

    // A second grant, asked for before the element played again, and the
    // element loaded it. (Two addresses signed in the same second are
    // identical, so the address itself proves nothing; and `loadstart` and
    // `play` come from the same task in either order.)
    expect(order).toHaveLength(2)
    const seen = await page.evaluate(() => {
      const marks = window as unknown as { __playedAt?: number; __reloadedAt?: number }
      return { __playedAt: marks.__playedAt, __reloadedAt: marks.__reloadedAt }
    })
    expect(seen.__reloadedAt).toBeDefined()
    expect(seen.__reloadedAt!).toBeGreaterThanOrEqual(order[1])
    expect(order[1]).toBeLessThanOrEqual(seen.__playedAt!)

    const resumed = (await audio(page)).currentTime
    expect(resumed).toBeGreaterThanOrEqual(pausedAt - 1)
    expect(resumed).toBeLessThanOrEqual(pausedAt + 2)
  })

  test('a chapter that fails twice is said to be unplayable, and another still starts', async ({
    page,
  }) => {
    await openBook(page)

    await page.route(STORAGE, (route) => route.fulfill({ status: 403, body: 'refused' }))
    await startChapter(page, 'Частина 1, розділ 2')

    await expect(announcements(page)).toHaveText(
      'Не вдається відтворити розділ «Частина 1, розділ 2». Інші розділи доступні.',
      { timeout: 15_000 },
    )
    await expect(player(page)).toContainText(
      'Не вдається відтворити розділ «Частина 1, розділ 2». Інші розділи доступні.',
    )
    await expect(player(page).getByRole('button', { name: 'Відтворити' })).toBeVisible()

    await page.unroute(STORAGE)
    await startChapter(page, 'Частина 1, розділ 3')
    await expectPlaying(page)
    await expect(player(page)).not.toContainText('Не вдається відтворити')
  })

  test('a grant refused for an ended session says so and offers to sign in', async ({ page }) => {
    await openBook(page)

    // The session has ended on the server: the grant says so, and so does the
    // session when it is read again.
    await page.route(GRANT, (route) => route.fulfill({ status: 401 }))
    await page.route(SESSION, (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { signedIn: false, email: null, isVerifiedBeneficiary: false } })
        : route.continue(),
    )
    await startChapter(page, 'Вступ')

    await expect(announcements(page)).toHaveText('Сеанс завершився. Увійдіть, щоб слухати далі.')
    await expect(player(page).getByRole('link', { name: 'Увійти' })).toHaveAttribute(
      'href',
      `/sign-in?returnTo=${encodeURIComponent(BOOK_PATH)}`,
    )
    expect((await audio(page)).paused).toBe(true)

    // The header stops saying the person is signed in.
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()
  })

  test('a grant refused because storage is unavailable says nothing can play', async ({ page }) => {
    await openBook(page)

    await page.route(GRANT, (route) => route.fulfill({ status: 503 }))
    await startChapter(page, 'Вступ')

    await expect(announcements(page)).toHaveText('Аудіо зараз недоступне. Спробуйте пізніше.')
    await expect(player(page)).toContainText('Аудіо зараз недоступне. Спробуйте пізніше.')
    await expect(player(page)).not.toContainText('Інші розділи доступні')
    await expect(player(page).getByRole('button', { name: 'Відтворити' })).toBeVisible()
    expect((await audio(page)).paused).toBe(true)
  })

  test('a switch whose grant fails never resumes the chapter being left', async ({ page }) => {
    await openBook(page)
    await startChapter(page, 'Вступ')
    await expectPlaying(page)

    let refused = 0
    await page.route(GRANT, (route) => {
      refused++
      return route.fulfill({ status: 404 })
    })
    await startChapter(page, 'Частина 1, розділ 1')

    const unplayable = 'Не вдається відтворити розділ «Частина 1, розділ 1». Інші розділи доступні.'
    await expect(player(page)).toContainText(unplayable)
    expect(await audio(page)).toMatchObject({ paused: true, src: '' })

    // «Відтворити» asks again for the chapter picked, and plays nothing else
    // while it cannot have it.
    await player(page).getByRole('button', { name: 'Відтворити' }).click()
    await expect.poll(() => refused).toBe(2)
    await expect(player(page)).toContainText(unplayable)
    await page.waitForTimeout(500)
    expect(await audio(page)).toMatchObject({ paused: true, src: '' })

    // Once it can, it is that chapter, from its beginning.
    await page.unroute(GRANT)
    const granted = page.waitForRequest((request) => GRANT.test(new URL(request.url()).pathname))
    await player(page).getByRole('button', { name: 'Відтворити' }).click()
    expect(new URL((await granted).url()).pathname).toMatch(/\/chapters\/2\/recording$/)
    await expectPlaying(page)
    expect((await audio(page)).currentTime).toBeLessThan(10)
    await expect(player(page)).toContainText('Частина 1, розділ 1')
  })

  test('the end of the chapter being left does not advance past the one just picked', async ({
    page,
  }) => {
    await openBook(page)
    await startChapter(page, 'Вступ')
    await expectPlaying(page)
    await nearTheEnd(page, 1)

    // The new chapter's address is held back until well after the old one
    // would have ended.
    let release!: () => void
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route(GRANT, async (route) => {
      await held
      await route.continue()
    })

    await startChapter(page, 'Частина 1, розділ 3')
    await page.waitForTimeout(2_500)
    release()

    await expectPlaying(page)
    await expect(player(page)).toContainText('Частина 1, розділ 3')
    // Picked from the book page's list, which is a jump (012), so the way back is said with it.
    await expect(announcements(page)).toHaveText(
      /^Розділ: Частина 1, розділ 3\. Можна повернутися до \d+:\d\d, розділ 1\.$/,
    )
    await expect(page.getByRole('main').locator('li[aria-current="true"]')).toContainText(
      'Частина 1, розділ 3',
    )
  })

  test('losing the connection mid-play stops playback and says so', async ({ page, context }) => {
    await openBook(page)
    await startChapter(page, 'Вступ')
    await expectPlaying(page)

    await context.setOffline(true)

    await expect(announcements(page)).toHaveText('Зв’язок втрачено. Відтворення зупинено.')
    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    await expect(player(page).getByRole('button', { name: 'Відтворити' })).toBeVisible()

    await context.setOffline(false)
  })
})
