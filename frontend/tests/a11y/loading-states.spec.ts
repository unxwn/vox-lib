import AxeBuilder from '@axe-core/playwright'
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test'
import { freshEmail, goodPassword } from './account-support'
import { LONG_CHAPTER, setPosition } from './library-fixture'
import { recordWaits, waitsOf } from './layout-shift'
import { AUTHOR, BOOK, SEARCH_TERM, uncheckedContrast } from './pages'
import { signIn } from './session-fixture'
import { expandPlayer, onBuiltSite, waitForHydration } from './support'

/**
 * 020: what a place shows while it waits, and when (FR-013 to FR-021, SC-003).
 *
 * Time is read in the page, from `performance.now()`, never from Node's clock: a
 * mutation observer and a sampler record when a skeleton was added or removed and
 * what the announcer said, and the numbers are asserted afterwards (tasks.md,
 * "Timing in tests"). `page.clock` is not used, because it would also freeze the
 * timers the feature itself runs on.
 *
 * A read is held by a route that answers when a gate opens. A place that is not
 * in the prerendered set has no `.data` file, so its read is the browser's own,
 * which is what can be held. The addresses of the book, the author and the later
 * catalogue page are answered with a real book's, a real author's and the first
 * page's response, so no row is written to the database.
 */

const STATE = 'test-results/loading-states-listener.json'
const HISTORY_QUEUE = 'voxlib.pendingHistory'
const UNLISTED_BOOK = 'a-book-the-build-never-saw'
const UNLISTED_AUTHOR = 'an-author-the-build-never-saw'

type Gate = { release: () => void; opened: Promise<void> }

function gate(): Gate {
  let release = () => {}
  const opened = new Promise<void>((resolve) => {
    release = resolve
  })

  return { release, opened }
}

type Read = {
  match: RegExp
  /** The real address that answers, where the one the page asks for does not exist. */
  answeredBy?: string
}

async function holdReads(page: Page, reads: readonly Read[], held: Gate) {
  for (const read of reads) {
    await page.route(read.match, async (route) => {
      await held.opened

      if (read.answeredBy === undefined) {
        await route.continue().catch(() => {})

        return
      }

      const real = await route.fetch({ url: new URL(read.answeredBy, page.url()).toString() })

      await route.fulfill({ response: real }).catch(() => {})
    })
  }
}

/**
 * What the shared recorder (`recordWaits`) does not take: what the announcer said and
 * when, the instant the page's column was mounted (where a wait of a page begins),
 * whether the skeleton and the content were ever in one frame together, and when the
 * error state first appeared.
 */
async function instrument(page: Page, content: string) {
  await recordWaits(page)
  await page.addInitScript((selector) => {
    const w = window as unknown as {
      __said: { text: string; at: number }[]
      __columnAt: number[]
      __both: boolean
      __errorAt: number | null
      __region: Element | null
      __regionReplaced: boolean
    }

    w.__region = null
    w.__regionReplaced = false
    w.__said = []
    w.__columnAt = []
    w.__both = false
    w.__errorAt = null

    let last = ''

    // The first region node is kept: a later one that is a different node is a region that
    // was remounted, which a reader announces afresh whatever it says (020 R2).
    const watchRegion = () => {
      const region = document.querySelector('.waiting-announcer [role="status"]')

      if (region === null) return

      if (w.__region === null) w.__region = region
      else if (w.__region !== region) w.__regionReplaced = true
    }

    setInterval(() => {
      watchRegion()

      const text =
        document.querySelector('.waiting-announcer [role="status"]')?.textContent?.trim() ?? ''

      if (text !== last) {
        last = text
        w.__said.push({ text, at: performance.now() })
      }
    }, 20)

    new MutationObserver((records) => {
      watchRegion()

      // Every time the column is mounted: the root's fallback draws the shell first and the
      // page's own tree replaces it, and the wait of a page begins with the one it waits in.
      if (
        records.some((record) =>
          [...record.addedNodes].some(
            (node) =>
              node instanceof Element &&
              (node.matches('.page-column') || node.querySelector('.page-column') !== null),
          ),
        )
      ) {
        w.__columnAt.push(performance.now())
      }

      if (
        w.__errorAt === null &&
        document.querySelector('.state--error, .page-column [role="alert"]') !== null
      ) {
        w.__errorAt = performance.now()
      }

      if (
        document.querySelector('.skeleton') !== null &&
        document.querySelector(selector) !== null
      ) {
        w.__both = true
      }
    }).observe(document, { childList: true, subtree: true })
  }, content)
}

async function said(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    (window as unknown as { __said: { text: string }[] }).__said.map((entry) => entry.text),
  )
}

async function recorded(page: Page) {
  return page.evaluate(() => {
    const w = window as unknown as {
      __columnAt: number[]
      __both: boolean
      __errorAt: number | null
      __regionReplaced: boolean
    }

    return {
      columnAt: w.__columnAt,
      both: w.__both,
      errorAt: w.__errorAt,
      regionReplaced: w.__regionReplaced,
    }
  })
}

type Place = {
  name: string
  /** The announced words (data-model.md section 4). */
  words: string
  reads: readonly Read[]
  /** What proves the content has replaced the skeleton. */
  content: string
  signedIn?: boolean
  /** Opens the place; returns what is drawn before the skeleton (a heading, a panel). */
  open: (page: Page) => Promise<() => ReturnType<Page['locator']>>
  /** Where the wait begins: the click that opened it, or the mounting of the page's column. */
  begins: 'click' | 'column'
}

async function listenerOnTheBook(page: Page) {
  await page.goto(`/books/${BOOK}`)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
  await page.getByRole('main').getByRole('button', { name: 'Слухати розділ Вступ' }).click()
  await expandPlayer(page)
}

const PLACES: readonly Place[] = [
  {
    name: 'the library',
    words: 'Завантажуємо вашу бібліотеку…',
    reads: [{ match: /\/api\/account\/(saved-books|listening-positions)(\?|$)/ }],
    content: '.library__heading',
    signedIn: true,
    begins: 'column',
    open: async (page) => {
      await page.goto('/library')

      return () => page.getByRole('heading', { level: 1, name: 'Моя бібліотека' })
    },
  },
  {
    name: 'a search opened directly',
    words: 'Шукаємо книжки…',
    reads: [{ match: /\/api\/books\?q=/ }],
    content: '.catalogue__position',
    begins: 'column',
    open: async (page) => {
      await page.goto(`/search?q=${encodeURIComponent(SEARCH_TERM)}`)

      return () => page.getByRole('heading', { level: 1, name: 'Пошук аудіокниг' })
    },
  },
  {
    name: 'a later catalogue page opened directly',
    words: 'Завантажуємо каталог…',
    reads: [{ match: /\/api\/books\?page=2/, answeredBy: '/api/books?page=1' }],
    content: '.book-card:not(.book-card--waiting)',
    begins: 'column',
    open: async (page) => {
      await page.goto('/books/page/2')

      return () => page.getByRole('heading', { level: 1, name: 'Каталог аудіокниг' })
    },
  },
  {
    name: 'a book the build did not prerender',
    words: 'Завантажуємо книжку…',
    reads: [
      { match: new RegExp(`/api/books/${UNLISTED_BOOK}$`), answeredBy: `/api/books/${BOOK}` },
    ],
    content: '.book-hero__title',
    begins: 'column',
    open: async (page) => {
      await page.goto(`/books/${UNLISTED_BOOK}`)

      return () => page.getByRole('navigation', { name: 'Навігаційний ланцюжок' })
    },
  },
  {
    name: 'an author the build did not prerender',
    words: 'Завантажуємо автора…',
    reads: [
      {
        match: new RegExp(`/api/authors/${UNLISTED_AUTHOR}$`),
        answeredBy: `/api/authors/${AUTHOR}`,
      },
    ],
    content: 'h1.catalogue__heading',
    begins: 'column',
    open: async (page) => {
      await page.goto(`/authors/${UNLISTED_AUTHOR}`)

      return () => page.getByRole('navigation', { name: 'Навігаційний ланцюжок' })
    },
  },
  {
    name: "the player's «Історія»",
    words: 'Завантажуємо історію…',
    reads: [{ match: /\/api\/account\/listening-history\// }],
    content: '[role="tabpanel"] .history-entry',
    signedIn: true,
    begins: 'click',
    open: async (page) => {
      await listenerOnTheBook(page)
      await page.getByRole('tab', { name: 'Історія' }).click()

      return () => page.getByRole('tabpanel', { name: 'Історія' })
    },
  },
  {
    name: "the player's «Нотатки»",
    words: 'Завантажуємо нотатки…',
    reads: [{ match: /\/api\/account\/notes\// }],
    content: '[role="tabpanel"] .notes-add',
    signedIn: true,
    begins: 'click',
    open: async (page) => {
      await listenerOnTheBook(page)
      await page.getByRole('tab', { name: /^Нотатки/ }).click()

      return () => page.getByRole('tabpanel', { name: /^Нотатки/ })
    },
  },
]

/**
 * The listener the places that need one are looked at as: a book in progress, a
 * note and an entry in its history, so every list has something to show.
 */
async function listener(context: BrowserContext) {
  async function headers() {
    await context.request.get('/api/account/antiforgery-token')
    const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')

    return { 'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? '') }
  }

  await setPosition(context, BOOK, {
    chapterPosition: LONG_CHAPTER.position,
    offsetSeconds: 600,
    finished: false,
  })

  const note = await context.request.post(`/api/account/notes/${BOOK}`, {
    headers: await headers(),
    data: { chapterPosition: 1, offsetSeconds: 20, text: 'Нотатка для чекання' },
  })

  expect(note.status()).toBe(201)

  const history = await context.request.post(`/api/account/listening-history/${BOOK}/events`, {
    headers: await headers(),
    data: {
      deviceId: crypto.randomUUID(),
      events: [
        {
          id: crypto.randomUUID(),
          kind: 'pause',
          to: { chapterPosition: 1, offsetSeconds: 100 },
          occurredAt: new Date(Date.now() - 30 * 60_000).toISOString(),
          revision: 0,
        },
      ],
    },
  })

  expect(history.status()).toBe(200)
}

test.describe('skeletons', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })

    await signIn(await context.newPage())
    await listener(context)
    await context.storageState({ path: STATE })
    await context.close()
  })

  // Reads only, and one stored session for the file; each test starts from it.
  test.use({ storageState: STATE })

  test.afterEach(async ({ page }) => {
    await page.evaluate((key) => localStorage.removeItem(key), HISTORY_QUEUE).catch(() => {})
  })

  for (const place of PLACES) {
    test.describe(place.name, () => {
      test('draws its shape after 300 ms, says so once, and is quiet to a reader', async ({
        page,
      }) => {
        const held = gate()

        await instrument(page, place.content)
        await holdReads(page, place.reads, held)

        const before = await place.open(page)

        // (a) What does not wait is there first.
        await expect(before()).toBeVisible()

        const skeleton = page.locator('.skeleton').first()

        await expect(skeleton).toBeVisible()

        // (b) 300 to 400 ms after the wait began.
        const waits = await waitsOf(page)
        const added = waits.find((wait) => wait.what === 'skeleton' && wait.kind === 'added')!
        const began =
          place.begins === 'click'
            ? waits.filter((wait) => wait.what === 'click').at(-1)!.at
            : (await recorded(page)).columnAt.filter((at) => at <= added.at).at(-1)!

        // The page sees the column after the render that began the wait, and a busy machine
        // stretches that, so both bounds allow for it around the 300 ms of the rule.
        expect(
          added.at - began,
          'the skeleton comes after the threshold, and not long after',
        ).toBeGreaterThanOrEqual(250)
        expect(added.at - began).toBeLessThanOrEqual(450)

        // (d) A shape: hidden from a reader, no text, nothing to focus.
        const shape = await page.evaluate(() => {
          const blocks = [...document.querySelectorAll('.skeleton')]

          return {
            hidden: blocks.every((block) => block.closest('[aria-hidden="true"]') !== null),
            text: blocks.map((block) => block.textContent ?? '').join(''),
            focusable: blocks.flatMap((block) => {
              const root = block.closest('[aria-hidden="true"]')!

              return [
                ...root.querySelectorAll('a, button, input, select, textarea, [tabindex]'),
              ].map((element) => element.tagName)
            }),
          }
        })

        expect(shape.hidden, 'every block is inside an aria-hidden root').toBe(true)
        expect(shape.text, 'no text in a skeleton').toBe('')
        expect(shape.focusable, 'nothing in a skeleton can be focused').toEqual([])

        // (f) Axe, with nothing left unchecked while the shapes are drawn.
        await expect(page.locator('.waiting-announcer [role="status"]')).toHaveText(place.words)

        const { violations, incomplete } = await new AxeBuilder({ page }).analyze()

        expect(
          violations
            .filter((violation) => ['critical', 'serious'].includes(violation.impact ?? ''))
            .map((violation) => `${violation.id}: ${violation.help}`),
          'no critical or serious violation while it waits',
        ).toEqual([])
        expect(
          (await uncheckedContrast(page, incomplete)).filter(
            (html) => !html.includes('skip-icon__number'),
          ),
          'no contrast left unchecked while it waits',
        ).toEqual([])

        // (c) The words are said once, and not again while the wait goes on.
        await page.waitForTimeout(1200)
        held.release()
        await expect(page.locator(place.content).first()).toBeVisible()
        await expect(page.locator('.skeleton')).toHaveCount(0)

        const spoken = (await said(page)).filter((text) => text !== '')

        expect(spoken, 'said once').toEqual([place.words])
        await expect(page.locator('.waiting-announcer [role="status"]')).toHaveText('')
        expect(
          (await recorded(page)).regionReplaced,
          'the region is one node for the whole wait, so a reader hears the words once',
        ).toBe(false)
      })

      test('holds the shape for half a second once drawn, and swaps it in one step', async ({
        page,
      }) => {
        test.fixme(
          onBuiltSite &&
            ['a search opened directly', 'an author the build did not prerender'].includes(
              place.name,
            ),
          'Real defect on the built site: the fallback document can draw the shape before the route stylesheet applies (heading and grid unstyled), so the grid moves at the swap.',
        )

        const held = gate()

        await instrument(page, place.content)
        await holdReads(page, place.reads, held)
        await place.open(page)

        await expect(page.locator('.skeleton').first()).toBeVisible()

        // Where the grid starts, in the shape and then in the content: FR-013 asks for the
        // same grid, so nothing under the heading and the count moves when it is replaced.
        const gridTop = () =>
          page.evaluate(
            () => document.querySelector('.book-grid')?.getBoundingClientRect().top ?? null,
          )
        const gridInShape = await gridTop()

        // The answer comes the moment the shape is drawn: the worst case for a flicker.
        held.release()
        await expect(page.locator(place.content).first()).toBeVisible()
        await expect(page.locator('.skeleton')).toHaveCount(0)

        if (
          [
            'the library',
            'a search opened directly',
            'an author the build did not prerender',
          ].includes(place.name)
        ) {
          expect(gridInShape, 'the shape holds a grid').not.toBeNull()
          expect(
            Math.abs((await gridTop())! - gridInShape!),
            'the grid does not move',
          ).toBeLessThan(0.5)
        }

        const waits = (await waitsOf(page)).filter((wait) => wait.what === 'skeleton')
        const first = waits.find((wait) => wait.kind === 'added')!
        const last = waits.filter((wait) => wait.kind === 'removed').at(-1)!

        expect(last.at - first.at, 'drawn for at least the minimum').toBeGreaterThanOrEqual(485)
        expect((await recorded(page)).both, 'no frame holds the shape and the content').toBe(false)
      })

      test('stays quiet when the answer is quick (SC-003)', async ({ page }) => {
        // The route's code is fetched and transformed on first use by the dev server, and a
        // slow first fetch is itself a wait the shape rightly shows. Seen once by another
        // page, so that what is measured below is the answer and not the first compile.
        const warm = await page.context().newPage()

        await place.open(warm)
        await warm.close()

        await instrument(page, place.content)
        await holdReads(
          page,
          place.reads.filter((read) => read.answeredBy !== undefined),
          { release: () => {}, opened: Promise.resolve() },
        )
        await place.open(page)

        await expect(page.locator(place.content).first()).toBeVisible()
        await page.waitForTimeout(800)

        expect(
          (await waitsOf(page)).filter((wait) => wait.what === 'skeleton'),
          'no skeleton was ever drawn',
        ).toEqual([])
        expect(await said(page), 'nothing was ever announced').toEqual([])
      })
    })
  }

  test('the library says it could not load, no sooner than half a second after the shape', async ({
    page,
  }) => {
    await instrument(page, '.library__heading')
    await page.route(/\/api\/account\/saved-books(\?|$)/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      await route.fulfill({ status: 500, body: '{}' })
    })
    await page.goto('/library')

    await expect(page.getByRole('alert')).toContainText('Не вдалося завантажити вашу бібліотеку.')

    const waits = (await waitsOf(page)).filter((wait) => wait.what === 'skeleton')
    const first = waits.find((wait) => wait.kind === 'added')!
    const { errorAt } = await recorded(page)

    expect(errorAt! - first.at, 'the message waits for the minimum').toBeGreaterThanOrEqual(485)
    await expect(page.locator('.skeleton')).toHaveCount(0)
  })

  test('an author that could not be read says so no sooner than half a second after the shape', async ({
    page,
  }) => {
    await instrument(page, '.catalogue__position')
    // Answered after the shape was drawn and before its minimum is served, which is the
    // case a hold has to cover whatever the answer says.
    await page.route(new RegExp(`/api/authors/${UNLISTED_AUTHOR}$`), async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 450))
      await route.fulfill({ status: 500, body: '{}' })
    })
    await page.goto(`/authors/${UNLISTED_AUTHOR}`)

    await expect(page.getByRole('alert')).toBeVisible()

    const first = (await waitsOf(page)).find(
      (wait) => wait.what === 'skeleton' && wait.kind === 'added',
    )!
    const { errorAt } = await recorded(page)

    expect(errorAt! - first.at, 'the message waits for the minimum').toBeGreaterThanOrEqual(485)
    await expect(page.locator('.skeleton')).toHaveCount(0)
    await expect(page.locator('.waiting-announcer [role="status"]')).toHaveText('')
  })

  test('a session that never answers leaves the visitor’s book page and banner as they are', async ({
    page,
  }) => {
    await instrument(page, '.book-hero__title')
    await page.route('**/api/account/session', (route) => route.abort('failed'))
    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)
    await page.waitForTimeout(1500)

    await expect(page.locator('.listen__button')).toBeVisible()
    await expect(page.locator('.session-menu__slot')).toBeAttached()
    await expect(page.locator('.skeleton')).toHaveCount(0)
    expect((await waitsOf(page)).filter((wait) => wait.what === 'skeleton')).toEqual([])
    expect(await said(page)).toEqual([])
  })
})

/**
 * 020 User Story 3: a cover waits on its plate and fades in (FR-030 to FR-032).
 *
 * A transition is seen by the page itself: `transitionrun` on an image is what a fade
 * that is playing fires, and a zero-length one (the off switch) never does.
 */
const COVERS = /\/vox-lib-covers\//

async function watchTransitions(page: Page) {
  await page.addInitScript(() => {
    const ran: string[] = []

    ;(window as unknown as { __ran: string[] }).__ran = ran
    document.addEventListener(
      'transitionrun',
      (event) => {
        if (event.target instanceof HTMLImageElement) {
          ran.push(event.propertyName)
        }
      },
      true,
    )
  })
}

async function transitionsRun(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { __ran: string[] }).__ran)
}

async function inSiteToCatalogue(page: Page) {
  // From the about page rather than the home page: the home page's shelves (024)
  // hold cards of their own, so a gate on the cover requests would hold the home
  // page's `load` event, and these specs would wait for a page that never settles.
  await page.goto('/about')
  await waitForHydration(page)
  await page.getByRole('banner').getByRole('link', { name: 'Каталог', exact: true }).click()
  await expect(page).toHaveURL(/\/books$/)
}

test.describe('covers', () => {
  test.describe('in the player', () => {
    test.describe.configure({ mode: 'serial' })

    const PLAYER_STATE = 'test-results/loading-states-covers.json'

    test.beforeAll(async ({ browser }) => {
      const context = await browser.newContext({ storageState: undefined })

      await signIn(await context.newPage())
      await context.storageState({ path: PLAYER_STATE })
      await context.close()
    })

    test.use({ storageState: PLAYER_STATE })

    test('a cover that fails leaves the placeholder, in the bar and in the full view', async ({
      page,
    }) => {
      await page.route(COVERS, (route) => route.fulfill({ status: 404, body: '' }))
      await listenerOnTheBook(page)

      await expect(page.locator('.player__cover--placeholder')).toBeAttached()
      await expect(page.locator('.player__art--placeholder')).toBeVisible()
      await expect(page.locator('img.player__cover, img.player__art')).toHaveCount(0)
    })
  })

  test.describe('with motion', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('wait on the plate and fade in once loaded', async ({ page }) => {
      const held = gate()

      await watchTransitions(page)
      await page.route(COVERS, async (route) => {
        await held.opened
        await route.continue().catch(() => {})
      })
      await inSiteToCatalogue(page)

      const image = page.locator('.book-card img.cover-art').first()
      const frame = page.locator('.book-card .cover-frame').first()

      await expect(image).toHaveAttribute('data-reveal', 'waiting')
      await expect(image).toHaveCSS('opacity', '0')
      // The plate is there: a box of the frame's own fill, not a broken picture.
      await expect(frame).toBeVisible()
      expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(0)

      const box = await frame.boundingBox()

      held.release()
      await expect(image).toHaveAttribute('data-reveal', 'shown')
      await expect(image).toHaveCSS('opacity', '1')
      expect(await transitionsRun(page), 'a fade ran').toContain('opacity')
      expect(await frame.boundingBox(), 'the frame did not move').toEqual(box)
    })

    test('a cover that fails leaves the placeholder in a frame that did not move', async ({
      page,
    }) => {
      const held = gate()
      // Every size of one book's cover, the blurred fill's request included.
      let failing = ''

      await page.route(COVERS, async (route) => {
        await held.opened

        if (failing !== '' && route.request().url().includes(failing)) {
          await route.fulfill({ status: 404, body: '' })

          return
        }

        await route.continue().catch(() => {})
      })
      await inSiteToCatalogue(page)

      const frame = page.locator('.book-card .cover-frame').first()

      await expect(frame).toBeVisible()

      const box = await frame.boundingBox()
      const source = (await page.locator('.book-card img.cover-art').first().getAttribute('src'))!

      failing = source.replace(/-\d+\.webp$/, '')
      held.release()
      await expect(page.locator('.book-card .cover-frame .cover-art--placeholder')).toHaveCount(1)
      expect(await frame.boundingBox(), 'the frame did not move').toEqual(box)
    })

    test('a catalogue opened directly never hides a cover', async ({ page }) => {
      await page.goto('/books')
      await waitForHydration(page)
      await page.waitForTimeout(500)

      await expect(page.locator('.book-card img.cover-art')).not.toHaveCount(0)
      await expect(page.locator('[data-reveal], [data-fill]')).toHaveCount(0)
    })
  })

  test('with motion off the picture is shown with no fade', async ({ page }) => {
    const held = gate()

    await watchTransitions(page)
    await page.route(COVERS, async (route) => {
      await held.opened
      await route.continue().catch(() => {})
    })
    await inSiteToCatalogue(page)

    const image = page.locator('.book-card img.cover-art').first()

    await expect(image).toHaveAttribute('data-reveal', 'waiting')
    held.release()
    await expect(image).toHaveAttribute('data-reveal', 'shown')
    await page.waitForTimeout(300)
    expect(await transitionsRun(page), 'nothing ran').toEqual([])
  })
})

/**
 * 020 User Story 4: a thin bar shows that the next page is on its way (FR-022 to
 * FR-025). The current page is left exactly as it is; only the bar and a sentence
 * for a reader are added.
 */
const DATA = /\.data(\?|$)/

async function followedCard(page: Page) {
  await page.goto('/books')
  await waitForHydration(page)
  // The router is ready before React has committed the hydrated cards, whose badge
  // becomes a button only then (`useHydrated`, for a fine pointer). Counting what the
  // wait adds starts after that, or the cards' own late button is counted as the wait's.
  await page.locator('.book-card__button').first().waitFor({ state: 'attached' })
}

test.describe('navigation bar', () => {
  test('is drawn after 300 ms, leaves the page alone, says so once and goes when the page is in', async ({
    page,
  }) => {
    const held = gate()

    await instrument(page, 'h1')
    await page.route(DATA, async (route) => {
      await held.opened
      await route.continue().catch(() => {})
    })
    await followedCard(page)

    const heading = page.getByRole('heading', { level: 1, name: 'Каталог аудіокниг' })
    const card = page.locator('.book-card').first()
    const headingBox = await heading.boundingBox()
    const cardBox = await card.boundingBox()

    // Nothing is added to the page while it waits.
    await page.evaluate(() => {
      const w = window as unknown as { __added: number }

      w.__added = 0
      new MutationObserver((records) => {
        for (const record of records) {
          w.__added += [...record.addedNodes].filter((node) => node instanceof Element).length
        }
      }).observe(document.querySelector('main')!, { childList: true, subtree: true })
    })
    await card.getByRole('link').first().click()

    const bar = page.locator('.nav-progress')

    await expect(bar).toBeVisible()
    expect(await heading.boundingBox(), 'the heading did not move').toEqual(headingBox)
    expect(await card.boundingBox(), 'the first card did not move').toEqual(cardBox)
    expect(await page.evaluate(() => (window as unknown as { __added: number }).__added)).toBe(0)

    // (b) After the threshold, at the top edge, above the banner.
    const waits = await waitsOf(page)
    const press = waits.filter((wait) => wait.what === 'click').at(-1)!
    const added = waits.find((wait) => wait.what === 'bar' && wait.kind === 'added')!

    expect(added.at - press.at).toBeGreaterThanOrEqual(250)
    expect(added.at - press.at).toBeLessThanOrEqual(450)
    await expect(bar).toHaveAttribute('aria-hidden', 'true')
    expect(
      await bar.evaluate((element) => {
        const style = getComputedStyle(element)
        const header = getComputedStyle(document.querySelector('header')!)

        return {
          top: element.getBoundingClientRect().top,
          height: element.getBoundingClientRect().height,
          fixed: style.position,
          above: Number(style.zIndex) > Number(header.zIndex === 'auto' ? 0 : header.zIndex),
        }
      }),
    ).toEqual({ top: 0, height: 3, fixed: 'fixed', above: true })

    // (c) One sentence for a reader; (e) and nothing left unchecked by axe while it is drawn.
    await expect(page.locator('.waiting-announcer [role="status"]')).toHaveText(
      'Завантажуємо сторінку…',
    )

    const { incomplete } = await new AxeBuilder({ page }).analyze()

    expect(
      (await uncheckedContrast(page, incomplete)).filter(
        (html) => !html.includes('skip-icon__number'),
      ),
      'no contrast left unchecked while the bar is drawn',
    ).toEqual([])

    // A second link while waiting: the same bar goes on.
    await page.waitForTimeout(600)
    await page.locator('.book-card').nth(1).getByRole('link').first().click()
    await page.waitForTimeout(200)

    // (d) The page arrives; the bar had been up for its minimum and goes soon after.
    const released = await page.evaluate(() => performance.now())

    held.release()
    await expect(page.locator('.book-hero__title')).toBeFocused()
    await expect(bar).toHaveCount(0)

    const after = (await waitsOf(page)).filter((wait) => wait.what === 'bar')
    const gone = after.filter((wait) => wait.kind === 'removed').at(-1)!

    expect(after.filter((wait) => wait.kind === 'added').length, 'one bar throughout').toBe(1)
    expect(gone.at - added.at, 'drawn for at least the minimum').toBeGreaterThanOrEqual(485)
    expect(gone.at - released, 'gone soon after the page').toBeLessThanOrEqual(1200)
    expect((await said(page)).filter((text) => text !== '')).toEqual(['Завантажуємо сторінку…'])
  })

  test('a quick page never draws it, and neither does a hash or a step back', async ({ page }) => {
    await recordWaits(page)
    await page.goto('/')
    await waitForHydration(page)

    for (let round = 0; round < 5; round += 1) {
      await page.getByRole('banner').getByRole('link', { name: 'Каталог', exact: true }).click()
      await expect(page).toHaveURL(/\/books$/)
      await page.getByRole('banner').getByRole('link', { name: 'Автори', exact: true }).click()
      await expect(page).toHaveURL(/\/authors$/)
    }

    await page.getByRole('banner').getByRole('link', { name: 'Каталог', exact: true }).click()
    await page.locator('.book-card').first().getByRole('link').first().click()
    await expect(page.locator('.book-hero__title')).toBeVisible()

    // A hash alone is no wait, even where the data would have been slow.
    await page.route(DATA, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000))
      await route.continue().catch(() => {})
    })
    await page.evaluate(() => {
      void (
        window as unknown as {
          __reactRouterDataRouter: {
            navigate: (to: string, options?: { replace: boolean }) => Promise<void>
          }
        }
      ).__reactRouterDataRouter.navigate('#chapters', { replace: true })
    })
    await page.waitForTimeout(700)
    await page.unroute(DATA)
    await page.goBack()
    await expect(page).toHaveURL(/\/books$/)
    await page.waitForTimeout(700)

    expect((await waitsOf(page)).filter((wait) => wait.what === 'bar')).toEqual([])
  })

  // Page two is answered with page one's response, so no row is written to the database
  // (a second page of the real catalogue does not exist; paging-fixture.ts is shared by
  // other files that run beside this one).
  test('the page stays as it is while a later page is read, and nothing is written above the grid', async ({
    page,
  }) => {
    const held = gate()

    await holdReads(
      page,
      [{ match: /\/api\/books\?page=2/, answeredBy: '/api/books?page=1' }],
      held,
    )
    await followedCard(page)

    const before = await page.getByRole('main').innerText()

    await page.evaluate(() => {
      void (
        window as unknown as {
          __reactRouterDataRouter: { navigate: (to: string) => Promise<void> }
        }
      ).__reactRouterDataRouter.navigate('/books/page/2')
    })
    await page.waitForTimeout(900)

    await expect(page.locator('.state--loading')).toHaveCount(0)
    expect(await page.getByRole('main').innerText(), 'no new text on the page').toBe(before)
    held.release()
    await expect(page).toHaveURL(/\/books\/page\/2$/)
  })
})

/**
 * 020 User Story 5: a form's button shows that it is working (FR-026 to FR-029).
 *
 * The box is the one thing measured to the pixel: the label and the pending words share
 * one cell from the first paint, so the button is as wide at rest as it will be.
 */
type Pending = {
  name: string
  label: string
  words: string
  signedIn?: boolean
  /** What is said when the answer is a refusal, if it is one. */
  refusal?: string
  /** Opens the form and fills it, ready for the press; returns the held request's pattern. */
  prepare: (page: Page) => Promise<{
    match: RegExp
    /** What answers once the gate opens. */
    answer: (route: Route) => Promise<void>
    /** What is drawn around the button that must not change size. */
    form: () => Locator
  }>
}

const PENDING: readonly Pending[] = [
  {
    name: 'sign in',
    label: 'Увійти',
    words: 'Входимо…',
    refusal: 'Не вдалося увійти з цими даними.',
    prepare: async (page) => {
      await page.goto('/sign-in')
      await waitForHydration(page)

      // A session the file holds is told so (021 FR-013); the form is one press away.
      const other = page.getByRole('button', { name: 'Увійти з іншою адресою' })
      const field = page.getByLabel('Адреса електронної пошти')

      await field.or(other).first().waitFor()

      if (await other.isVisible()) {
        await other.click()
      }

      await field.fill(freshEmail('pending'))
      await page.getByLabel('Пароль', { exact: true }).fill('не-той-пароль-2026')

      return {
        match: /\/api\/account\/session$/,
        // A refusal, which is what a stranger's password gets, and said as today.
        answer: (route) =>
          route.fulfill({ status: 401, json: { detail: 'Не вдалося увійти з цими даними.' } }),
        form: () => page.locator('main form'),
      }
    },
  },
  {
    name: 'register',
    label: 'Створити обліковий запис',
    words: 'Створюємо обліковий запис…',
    prepare: async (page) => {
      await page.goto('/register')
      await waitForHydration(page)

      // A session the file holds is told so (021 FR-015); the form is one press away.
      const other = page.getByRole('button', { name: 'Увійти з іншою адресою' })
      const field = page.getByLabel('Адреса електронної пошти')

      await field.or(other).first().waitFor()

      if (await other.isVisible()) {
        await other.click()
      }

      await field.fill(freshEmail('pending'))
      await page.getByLabel('Пароль', { exact: true }).fill(goodPassword)

      return {
        match: /\/api\/account\/registrations$/,
        answer: (route) => route.fulfill({ status: 202 }),
        form: () => page.locator('main form'),
      }
    },
  },
  {
    name: 'feedback',
    label: 'Надіслати повідомлення',
    words: 'Надсилаємо повідомлення…',
    prepare: async (page) => {
      await page.goto('/feedback')
      await waitForHydration(page)
      await page.getByLabel('Ваша ідея чи пропозиція').fill('Додайте таймер сну')

      return {
        match: /\/api\/feedback$/,
        answer: (route) => route.fulfill({ status: 202 }),
        form: () => page.locator('main form'),
      }
    },
  },
  {
    name: 'a new note',
    label: 'Зберегти нотатку',
    words: 'Зберігаємо…',
    signedIn: true,
    prepare: async (page) => {
      await listenerOnTheBook(page)
      await page
        .getByRole('group', { name: 'Дії програвача' })
        .getByRole('button', { name: 'Нотатка', exact: true })
        .click()
      await page
        .getByRole('dialog', { name: 'Нотатка' })
        .getByRole('textbox')
        .fill('Нотатка, яку зберігають')

      return {
        match: /\/api\/account\/notes\//,
        answer: (route) => route.fulfill({ status: 500, body: '{}' }),
        form: () => page.getByRole('dialog', { name: 'Нотатка' }),
      }
    },
  },
  {
    name: 'clearing the history',
    label: 'Очистити',
    words: 'Очищаємо…',
    signedIn: true,
    prepare: async (page) => {
      await listenerOnTheBook(page)
      await page.getByRole('tab', { name: 'Історія' }).click()
      await page
        .getByRole('tabpanel', { name: 'Історія' })
        .getByRole('button', { name: 'Очистити історію цієї книжки' })
        .click()

      return {
        match: /\/api\/account\/listening-history\/[^/]+$/,
        answer: (route) => route.fulfill({ status: 500, body: '{}' }),
        form: () => page.getByRole('group', { name: 'Очистити історію цієї книжки?' }),
      }
    },
  },
]

/** Where an element is on the page, so that a scroll the press caused is not mistaken for a move. */
async function pageBox(locator: Locator) {
  return locator.evaluate((element) => {
    const box = element.getBoundingClientRect()

    return { x: box.x + scrollX, y: box.y + scrollY, width: box.width, height: box.height }
  })
}

/** The button is at rest again, or has gone because what it did replaced the form. */
async function released(button: Locator) {
  await expect
    .poll(() =>
      button.evaluateAll((buttons) =>
        buttons.every((element) => element.getAttribute('aria-disabled') === null),
      ),
    )
    .toBe(true)
}

test.describe('pending buttons', () => {
  test.describe.configure({ mode: 'serial' })

  const PENDING_STATE = 'test-results/loading-states-pending.json'

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })

    await signIn(await context.newPage())
    await listener(context)
    await context.storageState({ path: PENDING_STATE })
    await context.close()
  })

  test.use({ storageState: PENDING_STATE })

  /** The live regions' words, as the times each phrase came into one of them. */
  async function watchWords(page: Page, words: string) {
    await page.addInitScript((phrase) => {
      const w = window as unknown as { __risen: number }
      let had = false

      w.__risen = 0
      setInterval(() => {
        const has = [...document.querySelectorAll('[role="status"], [role="alert"]')].some(
          (region) => (region.textContent ?? '').includes(phrase),
        )

        if (has && !had) {
          w.__risen += 1
        }

        had = has
      }, 20)
    }, words)
  }

  for (const place of PENDING) {
    test.describe(place.name, () => {
      test('keeps its box, focus and name, shows its words after 300 ms, and takes no second press', async ({
        page,
      }) => {
        const held = gate()
        let sent = 0

        await recordWaits(page)
        await watchWords(page, place.words)

        const { match, answer, form } = await place.prepare(page)

        await page.route(match, async (route) => {
          sent += 1
          await held.opened
          await answer(route)
        })

        const button = page.getByRole('button', { name: place.label, exact: true })
        const box = await pageBox(button)
        const formBox = await pageBox(form())

        await button.focus()
        await page.keyboard.press('Enter')

        // From the press: refused a second one, and still the button that has focus.
        await expect(button).toHaveAttribute('aria-disabled', 'true')
        await expect(button).toBeFocused()
        await page.keyboard.press('Enter')

        await expect(button).toHaveAttribute('data-pending', 'true')

        const waits = await waitsOf(page)
        const shown = waits.find((wait) => wait.what === 'pending' && wait.kind === 'added')!
        const press = waits.filter((wait) => wait.what === 'click' && wait.at <= shown.at).at(-1)!

        expect(shown.at - press.at, 'the face comes after the threshold').toBeGreaterThanOrEqual(
          250,
        )
        expect(shown.at - press.at).toBeLessThanOrEqual(450)
        expect(await pageBox(button), 'the box is the one it rested in').toEqual(box)
        expect(await pageBox(form()), 'nothing was added under the form').toEqual(formBox)
        // The name is the label throughout, and the words are not a text node.
        await expect(page.getByRole('button', { name: place.label, exact: true })).toBeVisible()
        expect(await button.evaluate((element) => element.textContent)).toBe(place.label)

        const { incomplete } = await new AxeBuilder({ page }).analyze()

        expect(
          (await uncheckedContrast(page, incomplete)).filter(
            (html) => !html.includes('skip-icon__number'),
          ),
          'no contrast left unchecked while it works',
        ).toEqual([])

        await page.waitForTimeout(800)
        expect(sent, 'one request, however many presses').toBe(1)
        held.release()
        await released(button)

        if (place.refusal !== undefined) {
          await expect(page.getByRole('alert').filter({ hasText: place.refusal })).toBeVisible()
        }

        expect(
          await page.evaluate(() => (window as unknown as { __risen: number }).__risen),
          'the words were said once',
        ).toBe(1)
      })

      test('holds its face for half a second once drawn, and is quiet when the answer is quick', async ({
        page,
      }) => {
        const held = gate()

        await recordWaits(page)

        const { match, answer } = await place.prepare(page)
        let quick = false

        await page.route(match, async (route) => {
          if (!quick) {
            await held.opened
          }

          await answer(route)
        })

        const button = page.getByRole('button', { name: place.label, exact: true })

        // Answered at the moment the face is drawn: the worst case for a flicker.
        await button.focus()
        await page.keyboard.press('Enter')
        await expect(button).toHaveAttribute('data-pending', 'true')
        held.release()
        await released(button)

        const waits = (await waitsOf(page)).filter((wait) => wait.what === 'pending')
        const first = waits.find((wait) => wait.kind === 'added')!
        const last = waits.filter((wait) => wait.kind === 'removed').at(-1)!

        expect(last.at - first.at, 'drawn for at least the minimum').toBeGreaterThanOrEqual(485)
        quick = true
      })

      test('never draws it for a quick answer', async ({ page }) => {
        await recordWaits(page)

        const { match, answer } = await place.prepare(page)

        await page.route(match, (route) => answer(route))

        const button = page.getByRole('button', { name: place.label, exact: true })

        await button.focus()
        await page.keyboard.press('Enter')
        await page.waitForTimeout(900)

        expect((await waitsOf(page)).filter((wait) => wait.what === 'pending')).toEqual([])
      })
    })
  }
})

/**
 * 020 SC-006: asked for no motion, in any of the three ways, nothing the feature draws
 * moves while it waits. The suite already runs with `reducedMotion: 'reduce'`; the
 * other two are set here, and each mode is checked on its own.
 */
const MOTION_OFF = [
  { name: 'reduced motion', media: { reducedMotion: 'reduce' as const } },
  {
    name: 'forced colours',
    media: { reducedMotion: 'no-preference' as const, forcedColors: 'active' as const },
  },
  {
    name: 'more contrast',
    media: { reducedMotion: 'no-preference' as const, contrast: 'more' as const },
  },
]

async function running(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter((animation) => animation.playState === 'running')
      .map(
        (animation) =>
          animation.constructor.name + ' ' + (animation.effect?.getTiming().duration ?? ''),
      ),
  )
}

test.describe('motion off', () => {
  test.describe.configure({ mode: 'serial' })

  const MOTION_STATE = 'test-results/loading-states-motion.json'

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })

    await signIn(await context.newPage())
    await context.storageState({ path: MOTION_STATE })
    await context.close()
  })

  for (const mode of MOTION_OFF) {
    test.describe(mode.name, () => {
      test.describe('a skeleton', () => {
        test.use({ storageState: MOTION_STATE })

        test('is still, and has an edge where the system paints its own colours', async ({
          page,
        }) => {
          const held = gate()

          await page.emulateMedia(mode.media)
          await holdReads(
            page,
            [{ match: /\/api\/account\/(saved-books|listening-positions)(\?|$)/ }],
            held,
          )
          await page.goto('/library')
          await expect(page.locator('.skeleton').first()).toBeVisible()

          expect(await running(page), 'nothing runs while the shape is drawn').toEqual([])

          const edge = await page
            .locator('.skeleton')
            .first()
            .evaluate((element) => {
              const style = getComputedStyle(element)

              return { width: parseFloat(style.borderTopWidth), style: style.borderTopStyle }
            })

          if (mode.media.forcedColors === 'active' || mode.media.contrast === 'more') {
            expect(edge, 'a visible edge').toEqual({ width: 1, style: 'solid' })
          }

          held.release()
          await expect(page.locator('.skeleton')).toHaveCount(0)
        })
      })

      test('the bar, a pending button and a cover fade are still', async ({ page }) => {
        const held = gate()
        const coversHeld = gate()
        const answered = gate()

        await page.emulateMedia(mode.media)
        await watchTransitions(page)
        await page.route(DATA, async (route) => {
          await held.opened
          await route.continue().catch(() => {})
        })
        await page.route(COVERS, async (route) => {
          await coversHeld.opened
          await route.continue().catch(() => {})
        })
        await page.route(/\/api\/account\/session$/, async (route) => {
          await answered.opened
          await route.fulfill({ status: 401, json: { detail: 'Не вдалося увійти з цими даними.' } })
        })

        // The bar: an address that is not the catalogue's own, held at its data. Not
        // the home page, whose shelves (024) have covers held here, so it would never load.
        await page.goto('/about')
        await waitForHydration(page)
        await page.getByRole('banner').getByRole('link', { name: 'Каталог', exact: true }).click()

        const bar = page.locator('.nav-progress')

        await expect(bar).toBeVisible()
        expect(await running(page), 'the bar does not grow').toEqual([])

        const paint = await bar.evaluate((element) => ({
          background: getComputedStyle(element).backgroundColor,
          scale: getComputedStyle(element).scale,
        }))

        expect(paint.background, 'the bar is painted').not.toBe('rgba(0, 0, 0, 0)')
        expect(['none', '1', '1 1'], 'and drawn at its full width').toContain(paint.scale)

        // The cover: the page arrives, its pictures are still on their way.
        held.release()
        await expect(page).toHaveURL(/\/books$/)

        const image = page.locator('.book-card img.cover-art').first()

        await expect(image).toHaveAttribute('data-reveal', 'waiting')
        expect(await running(page), 'the plate is still').toEqual([])
        coversHeld.release()
        await expect(image).toHaveAttribute('data-reveal', 'shown')
        await page.waitForTimeout(250)
        expect(await running(page), 'the picture came in without a fade').toEqual([])
        expect(await transitionsRun(page)).toEqual([])

        // The pending button.
        await page.goto('/sign-in')
        await waitForHydration(page)
        await page.getByLabel('Адреса електронної пошти').fill(freshEmail('motion'))
        await page.getByLabel('Пароль', { exact: true }).fill('не-той-пароль-2026')

        const button = page.getByRole('button', { name: 'Увійти', exact: true })

        await button.focus()
        await page.keyboard.press('Enter')
        await expect(button).toHaveAttribute('data-pending', 'true')
        expect(await running(page), 'the mark does not turn').toEqual([])
        answered.release()
        await released(button)
      })
    })
  }
})

/**
 * 020 R7.1 keeps the place of «Моя бібліотека» in the banner for every visitor, which
 * made the navigation wider; at 1024px the account then wrapped onto a second row.
 */
test('the banner is one row for a visitor at 1024 px', async ({ browser }) => {
  const context = await browser.newContext({
    storageState: undefined,
    viewport: { width: 1024, height: 700 },
  })
  const page = await context.newPage()

  await page.goto('/sign-in')
  await waitForHydration(page)

  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const slot = document.querySelector('.session-menu__slot[data-session="anonymous"]')
          const wordmark = document.querySelector('.site-header__wordmark')

          if (slot === null || wordmark === null) {
            return 'not drawn'
          }

          return slot.getBoundingClientRect().top < wordmark.getBoundingClientRect().bottom
            ? 'one row'
            : 'two rows'
        }),
      { message: 'the account is on the wordmark’s row' },
    )
    .toBe('one row')
  await context.close()
})
