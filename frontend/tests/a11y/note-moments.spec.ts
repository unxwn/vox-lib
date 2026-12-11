import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { elapsedInWords, positionInWords } from '../../src/player/timeInWords'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { clearSingleChapterBook, seedSingleChapterBook } from './single-chapter-fixture'
import { waitForHydration, expandPlayer, collapsePlayer } from './support'

/**
 * 013: choosing a note's moment (US1 to US3). The moment is a button in the
 * note sheet and in a note's edit; it opens the moment editor, a second modal
 * sheet with a slider, four nudges, a time field, «Поточна позиція» and a
 * three-second preview that plays on an element of its own and leaves the
 * player where it was.
 *
 * One account signs in once for the file (a mailbox round trip is slow), every
 * test starts in a fresh context made from the saved session, and every test
 * that saves a note removes it through the API afterwards.
 */

const STATE = 'test-results/note-moments-state.json'
const BOOK_PATH = `/books/${BOOK}`
const SECOND_CHAPTER = 'Частина 1, розділ 1'
/** The chapter's catalogue length, 11096 seconds, as the seed has it. */
const SECOND_CHAPTER_LENGTH = 11096
const SECOND_CHAPTER_END = '3:04:56'
/** «Вступ», 27 minutes 40 seconds. */
const FIRST_CHAPTER_LENGTH = 1660

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function dockNote(page: Page) {
  return player(page)
    .getByRole('group', { name: 'Дії програвача' })
    .getByRole('button', { name: 'Нотатка', exact: true })
}

function composer(page: Page) {
  return page.getByRole('dialog', { name: 'Нотатка', exact: true })
}

function editor(page: Page) {
  return page.getByRole('dialog', { name: 'Момент нотатки' })
}

function momentButton(page: Page) {
  return composer(page).getByRole('button', { name: /^Змінити момент:/ })
}

function paused(page: Page) {
  return page.evaluate(() => document.querySelector('audio')?.paused)
}

/**
 * Whether the preview element is playing a recording. Not just "not paused": the
 * empty element is "playing" once unlocked, with nothing loaded (`networkState`
 * is 0, empty), and it keeps its last address in `currentSrc` after it has
 * stopped.
 */
function previewPlaying(page: Page) {
  return page.evaluate(() => {
    const element = document.querySelectorAll('audio')[1]

    return element !== undefined && !element.paused && element.networkState !== 0
  })
}

/** «33:02» or «1:02:30» as seconds. */
function seconds(clock: string): number {
  return clock.split(':').reduce((total, part) => total * 60 + Number(part), 0)
}

async function openBook(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
}

/** Starts a chapter from the book page, waits for it to play, and opens the expanded view. */
async function listenAndExpand(page: Page, chapter: string) {
  await openBook(page)
  await page
    .getByRole('main')
    .getByRole('button', { name: `Слухати розділ ${chapter}` })
    .click()
  await expect.poll(() => paused(page), { timeout: 10_000 }).toBe(false)

  await expandPlayer(page)

  await expect(dockNote(page)).toBeVisible()
}

async function playFrom(page: Page, at: number) {
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')!.duration), { timeout: 10_000 })
    .toBeGreaterThan(at)
  await page.evaluate((to) => {
    document.querySelector('audio')!.currentTime = to
  }, at)
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), {
      timeout: 10_000,
    })
    .toBeGreaterThan(at)
}

/** Chapter 2 at about 1:40, the note sheet open and the book paused behind it. */
/**
 * Presses a control that opens a sheet with the keyboard, which is the path that
 * puts focus on the sheet's first control; a click leaves it on the title (018
 * FR-025), and the specs here are about what the sheet does from there.
 */
async function pressWithKey(page: Page, control: Locator) {
  await control.focus()
  await page.keyboard.press('Enter')
}

async function openSheet(page: Page) {
  await listenAndExpand(page, SECOND_CHAPTER)
  await playFrom(page, 100)
  await pressWithKey(page, dockNote(page))
  await expect(composer(page)).toBeVisible()
  await expect.poll(() => paused(page)).toBe(true)
}

async function openEditor(page: Page) {
  await pressWithKey(page, momentButton(page))
  await expect(editor(page)).toBeVisible()
}

/** The moment, in seconds, as the moment button draws it. */
async function sheetMoment(page: Page): Promise<number> {
  return seconds(
    (await composer(page).locator('.note-moment .count').first().textContent())?.trim() ?? '',
  )
}

/** What the editor's readout shows, in seconds. */
async function editorMoment(page: Page): Promise<number> {
  return seconds((await editor(page).locator('.moment-editor__now').textContent())?.trim() ?? '')
}

function slider(page: Page) {
  return editor(page).getByRole('slider', { name: 'Момент у розділі' })
}

function status(scope: Locator) {
  return scope.getByRole('status')
}

async function antiforgeryHeader(context: BrowserContext) {
  await context.request.get('/api/account/antiforgery-token')
  const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')

  return { 'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? '') }
}

/** A note written straight to the API, for a test that needs one the sheet did not make. */
async function createNoteThroughApi(
  context: BrowserContext,
  chapterPosition: number,
  offsetSeconds: number,
  text: string,
): Promise<string> {
  const response = await context.request.post(`/api/account/notes/${BOOK}`, {
    headers: await antiforgeryHeader(context),
    data: { chapterPosition, offsetSeconds, text },
  })

  expect(response.status()).toBe(201)

  return ((await response.json()) as { id: string }).id
}

/** Deletes the signed-in account's note with this text on the book, through the API. */
async function removeNoteByText(page: Page, text: string) {
  const context = page.context()
  const listed = await context.request.get(`/api/account/notes/${BOOK}`)
  const { items } = (await listed.json()) as { items: { id: string; text: string }[] }
  const found = items.find((item) => item.text === text)

  if (found !== undefined) {
    await context.request.delete(`/api/account/notes/${BOOK}/${found.id}`, {
      headers: await antiforgeryHeader(context),
    })
  }
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ storageState: undefined })
  await signIn(await context.newPage())
  await context.storageState({ path: STATE })
  await context.close()
})

test.describe('the moment editor in the note sheet', () => {
  test.use({ storageState: STATE })

  test('the moment is a button that opens the editor with focus on the slider', async ({
    page,
  }) => {
    await openSheet(page)

    const button = momentButton(page)

    await expect(button).toHaveAccessibleName(/^Змінити момент: \d+:\d\d Частина 1, розділ 1$/)
    await expect(button).toHaveAttribute('aria-haspopup', 'dialog')
    await expect(button).toHaveAttribute('aria-expanded', 'false')

    const at = await sheetMoment(page)

    // By the keyboard: a click leaves focus on the editor's title (018 FR-025).
    await button.focus()
    await page.keyboard.press('Enter')

    await expect(editor(page)).toBeVisible()
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await expect(slider(page)).toBeFocused()
    await expect(slider(page)).toHaveAttribute(
      'aria-valuetext',
      positionInWords(at, SECOND_CHAPTER_LENGTH),
    )
  })

  test('the nudges move the moment by their step and say so once', async ({ page }) => {
    await openSheet(page)

    const start = await sheetMoment(page)

    await openEditor(page)
    await editor(page).getByRole('button', { name: '−5 с' }).click()
    await editor(page).getByRole('button', { name: '−5 с' }).click()

    expect(await editorMoment(page)).toBe(start - 10)
    await expect(status(editor(page))).toHaveText(`Момент: ${elapsedInWords(start - 10)}`)

    await editor(page).getByRole('button', { name: '+15 с' }).click()
    expect(await editorMoment(page)).toBe(start + 5)
  })

  test('the slider keys move by five, fifteen and sixty seconds, to the edges, and add nothing to the status', async ({
    page,
  }) => {
    await openSheet(page)

    const start = await sheetMoment(page)

    await openEditor(page)
    await expect(slider(page)).toBeFocused()

    await page.keyboard.press('ArrowLeft')
    expect(await editorMoment(page)).toBe(start - 5)

    await page.keyboard.press('Shift+ArrowLeft')
    expect(await editorMoment(page)).toBe(start - 20)

    await page.keyboard.press('PageDown')
    expect(await editorMoment(page)).toBe(Math.max(start - 80, 0))

    await page.keyboard.press('Home')
    expect(await editorMoment(page)).toBe(0)

    await page.keyboard.press('End')
    expect(await editorMoment(page)).toBe(SECOND_CHAPTER_LENGTH)
    await expect(editor(page).locator('.moment-editor__now')).toHaveText(SECOND_CHAPTER_END)

    // The slider's own value text is what is spoken; the region stays silent (C5).
    await expect(status(editor(page))).toHaveText('')
  })

  test('a typed time is applied when the field is left; one that is not a time, or not in the chapter, is refused in words', async ({
    page,
  }) => {
    await openSheet(page)
    await openEditor(page)

    const field = editor(page).getByRole('textbox', { name: 'Час у розділі' })

    await field.fill('32:50')
    await page.keyboard.press('Tab')
    expect(await editorMoment(page)).toBe(32 * 60 + 50)
    await expect(status(editor(page))).toHaveText(`Момент: ${elapsedInWords(32 * 60 + 50)}`)

    await field.fill('99:99')
    await page.keyboard.press('Tab')
    await expect(editor(page).getByRole('alert')).toHaveText('Напишіть час як 32:50 або 1:02:30.')
    await expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(await editorMoment(page)).toBe(32 * 60 + 50)

    await field.fill('abc')
    await page.keyboard.press('Tab')
    await expect(editor(page).getByRole('alert')).toHaveText('Напишіть час як 32:50 або 1:02:30.')

    await field.fill('300:00')
    await page.keyboard.press('Tab')
    await expect(editor(page).getByRole('alert')).toHaveText(
      `У цьому розділі немає такого часу: він триває ${SECOND_CHAPTER_END}.`,
    )
    expect(await editorMoment(page)).toBe(32 * 60 + 50)

    // Enter applies the time and neither closes the editor nor presses «Готово».
    await field.fill('1:02:30')
    await page.keyboard.press('Enter')
    expect(await editorMoment(page)).toBe(3750)
    await expect(editor(page)).toBeVisible()
    await expect(editor(page).getByRole('alert')).toBeHidden()
  })

  test('the preview plays three seconds on a second element and leaves the player and its saves alone', async ({
    page,
  }) => {
    const saves: string[] = []

    page.on('request', (request) => {
      if (request.url().includes('/api/account/listening-positions/')) {
        saves.push(`${request.method()} ${request.url()}`)
      }
    })

    await openSheet(page)
    await openEditor(page)

    // Settles the saves the open sheet's own pause made.
    await page.waitForTimeout(500)

    const before = await page.evaluate(() => document.querySelector('audio')!.currentTime)
    const savesBefore = saves.length

    await editor(page).getByRole('button', { name: 'Прослухати' }).click()

    // It plays, and within five seconds it has stopped.
    await expect.poll(() => previewPlaying(page), { timeout: 10_000 }).toBe(true)
    await expect.poll(() => previewPlaying(page), { timeout: 8_000 }).toBe(false)

    const after = await page.evaluate(() => document.querySelector('audio')!.currentTime)

    expect(Math.abs(after - before)).toBeLessThan(0.5)
    expect(await paused(page)).toBe(true)
    expect(saves.length).toBe(savesBefore)
  })

  test('«Готово» keeps the moment, and saving stores the note there', async ({ page }) => {
    const text = 'Перевірка моменту: готово'

    await openSheet(page)

    const start = await sheetMoment(page)

    await openEditor(page)
    await editor(page).getByRole('button', { name: '−15 с' }).click()
    await editor(page).getByRole('button', { name: 'Готово' }).click()

    await expect(editor(page)).toBeHidden()
    await expect(momentButton(page)).toBeFocused()
    expect(await sheetMoment(page)).toBe(start - 15)

    await composer(page).getByRole('textbox', { name: 'Текст нотатки' }).fill(text)
    await composer(page).getByRole('button', { name: 'Зберегти нотатку' }).click()
    await expect(composer(page)).toBeHidden()

    const listed = await page.context().request.get(`/api/account/notes/${BOOK}`)
    const { items } = (await listed.json()) as {
      items: { text: string; offsetSeconds: number; chapterPosition: number }[]
    }
    const saved = items.find((item) => item.text === text)

    expect(saved?.offsetSeconds).toBe(start - 15)
    expect(saved?.chapterPosition).toBe(2)

    await removeNoteByText(page, text)
  })

  for (const [name, close] of [
    [
      '«Скасувати»',
      (page: Page) => editor(page).getByRole('button', { name: 'Скасувати' }).click(),
    ],
    ['Escape', (page: Page) => page.keyboard.press('Escape')],
    [
      '«Закрити»',
      (page: Page) => editor(page).getByRole('button', { name: 'Закрити', exact: true }).click(),
    ],
  ] as const) {
    test(`${name} restores the earlier moment, returns focus to the moment button and leaves the note sheet open`, async ({
      page,
    }) => {
      await openSheet(page)

      const start = await sheetMoment(page)

      await openEditor(page)
      await editor(page).getByRole('button', { name: '+15 с' }).click()
      await close(page)

      await expect(editor(page)).toBeHidden()
      await expect(composer(page)).toBeVisible()
      await expect(momentButton(page)).toBeFocused()
      expect(await sheetMoment(page)).toBe(start)
    })
  }

  test('«Поточна позиція» sets the moment back to where the sheet opened', async ({ page }) => {
    await openSheet(page)

    const start = await sheetMoment(page)

    await openEditor(page)
    await editor(page).getByRole('button', { name: '+15 с' }).click()
    await editor(page).getByRole('button', { name: '+15 с' }).click()
    await editor(page).getByRole('button', { name: 'Поточна позиція' }).click()

    expect(await editorMoment(page)).toBe(start)
    await expect(status(editor(page))).toHaveText(
      `Момент: ${SECOND_CHAPTER}, ${elapsedInWords(start)}`,
    )
  })

  test('nudging at 0:00 stays at 0:00 and still announces', async ({ page }) => {
    await openSheet(page)
    await openEditor(page)

    await page.keyboard.press('Home')
    await editor(page).getByRole('button', { name: '−5 с' }).click()

    expect(await editorMoment(page)).toBe(0)
    await expect(status(editor(page))).toHaveText('Момент: 0 секунд')
  })

  test('the open editor keeps its contrast under increased contrast', async ({ page }) => {
    await page.emulateMedia({ contrast: 'more' })
    await openSheet(page)
    await openEditor(page)

    const { violations, incomplete } = await new AxeBuilder({ page })
      .include('dialog.moment-editor')
      .withRules(['color-contrast'])
      .analyze()

    expect(violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])
    // The sheet behind a modal editor is what axe cannot read, so anything it
    // gives up on must not be a node inside the editor.
    expect(
      incomplete
        .filter((result) => result.id === 'color-contrast')
        .flatMap((result) => result.nodes.map((node) => node.target.join(' '))),
    ).toEqual([])
  })

  test('under forced colours every editor control has a border and the slider thumb is drawn', async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors: 'active' })
    await openSheet(page)
    await openEditor(page)

    const borders = await editor(page).evaluate((dialog) =>
      [
        ...dialog.querySelectorAll(
          '.moment-editor__chapter-select, .moment-editor__time-field, .moment-editor__nudge, .sheet__button',
        ),
      ].map((element) => ({
        label: element.className,
        width: parseFloat(getComputedStyle(element).borderTopWidth),
      })),
    )

    expect(borders.length).toBeGreaterThan(4)
    expect(borders.filter(({ width }) => !(width > 0))).toEqual([])

    // The thumb is the browser's own and not styleable by the page, so what is
    // asserted is that the page leaves it to the system colours: the slider
    // keeps `forced-color-adjust: auto` and an accent of `Highlight`.
    const thumb = await slider(page).evaluate((element) => {
      const styles = getComputedStyle(element)

      return {
        adjust: styles.forcedColorAdjust,
        appearance: styles.appearance,
        width: element.getBoundingClientRect().width,
      }
    })

    expect(thumb.adjust).toBe('auto')
    expect(thumb.appearance).not.toBe('none')
    expect(thumb.width).toBeGreaterThan(100)
  })

  for (const width of [1280, 375]) {
    test(`the open editor at ${width} pixels has no axe violations and 44 pixel targets`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await openSheet(page)
      await openEditor(page)

      const { violations } = await new AxeBuilder({ page })
        .include('dialog.moment-editor')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze()

      expect(violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])

      const geometry = await editor(page).evaluate((dialog) => {
        const box = dialog.getBoundingClientRect()
        const small = [...dialog.querySelectorAll('button, input, select, a[href], textarea')]
          .map((element) => ({
            label: element.textContent?.trim() || element.getAttribute('id') || element.tagName,
            box: element.getBoundingClientRect(),
          }))
          .filter(({ box: found }) => found.width < 44 || found.height < 44)
          .map(({ label, box: found }) => `${label} ${found.width}x${found.height}`)

        return {
          bottom: box.bottom,
          viewport: window.innerHeight,
          left: box.left,
          right: box.right,
          small,
        }
      })

      expect(geometry.small).toEqual([])
      expect(geometry.left).toBeGreaterThanOrEqual(0)
      expect(geometry.right).toBeLessThanOrEqual(width)

      if (width > 640) {
        // Clear of both edges and as wide as the editor is meant to be: a
        // centred sheet once came out flush right and 23rem wide.
        expect(geometry.left).toBeGreaterThanOrEqual(16)
        expect(geometry.right).toBeLessThanOrEqual(width - 16)
        expect(geometry.right - geometry.left).toBeCloseTo(416, 0)
      }

      if (width === 375) {
        expect(Math.abs(geometry.bottom - geometry.viewport)).toBeLessThanOrEqual(1)
      } else {
        expect(geometry.bottom).toBeLessThan(geometry.viewport - 4)
      }
    })
  }

  test('a preview whose address cannot be had is said beside the button and plays nothing', async ({
    page,
  }) => {
    await openSheet(page)
    await openEditor(page)

    await page.route('**/api/books/*/chapters/*/recording', (route) =>
      route.fulfill({ status: 503, contentType: 'application/problem+json', body: '{}' }),
    )

    await editor(page).getByRole('button', { name: 'Прослухати' }).click()

    await expect(editor(page).getByText('Аудіо зараз недоступне. Спробуйте пізніше.')).toBeVisible()
    expect(await previewPlaying(page)).toBe(false)
  })
})

test.describe('moving a note to another chapter', () => {
  test.use({ storageState: STATE })

  test('choosing a chapter starts at its 0:00, the slider follows its length and the choice is said', async ({
    page,
  }) => {
    await openSheet(page)
    await openEditor(page)

    await editor(page).getByRole('combobox', { name: 'Розділ' }).selectOption({ label: 'Вступ' })

    expect(await editorMoment(page)).toBe(0)
    await expect(slider(page)).toHaveAttribute('max', '1660')
    await expect(slider(page)).toHaveAttribute(
      'aria-valuetext',
      positionInWords(0, FIRST_CHAPTER_LENGTH),
    )
    await expect(status(editor(page))).toHaveText('Розділ Вступ, з початку')
  })

  test('a moved note lists under its new chapter first, in the player and on the book page, and plays from there', async ({
    page,
  }) => {
    const moved = 'Перенесена до вступу'
    const stays = 'Лишається в другому розділі'
    const context = page.context()

    await createNoteThroughApi(context, 2, 50, stays)
    await openSheet(page)
    await openEditor(page)
    await editor(page).getByRole('combobox', { name: 'Розділ' }).selectOption({ label: 'Вступ' })
    await editor(page).getByRole('button', { name: '+15 с' }).click()
    await editor(page).getByRole('button', { name: 'Готово' }).click()
    await composer(page).getByRole('textbox', { name: 'Текст нотатки' }).fill(moved)
    await composer(page).getByRole('button', { name: 'Зберегти нотатку' }).click()
    await expect(composer(page)).toBeHidden()

    const tab = player(page).getByRole('tab', { name: /^Нотатки/ })

    await tab.click()

    const panel = player(page).getByRole('tabpanel')

    await expect(panel.locator('.note__text')).toHaveText([moved, stays])
    await expect(panel.locator('.note__where').first()).toHaveText('Вступ')

    await collapsePlayer(page)

    const section = page.getByRole('region', { name: 'Мої нотатки' })

    await expect(section.locator('.note__text')).toHaveText([moved, stays])

    // Its moment button plays that chapter from the chosen time.
    await section.getByRole('button', { name: 'Слухати з 0:15, Вступ' }).click()
    await expect.poll(() => paused(page), { timeout: 10_000 }).toBe(false)
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), {
        timeout: 10_000,
      })
      .toBeGreaterThan(14)
    expect(await page.evaluate(() => document.querySelector('audio')!.duration)).toBeLessThan(
      FIRST_CHAPTER_LENGTH + 5,
    )

    await removeNoteByText(page, moved)
    await removeNoteByText(page, stays)
  })

  test('a chapter the book no longer has is said, the text stays, and the book is read again', async ({
    page,
  }) => {
    const text = 'Нотатка для розділу, якого вже немає'

    await openSheet(page)
    await composer(page).getByRole('textbox', { name: 'Текст нотатки' }).fill(text)
    await page.route('**/api/account/notes/*', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 404,
            contentType: 'application/problem+json',
            body: JSON.stringify({ title: 'No such chapter', status: 404 }),
          })
        : route.continue(),
    )

    const reread = page.waitForRequest((request) => request.url().endsWith(`/api/books/${BOOK}`))

    await composer(page).getByRole('button', { name: 'Зберегти нотатку' }).click()

    await expect(composer(page).getByRole('alert')).toHaveText(
      'Цього розділу вже немає в книжці. Оберіть інший розділ.',
    )
    await reread
    await expect(composer(page)).toBeVisible()
    await expect(composer(page).getByRole('textbox', { name: 'Текст нотатки' })).toHaveValue(text)
    await expect(momentButton(page)).toBeFocused()
  })
})

test.describe('changing the moment of a saved note', () => {
  test.use({ storageState: STATE })

  const FIRST = 'Перша збережена нотатка'
  const SECOND = 'Друга збережена нотатка'

  /** The player's own announcements: the status region outside its section. */
  function announcements(page: Page) {
    return page.locator('body > [role="status"]')
  }

  function bookNotes(page: Page) {
    return page.getByRole('region', { name: 'Мої нотатки' })
  }

  function editButton(scope: Locator, clock: string) {
    return scope.getByRole('button', { name: `Змінити нотатку на ${clock}` })
  }

  /** Two notes in chapter 2, at 0:50 and 3:20, and the book page open on them. */
  async function openWithTwoNotes(page: Page) {
    await createNoteThroughApi(page.context(), 2, 50, FIRST)
    await createNoteThroughApi(page.context(), 2, 200, SECOND)
    await openBook(page)
    await expect(bookNotes(page).locator('.note__text')).toHaveText([FIRST, SECOND])
  }

  async function cleanUp(page: Page) {
    await removeNoteByText(page, FIRST)
    await removeNoteByText(page, SECOND)
  }

  test('only the moment changed: saved, announced, the note takes its new place and focus follows it', async ({
    page,
  }) => {
    await openWithTwoNotes(page)

    const section = bookNotes(page)

    await editButton(section, '0:50').click()
    await expect(section.getByRole('textbox', { name: 'Текст нотатки' })).toHaveValue(FIRST)
    await expect(section.getByRole('button', { name: /^Змінити момент:/ })).toHaveAccessibleName(
      'Змінити момент: 0:50 Частина 1, розділ 1',
    )

    await pressWithKey(page, section.getByRole('button', { name: /^Змінити момент:/ }))
    await editor(page).getByRole('textbox', { name: 'Час у розділі' }).fill('5:00')
    await page.keyboard.press('Enter')
    await editor(page).getByRole('button', { name: 'Готово' }).click()
    await expect(editor(page)).toBeHidden()
    await expect(section.getByRole('button', { name: /^Змінити момент:/ })).toBeFocused()

    await section.getByRole('button', { name: 'Зберегти', exact: true }).click()

    await expect(announcements(page)).toHaveText('Нотатку змінено')
    await expect(section.locator('.note__text')).toHaveText([SECOND, FIRST])
    await expect(editButton(section, '5:00')).toBeFocused()

    await cleanUp(page)
  })

  test('only the text changed keeps the moment, and both together change both', async ({
    page,
  }) => {
    await openWithTwoNotes(page)

    const section = bookNotes(page)

    await editButton(section, '0:50').click()
    await section.getByRole('textbox', { name: 'Текст нотатки' }).fill('Нове слово')
    await section.getByRole('button', { name: 'Зберегти', exact: true }).click()
    await expect(section.locator('.note__text')).toHaveText(['Нове слово', SECOND])
    await expect(editButton(section, '0:50')).toBeFocused()

    await editButton(section, '3:20').click()
    await section.getByRole('textbox', { name: 'Текст нотатки' }).fill('Нове слово і новий момент')
    await pressWithKey(page, section.getByRole('button', { name: /^Змінити момент:/ }))
    await editor(page).getByRole('button', { name: '−15 с' }).click()
    await editor(page).getByRole('button', { name: 'Готово' }).click()
    await section.getByRole('button', { name: 'Зберегти', exact: true }).click()

    await expect(section.locator('.note__text')).toHaveText([
      'Нове слово',
      'Нове слово і новий момент',
    ])
    await expect(editButton(section, '3:05')).toBeFocused()

    await removeNoteByText(page, 'Нове слово')
    await removeNoteByText(page, 'Нове слово і новий момент')
  })

  test('«Скасувати» in the edit forgets a moment that was changed', async ({ page }) => {
    await openWithTwoNotes(page)

    const section = bookNotes(page)

    await editButton(section, '0:50').click()
    await pressWithKey(page, section.getByRole('button', { name: /^Змінити момент:/ }))
    await editor(page).getByRole('button', { name: '+15 с' }).click()
    await editor(page).getByRole('button', { name: 'Готово' }).click()
    await section.getByRole('button', { name: 'Скасувати' }).click()

    await editButton(section, '0:50').click()
    await expect(section.getByRole('button', { name: /^Змінити момент:/ })).toHaveAccessibleName(
      'Змінити момент: 0:50 Частина 1, розділ 1',
    )
    await section.getByRole('button', { name: 'Скасувати' }).click()

    await cleanUp(page)
  })

  test("the same edit in the player's notes tab", async ({ page }) => {
    await createNoteThroughApi(page.context(), 2, 50, FIRST)
    await listenAndExpand(page, SECOND_CHAPTER)
    await player(page)
      .getByRole('tab', { name: /^Нотатки/ })
      .click()

    const panel = player(page).getByRole('tabpanel')

    await editButton(panel, '0:50').click()
    await pressWithKey(page, panel.getByRole('button', { name: /^Змінити момент:/ }))
    await editor(page).getByRole('button', { name: '+5 с' }).click()
    await editor(page).getByRole('button', { name: 'Готово' }).click()
    await panel.getByRole('button', { name: 'Зберегти', exact: true }).click()

    await expect(announcements(page)).toHaveText('Нотатку змінено')
    await expect(editButton(panel, '0:55')).toBeFocused()

    await removeNoteByText(page, FIRST)
  })

  test('a change the server refuses for its chapter is said in words and the edit stays', async ({
    page,
  }) => {
    await createNoteThroughApi(page.context(), 2, 50, FIRST)
    await openBook(page)

    const section = bookNotes(page)

    await page.route('**/api/account/notes/*/*', (route) =>
      route.request().method() === 'PUT'
        ? route.fulfill({
            status: 400,
            contentType: 'application/problem+json',
            body: JSON.stringify({
              title: 'Invalid note',
              status: 400,
              errors: { chapterPosition: ['The book has no chapter at that position.'] },
            }),
          })
        : route.continue(),
    )

    await editButton(section, '0:50').click()
    await section.getByRole('button', { name: 'Зберегти', exact: true }).click()

    await expect(section.getByRole('alert').first()).toHaveText(
      'Цього розділу вже немає в книжці. Оберіть інший розділ.',
    )
    await expect(section.getByRole('textbox', { name: 'Текст нотатки' })).toHaveValue(FIRST)
    await expect(section.getByRole('button', { name: /^Змінити момент:/ })).toBeFocused()

    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await section.getByRole('button', { name: 'Скасувати' }).click()
    await removeNoteByText(page, FIRST)
  })

  test("a preview on this book's page leaves another book that was playing paused and where it was", async ({
    page,
  }) => {
    const other = await seedSingleChapterBook()

    try {
      await createNoteThroughApi(page.context(), 2, 50, FIRST)
      await openBook(page)
      await page.goto(`/books/${other.slug}`)
      await waitForHydration(page)
      await page
        .getByRole('main')
        .getByRole('button', { name: `Слухати розділ ${other.chapterTitle}` })
        .click()
      await expect.poll(() => paused(page), { timeout: 10_000 }).toBe(false)
      await playFrom(page, 10)

      // A link followed inside the app, so the player and its element stay.
      await page.evaluate(
        (to) =>
          (
            window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
          ).__reactRouterDataRouter.navigate(to),
        BOOK_PATH,
      )
      await expect(page).toHaveURL(new RegExp(`${BOOK_PATH}$`))

      const section = bookNotes(page)

      await editButton(section, '0:50').click()
      await pressWithKey(page, section.getByRole('button', { name: /^Змінити момент:/ }))

      await editor(page).getByRole('button', { name: 'Прослухати' }).click()
      await expect.poll(() => paused(page)).toBe(true)

      const before = await page.evaluate(() => document.querySelector('audio')!.currentTime)

      await expect.poll(() => previewPlaying(page), { timeout: 10_000 }).toBe(true)
      await expect.poll(() => previewPlaying(page), { timeout: 8_000 }).toBe(false)

      await page.waitForTimeout(500)
      expect(await paused(page)).toBe(true)
      expect(
        Math.abs(
          (await page.evaluate(() => document.querySelector('audio')!.currentTime)) - before,
        ),
      ).toBeLessThan(0.5)
    } finally {
      await clearSingleChapterBook(other)
    }

    await removeNoteByText(page, FIRST)
  })

  test('a book whose recording is withdrawn keeps its notes in their chapters and cannot be previewed', async ({
    page,
  }) => {
    const book = await seedSingleChapterBook({ recorded: false })

    try {
      const context = page.context()
      const created = await context.request.post(`/api/account/notes/${book.slug}`, {
        headers: await antiforgeryHeader(context),
        data: { chapterPosition: 1, offsetSeconds: 30, text: 'Нотатка без запису' },
      })

      expect(created.status()).toBe(201)

      await page.goto(`/books/${book.slug}`)
      await waitForHydration(page)

      const section = bookNotes(page)

      await editButton(section, '0:30').click()
      await pressWithKey(page, section.getByRole('button', { name: /^Змінити момент:/ }))

      const chapter = editor(page).getByRole('combobox', { name: 'Розділ' })

      await expect(chapter).toBeDisabled()
      await expect(chapter).toHaveAccessibleDescription(
        'У книжки зараз немає запису, тож розділ змінити не можна.',
      )

      const listen = editor(page).getByRole('button', { name: 'Прослухати' })

      await expect(listen).toHaveAttribute('aria-disabled', 'true')
      await expect(listen).toHaveAccessibleDescription('У книжки зараз немає запису.')
      // aria-disabled, so a press is still possible and does nothing.
      await listen.click({ force: true })
      expect(await previewPlaying(page)).toBe(false)

      // The time can still be set over the catalogue's running time.
      await editor(page).getByRole('textbox', { name: 'Час у розділі' }).fill('10:00')
      await page.keyboard.press('Enter')
      expect(await editorMoment(page)).toBe(600)
    } finally {
      await clearSingleChapterBook(book)
    }
  })
})
