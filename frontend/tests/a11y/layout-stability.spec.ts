import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { LONG_CHAPTER, setPosition, setSaved } from './library-fixture'
import { AUTHOR, BOOK, SEARCH_TERM } from './pages'
import { freshSession, signIn } from './session-fixture'
import { holdPersonalReads, recordShifts, shiftsOf, warmFonts } from './layout-shift'
import { waitForHydration } from './support'

/**
 * 020 User Story 1: nothing moves when the site learns who is looking (FR-001 to
 * FR-012, FR-033, SC-001, SC-002).
 *
 * The measure is the browser's own layout shift entries, which include every
 * node, so a failure names the one that moved (020 R12). Every personal read is
 * held back for a second and a half, then released together, which is the worst
 * case for a jump: the page has been drawn for everyone, and the personal parts
 * arrive at once. The tolerance is zero. A shift is fixed by keeping the place of
 * the thing that arrived, never by raising it.
 *
 * The suite's motion is off (`reducedMotion: 'reduce'`), so a fade that is still
 * running when the page is measured cannot be mistaken for anything else; a fade
 * moves nothing anyway, which is why only opacity is ever animated for an arrival.
 */

const STATE = 'test-results/layout-stability-listener.json'
const HISTORY_QUEUE = 'voxlib.pendingHistory'

type Place = {
  name: string
  path: string
  /** What this page shows only to the listener, besides the avatar. */
  personal?: (page: Page) => Promise<void>
  /**
   * What the page waits for by itself, apart from who is looking: a search reads its
   * own results. When that read is slow the skeleton is drawn and then replaced by
   * results of another size, which is not what these specs measure, so what moved
   * before this shows is forgotten.
   */
  own?: string
  widths: readonly (readonly [number, number])[]
}

const DESKTOP = [1440, 900] as const
const PHONE = [390, 844] as const
const TABLET = [1024, 768] as const

const PLACES: readonly Place[] = [
  {
    name: 'the landing page',
    path: '/',
    widths: [DESKTOP, PHONE],
    personal: async (page) => {
      await expect(page.getByRole('heading', { name: 'Продовжити слухати' })).toBeVisible()
    },
  },
  { name: 'the catalogue', path: '/books', widths: [DESKTOP, PHONE] },
  {
    name: 'a book page',
    path: `/books/${BOOK}`,
    widths: [DESKTOP, TABLET, PHONE],
    personal: async (page) => {
      await expect(page.locator('.listen__button')).toContainText('Продовжити')
      await expect(page.locator('.listen__secondary')).toHaveText('Слухати з початку')
      await expect(page.locator('.book-progress')).toContainText('Прослухано')
      await expect(page.locator('.chapters__stopped')).toHaveText('Ви зупинилися тут')
      await expect(page.getByRole('heading', { name: 'Мої нотатки' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Історія прослуховування' })).toBeVisible()
    },
  },
  { name: "an author's page", path: `/authors/${AUTHOR}`, widths: [DESKTOP, PHONE] },
  { name: 'the author index', path: '/authors', widths: [DESKTOP, PHONE] },
  { name: 'the library', path: '/library', widths: [DESKTOP, PHONE] },
  {
    name: 'a search',
    path: `/search?q=${encodeURIComponent(SEARCH_TERM)}`,
    widths: [DESKTOP, PHONE],
    own: '.catalogue__position',
  },
]

async function measure(page: Page, place: Place, listener: boolean) {
  await warmFonts(page)
  await recordShifts(page)

  const { release } = await holdPersonalReads(page)

  await page.goto(place.path)
  await waitForHydration(page)

  if (place.own !== undefined) {
    await expect(page.locator(place.own).first()).toBeVisible()
    await page.waitForTimeout(100)
    await page.evaluate(() => {
      ;(window as unknown as { __shifts: unknown[] }).__shifts.length = 0
    })
  }

  await page.waitForTimeout(1500)
  release()

  // The slot, not the link or the avatar in it: the banner's account is in the
  // drawer on a phone, where the slot is not drawn but still answers.
  await expect(
    page.locator(`.session-menu__slot[data-session="${listener ? 'signedIn' : 'anonymous'}"]`),
  ).toBeAttached()

  if (listener) {
    await place.personal?.(page)
  }

  await page.waitForTimeout(1000)

  const shifts = await shiftsOf(page)

  expect(
    shifts.map((shift) => `${shift.value.toFixed(4)} ${shift.sources.join(' | ')}`),
    `layout shifts on ${place.name}`,
  ).toEqual([])
}

for (const [width, height] of [DESKTOP, TABLET, PHONE]) {
  test.describe(`as a visitor, at ${width} px`, () => {
    test.use({ viewport: { width, height } })

    for (const place of PLACES.filter((candidate) => candidate.widths.some(([w]) => w === width))) {
      test(`${place.name} does not move`, async ({ page }) => {
        await measure(page, place, false)
      })
    }
  })
}

test.describe('as a listener', () => {
  test.describe.configure({ mode: 'serial' })

  async function antiforgery(context: BrowserContext) {
    await context.request.get('/api/account/antiforgery-token')
    const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')

    return { 'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? '') }
  }

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })

    await signIn(await context.newPage())
    // More than an hour in, in the book's long chapter: the offer says
    // «Продовжити: Частина 1, розділ 1, 1 година …», the widest words the button has.
    await setPosition(context, BOOK, {
      chapterPosition: LONG_CHAPTER.position,
      offsetSeconds: 4000,
      finished: false,
    })
    await setSaved(context, BOOK, true)

    const note = await context.request.post(`/api/account/notes/${BOOK}`, {
      headers: await antiforgery(context),
      data: { chapterPosition: 1, offsetSeconds: 20, text: 'Нотатка для вимірювання' },
    })

    expect(note.status()).toBe(201)

    const history = await context.request.post(`/api/account/listening-history/${BOOK}/events`, {
      headers: await antiforgery(context),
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

    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  // Each test its own session: a test that signs in again would end the one the
  // stored state names (session-fixture.ts). These only read, but the cookie is
  // renewed under them, so the state is kept honest the same way.
  test.afterEach(async ({ page }) => {
    await page.evaluate((key) => localStorage.removeItem(key), HISTORY_QUEUE).catch(() => {})
  })

  for (const [width, height] of [DESKTOP, TABLET, PHONE]) {
    test.describe(`at ${width} px`, () => {
      test.use({ viewport: { width, height } })

      for (const place of PLACES.filter((candidate) =>
        candidate.widths.some(([w]) => w === width),
      )) {
        test(`${place.name} does not move`, async ({ page }) => {
          await measure(page, place, true)
        })
      }
    })
  }
})

// `freshSession` is for specs that sign in again inside a test; named here so a
// later one in this file has it to hand.
void freshSession
