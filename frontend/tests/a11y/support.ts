import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Waits until the router has taken over the document.
 *
 * Until it has, a link is an ordinary link and following it reloads the page,
 * which is the correct fallback but is not the behaviour the focus requirements
 * describe. Clicking too early therefore tests the wrong thing, and does so
 * intermittently: it only happens when the machine is busy enough for the click
 * to beat hydration. The router publishes its instance on the window when it
 * hydrates, so that is the signal to wait for.
 */
export async function waitForHydration(page: Page) {
  await page.waitForFunction(() => {
    const router = (
      window as unknown as {
        __reactRouterDataRouter?: { state?: { initialized?: boolean } }
      }
    ).__reactRouterDataRouter

    return router?.state?.initialized === true
  })
}

/**
 * Checks a button in a book page's listening area: it shows `text`, and its
 * accessible name is that text word for word, then the book's title in «», so
 * it begins with what is seen and says which book it acts on
 * (contracts/player.md section 1, WCAG 2.5.3).
 */
export async function expectListenName(button: Locator, text: string, bookTitle: string) {
  await expect(button).toHaveText(text)
  await expect(button).toHaveAccessibleName(`${text} «${bookTitle}»`)
}

/**
 * Ends the session under a page that is already open: every account call but
 * the antiforgery token is answered 401 from here on.
 *
 * Not by clearing the cookie, which is what a real expiry looks like but races:
 * any authenticated response still in flight (the notes read, a position save)
 * renews the session cookie as it lands and puts it back.
 */
export async function endSessionUnderPage(page: Page) {
  await page.route(/\/api\/account\/(?!antiforgery-token)/, (route) =>
    route.fulfill({
      status: 401,
      contentType: 'application/problem+json',
      body: JSON.stringify({ title: 'Сеанс завершився', status: 401 }),
    }),
  )
}
