import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { luminanceOf } from './colour'
import { BOOK } from './pages'
import { pressSignOut, signIn } from './session-fixture'
import { clearSingleChapterBook, seedSingleChapterBook } from './single-chapter-fixture'
import { collapsePlayer, heardText, waitForHydration, expandPlayer } from './support'

/**
 * User Story 1 of 012: a way back after a jump (FR-001 to FR-007, research R1 to
 * R4, contracts/ui.md section 1).
 *
 * One account signs in once for the file, with one note written at 0:20 of the
 * first chapter, so a jump from a note has somewhere to go; every test then
 * starts in a fresh context made from the saved session. The control is found
 * by its role and its exact visible text, which is also its name.
 */

const STATE = 'test-results/way-back-state.json'
const FIRST_CHAPTER = 'Вступ'
const SECOND_CHAPTER = 'Частина 1, розділ 1'
const THIRD_CHAPTER = 'Частина 1, розділ 2'
const NOTE_AT = 20

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

/** The control, wherever the player draws it. Its name is its text. */
function wayBack(page: Page) {
  return player(page).getByRole('button', { name: /^Повернутися до / })
}

function announcements(page: Page) {
  return page.locator('body > [role="status"]')
}

function audioState(page: Page) {
  return page.evaluate(() => {
    const audio = document.querySelector('audio')!

    return { paused: audio.paused, time: audio.currentTime, duration: audio.duration }
  })
}

/** Starts recording what the live region says; the returned function reads it back. */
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

async function openBook(page: Page) {
  await page.goto(`/books/${BOOK}`)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
}

/** Starts a chapter from the book page and waits until it plays. */
async function startChapter(page: Page, chapter: string) {
  await openBook(page)
  await page
    .getByRole('main')
    .getByRole('button', { name: `Слухати розділ ${chapter}` })
    .click()
  await expect.poll(async () => (await audioState(page)).paused, { timeout: 10_000 }).toBe(false)
  // The chapter's play control opens the full player (014 FR-006); these specs start from the bar.
  await collapsePlayer(page)
}

/** Moves the element to `seconds` and waits until it has played on from there. */
async function playFrom(page: Page, seconds: number) {
  await expect
    .poll(async () => (await audioState(page)).duration, { timeout: 10_000 })
    .toBeGreaterThan(seconds)
  await page.evaluate((at) => {
    document.querySelector('audio')!.currentTime = at
  }, seconds)
  await expect
    .poll(async () => (await audioState(page)).time, { timeout: 10_000 })
    .toBeGreaterThan(seconds)
}

async function expand(page: Page) {
  await expandPlayer(page)
  await expect(player(page).getByRole('slider', { name: 'Позиція в розділі' })).toBeVisible()
}

async function collapse(page: Page) {
  await collapsePlayer(page)
}

/** «Повернутися до 1:02:03, Частина 1, розділ 3» as seconds and a chapter title, or null for no chapter. */
function parse(text: string): { seconds: number; chapter: string | null } {
  const found = /^Повернутися до ([\d:]+)(?:, (.+))?$/.exec(text.trim())

  if (found === null) {
    throw new Error(`Not a way back: «${text}»`)
  }

  const seconds = found[1].split(':').reduce((sum, part) => sum * 60 + Number(part), 0)

  return { seconds, chapter: found[2] ?? null }
}

async function offered(page: Page) {
  await expect(wayBack(page)).toBeVisible()

  return parse(await heardText(wayBack(page)))
}

/** Opens the «Нотатки» tab of the expanded view and presses the note at 0:20. */
async function playFromTheNote(page: Page) {
  await player(page)
    .getByRole('tab', { name: /^Нотатки/ })
    .click()
  await player(page)
    .getByRole('button', { name: new RegExp(`^Слухати з 0:${NOTE_AT}, `) })
    .first()
    .click()
}

/**
 * Chapter 2 from 2:00, the expanded view, then a jump to the note in chapter 1.
 * Returns the whole second playback was at when the note was pressed.
 */
async function jumpToTheNote(page: Page) {
  await startChapter(page, SECOND_CHAPTER)
  await playFrom(page, 120)
  await expand(page)
  await player(page)
    .getByRole('tab', { name: /^Нотатки/ })
    .click()

  const before = Math.floor((await audioState(page)).time)

  await playFromTheNote(page)

  return before
}

/** Within a second of `seconds`, allowing for the moments it takes to press and read. */
function near(actual: number, seconds: number) {
  expect(actual).toBeGreaterThanOrEqual(seconds - 1)
  expect(actual).toBeLessThanOrEqual(seconds + 3)
}

/** The player is at `seconds` of `chapter` (by the bar's chapter line), give or take the load. */
async function expectBackAt(page: Page, chapter: string, seconds: number) {
  await expect(player(page).locator('.player__chapter, .player__heading').first()).toHaveText(
    chapter,
  )
  await expect
    .poll(async () => (await audioState(page)).time, { timeout: 10_000 })
    .toBeGreaterThanOrEqual(seconds - 1)
  expect((await audioState(page)).time).toBeLessThanOrEqual(seconds + 6)
}

async function antiforgeryHeader(context: BrowserContext) {
  await context.request.get('/api/account/antiforgery-token')
  const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')

  return { 'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? '') }
}

async function seriousViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .include('section[aria-label="Програвач"]')
    .analyze()

  return violations
    .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
    .map((violation) => `${violation.id}: ${violation.help}`)
}

/**
 * Zero violations and zero incompletes of the contrast rule inside the control, but
 * for one reason axe gives in the expanded view. There the control sits in the stage,
 * whose card is an absolutely positioned `::before`, and axe refuses any text with
 * such an ancestor ("pseudoContent") whatever lies between, although the control has
 * an opaque fill of its own. That reason alone is allowed, and only because the
 * control's pair is then measured from computed style, so nothing goes unchecked.
 */
async function contrastOfTheControl(page: Page) {
  const { violations, incomplete } = await new AxeBuilder({ page })
    .include('.way-back')
    .withRules(['color-contrast'])
    .analyze()

  const control = page.locator('.way-back:visible')
  const { colour, fill } = await control.evaluate((element) => ({
    colour: getComputedStyle(element).color,
    fill: getComputedStyle(element).backgroundColor,
  }))

  expect(fill, 'the control has an opaque fill of its own').toMatch(/^rgb\(/)

  const [high, low] = [luminanceOf(colour), luminanceOf(fill)].sort((a, b) => b - a)

  expect((high + 0.05) / (low + 0.05), `${colour} on ${fill}`).toBeGreaterThanOrEqual(4.5)

  return {
    violations: violations.flatMap((result) => result.nodes.map((node) => node.html.slice(0, 80))),
    incomplete: incomplete
      .flatMap((result) => result.nodes)
      .filter((node) => !node.any.some((check) => check.data?.messageKey === 'pseudoContent'))
      .map((node) => node.html.slice(0, 80)),
  }
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined })

  await signIn(await context.newPage())

  const written = await context.request.post(`/api/account/notes/${BOOK}`, {
    headers: await antiforgeryHeader(context),
    data: { chapterPosition: 1, offsetSeconds: NOTE_AT, text: 'Місце для повернення' },
  })

  expect(written.status()).toBe(201)

  await context.storageState({ path: STATE })
  await context.close()
})

test.describe('the way back', () => {
  test.use({ storageState: STATE })

  test('a jump from a note offers the way back, once, in the bar and in the view', async ({
    page,
  }) => {
    await startChapter(page, SECOND_CHAPTER)
    await playFrom(page, 120)
    await expand(page)
    await player(page)
      .getByRole('tab', { name: /^Нотатки/ })
      .click()

    const said = await recordAnnouncements(page)
    const before = Math.floor((await audioState(page)).time)

    await playFromTheNote(page)

    // In the expanded view: the place left, in the chapter it was in.
    const left = await offered(page)

    expect(left.chapter).toBe('Частина 1, розділ 1')
    near(left.seconds, before)
    await expect(wayBack(page)).toHaveAccessibleName(
      /^Повернутися до \d+:\d\d, Частина 1, розділ 1$/,
    )

    // In the bar once the view closes, and exactly once on the page.
    await collapse(page)
    await expect(player(page).locator('.player__bar .way-back')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Повернутися до / })).toHaveCount(1)

    // Said once, joined to the chapter's own announcement.
    await expect(announcements(page)).toHaveText(
      /^Розділ: Вступ\. Можна повернутися до \d+:\d\d, Частина 1, розділ 1\.$/,
    )
    expect((await said()).filter((text) => text.includes('Можна повернутися'))).toHaveLength(1)
    await expect(player(page)).toHaveAttribute('data-way-back', 'true')
  })

  test('pressing it returns within a second, offers the way forward, and keeps focus', async ({
    page,
  }) => {
    await jumpToTheNote(page)

    const left = await offered(page)
    const control = wayBack(page)

    await control.focus()
    await page.keyboard.press('Enter')

    await expectBackAt(page, SECOND_CHAPTER, left.seconds)
    await expect(control).toBeFocused()

    // The same element, now going the other way: to the note's moment.
    await expect(control).toHaveAttribute('data-direction', 'forward')
    const forward = await offered(page)

    expect(forward.chapter).toBe('Вступ')
    expect(forward.seconds).toBeGreaterThanOrEqual(NOTE_AT)
    expect(forward.seconds).toBeLessThanOrEqual(NOTE_AT + 10)

    // And pressing that goes back to the note.
    await page.keyboard.press('Enter')
    await expectBackAt(page, FIRST_CHAPTER, forward.seconds)
    await expect(control).toHaveAttribute('data-direction', 'back')
  })

  test('a move of the slider more than 30 seconds away offers a way back with no chapter', async ({
    page,
  }) => {
    await startChapter(page, SECOND_CHAPTER)
    await playFrom(page, 120)
    await expand(page)

    const before = Math.floor((await audioState(page)).time)

    // `fill` on a range sets the value and fires `input` and `change`, as a
    // drag's release does.
    await player(page).getByRole('slider', { name: 'Позиція в розділі' }).fill('900')

    const left = await offered(page)

    expect(left.chapter).toBeNull()
    near(left.seconds, before)
    await expect(wayBack(page)).toHaveAccessibleName(/^Повернутися до \d+:\d\d$/)

    // SC-001: pressing it returns to the place left.
    await wayBack(page).click()
    await expectBackAt(page, SECOND_CHAPTER, left.seconds)
  })

  test('skips, the slider’s keys and a skip across the end of a chapter offer nothing', async ({
    page,
  }) => {
    await startChapter(page, FIRST_CHAPTER)
    await playFrom(page, 100)
    await expand(page)

    const said = await recordAnnouncements(page)
    const slider = player(page).getByRole('slider', { name: 'Позиція в розділі' })

    await player(page).getByRole('button', { name: 'Назад на 10 секунд' }).click()
    await player(page).getByRole('button', { name: 'Вперед на 10 секунд' }).click()
    await slider.focus()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('PageUp')
    await expect(wayBack(page)).toHaveCount(0)

    // A skip that crosses the end of the chapter is still a skip. Paused and
    // seeked first, so the chapter cannot end on its own before the press.
    await page.evaluate(() => document.querySelector('audio')!.pause())
    await page.evaluate(async () => {
      const audio = document.querySelector('audio')!
      const seeked = new Promise((resolve) =>
        audio.addEventListener('seeked', resolve, { once: true }),
      )

      audio.currentTime = audio.duration - 6
      await seeked
    })
    await player(page).getByRole('button', { name: 'Вперед на 10 секунд' }).click()
    await expect(announcements(page)).toHaveText(`Розділ: ${SECOND_CHAPTER}`)

    await expect(wayBack(page)).toHaveCount(0)
    expect((await said()).filter((text) => text.includes('повернутися'))).toEqual([])
  })

  test('the previous and next chapter buttons in the view each offer a way back', async ({
    page,
  }) => {
    await startChapter(page, SECOND_CHAPTER)
    await playFrom(page, 40)
    await expand(page)

    const before = Math.floor((await audioState(page)).time)

    await player(page)
      .getByRole('button', { name: `Наступний розділ: ${THIRD_CHAPTER}` })
      .click()

    const first = await offered(page)

    expect(first.chapter).toBe('Частина 1, розділ 1')
    near(first.seconds, before)

    // SC-001, through a chapter button.
    await wayBack(page).click()
    await expectBackAt(page, SECOND_CHAPTER, first.seconds)

    await player(page)
      .getByRole('button', { name: `Наступний розділ: ${THIRD_CHAPTER}` })
      .click()
    await expect(wayBack(page)).toHaveAttribute('data-direction', 'back')
    await expect(player(page).locator('.player__heading')).toHaveText(THIRD_CHAPTER)

    await player(page)
      .getByRole('button', { name: `Попередній розділ: ${SECOND_CHAPTER}` })
      .click()
    await expect(player(page).locator('.player__heading')).toHaveText(SECOND_CHAPTER)

    const second = await offered(page)

    expect(second.chapter).toBe('Частина 1, розділ 2')
  })

  test('it is one Tab from play, in the bar and in the view, and a keyboard jump keeps focus', async ({
    page,
  }) => {
    await startChapter(page, FIRST_CHAPTER)

    // The book page's chapter list, with the player closed: a jump (FR-001).
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${SECOND_CHAPTER}` })
      .click()
    await collapsePlayer(page)
    await expect(wayBack(page)).toBeVisible()
    const left = await offered(page)

    expect(left.chapter).toBe('Вступ')

    // The bar: play, then the way back (SC-002).
    await player(page).locator('.player__bar').getByRole('button', { name: 'Пауза' }).focus()
    await page.keyboard.press('Tab')
    await expect(wayBack(page)).toBeFocused()

    // The view: the same.
    await expand(page)
    await player(page).locator('.player__transport--large .player__button--play').focus()
    await page.keyboard.press('Tab')
    await expect(wayBack(page)).toBeFocused()

    // A jump made from the chapter list with the keyboard leaves focus where it was.
    const chapter = player(page).getByRole('button', { name: THIRD_CHAPTER, exact: true })

    await chapter.focus()
    await page.keyboard.press('Enter')
    await expect(player(page).locator('.player__heading')).toHaveText(THIRD_CHAPTER)
    await expect(chapter).toBeFocused()
    expect((await offered(page)).chapter).toBe('Частина 1, розділ 1')
  })

  test('it is offered with the chapter list of the book page, and returns within a second', async ({
    page,
  }) => {
    await startChapter(page, FIRST_CHAPTER)
    await playFrom(page, 60)

    const before = Math.floor((await audioState(page)).time)

    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${THIRD_CHAPTER}` })
      .click()
    await collapsePlayer(page)

    const left = await offered(page)

    expect(left.chapter).toBe('Вступ')
    near(left.seconds, before)

    await wayBack(page).click()
    await expectBackAt(page, FIRST_CHAPTER, left.seconds)
  })

  test('it stays for as long as playback is paused (FR-005)', async ({ page }) => {
    await page.clock.install()
    await startChapter(page, FIRST_CHAPTER)
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${SECOND_CHAPTER}` })
      .click()
    await collapsePlayer(page)
    await expect(wayBack(page)).toBeVisible()

    await player(page).locator('.player__bar').getByRole('button', { name: 'Пауза' }).click()
    await expect.poll(async () => (await audioState(page)).paused).toBe(true)

    // Two minutes in steps of one: more than the minute of playing that ends it.
    await page.clock.fastForward('01:00')
    await page.clock.fastForward('01:00')

    await expect(wayBack(page)).toBeVisible()
  })

  test('a minute of playing ends it quietly, and focus goes to play', async ({ page }) => {
    test.slow()

    await startChapter(page, FIRST_CHAPTER)
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${SECOND_CHAPTER}` })
      .click()
    await collapsePlayer(page)
    await expect(wayBack(page)).toBeVisible()

    const said = await recordAnnouncements(page)
    const play = player(page).locator('.player__bar').getByRole('button', { name: 'Пауза' })

    await play.focus()
    await page.keyboard.press('Tab')
    await expect(wayBack(page)).toBeFocused()

    // Real time: 60 seconds of audio actually playing.
    await expect(wayBack(page)).toHaveCount(0, { timeout: 75_000 })

    await expect(play).toBeFocused()
    expect(await said()).toEqual([])
    await expect(player(page)).not.toHaveAttribute('data-way-back')
  })

  test('another book clears it', async ({ page }) => {
    const other = await seedSingleChapterBook()

    try {
      await startChapter(page, FIRST_CHAPTER)
      await page
        .getByRole('main')
        .getByRole('button', { name: `Слухати розділ ${SECOND_CHAPTER}` })
        .click()
      await collapsePlayer(page)
      await expect(wayBack(page)).toBeVisible()

      await page.goto(`/books/${other.slug}`)
      await waitForHydration(page)
      await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
      await page.getByRole('main').locator('.listen__button').click()
      await expect(player(page).locator('.player__book')).toHaveText(other.title)

      await expect(wayBack(page)).toHaveCount(0)
    } finally {
      await clearSingleChapterBook(other)
    }
  })

  test('signing out takes the player and the offer with it', async ({ browser }) => {
    // Its own account in its own context: signing out ends the session on the
    // server, and the saved one belongs to every other test in the file.
    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()

    await signIn(page)
    await startChapter(page, FIRST_CHAPTER)
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${SECOND_CHAPTER}` })
      .click()
    await collapsePlayer(page)
    await expect(wayBack(page)).toBeVisible()

    await pressSignOut(page)

    await expect(player(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Повернутися до / })).toHaveCount(0)

    await context.close()
  })

  for (const width of [390, 1440]) {
    test(`has no axe violations, and a contrast axe can read, at ${width} pixels`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await startChapter(page, FIRST_CHAPTER)
      await page
        .getByRole('main')
        .getByRole('button', { name: `Слухати розділ ${SECOND_CHAPTER}` })
        .click()
      await collapsePlayer(page)
      await expect(wayBack(page)).toBeVisible()

      // In the bar.
      expect(await seriousViolations(page)).toEqual([])
      expect(await contrastOfTheControl(page)).toEqual({ violations: [], incomplete: [] })

      // In the expanded view.
      await expand(page)
      await expect(wayBack(page)).toBeVisible()
      expect(await seriousViolations(page)).toEqual([])
      expect(await contrastOfTheControl(page)).toEqual({ violations: [], incomplete: [] })
    })
  }
})
