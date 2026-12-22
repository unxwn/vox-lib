import { expect, test, type BrowserContext, type CDPSession, type Page } from '@playwright/test'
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

/** The sheet's top once it has stopped changing: the scroll lags the last touch move by a frame or two. */
async function stableTop(page: Page) {
  let last = await sheetTop(page)

  for (let tries = 0; tries < 20; tries += 1) {
    await page.waitForTimeout(60)

    const now = await sheetTop(page)

    if (Math.abs(now - last) < 0.01) {
      return now
    }

    last = now
  }

  return last
}

/**
 * The sheet's top on every frame for `ms` milliseconds, or until the view is leaving (unless
 * `throughExit`) or gone,
 * read in one go so the page's own timing is what is sampled.
 */
function sampleAfterRelease(page: Page, ms: number, throughExit = false) {
  return page.evaluate(
    ([duration, through]) =>
      new Promise<{ tops: number[]; leaving: boolean }>((resolve) => {
        const tops: number[] = []
        const began = performance.now()

        function frame() {
          const view = document.querySelector('.player__view')
          const sheet = document.querySelector('.player__sheet')
          const leaving = view?.hasAttribute('data-leaving') === true

          if (!sheet || !view || (view as HTMLElement).hidden || (leaving && !through)) {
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
    [ms, throughExit] as const,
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
      // The finger moves in small steps; at three marks the sheet's travel is read. The browser
      // holds back its touch slop before the first scroll (SC-001 allows 16 points; the number is
      // the phone's), so the finger and the sheet differ by that. CDP's synthetic touches are resampled
      // by Chromium and the difference wanders by ten points or so (SC-001's 2 is for a real finger,
      // which the owner checks): what is asserted is a sheet that follows, never ahead and never far behind.
      const offsets: number[] = []

      await client.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: at.x, y: at.y, id: 1 }],
      })

      for (let moved = 3; moved <= 150; moved += 3) {
        await new Promise((resolve) => setTimeout(resolve, 12))
        await moveTo(client, at.x, at.y + moved)

        if (moved === 60 || moved === 105 || moved === 150) {
          offsets.push(moved - (await stableTop(page)))
        }
      }

      for (const offset of offsets) {
        expect(
          offset,
          `from ${name}: never ahead of the finger (${offsets.join(', ')})`,
        ).toBeGreaterThanOrEqual(-2)
        expect(
          offset,
          `from ${name}: never far behind it (${offsets.join(', ')})`,
        ).toBeLessThanOrEqual(40)
      }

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

  test('the bar returns as soon as the finger lets go of a pull that will fold, not when the scroll arrives', async ({
    page,
  }) => {
    const client = await ready(page)
    const cover = await centreOf(page, '.player__art')

    await drag(client, cover, 500, { steps: 12, pause: 40, hold: 100, lift: false })

    // In the page, so the numbers are its own clock: when the finger lifts (the last
    // `touchend` the scroller sees) and when the region stops saying `data-expanded`.
    await page.evaluate(() => {
      const scroller = document.querySelector('.player__scroller')!
      const region = document.querySelector('section[aria-label="Програвач"]')!
      const seen: { lifted: number; folded: number; top: number } = {
        lifted: 0,
        folded: 0,
        top: -1,
      }

      scroller.addEventListener('touchend', () => (seen.lifted = performance.now()), {
        once: true,
      })
      new MutationObserver(() => {
        if (!region.hasAttribute('data-expanded') && seen.folded === 0) {
          seen.folded = performance.now()
          seen.top = scroller.scrollTop
        }
      }).observe(region, { attributes: true, attributeFilter: ['data-expanded'] })
      ;(window as unknown as { seen: typeof seen }).seen = seen
    })

    const before = await page.locator(`${REGION} .player__scroller`).evaluate((el) => el.scrollTop)
    // The exit and the rest of the scroll together are one move down: no frame is above the last.
    const moving = sampleAfterRelease(page, 1200, true)

    await lift(client)
    await expect(page.locator(`${REGION} .player__bar`)).toBeVisible()

    const { tops } = await moving

    expect(
      tops.filter((top, index) => index > 0 && top < tops[index - 1] - 0.5),
      'the sheet only goes down, through the exit',
    ).toEqual([])

    const seen = await page.evaluate(
      () => (window as unknown as { seen: { lifted: number; folded: number; top: number } }).seen,
    )

    expect(before, 'the finger let go well above the dismiss area').toBeGreaterThan(100)
    expect(seen.folded, 'it folded').toBeGreaterThan(0)
    expect(seen.folded - seen.lifted, 'the bar is asked for at the lift').toBeLessThan(80)
    expect(seen.top, 'with the scroll still on its way to the top').toBeGreaterThan(20)
    expect(await isExpanded(page)).toBe(false)
  })

  test('a quick flick folds it, however short', async ({ page }) => {
    const client = await ready(page)
    const heading = await centreOf(page, '.player__heading')

    await drag(client, heading, 120, { steps: 4, pause: 6 })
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

const STATE_LIST = 'test-results/player-swipe-list-state.json'

test.describe('the list at «Список», and the way between the resting places by touch', () => {
  test.describe.configure({ mode: 'serial' })

  const NOTES = Array.from({ length: 20 }, (_, index) => `Нотатка для жесту ${index + 1}`)
  const detentOf = (page: Page) => view(page).getAttribute('data-detent')
  const panel = (page: Page) =>
    page.locator(`${REGION} .player__chapters [role="tabpanel"]:not([hidden])`)

  async function antiforgeryHeader(context: BrowserContext) {
    await context.request.get('/api/account/antiforgery-token')

    const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')

    return { 'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? '') }
  }

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({
      storageState: undefined,
      viewport: { width: 1280, height: 720 },
      isMobile: false,
      hasTouch: false,
    })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE_LIST })

    for (const text of NOTES) {
      const response = await context.request.post(`/api/account/notes/${BOOK}`, {
        headers: await antiforgeryHeader(context),
        data: { chapterPosition: 1, offsetSeconds: 1, text },
      })

      expect(response.status()).toBe(201)
    }

    await context.close()
  })

  test.afterAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: STATE_LIST })
    const listed = await context.request.get(`/api/account/notes/${BOOK}`)
    const { items } = (await listed.json()) as { items: { id: string; text: string }[] }

    for (const item of items.filter((entry) => NOTES.includes(entry.text))) {
      await context.request.delete(`/api/account/notes/${BOOK}/${item.id}`, {
        headers: await antiforgeryHeader(context),
      })
    }

    await context.close()
  })

  test.use({
    storageState: STATE_LIST,
    reducedMotion: 'no-preference',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  async function ready(page: Page) {
    await start(page)

    return page.context().newCDPSession(page)
  }

  /** The glide of the button is smooth: a finger put down during it would stop it. */
  async function settleAt(page: Page, detent: 'player' | 'list') {
    await expect(view(page)).toHaveAttribute('data-detent', detent)
    await expect
      .poll(async () => {
        const first = await sheetTop(page)

        await page.waitForTimeout(100)

        return Math.abs(first - (await sheetTop(page)))
      })
      .toBeLessThan(0.5)
  }

  test('a push up from the first visible row moves to «Список», and the list does not scroll first', async ({
    page,
  }) => {
    const client = await ready(page)
    const row = (await page.locator(`${REGION} .player__chapter-button`).first().boundingBox())!
    const at = { x: row.x + 40, y: row.y + row.height / 2 }

    // Before the midpoint, finger still down: the sheet has moved and the list has not scrolled.
    await drag(client, at, -200, { steps: 20, pause: 20, lift: false })
    await page.waitForTimeout(100)
    expect(await sheetTop(page)).toBeLessThan(-150)
    expect(await panel(page).evaluate((el) => el.scrollTop)).toBe(0)

    for (let step = 1; step <= 10; step += 1) {
      await new Promise((resolve) => setTimeout(resolve, 20))
      await moveTo(client, at.x, at.y - 200 - (200 * step) / 10)
    }

    await new Promise((resolve) => setTimeout(resolve, 200))
    await lift(client)

    await expect(view(page)).toHaveAttribute('data-detent', 'list')
    expect(await panel(page).evaluate((el) => el.scrollTop)).toBe(0)
  })

  test('at «Список» the list scrolls under the head, to its end, and a pull brings it back before the sheet moves', async ({
    page,
  }) => {
    const client = await ready(page)

    await page.locator(`${REGION} .player__list-toggle`).click()
    await settleAt(page, 'list')
    await page.getByRole('tab', { name: /Нотатки/ }).click()
    await expect(panel(page).locator('.note').first()).toBeVisible()
    await settleAt(page, 'list')

    const compact = (await page.locator(`${REGION} .player__compact`).boundingBox())!
    const tabs = (await page.locator(`${REGION} .player-tabs`).boundingBox())!
    const at = { x: 195, y: 500 }

    await drag(client, at, -300, { steps: 30, pause: 20, hold: 200 })
    await expect.poll(() => panel(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(100)
    expect(await page.locator(`${REGION} .player__compact`).boundingBox()).toEqual(compact)
    expect(await page.locator(`${REGION} .player-tabs`).boundingBox()).toEqual(tabs)
    await expect(view(page)).toHaveAttribute('data-detent', 'list')

    // The end of the list: the last note is whole, under the tabs and above the screen's edge.
    await panel(page).evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })

    const last = (await panel(page).locator('.note').last().boundingBox())!

    expect(last.y + last.height).toBeLessThanOrEqual(844)
    expect(last.y).toBeGreaterThanOrEqual(tabs.y + tabs.height)

    // A pull down scrolls the list back; the sheet stays put while the list has room.
    const before = await panel(page).evaluate((el) => el.scrollTop)

    await drag(client, at, 150, { steps: 30, pause: 20, hold: 200 })
    await expect.poll(() => panel(page).evaluate((el) => el.scrollTop)).toBeLessThan(before - 50)
    expect(await detentOf(page)).toBe('list')

    // From its start, the next pull is the sheet's.
    await panel(page).evaluate((el) => {
      el.scrollTop = 0
    })
    await drag(client, at, 400, { steps: 30, pause: 20, hold: 200 })
    await expect(view(page)).toHaveAttribute('data-detent', 'player')
    expect(await isExpanded(page)).toBe(true)
  })

  test('a fast flick down from «Список» ends at «Плеєр», never folded', async ({ page }) => {
    const client = await ready(page)

    await page.locator(`${REGION} .player__list-toggle`).click()
    await settleAt(page, 'list')

    await drag(client, { x: 195, y: 300 }, 400, { steps: 5, pause: 8 })

    await expect(view(page)).toHaveAttribute('data-detent', 'player')
    await page.waitForTimeout(600)
    expect(await isExpanded(page)).toBe(true)
    expect(await sheetTop(page)).toBeLessThan(0.5)
  })

  // Last: it leaves chapter 5 as the saved place, which the other tests of the describe do not want.
  test('with a late chapter playing, the list stays where it was under a finger that crosses the midpoint', async ({
    page,
  }) => {
    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
    await page.locator('.chapters__play').nth(4).click()
    await expect(collapseButton(page)).toBeVisible()
    await expect.poll(() => view(page).evaluate((el) => el.getAnimations().length)).toBe(0)

    const client = await page.context().newCDPSession(page)
    const playing = page.locator(`${REGION} .player__chapter-button[aria-current="true"]`)
    const top = () => playing.evaluate((el) => el.getBoundingClientRect().top)
    const scrolled = () => panel(page).evaluate((el) => el.scrollTop)
    const scrollerTop = () =>
      page.locator(`${REGION} .player__scroller`).evaluate((el) => el.scrollTop)

    await expect(playing).toBeVisible()

    const before = { row: await top(), list: await scrolled(), sheet: await scrollerTop() }
    const at = { x: 60, y: before.row + 20 }

    expect(before.list, 'the playing chapter was scrolled into view').toBeGreaterThan(0)

    // Past the midpoint with the finger still down.
    await drag(client, at, -330, { steps: 33, pause: 20, lift: false })
    await page.waitForTimeout(150)
    await expect(view(page)).toHaveAttribute('data-detent', 'list')
    expect(await scrolled(), 'the list has not been scrolled by the move').toBe(before.list)
    expect(
      Math.abs(before.row - (await top()) - ((await scrollerTop()) - before.sheet)),
      'the playing row moves with the sheet and not further',
    ).toBeLessThan(2)
    await lift(client)

    // Back at «Плеєр» by the button: the playing chapter is still among the rows shown.
    await page.locator(`${REGION} .player__list-toggle`).click()
    await settleAt(page, 'player')
    expect(await top()).toBeGreaterThanOrEqual(0)
    expect(await top()).toBeLessThan(844)

    // At «Список» again: scrolled to its start and to its end, the list ends where it ends.
    await page.locator(`${REGION} .player__list-toggle`).click()
    await settleAt(page, 'list')

    for (const place of ['start', 'end']) {
      await panel(page).evaluate((el, where) => {
        el.scrollTop = where === 'end' ? el.scrollHeight : 0
      }, place)
      await page.waitForTimeout(100)

      // What the panel scrolls over beyond its own box and its last row: the room is a screen, a row is 48.
      const below = await panel(page).evaluate((el) => {
        const last = el
          .querySelector('.player__chapter-list > li:last-child')!
          .getBoundingClientRect()
        const content = last.bottom - el.getBoundingClientRect().top + el.scrollTop

        return el.scrollHeight - Math.max(content, el.clientHeight)
      })

      expect(below, `no screen of blank below the last row at the ${place}`).toBeLessThanOrEqual(48)
    }
  })
})
