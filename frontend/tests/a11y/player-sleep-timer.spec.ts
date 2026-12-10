import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page, type Request } from '@playwright/test'
import { BOOK } from './pages'
import { pressSignOut, signIn } from './session-fixture'
import { clearSingleChapterBook, seedSingleChapterBook } from './single-chapter-fixture'
import { collapsePlayer, expandPlayer, expectListenName, waitForHydration } from './support'

/**
 * The sleep timer (009), against the real stack, as 011 re-drew it: the dock
 * item and the sheet in the expanded player, the countdown that runs only while audio plays, and the stop.
 *
 * Specs that move time install `page.clock` before the first navigation, then
 * pause it once audio plays, so a minute is exactly a minute however slowly the
 * test runs, and move it in steps of at most a minute (research R3): one jump
 * of 15 minutes makes the recording address look expired and may start a
 * recovery mid-jump. The audio itself still plays in real seconds, which is why
 * the chapter choice is proved in real time near a chapter's end.
 *
 * Serial, with one session for the file, because signing in goes through a
 * mailbox and is slow.
 */

const STATE = 'test-results/player-sleep-timer-state.json'
const BOOK_PATH = `/books/${BOOK}`
const REGION = 'section[aria-label="Програвач"]'
const GRANT = /\/api\/books\/[^/]+\/chapters\/\d+\/recording$/
const POSITION = /\/api\/account\/listening-positions\//
const POSITION_PATH = `/api/account/listening-positions/${BOOK}`
const STOPPED = 'Таймер сну зупинив відтворення.'
const FINISHED = 'Книжку завершено.'
const LAST_CHAPTER = 'Частина 2, розділ 4'
/** BOOK's title, which every listening button's name ends with. */
const TITLE = 'Стратегія і тактика лідерства'

/** The sheet's chips in order with nothing remembered, as 014 contracts/ui.md words them. */
const CHIPS = ['10 хв', '15 хв', '20 хв', '30 хв', '45 хв', '1 год', 'До кінця розділу']

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function toggle(page: Page) {
  return player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true })
}

/** The expanded view: the element the toggle's `aria-controls` names. */
async function view(page: Page): Promise<Locator> {
  const id = await toggle(page).getAttribute('aria-controls')
  expect(id, 'the toggle names the view it controls').toBeTruthy()
  return page.locator(`[id="${id}"]`)
}

/** The view open, pressing the toggle only when a start control has not opened it already (014 FR-006). */
async function expand(page: Page): Promise<Locator> {
  await expandPlayer(page)
  const expanded = await view(page)
  await expect(expanded).toBeVisible()
  return expanded
}

/** The dock item, found by the name it always begins with, whatever its state. */
function pill(page: Page) {
  return player(page)
    .getByRole('group', { name: 'Дії програвача' })
    .getByRole('button', { name: /^Таймер сну: / })
}

function sheet(page: Page) {
  return page.getByRole('dialog', { name: 'Таймер сну' })
}

function chip(page: Page, name: string) {
  return sheet(page).getByRole('radio', { name, exact: true })
}

async function audio(page: Page) {
  return page.evaluate(() => {
    const element = document.querySelector('audio')!

    return { paused: element.paused, currentTime: element.currentTime, duration: element.duration }
  })
}

async function expectPlaying(page: Page) {
  await expect.poll(async () => (await audio(page)).paused, { timeout: 10_000 }).toBe(false)
  await expect
    .poll(async () => (await audio(page)).currentTime, { timeout: 10_000 })
    .toBeGreaterThan(0)
}

async function openBook(page: Page, path = BOOK_PATH) {
  await page.goto(path)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
}

/** Starts a chapter of the real book from the book page's own list, and waits for it to play. */
async function startChapter(page: Page, title: string) {
  await openBook(page)
  await page
    .getByRole('main')
    .getByRole('button', { name: `Слухати розділ ${title}` })
    .click()
  await expectPlaying(page)
  await expect(player(page)).toContainText(title)
}

/** Moves the element to `secondsBeforeEnd` from the end of the chapter, playing. */
async function playNearTheEnd(page: Page, secondsBeforeEnd: number) {
  await expect
    .poll(async () => (await audio(page)).duration, { timeout: 10_000 })
    .toBeGreaterThan(0)
  const target = (await audio(page)).duration - secondsBeforeEnd

  await page.evaluate((at) => {
    document.querySelector('audio')!.currentTime = at
  }, target)
  await expect
    .poll(async () => (await audio(page)).currentTime, { timeout: 10_000 })
    .toBeGreaterThan(target)
}

/** Every text the live region takes from now on, in order, empty ones left out. */
async function recordAnnouncements(page: Page) {
  await page.evaluate(() => {
    const region = document.querySelector('body > [role="status"]')!
    const said: string[] = []

    ;(window as unknown as { __said: string[] }).__said = said
    new MutationObserver(() => {
      const text = region.textContent ?? ''

      if (text !== '') {
        said.push(text)
      }
    }).observe(region, { childList: true, characterData: true, subtree: true })
  })

  return () => page.evaluate(() => (window as unknown as { __said: string[] }).__said.slice())
}

/**
 * What the dock item shows: «Таймер», or, while a timer runs, the value drawn
 * from `data-value` instead, which is not text to a screen reader or to axe
 * (see SleepTimerControl), so `toHaveText` cannot see it: «15:00», «До кінця».
 */
function shownFace(page: Page): Promise<string> {
  return pill(page)
    .locator('.dock-item__word')
    .evaluate((word) => word.getAttribute('data-value') ?? word.textContent ?? '')
}

async function expectFace(page: Page, face: string | RegExp) {
  if (typeof face === 'string') {
    await expect.poll(() => shownFace(page)).toBe(face)
  } else {
    await expect.poll(() => shownFace(page)).toMatch(face)
  }
}

/**
 * Starts the book playing from its introduction with the expanded view open and
 * the clock frozen at a known moment, so every following `runFor` is exact. The
 * clock is installed first, as the test must before any navigation.
 */
async function playUnderFrozenClock(page: Page, chapter = 'Вступ') {
  await startChapter(page, chapter)
  const expanded = await expand(page)

  await page.clock.pauseAt(Date.now() + 1000)

  return expanded
}

/**
 * Chooses a chip with the keyboard from the dock item, whatever is chosen now,
 * which closes the sheet; «Вимкнути» is the button that stops a timer.
 */
async function choose(page: Page, name: string) {
  await pill(page).focus()
  await page.keyboard.press('Enter')
  await expect(sheet(page)).toBeVisible()

  if (name === 'Вимкнути') {
    await sheet(page).getByRole('button', { name, exact: true }).focus()
  } else {
    await chip(page, name).focus()
  }

  await page.keyboard.press('Enter')
  await expect(sheet(page)).toHaveCount(0)
  await expect(pill(page)).toBeFocused()
}

/** Moves the frozen clock by `ms` in steps of at most a minute. */
async function runFor(page: Page, ms: number) {
  for (let left = ms; left > 0; left -= 60_000) {
    await page.clock.runFor(Math.min(left, 60_000))
  }
}

/**
 * Counts every `play` and `playing` of the element after a chapter has ended,
 * which under «До кінця розділу» must be none until the person presses play.
 */
async function recordPlayAfterEnd(page: Page) {
  await page.evaluate(() => {
    const element = document.querySelector('audio')!
    const recorded = window as unknown as { __ended: boolean; __playedAfterEnd: number }

    recorded.__ended = false
    recorded.__playedAfterEnd = 0
    element.addEventListener('ended', () => {
      recorded.__ended = true
    })

    for (const type of ['play', 'playing']) {
      element.addEventListener(type, () => {
        if (recorded.__ended) {
          recorded.__playedAfterEnd++
        }
      })
    }
  })

  return () =>
    page.evaluate(() => (window as unknown as { __playedAfterEnd: number }).__playedAfterEnd)
}

/**
 * The stop of «До кінця розділу»: the next chapter shown and held, paused, the
 * timer off, and the stop said once with no chapter change said (FR-016, FR-024).
 */
async function expectHeldAt(page: Page, title: string, said: () => Promise<string[]>) {
  await expect.poll(said, { timeout: 15_000 }).toContain(STOPPED)
  await expect(player(page)).toContainText(title)
  await expect.poll(async () => (await audio(page)).paused).toBe(true)
  await expect(player(page).getByRole('button', { name: 'Відтворити' }).first()).toBeVisible()
  await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
  await expectFace(page, 'Таймер')

  await page.waitForTimeout(500)
  expect(await said()).toEqual([STOPPED])
}

const OFF = 'Таймер сну вимкнено.'

function volume(page: Page): Promise<number> {
  return page.evaluate(() => document.querySelector('audio')!.volume)
}

/**
 * A 15 minute timer under the frozen clock, run until `secondsLeft` remain, in
 * steps of at most a minute. The caller has started playback and installed the
 * clock before navigating.
 */
async function runUntilLeft(page: Page, secondsLeft: number) {
  await runFor(page, 15 * 60_000 - secondsLeft * 1000)
}

/** Records the handlers the page registers with the Media Session, before it loads. */
async function recordMediaSessionHandlers(page: Page) {
  await page.addInitScript(() => {
    const recorded = window as unknown as {
      __handlers: Record<string, MediaSessionActionHandler | null>
    }
    const session = navigator.mediaSession
    const setActionHandler = session.setActionHandler.bind(session)

    recorded.__handlers = {}
    session.setActionHandler = (action, handler) => {
      recorded.__handlers[action] = handler
      setActionHandler(action, handler)
    }
  })
}

/** Invokes a Media Session action's handler as the platform would. */
async function act(page: Page, action: MediaSessionAction) {
  await page.evaluate((given) => {
    const handler = (
      window as unknown as { __handlers: Record<string, MediaSessionActionHandler | null> }
    ).__handlers[given]

    if (typeof handler !== 'function') {
      throw new Error(`No handler is registered for ${given}.`)
    }

    handler({ action: given })
  }, action)
}

function isSave(request: Request): boolean {
  return POSITION.test(request.url()) && request.method() === 'PUT'
}

type Position = { chapterPosition: number; offsetSeconds: number; finished: boolean }

async function savedPosition(page: Page): Promise<Position> {
  const response = await page.request.get(POSITION_PATH)

  expect(response.status(), 'a position is saved').toBe(200)

  return (await response.json()) as Position
}

test.describe('the sleep timer, signed in', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test('is the second item of the dock, in the expanded view only, named and closed', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    // The start press opens the full player (014 FR-006); the bar is what is asserted here.
    await collapsePlayer(page)

    // Nothing in the compact bar, at a desktop width or a phone's (FR-001).
    await expect(player(page).getByRole('group', { name: 'Дії програвача' })).toHaveCount(0)
    await expect(pill(page)).toHaveCount(0)
    await page.setViewportSize({ width: 375, height: 667 })
    await expect(pill(page)).toHaveCount(0)
    await page.setViewportSize({ width: 1440, height: 900 })

    const expanded = await expand(page)
    const timer = pill(page)

    await expect(timer).toHaveCount(1)
    await expect(timer).toHaveAccessibleName('Таймер сну: вимкнено')
    await expectFace(page, 'Таймер')
    await expect(timer).toHaveAttribute('aria-haspopup', 'dialog')
    await expect(timer).toHaveAttribute('aria-expanded', 'false')
    await expect(sheet(page)).toHaveCount(0)

    // Speed, then the timer, the note, 008's «Зберегти», the skip step, and
    // 015's «Закрити» last: the dock's order (011 FR-001).
    const dock = expanded.getByRole('group', { name: 'Дії програвача' }).getByRole('button')

    await expect(dock).toHaveCount(6)
    await expect(dock.nth(0)).toHaveAccessibleName(/^Швидкість: /)
    await expect(dock.nth(1)).toHaveAccessibleName(/^Таймер сну: /)
    await expect(dock.nth(2)).toHaveAccessibleName('Нотатка')
    await expect(dock.nth(3)).toHaveAccessibleName('Зберегти в мою бібліотеку')
    await expect(dock.nth(4)).toHaveAccessibleName(/^Крок перемотки: /)
    await expect(dock.nth(5)).toHaveAccessibleName('Закрити книжку')

    // Nothing about it is live (FR-024). The one live region left in the
    // dock is «Зберегти»'s own, which speaks only when it is pressed.
    await expect(player(page).locator('[role="timer"]')).toHaveCount(0)
    await expect(player(page).locator('[aria-live]:not(.save .status)')).toHaveCount(0)
  })

  test('opens, moves and closes by keyboard and pointer, as every player sheet does', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    const expanded = await expand(page)
    const timer = pill(page)

    // Enter and Space both open it, and Escape closes it, gives focus back
    // and leaves the view expanded.
    for (const key of ['Enter', 'Space']) {
      await timer.focus()
      await page.keyboard.press(key)
      await expect(sheet(page)).toBeVisible()
      await expect(timer).toHaveAttribute('aria-expanded', 'true')
      // With no timer nothing is chosen, and focus is on the first chip.
      await expect(chip(page, '10 хв')).toBeFocused()

      await page.keyboard.press('Escape')
      await expect(sheet(page)).toHaveCount(0)
      await expect(timer).toBeFocused()
      await expect(timer).toHaveAttribute('aria-expanded', 'false')
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
    }

    // Seven single-choice chips, in order, none chosen while there is no timer.
    await timer.focus()
    await page.keyboard.press('Enter')
    await expect(sheet(page).getByRole('radio')).toHaveCount(7)
    await expect(sheet(page).locator('.chip__face')).toHaveText(CHIPS)
    await expect(sheet(page).getByRole('radio', { checked: true })).toHaveCount(0)
    await expect(sheet(page).getByRole('button', { name: 'Вимкнути' })).toHaveCount(0)

    // The arrows wrap, and choosing starts the timer with the sheet still open.
    await page.keyboard.press('ArrowUp')
    await expect(chip(page, 'До кінця розділу')).toBeFocused()
    await expect(chip(page, 'До кінця розділу')).toBeChecked()
    await page.keyboard.press('ArrowDown')
    await expect(chip(page, '10 хв')).toBeFocused()
    await expect(chip(page, '10 хв')).toBeChecked()
    await expect(sheet(page).getByRole('button', { name: 'Вимкнути' })).toBeVisible()

    // Tab never reaches the page behind the sheet, which is modal: round the
    // ring, focus is in the sheet or has left the document for the browser's
    // own controls, and never on the bar, the dock or the page.
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press('Tab')
      expect(
        await sheet(page).evaluate(
          (e) => document.activeElement === document.body || e.contains(document.activeElement),
        ),
      ).toBe(true)
    }

    // The close button.
    await sheet(page).getByRole('button', { name: 'Закрити', exact: true }).click()
    await expect(sheet(page)).toHaveCount(0)
    await expect(timer).toBeFocused()

    // A press on the dimmed page closes it too, and the view stays.
    await timer.click()
    await expect(sheet(page)).toBeVisible()
    await page.mouse.click(8, 8)
    await expect(sheet(page)).toHaveCount(0)
    await expect(timer).toBeFocused()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')

    // The item again with the sheet shut: Escape is 005's and collapses the view.
    await timer.focus()
    await page.keyboard.press('Escape')
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(expanded).toBeHidden()
  })

  test('choosing a time by keyboard closes the sheet, refocuses the item and says nothing', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    await expand(page)
    const said = await recordAnnouncements(page)

    await pill(page).focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('ArrowDown')
    await expect(chip(page, '15 хв')).toBeFocused()
    await page.keyboard.press('Enter')

    await expect(sheet(page)).toHaveCount(0)
    await expect(pill(page)).toBeFocused()
    await expectFace(page, /^(15:00|14:5\d)$/)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: ще 15 хвилин')

    // The sheet now shows the choice, and what is left.
    await page.keyboard.press('Enter')
    await expect(chip(page, '15 хв')).toBeChecked()
    await expect(chip(page, '15 хв')).toBeFocused()
    await expect(sheet(page).getByText('Зупиниться через')).toBeVisible()
    await page.keyboard.press('Escape')

    // Neither the choosing nor the countdown is announced.
    await page.waitForTimeout(1500)
    expect(await said()).toEqual([])
    await choose(page, 'Вимкнути')
  })

  test('reaches every preset in eight keystrokes or fewer, and the custom row by Tab (SC-001)', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    await expand(page)

    // From the dock item: Enter to open, up to six arrows, Enter. Nothing is
    // chosen at first, so the first chip has focus and each arrow moves one on.
    const names = [
      /^Таймер сну: ще (10|9) хвилин/,
      /^Таймер сну: ще (15|14) хвилин/,
      /^Таймер сну: ще (20|19) хвилин/,
      /^Таймер сну: ще (30|29) хвилин/,
      /^Таймер сну: ще (45|44) хвилин/,
      /^Таймер сну: ще (60|59) хвилин/,
      /^Таймер сну: до кінця розділу$/,
    ]

    for (const [index, name] of names.entries()) {
      const keys = ['Enter', ...Array<string>(index).fill('ArrowDown'), 'Enter']

      expect(
        keys.length,
        `preset ${index + 1} takes eight keystrokes or fewer`,
      ).toBeLessThanOrEqual(8)
      await pill(page).focus()
      for (const key of keys) {
        await page.keyboard.press(key)
      }

      await expect(sheet(page)).toHaveCount(0)
      await expect(pill(page)).toHaveAccessibleName(name)
      await choose(page, 'Вимкнути')
      await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    }

    // The custom row follows the presets in the Tab order.
    await pill(page).focus()
    await page.keyboard.press('Enter')
    await expect(chip(page, '10 хв')).toBeFocused()

    for (const name of ['Менше на 5 хвилин', 'Свій час', 'Більше на 5 хвилин', 'Запустити']) {
      await page.keyboard.press('Tab')
      await expect(
        sheet(page).getByRole(name === 'Свій час' ? 'spinbutton' : 'button', { name }),
      ).toBeFocused()
    }
  })

  test('a custom 25 minute timer stops playback on time and says so (SC-002)', async ({ page }) => {
    await page.clock.install()
    await playUnderFrozenClock(page)
    const said = await recordAnnouncements(page)

    await pill(page).focus()
    await page.keyboard.press('Enter')
    await expect(sheet(page)).toBeVisible()
    // The default is 25 minutes: «Запустити» starts it.
    await sheet(page).getByRole('button', { name: 'Запустити' }).click()
    await expect(sheet(page)).toHaveCount(0)
    await expect(pill(page)).toBeFocused()
    await expectFace(page, '25:00')

    await runFor(page, 24 * 60_000)
    await expectFace(page, '1:00')
    expect((await audio(page)).paused).toBe(false)

    await page.waitForTimeout(1500)
    await runFor(page, 61_000)

    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    expect((await said()).filter((text) => text === STOPPED)).toEqual([STOPPED])
  })

  test('an extension during the fade restores the volume and keeps playing', async ({ page }) => {
    await page.clock.install()
    await playUnderFrozenClock(page)
    const said = await recordAnnouncements(page)

    await choose(page, '15 хв')
    await runUntilLeft(page, 4)
    await expect.poll(() => volume(page)).toBeLessThan(1)

    await pill(page).click()
    await sheet(page).getByRole('button', { name: '+5 хв' }).click()

    await expect.poll(() => volume(page)).toBe(1)
    expect((await audio(page)).paused).toBe(false)
    await expect(sheet(page)).toBeVisible()
    // 4 seconds left and 5 minutes added is a little over 5, which rounds up.
    await expect.poll(said).toContain('Таймер сну: ще 6 хвилин.')
    await page.keyboard.press('Escape')

    // Well past the old due time, and still playing.
    await runFor(page, 60_000)
    expect((await audio(page)).paused).toBe(false)
    expect(await volume(page)).toBe(1)
    await choose(page, 'Вимкнути')
  })

  test('«До кінця наступного розділу» plays the next chapter and holds the one after', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    await expand(page)
    const said = await recordAnnouncements(page)

    await choose(page, 'До кінця розділу')
    await pill(page).click()
    await sheet(page).getByRole('button', { name: 'До кінця наступного розділу' }).click()
    await expect(sheet(page).getByText('в кінці наступного розділу')).toBeVisible()
    await expect(
      sheet(page).getByRole('button', { name: 'До кінця наступного розділу' }),
    ).toHaveCount(0)
    await expect(sheet(page).getByRole('button', { name: 'Вимкнути' })).toBeFocused()
    await expect.poll(said).toContain('Таймер сну: до кінця наступного розділу.')
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: до кінця наступного розділу')
    await page.keyboard.press('Escape')

    // The first chapter's end is passed: the next one plays, and the timer reads as it did.
    await playNearTheEnd(page, 3)
    await expect(player(page)).toContainText('Частина 1, розділ 1', { timeout: 15_000 })
    await expectPlaying(page)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: до кінця розділу')
    expect(await said()).not.toContain(STOPPED)

    // The end of that one holds the one after it, paused, and says only the stop.
    const saidFromHere = await recordAnnouncements(page)

    await playNearTheEnd(page, 3)
    await expectHeldAt(page, 'Частина 1, розділ 2', saidFromHere)
  })

  test('«До кінця наступного розділу» is not offered on the last chapter', async ({ page }) => {
    await startChapter(page, LAST_CHAPTER)
    await expand(page)

    await choose(page, 'До кінця розділу')
    await pill(page).click()
    await expect(sheet(page).getByRole('button', { name: 'Вимкнути' })).toBeVisible()
    await expect(
      sheet(page).getByRole('button', { name: 'До кінця наступного розділу' }),
    ).toHaveCount(0)
    await page.keyboard.press('Escape')
    await choose(page, 'Вимкнути')
  })

  test('passes axe with the sheet closed and open, in every state of the item', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    await expand(page)

    const serious = async () =>
      (await new AxeBuilder({ page }).include(REGION).analyze()).violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => violation.id)

    expect(await serious(), 'off, sheet closed').toEqual([])

    await pill(page).click()
    await expect(sheet(page)).toBeVisible()
    expect(await serious(), 'off, sheet open').toEqual([])
    await page.keyboard.press('Escape')

    // The visible word must be in the name in every state (WCAG 2.5.3).
    for (const choice of ['15 хв', 'До кінця розділу', 'Вимкнути']) {
      await choose(page, choice)
      expect(await serious(), `${choice}, sheet closed`).toEqual([])
    }
  })

  test('holds while paused, counts on while playing, and stops a 15 minute timer on time (SC-002)', async ({
    page,
  }) => {
    await page.clock.install()
    await playUnderFrozenClock(page)
    const said = await recordAnnouncements(page)

    await choose(page, '15 хв')
    await expectFace(page, '15:00')

    await page.clock.runFor(60_000)
    await expectFace(page, '14:00')
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: ще 14 хвилин')

    // Pausing holds the face and the name for however long it stays paused.
    await player(page).getByRole('button', { name: 'Пауза' }).first().click()
    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    await runFor(page, 5 * 60_000)
    await expectFace(page, '14:00')
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: ще 14 хвилин')

    // Playing counts on from where it was held.
    await player(page).getByRole('button', { name: 'Відтворити' }).first().click()
    await expectPlaying(page)
    await page.clock.runFor(30_000)
    await expectFace(page, '13:30')

    // Fourteen minutes and a half more is 14:59 of playing: still playing.
    await runFor(page, 13 * 60_000 + 29_000)
    await expectFace(page, '0:01')
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: менше хвилини')
    expect((await audio(page)).paused).toBe(false)

    // Let the real audio move on, so the stop saves a place that has changed.
    await page.waitForTimeout(1500)
    await pill(page).focus()
    const saves: Position[] = []
    page.on('request', (request) => {
      if (isSave(request)) {
        saves.push(request.postDataJSON() as Position)
      }
    })

    await page.clock.runFor(2_000)

    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    await expectFace(page, 'Таймер')
    await expect(pill(page)).toBeFocused()
    await expect(player(page).getByRole('button', { name: 'Відтворити' }).first()).toBeVisible()

    // Saved exactly as for the pause control: the place the element stopped at.
    const stoppedAt = Math.floor((await audio(page)).currentTime)
    await expect
      .poll(async () => stoppedAt - (await savedPosition(page)).offsetSeconds)
      .toBeLessThanOrEqual(1)
    expect((await savedPosition(page)).offsetSeconds).toBeLessThanOrEqual(stoppedAt)
    expect(saves.at(-1)?.offsetSeconds).toBe((await savedPosition(page)).offsetSeconds)

    // Once, and nothing else.
    expect((await said()).filter((text) => text === STOPPED)).toEqual([STOPPED])
    await runFor(page, 3 * 60_000)
    expect((await said()).filter((text) => text === STOPPED)).toEqual([STOPPED])
    expect((await audio(page)).paused).toBe(true)
  })

  test('starting over, switching off, and moving between chapters keep the right time', async ({
    page,
  }) => {
    await page.clock.install()
    const expanded = await playUnderFrozenClock(page)

    // Choosing the same time again starts it over.
    await choose(page, '15 хв')
    await runFor(page, 5 * 60_000)
    await expectFace(page, '10:00')
    await choose(page, '15 хв')
    await expectFace(page, '15:00')

    // A chapter change keeps what is left.
    await runFor(page, 60_000)
    await expanded.getByRole('button', { name: /^Наступний розділ: / }).click()
    await expectPlaying(page)
    await expect(player(page)).toContainText('Частина 1, розділ 1')
    await expectFace(page, '14:00')
    await page.clock.runFor(60_000)
    await expectFace(page, '13:00')

    // Off lets playback run on past the old due time.
    await choose(page, 'Вимкнути')
    await runFor(page, 20 * 60_000)
    expect((await audio(page)).paused).toBe(false)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
  })

  test('keeps a stop that lands while the sheet is open from moving focus', async ({ page }) => {
    await page.clock.install()
    await playUnderFrozenClock(page)

    await choose(page, '15 хв')
    await runFor(page, 14 * 60_000)
    await pill(page).focus()
    await page.keyboard.press('Enter')
    await expect(chip(page, '15 хв')).toBeFocused()

    await runFor(page, 61_000)

    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    await expect(sheet(page)).toBeVisible()
    await expect(chip(page, '15 хв')).not.toBeChecked()
    await expect(sheet(page).getByText('Зупиниться через')).toHaveCount(0)
    await expect(chip(page, '15 хв')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(pill(page)).toBeFocused()
  })

  test('holds the timer when the session ends while audio plays (FR-015)', async ({ page }) => {
    await page.clock.install()
    await playUnderFrozenClock(page)
    const said = await recordAnnouncements(page)

    await choose(page, '15 хв')
    await page.clock.runFor(60_000)
    await expectFace(page, '14:00')
    expect((await audio(page)).paused, 'audio is playing when the session ends').toBe(false)

    // The recovery grant of a lapsed address is refused as an ended session
    // would, and the element reports a failure while it plays. Nothing detaches
    // the chapter first, so the stop the person hears, and the hold the timer
    // takes, are the player's own answer to the refusal.
    await page.route(GRANT, (route) => route.fulfill({ status: 401 }))
    await page.evaluate(() => {
      const element = document.querySelector('audio')!

      Object.defineProperty(element, 'error', {
        configurable: true,
        get: () => ({ code: MediaError.MEDIA_ERR_NETWORK }),
      })
      element.dispatchEvent(new Event('error'))
    })

    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    await expect.poll(said).toContain('Сеанс завершився. Увійдіть, щоб слухати далі.')
    await expectFace(page, '14:00')

    await runFor(page, 5 * 60_000)
    await expectFace(page, '14:00')
    await expect(pill(page)).toHaveAccessibleName(/^Таймер сну: ще 1[34] хвилин/)
    expect(await said()).not.toContain(STOPPED)
    await page.unroute(GRANT)
  })

  test('keeps the remaining time through ten in-site navigations (SC-007)', async ({ page }) => {
    await startChapter(page, 'Вступ')
    await expand(page)
    await choose(page, '15 хв')
    const armedAt = Date.now()

    // The expanded view makes the page behind it inert; the timer outlives it.
    await toggle(page).click()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')

    for (let step = 0; step < 10; step++) {
      await page
        .getByRole('banner')
        .getByRole('link', { name: step % 2 === 0 ? 'Каталог' : 'Про проєкт', exact: true })
        .click()
      await expect(page).toHaveURL(step % 2 === 0 ? /\/books$/ : /\/about/)
    }

    await expect(player(page)).toBeVisible()
    await expand(page)

    const face = await shownFace(page)
    const [minutes, seconds] = face.split(':').map(Number)
    const shown = minutes * 60 + seconds
    const expected = 900 - (Date.now() - armedAt) / 1000

    expect(shown).toBeGreaterThanOrEqual(expected - 1)
    expect(shown).toBeLessThanOrEqual(expected + 1.5)
    expect((await audio(page)).paused).toBe(false)
    await choose(page, 'Вимкнути')
  })

  test('keeps a timer through starting another book (FR-011)', async ({ page }) => {
    await startChapter(page, 'Вступ')
    await expand(page)
    await choose(page, '15 хв')
    await expect(pill(page)).toHaveAccessibleName(/^Таймер сну: ще (15|14) хвилин/)
    await toggle(page).click()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')

    // Seeded only now, for the shortest stretch that still shows it in the
    // catalogue, and cleared straight after, as its doc comment asks: the
    // prerender specs fail while any second book exists, and this file's
    // preparation above is long enough to hit them in a full run.
    const other = await seedSingleChapterBook()

    try {
      await page.getByRole('banner').getByRole('link', { name: 'Каталог', exact: true }).click()
      await page
        .getByRole('main')
        .getByRole('link', { name: new RegExp(other.title) })
        .first()
        .click()
      await page
        .getByRole('main')
        .getByRole('button', { name: new RegExp(`^Слухати розділ ${other.chapterTitle}`) })
        .click()
      await expect(player(page)).toContainText(other.chapterTitle)
      await expectPlaying(page)
      await expand(page)

      await expect(pill(page)).toHaveAccessibleName(/^Таймер сну: ще (15|14) хвилин/)
    } finally {
      await clearSingleChapterBook(other)
    }
  })

  test('finishes the book on the last chapter with only «Книжку завершено.» said (FR-012)', async ({
    page,
  }) => {
    await startChapter(page, LAST_CHAPTER)
    await expand(page)
    await choose(page, '15 хв')
    const said = await recordAnnouncements(page)

    await playNearTheEnd(page, 3)

    await expect.poll(async () => (await said()).includes(FINISHED), { timeout: 15_000 }).toBe(true)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    await page.waitForTimeout(1000)
    expect(await said()).toEqual([FINISHED])
  })

  test('«До кінця розділу» holds the next chapter at its beginning, paused and saved (SC-004)', async ({
    page,
    browser,
  }) => {
    await startChapter(page, 'Вступ')
    await expand(page)
    await choose(page, 'До кінця розділу')
    await expectFace(page, 'До кінця')
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: до кінця розділу')

    const said = await recordAnnouncements(page)
    const played = await recordPlayAfterEnd(page)
    const saves: Position[] = []
    page.on('request', (request) => {
      if (isSave(request)) {
        saves.push(request.postDataJSON() as Position)
      }
    })

    await playNearTheEnd(page, 3)
    await expectHeldAt(page, 'Частина 1, розділ 1', said)

    // Nothing of the held chapter is heard, however long it is left (SC-004).
    await page.waitForTimeout(3000)
    expect(await played()).toBe(0)
    expect(await audio(page)).toMatchObject({ paused: true, currentTime: 0 })

    // Saved as a chapter change is: the held chapter, from its beginning.
    expect(saves.filter((save) => save.chapterPosition === 2)).toEqual([
      expect.objectContaining({ chapterPosition: 2, offsetSeconds: 0, finished: false }),
    ])
    expect(await savedPosition(page)).toMatchObject({
      chapterPosition: 2,
      offsetSeconds: 0,
      finished: false,
    })

    // The same person on another device is offered that chapter.
    const other = await browser.newContext({ storageState: STATE })

    try {
      const elsewhere = await other.newPage()

      await openBook(elsewhere)
      await expectListenName(
        elsewhere.getByRole('main').locator('.listen__button'),
        'Продовжити: Частина 1, розділ 1, 0 секунд',
        TITLE,
      )
    } finally {
      await other.close()
    }

    // Play goes on from the held chapter's beginning.
    await player(page).getByRole('button', { name: 'Відтворити' }).first().click()
    await expectPlaying(page)
    expect((await audio(page)).currentTime).toBeLessThan(10)
    await expect(player(page)).toContainText('Частина 1, розділ 1')
  })

  test('«До кінця розділу» follows the person to another chapter (FR-017)', async ({ page }) => {
    await startChapter(page, 'Вступ')
    const expanded = await expand(page)

    await choose(page, 'До кінця розділу')
    await expanded.getByRole('button', { name: /^Наступний розділ: / }).click()
    await expectPlaying(page)
    await expect(player(page)).toContainText('Частина 1, розділ 1')
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: до кінця розділу')

    const said = await recordAnnouncements(page)

    await playNearTheEnd(page, 3)
    await expectHeldAt(page, 'Частина 1, розділ 2', said)
  })

  test('«До кінця розділу» on the last chapter finishes the book with only «Книжку завершено.» (FR-018)', async ({
    page,
  }) => {
    await startChapter(page, LAST_CHAPTER)
    await expand(page)
    await choose(page, 'До кінця розділу')
    const said = await recordAnnouncements(page)

    await playNearTheEnd(page, 3)

    await expect.poll(async () => (await said()).includes(FINISHED), { timeout: 15_000 }).toBe(true)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    await page.waitForTimeout(1000)
    expect(await said()).toEqual([FINISHED])
  })

  test('fades the volume out over the last ten seconds of a time, and puts it back (SC-005)', async ({
    page,
  }) => {
    await page.clock.install()
    await playUnderFrozenClock(page)
    const said = await recordAnnouncements(page)

    await choose(page, '15 хв')
    await runUntilLeft(page, 11)
    expect(await volume(page)).toBe(1)

    await page.clock.runFor(1000)
    expect(await volume(page)).toBeCloseTo(1, 1)

    // The square curve: 0.56, 0.25 and 0.06 at 7.5, 5 and 2.5 seconds.
    for (const [step, gain] of [
      [2500, 0.5625],
      [2500, 0.25],
      [2500, 0.0625],
    ] as const) {
      await page.clock.runFor(step)
      expect(await volume(page)).toBeCloseTo(gain, 1)
    }

    await page.clock.runFor(2500)
    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    expect(await volume(page)).toBe(1)
    expect(await said()).toEqual([STOPPED])

    // The next play is at full volume, with the timer gone.
    await player(page).getByRole('button', { name: 'Відтворити' }).first().click()
    await expectPlaying(page)
    expect(await volume(page)).toBe(1)
  })

  test('fades the same with reduced motion asked for (FR-020)', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.clock.install()
    await playUnderFrozenClock(page)

    await choose(page, '15 хв')
    await runUntilLeft(page, 5)
    expect(await volume(page)).toBeCloseTo(0.25, 1)
  })

  test('fades from the chosen volume and gives exactly it back (015 FR-011)', async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem('voxlib.volume', '{"level":50,"muted":false}'),
    )
    await page.clock.install()
    await playUnderFrozenClock(page)

    await choose(page, '15 хв')
    await expect.poll(() => volume(page)).toBeCloseTo(0.5, 2)

    // The existing fade's 0.25 at five seconds left, halved by the choice.
    await runUntilLeft(page, 5)
    expect(await volume(page)).toBeCloseTo(0.125, 2)

    await page.clock.runFor(5000)
    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    expect(await volume(page)).toBe(0.5)

    await player(page).getByRole('button', { name: 'Відтворити' }).first().click()
    await expectPlaying(page)
    expect(await volume(page)).toBe(0.5)
  })

  test('a volume change during the fade ends the timer, and the new volume stands (015 FR-011)', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem('voxlib.volume', '{"level":50,"muted":false}'),
    )
    await page.clock.install()
    await playUnderFrozenClock(page)
    const expanded = await view(page)
    const said = await recordAnnouncements(page)

    await choose(page, '15 хв')
    await runUntilLeft(page, 5)
    expect(await volume(page)).toBeLessThan(0.25)

    const range = expanded.getByRole('slider', { name: 'Рівень гучності', exact: true })

    await range.focus()
    await page.keyboard.press('ArrowRight')

    expect(await volume(page)).toBeCloseTo(0.55, 2)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    expect(await said()).toEqual([OFF])

    await runFor(page, 60_000)
    expect((await audio(page)).paused).toBe(false)
    expect(await volume(page)).toBeCloseTo(0.55, 2)
  })

  test('fades the last seconds of a chapter under «До кінця розділу», and restores the volume at the stop', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    await expand(page)
    await choose(page, 'До кінця розділу')
    const said = await recordAnnouncements(page)

    await playNearTheEnd(page, 8)
    await expect.poll(() => volume(page), { timeout: 8000 }).toBeLessThan(1)
    await expectHeldAt(page, 'Частина 1, розділ 1', said)
    expect(await volume(page)).toBe(1)
  })

  test("cancels the timer and restores the volume on the person's action during the fade (FR-022)", async ({
    page,
  }) => {
    await page.clock.install()
    await playUnderFrozenClock(page)
    const expanded = await view(page)
    const said = await recordAnnouncements(page)

    await choose(page, '15 хв')
    await runUntilLeft(page, 5)
    expect(await volume(page)).toBeLessThan(0.5)
    const before = await audio(page)

    await expanded.getByRole('button', { name: /^Назад на \d+ секунд/ }).click()

    expect(await volume(page)).toBe(1)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    await expectFace(page, 'Таймер')
    expect((await audio(page)).currentTime).toBeLessThan(before.currentTime)
    await runFor(page, 60_000)
    expect((await audio(page)).paused).toBe(false)
    expect(await volume(page)).toBe(1)
    expect(await said()).toEqual([OFF])
  })

  test('cancels it the same from the lock screen, and only during the fade (FR-013, FR-022)', async ({
    page,
  }) => {
    await recordMediaSessionHandlers(page)
    await page.clock.install()
    await playUnderFrozenClock(page)
    const said = await recordAnnouncements(page)

    await choose(page, '15 хв')
    await runUntilLeft(page, 14 * 60)

    // Outside the fade a skip, a pause and a play leave the timer and the volume alone.
    await act(page, 'seekbackward')
    await act(page, 'pause')
    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    await act(page, 'play')
    await expectPlaying(page)
    await expect(pill(page)).toHaveAccessibleName(/^Таймер сну: ще 1[34] хвилин/)
    expect(await volume(page)).toBe(1)
    expect(await said()).toEqual([])
  })

  test("cancels it from the lock screen's skip during the fade (FR-022)", async ({ page }) => {
    await recordMediaSessionHandlers(page)
    await page.clock.install()
    await playUnderFrozenClock(page)
    const said = await recordAnnouncements(page)

    await choose(page, '15 хв')
    await runUntilLeft(page, 5)
    expect(await volume(page)).toBeLessThan(0.5)

    await act(page, 'seekforward')

    expect(await volume(page)).toBe(1)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    expect(await said()).toEqual([OFF])
  })

  test('says the timer is off together with the new chapter when the action changes chapter (FR-022, FR-024)', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    const expanded = await expand(page)
    await choose(page, 'До кінця розділу')
    const said = await recordAnnouncements(page)

    await playNearTheEnd(page, 8)
    await expect.poll(() => volume(page), { timeout: 8000 }).toBeLessThan(1)

    await expanded.getByRole('button', { name: /^Наступний розділ: / }).click()

    await expect(player(page)).toContainText('Частина 1, розділ 1')
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    expect(await volume(page)).toBe(1)
    // Two announcements in one handler leave the live region only the second,
    // so the one text carries both. The next chapter is a jump (012), so the
    // way back follows the chapter, in the same text.
    const together = [
      expect.stringMatching(
        new RegExp(
          `^${OFF} Розділ: Частина 1, розділ 1\\. Можна повернутися до \\d+:\\d\\d, розділ 1\\.$`,
        ),
      ),
    ]

    await expect.poll(said).toEqual(together)
    await page.waitForTimeout(500)
    expect(await said()).toEqual(together)
  })

  test('says it too when a skip forward crosses the end of the chapter (FR-022, FR-024)', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    const expanded = await expand(page)
    await choose(page, 'До кінця розділу')
    const said = await recordAnnouncements(page)

    await playNearTheEnd(page, 8)
    await expect.poll(() => volume(page), { timeout: 8000 }).toBeLessThan(1)

    await expanded.getByRole('button', { name: /^Вперед на \d+ секунд/ }).click()

    await expect(player(page)).toContainText('Частина 1, розділ 1')
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    await expect.poll(said).toEqual([`${OFF} Розділ: Частина 1, розділ 1`])
  })

  test('does not carry it into a later chapter change, and says it alone when none follows (FR-022)', async ({
    page,
  }) => {
    await page.clock.install()
    await playUnderFrozenClock(page)
    const expanded = await view(page)
    const said = await recordAnnouncements(page)

    await choose(page, '15 хв')
    await runUntilLeft(page, 5)
    await expanded.getByRole('button', { name: /^Назад на \d+ секунд/ }).click()
    await expect.poll(said).toEqual([OFF])

    await expanded.getByRole('button', { name: /^Наступний розділ: / }).click()

    // The next chapter is a jump (012): the way back is said with the chapter.
    await expect
      .poll(said)
      .toEqual([
        OFF,
        expect.stringMatching(
          /^Розділ: Частина 1, розділ 1\. Можна повернутися до \d+:\d\d, розділ 1\.$/,
        ),
      ])
  })

  test('choosing another time during the fade restores the volume and says nothing', async ({
    page,
  }) => {
    await page.clock.install()
    await playUnderFrozenClock(page)
    const said = await recordAnnouncements(page)

    await choose(page, '15 хв')
    await runUntilLeft(page, 5)
    expect(await volume(page)).toBeLessThan(0.5)

    await choose(page, '30 хв')

    expect(await volume(page)).toBe(1)
    await expectFace(page, '30:00')
    expect(await said()).toEqual([])
  })

  test('a pause the page did not ask for ends the fade and keeps the timer (FR-013)', async ({
    page,
  }) => {
    await page.clock.install()
    await playUnderFrozenClock(page)
    const said = await recordAnnouncements(page)

    await choose(page, '15 хв')
    await runUntilLeft(page, 5)
    expect(await volume(page)).toBeLessThan(0.5)

    await page.evaluate(() => document.querySelector('audio')!.pause())

    await expect.poll(() => volume(page)).toBe(1)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: менше хвилини')
    await runFor(page, 60_000)
    await expectFace(page, '0:05')
    expect(await said()).toEqual([])
  })

  test('the same under «До кінця розділу»', async ({ page }) => {
    await startChapter(page, 'Вступ')
    await expand(page)
    await choose(page, 'До кінця розділу')
    const said = await recordAnnouncements(page)

    await playNearTheEnd(page, 8)
    await expect.poll(() => volume(page), { timeout: 8000 }).toBeLessThan(1)

    await page.evaluate(() => document.querySelector('audio')!.pause())

    await expect.poll(() => volume(page)).toBe(1)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: до кінця розділу')
    expect(await said()).toEqual([])
  })

  test('stops at the same moment when the platform will not change the volume (FR-023)', async ({
    page,
  }) => {
    const errors: Error[] = []

    page.on('pageerror', (error) => errors.push(error))
    // A platform that takes a write and ignores it, as iOS does, counting the writes.
    await page.addInitScript(() => {
      const writes: number[] = []

      ;(window as unknown as { __writes: number[] }).__writes = writes
      Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
        configurable: true,
        get: () => 1,
        set: (value: number) => {
          writes.push(value)
        },
      })
    })
    await page.clock.install()
    await playUnderFrozenClock(page)
    const writes = () =>
      page.evaluate(() => (window as unknown as { __writes: number[] }).__writes.length)

    await choose(page, '15 хв')
    const before = await writes()
    await runUntilLeft(page, 3)
    expect(await volume(page)).toBe(1)
    expect((await audio(page)).paused).toBe(false)

    // The first step of the fade is read back, found ignored, and put back;
    // after that the fade is dropped for this stop. Without that, every tick
    // of the seven seconds before this point would have written again.
    expect((await writes()) - before, 'the fade stops writing once it is refused').toBe(2)

    await page.clock.runFor(3000)

    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    expect((await writes()) - before, 'and writes nothing at the stop').toBe(2)
    expect(errors).toEqual([])
  })

  test('writes nothing to storage and is off after a reload (FR-014)', async ({ page }) => {
    await startChapter(page, 'Вступ')
    await expand(page)

    const keys = () => page.evaluate(() => Object.keys(localStorage).sort())
    const before = await keys()

    await choose(page, '30 хв')
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: ще 30 хвилин')
    expect(await keys()).toEqual(before)

    await page.reload()
    await waitForHydration(page)
    await startChapter(page, 'Вступ')
    await expand(page)
    await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
  })
})

test.describe('the sleep timer and signing out', () => {
  test('is cleared with the player', async ({ browser }) => {
    test.setTimeout(120_000)
    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()

    try {
      const email = await signIn(page)

      await startChapter(page, 'Вступ')
      await expand(page)
      await choose(page, '45 хв')
      await expect(pill(page)).toHaveAccessibleName(/^Таймер сну: ще (45|44) хвилин/)

      await toggle(page).click()
      await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
      await pressSignOut(page)
      await expect(player(page)).toHaveCount(0)

      // Signed in again without a reload, the provider is the same one; a new
      // listening starts with the timer off.
      await page.getByRole('banner').getByRole('link', { name: 'Увійти', exact: true }).click()
      await page.getByLabel('Адреса електронної пошти').fill(email)
      await page.getByLabel('Пароль').fill((await import('./account-support')).goodPassword)
      await page.getByRole('button', { name: 'Увійти' }).click()
      await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()

      await page.getByRole('banner').getByRole('link', { name: 'Каталог', exact: true }).click()
      await page
        .getByRole('main')
        .getByRole('link', { name: /Стратегія і тактика/ })
        .first()
        .click()
      await page
        .getByRole('main')
        .getByRole('button', { name: /^Слухати розділ Вступ/ })
        .click()
      await expectPlaying(page)
      await expand(page)
      await expect(pill(page)).toHaveAccessibleName('Таймер сну: вимкнено')
    } finally {
      await context.close()
    }
  })
})
