import { expect, test } from '@playwright/test'
import { expectNoBlockingViolations } from './account-support'
import { accountAvatar, pressSignOut, signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * User Story 5. The control that makes a borrowed device safe to hand back.
 *
 * These run against an anonymous visitor, which is the state the account menu is
 * in for anybody who has not signed in. The signed-out announcement itself is
 * covered end to end by the endpoint tests and by the manual pass, because
 * getting a real session here would mean confirming an address from a mailbox
 * inside a browser test.
 */
test.describe('the account menu', () => {
  test('has no critical or serious accessibility violations', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('navigation', { name: 'Обліковий запис' })).toBeVisible()

    await expectNoBlockingViolations(page, 'the account menu')
  })

  test('is a named landmark, so it can be jumped to rather than hunted for', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)

    // The specification raises a shared device as an edge case: a person has to
    // be able to tell whether they are still signed in, and with a screen reader
    // that means a landmark with a name rather than something in a corner.
    const menu = page.getByRole('navigation', { name: 'Обліковий запис' })

    await expect(menu).toBeVisible()
  })

  test('carries a live region so a change of state is announced, not only shown', async ({
    page,
  }) => {
    await page.goto('/')
    await waitForHydration(page)

    const menu = page.getByRole('navigation', { name: 'Обліковий запис' })

    // FR-033. The region is present before it has anything to say: a live region
    // added at the moment it speaks is frequently missed, because the reader has
    // nothing to compare it against.
    await expect(menu.locator('[aria-live="polite"]')).toHaveCount(1)
  })

  test('is reachable by keyboard without hunting through the page', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)

    // Wait for the session to be known. Who is signed in is established after
    // the page loads, by design, so tabbing before it lands measures the empty
    // landmark rather than the menu.
    await expect(page.getByRole('banner').getByRole('link', { name: 'Увійти' })).toBeVisible()

    await page.evaluate(() => document.body.focus())

    /*
      Reached before the content begins, rather than within a fixed number of
      presses. The requirement is that a person can get to the account controls
      without traversing the page, and "before main" states that directly; a
      count states it only by accident, and stops being true the moment the
      banner gains a control — which is exactly what happened when the site
      gained a skip link, a wordmark, three navigation links and a search field.
    */
    const reached: string[] = []

    for (let step = 0; step < 30; step++) {
      await page.keyboard.press('Tab')

      const inMain = await page.evaluate(
        () => document.getElementById('main')?.contains(document.activeElement) ?? false,
      )

      if (inMain) {
        break
      }

      reached.push(await page.evaluate(() => document.activeElement?.textContent?.trim() ?? ''))
    }

    expect(reached, 'the account controls are reached before the content').toContain('Увійти')
  })
})

/**
 * Research R8. The antiforgery token is bound to the identity it was issued to,
 * so a page that signed in still holds the token it was given while anonymous.
 * Signing out from that same page, with no reload in between, is the request
 * that proves the token was replaced.
 */
test('signs out from the page that signed in, without reloading', async ({ page }) => {
  // The fixture signs in through the form and stays on the page it lands on.
  await signIn(page)

  const signOut = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/account/session') && response.request().method() === 'DELETE',
  )

  // Through the avatar's panel, which is where «Вийти» lives since 006.
  await pressSignOut(page)

  expect((await signOut).status(), 'the sign-out request was accepted').toBe(204)
  await expect(page.locator('.session-menu__slot[data-session="anonymous"]')).toBeVisible()
  await expect(page.getByText('Ви вийшли з облікового запису.')).toBeAttached()

  // The avatar and its panel go with the session; the single way in is back.
  await expect(accountAvatar(page)).toHaveCount(0)
  await expect(page.locator('.session-menu__panel')).toHaveCount(0)
  await expect(
    page.getByRole('navigation', { name: 'Обліковий запис' }).getByRole('link', { name: 'Увійти' }),
  ).toBeVisible()
})
