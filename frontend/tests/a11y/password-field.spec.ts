import { expect, test, type Page } from '@playwright/test'
import { waitForHydration } from './support'

/**
 * 021 FR-004 to FR-008: the password field's show control and rule, and the checks a
 * form makes on leaving a field and on submit. No test here signs in, so none of
 * them spends the account rate limit.
 */

const LINK = '/reset-password?account=00000000-0000-0000-0000-000000000001&token=x'

async function open(page: Page, path: string) {
  await page.goto(path)
  await waitForHydration(page)
  // The rule is drawn once the API has stated the policy.
  await expect(page.locator('.password-rule')).toBeVisible()
}

function requests(page: Page) {
  const made: string[] = []

  page.on('request', (request) => {
    if (request.url().includes('/api/account/') && request.method() === 'POST') {
      made.push(request.url())
    }
  })

  return made
}

for (const [name, path, label] of [
  ['registration', '/register', 'Пароль'],
  ['a new password', LINK, 'Новий пароль'],
] as const) {
  test.describe(name, () => {
    test('«Показати пароль» follows the field, shows the text and keeps focus', async ({
      page,
    }) => {
      await open(page, path)

      const field = page.getByLabel(label, { exact: true })
      const reveal = page.getByRole('button', { name: 'Показати пароль' })

      await field.fill('секретна фраза')
      await field.focus()
      await page.keyboard.press('Tab')
      await expect(reveal).toBeFocused()

      await page.keyboard.press('Enter')

      await expect(reveal).toHaveAttribute('aria-pressed', 'true')
      await expect(field).toHaveAttribute('type', 'text')
      await expect(reveal).toBeFocused()

      await page.keyboard.press('Enter')
      await expect(field).toHaveAttribute('type', 'password')
    })

    test('the rule counts what is missing, with the plural, and is met at twelve Cyrillic letters', async ({
      page,
    }) => {
      await open(page, path)

      const rule = page.locator('.password-rule__item').first()
      const field = page.getByLabel(label, { exact: true })

      await expect(rule).toContainText('ще 12 символів')

      await field.fill('12345678')
      await expect(rule).toContainText('ще 4 символи')

      await field.fill('абвгґдежзиіїй'.slice(0, 12))
      await expect(rule).not.toContainText('ще ')
      await expect(rule).toHaveAttribute('data-met', 'true')
    })

    test('the field is described by the error first, then the hint, then the rule', async ({
      page,
    }) => {
      await open(page, path)

      const field = page.getByLabel(label, { exact: true })

      await field.fill('коротко')
      await page.getByRole('button', { name: 'Показати пароль' }).focus()

      const ids = ((await field.getAttribute('aria-describedby')) ?? '').split(' ')
      const kinds = await Promise.all(
        ids.map((id) =>
          page.evaluate((target) => document.getElementById(target)?.className ?? 'missing', id),
        ),
      )

      expect(kinds).toEqual(['field__error', 'field__rule'])
    })

    test('leaving a short password names what is missing, and typing more removes it at once', async ({
      page,
    }) => {
      await open(page, path)

      const field = page.getByLabel(label, { exact: true })

      await field.fill('коротко')
      await page.getByRole('button', { name: 'Показати пароль' }).focus()
      await expect(page.locator('.field__error')).toContainText(
        'Пароль закороткий: потрібно ще 5 символів.',
      )

      await field.fill('достатньо довгий')
      await expect(page.locator('.field__error')).toHaveCount(0)
    })

    test('the password is hidden again after a submit', async ({ page }) => {
      await open(page, path)

      const field = page.getByLabel(label, { exact: true })

      await field.fill('достатньо-довгий-пароль')
      await page.getByRole('button', { name: 'Показати пароль' }).click()
      await expect(field).toHaveAttribute('type', 'text')

      if (name === 'registration') {
        await page.getByLabel('Адреса електронної пошти').fill('someone@example.com')
      }

      await page.locator('form button[type="submit"]').click()
      await expect(field).toHaveAttribute('type', 'password')
    })
  })
}

test('a submit the page refuses hides the password again (FR-005)', async ({ page }) => {
  await open(page, '/register')

  const field = page.getByLabel('Пароль', { exact: true })
  const reveal = page.getByRole('button', { name: 'Показати пароль' })

  await field.fill('достатньо-довгий-пароль')
  await reveal.click()
  await expect(field).toHaveAttribute('type', 'text')

  await page.getByLabel('Адреса електронної пошти').fill('not-an-address')
  await page.locator('form button[type="submit"]').click()

  await expect(page.locator('.field__error').first()).toBeVisible()
  await expect(field).toHaveAttribute('type', 'password')
  await expect(page.getByRole('button', { name: 'Показати пароль' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
})

test('the address is checked on leaving, the reason names the shape, and the next valid one removes it', async ({
  page,
}) => {
  await open(page, '/register')

  const address = page.getByLabel('Адреса електронної пошти')

  await address.fill('a@')
  await page.getByLabel('Пароль', { exact: true }).focus()
  await expect(page.locator('.field__error').first()).toContainText(
    'Перевірте адресу: вона має виглядати як name@example.com.',
  )

  await address.fill('a@b')
  await expect(page.locator('.field__error')).toHaveCount(0)
})

test('a short password is never named on sign-in', async ({ page }) => {
  await page.goto('/sign-in')
  await waitForHydration(page)

  await page.getByLabel('Пароль', { exact: true }).fill('коротко')
  await page.getByLabel('Адреса електронної пошти').focus()

  await expect(page.locator('.field__error')).toHaveCount(0)
})

test('submitting a rejected field sends nothing and focuses the first one', async ({ page }) => {
  await open(page, '/register')

  const made = requests(page)

  await page.getByLabel('Адреса електронної пошти').fill('a@')
  await page.getByLabel('Пароль', { exact: true }).fill('коротко')
  await page.locator('form button[type="submit"]').click()

  await expect(page.getByLabel('Адреса електронної пошти')).toBeFocused()
  await expect(page.locator('.field__error')).toHaveCount(2)

  // Empty fields are said too.
  await page.getByLabel('Адреса електронної пошти').fill('')
  await page.getByLabel('Пароль', { exact: true }).fill('')
  await page.locator('form button[type="submit"]').click()

  await expect(page.locator('.field__error').first()).toContainText(
    'Вкажіть адресу електронної пошти.',
  )
  await expect(page.locator('.field__error').nth(1)).toContainText('Вкажіть пароль.')
  expect(made, 'no request was sent').toEqual([])
})
