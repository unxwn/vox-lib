import { expect, test, type Page } from '@playwright/test'
import { expectNoBlockingViolations } from './account-support'
import { BOOK } from './pages'
import { pressSignOut, signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * The ways into the feedback page (007 US4): the search that found nothing, the
 * footer's bug link, and a signed-in person's own address. The wording is the
 * wording of specs/007-feedback-form/contracts/ui.md.
 *
 * Nothing here sends for real except the one test about a stale token, which
 * needs the real antiforgery check; everything else is fulfilled by `page.route`.
 */

const HEADING = 'Напишіть нам'
const SEND = 'Надіслати повідомлення'
const REPLY = 'Адреса для відповіді (необов’язково)'
const OWN_ADDRESS_HINT =
  'Це адреса вашого облікового запису. Можете змінити її або стерти, якщо відповідь не потрібна.'
const OPEN_HINT = 'Залиште адресу, якщо хочете отримати відповідь.'

async function open(page: Page, path: string) {
  await page.goto(path)
  await waitForHydration(page)
  await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeVisible()
}

async function acceptSends(page: Page) {
  const bodies: unknown[] = []

  await page.route('**/api/feedback', async (route) => {
    bodies.push(route.request().postDataJSON())
    await route.fulfill({ status: 202 })
  })

  return bodies
}

test.describe('from a search that found nothing', () => {
  test('one activation opens a book request with the term as the title', async ({ page }) => {
    await page.goto('/search?q=щосьчогонемає')
    await waitForHydration(page)

    await page.getByRole('link', { name: 'Попросіть її додати' }).click()

    await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeFocused()
    await expect(page.getByRole('radio', { name: 'Хочу цю книжку' })).toBeChecked()
    await expect(page.getByLabel('Назва книжки')).toHaveValue('щосьчогонемає')
    await expectNoBlockingViolations(page, 'the book request, prefilled from a search')
  })

  test('the offer is absent when there are results', async ({ page }) => {
    await page.goto('/search?q=Коновалець')
    await expect(page.locator('main').getByRole('status')).toContainText('Знайдено книжок')

    await expect(page.getByRole('link', { name: 'Попросіть її додати' })).toHaveCount(0)
  })
})

test.describe('from the footer', () => {
  test('a bug report names the book page it was opened from', async ({ page }) => {
    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)

    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Повідомити про помилку' })
      .click()

    await expect(page.getByRole('radio', { name: 'Повідомити про помилку' })).toBeChecked()
    await expect(page.getByLabel('Сторінка, де це сталося (необов’язково)')).toHaveValue(
      `/books/${BOOK}`,
    )
    await expectNoBlockingViolations(page, 'the bug report, prefilled from a book page')
  })

  test('the search query is not carried along', async ({ page }) => {
    await page.goto('/search?q=x')
    await waitForHydration(page)

    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: 'Повідомити про помилку' })
      .click()

    await expect(page.getByLabel('Сторінка, де це сталося (необов’язково)')).toHaveValue('/search')
  })

  test('the link on the feedback page itself carries no page, and still switches the kind', async ({
    page,
  }) => {
    await open(page, '/feedback')

    const link = page.getByRole('contentinfo').getByRole('link', { name: 'Повідомити про помилку' })
    await expect(link).toHaveAttribute('href', '/feedback?kind=bug')

    await link.click()

    await expect(page.getByRole('radio', { name: 'Повідомити про помилку' })).toBeChecked()
    await expect(page.getByLabel('Сторінка, де це сталося (необов’язково)')).toHaveValue('')
  })
})

test.describe('a footer link followed while already on the page', () => {
  const FOOTER = (page: Page, name: string) =>
    page.getByRole('contentinfo').getByRole('link', { name })

  test('from the confirmation, each link opens a fresh form with focus on its heading', async ({
    page,
  }) => {
    await acceptSends(page)
    await open(page, '/feedback')
    await page.getByLabel('Ваша ідея чи пропозиція').fill('Повідомлення перед посиланням')
    await page.getByRole('button', { name: SEND }).click()
    await expect(page.getByRole('heading', { level: 1, name: /Дякуємо/ })).toBeVisible()

    await FOOTER(page, 'Повідомити про помилку').click()

    await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeFocused()
    await expect(page.getByRole('radio', { name: 'Повідомити про помилку' })).toBeChecked()

    await page.getByLabel('Що сталося?').fill('Ще одне')
    await page.getByRole('button', { name: SEND }).click()
    await expect(page.getByRole('heading', { level: 1, name: /Дякуємо/ })).toBeVisible()

    await FOOTER(page, 'Написати нам').click()

    await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeFocused()
    await expect(page.getByRole('radio', { name: 'Ідея чи пропозиція' })).toBeChecked()
    await expect(page.getByLabel('Ваша ідея чи пропозиція')).toHaveValue('')
  })

  test('a prefill that changes the kind drops the errors of the kind it replaces', async ({
    page,
  }) => {
    await acceptSends(page)
    await open(page, '/feedback')
    await page.getByRole('button', { name: SEND }).click()
    await expect(page.getByLabel('Ваша ідея чи пропозиція')).toHaveAttribute('aria-invalid', 'true')

    await FOOTER(page, 'Повідомити про помилку').click()

    await expect(page.getByRole('radio', { name: 'Повідомити про помилку' })).toBeChecked()
    await expect(page.getByLabel('Що сталося?')).not.toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByText('Напишіть вашу ідею чи пропозицію.')).toHaveCount(0)
  })
})

test.describe('what the address may ask for', () => {
  test('an unknown kind is ignored', async ({ page }) => {
    await open(page, '/feedback?kind=nonsense')

    await expect(page.getByRole('radio', { name: 'Ідея чи пропозиція' })).toBeChecked()
  })

  test('a page that is not a path on this site is ignored', async ({ page }) => {
    for (const from of ['//evil.example', 'https://evil.example', '/\\evil.example']) {
      await open(page, `/feedback?kind=bug&from=${encodeURIComponent(from)}`)

      await expect(page.getByLabel('Сторінка, де це сталося (необов’язково)')).toHaveValue('')
    }
  })
})

test.describe('signed in', () => {
  test('the reply field holds the account address, and sending uses it', async ({ page }) => {
    test.setTimeout(120_000)
    const bodies = await acceptSends(page)

    const email = await signIn(page)
    await open(page, '/feedback')

    const reply = page.getByLabel(REPLY)
    await expect(reply).toHaveValue(email)
    await expect(page.getByText(OWN_ADDRESS_HINT)).toBeVisible()
    await expectNoBlockingViolations(page, 'the feedback form with the account address')

    await page.getByLabel('Ваша ідея чи пропозиція').fill('Додайте таймер сну')
    await page.getByRole('button', { name: SEND }).click()

    await expect(page.getByRole('heading', { level: 1, name: /Дякуємо/ })).toBeVisible()
    expect(bodies).toEqual([
      { kind: 'idea', message: 'Додайте таймер сну', replyEmail: email, extra: '' },
    ])

    // The form comes back with the address in it again.
    await page.getByRole('button', { name: 'Написати ще одне повідомлення' }).click()
    await expect(page.getByLabel(REPLY)).toHaveValue(email)
  })

  test('a cleared field stays cleared, and the confirmation says no reply is possible', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    const bodies = await acceptSends(page)

    const email = await signIn(page)

    // Hold the session read, so the field is cleared before it resolves.
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route('**/api/account/session', async (route) => {
      await gate
      await route.continue()
    })

    await page.goto('/feedback')
    await waitForHydration(page)

    const reply = page.getByLabel(REPLY)
    await reply.fill(email)
    await reply.fill('')
    release()

    // The session is read by now: the banner shows the signed-in shape.
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
    await expect(reply).toHaveValue('')
    await expect(page.getByText(OPEN_HINT)).toBeVisible()

    await page.getByLabel('Ваша ідея чи пропозиція').fill('Без відповіді')
    await page.getByRole('button', { name: SEND }).click()

    await expect(page.locator('main')).toContainText(
      'Ви не залишили адреси, тож ми не зможемо відповісти',
    )
    expect(bodies).toEqual([{ kind: 'idea', message: 'Без відповіді', extra: '' }])
  })

  test('signing out takes the account address out of a field nobody touched', async ({ page }) => {
    test.setTimeout(120_000)

    const email = await signIn(page)
    await open(page, '/feedback')
    await expect(page.getByLabel(REPLY)).toHaveValue(email)

    await pressSignOut(page)

    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()
    await expect(page.getByLabel(REPLY)).toHaveValue('')
    await expect(page.getByText(OPEN_HINT)).toBeVisible()
  })

  test('signing out leaves an address the person typed over it', async ({ page }) => {
    test.setTimeout(120_000)

    await signIn(page)
    await open(page, '/feedback')

    const typed = 'my-own@example.com'
    await page.getByLabel(REPLY).fill(typed)

    await pressSignOut(page)

    await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()
    await expect(page.getByLabel(REPLY)).toHaveValue(typed)
  })

  test('signing in on another page after the form loaded still sends', async ({ page }) => {
    test.setTimeout(120_000)

    await open(page, '/feedback')

    // The same browser context: one cookie jar, so the token this page holds
    // is now the anonymous one of a different identity (FR-029).
    const other = await page.context().newPage()
    await signIn(other)
    await other.close()

    await page.getByLabel('Ваша ідея чи пропозиція').fill(`Після входу ${Date.now()}`)
    await page.getByRole('button', { name: SEND }).click()

    await expect(page.getByRole('heading', { level: 1, name: /Дякуємо/ })).toBeVisible()
  })
})
