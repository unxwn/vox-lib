import { expect, test, type Page } from '@playwright/test'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * The site as the production host serves it: a content policy on every
 * document, route data answered as files, redirects from the shared table.
 *
 * It runs against any origin and is meaningful against the production host
 * (`VOXLIB_WEB_ORIGIN=http://localhost:5090`, or the live site). Against the
 * development server it passes for the wrong reason, because the development
 * server sends no content policy; that is what the production run is for
 * (SC-009, research R8).
 *
 * The content policy allows inline scripts and pins every origin. A violation
 * here is a screen that would break for everyone on the live site, screen
 * reader users included, and no other spec would notice because none of them
 * listens for it.
 */

/** Everything the page reports as wrong, from the moment of the call. */
async function watchForProblems(page: Page) {
  const problems: string[] = []

  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const found = window as unknown as { __violations?: string[] }

      ;(found.__violations ??= []).push(`${event.violatedDirective}: ${event.blockedURI}`)
    })
  })

  // A failed load is judged by the response rather than by the console line,
  // which names no address. The API is left out: «no saved place» and «not
  // saved» are answers of 404 by design, and the browser logs every one.
  page.on('response', (response) => {
    if (response.status() >= 400 && !new URL(response.url()).pathname.startsWith('/api/')) {
      problems.push(`response: ${response.status()} ${response.url()}`)
    }
  })

  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
      problems.push(`console: ${message.text()}`)
    }
  })
  page.on('pageerror', (error) => problems.push(`script: ${error.message}`))

  return async () => {
    const violations = await page.evaluate(
      () => (window as unknown as { __violations?: string[] }).__violations ?? [],
    )

    return [...problems, ...violations.map((violation) => `policy: ${violation}`)]
  }
}

test.describe('the production host', () => {
  test('the pages render under the content policy, with nothing blocked and nothing logged', async ({
    page,
  }) => {
    const problems = await watchForProblems(page)

    for (const path of ['/', '/books', `/books/${BOOK}`, '/sign-in', '/register']) {
      await page.goto(path)
      await waitForHydration(page)
      await expect(page.getByRole('heading', { level: 1 }), path).toBeVisible()
    }

    expect(await problems()).toEqual([])
  })

  test('a click inside the site fetches the next screen as route data', async ({ page }) => {
    const problems = await watchForProblems(page)

    await page.goto('/books')
    await waitForHydration(page)

    // The book's page is a generated one with a loader, so reaching it from
    // inside the site asks the host for <path>.data, which has to be a file
    // with a content type rather than an unknown extension refused.
    const data = page.waitForResponse((response) =>
      new URL(response.url()).pathname.endsWith('.data'),
    )

    await page
      .getByRole('main')
      .getByRole('link', { name: /Стратегія і тактика лідерства/ })
      .first()
      .click()

    const response = await data

    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toContain('text/x-script')
    await expect(page).toHaveURL(new RegExp(`/books/${BOOK}$`))
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await problems()).toEqual([])
  })

  test('the old catalogue address ends at the new one', async ({ page }) => {
    await page.goto('/page/2')

    expect(new URL(page.url()).pathname).toBe('/books/page/2')
  })

  test('a signed-in listener starts the recorded book under the content policy', async ({
    page,
  }) => {
    const problems = await watchForProblems(page)

    await signIn(page)
    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)

    await page.getByRole('main').locator('.listen__button').click()

    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const element = document.querySelector('audio')

            return element !== null && !element.paused && element.currentTime > 0
          }),
        { timeout: 15_000 },
      )
      .toBe(true)

    expect(await problems()).toEqual([])
  })
})
