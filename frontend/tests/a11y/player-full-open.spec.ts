import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { LONG_CHAPTER, setPosition } from './library-fixture'
import { BOOK, uncheckedContrast } from './pages'
import { signIn } from './session-fixture'
import { clearSingleChapterBook, seedSingleChapterBook } from './single-chapter-fixture'
import { collapsePlayer, navigateInSite, waitForHydration, collapseButton } from './support'

/**
 * User Story 2 of 014: the book page's start controls open the full player
 * (FR-006 to FR-008, SC-003).
 *
 * «Слухати», «Продовжити: …», «Слухати знову з початку», «Слухати з початку»,
 * «Відтворити» and a chapter's play control open the view with focus on its
 * heading; closing returns focus to the control; «Пауза» opens nothing; and
 * every other way of starting playback leaves the view as it was.
 *
 * Serial, with one session for the file, because signing in goes through a
 * mailbox and is slow. Playback saves a position, so after the first test the
 * book's first button reads «Продовжити: …» and not «Слухати»: every test but
 * the first says which button it means by its place, not by its words.
 */

const STATE = 'test-results/player-full-open-state.json'
const BOOK_PATH = `/books/${BOOK}`
const GRANT = /\/api\/books\/[^/]+\/chapters\/\d+\/recording$/
const FIRST_CHAPTER = 'Вступ'
const SECOND_CHAPTER = LONG_CHAPTER.title

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function toggle(page: Page) {
  return player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true })
}

/** The book page's first listening button, whatever it says. */
function firstButton(page: Page) {
  return page.getByRole('main').locator('.listen__button')
}

function heading(page: Page) {
  return page.locator('.player__heading')
}

async function openBook(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
  await expect(firstButton(page)).toBeVisible()
}

async function audio(page: Page) {
  return page.evaluate(() => {
    const element = document.querySelector('audio')!

    return { paused: element.paused, currentTime: element.currentTime }
  })
}

async function expectPlaying(page: Page) {
  await expect.poll(async () => (await audio(page)).paused, { timeout: 10_000 }).toBe(false)
}

async function expectOpen(page: Page) {
  await expect(collapseButton(page)).toBeVisible()
}

async function expectFolded(page: Page) {
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
}

/** Starts the book from its first button and waits for it to play. */
async function listen(page: Page) {
  await openBook(page)
  await firstButton(page).click()
  await expectPlaying(page)
  await expectOpen(page)
}

/** Records the handlers the page registers with the Media Session, before it loads. */
async function recordMediaSessionHandlers(page: Page) {
  await page.addInitScript(() => {
    const recorded = window as unknown as {
      __handlers: Record<string, MediaSessionActionHandler | null>
    }
    const session = navigator.mediaSession
    const setActionHandler = session.setActionHandler.bind(session)

    recorded.__handlers = {}
    session.setActionHandler = (action, handler) => {
      recorded.__handlers[action] = handler
      setActionHandler(action, handler)
    }
  })
}

async function mediaSessionAction(page: Page, action: MediaSessionAction) {
  await page.evaluate((given) => {
    const handler = (
      window as unknown as { __handlers: Record<string, MediaSessionActionHandler | null> }
    ).__handlers[given]

    if (typeof handler !== 'function') {
      throw new Error(`No handler is registered for ${given}.`)
    }

    handler({ action: given })
  }, action)
}

async function antiforgeryHeader(context: BrowserContext) {
  await context.request.get('/api/account/antiforgery-token')
  const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')

  return { 'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? '') }
}

test.describe('the full player opens from the book page, signed in', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test('«Слухати» is the first button of a book never heard, and opens the view', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openBook(page)
    await expect(firstButton(page)).toHaveAccessibleName(`Слухати «Стратегія і тактика лідерства»`)
    await firstButton(page).click()
    await expectPlaying(page)
    await expectOpen(page)
  })

  for (const [name, size] of [
    ['desktop', { width: 1440, height: 900 }],
    ['phone', { width: 390, height: 844 }],
  ] as const) {
    test.describe(`at ${name} width`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize(size)
      })

      test('opens with focus on the heading, and the page behind is inert', async ({ page }) => {
        await listen(page)

        await expect(heading(page)).toBeFocused()
        await expect(page.locator('#main')).toHaveJSProperty('inert', true)
      })

      test('Escape folds it, playback goes on and focus is back on the button; the toggle then opens and closes it and keeps focus', async ({
        page,
      }) => {
        await listen(page)
        await page.keyboard.press('Escape')

        await expectFolded(page)
        expect((await audio(page)).paused).toBe(false)
        await expect(firstButton(page)).toBeFocused()
        await expect(firstButton(page)).toHaveAccessibleName(/^Пауза /)
        await expect(page.locator('#main')).toHaveJSProperty('inert', false)

        // The toggle opens the view with focus on its heading like every other start (018 FR-003),
        // and «Згорнути» gives focus back to the toggle, which no control has asked for.
        await toggle(page).focus()
        await page.keyboard.press('Enter')
        await expectOpen(page)
        await expect(heading(page)).toBeFocused()
        await collapseButton(page).focus()
        await page.keyboard.press('Enter')
        await expectFolded(page)
        await expect(toggle(page)).toBeFocused()
      })

      test('«Відтворити» plays on from where it paused and opens the view; «Пауза» opens nothing', async ({
        page,
      }) => {
        await listen(page)
        await collapsePlayer(page)

        // «Пауза» pauses and opens nothing.
        await firstButton(page).click()
        await expect.poll(async () => (await audio(page)).paused).toBe(true)
        await expectFolded(page)
        await expect(firstButton(page)).toHaveAccessibleName(/^Відтворити /)

        const pausedAt = (await audio(page)).currentTime
        const grants: string[] = []

        page.on('request', (request) => {
          if (GRANT.test(request.url())) {
            grants.push(request.url())
          }
        })

        await firstButton(page).click()
        await expectPlaying(page)
        await expectOpen(page)
        await expect(heading(page)).toBeFocused()

        const resumedAt = (await audio(page)).currentTime

        expect(resumedAt).toBeGreaterThanOrEqual(pausedAt)
        expect(resumedAt - pausedAt).toBeLessThanOrEqual(1.5)
        expect(grants, 'no new recording address was asked for').toEqual([])
      })
    })
  }

  test('a chapter’s play control opens the view, and closing returns focus to it', async ({
    page,
  }) => {
    await openBook(page)
    const play = page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${SECOND_CHAPTER}` })

    await play.click()
    await expectPlaying(page)
    await expectOpen(page)
    await expect(heading(page)).toBeFocused()
    await expect(heading(page)).toHaveText(SECOND_CHAPTER)

    await page.keyboard.press('Escape')
    await expectFolded(page)
    await expect(play).toBeFocused()
  })

  test('with a saved position «Слухати з початку» opens the view, and closing returns focus to the first button', async ({
    page,
    context,
  }) => {
    await setPosition(context, BOOK, {
      chapterPosition: LONG_CHAPTER.position,
      offsetSeconds: 600,
      finished: false,
    })
    await openBook(page)
    await expect(firstButton(page)).toHaveAccessibleName(/^Продовжити: /)

    const again = page.getByRole('main').getByRole('button', { name: /^Слухати з початку /u })

    await again.click()
    await expectPlaying(page)
    await expectOpen(page)
    await expect(heading(page)).toBeFocused()
    await expect(heading(page)).toHaveText(FIRST_CHAPTER)

    await page.keyboard.press('Escape')
    await expectFolded(page)
    await expect(firstButton(page)).toBeFocused()
  })

  test('«Продовжити: …» continues from the saved place and opens the view', async ({
    page,
    context,
  }) => {
    await setPosition(context, BOOK, {
      chapterPosition: LONG_CHAPTER.position,
      offsetSeconds: 600,
      finished: false,
    })
    await openBook(page)
    await firstButton(page).click()
    await expectPlaying(page)
    await expectOpen(page)
    await expect(heading(page)).toHaveText(SECOND_CHAPTER)
    await page.keyboard.press('Escape')
    await expect(firstButton(page)).toBeFocused()
  })

  test('another book playing: «Слухати» here starts this book and opens the view for it', async ({
    page,
  }) => {
    await listen(page)
    await collapsePlayer(page)

    const other = await seedSingleChapterBook()

    try {
      // By address: the catalogue is fixed at build time on the built site, so a book
      // seeded now is not in its list, and its own page is read when it is opened.
      await navigateInSite(page, `/books/${other.slug}`)
      await expect(page.getByRole('heading', { level: 1, name: other.title })).toBeVisible()
      await expectFolded(page)

      await firstButton(page).click()
      await expect(player(page)).toContainText(other.chapterTitle)
      await expectOpen(page)
      await expect(heading(page)).toBeFocused()
      await expect(heading(page)).toHaveText(other.chapterTitle)
    } finally {
      await clearSingleChapterBook(other)
    }
  })

  test.describe('every other start leaves the view as it was (FR-008)', () => {
    test('the bar’s play, and the system media controls', async ({ page }) => {
      await recordMediaSessionHandlers(page)
      await listen(page)
      await collapsePlayer(page)

      const bar = player(page).locator('.player__bar')

      await bar.getByRole('button', { name: 'Пауза', exact: true }).click()
      await expect.poll(async () => (await audio(page)).paused).toBe(true)
      await bar.getByRole('button', { name: 'Відтворити', exact: true }).click()
      await expectPlaying(page)
      await expectFolded(page)

      await mediaSessionAction(page, 'pause')
      await expect.poll(async () => (await audio(page)).paused).toBe(true)
      await mediaSessionAction(page, 'play')
      await expectPlaying(page)
      await expectFolded(page)

      // And an open view stays open.
      await toggle(page).click()
      await expectOpen(page)
      await mediaSessionAction(page, 'pause')
      await expect.poll(async () => (await audio(page)).paused).toBe(true)
      await mediaSessionAction(page, 'play')
      await expectPlaying(page)
      await expectOpen(page)
    })

    test('«Продовжити слухати» on the front page', async ({ page, context }) => {
      await setPosition(context, BOOK, {
        chapterPosition: LONG_CHAPTER.position,
        offsetSeconds: 600,
        finished: false,
      })
      await page.goto('/')
      await waitForHydration(page)

      const button = page.locator('.landing__continue .continue__button').first()

      await button.click()
      await expectPlaying(page)
      await expectFolded(page)
    })

    test('a note’s play on the book page', async ({ page, context }) => {
      const created = await context.request.post(`/api/account/notes/${BOOK}`, {
        headers: await antiforgeryHeader(context),
        data: { chapterPosition: 1, offsetSeconds: 7, text: 'Для перевірки відкриття програвача' },
      })

      expect(created.status()).toBe(201)

      const { id } = (await created.json()) as { id: string }

      try {
        await openBook(page)
        await page
          .getByRole('main')
          .getByRole('button', { name: /^Слухати з 0:07, / })
          .first()
          .click()
        await expectPlaying(page)
        await expectFolded(page)
      } finally {
        await context.request.delete(`/api/account/notes/${BOOK}/${id}`, {
          headers: await antiforgeryHeader(context),
        })
      }
    })
  })

  test('a failure to load is said inside the view, under its heading', async ({ page }) => {
    await page.route(GRANT, (route) => route.fulfill({ status: 503 }))
    await openBook(page)
    await firstButton(page).click()

    await expectOpen(page)
    await expect(heading(page)).toBeFocused()
    const problem = player(page).locator('.player__stage .player__status')

    await expect(problem).toHaveText('Аудіо зараз недоступне. Спробуйте пізніше.')
    // Not live: the one status region outside the player already said it.
    await expect(problem).not.toHaveAttribute('aria-live', /./)
  })

  test('has no violations and no unmeasured contrast with the view opened this way', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await listen(page)
    await expect(heading(page)).toBeFocused()

    const { violations, incomplete } = await new AxeBuilder({ page })
      .include('section[aria-label="Програвач"]')
      .analyze()

    expect(violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])

    // The skip arrows' numbers are SVG text, which axe never measures
    // (CLAUDE.md), and the stage's text is over the blurred cover and measured on
    // pixels by player-contrast.spec.ts (018); no other contrast result may be
    // incomplete.
    const unmeasured = await uncheckedContrast(
      page,
      incomplete.map((result) => ({
        ...result,
        nodes: result.nodes.filter(
          (node) => !String(node.target.at(-1)).includes('.skip-icon__number'),
        ),
      })),
    )

    expect(unmeasured).toEqual([])
  })
})

test.describe('signed out', () => {
  test('«Слухати» is the disclosure and no view opens', async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()

    try {
      await page.goto(BOOK_PATH)
      await waitForHydration(page)
      await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeAttached()

      const button: Locator = firstButton(page)

      await button.click()
      await expect(button).toHaveAttribute('aria-expanded', 'true')
      await expect(player(page)).toHaveCount(0)
    } finally {
      await context.close()
    }
  })
})
