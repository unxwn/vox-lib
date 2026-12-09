import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { goodPassword } from './account-support'
import { BOOK } from './pages'
import { freshSession, signIn } from './session-fixture'
import { endSessionUnderPage, waitForHydration } from './support'

/**
 * 013 US4: a note survives the end of a session. A save that finds the session
 * ended keeps the sheet and its text, says so with two ways forward, and keeps
 * a draft in this tab's `sessionStorage` bound to the account; signing in
 * through «Увійти і зберегти» brings the book page back with the draft
 * restored, and nothing is saved until the person presses save.
 *
 * Two accounts sign in once for the file. The session is "ended" the way
 * `endSessionUnderPage` does it, and the rest of a test signs in again through
 * the real screens.
 */

const STATE = 'test-results/note-drafts-state.json'
const OTHER_STATE = 'test-results/note-drafts-other-state.json'
const BOOK_PATH = `/books/${BOOK}`
const SECOND_CHAPTER = 'Частина 1, розділ 1'
const DRAFTS = 'voxlib.noteDrafts'

const ENDED = 'Сеанс завершився, тож нотатку не збережено. Текст лишився на цьому пристрої.'

let email = ''
let otherEmail = ''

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

function field(page: Page) {
  return composer(page).getByRole('textbox', { name: 'Текст нотатки' })
}

function paused(page: Page) {
  return page.evaluate(() => document.querySelector('audio')?.paused)
}

async function openBook(page: Page) {
  await page.goto(BOOK_PATH)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()
}

/** The note sheet open over chapter 2, with the book paused behind it. */
async function openSheet(page: Page) {
  await openBook(page)
  await page
    .getByRole('main')
    .getByRole('button', { name: `Слухати розділ ${SECOND_CHAPTER}` })
    .click()
  await expect.poll(() => paused(page), { timeout: 10_000 }).toBe(false)

  const toggle = player(page).getByRole('button', { name: 'Розгорнути програвач' })

  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click()
  }

  await dockNote(page).click()
  await expect(composer(page)).toBeVisible()
}

/** Writes `text`, ends the session under the page, and presses save. */
async function failToSave(page: Page, text: string) {
  await field(page).fill(text)
  await endSessionUnderPage(page)
  await composer(page).getByRole('button', { name: 'Зберегти нотатку' }).click()
  await expect(composer(page).getByRole('alert')).toHaveText(ENDED)
}

async function momentOf(page: Page): Promise<string> {
  return (await composer(page).locator('.note-moment .count').textContent())?.trim() ?? ''
}

function storedDrafts(page: Page) {
  return page.evaluate((key) => sessionStorage.getItem(key), DRAFTS)
}

/** From the sign-in page, as the person does it. */
async function signInAs(page: Page, address: string) {
  await expect(page).toHaveURL(/\/sign-in\?returnTo=/)
  await waitForHydration(page)
  await page.getByLabel('Адреса електронної пошти').fill(address)
  await page.getByLabel('Пароль').fill(goodPassword)
  await page.getByRole('button', { name: 'Увійти' }).click()
}

async function antiforgeryHeader(context: BrowserContext) {
  await context.request.get('/api/account/antiforgery-token')
  const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')

  return { 'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? '') }
}

async function createNoteThroughApi(context: BrowserContext, text: string): Promise<string> {
  const response = await context.request.post(`/api/account/notes/${BOOK}`, {
    headers: await antiforgeryHeader(context),
    data: { chapterPosition: 1, offsetSeconds: 7, text },
  })

  expect(response.status()).toBe(201)

  return ((await response.json()) as { id: string }).id
}

async function removeNote(context: BrowserContext, id: string) {
  await context.request.delete(`/api/account/notes/${BOOK}/${id}`, {
    headers: await antiforgeryHeader(context),
  })
}

async function removeNotesByText(context: BrowserContext, text: string) {
  const listed = await context.request.get(`/api/account/notes/${BOOK}`)
  const { items } = (await listed.json()) as { items: { id: string; text: string }[] }

  for (const item of items.filter((found) => found.text === text)) {
    await removeNote(context, item.id)
  }
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async ({ browser }) => {
  for (const [path, which] of [
    [STATE, 'first'],
    [OTHER_STATE, 'second'],
  ] as const) {
    const context = await browser.newContext({ storageState: undefined })
    const address = await signIn(await context.newPage())

    await context.storageState({ path })
    await context.close()

    if (which === 'first') {
      email = address
    } else {
      otherEmail = address
    }
  }
})

test.describe('a note and the end of a session', () => {
  test.use({ storageState: STATE })

  test.beforeEach(async ({ context }) => {
    await freshSession(context, email)
  })

  test('the save says what happened, offers two ways forward, takes focus and keeps the text', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await openSheet(page)

    const before = await momentOf(page)

    await page.evaluate(() => navigator.clipboard.writeText('мій буфер'))
    await failToSave(page, 'Довга нотатка, яку шкода втратити')

    const alert = composer(page).getByRole('alert')

    await expect(alert).toBeFocused()
    await expect(composer(page).getByRole('link', { name: 'Увійти і зберегти' })).toHaveAttribute(
      'href',
      `/sign-in?returnTo=/books/${BOOK}`,
    )
    await expect(composer(page).getByRole('button', { name: 'Скопіювати текст' })).toBeVisible()
    await expect(field(page)).toHaveValue('Довга нотатка, яку шкода втратити')
    expect(await momentOf(page)).toBe(before)

    // Nothing wrote the clipboard on its own (FR-014).
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('мій буфер')
  })

  test('«Скопіювати текст» copies in the press, and says so; a refusal selects the text instead', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await openSheet(page)
    await failToSave(page, 'Текст для буфера')

    await composer(page).getByRole('button', { name: 'Скопіювати текст' }).click()

    await expect(composer(page).getByText('Текст скопійовано')).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Текст для буфера')
  })

  test('a browser that refuses the clipboard is told so, and the field is focused with its text selected', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error('denied'))
    })
    await openSheet(page)
    await failToSave(page, 'Текст, який не скопіюється')

    await composer(page).getByRole('button', { name: 'Скопіювати текст' }).click()

    await expect(
      composer(page).getByText(
        'Браузер не дозволив скопіювати. Текст виділено, скопіюйте його самі.',
      ),
    ).toBeVisible()
    await expect(field(page)).toBeFocused()
    expect(
      await field(page).evaluate((element: HTMLTextAreaElement) =>
        element.value.slice(element.selectionStart, element.selectionEnd),
      ),
    ).toBe('Текст, який не скопіюється')
  })

  test('signing in through «Увійти і зберегти» brings the note back as it was, unsaved', async ({
    page,
  }) => {
    const text = 'Нотатка, що пережила вхід'
    const posts: string[] = []

    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url().includes('/api/account/notes/')) {
        posts.push(request.url())
      }
    })

    await openSheet(page)

    // The moment, changed in the editor, is part of what is kept.
    await composer(page)
      .getByRole('button', { name: /^Змінити момент:/ })
      .click()
    await page
      .getByRole('dialog', { name: 'Момент нотатки' })
      .getByRole('button', { name: '+15 с' })
      .click()
    await page
      .getByRole('dialog', { name: 'Момент нотатки' })
      .getByRole('button', { name: 'Готово' })
      .click()

    const moment = await momentOf(page)

    await failToSave(page, text)
    // The refused attempt was a POST too; what follows must make none until save is pressed.
    posts.length = 0
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await composer(page).getByRole('link', { name: 'Увійти і зберегти' }).click()
    await expect(composer(page)).toBeHidden()

    await signInAs(page, email)
    await expect(page).toHaveURL(new RegExp(`${BOOK_PATH}$`))

    await expect(composer(page)).toBeVisible()
    await expect(field(page)).toHaveValue(text)
    await expect(field(page)).toBeFocused()
    await expect(composer(page).getByText('Нотатку відновлено. Її ще не збережено.')).toBeVisible()
    expect(await momentOf(page)).toBe(moment)
    expect(posts).toEqual([])

    await composer(page).getByRole('button', { name: 'Зберегти нотатку' }).click()
    await expect(composer(page)).toBeHidden()
    expect(posts.length).toBe(1)

    expect(await storedDrafts(page)).toBeNull()
    await removeNotesByText(page.context(), text)
  })

  test('another account signing in sees nothing of the draft, and it is gone', async ({
    browser,
  }) => {
    const text = 'Чужа нотатка, яку не треба показувати'

    // Its own account and context: signing in as somebody else on a session
    // changes that session on the server, and the saved state of the other tests
    // must not be the one it changes.
    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()

    await signIn(page)
    await openSheet(page)
    await failToSave(page, text)
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await composer(page).getByRole('link', { name: 'Увійти і зберегти' }).click()

    await signInAs(page, otherEmail)
    await expect(page).toHaveURL(new RegExp(`${BOOK_PATH}$`))
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeAttached()

    await expect.poll(() => storedDrafts(page)).toBeNull()
    await expect(composer(page)).toHaveCount(0)
    await expect(page.getByText(text)).toHaveCount(0)

    await context.close()
  })

  test('a draft belongs to its tab: a new page of the same browser restores nothing', async ({
    page,
    context,
  }) => {
    await openSheet(page)
    await failToSave(page, 'Нотатка однієї вкладки')
    expect(await storedDrafts(page)).not.toBeNull()
    await page.close()

    const other = await context.newPage()

    await openBook(other)
    await other.waitForTimeout(1000)
    await expect(composer(other)).toHaveCount(0)
    expect(await storedDrafts(other)).toBeNull()
  })

  test('an edit interrupted the same way is opened again on its note', async ({
    page,
    context,
  }) => {
    const id = await createNoteThroughApi(context, 'Нотатка до правки')
    const text = 'Правка, яку шкода втратити'

    await openBook(page)

    const section = page.getByRole('region', { name: 'Мої нотатки' })

    await section
      .getByRole('button', { name: /^Змінити нотатку на \d+:\d{2}$/ })
      .first()
      .click()
    await section.getByRole('textbox', { name: 'Текст нотатки' }).fill(text)
    await endSessionUnderPage(page)
    await section.getByRole('button', { name: 'Зберегти', exact: true }).click()
    await expect(section.getByRole('alert').first()).toHaveText(ENDED)

    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await section.getByRole('link', { name: 'Увійти і зберегти' }).click()
    await signInAs(page, email)

    const restored = page.getByRole('region', { name: 'Мої нотатки' })

    await expect(restored.getByRole('textbox', { name: 'Текст нотатки' })).toHaveValue(text)
    await expect(restored.getByRole('textbox', { name: 'Текст нотатки' })).toBeFocused()
    await expect(restored.getByText('Нотатку відновлено. Її ще не збережено.')).toBeVisible()
    await expect(composer(page)).toHaveCount(0)

    await restored.getByRole('button', { name: 'Скасувати' }).click()
    expect(await storedDrafts(page)).toBeNull()
    await removeNote(context, id)
  })

  test('the draft of an edit whose note has since been deleted opens as a new note, and says why', async ({
    page,
    context,
  }) => {
    const id = await createNoteThroughApi(context, 'Нотатка, яку видалять')
    const text = 'Текст видаленої нотатки'

    await openBook(page)

    const section = page.getByRole('region', { name: 'Мої нотатки' })

    await section
      .getByRole('button', { name: /^Змінити нотатку на \d+:\d{2}$/ })
      .first()
      .click()
    await section.getByRole('textbox', { name: 'Текст нотатки' }).fill(text)
    await endSessionUnderPage(page)
    await section.getByRole('button', { name: 'Зберегти', exact: true }).click()
    await expect(section.getByRole('alert').first()).toHaveText(ENDED)

    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await removeNote(context, id)
    await section.getByRole('link', { name: 'Увійти і зберегти' }).click()
    await signInAs(page, email)

    await expect(composer(page)).toBeVisible()
    await expect(field(page)).toHaveValue(text)
    await expect(
      composer(page).getByText('Цієї нотатки вже немає, тож текст відкрито як нову нотатку.'),
    ).toBeVisible()

    await composer(page).getByRole('button', { name: 'Скасувати' }).click()
  })

  test('«Скасувати» after the failure closes the sheet and removes the draft', async ({ page }) => {
    await openSheet(page)
    await failToSave(page, 'Нотатка, від якої відмовились')
    expect(await storedDrafts(page)).not.toBeNull()

    await composer(page).getByRole('button', { name: 'Скасувати' }).click()

    await expect(composer(page)).toBeHidden()
    expect(await storedDrafts(page)).toBeNull()
  })

  test('the sheet with the message has no axe violations', async ({ page }) => {
    await openSheet(page)
    await failToSave(page, 'Нотатка для перевірки')

    const { violations } = await new AxeBuilder({ page })
      .include('dialog[open]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()

    expect(violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])
  })

  test('the message holds its contrast under increased contrast and keeps a border under forced colours', async ({
    page,
  }) => {
    await page.emulateMedia({ contrast: 'more' })
    await openSheet(page)
    await failToSave(page, 'Нотатка для перевірки контрасту')

    const { violations, incomplete } = await new AxeBuilder({ page })
      .include('.session-ended')
      .withRules(['color-contrast'])
      .analyze()

    expect(violations.map((violation) => `${violation.id}: ${violation.help}`)).toEqual([])
    expect(incomplete.map((result) => result.id)).not.toContain('color-contrast')

    // Axe's contrast rule means nothing under forced colours (CLAUDE.md), so
    // what is checked there is that the message and its buttons are still drawn
    // with a border, which is all that sets them apart once the fills go.
    await page.emulateMedia({ contrast: 'no-preference', forcedColors: 'active' })

    const borders = await page
      .locator('.session-ended')
      .evaluate((message) =>
        [
          message.querySelector('.session-ended__message'),
          ...message.querySelectorAll('.session-ended__actions .sheet__button'),
        ].map((element) => parseFloat(getComputedStyle(element!).borderTopWidth)),
      )

    expect(borders.length).toBeGreaterThan(1)
    expect(borders.every((width) => width > 0)).toBe(true)
  })
})
