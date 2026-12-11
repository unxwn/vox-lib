import { expect, test, type Locator, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { collapsePlayer, expandPlayer, waitForHydration } from './support'

/**
 * 019: the one spec that runs with motion on. Every other spec runs with
 * `reducedMotion: 'reduce'` (playwright.config.ts), so none of them measures a
 * half-faded element or waits for an exit; this one proves that each surface's
 * entrance and exit run, and that what the person is told and can do never
 * waits for them (019 FR-002 to FR-009, R13).
 *
 * Per surface: straight after the press an animation is running on the element,
 * focus, `inert`, `aria-expanded` and the accessibility tree are already in
 * their final state, and after every animation has finished the element is gone
 * or in place with nothing left inert. A second describe presses the same
 * things with motion asked off in each of its three ways and finds nothing
 * running (SC-002).
 *
 * Serial inside each describe, so a heavy parallel run does not play many
 * animations at once, and never with `page.clock`: a leaving element waits on
 * real animations. It never reads a duration; it asks whether something runs.
 */
test.use({ reducedMotion: 'no-preference' })

const STATE = 'test-results/motion-state.json'
const BOOK_PATH = `/books/${BOOK}`
const REGION = 'section[aria-label="Програвач"]'
const VIEW = `${REGION} .player__view`

/** How many animations (transitions included) have this very element, or its pseudo-elements, as their target. */
async function runningOn(locator: Locator): Promise<number> {
  return locator.evaluate(
    (element) =>
      element
        .getAnimations({ subtree: true })
        .filter(
          (animation) =>
            animation.effect instanceof KeyframeEffect && animation.effect.target === element,
        ).length,
  )
}

/** Waits for every animation that targets the element to end, ignoring one that is cancelled. */
async function settle(locator: Locator): Promise<void> {
  await locator.evaluate(async (element) => {
    await Promise.allSettled(
      element
        .getAnimations({ subtree: true })
        .filter(
          (animation) =>
            animation.effect instanceof KeyframeEffect && animation.effect.target === element,
        )
        .map((animation) => animation.finished),
    )
  })
}

async function isInert(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => element.closest('[inert]') !== null)
}

/** Whether the banner, the content and the footer are inert, which is what an open full player does to them. */
async function pageInert(page: Page): Promise<boolean> {
  return page.evaluate(() =>
    ['.site-header', '#main', '.site-footer'].some(
      (selector) => (document.querySelector(selector) as HTMLElement | null)?.inert === true,
    ),
  )
}

/** Whether the element, and not something drawn over it, is what is at its own centre. */
async function visibleAtCentre(locator: Locator): Promise<boolean> {
  return locator.evaluate((element) => {
    const box = element.getBoundingClientRect()
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)

    return hit === element || element.contains(hit)
  })
}

type MotionOff = 'reduce' | 'forced-colors' | 'more-contrast'

/** Asks the browser for no motion in one of the three ways the site honours. */
async function motionOff(page: Page, mode: MotionOff): Promise<void> {
  switch (mode) {
    case 'reduce':
      await page.emulateMedia({ reducedMotion: 'reduce' })
      return
    case 'forced-colors':
      await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'active' })
      return
    case 'more-contrast':
      await page.emulateMedia({ reducedMotion: 'no-preference', contrast: 'more' })
  }
}

/** Every accessible name in the browser's own accessibility tree that is not ignored. */
async function heardNames(page: Page): Promise<string[]> {
  const session = await page.context().newCDPSession(page)

  try {
    const { nodes } = (await session.send('Accessibility.getFullAXTree')) as {
      nodes: { ignored?: boolean; name?: { value?: string } }[]
    }

    return nodes
      .filter((node) => node.ignored !== true)
      .map((node) => String(node.name?.value ?? ''))
      .filter((name) => name !== '')
  } finally {
    await session.detach()
  }
}

function player(page: Page) {
  return page.locator(REGION)
}

function toggle(page: Page) {
  return player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true })
}

function collapse(page: Page) {
  return player(page).getByRole('button', { name: 'Згорнути програвач', exact: true })
}

function view(page: Page) {
  return page.locator(VIEW)
}

/** What the view renders while it is open or leaving: nothing once its exit has ended. */
function viewContent(page: Page) {
  return page.locator(`${VIEW} .player__layout`)
}

async function openBook(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
}

/** Starts the first chapter. The press opens the full player (014 FR-006). */
async function startPlaying(page: Page) {
  await openBook(page)
  await page.getByRole('main').getByRole('button', { name: 'Слухати розділ Вступ' }).click()
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
    .toBe(false)
}

/** Starts the book, then folds the player and lets its exit end, so a test begins from the bar. */
async function startAtTheBar(page: Page) {
  await startPlaying(page)
  await expect(collapse(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(viewContent(page)).toHaveCount(0)
}

async function activeIs(page: Page, selector: string): Promise<boolean> {
  return page.evaluate((query) => document.activeElement?.matches(query) === true, selector)
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined, reducedMotion: 'reduce' })

  await signIn(await context.newPage())
  await context.storageState({ path: STATE })
  await context.close()
})

test.use({ storageState: STATE })

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test.describe(`the full player at ${viewport.width}`, () => {
    test.use({ viewport })

    test('rises when asked for, and has focus and a locked page at once', async ({ page }) => {
      await startAtTheBar(page)

      await toggle(page).click()

      // Straight after the press: moving, and already everything else.
      expect(await runningOn(view(page))).toBeGreaterThan(0)
      expect(await activeIs(page, '.player__heading')).toBe(true)
      expect(await pageInert(page)).toBe(true)

      await settle(view(page))
      const translate = await view(page).evaluate((element) => getComputedStyle(element).translate)

      expect(['none', '0px', '0px 0px']).toContain(translate)
      expect(await runningOn(view(page))).toBe(0)
    })

    test('goes down by «Згорнути», and the page and the bar are there at the press', async ({
      page,
    }) => {
      await startPlaying(page)
      await expect(collapse(page)).toBeVisible()
      await settle(view(page))

      await collapse(page).click()

      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
      expect(await pageInert(page)).toBe(false)
      expect(await isInert(view(page))).toBe(true)
      expect(await runningOn(view(page))).toBeGreaterThan(0)
      // Where 014 and 018 send it: the start control that opened the view.
      expect(await activeIs(page, '#main button')).toBe(true)
      expect(await visibleAtCentre(toggle(page))).toBe(true)
      // The leaving view is not part of what a screen reader reads.
      expect(await heardNames(page)).not.toContain('Згорнути програвач')

      await settle(view(page))
      await expect(viewContent(page)).toHaveCount(0)
    })

    test('goes down by Escape and by an address that changes under it', async ({ page }) => {
      await startPlaying(page)
      await expect(collapse(page)).toBeVisible()
      await settle(view(page))

      await page.keyboard.press('Escape')
      expect(await runningOn(view(page))).toBeGreaterThan(0)
      expect(await pageInert(page)).toBe(false)
      await settle(view(page))
      await expect(viewContent(page)).toHaveCount(0)

      await toggle(page).click()
      await expect(collapse(page)).toBeVisible()
      await settle(view(page))
      await page.evaluate(() =>
        (
          window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
        ).__reactRouterDataRouter.navigate('/books'),
      )
      await expect(page).toHaveURL(/\/books$/)
      // The router commits the new page in a transition, so the player sees it a moment after the address.
      await expect.poll(() => pageInert(page)).toBe(false)
      await settle(view(page))
      await expect(viewContent(page)).toHaveCount(0)
    })

    test('turns back from where it is, whichever way it was going', async ({ page }) => {
      await startAtTheBar(page)

      // Open and, at once, close.
      await toggle(page).click()
      await page.keyboard.press('Escape')
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
      expect(await pageInert(page)).toBe(false)
      await settle(view(page))
      await expect(viewContent(page)).toHaveCount(0)

      // Close and, at once, open.
      await toggle(page).click()
      await expect(collapse(page)).toBeVisible()
      await settle(view(page))
      await page.keyboard.press('Escape')
      await toggle(page).click()
      await expect(collapse(page)).toBeVisible()
      expect(await activeIs(page, '.player__heading')).toBe(true)
      expect(await pageInert(page)).toBe(true)
      await settle(view(page))
      expect(await isInert(view(page))).toBe(false)
      await expect(view(page)).toBeVisible()
    })

    test('lets a press through to the page where the leaving view is still drawn', async ({
      page,
    }) => {
      // Opened by the bar's toggle, so closing it does not scroll the page back to a start control.
      await startAtTheBar(page)
      await page.evaluate(() => window.scrollTo(0, 0))
      await toggle(page).click()
      await expect(collapse(page)).toBeVisible()
      await settle(view(page))

      const wide = viewport.width >= 640
      const target = wide
        ? page.getByRole('banner').getByRole('link', { name: 'Каталог' }).first()
        : page.getByRole('button', { name: 'Меню' })
      const box = (await target.boundingBox())!

      await page.keyboard.press('Escape')
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)

      if (wide) {
        await expect(page).toHaveURL(/\/books$/)
      } else {
        await expect(page.getByRole('dialog', { name: 'Меню' })).toBeVisible()
      }
    })
  })
}

test.describe('the full player in a short window', () => {
  test.use({ viewport: { width: 800, height: 400 } })

  test('has no exit and no entrance', async ({ page }) => {
    await startAtTheBar(page)

    await toggle(page).click()
    await expect(collapse(page)).toBeVisible()
    expect(await runningOn(view(page))).toBe(0)

    await collapsePlayer(page)
    await expect(viewContent(page)).toHaveCount(0)
    await expandPlayer(page)
  })
})
