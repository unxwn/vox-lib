import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { waitForHydration, collapsePlayer, collapseButton } from './support'

/**
 * User Story 3 of 006: the skip intervals the listener chooses in the skip-step
 * sheet (ui §9 and §10, research R7 to R9, FR-021 to FR-030), which 011 moved
 * from a gear beside the speed select to the dock's «Крок» item and gave the
 * shape every player sheet has. The sheet's structure and keyboard path, the buttons' names and numbers, the
 * jumps from the page and the lock screen, the device memory, the rising
 * confirmation and its absence under reduced motion, and axe with the sheet
 * open.
 *
 * Serial, with one session for the file, because signing in goes through a
 * mailbox and is slow. Each test starts in a fresh context made from the saved
 * session, which holds no `voxlib.skipIntervals`, so no test inherits another's
 * choice; the ones that need a choice before the page loads write it and reload.
 */

const STATE = 'test-results/player-settings-state.json'
const BOOK_PATH = `/books/${BOOK}`
const KEY = 'voxlib.skipIntervals'

type Recorded = { __handlers: Record<string, MediaSessionActionHandler | null> }

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function toggle(page: Page) {
  return player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true })
}

/** The dock's skip-step item, which is named for both steps. */
function settingsButton(page: Page) {
  return player(page)
    .getByRole('group', { name: 'Дії програвача' })
    .getByRole('button', { name: /^Крок перемотки: / })
}

function sheet(page: Page) {
  return page.getByRole('dialog', { name: 'Крок перемотки' })
}

function button(scope: Locator, name: string) {
  return scope.getByRole('button', { name, exact: true })
}

async function audio(page: Page) {
  return page.evaluate(() => {
    const element = document.querySelector('audio')!

    return { paused: element.paused, currentTime: element.currentTime, duration: element.duration }
  })
}

async function openBook(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  // Attached, not visible: below 40em the account slot is in the page and not
  // drawn (011 FR-022), and this is only waiting for the session to resolve.
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
}

/** Remembers a pair on this device as the sheet would, then loads the book page afresh. */
async function rememberIntervals(page: Page, back: number, forward: number) {
  await openBook(page)
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [KEY, JSON.stringify({ back, forward })],
  )
  await openBook(page)
}

async function startPlaying(page: Page) {
  await page.getByRole('main').getByRole('button', { name: 'Слухати розділ Вступ' }).click()
  await expect.poll(async () => (await audio(page)).paused, { timeout: 10_000 }).toBe(false)
  await expect
    .poll(async () => (await audio(page)).currentTime, { timeout: 10_000 })
    .toBeGreaterThan(0)
  // The chapter's play control opens the full player (014 FR-006); these specs start from the bar.
  await collapsePlayer(page)
}

async function expand(page: Page): Promise<Locator> {
  await toggle(page).click()
  await expect(collapseButton(page)).toBeVisible()
  const view = page.locator('section[aria-label="Програвач"] .player__view')
  await expect(view).toBeVisible()
  return view
}

/** Moves the element itself to `seconds` and waits until it plays on from there. */
async function playFrom(page: Page, seconds: number) {
  await expect
    .poll(async () => (await audio(page)).duration, { timeout: 10_000 })
    .toBeGreaterThan(0)
  await page.evaluate((at) => {
    document.querySelector('audio')!.currentTime = at
  }, seconds)
  await expect
    .poll(async () => (await audio(page)).currentTime, { timeout: 10_000 })
    .toBeGreaterThan(seconds)
  await expect.poll(async () => (await audio(page)).paused).toBe(false)
}

/** The number drawn inside a skip button's arrow. */
function shownNumber(skip: Locator) {
  return skip.locator('.skip-icon__number')
}

/** The confirmation beside a skip button: its sibling inside the `.skip` wrapper. */
function confirmationOf(skip: Locator) {
  return skip.locator('xpath=..').locator('.skip__confirm')
}

/** Counts every confirmation ever added to the document from now on. */
async function countConfirmations(page: Page) {
  await page.evaluate(() => {
    const seen = window as unknown as { __confirmations: number }

    seen.__confirmations = 0
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof Element && node.matches('.skip__confirm')) {
            seen.__confirmations++
          }
        }
      }
    }).observe(document.body, { childList: true, subtree: true })
  })

  return () =>
    page.evaluate(() => (window as unknown as { __confirmations: number }).__confirmations)
}

test.describe('choosing the skip intervals, signed in', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test('opens from the dock, holds two groups of four, and nothing about speed', async ({
    page,
  }) => {
    await openBook(page)
    expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull()
    await startPlaying(page)

    // Not in the bar: the expanded view only.
    await expect(settingsButton(page)).toHaveCount(0)
    const view = await expand(page)
    const opener = settingsButton(page)
    await expect(opener).toHaveCount(1)
    await expect(opener).toHaveAccessibleName('Крок перемотки: назад 10 секунд, вперед 10 секунд')
    await expect(opener).toHaveAttribute('aria-haspopup', 'dialog')
    await expect(opener).toHaveAttribute('aria-expanded', 'false')

    // The item of the dock after «Зберегти», before 015's «Закрити», which ends the row.
    const last = await view.evaluate((element) => {
      const items = [...element.querySelectorAll('.player-dock button')]

      return items[items.length - 2]?.getAttribute('aria-label')
    })
    expect(last).toBe('Крок перемотки: назад 10 секунд, вперед 10 секунд')

    // By the keyboard: focus goes to the checked choice (a click leaves it on the title, 018 FR-025).
    await opener.focus()
    await page.keyboard.press('Enter')
    const dialog = sheet(page)
    await expect(dialog).toBeVisible()
    await expect(opener).toHaveAttribute('aria-expanded', 'true')
    await expect(dialog.getByRole('heading', { name: 'Крок перемотки' })).toBeVisible()
    await expect(button(dialog, 'Закрити')).toBeVisible()

    const back = dialog.getByRole('group', { name: 'Назад' })
    const forward = dialog.getByRole('group', { name: 'Вперед' })
    await expect(dialog.getByRole('group')).toHaveCount(2)

    for (const group of [back, forward]) {
      await expect(group.getByRole('radio')).toHaveCount(4)
      for (const label of ['5 с', '10 с', '15 с', '30 с']) {
        await expect(group.getByRole('radio', { name: label, exact: true })).toHaveCount(1)
      }
      await expect(group.getByRole('radio', { name: '10 с', exact: true })).toBeChecked()
    }

    // Focus lands on the checked back choice.
    await expect(back.getByRole('radio', { name: '10 с', exact: true })).toBeFocused()

    // Speed is not repeated here.
    await expect(dialog.getByRole('combobox')).toHaveCount(0)
    await expect(dialog.getByText(/швидк/i)).toHaveCount(0)

    // The close button closes it and returns focus to the opener.
    await button(dialog, 'Закрити').click()
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
    await expect(opener).toHaveAttribute('aria-expanded', 'false')
    await expect(collapseButton(page)).toBeVisible()
  })

  test('six keystrokes choose 15 back and 30 forward, at once, and a reload keeps them', async ({
    page,
  }) => {
    await openBook(page)
    await startPlaying(page)
    const view = await expand(page)

    await settingsButton(page).focus()

    // 006 SC-007, from the dock item at the default 10 and 10.
    const keys = ['Enter', 'ArrowRight', 'Tab', 'ArrowRight', 'ArrowRight']
    for (const key of keys) {
      await page.keyboard.press(key)
    }

    // Applied with the sheet still open: no confirm step.
    const dialog = sheet(page)
    await expect(dialog).toBeVisible()
    await expect(
      dialog
        .getByRole('group', { name: 'Назад' })
        .getByRole('radio', { name: '15 с', exact: true }),
    ).toBeChecked()
    await expect(
      dialog
        .getByRole('group', { name: 'Вперед' })
        .getByRole('radio', { name: '30 с', exact: true }),
    ).toBeChecked()

    await page.keyboard.press('Escape')
    expect(keys.length + 1).toBe(6)

    // Escape closes the sheet only, not the view behind it, and focus returns.
    await expect(dialog).toHaveCount(0)
    await expect(settingsButton(page)).toBeFocused()
    await expect(collapseButton(page)).toBeVisible()

    const backButton = button(view, 'Назад на 15 секунд')
    const forwardButton = button(view, 'Вперед на 30 секунд')
    await expect(backButton).toHaveCount(1)
    await expect(forwardButton).toHaveCount(1)
    await expect(shownNumber(backButton)).toHaveText('15')
    await expect(shownNumber(forwardButton)).toHaveText('30')
    await expect(button(player(page), 'Назад на 10 секунд')).toHaveCount(0)
    await expect(button(player(page), 'Вперед на 10 секунд')).toHaveCount(0)

    expect(JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!)).toEqual({
      back: 15,
      forward: 30,
    })

    // Remembered on this device across a reload.
    await openBook(page)
    await startPlaying(page)
    const bar = player(page)
    await expect(shownNumber(button(bar, 'Назад на 15 секунд'))).toHaveText('15')
    await expect(shownNumber(button(bar, 'Вперед на 30 секунд'))).toHaveText('30')

    const reopened = await expand(page)
    await settingsButton(page).focus()
    await page.keyboard.press('Enter')
    await expect(
      sheet(page)
        .getByRole('group', { name: 'Назад' })
        .getByRole('radio', { name: '15 с', exact: true }),
    ).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(button(reopened, 'Вперед на 30 секунд')).toHaveCount(1)
  })

  test('a press jumps by the chosen interval and shows «−N» or «+N», hidden from the tree', async ({
    page,
  }) => {
    // This test proves the confirmation rises; the suite's default is motion off (019 R13).
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await rememberIntervals(page, 15, 30)
    await startPlaying(page)
    const bar = player(page)
    const added = await countConfirmations(page)

    await playFrom(page, 100)
    const forwardButton = button(bar, 'Вперед на 30 секунд')
    await forwardButton.click()
    await expect(confirmationOf(forwardButton)).toHaveText('+30')
    await expect(confirmationOf(forwardButton)).toHaveAttribute('aria-hidden', 'true')
    await expect.poll(async () => (await audio(page)).currentTime).toBeGreaterThanOrEqual(130)
    expect((await audio(page)).currentTime).toBeLessThan(134)

    await playFrom(page, 200)
    const backButton = button(bar, 'Назад на 15 секунд')
    await backButton.click()
    // U+2212, the minus sign.
    await expect(confirmationOf(backButton)).toHaveText('−15')
    await expect(confirmationOf(backButton)).toHaveAttribute('aria-hidden', 'true')
    await expect.poll(async () => (await audio(page)).currentTime).toBeLessThan(189)
    expect((await audio(page)).currentTime).toBeGreaterThanOrEqual(185)

    // Gone once it has faded, so nothing is left over the button.
    await expect(confirmationOf(backButton)).toHaveCount(0)
    await expect(confirmationOf(forwardButton)).toHaveCount(0)

    // Rapid presses restart it rather than stacking a second one.
    await backButton.click()
    await backButton.click()
    await backButton.click()
    await expect(confirmationOf(backButton)).toHaveCount(1)
    expect(await added()).toBeGreaterThanOrEqual(4)

    // The keyboard shows it too, and the name is unchanged by it.
    await forwardButton.focus()
    await page.keyboard.press('Enter')
    await expect(confirmationOf(forwardButton)).toHaveText('+30')
    await expect(forwardButton).toHaveAccessibleName('Вперед на 30 секунд')

    // In the expanded view too.
    const view = await expand(page)
    const large = button(view, 'Назад на 15 секунд')
    await large.click()
    await expect(confirmationOf(large)).toHaveText('−15')
  })

  test('the lock screen and headphones jump by the chosen intervals, whatever offset they pass', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const recorded = window as unknown as Recorded
      const session = navigator.mediaSession
      const setActionHandler = session.setActionHandler.bind(session)

      recorded.__handlers = {}
      session.setActionHandler = (action, handler) => {
        recorded.__handlers[action] = handler
        setActionHandler(action, handler)
      }
    })

    await rememberIntervals(page, 15, 30)
    await startPlaying(page)
    const added = await countConfirmations(page)

    const act = (details: MediaSessionActionDetails) =>
      page.evaluate((given) => {
        ;(window as unknown as Recorded).__handlers[given.action]!(given)
      }, details)

    await playFrom(page, 300)
    await act({ action: 'seekforward', seekOffset: 10 })
    await expect.poll(async () => (await audio(page)).currentTime).toBeGreaterThanOrEqual(330)
    expect((await audio(page)).currentTime).toBeLessThan(334)

    await playFrom(page, 400)
    await act({ action: 'seekbackward', seekOffset: 5 })
    await expect.poll(async () => (await audio(page)).currentTime).toBeLessThan(389)
    expect((await audio(page)).currentTime).toBeGreaterThanOrEqual(385)

    await playFrom(page, 500)
    await act({ action: 'seekforward' })
    await expect.poll(async () => (await audio(page)).currentTime).toBeGreaterThanOrEqual(530)
    expect((await audio(page)).currentTime).toBeLessThan(534)

    // Nothing on the page was pressed, so nothing rises.
    expect(await added()).toBe(0)
  })

  test('shows no confirmation at all under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openBook(page)
    await startPlaying(page)
    const added = await countConfirmations(page)

    await playFrom(page, 100)
    const forwardButton = button(player(page), 'Вперед на 10 секунд')
    await forwardButton.click()
    await expect.poll(async () => (await audio(page)).currentTime).toBeGreaterThanOrEqual(110)
    await button(player(page), 'Назад на 10 секунд').click()

    const view = await expand(page)
    await button(view, 'Вперед на 10 секунд').click()
    await page.waitForTimeout(700)

    expect(await added()).toBe(0)
  })

  test('has no violations with the sheet open, and contrast axe can measure', async ({ page }) => {
    await openBook(page)
    await startPlaying(page)
    await expand(page)
    // By the keyboard, so focus is on a chip for the arrow key below (018 FR-025).
    await settingsButton(page).focus()
    await page.keyboard.press('Enter')
    await expect(sheet(page)).toBeVisible()

    const { violations } = await new AxeBuilder({ page }).analyze()
    expect(
      violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([])

    const inSheet = await new AxeBuilder({ page }).include('.sheet').analyze()
    expect(inSheet.violations.map((violation) => violation.id)).toEqual([])
    expect(
      inSheet.incomplete
        .filter((result) => result.id === 'color-contrast')
        .flatMap((result) => result.nodes.map((node) => node.html.slice(0, 100))),
    ).toEqual([])

    // The focus ring is drawn on the face of the focused radio.
    await page.keyboard.press('ArrowRight')
    const ring = await sheet(page)
      .locator('.chip__radio:focus-visible + .chip__face')
      .evaluate((pill) => getComputedStyle(pill).outlineStyle)
    expect(ring).toBe('solid')
  })

  test('keeps four 44px choices per row at 320 pixels, told apart in forced colours', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 })
    await openBook(page)
    await startPlaying(page)
    await expand(page)
    await settingsButton(page).click()
    const dialog = sheet(page)
    await expect(dialog).toBeVisible()

    for (const name of ['Назад', 'Вперед']) {
      const boxes = await dialog
        .getByRole('group', { name })
        .locator('.chip')
        .evaluateAll((labels) =>
          labels.map((label) => {
            const box = label.getBoundingClientRect()
            const radio = label.querySelector('input')!.getBoundingClientRect()

            return { top: box.top, height: box.height, width: box.width, radio: radio.height }
          }),
        )

      expect(boxes).toHaveLength(4)
      expect(new Set(boxes.map((box) => Math.round(box.top))).size, `${name}: one row`).toBe(1)
      for (const box of boxes) {
        expect(box.height).toBeGreaterThanOrEqual(44)
        expect(box.radio).toBeGreaterThanOrEqual(44)
      }
    }

    const overflow = await dialog.evaluate((element) => element.scrollWidth - element.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)

    // Forced colours drop the fill, so the checked pill keeps a heavier edge.
    await page.emulateMedia({ forcedColors: 'active' })
    const edges = await dialog
      .getByRole('group', { name: 'Назад' })
      .locator('.chip__face')
      .evaluateAll((faces) =>
        faces.map((face) => parseFloat(getComputedStyle(face).borderTopWidth)),
      )
    expect(edges).toEqual([1, 3, 1, 1])
  })
})
