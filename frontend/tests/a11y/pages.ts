import { expect, type Page } from '@playwright/test'
import type AxeBuilder from '@axe-core/playwright'

type AxeResult = Awaited<ReturnType<AxeBuilder['analyze']>>['incomplete'][number]

/**
 * Every page this site serves, which is the scope the visual identity applies
 * to. The four specs the identity added all walk this list, so "every page in
 * scope" means the same thing in each of them and adding a route means adding
 * it in one place.
 *
 * The addresses match the ones the existing specs already use, so a page is
 * checked here in the same state it is checked in elsewhere.
 */
export type PageInScope = {
  /** What to call it in a failure message. */
  readonly name: string
  readonly path: string
  /** Something that is only on the page once it has actually rendered. */
  readonly settled: string
}

/** A real book: Ukrainian, with a description, a cover and one credit. */
export const BOOK = 'stratehiia-i-taktyka-liderstva'

/** A real book credited to a compiler rather than an author. */
export const COMPILED_BOOK = 'yevhen-konovalets-oda-vozhdyzmu'

/** A real author, and the compiler of COMPILED_BOOK. */
export const AUTHOR = 'dzhoko-villink'

export const COMPILER = 'dmytro-savchenko'

/** A term that matches something in the real catalogue. */
export const SEARCH_TERM = 'Коновалець'

/**
 * A link that was never valid, so the account screens reached from an inbox
 * show their expired branch without needing a real account. The same pair the
 * account specs use.
 */
const DEAD_LINK = 'account=00000000-0000-0000-0000-000000000001&token=not-a-real-token'

/**
 * This list is also what puts a page in scope for target-size.spec.ts,
 * contrast.spec.ts, typography.spec.ts and high-contrast.spec.ts, which all read
 * it. Adding a route here is the only thing that discharges SC-024 and SC-025
 * for the new pages, so it is not bookkeeping.
 */
export const PAGES_IN_SCOPE: readonly PageInScope[] = [
  { name: 'the landing page', path: '/', settled: 'h1' },
  { name: 'the catalogue', path: '/books', settled: 'h1' },
  { name: "one book's page", path: `/books/${BOOK}`, settled: 'h1' },
  { name: 'the author index', path: '/authors', settled: 'h1' },
  { name: "one author's page", path: `/authors/${AUTHOR}`, settled: 'h1' },
  { name: 'about', path: '/about', settled: 'h1' },
  { name: "what's new", path: '/whats-new', settled: 'h1' },
  // Signed out: the explanation and the way in. The states with books are
  // walked by library.spec.ts, which has accounts to be signed in as.
  { name: 'the library, signed out', path: '/library', settled: 'h1' },
  {
    name: 'search, with results',
    path: `/search?q=${encodeURIComponent(SEARCH_TERM)}`,
    settled: 'main [role="status"]',
  },
  // 021: the library's other two views, signed out (the states with entries are
  // walked by library-views.spec.ts), and the screens reached from an inbox with a link that
  // carries nothing.
  { name: 'the library history, signed out', path: '/library/history', settled: 'h1' },
  { name: 'the library notes, signed out', path: '/library/notes', settled: 'h1' },
  { name: 'search, with no results', path: '/search?q=zzzzqqqq', settled: 'main [role="status"]' },
  { name: 'the feedback page', path: '/feedback', settled: 'h1' },
  { name: 'confirming with an incomplete link', path: '/confirm', settled: 'h1' },
  { name: 'a new password with an incomplete link', path: '/reset-password', settled: 'h1' },
  { name: 'not found', path: '/no-such-page-exists', settled: 'h1' },
  { name: 'register', path: '/register', settled: 'h1' },
  { name: 'confirming an address', path: `/confirm?${DEAD_LINK}`, settled: 'h1' },
  { name: 'sign in', path: '/sign-in', settled: 'h1' },
  { name: 'forgot password', path: '/forgot-password', settled: 'h1' },
  { name: 'a new password', path: `/reset-password?${DEAD_LINK}`, settled: 'h1' },
]

/**
 * Grows the viewport until the whole document fits inside it.
 *
 * Axe resolves what is behind a text node by sampling `elementsFromPoint` at
 * several points across the node's box. A point below the fold is outside the
 * viewport, where that call returns nothing at all, so the samples disagree and
 * axe reports the node as "partially obscured by other elements" and marks its
 * contrast result *incomplete*. Nothing is wrong with the page: the only thing
 * that decides whether it happens is whether a line of text happens to straddle
 * the bottom edge, which moves with every padding change.
 *
 * Left alone that would make the zero-incompletes assertion flap, and the
 * temptation would be to filter the message out, which would also throw away
 * the genuine overlaps it reports. Showing the whole page instead removes the
 * artefact and leaves the assertion total: with nothing below the fold, an
 * "obscured" result afterwards is a real one.
 */
export async function showWholePage(page: Page, width = 1280) {
  // Twice, because resizing reflows the document and can change its height.
  for (let attempt = 0; attempt < 2; attempt++) {
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    const wanted = Math.min(Math.max(height + 64, 720), 8000)

    if (page.viewportSize()?.height === wanted) {
      return
    }

    await page.setViewportSize({ width, height: wanted })
  }
}

/**
 * Waits for the banner's account slot to know whether anybody is signed in.
 *
 * The slot holds nothing focusable until its request comes back, so its controls
 * join the tab ring a moment after the router hydrates. Anything that presses
 * Tab, or compares one tab ring against another, has to wait for it or it is
 * timing the network rather than testing the page.
 *
 * It waits on the resolved state rather than on a visible control, because
 * "resolved" includes the anonymous branch and is the thing the slot actually
 * signals.
 */
export async function awaitSessionMenu(page: Page) {
  await expect(
    page.locator(
      '.session-menu__slot[data-session="anonymous"], ' +
        '.session-menu__slot[data-session="signedIn"]',
    ),
  ).toBeVisible()
}

/**
 * The `color-contrast` incompletes in an axe result, as markup snippets, less
 * the two allowances: text inside the book page's hero (`.book-hero`) and text
 * inside the expanded player's stage (`.player__stage`).
 *
 * Both sit over a blurred copy of the cover by design, so axe stops at the
 * background image and cannot measure them. hero-contrast.spec.ts and
 * player-contrast.spec.ts measure exactly that text on the rendered pixels, over
 * the worst covers there can be (006 research R4, FR-019; 018 R7, FR-013).
 * Nothing outside those two is excused, on that page or any other; and if
 * either backdrop ever reached outside its region, the text below it would turn
 * up here.
 */
export async function uncheckedContrast(page: Page, incomplete: AxeResult[]): Promise<string[]> {
  const nodes = incomplete
    .filter((result) => result.id === 'color-contrast')
    .flatMap((result) => result.nodes)

  const excused = await page.evaluate(
    (targets) =>
      targets.map((selector) => {
        const element = typeof selector === 'string' ? document.querySelector(selector) : null

        return element?.closest('.book-hero, .player__stage') != null
      }),
    nodes.map((node) => node.target[0]),
  )

  return nodes.filter((_, index) => !excused[index]).map((node) => node.html.slice(0, 120))
}
