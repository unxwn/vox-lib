import { expect, test } from '@playwright/test'
import { signIn } from './session-fixture'
import { expectNoBlockingViolations, tabOrder } from './account-support'
import { waitForHydration } from './support'

/**
 * User Story 3. Signing in, and being told when it did not work.
 *
 * These use an address that has no account, deliberately: the refusal is the
 * part with the accessibility obligation, because a person who is refused has to
 * learn that they were, and why, without searching the page.
 */
test.describe('signing in', () => {
  test('has no critical or serious accessibility violations', async ({ page }) => {
    await page.goto('/sign-in')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    await expectNoBlockingViolations(page, 'the sign-in screen')
  })

  test('every control is reachable by keyboard with a visible focus indicator', async ({
    page,
  }) => {
    await page.goto('/sign-in')
    await waitForHydration(page)

    // The address takes focus on arrival, so the tab ring starts after it.
    await expect(page.getByLabel('Адреса електронної пошти')).toBeFocused()

    const landed = await tabOrder(page)

    expect(landed.some((element) => element.role === 'inputpassword')).toBe(true)
    expect(landed.some((element) => element.role === 'buttonsubmit')).toBe(true)
    expect(
      landed.filter((element) => element.outline === '0px').map((element) => element.name),
      'SC-003 asks for a visible focus indicator on every focusable control',
    ).toEqual([])
  })

  test('a failed sign-in is announced without the person having to look for it', async ({
    page,
  }) => {
    await page.goto('/sign-in')
    await waitForHydration(page)

    await page.getByLabel('Адреса електронної пошти').fill('nobody-at-all@example.com')
    await page.getByLabel('Пароль', { exact: true }).fill('якийсь-довгий-пароль-2026')
    await page.getByRole('button', { name: 'Увійти' }).click()

    // An alert rather than a status: the person asked to be let in and was not.
    const alert = page.locator('main').getByRole('alert')
    await expect(alert).toBeVisible()
    await expect(alert).toContainText(/не знайдено|забагато/i)
  })

  test('the wording of a refusal says nothing about whether the address is known', async ({
    page,
  }) => {
    await page.goto('/sign-in')
    await waitForHydration(page)

    await page.getByLabel('Адреса електронної пошти').fill('nobody-at-all@example.com')
    await page.getByLabel('Пароль', { exact: true }).fill('якийсь-довгий-пароль-2026')
    await page.getByRole('button', { name: 'Увійти' }).click()

    // FR-005 seen from the interface. The words a person reads must not do what
    // the status code carefully does not.
    const alert = await page.locator('main').getByRole('alert').textContent()

    expect(alert ?? '').not.toMatch(/не існує|немає такого користувача|не зареєстровано/i)
  })

  test('the fields are identified so a password manager fills them', async ({ page }) => {
    await page.goto('/sign-in')

    await expect(page.locator('input[type="email"]')).toHaveAttribute('autocomplete', 'username')
    // current-password, so the manager offers what it has rather than generating.
    await expect(page.locator('input[type="password"]')).toHaveAttribute(
      'autocomplete',
      'current-password',
    )
  })

  test('a way to recover a forgotten password is reachable from here', async ({ page }) => {
    await page.goto('/sign-in')

    await expect(page.getByRole('link', { name: 'Забули пароль?' })).toBeVisible()
  })

  test('the screen is not offered to search engines', async ({ page }) => {
    await page.goto('/sign-in')

    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  })

  test('an anonymous visitor is offered a way in from every page', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)

    const menu = page.getByRole('navigation', { name: 'Обліковий запис' })
    await expect(menu.getByRole('link', { name: 'Увійти' })).toBeVisible()
  })
})

test.describe('what the screen says first (021 FR-012)', () => {
  const INTRO = {
    plain: 'Увійдіть, щоб слухати аудіокниги й продовжувати з того місця, де зупинилися.',
    returnTo: 'Увійдіть, щоб продовжити.',
    expired: 'Сеанс завершився. Увійдіть знову, щоб продовжити.',
  }

  test('the intro follows the reason and the place the person came from', async ({ page }) => {
    await page.goto('/sign-in')
    await expect(page.locator('.account-screen__intro')).toHaveText(INTRO.plain)

    await page.goto('/sign-in?returnTo=/library')
    await expect(page.locator('.account-screen__intro')).toHaveText(INTRO.returnTo)
    await expect(
      page.locator('#main').getByRole('link', { name: 'Створити обліковий запис' }),
    ).toHaveAttribute('href', '/register?returnTo=%2Flibrary')

    await page.goto('/sign-in?returnTo=/library&reason=expired')
    await expect(page.locator('.account-screen__intro')).toHaveText(INTRO.expired)
  })

  test('a failure is one box above the fields, and the password is emptied, the address kept', async ({
    page,
  }) => {
    await page.goto('/sign-in')
    await waitForHydration(page)

    await page.getByLabel('Адреса електронної пошти').fill('nobody-at-all@example.com')
    await page.getByLabel('Пароль', { exact: true }).fill('якийсь-довгий-пароль-2026')
    await page.getByRole('button', { name: 'Увійти', exact: true }).click()

    await expect(page.locator('main .form-message')).toBeVisible()
    await expect(page.getByLabel('Пароль', { exact: true })).toHaveValue('')
    await expect(page.getByLabel('Адреса електронної пошти')).toHaveValue(
      'nobody-at-all@example.com',
    )
  })

  test('somebody who is signed in is told so and can ask for the form', async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    const page = await context.newPage()
    const email = await signIn(page)

    await page.goto('/sign-in')
    await waitForHydration(page)

    await expect(page.getByRole('heading', { level: 1, name: 'Ви вже увійшли' })).toBeVisible()
    await expect(page.locator('main')).toContainText(email)
    await expect(page.getByRole('link', { name: 'Моя бібліотека' }).last()).toHaveAttribute(
      'href',
      '/library',
    )

    await page.getByRole('button', { name: 'Увійти з іншою адресою' }).click()

    await expect(page.getByRole('heading', { level: 1, name: 'Вхід' })).toBeVisible()
    await expect(page.getByLabel('Адреса електронної пошти')).toBeFocused()

    await context.close()
  })
})
