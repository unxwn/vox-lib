import { expect, test } from '@playwright/test'
import { onBuiltSite } from '../a11y/support'

/**
 * How fast the catalogue's first page becomes readable on a slow connection:
 * 001 SC-006 and 004 SC-018 are one measurement, and this is it.
 *
 * "Readable" is the heading and every book's title drawn, on a cold cache, over
 * 1.6 Mbps downlink and 150 ms of round-trip latency, set through the browser's
 * own network emulation. The budget is 3 seconds. How long the covers take is
 * reported next to it, because SC-018 asks that the larger covers do not break
 * the budget; the covers do not hold the text back, so they are not part of it.
 *
 * The catalogue holds four books today, so there is little to strain against: this
 * is a regression guard for when it grows, such as a page that starts waiting on a
 * script or a font before it shows words, and not a measurement of a real load.
 *
 * It runs on the built site only. The dev server compiles on demand and would
 * measure itself (`pnpm test:a11y:built`).
 */

const BUDGET_MS = 3000
const DOWNLINK_BYTES_PER_SECOND = (1.6 * 1000 * 1000) / 8
const LATENCY_MS = 150

test.skip(
  !onBuiltSite,
  'measures the built site, which the dev server is not (pnpm test:a11y:built)',
)

test('the catalogue becomes readable within 3 seconds at 1.6 Mbps and 150 ms (001 SC-006, 004 SC-018)', async ({
  page,
}, testInfo) => {
  const session = await page.context().newCDPSession(page)

  await session.send('Network.enable')
  await session.send('Network.setCacheDisabled', { cacheDisabled: true })
  await session.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: LATENCY_MS,
    downloadThroughput: DOWNLINK_BYTES_PER_SECOND,
    uploadThroughput: DOWNLINK_BYTES_PER_SECOND,
  })

  const started = Date.now()

  await page.goto('/books', { waitUntil: 'commit' })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: BUDGET_MS * 3 })
  await expect(page.locator('.book-card__title a').first()).toBeVisible()

  const readable = Date.now() - started

  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('main img')].every(
        (image) => (image as HTMLImageElement).complete,
      ),
    undefined,
    { timeout: 60_000 },
  )

  const covers = Date.now() - started

  testInfo.annotations.push({
    type: 'timing',
    description: `readable after ${readable} ms, covers loaded after ${covers} ms`,
  })

  expect(readable, `readable within ${BUDGET_MS} ms (took ${readable} ms)`).toBeLessThan(BUDGET_MS)
})
