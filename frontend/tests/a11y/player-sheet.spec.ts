import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * 022: the phone player's two resting places, «Плеєр» and «Список», as contracts/ui.md
 * section 1 draws them, and the button, the intents, the reach and the decoration that
 * go with them. The touch paths (the finger, the snapping) are in player-swipe.spec.ts.
 *
 * Touch and `isMobile` on (the dismiss area exists only for a coarse pointer), motion off
 * as the suite is: a move by the button is then complete in the next frame, so a geometry
 * test reads it at once. WebKit cannot be run here (quickstart.md is the owner's list).
 *
 * Serial, with one session for the file.
 */

const REGION = 'section[aria-label="Програвач"]'
const LIST_BUTTON = 'Список на весь екран'

type Size = { name: string; width: number; height: number; rows: number }

/** Whole rows the panel shows at «Плеєр» (SC-002); 320 by 568 shows the panel below the edge. */
const SIZES: Size[] = [
  { name: '390 × 844', width: 390, height: 844, rows: 2 },
  { name: '390 × 664', width: 390, height: 664, rows: 1 },
  { name: '375 × 667', width: 375, height: 667, rows: 1 },
  { name: '320 × 568', width: 320, height: 568, rows: 0 },
]

const view = (page: Page) => page.locator(`${REGION} .player__view`)
const listButton = (page: Page) =>
  page.locator(`${REGION} .player__view`).getByRole('button', { name: LIST_BUTTON })

/** Opens the full player from the book page's start control and waits for 019's rise to end. */
async function open(page: Page) {
  await page.goto(`/books/${BOOK}`)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
  await page.getByRole('main').locator('.listen__button').click()
  await expect(page.locator(`${REGION} button.player__collapse`)).toBeVisible()
  await settle(page)
}

async function settle(page: Page) {
  await expect
    .poll(() => view(page).evaluate((el) => el.getAnimations({ subtree: true }).length))
    .toBe(0)
  await expect(view(page)).toHaveAttribute('data-detent', /player|list/)
}

/** Presses the list button and waits until the view has moved to `detent`. */
async function goTo(page: Page, detent: 'player' | 'list') {
  if ((await view(page).getAttribute('data-detent')) !== detent) {
    await listButton(page).click()
  }

  await expect(view(page)).toHaveAttribute('data-detent', detent)
  // Motion is off, so the scroll is instant; the scroll position follows in a frame or two.
  await expect
    .poll(() =>
      view(page).evaluate((el, wanted) => {
        const scroller = el.querySelector('.player__scroller') as HTMLElement
        const sheet = el.querySelector('.player__sheet') as HTMLElement

        return wanted === 'list'
          ? Math.abs(scroller.scrollTop - (scroller.scrollHeight - scroller.clientHeight))
          : Math.abs(scroller.scrollTop - sheet.offsetTop)
      }, detent),
    )
    .toBeLessThan(2)
}

function box(page: Page, selector: string) {
  return page
    .locator(`${REGION} ${selector}`)
    .first()
    .evaluate((el) => {
      const rect = el.getBoundingClientRect()

      return { top: rect.top, bottom: rect.bottom, height: rect.height, left: rect.left }
    })
}

/** Rows of the selected tab's panel that are wholly inside the screen. */
function wholeRows(page: Page) {
  return page.evaluate(
    () =>
      [
        ...document.querySelectorAll<HTMLElement>(
          '.player__chapters [role="tabpanel"]:not([hidden]) .player__chapter-button',
        ),
      ].filter((row) => {
        const rect = row.getBoundingClientRect()

        return rect.top >= 0 && rect.bottom <= window.innerHeight
      }).length,
  )
}

const STATE_PLACES = 'test-results/player-sheet-places-state.json'

test.describe('the two resting places', () => {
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
    await context.storageState({ path: STATE_PLACES })
    await context.close()
  })

  test.use({
    storageState: STATE_PLACES,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  for (const size of SIZES) {
    test.describe(size.name, () => {
      test.use({ viewport: { width: size.width, height: size.height } })

      test('«Плеєр»: a head at the top, the compact row hidden, the first rows of the list', async ({
        page,
      }) => {
        await open(page)

        const head = await box(page, '.player__head')

        expect(head.top).toBeLessThan(0.5)
        expect(head.height).toBe(60)
        await expect(page.locator(`${REGION} button.player__collapse`)).toBeVisible()
        await expect(listButton(page)).toBeVisible()
        expect(
          await page
            .locator(`${REGION} .player__compact`)
            .evaluate((el) => +getComputedStyle(el).opacity),
        ).toBe(0)
        await expect(view(page)).toHaveAttribute('data-detent', 'player')
        await expect(
          page.locator(`${REGION} .player__chapters [role="tabpanel"]:not([hidden])`),
        ).toHaveCSS('overflow-y', 'hidden')

        if (size.rows > 0) {
          expect(await wholeRows(page), 'whole rows inside the screen').toBeGreaterThanOrEqual(
            size.rows,
          )
        }
      })

      test('«Список»: the compact row on top, the tabs under it, the list to the bottom edge', async ({
        page,
      }) => {
        await open(page)
        await goTo(page, 'list')

        const compact = await box(page, '.player__compact')
        const tabs = await box(page, '.player__chapters .player-tabs')
        const panel = await box(page, '.player__chapters [role="tabpanel"]:not([hidden])')

        expect(compact.top).toBeLessThan(0.5)
        expect(compact.height).toBe(60)
        expect(tabs.top).toBeGreaterThanOrEqual(60)
        expect(Math.abs(panel.bottom - size.height)).toBeLessThanOrEqual(1)
        await expect(
          page.locator(`${REGION} .player__chapters [role="tabpanel"]:not([hidden])`),
        ).toHaveCSS('overflow-y', 'auto')
        expect(
          await page
            .locator(`${REGION} .player__compact`)
            .evaluate((el) => +getComputedStyle(el).opacity),
        ).toBe(1)

        const text = await page.locator(`${REGION} .player__compact`).innerText()
        const playing = await page
          .locator(`${REGION} .player__chapter-button[aria-current="true"] .player__chapter-title`)
          .innerText()

        expect(text).toContain('Стратегія і тактика лідерства')
        expect(text).toContain(playing)
        expect(text).toMatch(/\d:\d\d/)
      })
    })
  }

  test('the playing chapter is inside the screen when the view opens, and after another starts', async ({
    page,
  }) => {
    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
    await page.locator('.chapters__play').nth(4).click()
    await expect(page.locator(`${REGION} button.player__collapse`)).toBeVisible()
    await settle(page)

    const playing = page.locator(`${REGION} .player__chapter-button[aria-current="true"]`)
    const inside = () =>
      playing.evaluate((row) => {
        const rect = row.getBoundingClientRect()

        return rect.top >= 0 && rect.bottom <= window.innerHeight
      })

    await expect(playing).toContainText('Частина 2, розділ 1')
    expect(await inside(), 'at «Плеєр»').toBe(true)

    await goTo(page, 'list')
    await page
      .locator(`${REGION} .player__chapter-button`)
      .filter({ hasText: 'Частина 2, розділ 3' })
      .click()
    await expect(playing).toContainText('Частина 2, розділ 3')
    expect(await inside(), 'at «Список», after another starts').toBe(true)
  })
})

const STATE_REACH = 'test-results/player-sheet-reach-state.json'

test.describe('the button, the reach and the intents', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({
      storageState: undefined,
      viewport: { width: 1280, height: 720 },
      isMobile: false,
      hasTouch: false,
    })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE_REACH })
    await context.close()
  })

  test.use({
    storageState: STATE_REACH,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  const playButtons = (page: Page) =>
    page
      .getByRole('region', { name: 'Програвач' })
      .getByRole('button', { name: /^(Пауза|Відтворити)$/ })
  const active = (page: Page) =>
    page.evaluate(
      () =>
        document.activeElement?.getAttribute('aria-label') ??
        document.activeElement?.className ??
        '',
    )
  const detentOf = (page: Page) => view(page).getAttribute('data-detent')

  test('the list button is a toggle: Enter moves, focus stays, motion off is instant', async ({
    page,
  }) => {
    await open(page)

    const button = listButton(page)

    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await button.focus()
    await page.keyboard.press('Enter')
    // The next frame: motion is off, so the scroll is instant and no glide is waited for.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(0))))
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(0))))
    await expect(view(page)).toHaveAttribute('data-detent', 'list')
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(button).toBeFocused()

    const atEnd = await view(page).evaluate((el) => {
      const scroller = el.querySelector('.player__scroller') as HTMLElement

      return scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop
    })

    expect(atEnd, 'complete in the next frames').toBeLessThan(1)

    await page.keyboard.press('Enter')
    await expect(view(page)).toHaveAttribute('data-detent', 'player')
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect(button).toBeFocused()
  })

  test('what is under the head is inert, and one play button is reachable at each place', async ({
    page,
  }) => {
    await open(page)

    const compact = page.locator(`${REGION} .player__compact`)
    const controls = page.locator(`${REGION} .player__controls`)
    const collapse = page.locator(`${REGION} button.player__collapse`)

    await expect(compact).toHaveAttribute('inert', '')
    await expect(controls).not.toHaveAttribute('inert')
    await expect(collapse).not.toHaveAttribute('inert')
    await expect(playButtons(page)).toHaveCount(1)

    await goTo(page, 'list')
    await expect(compact).not.toHaveAttribute('inert')
    await expect(controls).toHaveAttribute('inert', '')
    await expect(collapse).toHaveAttribute('inert', '')
    await expect(playButtons(page)).toHaveCount(1)
  })

  test('the keyboard order at each place', async ({ page }) => {
    await open(page)
    await page.locator(`${REGION} button.player__collapse`).focus()
    await page.keyboard.press('Tab')
    expect(await active(page)).toBe(LIST_BUTTON)
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => document.activeElement?.className)).toContain('player__slider')

    await goTo(page, 'list')
    await page.locator(`${REGION} .player__compact button`).focus()
    await page.keyboard.press('Tab')
    expect(await active(page)).toBe(LIST_BUTTON)
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('tab')
  })

  test('focus is moved to the list button before the part it was in goes inert', async ({
    page,
  }) => {
    await open(page)
    await page.locator(`${REGION} .player__slider`).focus()
    await listButton(page).evaluate((el) => (el as HTMLButtonElement).click())
    await expect(view(page)).toHaveAttribute('data-detent', 'list')
    await expect(listButton(page)).toBeFocused()

    await page.locator(`${REGION} .player__compact button`).focus()
    await listButton(page).evaluate((el) => (el as HTMLButtonElement).click())
    await expect(view(page)).toHaveAttribute('data-detent', 'player')
    await expect(listButton(page)).toBeFocused()

    await page.locator(`${REGION} button.player__collapse`).focus()
    await listButton(page).evaluate((el) => (el as HTMLButtonElement).click())
    await expect(listButton(page)).toBeFocused()
  })

  test('a pointer on a tab, or the keyboard entering the list, goes to «Список»; arrows do not', async ({
    page,
  }) => {
    await open(page)
    await page.getByRole('tab', { name: /Нотатки/ }).click()
    await expect(page.getByRole('tab', { name: /Нотатки/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(view(page)).toHaveAttribute('data-detent', 'list')

    await goTo(page, 'player')
    await page.getByRole('tab', { name: 'Розділи' }).click()
    await expect(view(page)).toHaveAttribute('data-detent', 'list')

    await goTo(page, 'player')
    await page.getByRole('tab', { name: 'Розділи' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('tab', { name: /Нотатки/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(await detentOf(page), 'an arrow among the tabs is not work with the list').toBe('player')
    await page.keyboard.press('ArrowLeft')
    await expect(page.getByRole('tab', { name: 'Розділи' })).toHaveAttribute(
      'aria-selected',
      'true',
    )

    await page.keyboard.press('Tab')
    await expect(view(page)).toHaveAttribute('data-detent', 'list')

    const row = page.locator(`${REGION} .player__chapter-button`).first()

    await expect(row).toBeFocused()
    await expect
      .poll(() => row.evaluate((el) => el.getBoundingClientRect().bottom <= window.innerHeight))
      .toBe(true)
  })

  test('a press on a chapter at «Список» starts it and stays there', async ({ page }) => {
    await open(page)
    await goTo(page, 'list')
    await page
      .locator(`${REGION} .player__chapter-button`)
      .filter({ hasText: 'Частина 1, розділ 2' })
      .click()
    await expect(
      page.locator(`${REGION} .player__chapter-button[aria-current="true"]`),
    ).toContainText('Частина 1, розділ 2')
    expect(await detentOf(page)).toBe('list')
  })

  test('a view folded at «Список» opens again at «Плеєр», with focus on the heading and the playing chapter in sight', async ({
    page,
  }) => {
    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
    await page.locator('.chapters__play').nth(4).click()
    await expect(page.locator(`${REGION} button.player__collapse`)).toBeVisible()
    await settle(page)
    await goTo(page, 'list')
    await page.keyboard.press('Escape')
    await expect(page.locator(`${REGION} .player__layout`)).toHaveCount(0)

    // Watched from before the second opening: the controls are never inert in any commit of it.
    await page.evaluate(() => {
      const seen = { inert: false }
      const look = () => {
        if (document.querySelector('.player__controls[inert]') !== null) {
          seen.inert = true
        }
      }

      ;(window as unknown as { controlsSeen: typeof seen }).controlsSeen = seen
      new MutationObserver(look).observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['inert'],
      })
    })
    await page.locator('.chapters__play').nth(4).click()
    await expect(page.locator(`${REGION} button.player__collapse`)).toBeVisible()
    await settle(page)

    await expect(page.locator(`${REGION} .player__heading`)).toBeFocused()
    await expect(view(page)).toHaveAttribute('data-detent', 'player')
    expect(
      await page.evaluate(
        () => (window as unknown as { controlsSeen: { inert: boolean } }).controlsSeen.inert,
      ),
    ).toBe(false)
    expect(
      await page
        .locator(`${REGION} .player__chapter-button[aria-current="true"]`)
        .evaluate((row) => {
          const rect = row.getBoundingClientRect()

          return rect.top >= 0 && rect.bottom <= window.innerHeight
        }),
      'the playing row is inside the screen',
    ).toBe(true)
  })

  test('Escape at «Список» folds, and the next opening is «Плеєр»; resizing leaves the band and back', async ({
    page,
  }) => {
    await open(page)
    // Folded and opened again by the bar's toggle, so focus is owed to the toggle and not to the start control.
    await page.keyboard.press('Escape')
    await expect(page.locator(`${REGION} .player__layout`)).toHaveCount(0)

    const toggle = page
      .getByRole('region', { name: 'Програвач' })
      .getByRole('button', { name: 'Розгорнути програвач', exact: true })

    await toggle.click()
    await expect(page.locator(`${REGION} button.player__collapse`)).toBeVisible()
    await settle(page)
    await goTo(page, 'list')
    await listButton(page).focus()
    await page.keyboard.press('Escape')
    await expect(page.locator(`${REGION} .player__layout`)).toHaveCount(0)
    await expect(toggle).toBeFocused()

    await toggle.click()
    await expect(page.locator(`${REGION} button.player__collapse`)).toBeVisible()
    await settle(page)
    await expect(view(page)).toHaveAttribute('data-detent', 'player')

    await goTo(page, 'list')
    await page.setViewportSize({ width: 1024, height: 768 })
    await expect(view(page)).not.toHaveAttribute('data-detent')
    await expect(page.locator(`${REGION} .player__controls`)).not.toHaveAttribute('inert')
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(view(page)).toHaveAttribute('data-detent', 'player')
  })

  for (const [width, height] of [
    [390, 844],
    [320, 568],
  ]) {
    test(`axe finds nothing at either place at ${width} × ${height}, and the head's buttons are 44 or more`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await open(page)

      for (const detent of ['player', 'list'] as const) {
        await goTo(page, detent)

        const { violations } = await new AxeBuilder({ page }).analyze()

        expect(
          violations.map((violation) => `${violation.id}: ${violation.help}`),
          `at ${detent}`,
        ).toEqual([])

        const small = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('.player__head button')]
            .filter((button) => !button.closest('[inert]'))
            .map((button) => ({
              name: button.getAttribute('aria-label'),
              ...button.getBoundingClientRect().toJSON(),
            }))
            .filter((button) => button.width < 44 || button.height < 44)
            .map((button) => `${button.name} ${button.width}x${button.height}`),
        )

        expect(small, `at ${detent}`).toEqual([])
      }
    })
  }
})

const STATE_DESKTOP = 'test-results/player-sheet-desktop-state.json'

test.describe('a desktop pointer on a narrow window', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({
      storageState: undefined,
      viewport: { width: 1280, height: 720 },
    })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE_DESKTOP })
    await context.close()
  })

  test.use({
    storageState: STATE_DESKTOP,
    viewport: { width: 600, height: 800 },
    hasTouch: false,
    isMobile: false,
  })

  test('has no dismiss area, the button works and the wheel never folds it', async ({ page }) => {
    await open(page)

    await expect(page.locator(`${REGION} .player__dismiss`)).toBeHidden()
    await expect(view(page)).toHaveAttribute('data-detent', 'player')

    await page.mouse.move(300, 300)
    await page.mouse.wheel(0, -2000)
    await page.waitForTimeout(300)
    await expect(page.locator(`${REGION} button.player__collapse`)).toBeVisible()
    await expect(view(page)).toHaveAttribute('data-detent', 'player')

    await goTo(page, 'list')
    await goTo(page, 'player')
  })
})

const STATE_DECORATION = 'test-results/player-sheet-decoration-state.json'

test.describe('the decoration that follows the sheet', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({
      storageState: undefined,
      viewport: { width: 1280, height: 720 },
      isMobile: false,
      hasTouch: false,
    })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE_DECORATION })
    await context.close()
  })

  test.use({
    storageState: STATE_DECORATION,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  /** What drives the animations of the compact row and of what is in it: the timeline's class name, one per animation. */
  const timelines = (page: Page, selector = '.player__compact') =>
    page
      .locator(`${REGION} ${selector}`)
      .evaluateAll((elements) =>
        elements.flatMap((el) =>
          el.getAnimations().map((animation) => animation.timeline?.constructor.name ?? 'none'),
        ),
      )

  /** Open, and past the view's own rise, which is the only time-based animation on it. */
  async function openAndWait(page: Page) {
    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
    await page.getByRole('main').locator('.listen__button').click()
    await expect(page.locator(`${REGION} button.player__collapse`)).toBeVisible()
    await expect
      .poll(() =>
        view(page).evaluate(
          (el) =>
            el
              .getAnimations()
              .filter((animation) => (animation.effect as KeyframeEffect).target === el).length,
        ),
      )
      .toBe(0)
  }

  test.describe('with motion allowed', () => {
    test.use({ reducedMotion: 'no-preference' })

    test('the compact row is tied to the scroll, and is whole at «Список»', async ({ page }) => {
      await openAndWait(page)
      await listButton(page).click()
      await expect(view(page)).toHaveAttribute('data-detent', 'list')
      // The glide is smooth, and ends at the end of the scroll range.
      await expect
        .poll(() =>
          view(page).evaluate((el) => {
            const scroller = el.querySelector('.player__scroller') as HTMLElement

            return scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop
          }),
        )
        .toBeLessThan(1)

      const kinds = await timelines(page)

      test.skip(kinds.length === 0, 'this browser has no scroll-linked animations')
      expect(kinds).toHaveLength(1)
      expect(['ScrollTimeline', 'ViewTimeline']).toContain(kinds[0])
      // The row's content has its own: the cover, the titles and the play button.
      expect(await timelines(page, '.player__compact > *')).toEqual([
        'ViewTimeline',
        'ViewTimeline',
        'ViewTimeline',
      ])
      await expect(page.locator(`${REGION} .player__compact`)).toHaveCSS('opacity', '1')
    })

    for (const [width, height] of [
      [390, 844],
      [390, 664],
    ]) {
      test.describe(`${width} × ${height}`, () => {
        test.use({ viewport: { width, height } })

        test('the head has its surface before any text shows on it, at every place between', async ({
          page,
        }) => {
          await openAndWait(page)

          const kinds = await timelines(page)

          test.skip(kinds.length === 0, 'this browser has no scroll-linked animations')

          // A script holds the places between «Плеєр» and «Список» that a finger passes through.
          const range = await view(page).evaluate((el) => {
            const scroller = el.querySelector('.player__scroller') as HTMLElement
            const sheet = el.querySelector('.player__sheet') as HTMLElement

            scroller.style.scrollSnapType = 'none'

            return { from: sheet.offsetTop, to: scroller.scrollHeight - scroller.clientHeight }
          })
          const travels = [
            30,
            60,
            120,
            240,
            ...Array.from({ length: 10 }, (_, tenth) =>
              Math.round(((range.to - range.from) * (tenth + 1)) / 10),
            ),
          ]

          for (const travel of travels) {
            const read = await view(page).evaluate(async (el, top) => {
              const scroller = el.querySelector('.player__scroller') as HTMLElement
              const compact = el.querySelector('.player__compact') as HTMLElement
              const transport = el.querySelector('.player__transport--large') as HTMLElement

              scroller.scrollTop = top
              await new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              )

              const style = getComputedStyle(compact)
              const ground = style.backgroundColor
              const opacity = Number(style.opacity)
              const alpha =
                ground === 'transparent' ? 0 : Number(ground.split(',')[3]?.replace(')', '') ?? 1)

              return {
                // What the row's surface is worth on the screen: its colour's alpha, under the row's opacity.
                surface: (Number.isNaN(alpha) ? 1 : alpha) * opacity,
                transportTop: transport.getBoundingClientRect().top,
                text:
                  opacity *
                  Math.max(
                    ...[...compact.children].map((child) =>
                      Number(getComputedStyle(child).opacity),
                    ),
                  ),
              }
            }, range.from + travel)

            if (travel >= 60) {
              expect(read.surface, `the head's surface at a travel of ${travel}`).toBe(1)
            }

            if (read.transportTop < 60 && read.text > 0) {
              expect(read.surface, `text only over a surface at a travel of ${travel}`).toBe(1)
            }
          }
        })
      })
    }
  })

  for (const [name, options] of [
    ['reduced motion', { reducedMotion: 'reduce' }],
    ['forced colours', { forcedColors: 'active' }],
    ['more contrast', { contrast: 'more' }],
  ] as const) {
    test.describe(`with ${name}`, () => {
      test.use(options)

      test('nothing is tied to the scroll, and the row appears at once at «Список»', async ({
        page,
      }) => {
        await openAndWait(page)
        await listButton(page).click()
        await expect(view(page)).toHaveAttribute('data-detent', 'list')

        expect(await timelines(page)).toEqual([])
        expect(await timelines(page, '.player__compact > *')).toEqual([])
        await expect(page.locator(`${REGION} .player__compact`)).toHaveCSS('opacity', '1')
      })
    })
  }
})
