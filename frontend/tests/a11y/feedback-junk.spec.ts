import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { waitForHydration } from './support'

/**
 * 007 US2: the hidden field is for scripts and nobody else. A person with a
 * keyboard or a screen reader never meets it, and a script that fills it gets a
 * normal confirmation and nothing reaches the owner (FR-026, FR-037).
 */
const MAILPIT = process.env.VOXLIB_MAILPIT_ORIGIN ?? 'http://localhost:8025'
const SEND = 'Надіслати повідомлення'
const EXTRA = '[name="extra"]'

async function open(page: Page) {
  await page.goto('/feedback')
  await waitForHydration(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Напишіть нам' })).toBeVisible()
}

test('Tab and Shift+Tab through the whole page never focus the hidden field', async ({ page }) => {
  await open(page)

  const stops = async (key: 'Tab' | 'Shift+Tab') => {
    const landed: string[] = []

    for (let step = 0; step < 30; step++) {
      await page.keyboard.press(key)
      landed.push(
        await page.evaluate(() => {
          const active = document.activeElement
          return active === null ? '' : `${active.tagName}[name=${active.getAttribute('name')}]`
        }),
      )
    }

    return landed
  }

  expect(await stops('Tab')).not.toContain('INPUT[name=extra]')
  expect(await stops('Shift+Tab')).not.toContain('INPUT[name=extra]')
})

test('the hidden field is not in the accessibility tree and axe has nothing to say about it', async ({
  page,
}) => {
  await open(page)

  expect(await page.locator('main').ariaSnapshot()).not.toContain('Не заповнюйте це поле')
  await expect(page.getByRole('textbox', { name: 'Не заповнюйте це поле' })).toHaveCount(0)

  const { violations, incomplete } = await new AxeBuilder({ page }).analyze()
  const touching = [...violations, ...incomplete].filter((result) =>
    result.nodes.some((node) => node.target.some((target) => String(target).includes('extra'))),
  )

  expect(touching.map((result) => result.id)).toEqual([])
})

test('the hidden field is off screen and adds no sideways scroll at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await open(page)

  const field = page.locator(EXTRA)
  await expect(field).toHaveCount(1)

  const box = await field.boundingBox()
  expect(box === null || box.x + box.width <= 0, 'off screen to the start').toBe(true)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0)
})

test('a script that fills it sees a normal confirmation and nothing reaches the owner', async ({
  page,
}) => {
  const token = `junk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const sent: unknown[] = []

  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/feedback')) {
      sent.push(request.postDataJSON())
    }
  })

  await open(page)
  await page.getByLabel('Ваша ідея чи пропозиція').fill(`спам ${token}`)
  await page.evaluate((selector) => {
    document.querySelector<HTMLInputElement>(selector)!.value = 'http://spam.example'
  }, EXTRA)
  await page.getByRole('button', { name: SEND }).click()

  await expect(
    page.getByRole('heading', { level: 1, name: 'Дякуємо! Повідомлення надіслано' }),
  ).toBeFocused()
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ extra: 'http://spam.example' })

  // The API had the whole of it, and nothing was mailed.
  await page.waitForTimeout(1000)
  const response = await page.request.get(
    `${MAILPIT}/api/v1/search?query=${encodeURIComponent(token)}`,
  )
  const body = (await response.json()) as { messages?: unknown[] | null }

  expect(body.messages ?? []).toEqual([])
})

test('a refusal for sending too many shows its own words, with focus on the button and the text kept', async ({
  page,
}) => {
  const detail = 'З цієї мережі надіслано забагато повідомлень. Спробуйте ще раз через 42 хв.'

  await page.route('**/api/feedback', (route) =>
    route.fulfill({
      status: 429,
      contentType: 'application/problem+json',
      headers: { 'Retry-After': '2520' },
      body: JSON.stringify({ title: 'Забагато повідомлень', status: 429, detail }),
    }),
  )
  await open(page)

  await page.getByLabel('Ваша ідея чи пропозиція').fill('Додайте таймер сну')
  await page.getByRole('button', { name: SEND }).focus()
  await page.keyboard.press('Enter')

  await expect(page.locator('main').getByRole('alert')).toHaveText(detail)
  await expect(page.getByRole('button', { name: SEND })).toBeFocused()
  await expect(page.getByLabel('Ваша ідея чи пропозиція')).toHaveValue('Додайте таймер сну')
})
