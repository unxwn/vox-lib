import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { collapseButton, isExpanded, waitForHydration } from './support'

/**
 * 018 round 2, T057: a swipe down folds the expanded view on a phone.
 *
 * Real touch input through the browser's own protocol, not synthetic events, so the
 * pointer events a finger makes (and the `touch-action` that decides who gets them)
 * are the ones the page really sees. A long drag, or a fast flick, from the cover, the
 * heading or «Згорнути» folds the view as the button does; a short slow one springs
 * back; one that starts in the chapter list, a slider, or anywhere else is not the
 * view's and does nothing to it. Under reduced motion the view does not follow the
 * finger and a swipe that would fold it folds it at once.
 *
 * Serial, with one session for the file.
 */

const STATE = 'test-results/player-swipe-state.json'
const REGION = 'section[aria-label="Програвач"]'

async function start(page: Page) {
  await page.goto(`/books/${BOOK}`)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
  await page.getByRole('main').locator('.listen__button').click()
  await expect(collapseButton(page)).toBeVisible()
}

const view = (page: Page) => page.locator(`${REGION} .player__view`)

/** The view's transform, which is how a drag is seen. */
function transformOf(page: Page) {
  return view(page).evaluate((element) => getComputedStyle(element).transform)
}

/**
 * One finger from (x, y) down `distance` pixels in `steps` moves, `pause` milliseconds
 * apart. Returns before the finger is lifted when `lift` is false, so a spec can look
 * at the view in the middle of the drag.
 */
async function drag(
  client: CDPSession,
  at: { x: number; y: number },
  distance: number,
  { steps = 10, pause = 16, lift: lifted = true } = {},
) {
  const point = (y: number) => [{ x: at.x, y, id: 1 }]

  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(at.y) })

  for (let step = 1; step <= steps; step += 1) {
    await new Promise((resolve) => setTimeout(resolve, pause))
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: point(at.y + (distance * step) / steps),
    })
  }

  if (lifted) {
    await lift(client)
  }
}

async function moveTo(client: CDPSession, x: number, y: number) {
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x, y, id: 1 }],
  })
}

async function lift(client: CDPSession) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

async function centreOf(page: Page, selector: string) {
  const box = (await page.locator(`${REGION} ${selector}`).first().boundingBox())!

  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test.describe('a swipe down folds the view on a phone', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    // A desktop one: the account slot is not drawn on a phone, and this only signs in.
    const context = await browser.newContext({
      storageState: undefined,
      viewport: { width: 1280, height: 720 },
      isMobile: false,
      hasTouch: false,
    })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({
    storageState: STATE,
    // The suite's default is motion off (019 R13); the swipe follows the finger only with it on.
    reducedMotion: 'no-preference',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  async function ready(page: Page) {
    await start(page)

    return page.context().newCDPSession(page)
  }

  test('the grabber is a hint: 36 by 4, hidden from assistive technology', async ({ page }) => {
    await start(page)

    const grabber = page.locator(`${REGION} .player__grabber`)
    const box = (await grabber.boundingBox())!

    await expect(grabber).toHaveAttribute('aria-hidden', 'true')
    expect(box.width).toBe(36)
    expect(box.height).toBe(4)
    expect(Math.abs(box.x + box.width / 2 - 195)).toBeLessThan(1)
    expect(await transformOf(page), 'nothing on the view at rest').toBe('none')
  })

  test('a long drag from the cover follows the finger and folds the view', async ({ page }) => {
    const client = await ready(page)
    const cover = await centreOf(page, '.player__art')

    await drag(client, cover, 120, { lift: false })
    // The browser keeps back its own touch slop (about 12px) before the first move arrives.
    const followed = await transformOf(page)

    expect(followed, 'the view follows the finger').toMatch(/^matrix\(1, 0, 0, 1, 0, \d+/)
    expect(Number(followed.split(',').pop()!.replace(')', ''))).toBeGreaterThan(95)
    expect(await page.locator(REGION).evaluate((el) => getComputedStyle(el).transform)).toBe('none')

    // The same finger goes on, past a quarter of the view's height.
    await moveTo(client, cover.x, cover.y + 260)
    await lift(client)
    await expect(page.locator(`${REGION} .player__bar`)).toBeVisible()
    expect(await isExpanded(page)).toBe(false)
    await expect(
      page
        .getByRole('region', { name: 'Програвач' })
        .getByRole('button', { name: 'Розгорнути програвач' }),
    ).toBeVisible()
    expect(await transformOf(page), 'nothing is left on the view').toBe('none')
  })

  test('a fast flick folds it, however short', async ({ page }) => {
    const client = await ready(page)
    const heading = await centreOf(page, '.player__heading')

    await drag(client, heading, 90, { steps: 3, pause: 8 })
    await expect(page.locator(`${REGION} .player__bar`)).toBeVisible()
    expect(await isExpanded(page)).toBe(false)
  })

  test('a short, slow drag springs back and the view stays open', async ({ page }) => {
    const client = await ready(page)
    const collapse = await centreOf(page, 'button.player__collapse')

    await drag(client, collapse, 70, { steps: 7, pause: 60 })

    await expect.poll(() => transformOf(page), { timeout: 2000 }).toBe('none')
    expect(await isExpanded(page)).toBe(true)
    await expect(collapseButton(page)).toBeVisible()
  })

  test('a drag that starts in the chapter list, or on the slider, does nothing', async ({
    page,
  }) => {
    const client = await ready(page)

    for (const selector of ['.player__chapters', '.player__slider', '.player-dock']) {
      const at = await centreOf(page, selector)

      await drag(client, at, Math.min(300, 840 - at.y), { lift: false })
      expect(await transformOf(page), `${selector} does not move the view`).toBe('none')
      await lift(client)
      expect(await isExpanded(page), `${selector} does not fold it`).toBe(true)
    }
  })

  test('under reduced motion the view does not follow, and a long swipe folds it at once', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })

    const client = await ready(page)
    const cover = await centreOf(page, '.player__art')

    await drag(client, cover, 150, { lift: false })
    expect(await transformOf(page), 'no following').toBe('none')
    await moveTo(client, cover.x, cover.y + 300)
    await lift(client)

    await expect(page.locator(`${REGION} .player__bar`)).toBeVisible()
    expect(await isExpanded(page)).toBe(false)
  })

  test('a short drag under reduced motion leaves the view where it is, with no spring', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })

    const client = await ready(page)
    const cover = await centreOf(page, '.player__art')

    await drag(client, cover, 60, { steps: 6, pause: 60 })

    expect(await transformOf(page)).toBe('none')
    expect(await isExpanded(page)).toBe(true)
  })

  // 018 review, T066: the swipe's ground costs the browser's own gestures nothing it needs.

  test('a finger moving up on the heading scrolls the view where it scrolls, and back', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 })

    const client = await ready(page)
    const scroller = page.locator(`${REGION} .player__scroller`)
    const heading = await centreOf(page, '.player__heading')

    expect(
      await scroller.evaluate((el) => el.scrollHeight - el.clientHeight),
      'the view scrolls at this size',
    ).toBeGreaterThan(0)

    await drag(client, heading, -120, { steps: 12 })
    await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
    await expect(view(page)).toHaveAttribute('data-scrolled', '')

    // Scrolled, the swipe is off and the same ground scrolls it back instead of folding it.
    const again = await centreOf(page, '.player__heading')

    await drag(client, again, 120, { steps: 12 })
    await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBe(0)
    await expect(view(page)).not.toHaveAttribute('data-scrolled')
    expect(await isExpanded(page)).toBe(true)
  })

  test('two fingers on the cover moving down do not fold the view', async ({ page }) => {
    const client = await ready(page)
    const cover = await centreOf(page, '.player__art')
    const points = (y: number) => [
      { x: cover.x - 20, y, id: 1 },
      { x: cover.x + 20, y, id: 2 },
    ]

    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: points(cover.y),
    })

    for (let step = 1; step <= 12; step += 1) {
      await new Promise((resolve) => setTimeout(resolve, 16))
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: points(cover.y + step * 25),
      })
    }

    await lift(client)
    await page.waitForTimeout(300)

    expect(await isExpanded(page)).toBe(true)
    expect(await transformOf(page)).toBe('none')
  })

  test('a tap on the cover writes nothing on the view', async ({ page }) => {
    const client = await ready(page)
    const cover = await centreOf(page, '.player__art')

    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ ...cover, id: 1 }],
    })
    await lift(client)
    await page.waitForTimeout(100)

    expect(await view(page).evaluate((el) => el.getAttribute('style'))).toBeNull()
  })

  test('two short drags a hundred milliseconds apart both spring back, leaving nothing', async ({
    page,
  }) => {
    const client = await ready(page)
    const cover = await centreOf(page, '.player__art')

    await drag(client, cover, 70, { steps: 5, pause: 40 })
    await page.waitForTimeout(100)
    await drag(client, cover, 70, { steps: 5, pause: 40 })

    await expect.poll(() => transformOf(page)).toBe('none')
    await page.waitForTimeout(400)
    expect(await transformOf(page)).toBe('none')
    expect(
      await view(page).evaluate((el) => [el.style.transform, el.style.transition]),
      'no inline transform or transition is left',
    ).toEqual(['', ''])
    expect(await isExpanded(page)).toBe(true)
  })
})
