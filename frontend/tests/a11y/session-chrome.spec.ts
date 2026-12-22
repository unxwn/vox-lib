import { expect, test, type Page } from '@playwright/test'
import { BOOK, PAGES_IN_SCOPE, awaitSessionMenu } from './pages'
import { waitForHydration } from './support'

/**
 * What the shared session does to the page chrome (004 SC-005 and SC-006, and the
 * reading of SC-005 that research R8 records).
 *
 * SC-005 cannot mean "the tab ring is the same in both states": signed out the
 * account slot holds a link, signed in a button, so the number of stops has to
 * change when the session resolves. What it protects is a person who has already
 * started moving. The account controls are therefore the last group in the banner
 * and the slot that holds them is reserved at its resolved size, so every stop
 * before them is the same in both states and no element's box changes.
 *
 * SC-006 is the shared promise in `SessionProvider`: one read of the session for
 * a page view however many parts of the page ask. A refactor that gives each part
 * its own `useSession` would put that back to one request per part, silently.
 *
 * The first reads the session held back and then released; the stops are read
 * from the document, in tab order, so no keypress races the page.
 */

const SESSION = '**/api/account/session'

type Stop = {
  tag: string
  name: string
  href: string | null
  inSlot: boolean
  inBanner: boolean
}
type Snapshot = { stops: Stop[]; boxes: string[] }

/**
 * Every tab stop in document order, and the box of every element outside the
 * account slot (the slot itself is measured, what comes and goes inside it is not).
 */
async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate(() => {
    const slot = document.querySelector('.session-menu__slot')
    const inSlot = (element: Element) => slot?.contains(element) ?? false
    const shown = (element: Element) =>
      (element as HTMLElement).checkVisibility({
        visibilityProperty: true,
        contentVisibilityAuto: true,
      })

    const stops = [
      ...document.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, summary, [tabindex]',
      ),
    ]
      .filter((element) => element.tabIndex >= 0 && !element.matches(':disabled') && shown(element))
      .map((element) => ({
        tag: element.tagName.toLowerCase(),
        name: element.getAttribute('aria-label') ?? (element.textContent ?? '').trim(),
        href: element.getAttribute('href'),
        inSlot: inSlot(element),
        inBanner: element.closest('header') !== null,
      }))

    const boxes = [...document.body.querySelectorAll('*')]
      .filter((element) => !inSlot(element))
      .map((element) => {
        const box = element.getBoundingClientRect()

        return [
          element.tagName.toLowerCase(),
          String(element.className),
          box.x.toFixed(2),
          box.y.toFixed(2),
          box.width.toFixed(2),
          box.height.toFixed(2),
        ].join(' ')
      })

    return { stops, boxes }
  })
}

/** Holds the session read until `release()`. */
async function holdSession(page: Page): Promise<() => void> {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))

  await page.route(SESSION, async (route) => {
    await held
    await route.continue().catch(() => {})
  })

  return release
}

/**
 * The library's three pages are the one exception: what they show is the answer
 * to the session (the way in, or the person's own books), so their own content
 * has to change when it arrives, and 020's layout stability spec measures them.
 */
const SHOWS_THE_ANSWER = /^\/library/

/**
 * Counts the page's requests other than the session read, so a test can wait until
 * the page has finished reading what it reads for itself (the password rule on the
 * reset screen, say) before it measures. That is the page's own arrival, not the
 * session's, and under load it lands at any moment.
 */
function watchOwnReads(page: Page) {
  let pending = 0
  const own = (url: string) => new URL(url).pathname !== '/api/account/session'

  page.on('request', (request) => {
    if (own(request.url())) pending++
  })
  page.on('requestfinished', (request) => {
    if (own(request.url())) pending--
  })
  page.on('requestfailed', (request) => {
    if (own(request.url())) pending--
  })

  return async () => {
    for (let quiet = 0; quiet < 3;) {
      await page.waitForTimeout(150)
      quiet = pending === 0 ? quiet + 1 : 0
    }
  }
}

test.describe('the session resolves under a page that has started to be used (SC-005)', () => {
  for (const place of PAGES_IN_SCOPE.filter((place) => !SHOWS_THE_ANSWER.test(place.path))) {
    test(`${place.name}: every stop before the account controls and every box stays`, async ({
      page,
    }) => {
      const release = await holdSession(page)
      const ownReadsDone = watchOwnReads(page)

      await page.goto(place.path)
      await waitForHydration(page)
      await expect(page.locator(place.settled).first()).toBeVisible()
      await expect(page.locator('.session-menu__slot[data-session="loading"]')).toBeVisible()
      await ownReadsDone()

      const before = await snapshot(page)

      expect(
        before.stops.filter((stop) => stop.inSlot),
        'nothing in the account slot is focusable while the session is read',
      ).toEqual([])

      release()
      await awaitSessionMenu(page)

      const after = await snapshot(page)
      const account = after.stops.filter((stop) => stop.inSlot)
      const rest = after.stops.filter((stop) => !stop.inSlot)
      const first = after.stops.findIndex((stop) => stop.inSlot)
      const last = after.stops.findLastIndex((stop) => stop.inSlot)

      expect(account.length, 'the account controls joined the tab ring').toBeGreaterThan(0)
      expect(rest, 'every other stop is where it was, in the same order').toEqual(before.stops)
      expect(
        after.stops.slice(first, last + 1).every((stop) => stop.inSlot),
        'the account controls are one group',
      ).toBe(true)
      expect(
        after.stops.slice(last + 1).some((stop) => stop.inBanner),
        'the account controls are the last group in the banner',
      ).toBe(false)
      expect(after.boxes, 'no element outside the slot moved or changed size').toEqual(before.boxes)
    })
  }
})

test.describe('the session is read once for the page (SC-006)', () => {
  /** The reads of the session this page makes from the moment it is opened until it settles. */
  async function readsOnOpening(page: Page, path: string): Promise<number> {
    let reads = 0

    page.on('request', (request) => {
      if (
        request.method() === 'GET' &&
        new URL(request.url()).pathname === '/api/account/session'
      ) {
        reads++
      }
    })

    await page.goto(path)
    await waitForHydration(page)
    await awaitSessionMenu(page)
    // Anything that would ask again, and has not by now, is not going to.
    await page.waitForLoadState('networkidle')

    return reads
  }

  // Each has the banner and at least one more part that depends on who is looking.
  for (const [name, path] of [
    ['the landing page', '/'],
    ['the catalogue', '/books'],
    ["one book's page", `/books/${BOOK}`],
    ['the library', '/library'],
  ] as const) {
    test(`${name} asks once`, async ({ page }) => {
      expect(await readsOnOpening(page, path)).toBe(1)
    })
  }
})
