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

const PLAYER_TOGGLE = 'Розгорнути програвач'
const REGION = 'section[aria-label="Програвач"]'

/**
 * The view's top left «Згорнути»: it exists only while the view is open (018
 * FR-002). Three controls carry the name now (round 2, T054: the pill beside the
 * volume and the ghost at the corner as well), so this one is picked by its class.
 */
export function collapseButton(page: Page): Locator {
  return page
    .getByRole('region', { name: 'Програвач' })
    .locator('button.player__collapse')
    .and(page.getByRole('button', { name: 'Згорнути програвач', exact: true }))
}

/**
 * Whether the full player view is open. Read from the region, never from the
 * bar's toggle: the bar, toggle included, is `display: none` while the view is
 * open (018 FR-001), so it can neither be read nor pressed then.
 */
export async function isExpanded(page: Page): Promise<boolean> {
  return (await page.locator(REGION).getAttribute('data-expanded')) !== null
}

/**
 * Makes the full player view open. A book page's start controls open it
 * themselves (014 FR-006), so a spec that starts playback from there and then
 * wants the view must not press the toggle again; this presses it only when
 * the region says the view is closed.
 */
export async function expandPlayer(page: Page) {
  if (!(await isExpanded(page))) {
    await page
      .getByRole('region', { name: 'Програвач' })
      .getByRole('button', { name: PLAYER_TOGGLE, exact: true })
      .click()
  }

  await expect(collapseButton(page)).toBeVisible()
}

/**
 * Folds the full player into the bar: Escape inside it, then waits for the
 * bar's toggle to be back and the view's exit to end. Focus is put on «Згорнути програвач» first when it
 * is not already in the player, because the key is handled by the player's own
 * region. Does nothing when the view is already closed.
 */
export async function collapsePlayer(page: Page) {
  if (!(await isExpanded(page))) {
    return
  }

  const inside = await page.evaluate(
    (selector) => document.activeElement?.closest(selector) != null,
    REGION,
  )

  if (!inside) {
    await collapseButton(page).focus()
  }

  await page.keyboard.press('Escape')

  await expect(
    page
      .getByRole('region', { name: 'Програвач' })
      .getByRole('button', { name: PLAYER_TOGGLE, exact: true }),
  ).toHaveAttribute('aria-expanded', 'false')
  // With motion on the view is still drawn, inert, for its exit (019): it is gone when its content is.
  await expect(page.locator(`${REGION} .player__view .player__layout`)).toHaveCount(0)
}

/**
 * What a screen reader hears of a text built from `Separated` and the history's
 * arrow: the text with every `aria-hidden` part taken out (the dot and the
 * arrow), so a spec compares words and not a drawn separator. Whitespace is
 * collapsed, because the visually hidden commas and « до » carry their own spaces.
 */
export async function heardText(locator: Locator): Promise<string> {
  return (await heardTexts(locator))[0] ?? ''
}

/** `heardText` of every match, read in one go, so a list that changes between reads cannot skew them. */
export async function heardTexts(locator: Locator): Promise<string[]> {
  return locator.evaluateAll((elements) =>
    elements.map((element) => {
      const copy = element.cloneNode(true) as HTMLElement

      copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove())

      return (copy.textContent ?? '').replace(/\s+/g, ' ').trim()
    }),
  )
}

/**
 * True when the suite runs against the built site (`pnpm test:a11y:built`), whose
 * pages and catalogue are fixed at build time, rather than against the dev server.
 */
export const onBuiltSite = process.env.VOXLIB_BUILT === '1'

/** A client-side navigation, as a followed link makes it: the page and the player stay. */
export async function navigateInSite(page: Page, to: string) {
  await page.evaluate(
    (address) =>
      (
        window as unknown as { __reactRouterDataRouter: { navigate: (to: string) => void } }
      ).__reactRouterDataRouter.navigate(address),
    to,
  )
}
