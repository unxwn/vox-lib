import { expect, test, type Locator, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { accountAvatar, openAccountPanel, signIn } from './session-fixture'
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
  // A desktop width whatever the first test uses: the account slot is not drawn on a phone.
  const context = await browser.newContext({
    storageState: undefined,
    reducedMotion: 'reduce',
    viewport: { width: 1280, height: 800 },
  })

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
        : page.getByRole('button', { name: 'Меню', exact: true })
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

const SHEETS = [
  { name: 'speed', opener: /^Швидкість: /, title: 'Швидкість' },
  { name: 'timer', opener: /^Таймер сну: /, title: 'Таймер сну' },
  { name: 'skip step', opener: /^Крок перемотки: /, title: 'Крок перемотки' },
  { name: 'note', opener: 'Нотатка', title: 'Нотатка' },
] as const

function dock(page: Page) {
  return player(page).getByRole('group', { name: 'Дії програвача' })
}

function sheetOf(page: Page) {
  return page.locator('dialog.sheet')
}

/** The state of a closing dialog: no `open`, `inert`, and still painted. */
async function leavingState(dialog: Locator) {
  return dialog.evaluate((element) => ({
    open: element.hasAttribute('open'),
    inert: element.closest('[inert]') !== null,
  }))
}

async function sheetsReady(page: Page) {
  await startPlaying(page)
  await expect(collapse(page)).toBeVisible()
  await settle(view(page))
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test.describe(`sheets at ${viewport.width}`, () => {
    test.use({ viewport })

    for (const sheet of SHEETS) {
      test(`${sheet.name}: enters moving, leaves at once and gives the page back`, async ({
        page,
      }) => {
        await sheetsReady(page)
        const opener = dock(page).getByRole('button', { name: sheet.opener })
        const dialog = sheetOf(page)

        await opener.click()

        // Straight after the press: open, moving, and focus where 018 puts a pointer's.
        expect(await dialog.evaluate((element) => element.hasAttribute('open'))).toBe(true)
        expect(await runningOn(dialog)).toBeGreaterThan(0)
        expect(await activeIs(page, '.sheet__title')).toBe(true)

        // The first frame is the start of the entrance, not the end.
        const first = await dialog.evaluate(
          (element) =>
            new Promise<{ translate: string; opacity: string }>((resolve) =>
              requestAnimationFrame(() => {
                const style = getComputedStyle(element)

                resolve({ translate: style.translate, opacity: style.opacity })
              }),
            ),
        )

        if (viewport.width < 640) {
          expect(first.translate).not.toBe('0px')
        } else {
          expect(Number(first.opacity)).toBeLessThan(1)
        }

        await settle(dialog)
        await page.keyboard.press('Escape')

        // Straight after Escape: closed, inert, still drawn, and everything else final.
        expect(await leavingState(dialog)).toEqual({ open: false, inert: true })
        expect(await runningOn(dialog)).toBeGreaterThan(0)
        expect(await opener.evaluate((element) => element === document.activeElement)).toBe(true)
        expect(await isInert(page.locator(`${VIEW} .player__layout`))).toBe(false)

        await settle(dialog)
        await expect(dialog).toHaveCount(0)
      })
    }

    test('closes by the backdrop and by a choice, to the same end', async ({ page }) => {
      await sheetsReady(page)
      const opener = dock(page).getByRole('button', { name: /^Швидкість: / })
      const dialog = sheetOf(page)

      await opener.click()
      await settle(dialog)
      const box = (await dialog.boundingBox())!
      const point = box.y > 40 ? { x: 8, y: 8 } : { x: viewport.width - 8, y: viewport.height - 8 }

      await page.mouse.click(point.x, point.y)
      expect(await leavingState(dialog)).toEqual({ open: false, inert: true })
      expect(await opener.evaluate((element) => element === document.activeElement)).toBe(true)
      await settle(dialog)
      await expect(dialog).toHaveCount(0)

      // A choice that applies and closes: the timer's presets.
      const timer = dock(page).getByRole('button', { name: /^Таймер сну: / })

      await timer.click()
      await settle(dialog)
      await dialog.locator('label.chip', { hasText: /^15 хв$/ }).click()
      expect(await leavingState(dialog)).toEqual({ open: false, inert: true })
      expect(await runningOn(dialog)).toBeGreaterThan(0)
      await settle(dialog)
      await expect(dialog).toHaveCount(0)
    })

    test('the note sheet outlives its moment editor, and the editor gives focus back', async ({
      page,
    }) => {
      await sheetsReady(page)
      await dock(page).getByRole('button', { name: 'Нотатка', exact: true }).click()
      const note = page.getByRole('dialog', { name: 'Нотатка' })

      await settle(note)
      await note.getByRole('button', { name: /^Змінити момент/ }).click()

      const editor = page.locator('dialog.sheet').last()

      await expect(page.locator('dialog.sheet')).toHaveCount(2)
      await settle(editor)
      await page.keyboard.press('Escape')

      expect(await leavingState(editor)).toEqual({ open: false, inert: true })
      expect(await note.evaluate((element) => element.hasAttribute('open'))).toBe(true)
      expect(await isInert(note)).toBe(false)
      expect(await activeIs(page, 'dialog.sheet[open] .note-where button')).toBe(true)

      await settle(editor)
      await expect(page.locator('dialog.sheet')).toHaveCount(1)
      await expect(note).toBeVisible()
    })

    if (viewport.width < 640) {
      test('a press on the dock reaches it through the sheet that is leaving', async ({ page }) => {
        await sheetsReady(page)
        const dialog = sheetOf(page)

        await dock(page)
          .getByRole('button', { name: /^Швидкість: / })
          .click()
        await settle(dialog)
        await page.keyboard.press('Escape')

        const timer = dock(page).getByRole('button', { name: /^Таймер сну: / })
        const box = (await timer.boundingBox())!

        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
        await expect(page.getByRole('dialog', { name: 'Таймер сну' })).toHaveAttribute('open', '')
      })
    } else {
      test('a chip pressed during the entrance changes the speed', async ({ page }) => {
        await sheetsReady(page)
        const dialog = sheetOf(page)

        await dock(page)
          .getByRole('button', { name: /^Швидкість: / })
          .click()
        expect(await runningOn(dialog)).toBeGreaterThan(0)
        await dialog.locator('label.chip', { hasText: /^1,25×$/ }).click({ force: true })

        await expect(dock(page).getByRole('button', { name: /^Швидкість: / })).toHaveAccessibleName(
          'Швидкість: 1,25×',
        )
      })
    }

    test('opened again while it is leaving, it stays', async ({ page }) => {
      await sheetsReady(page)
      const opener = dock(page).getByRole('button', { name: /^Швидкість: / })
      const dialog = sheetOf(page)

      await opener.click()
      await settle(dialog)
      await page.keyboard.press('Escape')
      await opener.click()

      expect(
        await dialog.evaluate((element) => ({
          open: element.hasAttribute('open'),
          inert: element.closest('[inert]') !== null,
          focusInside: element.contains(document.activeElement),
        })),
      ).toEqual({ open: true, inert: false, focusInside: true })

      await settle(dialog)
      await expect(dialog).toHaveCount(1)
      await expect(dialog).toBeVisible()
    })
  })
}

test.describe('menus', () => {
  test.describe('the drawer at 390', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('slides in, and goes at once while it slides out', async ({ page }) => {
      await openBook(page)
      const opener = page.getByRole('button', { name: 'Меню', exact: true })
      const drawer = page.locator('dialog.nav-drawer')

      await opener.click()
      expect(await drawer.evaluate((element) => element.hasAttribute('open'))).toBe(true)
      expect(await runningOn(drawer)).toBeGreaterThan(0)
      expect(await activeIs(page, '.nav-drawer__close')).toBe(true)

      await settle(drawer)
      await page.keyboard.press('Escape')

      expect(await leavingState(drawer)).toEqual({ open: false, inert: true })
      expect(await runningOn(drawer)).toBeGreaterThan(0)
      expect(await opener.evaluate((element) => element === document.activeElement)).toBe(true)
      expect(await pageInert(page)).toBe(false)

      await settle(drawer)
      await expect(drawer).toHaveCount(0)
    })

    test('opened again while it leaves, it stays and keeps its close button focused', async ({
      page,
    }) => {
      await openBook(page)
      const opener = page.getByRole('button', { name: 'Меню', exact: true })
      const drawer = page.locator('dialog.nav-drawer')

      await opener.click()
      await settle(drawer)
      await page.keyboard.press('Escape')
      await opener.click()

      expect(await drawer.evaluate((element) => element.hasAttribute('open'))).toBe(true)
      expect(await isInert(drawer)).toBe(false)
      expect(await activeIs(page, '.nav-drawer__close')).toBe(true)
      await settle(drawer)
      await expect(drawer).toHaveCount(1)
    })
  })

  test.describe('the avatar panel at 1440', () => {
    test.use({ viewport: { width: 1440, height: 900 } })

    test('fades in, and is out of reach at once while it fades out', async ({ page }) => {
      await openBook(page)
      const panel = page.locator('.session-menu__panel')

      await openAccountPanel(page)
      expect(await runningOn(panel)).toBeGreaterThan(0)
      await settle(panel)

      // Escape.
      await page.keyboard.press('Escape')
      expect(
        await panel.evaluate((element) => ({
          hidden: element.hasAttribute('hidden'),
          inert: element.hasAttribute('inert'),
        })),
      ).toEqual({ hidden: true, inert: true })
      expect(await runningOn(panel)).toBeGreaterThan(0)
      await settle(panel)
      expect(await panel.evaluate((element) => getComputedStyle(element).display)).toBe('none')

      // Tab out of it.
      await openAccountPanel(page)
      await settle(panel)
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await expect(accountAvatar(page)).toHaveAttribute('aria-expanded', 'false')
      expect(await panel.evaluate((element) => element.hasAttribute('inert'))).toBe(true)
      expect(await runningOn(panel)).toBeGreaterThan(0)
      await settle(panel)
      expect(await panel.evaluate((element) => getComputedStyle(element).display)).toBe('none')
    })
  })
})

// --- Arriving at a chapter from the history (019 FR-018 to FR-020) -----------

const HISTORY_STATE = 'test-results/motion-history-state.json'
const SECOND = 'Частина 1, розділ 2'
const ROW = '#chapter-3'
const ENTRY = /^Слухали: Частина 1, розділ 2, 0:00 до 0:\d\d$/

function historySection(page: Page) {
  return page.getByRole('region', { name: 'Історія прослуховування' })
}

/** The arrival's light on the row, if any: its animation by name. */
async function lightOn(row: Locator) {
  return row.evaluate((element) => {
    const light = element
      .getAnimations()
      .find((animation) => (animation as CSSAnimation).animationName === 'chapter-arrival')

    return light === undefined
      ? null
      : { state: light.playState, time: Number(light.currentTime ?? 0) }
  })
}

test.describe('the history', () => {
  test.use({ storageState: HISTORY_STATE, viewport: { width: 1440, height: 900 } })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({
      storageState: undefined,
      reducedMotion: 'reduce',
      viewport: { width: 1440, height: 900 },
    })
    const page = await context.newPage()

    await signIn(page)
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${SECOND}` })
      .click()
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')?.currentTime ?? 0), {
        timeout: 30_000,
      })
      .toBeGreaterThan(7)
    await page.keyboard.press('Escape')
    await player(page).getByRole('button', { name: 'Пауза' }).first().click()
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))

    for (const key of ['voxlib.pendingHistory', 'voxlib.pendingPositions']) {
      await expect
        .poll(() => page.evaluate((queue) => localStorage.getItem(queue), key), { timeout: 8_000 })
        .toBeNull()
    }

    await context.storageState({ path: HISTORY_STATE })
    await context.close()
  })

  test('an entry answers the pointer: raised, no underline, a hand, and its button on its own', async ({
    page,
  }) => {
    await openBook(page)
    const entry = historySection(page).locator('.history-entry').first()

    await entry.scrollIntoViewIfNeeded()
    await entry.locator('.history-entry__link').hover()
    await settle(entry)

    const hovered = await entry.evaluate((element) => {
      const probe = document.createElement('span')

      probe.style.backgroundColor = 'var(--surface-raised)'
      document.body.append(probe)

      const raised = getComputedStyle(probe).backgroundColor

      probe.remove()

      const box = element.querySelector('.history-entry__when')!.getBoundingClientRect()
      const under = document.elementFromPoint(box.left + 4, box.top + box.height / 2)!

      return {
        raised,
        background: getComputedStyle(element).backgroundColor,
        underline: getComputedStyle(element.querySelector('.history-entry__link')!)
          .textDecorationLine,
        cursor: getComputedStyle(under).cursor,
      }
    })

    expect(hovered.background).toBe(hovered.raised)
    expect(hovered.underline).toBe('none')
    expect(hovered.cursor).toBe('pointer')

    const resting = await entry.evaluate((element) => {
      const probe = document.createElement('span')

      probe.style.backgroundColor = 'var(--surface-sunk)'
      document.body.append(probe)

      const sunk = getComputedStyle(probe).backgroundColor

      probe.remove()

      return sunk
    })

    await entry.locator('.history-entry__play').hover()
    await settle(entry)
    expect(await entry.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
      resting,
    )
  })

  test('from the player on the home page: the row has focus when the page is there, then glides and lights', async ({
    page,
  }) => {
    await openBook(page)
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${SECOND}` })
      .click()
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')?.paused), { timeout: 10_000 })
      .toBe(false)
    await page.keyboard.press('Escape')
    await page.evaluate(() =>
      (
        window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
      ).__reactRouterDataRouter.navigate('/'),
    )
    await expect(page).toHaveURL(/\/$/)
    await expandPlayer(page)
    await player(page).getByRole('tab', { name: 'Історія' }).click()
    await player(page).getByRole('link', { name: ENTRY }).first().click()

    await expect(page.locator(ROW)).toBeFocused()
    expect(await page.evaluate(() => document.documentElement.style.scrollBehavior)).toBe('')

    await expect
      .poll(() => lightOn(page.locator(ROW)), { timeout: 4_000 })
      .toMatchObject({
        state: 'running',
      })
    await settle(page.locator(ROW))

    const after = await page.locator(ROW).evaluate((row) => {
      const probe = document.createElement('span')

      probe.style.backgroundColor = 'var(--surface-raised)'
      document.body.append(probe)

      const raised = getComputedStyle(probe).backgroundColor

      probe.remove()

      return {
        raised,
        background: getComputedStyle(row).backgroundColor,
        shadow: getComputedStyle(row).boxShadow,
      }
    })

    expect(after.background).toBe(after.raised)
    expect(after.shadow).toBe('none')
  })

  test('from the page’s own history: the page glides and the light runs, and runs again', async ({
    page,
  }) => {
    await openBook(page)
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${SECOND}` })
      .click()
    await page.keyboard.press('Escape')
    await expect(viewContent(page)).toHaveCount(0)

    const link = historySection(page).getByRole('link', { name: ENTRY }).first()

    // The link brought to the top of the window, so the row is some way off and there is a glide to see.
    await link.evaluate((element) => element.scrollIntoView({ block: 'start' }))
    await page.evaluate(() => {
      const seen: number[] = []
      const watch = window as unknown as { __scrolls: number[] }

      watch.__scrolls = seen

      const step = () => {
        seen.push(Math.round(window.scrollY))
        requestAnimationFrame(step)
      }

      requestAnimationFrame(step)
    })
    await link.click()
    await expect(page.locator(ROW)).toBeFocused()
    await expect
      .poll(() => lightOn(page.locator(ROW)), { timeout: 4_000 })
      .toMatchObject({
        state: 'running',
      })

    const scrolls = await page.evaluate(
      () => (window as unknown as { __scrolls: number[] }).__scrolls,
    )
    const between = new Set(
      scrolls.slice(1, -1).filter((y) => y !== scrolls[0] && y !== scrolls.at(-1)),
    )

    expect(between.size, 'the window passed through places between start and end').toBeGreaterThan(
      0,
    )

    await settle(page.locator(ROW))
    await link.evaluate((element) => element.scrollIntoView({ block: 'start' }))
    // Sampled in the page, because a light at the start of its run is there for a fraction of its life.
    await page.evaluate((selector) => {
      const seen: number[] = []

      ;(window as unknown as { __lights: number[] }).__lights = seen
      window.setInterval(() => {
        const light = document
          .querySelector(selector)
          ?.getAnimations()
          .find((animation) => (animation as CSSAnimation).animationName === 'chapter-arrival')

        if (light?.playState === 'running') {
          seen.push(Number(light.currentTime))
        }
      }, 30)
    }, ROW)
    await link.click()
    await expect
      .poll(
        () => page.evaluate(() => (window as unknown as { __lights: number[] }).__lights.length),
        { timeout: 5_000 },
      )
      .toBeGreaterThan(0)

    const lights = await page.evaluate(() => (window as unknown as { __lights: number[] }).__lights)

    expect(Math.min(...lights), 'the light starts again from its beginning').toBeLessThan(600)
  })

  test('opened by its address, the row is marked and nothing lights', async ({ page }) => {
    await page.goto(`${BOOK_PATH}#chapter-3`)
    await waitForHydration(page)
    await expect(page.locator(ROW)).toHaveClass(/chapters__item--arrived/)

    const light = await lightOn(page.locator(ROW))

    expect(light === null || (light.state === 'paused' && light.time === 0)).toBe(true)
  })
})

// --- The skip confirmation (019 FR-021, FR-022) ------------------------------

const SKIP_KEY = 'voxlib.skipIntervals'

test.describe('the skip confirmation', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  async function atTheBar(page: Page, back = 10, forward = 10) {
    await openBook(page)
    await page.evaluate(
      ([key, value]) => localStorage.setItem(key, value),
      [SKIP_KEY, JSON.stringify({ back, forward })],
    )
    await startAtTheBar(page)
    await expect(
      player(page).getByRole('button', { name: `Вперед на ${forward} секунд` }),
    ).toBeVisible()
  }

  function skipButton(page: Page, name: string) {
    return player(page).getByRole('button', { name, exact: true })
  }

  /** What the button's confirmations say right now, read in one go. */
  function said(button: Locator) {
    return button
      .locator('xpath=..')
      .locator('.skip__confirm')
      .evaluateAll((nodes) => nodes.map((node) => node.textContent))
  }

  test('one press stays readable for a second, and then goes', async ({ page }) => {
    await atTheBar(page)
    const forward = skipButton(page, 'Вперед на 10 секунд')
    const confirm = forward.locator('xpath=..').locator('.skip__confirm')

    await forward.click()
    await expect(confirm).toHaveText('+10')

    const seen = await confirm.evaluate((node) => {
      const animation = node.getAnimations()[0]!

      animation.pause()
      animation.currentTime = 300

      return {
        opacity: getComputedStyle(node).opacity,
        duration: Number(animation.effect!.getTiming().duration),
      }
    })

    expect(seen.opacity).toBe('1')
    expect(seen.duration).toBe(1000)

    await confirm.evaluate((node) => node.getAnimations()[0]!.play())
    await expect(confirm).toHaveCount(0)

    // After it has gone a press starts from its own interval again.
    await forward.click()
    await expect(confirm).toHaveText('+10')
  })

  test('presses that follow one another add up, one confirmation at a time', async ({ page }) => {
    await atTheBar(page)
    const forward = skipButton(page, 'Вперед на 10 секунд')
    const back = skipButton(page, 'Назад на 10 секунд')

    await forward.click()
    expect(await said(forward)).toEqual(['+10'])
    await forward.click()
    expect(await said(forward)).toEqual(['+20'])
    await back.click()
    // The other button has its own run.
    expect(await said(back)).toEqual(['−10'])
    await forward.click()
    expect(await said(forward)).toEqual(['+30'])
  })

  test('the sum follows the interval the skip step has been given', async ({ page }) => {
    await atTheBar(page, 10, 30)
    const forward = skipButton(page, 'Вперед на 30 секунд')

    await forward.click()
    await forward.click()
    expect(await said(forward)).toEqual(['+60'])
  })

  for (const mode of ['forced-colors', 'more-contrast'] as const) {
    test(`adds nothing under ${mode}`, async ({ page }) => {
      await atTheBar(page)
      await motionOff(page, mode)

      const forward = skipButton(page, 'Вперед на 10 секунд')

      await forward.click()
      await forward.click()
      expect(await said(forward)).toEqual([])
    })
  }
})

// --- Controls (019 FR-023, FR-024; the closing message is a toast since 018 round 2) ------------------

/** The properties currently transitioning on the element itself. */
async function transitioning(locator: Locator): Promise<string[]> {
  return locator.evaluate((element) =>
    element
      .getAnimations()
      .filter((animation) => animation instanceof CSSTransition)
      .map((animation) => (animation as CSSTransition).transitionProperty),
  )
}

test.describe('controls', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('a hover starts a colour transition on a button, a dock item and a tab', async ({
    page,
  }) => {
    await startPlaying(page)
    await expect(collapse(page)).toBeVisible()
    await settle(view(page))

    const targets = [
      page.locator(`${VIEW} .player__button`).first(),
      page.locator(`${VIEW} .dock-item`).first(),
      page.locator(`${VIEW} [role="tab"]:not([aria-selected="true"])`).first(),
    ]

    for (const target of targets) {
      await target.hover()
      const properties = await transitioning(target)

      expect(
        properties.some((property) => /color|background/.test(property)),
        `a colour or background transition on ${await target.evaluate((element) => element.className)}`,
      ).toBe(true)
      await page.mouse.move(0, 0)
    }
  })

  test('a press shrinks a compact button and its release gives it back', async ({ page }) => {
    await startPlaying(page)
    await expect(collapse(page)).toBeVisible()
    await settle(view(page))

    const button = page.locator(`${VIEW} .player__button`).first()

    await button.hover()
    await page.mouse.down()
    await expect
      .poll(() => button.evaluate((element) => getComputedStyle(element).scale))
      .toBe('0.97')
    await page.mouse.up()
    await expect
      .poll(() => button.evaluate((element) => getComputedStyle(element).scale))
      .toMatch(/^(none|1)$/)
  })

  test('chips and chapter rows transition their fill, and the focus ring never does', async ({
    page,
  }) => {
    await startPlaying(page)
    await expect(collapse(page)).toBeVisible()
    await settle(view(page))

    const row = page.locator(`${VIEW} .player__chapter-button`).nth(1)
    const style = (locator: Locator) =>
      locator.evaluate((element) => {
        const computed = getComputedStyle(element)

        return {
          property: computed.transitionProperty,
          duration: computed.transitionDuration,
        }
      })

    expect((await style(row)).property).toContain('background-color')
    expect((await style(row)).duration).not.toBe('0s')

    await dock(page)
      .getByRole('button', { name: /^Швидкість: / })
      .click()
    const face = page.locator('dialog.sheet .chip__face').first()

    await settle(sheetOf(page))
    expect((await style(face)).property).toContain('background-color')
    expect((await style(face)).duration).not.toBe('0s')
    // Checking a chip changes its fill, and the fill fades. The radio sits over the
    // face, so the pointer goes to the label that holds both.
    await page.locator('dialog.sheet label.chip').nth(1).click()
    expect(
      (await transitioning(page.locator('dialog.sheet .chip__face').nth(1))).some((property) =>
        /background/.test(property),
      ),
    ).toBe(true)
    await page.keyboard.press('Escape')
    await expect(sheetOf(page)).toHaveCount(0)

    // Focus by Tab: the full ring on the next frame, with nothing fading it in.
    await page.keyboard.press('Tab')

    const ring = await page.evaluate(
      () =>
        new Promise<{ width: string; moving: string[] }>((resolve) =>
          requestAnimationFrame(() => {
            const active = document.activeElement!

            resolve({
              width: getComputedStyle(active).outlineWidth,
              moving: active
                .getAnimations()
                .map((animation) => (animation as CSSTransition).transitionProperty)
                .filter((property) => /outline/.test(property ?? '')),
            })
          }),
        ),
    )

    expect(ring.width).toBe('3px')
    expect(ring.moving).toEqual([])
  })
})

// --- Pages cross-fade (019 FR-026 to FR-028) ----------------------------------

test.describe('pages', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  /** Starts recording which view-transition animations run, and which elements are captured by name. */
  async function watchTransitions(page: Page) {
    await page.evaluate(() => {
      const watch = window as unknown as { __pseudos: string[]; __named: string[] }

      watch.__pseudos = []
      watch.__named = []
      window.setInterval(() => {
        for (const animation of document.getAnimations()) {
          const pseudo = (animation.effect as KeyframeEffect | null)?.pseudoElement

          // Only a motion that takes time: the transition's own bookkeeping is zero-length.
          if (
            pseudo?.startsWith('::view-transition') &&
            animation.playState === 'running' &&
            Number(animation.effect?.getComputedTiming().duration ?? 0) > 0
          ) {
            watch.__pseudos.push(pseudo)
          }
        }

        for (const selector of [
          '.site-header',
          '.site-footer',
          'section[aria-label="Програвач"]',
        ]) {
          const element = document.querySelector(selector)

          if (element !== null && getComputedStyle(element).viewTransitionName !== 'none') {
            watch.__named.push(selector)
          }
        }
      }, 10)
    })

    return () =>
      page.evaluate(() => {
        const watch = window as unknown as { __pseudos: string[]; __named: string[] }

        return { pseudos: [...new Set(watch.__pseudos)], named: [...new Set(watch.__named)] }
      })
  }

  async function navigateTo(page: Page, address: string) {
    await page.evaluate(
      (to) =>
        (
          window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
        ).__reactRouterDataRouter.navigate(to),
      address,
    )
  }

  test('a move between pages fades the page and nothing else', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    const report = await watchTransitions(page)

    await page.getByRole('link', { name: /Стратегія і тактика лідерства/ }).click()
    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}$`))
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await page.waitForTimeout(400)

    const seen = await report()

    expect(seen.pseudos.some((pseudo) => pseudo.includes('(page)'))).toBe(true)
    // React keeps the document itself out of the picture: it hides the root's group
    // (opacity 0, no pointer events) for the transition, so the banner, the footer
    // and the player are never part of the fade, whatever pseudo-elements exist.
    expect(seen.named).toEqual([])
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })

  test('a link of the new page works at once, in the middle of the fade', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await page.getByRole('link', { name: /Стратегія і тактика лідерства/ }).click()
    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}$`))
    await page
      .getByRole('navigation', { name: 'Навігаційний ланцюжок' })
      .getByRole('link', { name: 'Каталог' })
      .click()
    await expect(page).toHaveURL(/\/books$/)
  })

  test('going back works, and ends on the page before', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await page.getByRole('link', { name: /Стратегія і тактика лідерства/ }).click()
    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}$`))
    await page.goBack()
    await expect(page).toHaveURL(/\/books$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Каталог аудіокниг' })).toBeVisible()
  })

  test('a hash alone, or a search alone, does not fade the page', async ({ page }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    const report = await watchTransitions(page)

    await navigateTo(page, '#chapters')
    await page.waitForTimeout(400)
    await navigateTo(page, '/search?q=a')
    await expect(page).toHaveURL(/\/search\?q=a$/)
    await page.waitForTimeout(600)
    const before = (await report()).pseudos.length

    await navigateTo(page, '/search?q=b')
    await expect(page).toHaveURL(/\/search\?q=b$/)
    await page.waitForTimeout(600)

    expect((await report()).pseudos.length).toBe(before)
  })

  test('with motion off, a navigation runs no view transition', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)
    await motionOff(page, 'reduce')
    const report = await watchTransitions(page)

    await page.getByRole('link', { name: /Стратегія і тактика лідерства/ }).click()
    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}$`))
    await page.waitForTimeout(400)

    // The page's own fade has no length. The root's pseudo-elements keep the browser's
    // default animation, under a group React hides, and are not this feature's.
    expect((await report()).pseudos.filter((pseudo) => pseudo.includes('(page)'))).toEqual([])
  })
})

// --- Motion off, in each of its three ways (019 FR-029 to FR-031, SC-002) ------

/**
 * What is moving in the document right now, by target and property. A zero-length
 * animation is not motion, and the view transition's root bookkeeping, which React
 * hides, is not this feature's.
 */
async function moving(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    document
      .getAnimations()
      .filter((animation) => {
        const effect = animation.effect as KeyframeEffect | null
        const pseudo = effect?.pseudoElement ?? ''

        return (
          animation.playState === 'running' &&
          Number(effect?.getComputedTiming().duration ?? 0) > 0 &&
          !pseudo.includes('(root)')
        )
      })
      .map((animation) => {
        const effect = animation.effect as KeyframeEffect
        const target = effect.target as Element | null
        const name =
          (animation as CSSTransition).transitionProperty ??
          (animation as CSSAnimation).animationName ??
          ''

        return `${target?.tagName.toLowerCase() ?? '?'}.${target?.className ?? ''} ${effect.pseudoElement ?? ''} ${name}`
      }),
  )
}

const OFF_MODES: MotionOff[] = ['reduce', 'forced-colors', 'more-contrast']

for (const mode of OFF_MODES) {
  test.describe(`motion off by ${mode}`, () => {
    test('the player, a sheet, the account panel and a link run nothing', async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 })
      await motionOff(page, mode)
      await openBook(page)

      // Open the full player by a start control.
      await page.getByRole('main').getByRole('button', { name: 'Слухати розділ Вступ' }).click()
      await expect(collapse(page)).toBeVisible()
      expect(await moving(page)).toEqual([])

      // A sheet in and out.
      await dock(page)
        .getByRole('button', { name: /^Швидкість: / })
        .click()
      await expect(sheetOf(page)).toBeVisible()
      expect(await moving(page)).toEqual([])
      await page.keyboard.press('Escape')
      await expect(sheetOf(page)).toHaveCount(0)
      expect(await moving(page)).toEqual([])

      // The view down, with no exit left behind.
      await collapsePlayer(page)
      expect(await moving(page)).toEqual([])
      await expect(viewContent(page)).toHaveCount(0)

      // The avatar panel in and out.
      await openAccountPanel(page)
      expect(await moving(page)).toEqual([])
      await page.keyboard.press('Escape')
      expect(await moving(page)).toEqual([])

      // A link: no fade of the page.
      await page.getByRole('banner').getByRole('link', { name: 'Каталог' }).first().click()
      await expect(page).toHaveURL(/\/books$/)
      expect(await moving(page)).toEqual([])
    })

    test('the drawer runs nothing', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await motionOff(page, mode)
      await openBook(page)

      await page.getByRole('button', { name: 'Меню', exact: true }).click()
      await expect(page.getByRole('dialog', { name: 'Меню' })).toBeVisible()
      expect(await moving(page)).toEqual([])
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog', { name: 'Меню' })).toHaveCount(0)
      expect(await moving(page)).toEqual([])
    })
  })
}
