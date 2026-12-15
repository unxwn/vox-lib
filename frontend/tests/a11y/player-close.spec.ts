import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { luminanceOf } from './colour'
import { setPosition } from './library-fixture'
import { BOOK, uncheckedContrast } from './pages'
import { goodPassword } from './account-support'
import { pressSignOut, signIn } from './session-fixture'
import {
  collapsePlayer,
  endSessionUnderPage,
  expandPlayer,
  expectListenName,
  waitForHydration,
  collapseButton,
} from './support'

/**
 * Closing the current book (015 US2), against the real stack: «Закрити», the
 * last item of the expanded view's dock, stops, saves, unloads and removes the
 * player, moves focus to the page's heading, says and shows the closing, and
 * offers the closed place for the rest of the visit.
 *
 * Serial, with one session for the file, because signing in goes through a
 * mailbox and is slow. A `goto` ends the visit and with it the closed place, so
 * anything that must see the closed place moves in-site (`inSite`).
 */

const STATE = 'test-results/player-close-state.json'
const REGION = 'section[aria-label="Програвач"]'
const BOOK_PATH = `/books/${BOOK}`
const GRANT = /\/api\/books\/[^/]+\/chapters\/\d+\/recording$/
const SESSION = /\/api\/account\/session$/
const POSITION_PATH = `/api/account/listening-positions/${BOOK}`
const TITLE = 'Стратегія і тактика лідерства'

function region(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function closeItem(page: Page) {
  return region(page)
    .getByRole('group', { name: 'Дії програвача' })
    .getByRole('button', { name: 'Закрити книжку', exact: true })
}

/** Presses the book page's first listening button and waits for the sound. */
const LIVE = '.toast--closing:not([data-removed="true"])'

async function listen(page: Page) {
  await page.getByRole('main').locator('.listen__button').first().click()
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
    .toBe(false)
  await expandPlayer(page)
}

/**
 * Opens the book page and starts its first chapter, whatever place an earlier
 * test left saved. The view the press opened (014 FR-006) is left open.
 */
async function start(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
  await page.getByRole('main').getByRole('button', { name: 'Слухати розділ Вступ' }).click()
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
    .toBe(false)
  await expandPlayer(page)
}

/** Lets the element play on to `seconds` and past it. */
async function playTo(page: Page, seconds: number) {
  await page.evaluate((at) => {
    document.querySelector('audio')!.currentTime = at
  }, seconds)
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), {
      timeout: 10_000,
    })
    .toBeGreaterThanOrEqual(seconds)
}

/** Pauses from the view, then puts the paused element at exactly `seconds`. */
async function pauseAt(page: Page, seconds: number) {
  await region(page).getByRole('button', { name: 'Пауза', exact: true }).click()
  await expect.poll(() => page.evaluate(() => document.querySelector('audio')!.paused)).toBe(true)
  await page.evaluate((at) => {
    document.querySelector('audio')!.currentTime = at
  }, seconds)
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime))
    .toBe(seconds)
}

/** Every text the live region takes from now on, in order, empty ones left out. */
async function recordAnnouncements(page: Page) {
  await page.evaluate(() => {
    const live = document.querySelector('body > [role="status"]')!
    const said: string[] = []

    ;(window as unknown as { __said: string[] }).__said = said
    new MutationObserver(() => {
      const text = live.textContent ?? ''

      if (text !== '') {
        said.push(text)
      }
    }).observe(live, { childList: true, characterData: true, subtree: true })
  })

  return () => page.evaluate(() => (window as unknown as { __said: string[] }).__said.slice())
}

/** Moves in the site without a reload, which would end the visit. */
async function inSite(page: Page, path: string) {
  await page.evaluate(
    (to) =>
      (
        window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
      ).__reactRouterDataRouter.navigate(to),
    path,
  )
  await expect(page).toHaveURL(new RegExp(`${path === '/' ? '/$' : `${path}$`}`))
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

const PLACE_SAID = /^Книжку закрито\. Місце збережено: Вступ, 1:0[5-7]\.$/

test.describe('closing the book, signed in', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE, viewport: { width: 1440, height: 900 } })

  for (const { width, height } of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`closes from the last item of the row, with no question, and the player goes at ${width} pixels`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await start(page)

      const dock = region(page).getByRole('group', { name: 'Дії програвача' })

      await expect(dock.getByRole('button').last()).toHaveAccessibleName('Закрити книжку')
      await expect(closeItem(page)).toHaveText('Закрити')
      await expect(closeItem(page)).not.toHaveAttribute('aria-pressed')
      await expect(closeItem(page)).not.toHaveAttribute('aria-haspopup')

      await closeItem(page).click()

      await expect(page.locator(REGION)).toHaveCount(0)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      expect(
        await page.evaluate(() => ({
          paused: document.querySelector('audio')!.paused,
          src: document.querySelector('audio')!.hasAttribute('src'),
          metadata: navigator.mediaSession.metadata,
        })),
      ).toEqual({ paused: true, src: false, metadata: null })
    })
  }

  test('moves focus to the page heading, and says and shows where the book was left', async ({
    page,
  }) => {
    await start(page)
    await playTo(page, 65)
    const said = await recordAnnouncements(page)

    await closeItem(page).click()

    const message = page.locator('.toast--closing')

    await expect(message).toBeVisible()
    await expect(message.locator('.toast__title')).toHaveText(PLACE_SAID)
    // Said once, by the toast region, which is the polite one; the provider's own does not
    // say it a second time (018 round 2, T060).
    await expect(message.locator('xpath=ancestor::section[@aria-live="polite"]')).toHaveAttribute(
      'aria-label',
      'Сповіщення',
    )
    expect(await said()).toEqual([])

    const heading = page.locator('#main h1').first()

    await expect(heading).toBeFocused()
    await expect(heading).toHaveAttribute('tabindex', '-1')

    const [messageBox, headingBox] = await Promise.all([
      message.boundingBox(),
      heading.boundingBox(),
    ])

    expect(messageBox).not.toBeNull()
    expect(headingBox).not.toBeNull()
    expect(
      messageBox!.y >= headingBox!.y + headingBox!.height ||
        messageBox!.y + messageBox!.height <= headingBox!.y,
      'the message does not cover the heading',
    ).toBe(true)
  })

  test('stays on screen after a minute, with its two buttons, in the one polite region', async ({
    page,
  }) => {
    await page.clock.install()
    await start(page)
    await playTo(page, 2)
    await pauseAt(page, 2)
    await closeItem(page).click()

    const message = page.locator('.toast--closing')

    await expect(message.locator('.toast__title')).toHaveText(
      /^Книжку закрито\. Місце збережено: Вступ, 0:0[2-3]\.$/,
    )
    await expect(message.getByRole('button', { name: 'Продовжити слухати' })).toBeVisible()
    await expect(message.getByRole('button', { name: 'Сховати повідомлення' })).toBeVisible()
    await expect(message.locator('svg').first()).toBeVisible()

    for (let step = 0; step < 2; step += 1) {
      await page.clock.runFor(60_000)
    }

    await expect(message).toBeVisible()
  })

  test('continues from the closed place with «Продовжити слухати», and focus goes to the bar', async ({
    page,
  }) => {
    await start(page)
    await playTo(page, 65)
    await pauseAt(page, 65)
    await closeItem(page).click()

    const message = page.locator('.toast--closing')

    await message.getByRole('button', { name: 'Продовжити слухати' }).click()

    await expect(message).toHaveCount(0)
    await expect(region(page)).toBeVisible()
    await expect(region(page)).not.toHaveAttribute('data-expanded')
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')!.paused), { timeout: 10_000 })
      .toBe(false)
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), {
        timeout: 10_000,
      })
      .toBeGreaterThanOrEqual(63)
    expect(
      await page.evaluate(() => document.querySelector('audio')!.currentTime),
    ).toBeLessThanOrEqual(70)
    await expect(region(page).locator('.player__chapter')).toHaveText('Вступ')
    await expect(
      region(page).locator('.player__bar').getByRole('button', { name: 'Пауза', exact: true }),
    ).toBeFocused()
    // No way back is offered after continuing (018 clarification 12).
    await expect(page.locator(`${REGION} .way-back`)).toHaveCount(0)
    await expect(region(page)).not.toHaveAttribute('data-way-back')
  })

  test('offers a finished book «Слухати знову з початку», which starts the first chapter over', async ({
    page,
  }) => {
    await start(page)
    await page.locator('[role="tabpanel"]:not([hidden]) li').last().getByRole('button').click()
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
      .toBe(false)
    await expect(region(page).locator('.player__chapter')).not.toHaveText('Вступ')
    await expect
      .poll(() => page.evaluate(() => Number.isFinite(document.querySelector('audio')!.duration)))
      .toBe(true)
    await page.evaluate(() => {
      const element = document.querySelector('audio')!

      element.currentTime = element.duration - 1
    })
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')!.ended), { timeout: 15_000 })
      .toBe(true)
    await closeItem(page).click()

    const message = page.locator('.toast--closing')

    await expect(message.getByRole('button', { name: 'Продовжити слухати' })).toHaveCount(0)
    await message.getByRole('button', { name: 'Слухати знову з початку' }).click()

    await expect(message).toHaveCount(0)
    await expect(region(page).locator('.player__chapter')).toHaveText('Вступ')
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), {
        timeout: 10_000,
      })
      .toBeLessThan(5)
  })

  test('is dismissed by × and by Escape, and focus goes to the page heading', async ({ page }) => {
    await start(page)
    await pauseAt(page, 65)
    await closeItem(page).click()

    const message = page.locator('.toast--closing')
    const heading = page.locator('#main h1').first()

    await message.getByRole('button', { name: 'Сховати повідомлення' }).click()
    await expect(message).toHaveCount(0)
    await expect(heading).toBeFocused()

    await start(page)
    await pauseAt(page, 65)
    await closeItem(page).click()
    await expect(message).toBeVisible()
    await message.getByRole('button', { name: 'Продовжити слухати' }).focus()
    await page.keyboard.press('Escape')
    await expect(message).toHaveCount(0)
    await expect(heading).toBeFocused()
  })

  // 018 round 2 review, T064: Sonner gives focus back to whatever had it before the toast was
  // entered, so a test that enters it from the heading passes by coincidence. Enter it from
  // elsewhere, by Tab from the last footer link and by Alt+T from the first control of the page.
  for (const entry of ['Tab from the last footer link', 'Alt+T']) {
    for (const leave of ['× by Enter', 'Escape']) {
      test(`focus goes to the page heading after ${leave}, the toast entered by ${entry}`, async ({
        page,
      }) => {
        await start(page)
        await pauseAt(page, 65)
        await closeItem(page).click()

        const message = page.locator('.toast--closing')
        const heading = page.locator('#main h1').first()

        await expect(message).toBeVisible()

        if (entry === 'Alt+T') {
          await page.getByRole('link', { name: 'Каталог' }).first().focus()
          await page.keyboard.press('Alt+KeyT')
        } else {
          await page.locator('footer a').last().focus()
          await page.keyboard.press('Tab')
        }

        await expect
          .poll(() =>
            page.evaluate(
              () => !!document.activeElement?.closest('[data-sonner-toast], [data-sonner-toaster]'),
            ),
          )
          .toBe(true)

        const close = message.getByRole('button', { name: 'Сховати повідомлення' })

        await close.focus()

        if (leave === 'Escape') {
          await page.keyboard.press('Escape')
        } else {
          await page.keyboard.press('Enter')
        }

        await expect(message).toHaveCount(0)
        await expect(heading).toBeFocused()
      })
    }
  }

  test('goes when a link is followed, a book starts again, or the session ends', async ({
    page,
  }) => {
    const message = page.locator('.toast--closing')

    await start(page)
    await pauseAt(page, 65)
    await closeItem(page).click()
    await expect(message).toBeVisible()
    await page.getByRole('banner').getByRole('link', { name: 'AUDIO library', exact: true }).click()
    await expect(message).toHaveCount(0)

    await start(page)
    await pauseAt(page, 65)
    await closeItem(page).click()
    await expect(message).toBeVisible()
    await page.getByRole('main').locator('.listen__button').first().click()
    await expect(message).toHaveCount(0)
    await expect(region(page)).toBeVisible()
  })

  test('offers the closed place at once, even before the save arrives', async ({ page }) => {
    await page.route(
      (url) => url.pathname === POSITION_PATH,
      async (route) => {
        if (route.request().method() === 'PUT') {
          await new Promise((resolve) => setTimeout(resolve, 3000))
        }

        await route.continue()
      },
    )
    await start(page)
    await pauseAt(page, 65)

    await closeItem(page).click()

    const button = page.getByRole('main').locator('.listen__button').first()

    await expectListenName(button, 'Продовжити: Вступ, 1 хвилина 5 секунд', TITLE)

    // Once the delayed save lands, the server holds the closed place, give or take a second.
    await expect
      .poll(
        async () => {
          const response = await page.request.get(POSITION_PATH)

          if (!response.ok()) {
            return null
          }

          const saved = (await response.json()) as {
            chapterPosition: number
            offsetSeconds: number
          }

          return saved.chapterPosition === 1 && Math.abs(saved.offsetSeconds - 65) <= 1
            ? 'the closed place'
            : saved
        },
        { timeout: 10_000 },
      )
      .toBe('the closed place')

    await button.click()
    await expect(region(page)).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), {
        timeout: 10_000,
      })
      .toBeGreaterThanOrEqual(64)
    // The book page's start control opens the full player (014).
    await expect(collapseButton(page)).toBeVisible()
  })

  test('the continue card on the front page continues from it', async ({ page }) => {
    await start(page)
    await pauseAt(page, 125)
    await closeItem(page).click()
    await inSite(page, '/')

    const button = page.locator('.landing__continue .continue__button')

    await expect(button).toHaveAccessibleName(`Продовжити «${TITLE}»: Вступ, 2 хвилини 5 секунд`)
    await button.click()

    await expect(region(page)).toBeVisible()
    // A card's press does not open the view (014 FR-008).
    await expect(
      region(page).getByRole('button', { name: 'Розгорнути програвач', exact: true }),
    ).toHaveAttribute('aria-expanded', 'false')
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), {
        timeout: 10_000,
      })
      .toBeGreaterThanOrEqual(124)
  })

  test('ends the sleep timer and the way back', async ({ page }) => {
    await start(page)

    const pill = region(page)
      .getByRole('group', { name: 'Дії програвача' })
      .getByRole('button', { name: /^Таймер сну: / })

    await pill.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Таймер сну' })).toBeVisible()
    await page
      .getByRole('dialog', { name: 'Таймер сну' })
      .getByRole('radio', { name: '15 хв', exact: true })
      .focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(pill).not.toHaveAccessibleName('Таймер сну: вимкнено')

    await region(page).getByRole('button', { name: 'Частина 2, розділ 4', exact: true }).click()
    await expect(page.locator(`${REGION} .way-back:visible`)).toBeVisible()

    await closeItem(page).click()
    await expect(page.locator(REGION)).toHaveCount(0)

    await listen(page)
    await expect(pill).toHaveAccessibleName('Таймер сну: вимкнено')
    await expect(page.locator(`${REGION} .way-back:visible`)).toHaveCount(0)
  })

  test('closes the same when the session has ended, and says only that', async ({ page }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()

    await page.route(GRANT, (route) => route.fulfill({ status: 401 }))
    await page.route(SESSION, (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { signedIn: false, email: null, isVerifiedBeneficiary: false } })
        : route.fallback(),
    )
    await page.getByRole('main').locator('.listen__button').first().click()
    await expect(region(page)).toContainText('Сеанс завершився. Увійдіть, щоб слухати далі.')
    await expandPlayer(page)

    const dock = region(page).getByRole('group', { name: 'Дії програвача' })

    await expect(dock.getByRole('button')).toHaveCount(5)
    await expect(dock.getByRole('button').last()).toHaveAccessibleName('Закрити книжку')

    const saves: string[] = []

    page.on('request', (request) => {
      if (request.method() === 'PUT' && new URL(request.url()).pathname === POSITION_PATH) {
        saves.push(request.url())
      }
    })
    const said = await recordAnnouncements(page)

    await closeItem(page).click()

    await expect(page.locator('.toast--closing .toast__title')).toHaveText('Книжку закрито.')
    // The session message that the ended session raised is replaced by this one (021 FR-036).
    await expect(page.locator('.toast--session:not([data-removed="true"])')).toHaveCount(0)
    await expect(page.locator('.toast--closing').getByRole('button')).toHaveCount(1)
    await expect(
      page.locator('.toast--closing').getByRole('button', { name: 'Сховати повідомлення' }),
    ).toBeVisible()
    // Said by the toast region and not by the provider's.
    expect(await said()).toEqual([])
    await page.waitForTimeout(500)
    expect(saves).toEqual([])
  })

  for (const { width, height } of [
    { width: 390, height: 844 },
    { width: 320, height: 640 },
  ]) {
    test(`keeps every action whole on a phone at ${width} pixels`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await start(page)

      const dock = await region(page)
        .getByRole('group', { name: 'Дії програвача' })
        .evaluate((element) => {
          const items = [...element.querySelectorAll<HTMLElement>('.dock-item')]
          const boxes = items.map((item) => item.getBoundingClientRect())
          const tops = [...new Set(boxes.map((box) => Math.round(box.top)))]

          return {
            count: items.length,
            perRow: tops.map((top) => boxes.filter((box) => Math.round(box.top) === top).length),
            widths: boxes.map((box) => box.width),
            heights: boxes.map((box) => box.height),
            clipped: items
              .map((item) => item.querySelector<HTMLElement>('.dock-item__word')!)
              .filter((word) => word.scrollWidth > word.clientWidth)
              .map((word) => word.textContent),
          }
        })

      expect(dock.count).toBe(6)
      expect(dock.perRow).toEqual([3, 3])
      expect(Math.max(...dock.widths) - Math.min(...dock.widths)).toBeLessThanOrEqual(1.5)
      expect(dock.clipped).toEqual([])
      expect(Math.min(...dock.heights)).toBeGreaterThanOrEqual(44)
    })
  }

  for (const { width, height } of [
    { width: 1440, height: 900 },
    { width: 1024, height: 768 },
    { width: 390, height: 844 },
  ]) {
    test(`passes axe with the message on screen, and keeps it clear of what has focus at ${width} pixels`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await start(page)
      await closeItem(page).click()

      const message = page.locator('.toast--closing')

      await expect(message).toBeVisible()
      // Sonner fades a toast in, and axe blends what it reads with the page behind.
      await expect(message).toHaveCSS('opacity', '1')

      const { violations, incomplete } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze()

      expect(violations.map((violation) => violation.id)).toEqual([])

      // Over a page that scrolls under it, a fixed message comes back from axe
      // as "partially obscured" at the widths where text lies beneath it, as the
      // avatar panel's does (signed-in.spec.ts). That one reason, for that one
      // node, is allowed, and its pair is measured from computed style below;
      // anything else, and any other node, still fails.
      const unchecked = await uncheckedContrast(page, incomplete)
      const messageReasons = incomplete
        .filter((result) => result.id === 'color-contrast')
        .flatMap((result) => result.nodes)
        .filter((node) => node.html.includes('toast'))
        .flatMap((node) => node.any.map((check) => check.data?.messageKey))

      expect(
        messageReasons.filter((reason) => reason !== 'elmPartiallyObscured'),
        'axe left the message unchecked for another reason',
      ).toEqual([])
      expect(unchecked.filter((html) => !html.includes('toast'))).toEqual([])

      const pair = await message.evaluate((element) => ({
        colour: getComputedStyle(element).color,
        fill: getComputedStyle(element).backgroundColor,
      }))
      const [high, low] = [luminanceOf(pair.colour), luminanceOf(pair.fill)].sort((a, b) => b - a)

      expect(pair.fill).toMatch(/^rgb\(/)
      expect((high + 0.05) / (low + 0.05), `${pair.colour} on ${pair.fill}`).toBeGreaterThanOrEqual(
        4.5,
      )

      await page.keyboard.press('End')
      await page.locator('.site-footer a').last().focus()

      const geometry = await page.evaluate(() => {
        const notice = document.querySelector('.toast--closing')

        if (notice === null) {
          return null
        }

        const box = notice.getBoundingClientRect()
        const link = document.activeElement!.getBoundingClientRect()

        return {
          overlaps:
            link.left < box.right &&
            link.right > box.left &&
            link.top < box.bottom &&
            link.bottom > box.top,
          padding: parseFloat(getComputedStyle(document.body).paddingBottom),
          height: box.height,
        }
      })

      expect(geometry, 'the message was still on screen').not.toBeNull()
      expect(geometry!.overlaps).toBe(false)
      expect(geometry!.padding).toBeGreaterThanOrEqual(geometry!.height)
    })
  }

  test('appears without motion when motion is reduced', async ({ page }) => {
    // The suite's default is motion off; this first proves the entrance runs (019 R13).
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await start(page)
    await closeItem(page).click()
    await expect(page.locator(LIVE)).toBeVisible()
    expect(
      await page.locator(LIVE).evaluate((element) => getComputedStyle(element).transitionDuration),
    ).not.toBe('0s')

    await page.emulateMedia({ reducedMotion: 'reduce' })
    await listen(page)
    // The first message is still leaving for a moment, and a second stands beside it.
    await closeItem(page).click()
    await expect(page.locator(LIVE)).toBeVisible()
    expect(
      await page.locator(LIVE).evaluate((element) => getComputedStyle(element).transitionDuration),
    ).toBe('0s')
    expect(await page.locator(LIVE).evaluate((element) => element.getAnimations().length)).toBe(0)
  })

  test('remembers nothing after a reload', async ({ page }) => {
    await start(page)
    await pauseAt(page, 65)
    await closeItem(page).click()
    await expect(page.locator(REGION)).toHaveCount(0)

    await page.reload()
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()

    await expect(page.locator(REGION)).toHaveCount(0)
    await expect(page.locator('.toast--closing')).toHaveCount(0)
    await expect(page.getByRole('main').locator('.listen__button').first()).toHaveText(
      /^Продовжити: /,
    )
  })

  test('closes while the recording is still loading, keeping the place it was to start from', async ({
    page,
    context,
  }) => {
    await setPosition(context, BOOK, { chapterPosition: 1, offsetSeconds: 65, finished: false })
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
    await page.route(GRANT, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 3000))
      await route.continue()
    })

    await page
      .getByRole('main')
      .getByRole('button', { name: 'Продовжити: Вступ, 1 хвилина 5 секунд' })
      .click()
    await expandPlayer(page)
    await closeItem(page).click()

    await expect(page.locator('.toast--closing .toast__title')).toHaveText(
      'Книжку закрито. Місце збережено: Вступ, 1:05.',
    )
    await page.waitForTimeout(500)

    const saved = (await (await page.request.get(POSITION_PATH)).json()) as {
      offsetSeconds: number
    }

    expect(Math.abs(saved.offsetSeconds - 65)).toBeLessThanOrEqual(1)
  })

  test("the catalogue card's badge continues from it", async ({ page }) => {
    await start(page)
    await pauseAt(page, 65)
    await closeItem(page).click()
    await inSite(page, '/books')

    const badge = page
      .locator('.book-card')
      .filter({ has: page.getByRole('link', { name: TITLE }) })
      .locator('button.book-card__button')

    await badge.hover()
    await expect(badge).toHaveAccessibleName('Продовжити')
    await badge.click()

    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), {
        timeout: 10_000,
      })
      .toBeGreaterThanOrEqual(64)
    await collapsePlayer(page)
  })

  // Last: signing out ends the session the whole file shares.
  test('goes when the listener signs out, with the place it offered', async ({ page }) => {
    const message = page.locator('.toast--closing')

    await start(page)
    await pauseAt(page, 65)
    await closeItem(page).click()
    await expect(message).toBeVisible()
    await pressSignOut(page)
    await expect(message).toHaveCount(0)
  })
})

test.describe('a closed place belongs to the account that closed it', () => {
  test.use({ storageState: undefined, viewport: { width: 1440, height: 900 } })

  test('is not offered to the next account to sign in on the same page', async ({ browser }) => {
    // Their own contexts: signing in over a session ends it on the server, and the
    // saved state of the file's other tests must not be what that changes.
    const second = await browser.newContext({ storageState: undefined })
    const other = await signIn(await second.newPage())

    await second.close()

    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()

    await signIn(page)
    await start(page)
    await pauseAt(page, 65)
    await closeItem(page).click()
    await expect(page.locator(REGION)).toHaveCount(0)
    await expectListenName(
      page.getByRole('main').locator('.listen__button').first(),
      'Продовжити: Вступ, 1 хвилина 5 секунд',
      TITLE,
    )

    // The session ends under the page, as it does by expiry or in another tab, so
    // the site's own sign-out, which forgets the place, never runs.
    await endSessionUnderPage(page)
    await inSite(page, '/library')
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeAttached()
    await page.unrouteAll({ behavior: 'ignoreErrors' })

    await inSite(page, '/sign-in')
    await waitForHydration(page)
    await page.getByLabel('Адреса електронної пошти').fill(other)
    await page.getByLabel('Пароль', { exact: true }).fill(goodPassword)
    await page.getByRole('button', { name: 'Увійти' }).click()
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible({
      timeout: 30_000,
    })

    // Still the same visit, so a place that was not dropped would still be here.
    await inSite(page, BOOK_PATH)
    await expect(page.getByRole('main').locator('.listen__button').first()).not.toHaveText(
      /^Продовжити/,
    )
    await inSite(page, '/')
    await expect(page.locator('.landing__continue .continue__button')).toHaveCount(0)

    await context.close()
  })
})
