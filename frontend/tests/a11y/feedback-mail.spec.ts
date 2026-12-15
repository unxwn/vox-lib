import { expect, test } from '@playwright/test'
import { waitForHydration } from './support'

/**
 * SC-004, end to end: a message sent from the page reaches the owner's mailbox
 * with the right subject, the reply address and the text. Everything else in the
 * feedback specs fulfils the send in the browser; this is the one that does not,
 * and so the only check that the development mail path and the Reply-To header
 * work for real.
 *
 * Each run writes a token of its own into the message, so parallel runs and
 * earlier messages never confuse the search.
 */
const MAILPIT = process.env.VOXLIB_MAILPIT_ORIGIN ?? 'http://localhost:8025'

type Summary = { ID: string; Subject: string; To: { Address: string }[] }

type Message = {
  Subject: string
  To: { Address: string }[]
  ReplyTo: { Address: string }[]
  Text: string
}

test('a book request reaches the mailbox with the visitor as the reply address', async ({
  page,
}) => {
  const token = `feedback-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const reply = `${token}@example.com`

  await page.goto('/feedback')
  await waitForHydration(page)

  await page.getByRole('radio', { name: 'Побажання' }).check()
  await page.getByLabel('Яку книжку ви хочете почути?').fill(`Чорна рада ${token}`)
  await page.getByLabel('Автор (необов’язково)').fill('Пантелеймон Куліш')
  await page.getByLabel('Адреса для відповіді (необов’язково)').fill(reply)
  await page.getByRole('button', { name: 'Надіслати повідомлення' }).click()

  await expect(page.getByRole('heading', { level: 1, name: /Дякуємо/ })).toBeVisible()

  const deadline = Date.now() + 10_000
  let found: Summary | undefined

  while (found === undefined && Date.now() < deadline) {
    const response = await page.request.get(
      `${MAILPIT}/api/v1/search?query=${encodeURIComponent(token)}`,
    )
    const body = (await response.json()) as { messages?: Summary[] }

    found = body.messages?.[0]

    if (found === undefined) {
      await page.waitForTimeout(250)
    }
  }

  expect(found, 'the message reached Mailpit within ten seconds').toBeDefined()

  const message = (await (
    await page.request.get(`${MAILPIT}/api/v1/message/${found!.ID}`)
  ).json()) as Message

  expect(message.Subject).toBe(`AUDIO library · Хочу цю книжку: Чорна рада ${token}`)
  expect(message.To.map((address) => address.Address)).toEqual(['feedback@vox-lib.local'])
  expect(message.ReplyTo.map((address) => address.Address)).toEqual([reply])
  expect(message.Text).toContain(`Назва книжки: Чорна рада ${token}`)
  expect(message.Text).toContain('Автор: Пантелеймон Куліш')
})
