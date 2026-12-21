import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { collapseButton, isExpanded, waitForHydration } from './support'

/**
 * 022: the phone player is a sheet, and a finger moves it (018 round 2's swipe is gone).
 *
 * Real touch input through the browser's own protocol, not synthetic events, so the
 * scrolling, the snapping and the touch slop are the browser's. The view is one scroller
 * that snaps between an empty dismiss area, «Плеєр» and «Список»: a pull down from
 * anywhere that is not the slider or an open sheet moves the sheet one point for one
 * point, a slow release goes to the nearer place, a quick one carries on, and reaching
 * the dismiss area folds the player as «Згорнути» does. Positions are read from
 * `.player__sheet` (its top is 0 at «Плеєр»). Motion on: the finger is followed under
 * reduced motion too (clarification 6), which one test shows.
 *
 * WebKit cannot be run here; the owner checks the iPhone by hand (quickstart.md).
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
  // Risen: 019's arrival is a `translate` on the view, and positions read before it ends are not at rest.
  await expect
    .poll(() => page.locator(`${REGION} .player__view`).evaluate((el) => el.getAnimations().length))
    .toBe(0)
}

const view = (page: Page) => page.locator(`${REGION} .player__view`)

/** Where the sheet is: its top edge, 0 at «Плеєр», the screen's height at the dismiss area's end. */
function sheetTop(page: Page) {
  return page.locator(`${REGION} .player__sheet`).evaluate((el) => el.getBoundingClientRect().top)
}

/**
 * The sheet's top on every frame for `ms` milliseconds, or until the view is leaving or gone,
 * read in one go so the page's own timing is what is sampled.
 */
function sampleAfterRelease(page: Page, ms: number) {
  return page.evaluate(
    (duration) =>
      new Promise<{ tops: number[]; leaving: boolean }>((resolve) => {
        const tops: number[] = []
        const began = performance.now()

        function frame() {
          const view = document.querySelector('.player__view')
          const sheet = document.querySelector('.player__sheet')
          const leaving = view?.hasAttribute('data-leaving') === true

          if (!sheet || !view || (view as HTMLElement).hidden || leaving) {
            resolve({ tops, leaving })
            return
          }

          tops.push(sheet.getBoundingClientRect().top)

          if (performance.now() - began > duration) {
            resolve({ tops, leaving: false })
            return
          }

          requestAnimationFrame(frame)
        }

        requestAnimationFrame(frame)
      }),
    ms,
  )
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
  { steps = 10, pause = 16, hold = 0, lift: lifted = true } = {},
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
    // A finger that stops before it lets go carries no speed: the release of a slow pull.
    await new Promise((resolve) => setTimeout(resolve, hold))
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

test.describe('the phone player is a sheet that a finger moves', () => {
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
    // The suite's default is motion off (019 R13); the exit of the view is seen only with it on.
    reducedMotion: 'no-preference',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  test.afterEach(async ({ page }) => {
    // Nothing in the hook writes a style on the view (022 R6): the platform moves the sheet.
    expect(await view(page).evaluate((el) => el.getAttribute('style'))).toBeNull()
  })

  async function ready(page: Page) {
    await start(page)

    return page.context().newCDPSession(page)
  }

  async function settledAtTop(page: Page) {
    await expect.poll(() => sheetTop(page), { timeout: 3000 }).toBeLessThan(0.5)
    // Still, not just passing through: the next finger would stop the settling.
    await page.waitForTimeout(300)
    expect(await sheetTop(page)).toBeLessThan(0.5)
  }

  test('the grabber is a hint: 36 by 4, hidden from assistive technology', async ({ page }) => {
    await start(page)

    const grabber = page.locator(`${REGION} .player__grabber`)
    const box = (await grabber.boundingBox())!

    await expect(grabber).toHaveAttribute('aria-hidden', 'true')
    expect(box.width).toBe(36)
    expect(box.height).toBe(4)
    expect(Math.abs(box.x + box.width / 2 - 195)).toBeLessThan(1)
  })

  test('the view opens at «Плеєр» and opening never folds it', async ({ page }) => {
    await start(page)
    await page.waitForTimeout(600)

    await expect(view(page)).toHaveAttribute('data-detent', 'player')
    expect(await sheetTop(page)).toBeLessThan(0.5)
    expect(await isExpanded(page)).toBe(true)
  })

  test('a pull moves the sheet one point for one point, from anywhere but the slider', async ({
    page,
  }) => {
    const client = await ready(page)
    const cover = await centreOf(page, '.player__art')
    const transport = page.locator(`${REGION} .player__transport--large button`)
    const back = (await transport.nth(1).boundingBox())!
    const play = (await transport.nth(2).boundingBox())!
    const starts: [string, { x: number; y: number }][] = [
      ['beside the cover', { x: 24, y: cover.y }],
      ['the cover', cover],
      ['the heading', await centreOf(page, '.player__heading')],
      [
        'between skip back and play',
        { x: (back.x + back.width + play.x) / 2, y: play.y + play.height / 2 },
      ],
      ['a dock item', await centreOf(page, '.player-dock button')],
      ['«Згорнути»', await centreOf(page, 'button.player__collapse')],
    ]

    for (const [name, at] of starts) {
      await drag(client, at, 150, { steps: 30, pause: 20, lift: false })

      const moved = await sheetTop(page)

      expect(moved, `from ${name}`).toBeGreaterThanOrEqual(150 - 16)
      expect(moved, `from ${name}`).toBeLessThanOrEqual(150 + 2)

      await new Promise((resolve) => setTimeout(resolve, 200))
      await lift(client)
      await settledAtTop(page)
      expect(await isExpanded(page), `${name} does not fold it`).toBe(true)
    }
  })

  test('a slow pull past half folds it from where it is let go, never upward on the way', async ({
    page,
  }) => {
    const client = await ready(page)
    const cover = await centreOf(page, '.player__art')

    await drag(client, cover, 500, { steps: 12, pause: 40, lift: false })
    await page.waitForTimeout(200)

    const released = sampleAfterRelease(page, 3000)

    await lift(client)

    const { tops, leaving } = await released
    // A top further down than the one before it is the sheet moving away; up is a jerk back.
    const jumps = tops.filter((top, index) => index > 0 && top < tops[index - 1] - 0.5)

    expect(jumps, 'every frame is at or below the one before').toEqual([])
    expect(leaving, 'the view went by 019 exit').toBe(true)
    await expect(
      page
        .getByRole('region', { name: 'Програвач' })
        .getByRole('button', { name: 'Розгорнути програвач' }),
    ).toBeVisible()
    // The same path as «Згорнути»: focus goes back to the control that opened the view, here the
    // book page's start button, and the page is no longer inert.
    await expect(page.getByRole('main').locator('.listen__button')).toBeFocused()
    expect(await page.locator('#main').evaluate((el) => el.inert)).toBe(false)
    expect(await isExpanded(page)).toBe(false)
  })

  test('a quick flick folds it, however short', async ({ page }) => {
    const client = await ready(page)
    const heading = await centreOf(page, '.player__heading')

    await drag(client, heading, 90, { steps: 3, pause: 8 })
    await expect(page.locator(`${REGION} .player__bar`)).toBeVisible()
    expect(await isExpanded(page)).toBe(false)
  })

  test('a short, slow pull settles back and the view stays open', async ({ page }) => {
    const client = await ready(page)
    const collapse = await centreOf(page, 'button.player__collapse')

    await drag(client, collapse, 70, { steps: 7, pause: 60, hold: 200 })

    await settledAtTop(page)
    expect(await isExpanded(page)).toBe(true)
    await expect(collapseButton(page)).toBeVisible()
  })

  test('a vertical drag on the position slider moves neither the slider nor the sheet', async ({
    page,
  }) => {
    const client = await ready(page)
    const slider = page.locator(`${REGION} .player__slider`)
    // On the thumb, at the start of the track: a press on the bare track would move it, as any slider does.
    const track = (await slider.boundingBox())!
    const at = { x: track.x + 8, y: track.y + track.height / 2 }
    const before = await slider.evaluate((el) => (el as HTMLInputElement).value)

    await drag(client, at, 250, { lift: false })
    expect(await sheetTop(page)).toBeLessThan(0.5)
    await lift(client)
    await page.waitForTimeout(300)

    expect(await sheetTop(page)).toBeLessThan(0.5)
    // The press may nudge the thumb by the pixel it lands off its centre (about five seconds here); the
    // drag, which only goes down, must not.
    const after = await slider.evaluate((el) => (el as HTMLInputElement).value)

    expect(Math.abs(Number(after) - Number(before))).toBeLessThanOrEqual(15)
    expect(await isExpanded(page)).toBe(true)
  })

  test('a drag inside an open sheet leaves the player where it is', async ({ page }) => {
    const client = await ready(page)

    await page
      .locator(`${REGION} .player-dock`)
      .getByRole('button', { name: /Швидкість/ })
      .click()

    const dialog = page.getByRole('dialog')

    await expect(dialog).toBeVisible()

    const box = (await dialog.boundingBox())!

    await drag(client, { x: box.x + box.width / 2, y: box.y + box.height / 2 }, 200, {
      lift: false,
    })
    expect(await sheetTop(page)).toBeLessThan(0.5)
    await lift(client)
    await page.waitForTimeout(300)
    expect(await sheetTop(page)).toBeLessThan(0.5)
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
    await page.waitForTimeout(500)

    expect(await isExpanded(page)).toBe(true)
  })

  test('under reduced motion the sheet still follows the finger and folds', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })

    const client = await ready(page)
    const cover = await centreOf(page, '.player__art')

    await drag(client, cover, 150, { lift: false })
    expect(await sheetTop(page), 'it follows').toBeGreaterThan(100)
    await moveTo(client, cover.x, cover.y + 500)
    await page.waitForTimeout(200)
    await lift(client)

    await expect(page.locator(`${REGION} .player__bar`)).toBeVisible()
    expect(await isExpanded(page)).toBe(false)
  })
})
