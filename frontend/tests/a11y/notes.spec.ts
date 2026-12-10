import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { collapsePlayer, endSessionUnderPage, waitForHydration } from './support'

/**
 * User Story 2 of 011: notes while listening (FR-009 to FR-021, research R11
 * and R12).
 *
 * One account writes the notes of the first tests and is read back by the
 * later ones, so the file is serial and the order is the story: add from the
 * dock, read in book order, play from a note, edit in place, delete after one
 * question. A second account, signed in beside it, proves a note is private,
 * and a visitor proves nothing of notes is drawn for anyone signed out.
 * Signing in goes through a mailbox and is slow, so each account signs in once
 * for the file and every test starts in a fresh context made from the saved
 * session.
 */

const STATE = 'test-results/notes-state.json'
const OTHER_STATE = 'test-results/notes-other-state.json'
const BOOK_PATH = `/books/${BOOK}`
const FIRST_CHAPTER = 'Вступ'
const SECOND_CHAPTER = 'Частина 1, розділ 1'

/** The player's own announcements: the status region outside its section. */
function announcements(page: Page) {
  return page.locator('body > [role="status"]')
}

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function dockNote(page: Page) {
  return player(page)
    .getByRole('group', { name: 'Дії програвача' })
    .getByRole('button', { name: 'Нотатка', exact: true })
}

function composer(page: Page) {
  return page.getByRole('dialog', { name: 'Нотатка' })
}

function paused(page: Page) {
  return page.evaluate(() => document.querySelector('audio')?.paused)
}

async function openBook(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  // Attached, not visible: below 40em the account slot is in the page and not
  // drawn (011 FR-022), and this is only waiting for the session to resolve.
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
  await expand(page)
}

async function expand(page: Page) {
  const toggle = player(page).getByRole('button', { name: 'Розгорнути програвач' })

  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click()
  }

  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(dockNote(page)).toBeVisible()
}

/** Moves the element to `seconds` and waits until it has played on from there. */
async function playFrom(page: Page, seconds: number) {
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')!.duration), { timeout: 10_000 })
    .toBeGreaterThan(seconds)
  await page.evaluate((at) => {
    document.querySelector('audio')!.currentTime = at
  }, seconds)
  await expect
    .poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), {
      timeout: 10_000,
    })
    .toBeGreaterThan(seconds)
}

/** Writes one note from the dock and waits for the sheet to go. */
async function writeNote(page: Page, text: string) {
  await dockNote(page).click()
  await expect(composer(page)).toBeVisible()
  await composer(page).getByRole('textbox', { name: 'Текст нотатки' }).fill(text)
  await composer(page).getByRole('button', { name: 'Зберегти нотатку' }).click()
  await expect(composer(page)).toBeHidden()
}

async function antiforgeryHeader(context: BrowserContext) {
  await context.request.get('/api/account/antiforgery-token')
  const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')

  return { 'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? '') }
}

/** A note written straight to the API, for a test that needs one the others do not. */
async function createNoteThroughApi(context: BrowserContext, text: string) {
  const response = await context.request.post(`/api/account/notes/${BOOK}`, {
    headers: await antiforgeryHeader(context),
    data: { chapterPosition: 1, offsetSeconds: 1, text },
  })

  expect(response.status()).toBe(201)
}

/** Deletes the signed-in account's note with this text on the book, through the API. */
async function removeNoteByText(page: Page, text: string, context = page.context()) {
  const listed = await context.request.get(`/api/account/notes/${BOOK}`)
  const { items } = (await listed.json()) as { items: { id: string; text: string }[] }
  const found = items.find((item) => item.text === text)

  if (found !== undefined) {
    const response = await context.request.delete(`/api/account/notes/${BOOK}/${found.id}`, {
      headers: await antiforgeryHeader(context),
    })

    expect(response.status()).toBe(204)
  }
}

function notesTab(page: Page) {
  return player(page).getByRole('tab', { name: /^Нотатки/ })
}

async function openNotesTab(page: Page) {
  await notesTab(page).click()
  await expect(notesTab(page)).toHaveAttribute('aria-selected', 'true')
}

/** The notes on the page or in the tab, as their texts, in the order shown. */
function texts(scope: Locator) {
  return scope.locator('.note__text').allTextContents()
}

async function seriousViolations(page: Page, include?: string) {
  const builder = new AxeBuilder({ page })
  const { violations } = await (
    include === undefined ? builder : builder.include(include)
  ).analyze()

  return violations
    .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
    .map((violation) => `${violation.id}: ${violation.help}`)
}

// The whole file in order, not only the first describe: the second account
// and the visitor are read against what the first one wrote.
test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ browser }) => {
  for (const path of [STATE, OTHER_STATE]) {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path })
    await context.close()
  }
})

test.describe('notes, signed in', () => {
  test.use({ storageState: STATE })

  test('the dock offers «Нотатка», and opening it pauses, shows the moment and focuses the field', async ({
    page,
  }) => {
    await listenAndExpand(page, SECOND_CHAPTER)
    await playFrom(page, 3)

    const item = dockNote(page)

    await expect(item).toHaveText('Нотатка')
    await expect(item).toHaveAttribute('aria-haspopup', 'dialog')
    await expect(item).toHaveAttribute('aria-expanded', 'false')

    await item.focus()
    await page.keyboard.press('Enter')

    const sheet = composer(page)

    await expect(sheet).toBeVisible()
    await expect(item).toHaveAttribute('aria-expanded', 'true')
    await expect.poll(() => paused(page)).toBe(true)
    await expect(sheet.getByRole('textbox', { name: 'Текст нотатки' })).toBeFocused()
    await expect(sheet.getByText(/^0:0\d$/)).toBeVisible()
    await expect(sheet.getByText(SECOND_CHAPTER)).toBeVisible()
    await expect(sheet.getByText('Поки ви пишете, книжка стоїть на паузі.')).toBeVisible()
  })

  test('an empty note is refused in words; a note is saved, playback resumes, and focus returns to the dock', async ({
    page,
  }) => {
    await listenAndExpand(page, SECOND_CHAPTER)
    await playFrom(page, 3)

    await dockNote(page).click()

    const sheet = composer(page)
    const field = sheet.getByRole('textbox', { name: 'Текст нотатки' })

    // Nothing, and then only whitespace: neither is a note.
    await sheet.getByRole('button', { name: 'Зберегти нотатку' }).click()
    await expect(sheet.getByRole('alert')).toHaveText(/Напишіть кілька слів/)
    await expect(sheet).toBeVisible()
    await expect(field).toBeFocused()
    await expect(field).toHaveAttribute('aria-invalid', 'true')

    await field.fill('   \n ')
    await sheet.getByRole('button', { name: 'Зберегти нотатку' }).click()
    await expect(sheet.getByRole('alert')).toHaveText(/Напишіть кілька слів/)

    // Typing clears the refusal.
    await field.fill('Друга глава: перечитати про дисципліну.')
    await expect(sheet.getByRole('alert')).toBeHidden()

    await sheet.getByRole('button', { name: 'Зберегти нотатку' }).click()

    await expect(sheet).toBeHidden()
    await expect.poll(() => paused(page), { timeout: 10_000 }).toBe(false)
    await expect(dockNote(page)).toBeFocused()
    await expect(announcements(page)).toHaveText('Нотатку збережено')
  })

  test('a second note, in an earlier chapter, from the keyboard', async ({ page }) => {
    await listenAndExpand(page, FIRST_CHAPTER)
    await playFrom(page, 2)

    await writeNote(page, 'Вступ: головна теза.')
    await expect(announcements(page)).toHaveText('Нотатку збережено')
  })

  test('cancelling, Escape and the close button keep nothing; a paused book stays paused', async ({
    page,
  }) => {
    await listenAndExpand(page, FIRST_CHAPTER)
    await openNotesTab(page)
    await expect(player(page).getByRole('tabpanel').locator('.note__text')).toHaveCount(2)

    // Cancel while playing: playback goes on.
    await dockNote(page).click()
    await composer(page).getByRole('textbox', { name: 'Текст нотатки' }).fill('Не буде збережено')
    await composer(page).getByRole('button', { name: 'Скасувати' }).click()
    await expect(composer(page)).toBeHidden()
    await expect.poll(() => paused(page)).toBe(false)
    await expect(dockNote(page)).toBeFocused()

    // Escape closes the sheet and nothing else: the view stays open.
    await dockNote(page).click()
    await page.keyboard.press('Escape')
    await expect(composer(page)).toBeHidden()
    await expect(dockNote(page)).toBeFocused()
    await expect(
      player(page).getByRole('button', { name: 'Розгорнути програвач' }),
    ).toHaveAttribute('aria-expanded', 'true')

    // Paused before the sheet: paused after it.
    await page.evaluate(() => document.querySelector('audio')!.pause())
    await expect.poll(() => paused(page)).toBe(true)
    await dockNote(page).click()
    await expect(composer(page).getByText('Поки ви пишете, книжка стоїть на паузі.')).toBeHidden()
    await composer(page).getByRole('button', { name: 'Закрити', exact: true }).click()
    await expect(composer(page)).toBeHidden()
    await page.waitForTimeout(500)
    expect(await paused(page)).toBe(true)

    await expect(player(page).getByRole('tabpanel').locator('.note__text')).toHaveCount(2)
  })

  test('the field counts what is left only when fewer than 200 remain', async ({ page }) => {
    await listenAndExpand(page, FIRST_CHAPTER)
    await dockNote(page).click()

    const sheet = composer(page)
    const field = sheet.getByRole('textbox', { name: 'Текст нотатки' })

    await field.fill('а'.repeat(1800))
    await expect(sheet.getByText(/Залишилося символів/)).toBeHidden()

    await field.fill('а'.repeat(1801))
    await expect(sheet.getByText('Залишилося символів: 199.')).toBeVisible()

    // The field takes no more than 2000.
    await field.fill('а'.repeat(2100))
    await expect(field).toHaveValue('а'.repeat(2000))
    await expect(sheet.getByText('Залишилося символів: 0.')).toBeVisible()

    await sheet.getByRole('button', { name: 'Скасувати' }).click()
  })

  test('the tabs: «Розділи» first, arrows move between them, and the notes read in book order', async ({
    page,
  }) => {
    await listenAndExpand(page, FIRST_CHAPTER)

    const tablist = player(page).getByRole('tablist', { name: 'Розділи, нотатки та історія' })
    const chapters = tablist.getByRole('tab', { name: 'Розділи' })
    const notes = tablist.getByRole('tab', { name: 'Нотатки 2' })

    await expect(chapters).toHaveAttribute('aria-selected', 'true')
    await expect(notes).toHaveAttribute('aria-selected', 'false')
    await expect(player(page).getByRole('button', { name: 'Вступ', exact: true })).toBeVisible()

    // One tab in the tab order, and the arrows move and select.
    await expect(chapters).toHaveAttribute('tabindex', '0')
    await expect(notes).toHaveAttribute('tabindex', '-1')
    await chapters.focus()
    await page.keyboard.press('ArrowRight')
    await expect(notes).toBeFocused()
    await expect(notes).toHaveAttribute('aria-selected', 'true')

    const panel = player(page).getByRole('tabpanel', { name: /^Нотатки/ })

    await expect(panel).toBeVisible()

    // Book order: the earlier chapter first, though it was written last.
    expect(await texts(panel)).toEqual([
      'Вступ: головна теза.',
      'Друга глава: перечитати про дисципліну.',
    ])
    await expect(panel.getByRole('button', { name: /^Слухати з \d+:\d{2}, Вступ$/ })).toBeVisible()
    await expect(
      panel.getByRole('button', { name: new RegExp(`^Слухати з \\d+:\\d{2}, ${SECOND_CHAPTER}$`) }),
    ).toBeVisible()

    await page.keyboard.press('Home')
    await expect(chapters).toBeFocused()
    await expect(chapters).toHaveAttribute('aria-selected', 'true')
    // The history tab is the last of three, so End goes past the notes.
    await page.keyboard.press('End')
    await expect(tablist.getByRole('tab', { name: 'Історія' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  test('reloading keeps the notes, and the book page lists them under «Мої нотатки»', async ({
    page,
  }) => {
    await openBook(page)

    const section = page.getByRole('region', { name: 'Мої нотатки' })

    await expect(section.getByRole('heading', { level: 2, name: 'Мої нотатки' })).toBeVisible()
    expect(await texts(section)).toEqual([
      'Вступ: головна теза.',
      'Друга глава: перечитати про дисципліну.',
    ])
    await expect(section.getByText(/^2$/)).toBeVisible()
    await expect(
      section.getByText('Нову нотатку можна додати з програвача', { exact: false }),
    ).toBeVisible()

    // After «Деталі», in the same column.
    const details = page.getByRole('complementary', { name: 'Деталі' })
    const after = await Promise.all([details.boundingBox(), section.boundingBox()])

    expect(after[1]!.y).toBeGreaterThan(after[0]!.y + after[0]!.height - 1)
  })

  test('pressing a note’s moment plays the book from there', async ({ page }) => {
    await openBook(page)

    const section = page.getByRole('region', { name: 'Мої нотатки' })

    await section
      .getByRole('button', { name: new RegExp(`^Слухати з \\d+:\\d{2}, ${SECOND_CHAPTER}$`) })
      .click()

    await expect(player(page)).toContainText(SECOND_CHAPTER)
    await expect.poll(() => paused(page), { timeout: 10_000 }).toBe(false)
    // The note was written at 3 seconds: the chapter starts there, not at 0.
    await expect
      .poll(() => page.evaluate(() => document.querySelector('audio')!.currentTime), {
        timeout: 10_000,
      })
      .toBeGreaterThanOrEqual(3)
  })

  test('a note is changed in place, a refusal is in words, and focus goes back to «Змінити»', async ({
    page,
  }) => {
    await openBook(page)

    const section = page.getByRole('region', { name: 'Мої нотатки' })
    const edit = section.getByRole('button', { name: /^Змінити нотатку на \d+:\d{2}$/ }).first()

    await edit.click()

    const field = section.getByRole('textbox', { name: 'Текст нотатки' })

    await expect(field).toBeFocused()
    await expect(field).toHaveValue('Вступ: головна теза.')

    await field.fill('')
    await section.getByRole('button', { name: 'Зберегти', exact: true }).click()
    await expect(section.getByRole('alert').first()).toHaveText(/Напишіть кілька слів/)
    await expect(field).toBeFocused()

    await field.fill('Вступ: головна теза, змінена.')
    await section.getByRole('button', { name: 'Зберегти', exact: true }).click()

    await expect(field).toBeHidden()
    await expect(announcements(page)).toHaveText('Нотатку змінено')
    await expect(edit).toBeFocused()
    expect(await texts(section)).toEqual([
      'Вступ: головна теза, змінена.',
      'Друга глава: перечитати про дисципліну.',
    ])

    // Cancelling keeps the text.
    await edit.click()
    await field.fill('Передумав')
    await section.getByRole('button', { name: 'Скасувати' }).click()
    await expect(edit).toBeFocused()
    expect((await texts(section))[0]).toBe('Вступ: головна теза, змінена.')
  })

  test('deleting asks once in place, «Скасувати» has focus, and confirming removes the note', async ({
    page,
  }) => {
    await listenAndExpand(page, FIRST_CHAPTER)
    await openNotesTab(page)

    const panel = player(page).getByRole('tabpanel', { name: /^Нотатки/ })
    const remove = panel.getByRole('button', { name: /^Видалити нотатку на \d+:\d{2}$/ }).first()

    await remove.click()
    await expect(panel.getByText('Видалити нотатку?', { exact: true })).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Скасувати' })).toBeFocused()

    // Asked once, and refused: nothing is gone.
    await panel.getByRole('button', { name: 'Скасувати' }).click()
    await expect(panel.getByText('Видалити нотатку?', { exact: true })).toBeHidden()
    await expect(remove).toBeFocused()
    expect(await texts(panel)).toHaveLength(2)

    await remove.click()
    await panel.getByRole('button', { name: 'Видалити', exact: true }).click()

    await expect(announcements(page)).toHaveText('Нотатку видалено')
    expect(await texts(panel)).toEqual(['Друга глава: перечитати про дисципліну.'])
    await expect(player(page).getByRole('tab', { name: 'Нотатки 1' })).toBeVisible()
    // Focus went to the note that is left, not to nowhere.
    await expect(panel.getByRole('button', { name: /^Слухати з/ })).toBeFocused()

    // And it is gone for good.
    await page.reload()
    await openBook(page)
    // Drawn once the read has landed.
    await expect(page.getByRole('region', { name: 'Мої нотатки' })).toBeVisible()
    expect(await texts(page.getByRole('region', { name: 'Мої нотатки' }))).toEqual([
      'Друга глава: перечитати про дисципліну.',
    ])
  })

  test('axe: the composer, the notes tab and the book page have no serious violations', async ({
    page,
  }) => {
    await openBook(page)
    expect(await seriousViolations(page), 'the book page').toEqual([])

    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${FIRST_CHAPTER}` })
      .click()
    await expect.poll(() => paused(page), { timeout: 10_000 }).toBe(false)
    await expand(page)

    await openNotesTab(page)
    expect(await seriousViolations(page), 'the notes tab').toEqual([])

    await dockNote(page).click()
    await expect(composer(page)).toBeVisible()
    await composer(page).getByRole('textbox', { name: 'Текст нотатки' }).fill('Для перевірки')
    expect(await seriousViolations(page), 'the composer').toEqual([])

    const incomplete = await new AxeBuilder({ page }).include('.sheet').analyze()

    expect(
      incomplete.incomplete
        .filter((result) => result.id === 'color-contrast')
        .flatMap((result) => result.nodes.map((node) => node.html.slice(0, 100))),
    ).toEqual([])
  })

  for (const width of [320, 390]) {
    test(`at ${width} pixels the dock holds six items in two rows of three, and the composer rises from the bottom`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      await listenAndExpand(page, FIRST_CHAPTER)

      const row = await page
        .locator('.player-dock .dock-item')
        .evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)))

      // 015 clarification 1: below 40em the row is two rows of three.
      expect(row).toHaveLength(6)
      expect(new Set(row).size, 'two rows').toBe(2)

      await dockNote(page).click()

      const sheet = await composer(page).boundingBox()

      expect(sheet!.y + sheet!.height).toBeCloseTo(844, 0)
      await expect(composer(page).getByRole('button', { name: 'Зберегти нотатку' })).toBeVisible()
      await composer(page).getByRole('button', { name: 'Скасувати' }).click()
    })
  }

  test('a session that ends while the composer is open keeps the sheet and the text, and says so', async ({
    page,
  }) => {
    await listenAndExpand(page, FIRST_CHAPTER)
    await dockNote(page).click()

    const sheet = composer(page)
    const field = sheet.getByRole('textbox', { name: 'Текст нотатки' })

    await field.fill('Не губити, що вже написано')
    await endSessionUnderPage(page)
    await sheet.getByRole('button', { name: 'Зберегти нотатку' }).click()

    // 013: the message with its two ways forward, and focus on it (US4).
    await expect(sheet.getByRole('alert')).toHaveText(/Сеанс завершився, тож нотатку не збережено/)
    // The page has learned the session is gone, and the sheet is still here.
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeAttached()
    await expect(sheet).toBeVisible()
    await expect(field).toHaveValue('Не губити, що вже написано')
    await expect(sheet.getByRole('alert')).toBeFocused()

    // Closing it is the person's, and then nothing of notes is offered any more.
    await sheet.getByRole('button', { name: 'Скасувати' }).click()
    await expect(sheet).toBeHidden()
    await expect(dockNote(page)).toHaveCount(0)
    await expect(player(page).getByRole('tab')).toHaveCount(0)
    // Focus did not fall to the page: the item it came from is gone, so it is on the view's toggle.
    await expect(player(page).getByRole('button', { name: 'Розгорнути програвач' })).toBeFocused()
  })

  test('a session that ends while a note is edited keeps the edit and its text, on the page', async ({
    page,
  }) => {
    await openBook(page)

    const section = page.getByRole('region', { name: 'Мої нотатки' })

    await section
      .getByRole('button', { name: /^Змінити нотатку на \d+:\d{2}$/ })
      .first()
      .click()

    const field = section.getByRole('textbox', { name: 'Текст нотатки' })

    await field.fill('Не губити правку')
    await endSessionUnderPage(page)
    await section.getByRole('button', { name: 'Зберегти', exact: true }).click()

    await expect(section.getByRole('alert').first()).toHaveText(
      /Сеанс завершився, тож нотатку не збережено/,
    )
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeAttached()
    await expect(section).toBeVisible()
    await expect(field).toHaveValue('Не губити правку')
    await expect(section.getByRole('alert').first()).toBeFocused()

    await section.getByRole('button', { name: 'Скасувати' }).click()
    await expect(page.getByRole('region', { name: 'Мої нотатки' })).toHaveCount(0)
    await expect(page.locator('#main')).toBeFocused()
  })

  test('the same in the notes tab: the tabs stay until the edit is closed, then focus is on the panel', async ({
    page,
  }) => {
    await listenAndExpand(page, FIRST_CHAPTER)
    await openNotesTab(page)

    const panel = player(page).getByRole('tabpanel', { name: /^Нотатки/ })

    await panel
      .getByRole('button', { name: /^Змінити нотатку на \d+:\d{2}$/ })
      .first()
      .click()

    const field = panel.getByRole('textbox', { name: 'Текст нотатки' })

    await field.fill('Не губити правку в вкладці')
    await endSessionUnderPage(page)
    await panel.getByRole('button', { name: 'Зберегти', exact: true }).click()

    await expect(panel.getByRole('alert').first()).toHaveText(
      /Сеанс завершився, тож нотатку не збережено/,
    )
    await expect(field).toHaveValue('Не губити правку в вкладці')
    await expect(panel.getByRole('alert').first()).toBeFocused()

    await panel.getByRole('button', { name: 'Скасувати' }).click()
    await expect(player(page).getByRole('tab')).toHaveCount(0)
    await expect(player(page).locator('.player__chapters')).toBeFocused()
  })

  test('a sheet that goes with the expanded view gives playback back, once', async ({ page }) => {
    // Back to the address the view was opened from collapses it, and the sheet
    // with it, with no handler of the sheet's own running.
    await openBook(page)
    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${FIRST_CHAPTER}` })
      .click()
    await expect.poll(() => paused(page), { timeout: 10_000 }).toBe(false)
    // The chapter's play control opened the full player (014 FR-006); the page
    // behind it is inert, so it is folded before the page is used.
    await collapsePlayer(page)

    await page.getByRole('banner').getByRole('link', { name: 'Каталог' }).click()
    await expect(page).toHaveURL(/\/books$/)
    await page
      .getByRole('main')
      .getByRole('link', { name: /Стратегія і тактика лідерства/ })
      .first()
      .click()
    await expect(page).toHaveURL(new RegExp(`${BOOK_PATH}$`))
    await expand(page)

    await dockNote(page).click()
    await expect(composer(page)).toBeVisible()
    await expect.poll(() => paused(page)).toBe(true)

    await page.goBack()

    await expect(page).toHaveURL(/\/books$/)
    await expect(composer(page)).toHaveCount(0)
    await expect.poll(() => paused(page), { timeout: 10_000 }).toBe(false)
  })

  test('a save that lands after «Скасувати» does not close the sheet opened since', async ({
    page,
  }) => {
    await listenAndExpand(page, FIRST_CHAPTER)

    // The first save is slow; everything else is as fast as it is.
    await page.route(
      `**/api/account/notes/${BOOK}`,
      async (route) => {
        if (route.request().method() === 'POST') {
          await new Promise((resolve) => setTimeout(resolve, 1200))
        }

        await route.continue()
      },
      { times: 1 },
    )

    await dockNote(page).click()
    await composer(page).getByRole('textbox', { name: 'Текст нотатки' }).fill('Повільна нотатка')
    await composer(page).getByRole('button', { name: 'Зберегти нотатку' }).click()
    await composer(page).getByRole('button', { name: 'Скасувати' }).click()
    await expect(composer(page)).toBeHidden()

    await dockNote(page).click()
    await expect(composer(page)).toBeVisible()
    await composer(page).getByRole('textbox', { name: 'Текст нотатки' }).fill('Друга спроба')

    // The first answer arrives while the second sheet is open.
    await expect(announcements(page)).toHaveText('Нотатку збережено', { timeout: 5_000 })
    await expect(composer(page)).toBeVisible()
    await expect(composer(page).getByRole('textbox', { name: 'Текст нотатки' })).toHaveValue(
      'Друга спроба',
    )

    await composer(page).getByRole('button', { name: 'Скасувати' }).click()

    // Remove what this test wrote, so the notes the other tests read are as they were.
    await removeNoteByText(page, 'Повільна нотатка')
  })

  test('an edit of a note deleted elsewhere says so politely and moves focus off it', async ({
    page,
    context,
  }) => {
    await createNoteThroughApi(context, 'Тимчасова нотатка')
    await openBook(page)

    const section = page.getByRole('region', { name: 'Мої нотатки' })
    const note = section.locator('.note', { hasText: 'Тимчасова нотатка' })

    await note.getByRole('button', { name: /^Змінити нотатку на/ }).click()
    await note.getByRole('textbox', { name: 'Текст нотатки' }).fill('Тимчасова нотатка, змінена')

    await removeNoteByText(page, 'Тимчасова нотатка', context)
    await note.getByRole('button', { name: 'Зберегти', exact: true }).click()

    await expect(announcements(page)).toHaveText('Цієї нотатки вже немає.')
    await expect(note).toHaveCount(0)
    await expect(section.locator(':focus')).toHaveCount(1)
  })

  test('the note’s own text carries no language, and the chapter title carries the book’s', async ({
    page,
  }) => {
    await openBook(page)

    const section = page.getByRole('region', { name: 'Мої нотатки' })

    await expect(section.locator('.note__text').first()).not.toHaveAttribute('lang', /.*/)
    await expect(section.locator('.note__where').first()).toHaveAttribute('lang', 'uk')
  })
})

test.describe('notes, a second account', () => {
  test.use({ storageState: OTHER_STATE })

  test('sees none of the first account’s notes, and writes its own from the empty tab', async ({
    page,
  }) => {
    // Needs the first account's file to have run: its notes are what is absent here.
    await openBook(page)
    await expect(page.getByRole('region', { name: 'Мої нотатки' })).toHaveCount(0)

    await page
      .getByRole('main')
      .getByRole('button', { name: `Слухати розділ ${FIRST_CHAPTER}` })
      .click()
    await expect.poll(() => paused(page), { timeout: 10_000 }).toBe(false)
    await expand(page)

    await expect(notesTab(page)).toHaveAccessibleName('Нотатки')
    await openNotesTab(page)

    const panel = player(page).getByRole('tabpanel', { name: /^Нотатки/ })

    await expect(
      panel.getByText(
        "Запишіть думку, цитату чи завдання. Нотатка запам'ятає хвилину, і звідти можна буде слухати знову.",
      ),
    ).toBeVisible()
    expect(await texts(panel)).toEqual([])
    expect(await seriousViolations(page), 'the empty notes tab').toEqual([])

    const add = panel.getByRole('button', { name: 'Записати нотатку' })

    await add.click()
    await composer(page).getByRole('textbox', { name: 'Текст нотатки' }).fill('Моя нотатка')
    await composer(page).getByRole('button', { name: 'Зберегти нотатку' }).click()
    await expect(composer(page)).toBeHidden()

    // The empty state gives way to the list, the count appears, and focus is
    // on the button that took its place.
    expect(await texts(panel)).toEqual(['Моя нотатка'])
    await expect(player(page).getByRole('tab', { name: 'Нотатки 1' })).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Записати нотатку' })).toBeFocused()

    // And the page behind shows it too, now that there is one.
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.getByRole('region', { name: 'Мої нотатки' })).toBeVisible()
    expect(await texts(page.getByRole('region', { name: 'Мої нотатки' }))).toEqual(['Моя нотатка'])
  })
})

test.describe('notes, signed out', () => {
  test('the book page and the API show a visitor nothing of notes', async ({ page }) => {
    await page.goto(BOOK_PATH)
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeAttached()

    await expect(page.getByRole('region', { name: 'Мої нотатки' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: /нотат/i })).toHaveCount(0)

    const answer = await page.request.get(`/api/account/notes/${BOOK}`)

    expect(answer.status()).toBe(401)
    expect(answer.headers()['cache-control']).toContain('no-store')
  })
})
