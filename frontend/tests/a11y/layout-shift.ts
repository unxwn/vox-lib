import type { Page } from '@playwright/test'

/**
 * What the loading specs (020) measure with: the browser's own layout shift
 * entries, the instants at which a waiting state appears and goes, and a way to
 * hold the personal reads back so a page is looked at before and after it knows
 * who is looking (020 R12).
 */

export type Shift = {
  value: number
  /** Each node that moved, as `tag#id.class.class`. */
  sources: string[]
}

export type Wait = {
  /** `skeleton`, `bar` or `pending` when an element came or went, `click` for a press. */
  what: 'skeleton' | 'bar' | 'pending' | 'click'
  kind: 'added' | 'removed' | 'press'
  /** `performance.now()` in the page. */
  at: number
}

/**
 * Starts recording layout shifts in every document the page opens, from before
 * its first byte. Call it before `goto`.
 */
export async function recordShifts(page: Page) {
  await page.addInitScript(() => {
    const store: { value: number; hadRecentInput: boolean; sources: string[] }[] = []

    ;(window as unknown as { __shifts: typeof store }).__shifts = store

    function describe(node: Node | null): string {
      if (!(node instanceof Element)) {
        return '(gone)'
      }

      const classes = [...node.classList].map((name) => `.${name}`).join('')

      return `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ''}${classes}`
    }

    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        value: number
        hadRecentInput: boolean
        sources?: { node: Node | null }[]
      }[]) {
        store.push({
          value: entry.value,
          hadRecentInput: entry.hadRecentInput,
          sources: (entry.sources ?? []).map((source) => describe(source.node)),
        })
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })
}

/** Every shift the browser counted, apart from those that followed a person's input. */
export async function shiftsOf(page: Page): Promise<Shift[]> {
  const all = await page.evaluate(
    () =>
      (
        window as unknown as {
          __shifts?: { value: number; hadRecentInput: boolean; sources: string[] }[]
        }
      ).__shifts ?? [],
  )

  return all
    .filter((entry) => !entry.hadRecentInput)
    .map((entry) => ({ value: entry.value, sources: entry.sources }))
}

/**
 * Holds every read that depends on who is looking until `release()`: the
 * session, the saved positions, the saved books, the notes, the history and the
 * search suggestions. The page then shows what it shows to anybody, and the
 * personal parts arrive together, late, which is the worst case for a jump.
 */
export async function holdPersonalReads(page: Page): Promise<{ release: () => void }> {
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })

  for (const pattern of [
    '**/api/account/session',
    '**/api/account/listening-positions**',
    '**/api/account/saved-books**',
    '**/api/account/notes**',
    '**/api/account/listening-history**',
    '**/api/search-suggestions**',
  ]) {
    await page.route(pattern, async (route) => {
      await held

      await route.continue().catch(() => {})
    })
  }

  return { release }
}

/**
 * Loads both typefaces into the context's cache, so the page measured finds them
 * already there (020 SC-001: "with the typefaces already available"). A swap on a
 * first visit moves text and is a known limit, not what these specs are about.
 */
export async function warmFonts(page: Page) {
  await page.goto('/about')
  await page.evaluate(() => document.fonts.ready)
}

/**
 * Records when a skeleton, the navigation bar or a pending face is added or
 * removed, and when the person presses, in the page's own clock. Asserting from
 * these numbers rather than from Node's clock is what makes the 300 and 500 ms
 * rules measurable (tasks.md, "Timing in tests"). Call it before `goto`.
 */
export async function recordWaits(page: Page) {
  await page.addInitScript(() => {
    const store: { what: string; kind: string; at: number }[] = []

    ;(window as unknown as { __waits: typeof store }).__waits = store

    const kinds: [string, string][] = [
      ['skeleton', '.skeleton'],
      ['bar', '.nav-progress'],
      ['pending', '[data-pending]'],
    ]

    function note(node: Node, kind: 'added' | 'removed') {
      if (!(node instanceof Element)) {
        return
      }

      for (const [what, selector] of kinds) {
        if (node.matches(selector) || node.querySelector(selector) !== null) {
          store.push({ what, kind, at: performance.now() })
        }
      }
    }

    new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === 'attributes') {
          if (record.target instanceof Element) {
            store.push({
              what: 'pending',
              kind: record.target.hasAttribute('data-pending') ? 'added' : 'removed',
              at: performance.now(),
            })
          }

          continue
        }

        record.addedNodes.forEach((node) => note(node, 'added'))
        record.removedNodes.forEach((node) => note(node, 'removed'))
      }
    }).observe(document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-pending'],
    })

    document.addEventListener(
      'click',
      () => store.push({ what: 'click', kind: 'press', at: performance.now() }),
      true,
    )
  })
}

export async function waitsOf(page: Page): Promise<Wait[]> {
  return page.evaluate(() => (window as unknown as { __waits?: Wait[] }).__waits ?? [])
}
