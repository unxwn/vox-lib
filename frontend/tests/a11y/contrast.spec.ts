import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { BOOK, PAGES_IN_SCOPE, showWholePage, awaitSessionMenu, uncheckedContrast } from './pages'
import { waitForHydration } from './support'
import { tabOrder } from './account-support'
import { decodePng, luminance, luminanceOf } from './colour'

/**
 * Contrast, over a ground that is no longer a flat colour.
 *
 * Two separate assertions, and the second is the one that matters.
 *
 * The first is the ordinary one: no critical or serious violations. The second
 * is that axe returned no *incomplete* results for the colour contrast rule,
 * and it exists because of how axe resolves what is behind a text node. It
 * walks the stack of elements covering the text from the front and stops at the
 * first opaque one, and it treats an element carrying a background-image as a
 * stop that marks the result incomplete rather than as a colour it can use.
 *
 * So the moment a decorated ground exists, any text not sitting on a fully
 * opaque fill has its contrast result silently downgraded from pass to
 * incomplete. Incomplete is neither critical nor serious, so the violation
 * count stays at zero and the suite stays green while proving nothing at all
 * about contrast. A region at 95% alpha looks identical to an opaque one and
 * has exactly that effect.
 *
 * If this spec ever reports incomplete results, a region has lost its opacity.
 * Find it. Relaxing the assertion removes the only thing standing between this
 * feature and a green suite that checks nothing.
 */

for (const { name, path, settled } of PAGES_IN_SCOPE) {
  test.describe(`contrast on ${name}`, () => {
    test('has no critical or serious violations, and none left unchecked', async ({ page }) => {
      await page.goto(path)
      await expect(page.locator(settled).first()).toBeVisible()
      await showWholePage(page)

      const { violations, incomplete } = await new AxeBuilder({ page }).analyze()

      const blocking = violations.filter(
        (violation) => violation.impact === 'critical' || violation.impact === 'serious',
      )

      expect(
        blocking.map((violation) => `${violation.id}: ${violation.help}`),
        `SC-002 allows no critical or serious violations on ${name}`,
      ).toEqual([])

      // Except inside the book page's hero, which hero-contrast.spec.ts
      // measures on the rendered pixels instead (see uncheckedContrast).
      const unchecked = await uncheckedContrast(page, incomplete)

      expect(
        unchecked,
        `axe could not compute contrast for ${unchecked.length} element(s) on ${name}. ` +
          'The usual cause is a region above the ground that is not fully opaque: axe ' +
          'then walks past it, reaches the decorated ground, and stops at a ' +
          'background-image it cannot read. Every contrast result on this page is now ' +
          'unchecked. Find the translucent region rather than relaxing this.',
      ).toEqual([])
    })
  })
}

/**
 * The ground's own obligation, measured rather than computed.
 *
 * The plate is a tile of scratches drawn in the band's two colours, repeated,
 * and the stamped watermark sits on top of it. What that adds up to on screen
 * cannot be derived from the tokens, so it is sampled off a real screenshot with the
 * content hidden. Both tokens are a declaration of a limit: the composite may
 * move between them and nowhere else. Below --ground-grain-lo the texture eats
 * the fill; above --ground-grain-hi the "on ground worst case" rows of the
 * contrast matrix stop being the worst case, and text over the ground can drop
 * under its floor without any token changing.
 */
test.describe('the decorated ground', () => {
  test('stays inside the luminance band its tokens declare', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('h1').first()).toBeVisible()

    const band = await page.evaluate(() => {
      const styles = getComputedStyle(document.documentElement)
      return {
        lo: styles.getPropertyValue('--ground-grain-lo').trim(),
        hi: styles.getPropertyValue('--ground-grain-hi').trim(),
      }
    })

    // Everything but the ground, out of the way. The ground is fixed to the
    // viewport, so removing the content from the flow does not move it.
    await page.addStyleTag({
      content: 'body > *:not(.ground) { display: none !important; }',
    })
    await page.waitForFunction(() => document.fonts.status === 'loaded')

    const pixels = decodePng(await page.screenshot({ type: 'png' }))

    const lo = luminanceOf(band.lo)
    const hi = luminanceOf(band.hi)

    // One 8-bit step of slack in each direction, for the rounding a screenshot
    // does. Anything wider would let a real excursion through.
    const step = luminance(3, 3, 3) - luminance(2, 2, 2)

    let darkest = Number.POSITIVE_INFINITY
    let lightest = Number.NEGATIVE_INFINITY
    let sampled = 0

    // A grid rather than a block: the plate is a repeated 768 pixel tile and
    // the watermark is on a -24 degree rotation, so a single region would miss
    // whichever of the two it did not land on.
    for (let y = 0; y < pixels.height; y += 7) {
      for (let x = 0; x < pixels.width; x += 11) {
        const at = (y * pixels.width + x) * 4
        const value = luminance(pixels.data[at], pixels.data[at + 1], pixels.data[at + 2])

        darkest = Math.min(darkest, value)
        lightest = Math.max(lightest, value)
        sampled++
      }
    }

    expect(sampled, 'the screenshot had pixels to sample').toBeGreaterThan(1000)

    expect(
      darkest,
      `the ground reaches a luminance of ${darkest.toFixed(5)}, darker than ` +
        `--ground-grain-lo (${band.lo}, ${lo.toFixed(5)}). The plate is eating the fill.`,
    ).toBeGreaterThanOrEqual(lo - step)

    expect(
      lightest,
      `the ground reaches a luminance of ${lightest.toFixed(5)}, lighter than ` +
        `--ground-grain-hi (${band.hi}, ${hi.toFixed(5)}). The "on ground, worst case" ` +
        'rows of the contrast matrix are computed against that value, so text over ' +
        'the ground may now be below its floor with no token having changed.',
    ).toBeLessThanOrEqual(hi + step)
  })
})

/**
 * The other half of the band: the ground has to be seen at all (006 FR-044,
 * SC-010).
 *
 * Until 006 the grain sat at 1.8% opacity and the watermark a few 8-bit steps
 * above the ground, and every check here passed while nobody could see either.
 * The band test above cannot notice that, because a flat ground is trivially
 * inside any band. So this samples the real page, content and all, in the
 * gutters either side of the content column, where the decoration is meant to
 * show, and asks how far apart the light and the dark pixels there are.
 *
 * The spread is the contrast ratio between the 99th and the 1st percentile of
 * luminance, so a few stray antialiased pixels cannot carry it. It was the 95th
 * and the 5th until 011, which assumed an even texture: scratches are sparse,
 * under 5% of the gutter's pixels carry a mark, so those two percentiles are
 * both the flat ground and read 1.05:1 on the new plate (the stamped letters
 * carry the rest), where the 1st and the 99th see the marks (011 research R3).
 *
 * Measured at 1440 px with the plate and the stamped site name: 1.135 on the
 * catalogue (1.05 at 5/95, 1.08 at 2/98) and 1.131 beside a book body. The
 * floor sits 4% under those, and a flat ground reads 1.0, so the decoration
 * cannot fade back to invisible without this failing, and the band test still
 * stops it growing. Before 006 it was 1.014 at 5/95, the value that was never
 * seen.
 */
test.describe('the decorated ground at desktop width', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('is visible in the gutters beside the content column', async ({ page }) => {
    await page.goto('/books')
    await expect(page.locator('h1').first()).toBeVisible()
    await page.waitForFunction(() => document.fonts.status === 'loaded')

    const gutter = await page.evaluate(() => {
      const column = document.querySelector('.page-column')?.getBoundingClientRect()
      const banner = document.querySelector('.site-header')?.getBoundingClientRect()
      const footer = document.querySelector('.site-footer')
      const bottom = footer?.getBoundingClientRect().top ?? window.innerHeight

      return column === undefined || banner === undefined
        ? null
        : {
            left: Math.floor(column.left),
            right: Math.ceil(column.right),
            top: Math.ceil(banner.bottom),
            bottom: Math.floor(Math.min(bottom, window.innerHeight)),
          }
    })

    expect(gutter, 'the catalogue has a content column and a banner').not.toBeNull()

    const pixels = decodePng(await page.screenshot({ type: 'png' }))
    const values: number[] = []

    for (let y = gutter!.top; y < gutter!.bottom; y++) {
      for (let x = 0; x < pixels.width; x++) {
        if (x >= gutter!.left && x < gutter!.right) {
          continue
        }

        const at = (y * pixels.width + x) * 4
        values.push(luminance(pixels.data[at], pixels.data[at + 1], pixels.data[at + 2]))
      }
    }

    expect(
      values.length,
      'the gutters either side of the content column are wide enough to sample',
    ).toBeGreaterThan(10000)

    values.sort((a, b) => a - b)
    const dark = values[Math.floor(values.length * 0.01)]
    const light = values[Math.floor(values.length * 0.99)]
    const spread = (light + 0.05) / (dark + 0.05)

    expect(
      spread,
      `the gutter's light and dark pixels are only ${spread.toFixed(3)}:1 apart (the 1st and ` +
        'the 99th percentile). The plate and the stamped name have faded below what a display ' +
        'shows; measured 1.135 when this floor was set. Strengthen the plate or the stamp, not ' +
        'this floor.',
    ).toBeGreaterThanOrEqual(1.09)
  })

  /*
   * The book page draws its hero across the gutters, so its column is the body
   * below the hero rather than .page-column. The decoration has to show beside
   * that body as it does on every other page (FR-044a).
   */
  test('is visible in the gutters beside a book page body', async ({ page }) => {
    await page.goto(`/books/${BOOK}`)
    await expect(page.locator('h1').first()).toBeVisible()
    await page.waitForFunction(() => document.fonts.status === 'loaded')
    await page.locator('.book__body').evaluate((body) => body.scrollIntoView())

    const gutter = await page.evaluate(() => {
      const body = document.querySelector('.book__body')?.getBoundingClientRect()

      return body === undefined
        ? null
        : {
            left: Math.floor(body.left),
            right: Math.ceil(body.right),
            top: Math.max(0, Math.ceil(body.top)),
            bottom: Math.floor(Math.min(body.bottom, window.innerHeight)),
          }
    })

    expect(gutter, 'the book page has a body below its hero').not.toBeNull()

    const pixels = decodePng(await page.screenshot({ type: 'png' }))
    const values: number[] = []

    for (let y = gutter!.top; y < gutter!.bottom; y++) {
      for (let x = 0; x < pixels.width; x++) {
        if (x >= gutter!.left && x < gutter!.right) {
          continue
        }

        const at = (y * pixels.width + x) * 4
        values.push(luminance(pixels.data[at], pixels.data[at + 1], pixels.data[at + 2]))
      }
    }

    expect(values.length, 'the gutters beside the body are wide enough to sample').toBeGreaterThan(
      10000,
    )

    values.sort((a, b) => a - b)
    const dark = values[Math.floor(values.length * 0.01)]
    const light = values[Math.floor(values.length * 0.99)]
    const spread = (light + 0.05) / (dark + 0.05)

    expect(
      spread,
      `the gutters beside the book body are only ${spread.toFixed(3)}:1 apart (the 1st and ` +
        'the 99th percentile; measured 1.131 when this floor was set): the page column is ' +
        'filled across them again, or the decoration has faded.',
    ).toBeGreaterThanOrEqual(1.09)
  })
})

/**
 * The decoration reaching nothing, which is the whole of FR-008.
 *
 * Three separate ways it could reach somebody, checked separately because they
 * fail separately: it could be announced, it could take a tab stop, or it could
 * change the order in which the real controls are reached.
 *
 * The wordmark repeats dozens of times on every page. Reachable at all, it
 * would be the loudest thing on this site to a screen reader, and it says
 * nothing that is not already in the heading.
 */
test.describe('the decoration', () => {
  for (const { name, path, settled } of PAGES_IN_SCOPE) {
    test(`is absent from the accessibility tree on ${name}`, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator(settled).first()).toBeVisible()

      const ground = page.locator('.ground')
      await expect(ground, 'the ground is rendered at all').toHaveCount(1)

      // Every node inside the ground, as the accessibility tree sees it. An
      // aria-hidden subtree contributes nothing, so the whole thing has to be
      // missing rather than merely unlabelled.
      const exposed = await page.evaluate(() => {
        const ground = document.querySelector('.ground')

        if (ground === null) {
          return ['the ground is not in the document']
        }

        const reachable: string[] = []

        if (ground.getAttribute('aria-hidden') !== 'true') {
          reachable.push('the ground itself is not aria-hidden')
        }

        for (const element of ground.querySelectorAll('*')) {
          if (element.getAttribute('aria-hidden') === 'false') {
            reachable.push(`${element.tagName.toLowerCase()} re-exposes itself with aria-hidden`)
          }

          if (element.hasAttribute('role') && element.getAttribute('role') !== 'presentation') {
            reachable.push(
              `${element.tagName.toLowerCase()} carries role=${element.getAttribute('role')}`,
            )
          }
        }

        return reachable
      })

      expect(exposed, `FR-008. Nothing decorative may be announced on ${name}.`).toEqual([])

      // The aria snapshot is the browser's own tree rendered as text, so this
      // asks the question the way assistive technology would rather than by
      // reading attributes back off the markup.
      //
      // The wordmark is the site's name, which the header and footer also
      // show, so looking for the word in the whole page proves nothing. The
      // ground's own snapshot must be empty instead: with aria-hidden lifted it
      // reads as an image named by every repeat of the name.
      expect(
        await ground.ariaSnapshot(),
        `the wordmark appears in the accessibility tree on ${name}, which means a screen ` +
          'reader will read it, once per instance, on every page.',
      ).toBe('')
    })

    test(`holds nothing focusable on ${name}`, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator(settled).first()).toBeVisible()

      const focusable = await page.evaluate(() => {
        const ground = document.querySelector('.ground')

        if (ground === null) {
          return ['the ground is not in the document']
        }

        return [...ground.querySelectorAll('a[href], button, input, [tabindex], svg')]
          .filter((element) => {
            // An <svg> could take focus in older engines, which is what
            // focusable="false" is for.
            if (element.tagName.toLowerCase() === 'svg') {
              return element.getAttribute('focusable') !== 'false'
            }

            return element.getAttribute('tabindex') !== '-1'
          })
          .map((element) => element.tagName.toLowerCase())
      })

      expect(
        focusable,
        `FR-008. A tab stop inside the decoration on ${name} lands somewhere with nothing ` +
          'to say and no way to tell why the keyboard stopped there.',
      ).toEqual([])
    })
  }

  /**
   * The order the keyboard reaches things in, unchanged. The ground is a
   * sibling of the content and the first child of the body, so if it were ever
   * reachable this is where it would show up: before everything.
   */
  test('does not change what the keyboard reaches, or in what order', async ({ page }) => {
    await page.goto('/sign-in')
    await expect(page.locator('h1').first()).toBeVisible()
    await waitForHydration(page)
    await awaitSessionMenu(page)

    const withGround = await tabOrder(page)

    // A fresh load rather than tabbing on: tabOrder starts from wherever focus
    // already is, and the body is not focusable, so a second pass on the same
    // document continues from the last control and returns the same ring
    // rotated. Reloading puts the keyboard back at the start of the document.
    await page.goto('/sign-in')
    await expect(page.locator('h1').first()).toBeVisible()
    await waitForHydration(page)
    await awaitSessionMenu(page)

    await page.evaluate(() => document.querySelector('.ground')?.remove())

    const withoutGround = await tabOrder(page)

    expect(withGround.length, 'the page has controls to reach').toBeGreaterThan(0)
    expect(
      withGround,
      'removing the decoration changes nothing about what the keyboard reaches or in ' +
        'what order, because the decoration was never part of it.',
    ).toEqual(withoutGround)
  })
})

/**
 * SC-019 and FR-053: the control a visitor came to press does not look like the
 * fields above it.
 *
 * Before --action existed, a submit button and a text input carried the same
 * --surface-raised fill and the same --border-control edge, so the only thing
 * telling them apart was the word inside. That is a distinction a person
 * scanning a form does not make, and it is the whole of what this checks: the
 * submit control's computed fill differs from every other control's on the same
 * form.
 */
test.describe('the next step looks like one', () => {
  const FORMS = ['/register', '/sign-in', '/forgot-password'] as const

  for (const path of FORMS) {
    test(`the submit control on ${path} is filled unlike anything else on it`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

      const fills = await page.evaluate(() => {
        // The page's own form, not the banner's search, which comes first in
        // the document and has no submit control at all since 006.
        const form = document.querySelector('main form')

        if (form === null) {
          return null
        }

        const submit = form.querySelector<HTMLElement>('button[type="submit"], button:not([type])')
        const others = [...form.querySelectorAll<HTMLElement>('input, select, textarea')]

        return {
          submit: submit === null ? null : getComputedStyle(submit).backgroundColor,
          others: others.map((element) => getComputedStyle(element).backgroundColor),
        }
      })

      expect(fills, `${path} has a form to check`).not.toBeNull()
      expect(fills!.submit, `${path} has a submit control`).not.toBeNull()
      expect(fills!.others.length, `${path} has fields to be distinguished from`).toBeGreaterThan(0)

      expect(
        fills!.others,
        `the submit control on ${path} shares its fill with a field beside it, so the only ` +
          'thing telling them apart is the label inside',
      ).not.toContain(fills!.submit)
    })
  }
})
