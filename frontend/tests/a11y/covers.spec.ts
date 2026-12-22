import { expect, test, type Page } from '@playwright/test'
import { AUTHOR, BOOK } from './pages'
import { navigateInSite, waitForHydration } from './support'

/**
 * Cover art, measured on the rendered page (004 SC-015, SC-017 and SC-030).
 *
 * SC-015 is the broken-image icon that went unseen for months: nothing but a
 * browser knows whether an image decoded, so every `img` on the catalogue, the
 * book pages and the author pages has to report a width. SC-017 is how large a
 * cover is drawn, SC-030 that none is cropped.
 *
 * SC-018 (the catalogue's first page readable within 3 seconds on a slow link,
 * with the larger covers in place) is the same measurement as 001 SC-006, so it
 * is written once, in `tests/perf/catalogue-load.spec.ts`, and not repeated here.
 *
 * Books and authors that a browser spec seeds for a moment carry `-fixture-` in
 * their slug; they come and go while this runs, so they are left out.
 */

const NOT_A_FIXTURE = ':not([href*="-fixture-"])'

/** Every link with this prefix on the page, as addresses, fixtures left out. */
async function linksUnder(page: Page, prefix: string): Promise<string[]> {
  const hrefs = await page
    .locator(`main a[href^="${prefix}"]${NOT_A_FIXTURE}`)
    .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''))

  return [...new Set(hrefs)].filter((href) => href.split('/').length === 3)
}

/** Brings every lazy image into view and waits until each has finished loading. */
async function loadEveryImage(page: Page) {
  await waitForHydration(page)

  const images = page.locator('main img')

  for (let index = 0; index < (await images.count()); index++) {
    await images.nth(index).scrollIntoViewIfNeeded()
  }

  await page.waitForFunction(() =>
    [...document.querySelectorAll('main img')].every(
      (image) => (image as HTMLImageElement).complete,
    ),
  )
}

async function expectNoBrokenImage(page: Page, where: string) {
  await loadEveryImage(page)

  const broken = await page
    .locator('main img')
    .evaluateAll((images) =>
      (images as HTMLImageElement[])
        .filter((image) => image.naturalWidth === 0)
        .map((image) => image.currentSrc || image.src),
    )

  expect(broken, `${where} shows no broken image (SC-015)`).toEqual([])
}

test.describe('no page shows a broken image (SC-015)', () => {
  test('the catalogue', async ({ page }) => {
    await page.goto('/books')
    await expect(page.locator('main img').first()).toBeAttached()
    await expectNoBrokenImage(page, 'the catalogue')
  })

  test('every book page', async ({ page }) => {
    await page.goto('/books')
    await waitForHydration(page)

    const books = await linksUnder(page, '/books/')

    expect(books, 'the catalogue lists books to visit').toContain(`/books/${BOOK}`)

    for (const book of books) {
      await page.goto(book)
      await expect(page.locator('main img').first()).toBeAttached()
      await expectNoBrokenImage(page, book)
    }
  })

  test('the author index and every author page', async ({ page }) => {
    await page.goto('/authors')
    await waitForHydration(page)
    await expectNoBrokenImage(page, '/authors')

    const authors = await linksUnder(page, '/authors/')

    expect(authors, 'the index lists authors to visit').toContain(`/authors/${AUTHOR}`)

    for (const author of authors) {
      await page.goto(author)
      await waitForHydration(page)
      await expectNoBrokenImage(page, author)
    }
  })
})

/** The box of every real cover in the page's main area, with its image's own size. */
async function coverBoxes(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((images) =>
    (images as HTMLImageElement[]).map((image) => {
      const box = image.getBoundingClientRect()

      return {
        width: box.width,
        height: box.height,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        fit: getComputedStyle(image).objectFit,
      }
    }),
  )
}

test.describe('cover size (SC-017)', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('a cover in the catalogue is at least 120 pixels on its shorter side', async ({ page }) => {
    await page.goto('/books')
    await loadEveryImage(page)

    const covers = await coverBoxes(page, '.book-card .cover-frame__image')

    expect(covers.length, 'the catalogue has covers to measure').toBeGreaterThan(0)

    for (const cover of covers) {
      expect(Math.min(cover.width, cover.height)).toBeGreaterThanOrEqual(120)
    }
  })

  test('the cover on a book page is larger than one in the catalogue', async ({ page }) => {
    await page.goto('/books')
    await loadEveryImage(page)

    const listed = Math.min(
      ...(await coverBoxes(page, '.book-card .cover-frame__image')).map((cover) => cover.width),
    )

    await page.goto(`/books/${BOOK}`)
    await loadEveryImage(page)

    const [hero] = await coverBoxes(page, '.book-hero .cover-frame__image')

    expect(hero, 'the book page draws its cover').toBeDefined()
    expect(hero.width).toBeGreaterThan(listed)
    expect(Math.min(hero.width, hero.height)).toBeGreaterThanOrEqual(120)
  })

  test('the catalogue still reflows at 320 pixels, with no horizontal scrolling', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await page.goto('/books')
    await loadEveryImage(page)

    const { scroll, client } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))

    expect(scroll, 'the page is no wider than the window').toBeLessThanOrEqual(client)
  })
})

test.describe('no cover is cropped (SC-030)', () => {
  const FRAME = 2 / 3

  /**
   * The frame is a fixed 2:3 box and the image inside it is contained, so a cover
   * of any other proportion is letterboxed rather than cut. Either the box has the
   * image's own proportions (within a pixel), or the image is contained in it.
   */
  function expectWhole(cover: Awaited<ReturnType<typeof coverBoxes>>[number], where: string) {
    const own = cover.naturalWidth / cover.naturalHeight
    const sameShape = Math.abs(cover.width - cover.height * own) <= 1
    const contained = cover.fit === 'contain' || cover.fit === 'scale-down'

    expect(sameShape || contained, `${where}: the whole cover is visible`).toBe(true)
  }

  test('on the catalogue and on a book page, each cover is shown whole', async ({ page }) => {
    await page.goto('/books')
    await loadEveryImage(page)

    for (const cover of await coverBoxes(page, '.book-card .cover-frame__image')) {
      expectWhole(cover, 'the catalogue')
    }

    await page.goto(`/books/${BOOK}`)
    await loadEveryImage(page)

    for (const cover of await coverBoxes(page, '.book-hero .cover-frame__image')) {
      expectWhole(cover, 'the book page')
    }
  })

  test('a cover that fails to load leaves the placeholder, at the same fixed shape', async ({
    page,
  }) => {
    // Reached from inside the site, because an image that fails before the page
    // hydrates has no handler to fall back with: the failure has to come after it.
    await page.goto('/about')
    await waitForHydration(page)
    await page.route(/\/vox-lib-covers\//, (route) => route.abort())
    await navigateInSite(page, '/books')

    const placeholders = page.locator('.book-card .cover-frame > .cover-art--placeholder')

    await expect(placeholders.first()).toBeAttached()

    const shapes = await placeholders.evaluateAll((elements) =>
      elements.map((element) => {
        const box = element.getBoundingClientRect()

        return box.width / box.height
      }),
    )

    for (const shape of shapes) {
      expect(Math.abs(shape - FRAME), 'the placeholder keeps one fixed 2:3 shape').toBeLessThan(
        0.01,
      )
    }
  })
})
