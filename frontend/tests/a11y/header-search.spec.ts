import { expect, test } from '@playwright/test'
import { BOOK, PAGES_IN_SCOPE, SEARCH_TERM } from './pages'
import { waitForHydration } from './support'

/** The result count, told apart from the loading region that shares its role. */
const results = (page: import('@playwright/test').Page) =>
  page.locator('main').getByRole('status').filter({ hasText: 'Знайдено' })

/**
 * Waits until the suggestions have landed, so the example under test is the
 * rotating one rather than the neutral placeholder that stands in before they
 * arrive.
 */
async function awaitExample(field: import('@playwright/test').Locator) {
  await expect(field).toHaveAttribute('placeholder', /^напр\. /, { timeout: 10_000 })
}

/**
 * The search field in the banner, and the example that rotates inside it.
 *
 * A placeholder that changes under a reader is ordinarily a defect, so each of
 * the four rules below is a requirement rather than a refinement, and each is
 * checked here: it freezes on focus and stays frozen, it never starts under
 * reduced motion, it never becomes the field's name, and the field works from
 * everywhere without it.
 */

/** Long enough to cross two of the six-second intervals. */
const PAST_TWO_INTERVALS = 13_000

test.describe('searching from anywhere', () => {
  for (const { name, path, settled } of PAGES_IN_SCOPE) {
    test(`${name} can run a search by keyboard alone`, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator(settled).first()).toBeVisible()
      await waitForHydration(page)

      // SC-007. Never a click: the point is that a search runs with no pointing
      // device involved, and a click here would quietly stop testing it.
      const field = page.getByRole('searchbox', { name: 'Пошук у каталозі' })
      await field.focus()
      await expect(field).toBeFocused()

      await page.keyboard.type(SEARCH_TERM)
      await page.keyboard.press('Enter')

      await expect(page).toHaveURL(/\/search\?q=/)
      await expect(results(page)).toBeVisible()
    })
  }

  test('the result has an address that can be returned to in a fresh session', async ({
    browser,
  }) => {
    const first = await browser.newPage()
    await first.goto('/books')
    await waitForHydration(first)

    const field = first.getByRole('searchbox', { name: 'Пошук у каталозі' })
    await field.focus()
    await first.keyboard.type(SEARCH_TERM)
    await first.keyboard.press('Enter')
    await expect(results(first)).toBeVisible()

    const address = first.url()
    await first.close()

    // SC-007's other half: a brand new context, so nothing is carried over.
    const context = await browser.newContext()
    const second = await context.newPage()
    await second.goto(address)

    await expect(results(second)).toBeVisible()
    await expect(second.getByRole('searchbox', { name: 'Пошук у каталозі' })).toHaveValue(
      SEARCH_TERM,
    )

    await context.close()
  })

  test('exactly one search landmark and one field per page', async ({ page }) => {
    for (const { path } of PAGES_IN_SCOPE) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible()

      // FR-011. The results page used to carry a second form in its body.
      await expect(page.getByRole('search')).toHaveCount(1)
      await expect(page.locator('input[name="q"]')).toHaveCount(1)
    }
  })
})

test.describe('the rotating example', () => {
  test('freezes when the field takes focus, and stays frozen', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const field = page.getByRole('searchbox', { name: 'Пошук у каталозі' })
    await awaitExample(field)

    // SC-008. Focus, then wait past two intervals: nothing may change while
    // somebody is reading or typing in the field.
    await field.focus()
    const frozen = await field.getAttribute('placeholder')

    await page.waitForTimeout(PAST_TWO_INTERVALS)

    expect(await field.getAttribute('placeholder'), 'the example froze on focus').toBe(frozen)
  })

  test('never starts at all under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/books')
    await waitForHydration(page)

    const field = page.getByRole('searchbox', { name: 'Пошук у каталозі' })
    await awaitExample(field)

    // Untouched this time: the field is never focused, so nothing has frozen
    // it. Under reduced motion the interval must not have started at all, so
    // the example it settled on is the one it still shows two intervals later.
    const first = await field.getAttribute('placeholder')
    await page.waitForTimeout(PAST_TWO_INTERVALS)

    expect(await field.getAttribute('placeholder'), 'zero changes under reduced motion').toBe(first)
  })

  test('is never what names the field', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const field = page.getByRole('searchbox', { name: 'Пошук у каталозі' })
    await awaitExample(field)

    // FR-019, and the reason the example is allowed to move at all: the name
    // comes from a label, so it is the same whatever the example reads.
    const before = await field.evaluate((element) => {
      const input = element as HTMLInputElement
      return { name: input.labels?.[0]?.textContent?.trim() ?? '', example: input.placeholder }
    })

    await page.waitForTimeout(PAST_TWO_INTERVALS)

    const after = await field.evaluate((element) => {
      const input = element as HTMLInputElement
      return { name: input.labels?.[0]?.textContent?.trim() ?? '', example: input.placeholder }
    })

    expect(after.name, 'the name did not move').toBe(before.name)
    expect(after.name).not.toBe(after.example)
  })
})

test.describe('the suggestions beneath the field', () => {
  for (const path of ['/search', '/no-such-page-exists']) {
    test(`${path} offers them as keyboard-reachable links`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

      const suggestions = page.locator('.suggestions__list a')

      // SC-009. Links, not buttons and not a listbox: a link can be reached,
      // announced and activated by a keyboard and a screen reader, which the
      // example rotating inside the field cannot. This is the half of the idea
      // that is actually usable.
      await expect(suggestions.first()).toBeVisible()

      const first = suggestions.first()
      await first.focus()
      await expect(first).toBeFocused()

      const term = (await first.textContent())?.trim() ?? ''
      await page.keyboard.press('Enter')

      await expect(page).toHaveURL(/\/search\?q=/)

      // FR-023: activating a suggestion always finds something. It holds only
      // because the term is a published row's own text, copied verbatim.
      await expect(results(page)).toContainText('Знайдено книжок:')
      await expect(page.getByRole('searchbox', { name: 'Пошук у каталозі' })).toHaveValue(term)
    })
  }
})

/**
 * 006 FR-033 and FR-034. The field searches on Enter and nothing else: no submit
 * button, and a magnifier inside the field that is drawn, never announced.
 */
test.describe('the field without a button', () => {
  for (const { name, path, settled } of PAGES_IN_SCOPE) {
    test(`${name} has no submit button in the banner`, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator(settled).first()).toBeVisible()

      const search = page.getByRole('search', { name: 'Пошук по каталогу' })
      await expect(search.getByRole('button')).toHaveCount(0)
      await expect(search.locator('[type="submit"]')).toHaveCount(0)
      await expect(page.getByRole('banner').getByRole('button', { name: 'Шукати' })).toHaveCount(0)
    })
  }

  test('the magnifier is not announced, and the label still names the field', async ({ page }) => {
    await page.goto('/books')

    const search = page.getByRole('search', { name: 'Пошук по каталогу' })
    const field = search.getByRole('searchbox')

    await expect(field).toHaveAccessibleName('Пошук у каталозі')
    await expect(search.locator('svg')).toHaveCount(1)
    await expect(search.locator('svg')).toHaveAttribute('aria-hidden', 'true')
    await expect(search.locator('svg')).toBeVisible()
  })

  test('on a wide screen there is no «Пошук» control to press', async ({ page }) => {
    await page.goto('/books')

    await expect(page.getByRole('searchbox', { name: 'Пошук у каталозі' })).toBeVisible()
    await expect(page.locator('.site-search-toggle')).toBeHidden()
  })
})

/**
 * 006 FR-041 and research R12. On a phone the field folds behind «Пошук», a link
 * to /search that scripts take over.
 */
test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  const toggle = (page: import('@playwright/test').Page) =>
    page.getByRole('banner').getByRole('link', { name: 'Пошук', exact: true })
  const field = (page: import('@playwright/test').Page) =>
    page.getByRole('searchbox', { name: 'Пошук у каталозі' })

  test('«Пошук» shows the field with focus in it, and Escape folds it again', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    await expect(field(page)).toBeHidden()
    await expect(toggle(page)).toBeVisible()
    await expect(toggle(page)).toHaveAttribute('href', '/search')
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')

    // From the keyboard: Enter on the link is what a keyboard user presses.
    await toggle(page).focus()
    await page.keyboard.press('Enter')

    await expect(field(page)).toBeVisible()
    await expect(field(page)).toBeFocused()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
    await expect(page, 'the link did not navigate').toHaveURL(/\/books$/)

    await page.keyboard.press('Escape')

    await expect(field(page)).toBeHidden()
    await expect(toggle(page)).toBeFocused()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  })

  test('leaving the empty field folds it', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    await toggle(page).click()
    await expect(field(page)).toBeFocused()

    await page.keyboard.press('Tab')

    await expect(field(page)).toBeHidden()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  })

  test('a search runs on Enter, and the search page shows the field open', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    await toggle(page).click()
    await page.keyboard.type(SEARCH_TERM)
    await page.keyboard.press('Enter')

    await expect(page).toHaveURL(/\/search\?q=/)
    await expect(results(page)).toBeVisible()
    await expect(field(page)).toBeVisible()
    await expect(field(page)).toHaveValue(SEARCH_TERM)
    await expect(field(page)).toBeFocused()
  })

  test('the field folds again once a result is opened', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    await toggle(page).click()
    await page.keyboard.type(SEARCH_TERM)
    await page.keyboard.press('Enter')
    await expect(results(page)).toBeVisible()

    // The header outlives the navigation, so what was opened on one page must
    // not follow the visitor onto every page after it.
    await page.locator('main .book-card__title a').first().click()
    await expect(page).toHaveURL(/\/books\/[^/]+$/)

    await expect(field(page)).toBeHidden()
    await expect(toggle(page)).toBeVisible()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  })

  test('leaving the empty field for plain text does not scroll the page', async ({ page }) => {
    await page.goto(`/books/${BOOK}`)
    await waitForHydration(page)

    await toggle(page).click()
    await expect(field(page)).toBeFocused()

    // Scrolled away with the field still focused, then a click on text outside
    // anything focusable: focus goes back to «Пошук» without the page moving.
    const footer = page.getByRole('contentinfo').locator('p').first()
    await footer.evaluate((element) => element.scrollIntoView({ block: 'center' }))
    const before = await page.evaluate(() => window.scrollY)
    expect(before, 'the page is scrolled down to begin with').toBeGreaterThan(100)
    const top = (await footer.boundingBox())!.y

    await footer.click()

    await expect(field(page)).toBeHidden()
    await expect(toggle(page)).toBeFocused()

    // 011: the field now opens on a line of its own, so folding it makes the
    // banner shorter and the document's scroll offset can legitimately change
    // by that much. What must not change is where the text the person is
    // reading is on the screen: the browser keeps it there by anchoring, and
    // nothing here may scroll to «Пошук» in the banner instead.
    expect(
      Math.abs((await footer.boundingBox())!.y - top),
      'the text the person clicked did not move on screen',
    ).toBeLessThanOrEqual(1)
  })

  test('«Пошук» leaves a modified click to the browser', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    // Ctrl-click, Shift-click and the like open /search somewhere else, which
    // is the browser's business, so the field is not revealed in place.
    const opened = page.context().waitForEvent('page')
    await toggle(page).click({ modifiers: ['ControlOrMeta'] })
    await (await opened).close()

    await expect(field(page)).toBeHidden()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(page).toHaveURL(/\/books$/)
  })

  test('the search page shows the field from the first render', async ({ page }) => {
    await page.goto('/search')

    await expect(field(page)).toBeVisible()
  })

  test('«Пошук» and «Меню» stay in view beside the name', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    // 011 FR-022: the navigation is in the drawer on a phone, so what stays in
    // view in the bar is the way to it and the way to the search.
    await expect(toggle(page)).toBeVisible()
    await expect(
      page.locator('.site-header').getByRole('button', { name: 'Меню', exact: true }),
    ).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Основна навігація' })).toBeHidden()

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
      'no sideways scroll',
    ).toBeLessThanOrEqual(390)
  })

  /*
    Without scripts «Пошук» is an ordinary link to /search, which is the same
    place the field's own GET submission goes. It cannot promise more than that:
    /search is deliberately not prerendered (scripts/catalogue-paths.mjs), so
    with no scripts that page renders nothing whichever way it is reached, and
    the field being open there is checked with scripts above.
  */
  test.describe('without scripts', () => {
    test.use({ javaScriptEnabled: false })

    test('«Пошук» is a link to the search page, and following it gets there', async ({ page }) => {
      await page.goto('/books')

      await expect(field(page)).toBeHidden()
      await expect(toggle(page)).toBeVisible()
      await expect(toggle(page)).not.toHaveAttribute('aria-expanded')

      await toggle(page).click()

      await expect(page).toHaveURL(/\/search$/)
    })
  })
})
