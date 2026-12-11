import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { positionInWords } from '../../src/player/timeInWords'
import { BOOK } from './pages'
import { signIn } from './session-fixture'
import { clearSingleChapterBook, seedSingleChapterBook } from './single-chapter-fixture'
import { collapsePlayer, expandPlayer, waitForHydration, collapseButton } from './support'

/**
 * User Story 2 on the page: every acceptance scenario the player's own
 * controls carry, against the real stack, with the names, states and focus
 * behaviour of contracts/player.md section 2 (bar variant B and the expanded
 * view). The lock screen's half is player-media-session.spec.ts; the layout
 * obligations of the expanded view are player-layout.spec.ts.
 *
 * Serial, with one session for the file, because signing in goes through a
 * mailbox and is slow.
 */

const STATE = 'test-results/player-controls-state.json'
const BOOK_PATH = `/books/${BOOK}`
const REGION = 'section[aria-label="Програвач"]'
const GRANT = /\/api\/books\/[^/]+\/chapters\/\d+\/recording$/
const SESSION = /\/api\/account\/session$/

/** The real book's chapters, in order, as the catalogue gives them. */
const CHAPTERS = [
  'Вступ',
  'Частина 1, розділ 1',
  'Частина 1, розділ 2',
  'Частина 1, розділ 3',
  'Частина 2, розділ 1',
  'Частина 2, розділ 2',
  'Частина 2, розділ 3',
  'Частина 2, розділ 4',
] as const

/** The player's own announcements: the status region outside its section. */
function announcements(page: Page) {
  return page.locator('body > [role="status"]')
}

function player(page: Page) {
  return page.getByRole('region', { name: 'Програвач' })
}

function toggle(page: Page) {
  return player(page).getByRole('button', { name: 'Розгорнути програвач', exact: true })
}

/** The expanded view. The bar's toggle names it with `aria-controls`, but is hidden while it is open. */
async function view(page: Page): Promise<Locator> {
  return page.locator(`${REGION} .player__view`)
}

async function expand(page: Page): Promise<Locator> {
  // Pressed only when no start control has opened the view already (014 FR-006).
  await expandPlayer(page)
  const expanded = await view(page)
  await expect(expanded).toBeVisible()
  return expanded
}

function button(scope: Locator, name: string) {
  return scope.getByRole('button', { name, exact: true })
}

async function audio(page: Page) {
  return page.evaluate(() => {
    const element = document.querySelector('audio')!

    return {
      paused: element.paused,
      currentTime: element.currentTime,
      duration: element.duration,
      src: element.getAttribute('src'),
      playbackRate: element.playbackRate,
      preservesPitch: element.preservesPitch,
    }
  })
}

async function expectPlaying(page: Page) {
  await expect.poll(async () => (await audio(page)).paused, { timeout: 10_000 }).toBe(false)
  await expect
    .poll(async () => (await audio(page)).currentTime, { timeout: 10_000 })
    .toBeGreaterThan(0)
}

/**
 * How many times the element has been emptied, which every chapter start does
 * before it puts the new address on (contracts/player.md section 5). Counted
 * rather than read off a changed `src`, because restarting the same chapter
 * within one second is granted the very same address.
 */
function chapterStarts(page: Page) {
  return page.evaluate(() => (window as unknown as { __emptied: number }).__emptied)
}

/** A chapter start after the `before`th, playing. */
async function expectNewChapterPlaying(page: Page, before: number) {
  await expect.poll(() => chapterStarts(page), { timeout: 10_000 }).toBeGreaterThan(before)
  await expectPlaying(page)
}

async function openBook(page: Page, path = BOOK_PATH) {
  await page.goto(path)
  await waitForHydration(page)
  await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
}

/** Starts a chapter of the real book from the book page's own list, and waits for it to play. */
async function startChapter(page: Page, title: string) {
  await openBook(page)
  await page
    .getByRole('main')
    .getByRole('button', { name: `Слухати розділ ${title}` })
    .click()
  await expectPlaying(page)
  await expect(player(page)).toContainText(title)
  // The chapter's play control opens the full player (014 FR-006); these specs start from the bar.
  await collapsePlayer(page)
}

/**
 * Moves the element itself to `seconds` and waits until it plays on from
 * there, so a control's effect can be measured from a known point. The player
 * learns the point from the element's `seeking`, as it would from any seek.
 */
async function playFrom(page: Page, seconds: number) {
  await expect
    .poll(async () => (await audio(page)).duration, { timeout: 10_000 })
    .toBeGreaterThan(0)
  await page.evaluate((at) => {
    document.querySelector('audio')!.currentTime = at
  }, seconds)
  await expect
    .poll(async () => (await audio(page)).currentTime, { timeout: 10_000 })
    .toBeGreaterThan(seconds)
  await expect.poll(async () => (await audio(page)).paused).toBe(false)
}

/** Moves to `secondsBeforeEnd` from the end of the chapter, playing. */
async function playNearTheEnd(page: Page, secondsBeforeEnd: number) {
  await expect
    .poll(async () => (await audio(page)).duration, { timeout: 10_000 })
    .toBeGreaterThan(0)
  await playFrom(page, (await audio(page)).duration - secondsBeforeEnd)
}

/** Every text the live region takes from now on, in order, empty ones left out. */
async function recordAnnouncements(page: Page) {
  await page.evaluate(() => {
    const region = document.querySelector('body > [role="status"]')!
    const said: string[] = []

    ;(window as unknown as { __said: string[] }).__said = said
    new MutationObserver(() => {
      const text = region.textContent ?? ''

      if (text !== '') {
        said.push(text)
      }
    }).observe(region, { childList: true, characterData: true, subtree: true })
  })

  return () => page.evaluate(() => (window as unknown as { __said: string[] }).__said.slice())
}

/** Opens the bar's speed sheet, chooses one speed by pressing its chip, and so closes it. */
async function chooseSpeed(page: Page, label: string) {
  await player(page).locator('.player__bar .player__rate').click()
  await page
    .getByRole('dialog', { name: 'Швидкість' })
    .getByRole('radio', { name: label, exact: true })
    .click({ force: true })
  // A choice applies at once and the sheet stays (2026-12-08); Escape closes it.
  await expect(page.getByRole('dialog', { name: 'Швидкість' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

/** The controls in the region's accessibility tree, as role and name. */
async function controlsInTree(page: Page): Promise<string[]> {
  const snapshot = await page.locator(REGION).ariaSnapshot()

  return snapshot
    .split('\n')
    .map((line) => /^\s*- (button|slider|combobox|link|checkbox|textbox) "(.*?)"/.exec(line))
    .filter((match) => match !== null)
    .map((match) => `${match[1]} "${match[2]}"`)
}

function duplicates(names: string[]): string[] {
  return names.filter((name, index) => names.indexOf(name) !== index)
}

test.describe('the player controls, signed in', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: undefined })
    await signIn(await context.newPage())
    await context.storageState({ path: STATE })
    await context.close()
  })

  test.use({ storageState: STATE })

  test.beforeEach(async ({ page }) => {
    // Media events do not bubble, but a capturing listener on the document
    // still sees them, and the audio element exists only after hydration.
    await page.addInitScript(() => {
      const counter = window as unknown as { __emptied: number }

      counter.__emptied = 0
      document.addEventListener('emptied', () => counter.__emptied++, { capture: true })
    })
  })

  test('names every control as the contract gives it, each once, in both states', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    const region = player(page)

    // The compact bar, variant B, at a desktop width.
    await expect(button(region, 'Назад на 10 секунд')).toHaveCount(1)
    await expect(button(region, 'Пауза')).toHaveCount(1)
    await expect(button(region, 'Вперед на 10 секунд')).toHaveCount(1)
    // Speed is one button, named for its state, that opens a sheet of seven
    // choices (011 FR-008). There is no native list any more.
    const speed = region.locator('.player__bar .player__rate')
    await expect(speed).toHaveCount(1)
    await expect(speed).toHaveAccessibleName('Швидкість: 1×')
    await expect(speed).toHaveAttribute('aria-haspopup', 'dialog')
    await expect(region.getByRole('combobox')).toHaveCount(0)
    await speed.click()
    await expect(page.getByRole('dialog', { name: 'Швидкість' }).locator('.chip__face')).toHaveText(
      ['0,5×', '0,75×', '1× звичайна', '1,25×', '1,5×', '1,75×', '2×'],
    )
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(await view(page)).toBeHidden()
    // The dock, with the skip step's sheet, is in the expanded view only
    // (006 ui §8, 011 FR-001).
    await expect(region.getByRole('group', { name: 'Дії програвача' })).toHaveCount(0)
    // The position is said in words by the slider in the view; the bar's
    // line and clock are for the eye only. The bar's only slider is the volume's,
    // which a computer's bar holds from 60em and this 1280 wide one has room for
    // (015 FR-008).
    await expect(region.getByRole('slider', { name: 'Позиція в розділі' })).toHaveCount(0)
    const volumeInBar = region
      .locator('.player__bar')
      .getByRole('group', { name: 'Гучність', exact: true })
    await expect(volumeInBar).toHaveCount(1)
    await expect(volumeInBar.getByRole('button', { name: 'Вимкнути звук' })).toHaveCount(1)
    await expect(volumeInBar.getByRole('slider', { name: 'Рівень гучності' })).toHaveCount(1)
    await expect(region.locator('.player__progress')).toHaveAttribute('aria-hidden', 'true')
    await expect(region.locator('.player__clock')).toHaveAttribute('aria-hidden', 'true')

    expect(duplicates(await controlsInTree(page)), 'no control twice, collapsed').toEqual([])

    // The toggle names the view it opens, and its name never changes. It can only open
    // it (the bar is hidden while the view is open), and the view's own «Згорнути» is
    // an action with no state of its own (018 FR-002).
    await expect(toggle(page)).toHaveAttribute('aria-controls', /.+/)
    await toggle(page).focus()
    await page.keyboard.press('Enter')
    await expect(collapseButton(page)).toBeVisible()
    await expect(collapseButton(page)).toHaveAccessibleName('Згорнути програвач')
    await expect(collapseButton(page)).not.toHaveAttribute('aria-expanded', /.*/)
    await expect(toggle(page)).toHaveCount(0)

    const expanded = await view(page)
    await expect(expanded).toBeVisible()
    await expect(expanded.getByRole('heading', { name: 'Вступ', exact: true })).toBeVisible()
    await expect(expanded).toContainText('Стратегія і тактика лідерства')
    await expect(expanded).toContainText('Джоко Віллінк')

    const slider = expanded.getByRole('slider', { name: 'Позиція в розділі' })
    await expect(slider).toHaveCount(1)
    await expect(slider).toHaveAttribute('step', '10')
    await expect(slider).toHaveAttribute('aria-valuetext', /^\d+ секунд\S* з 27 хвилин 40 секунд$/)
    await expect(expanded.locator('.player__times')).toHaveAttribute('aria-hidden', 'true')
    await expect(expanded.locator('.player__times > span').nth(1)).toHaveText('1 з 8')

    await expect(button(expanded, 'Попередній розділ: Вступ, з початку')).toHaveCount(1)
    await expect(button(expanded, 'Назад на 10 секунд')).toHaveCount(1)
    await expect(button(expanded, 'Пауза')).toHaveCount(1)
    await expect(button(expanded, 'Вперед на 10 секунд')).toHaveCount(1)
    await expect(button(expanded, 'Наступний розділ: Частина 1, розділ 1')).toHaveCount(1)
    // The dock (011 FR-001): one group of equal items under the transport, in
    // this order, each named for its state. Saving to the library (008) is a
    // toggle among them and is not in the bar.
    const actions = expanded.getByRole('group', { name: 'Дії програвача' })
    await expect(actions.getByRole('button')).toHaveCount(6)
    await expect(actions.getByRole('button')).toHaveText([
      '1×',
      'Таймер',
      'Нотатка',
      'Зберегти',
      'Крок',
      'Закрити',
    ])
    const names = [
      'Швидкість: 1×',
      'Таймер сну: вимкнено',
      'Нотатка',
      'Зберегти в мою бібліотеку',
      'Крок перемотки: назад 10 секунд, вперед 10 секунд',
      'Закрити книжку',
    ]
    for (const [at, name] of names.entries()) {
      await expect(actions.getByRole('button').nth(at)).toHaveAccessibleName(name)
    }
    for (const opens of [0, 1, 2, 4]) {
      await expect(actions.getByRole('button').nth(opens)).toHaveAttribute(
        'aria-haspopup',
        'dialog',
      )
      await expect(actions.getByRole('button').nth(opens)).toHaveAttribute('aria-expanded', 'false')
    }
    await expect(actions.getByRole('button').nth(3)).toHaveAttribute('aria-pressed', 'false')
    await expect(actions.getByRole('button').nth(4)).toHaveAccessibleName(/^Крок перемотки/)
    // Closing opens nothing and is no toggle (015 FR-013).
    await expect(actions.getByRole('button').last()).toHaveAccessibleName('Закрити книжку')
    await expect(actions.getByRole('button').last()).not.toHaveAttribute('aria-haspopup')
    await expect(actions.getByRole('button').last()).not.toHaveAttribute('aria-pressed')
    await expect(
      region.locator('.player__bar').getByRole('button', { name: /збере/i }),
    ).toHaveCount(0)

    // The canvas draws «Ще дії» and «Меню» for later features; neither exists
    // in any form, disabled included (006 FR-032). The sleep timer is 009's
    // (FR-029) and is named above and checked in player-sleep-timer.spec.ts;
    // saving to the library is 008's and is checked below.
    for (const later of [/ще дії/i, /меню/i]) {
      await expect(region.getByRole('button', { name: later })).toHaveCount(0)
      await expect(region.getByRole('link', { name: later })).toHaveCount(0)
      await expect(region.getByRole('menuitem', { name: later })).toHaveCount(0)
    }

    // Signed in, the chapter list sits under a tab bar (011 FR-009) and has no
    // heading of its own; «Розділи» is the tab selected on opening.
    await expect(
      expanded.getByRole('tablist', { name: 'Розділи, нотатки та історія' }),
    ).toBeVisible()
    await expect(expanded.getByRole('tab', { name: 'Розділи' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(expanded.getByRole('tabpanel', { name: 'Розділи' })).toBeVisible()
    for (const title of CHAPTERS) {
      await expect(button(expanded, title)).toHaveCount(1)
      await expect(button(expanded, title)).toHaveAccessibleDescription(/^\d+ (год|хв)/)
    }
    await expect(expanded.locator('button[aria-current="true"]')).toHaveAccessibleName('Вступ')

    // While expanded, the bar is not shown at all (018 FR-001): none of its controls
    // is in the accessibility tree, and the volume is the view's, never the bar's as
    // well (015 FR-008, FR-009).
    await expect(region.locator('.player__bar')).toBeHidden()
    await expect(region.locator('.player__bar').getByRole('button')).toHaveCount(0)
    await expect(
      region.locator('.player__bar').getByRole('group', { name: 'Гучність' }),
    ).toHaveCount(0)
    await expect(expanded.getByRole('group', { name: 'Гучність', exact: true })).toHaveCount(1)
    // «Згорнути програвач» is the one name three controls share, on purpose (018 round 2, T054): the
    // top left one, the pill beside the volume and the ghost at the corner.
    const expandedControls = await controlsInTree(page)

    expect(
      expandedControls.filter((name) => name === 'button "Згорнути програвач"'),
      'three ways to collapse',
    ).toHaveLength(3)
    expect(
      duplicates(expandedControls.filter((name) => name !== 'button "Згорнути програвач"')),
      'no other control twice, expanded',
    ).toEqual([])
  })

  test('draws every icon as the canvas does, at its size', async ({ page }) => {
    await startChapter(page, 'Вступ')
    const region = player(page)

    // contracts/icons.md, verbatim: the paths, the skip number, and the size
    // and stroke each icon is drawn at where it sits (006 FR-020, FR-021).
    const BACK = ['M3 12a9 9 0 1 0 3-6.7', 'M3 4v5h5']
    const FORWARD = ['M21 12a9 9 0 1 1-3-6.7', 'M21 4v5h-5']
    const PAUSE = ['rect 6 5 4 14 1', 'rect 14 5 4 14 1']

    async function drawn(control: Locator) {
      return control.locator('svg').evaluate((svg) => ({
        shapes: [...svg.children]
          .filter((child) => child.tagName !== 'text')
          .map((child) =>
            child.tagName === 'path'
              ? child.getAttribute('d')
              : child.tagName === 'rect'
                ? ['rect', 'x', 'y', 'width', 'height', 'rx']
                    .map((name, index) => (index === 0 ? name : child.getAttribute(name)))
                    .join(' ')
                : `${child.tagName} ${child.getAttribute('cx')} ${child.getAttribute('cy')} ${child.getAttribute('r')}`,
          ),
        number: svg.querySelector('text')?.textContent ?? null,
        size: svg.getAttribute('width'),
        stroke: svg.getAttribute('stroke-width'),
        hidden: svg.getAttribute('aria-hidden'),
        focusable: svg.getAttribute('focusable'),
      }))
    }

    const bar = region.locator('.player__bar')
    expect(await drawn(button(bar, 'Назад на 10 секунд'))).toEqual({
      shapes: BACK,
      number: '10',
      size: '24',
      stroke: '2',
      hidden: 'true',
      focusable: 'false',
    })
    expect(await drawn(button(bar, 'Вперед на 10 секунд'))).toMatchObject({
      shapes: FORWARD,
      number: '10',
      size: '24',
      stroke: '2',
    })
    expect(await drawn(button(bar, 'Пауза'))).toMatchObject({ shapes: PAUSE, size: '22' })
    expect(await drawn(toggle(page))).toMatchObject({ shapes: ['M6 15l6-6 6 6'], size: '22' })
    expect(await drawn(bar.locator('.player__rate'))).toMatchObject({
      shapes: ['M4 17a8 8 0 1 1 16 0', 'M12 17l4-5'],
      size: '22',
    })

    await button(bar, 'Пауза').click()
    expect(await drawn(button(bar, 'Відтворити'))).toMatchObject({
      shapes: ['M7 4.5v15l12.5-7.5z'],
      size: '22',
    })

    const expanded = await expand(page)
    expect(await drawn(collapseButton(page))).toMatchObject({
      shapes: ['M6 9l6 6 6-6'],
      size: '22',
    })
    expect(await drawn(button(expanded, 'Назад на 10 секунд'))).toMatchObject({
      shapes: BACK,
      number: '10',
      size: '30',
      stroke: '1.8',
    })
    expect(await drawn(button(expanded, 'Вперед на 10 секунд'))).toMatchObject({
      shapes: FORWARD,
      number: '10',
      size: '30',
      stroke: '1.8',
    })
    expect(await drawn(button(expanded, 'Відтворити'))).toMatchObject({
      shapes: ['M7 4.5v15l12.5-7.5z'],
      size: '32',
    })
    expect(await drawn(button(expanded, 'Попередній розділ: Вступ, з початку'))).toMatchObject({
      shapes: ['M6 5h2v14H6zM20 5v14L9 12z'],
      size: '26',
    })
    expect(await drawn(button(expanded, 'Наступний розділ: Частина 1, розділ 1'))).toMatchObject({
      shapes: ['M16 5h2v14h-2zM4 5v14l11-7z'],
      size: '26',
    })
    const dock = expanded.getByRole('group', { name: 'Дії програвача' })
    const speedItem = await drawn(dock.getByRole('button', { name: /^Швидкість: / }))
    expect(speedItem).toMatchObject({
      shapes: ['M4 17a8 8 0 1 1 16 0', 'M12 17l4-5'],
      size: '22',
    })

    const skipStep = await drawn(dock.getByRole('button', { name: /^Крок перемотки: / }))
    expect(skipStep.size).toBe('22')
    expect(skipStep.shapes).toEqual([
      'M4 7h10M18 7h2M4 17h2M10 17h10',
      'circle 16 7 2',
      'circle 8 17 2',
    ])

    await dock.getByRole('button', { name: /^Крок перемотки: / }).click()
    const sheet = page.getByRole('dialog', { name: 'Крок перемотки' })
    expect(await drawn(button(sheet, 'Закрити'))).toMatchObject({
      shapes: ['M18 6 6 18', 'm6 6 12 12'],
      size: '20',
    })
    await page.keyboard.press('Escape')

    // The number is set in the site's own face, not a fallback (FR-021).
    const face = await expanded
      .locator('.skip-icon__number')
      .first()
      .evaluate(async (text) => {
        await document.fonts.ready
        return {
          family: getComputedStyle(text).fontFamily,
          weight: getComputedStyle(text).fontWeight,
          // The webfont itself, fetched and ready, rather than a family name
          // that would resolve to the fallback if the file never arrived.
          loaded: [...document.fonts].some(
            (font) => font.family.replace(/['"]/g, '') === 'Fixel Text' && font.status === 'loaded',
          ),
        }
      })
    expect(face.family).toMatch(/^['"]?Fixel Text['"]?,/)
    expect(face.weight).toBe('600')
    expect(face.loaded).toBe(true)
  })

  test('expanding puts focus on the heading and collapsing gives it back to the toggle, and the page behind is shut', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')

    const covered = page.locator('.site-header, #main, .site-footer')
    await expect(covered).toHaveCount(3)

    await toggle(page).focus()
    await page.keyboard.press('Enter')
    await expect(collapseButton(page)).toBeVisible()
    await expect(page.locator('.player__heading')).toBeFocused()

    for (const element of await covered.all()) {
      await expect(element).toHaveJSProperty('inert', true)
    }

    // The next Tab stays in the view, which follows the bar in source order.
    const expanded = await view(page)
    await page.keyboard.press('Tab')
    expect(await expanded.evaluate((element) => element.contains(document.activeElement))).toBe(
      true,
    )

    // Round the whole tab ring, both ways: nothing behind the view is reached.
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let step = 0; step < 24; step++) {
        await page.keyboard.press(key)

        const where = await page.evaluate((region) => {
          const active = document.activeElement

          if (active === null || active === document.body) {
            return 'nowhere'
          }

          return document.querySelector(region)!.contains(active) ? 'player' : active.outerHTML
        }, REGION)

        expect(['player', 'nowhere'], `${key} ${step + 1} stays in the player`).toContain(where)
      }
    }

    // Escape inside the view collapses it, and focus goes back to the toggle
    // rather than being left on a control that is no longer there.
    await expanded.getByRole('slider', { name: 'Позиція в розділі' }).focus()
    await page.keyboard.press('Escape')
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(expanded).toBeHidden()
    await expect(toggle(page)).toBeFocused()
    for (const element of await covered.all()) {
      await expect(element).toHaveJSProperty('inert', false)
    }

    // «Згорнути» does the same, by a press.
    await page.keyboard.press('Enter')
    await expect(collapseButton(page)).toBeVisible()
    await collapseButton(page).click()
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(toggle(page)).toBeFocused()

    // Outside the player Escape is not the player's: with focus nowhere, it
    // leaves the view open.
    await page.keyboard.press('Enter')
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    await page.keyboard.press('Escape')
    await expect(collapseButton(page)).toBeVisible()
  })

  test('following «Увійти» from the view closes it, so the sign-in form can be reached', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    const expanded = await expand(page)

    // The session ending elsewhere, with the view open: the next grant answers
    // 401, and the session read that follows finds nobody signed in.
    await page.route(GRANT, (route) => route.fulfill({ status: 401 }))
    await page.route(SESSION, (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { signedIn: false, email: null, isVerifiedBeneficiary: false } })
        : route.fallback(),
    )
    await button(expanded, 'Наступний розділ: Частина 1, розділ 1').click()
    await expect(player(page)).toContainText('Сеанс завершився. Увійдіть, щоб слухати далі.')

    const covered = page.locator('.site-header, #main, .site-footer')
    for (const element of await covered.all()) {
      await expect(element).toHaveJSProperty('inert', true)
    }

    await player(page).getByRole('link', { name: 'Увійти', exact: true }).click()
    await expect(page).toHaveURL(/\/sign-in\?returnTo=/)

    // The view is closed and the page it led to is no longer behind it.
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(expanded).toBeHidden()
    for (const element of await covered.all()) {
      await expect(element).toHaveJSProperty('inert', false)
    }

    const address = page.getByLabel('Адреса електронної пошти')
    await address.click()
    await expect(address).toBeFocused()
  })

  test('skips 10 seconds each way, stopping at the chapter start', async ({ page }) => {
    await startChapter(page, 'Вступ')
    const region = player(page)

    await playFrom(page, 100)
    await button(region, 'Вперед на 10 секунд').click()
    await expect.poll(async () => (await audio(page)).currentTime).toBeGreaterThanOrEqual(110)
    expect((await audio(page)).currentTime).toBeLessThan(114)
    await expect.poll(async () => (await audio(page)).paused).toBe(false)

    await playFrom(page, 200)
    await button(region, 'Назад на 10 секунд').click()
    await expect.poll(async () => (await audio(page)).currentTime).toBeLessThan(194)
    expect((await audio(page)).currentTime).toBeGreaterThanOrEqual(190)
    await expect.poll(async () => (await audio(page)).paused).toBe(false)

    // Less than 10 seconds played: to the chapter's start, and no further.
    await playFrom(page, 3)
    await button(region, 'Назад на 10 секунд').click()
    await expect.poll(async () => (await audio(page)).currentTime).toBeLessThan(2.5)
    await expect(region).toContainText('Вступ')
    await expect.poll(async () => (await audio(page)).paused).toBe(false)
  })

  test('skipping forward with less than 10 seconds left starts the next chapter', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    const said = await recordAnnouncements(page)

    await playNearTheEnd(page, 5)
    const starts = await chapterStarts(page)
    await button(player(page), 'Вперед на 10 секунд').click()

    await expectNewChapterPlaying(page, starts)
    expect((await audio(page)).currentTime).toBeLessThan(5)
    await expect(player(page)).toContainText('Частина 1, розділ 1')
    expect(await said()).toEqual(['Розділ: Частина 1, розділ 1'])
  })

  test('skipping forward on the last chapter goes to its end, and the book ends', async ({
    page,
  }) => {
    await startChapter(page, 'Частина 2, розділ 4')

    await playNearTheEnd(page, 5)
    await button(player(page), 'Вперед на 10 секунд').click()

    await expect(announcements(page)).toHaveText('Книжку завершено.', { timeout: 10_000 })
    await expect.poll(async () => (await audio(page)).paused).toBe(true)
    await expect(player(page)).toContainText('Книжку завершено.')
  })

  test('previous restarts the first chapter; next and previous start theirs, announced', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    const said = await recordAnnouncements(page)
    const expanded = await expand(page)

    // Previous on the first chapter restarts it from its beginning.
    await playFrom(page, 60)
    let starts = await chapterStarts(page)
    const previous = button(expanded, 'Попередній розділ: Вступ, з початку')
    await previous.focus()
    await page.keyboard.press('Enter')
    await expectNewChapterPlaying(page, starts)
    expect((await audio(page)).currentTime).toBeLessThan(5)
    await expect(expanded.getByRole('heading', { level: 2 }).first()).toHaveText('Вступ')
    await expect(previous).toBeFocused()

    // Next starts the following chapter from its beginning, announced, and
    // the control keeps focus under its new name.
    starts = await chapterStarts(page)
    const next = button(expanded, 'Наступний розділ: Частина 1, розділ 1')
    await next.focus()
    await page.keyboard.press('Enter')
    await expectNewChapterPlaying(page, starts)
    expect((await audio(page)).currentTime).toBeLessThan(5)
    await expect(expanded.getByRole('heading', { level: 2 }).first()).toHaveText(
      'Частина 1, розділ 1',
    )
    await expect(expanded.locator('.player__times > span').nth(1)).toHaveText('2 з 8')
    await expect(expanded.locator('button[aria-current="true"]')).toHaveAccessibleName(
      'Частина 1, розділ 1',
    )
    await expect(page.locator('.player__transport--large button').last()).toBeFocused()
    await expect(page.locator('.player__transport--large button').last()).toHaveAccessibleName(
      'Наступний розділ: Частина 1, розділ 2',
    )
    await expect(page.locator('.player__transport--large button').first()).toHaveAccessibleName(
      'Попередній розділ: Вступ',
    )

    // And previous goes back to the chapter before, from its beginning.
    await playFrom(page, 60)
    starts = await chapterStarts(page)
    await button(expanded, 'Попередній розділ: Вступ').click()
    await expectNewChapterPlaying(page, starts)
    expect((await audio(page)).currentTime).toBeLessThan(5)
    await expect(expanded.getByRole('heading', { level: 2 }).first()).toHaveText('Вступ')

    // Each chapter button is a jump (012 clarification Q2), so each chapter
    // announcement carries the way back, in the same breath.
    expect(await said()).toEqual([
      expect.stringMatching(/^Розділ: Вступ\. Можна повернутися до \d+:\d\d\.$/),
      expect.stringMatching(
        /^Розділ: Частина 1, розділ 1\. Можна повернутися до \d+:\d\d, Вступ\.$/,
      ),
      expect.stringMatching(
        /^Розділ: Вступ\. Можна повернутися до \d+:\d\d, Частина 1, розділ 1\.$/,
      ),
    ])

    // The view stayed open throughout.
    await expect(collapseButton(page)).toBeVisible()
  })

  test('next on the last chapter says there is none, keeps focus and does nothing', async ({
    page,
  }) => {
    await startChapter(page, 'Частина 2, розділ 3')
    const expanded = await expand(page)

    // Focus is on next as the last chapter starts: it is renamed, not removed.
    const starts = await chapterStarts(page)
    const next = page.locator('.player__transport--large button').last()
    await expect(next).toHaveAccessibleName('Наступний розділ: Частина 2, розділ 4')
    await next.focus()
    await page.keyboard.press('Enter')
    await expectNewChapterPlaying(page, starts)

    await expect(next).toHaveAccessibleName('Наступного розділу немає')
    await expect(next).toHaveAttribute('aria-disabled', 'true')
    await expect(next).toBeFocused()

    const said = await recordAnnouncements(page)
    const started = await chapterStarts(page)
    const before = await audio(page)

    await page.keyboard.press('Enter')
    await page.keyboard.press('Space')
    // Forced: Playwright counts aria-disabled as not actionable, and the point
    // is that a pointer reaching it anyway does nothing.
    await next.click({ force: true })
    await page.waitForTimeout(1_000)

    const after = await audio(page)
    expect(await chapterStarts(page), 'nothing started').toBe(started)
    expect(after.src).toBe(before.src)
    expect(after.currentTime).toBeGreaterThanOrEqual(before.currentTime)
    expect(after.paused).toBe(false)
    await expect(next).toBeFocused()
    await expect(expanded.getByRole('heading', { level: 2 }).first()).toHaveText(
      'Частина 2, розділ 4',
    )
    expect(await said()).toEqual([])
  })

  test('on a one-chapter book, previous and next say there is none and do nothing', async ({
    page,
  }) => {
    const book = await seedSingleChapterBook()

    try {
      await openBook(page, `/books/${book.slug}`)
      await page.getByRole('main').locator('.listen__button').click()
      await expectPlaying(page)
      await expect(player(page)).toContainText(book.chapterTitle)

      const expanded = await expand(page)
      await playFrom(page, 30)

      const previous = button(expanded, 'Попереднього розділу немає')
      const next = button(expanded, 'Наступного розділу немає')
      await expect(previous).toHaveAttribute('aria-disabled', 'true')
      await expect(next).toHaveAttribute('aria-disabled', 'true')

      const said = await recordAnnouncements(page)
      const starts = await chapterStarts(page)
      const src = (await audio(page)).src

      // Focusable, in the tab order: the slider, then previous.
      await page.locator('.player__heading').focus()
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await expect(previous).toBeFocused()
      await page.keyboard.press('Enter')
      await page.keyboard.press('Space')
      await expect(previous).toBeFocused()

      await next.focus()
      await expect(next).toBeFocused()
      await page.keyboard.press('Enter')
      await page.keyboard.press('Space')
      await expect(next).toBeFocused()

      await page.waitForTimeout(1_000)
      const now = await audio(page)
      expect(await chapterStarts(page), 'nothing started').toBe(starts)
      expect(now.src).toBe(src)
      expect(now.currentTime, 'neither restarted the chapter').toBeGreaterThan(30)
      expect(now.paused).toBe(false)
      expect(await said()).toEqual([])
    } finally {
      await clearSingleChapterBook(book)
    }
  })

  test('the position slider moves 10 and 60 seconds, in words, and holds still while focused', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    const expanded = await expand(page)
    const slider = expanded.getByRole('slider', { name: 'Позиція в розділі' })
    const total = 1660

    /** The second its words name: they come from the real position, the knob from the grid. */
    async function said(): Promise<number> {
      const words = await slider.getAttribute('aria-valuetext')
      const seconds = Array.from({ length: total + 1 }, (_, index) => index).find(
        (candidate) => positionInWords(candidate, total) === words,
      )
      expect(seconds, `"${words}" names a second of the chapter`).toBeDefined()
      return seconds!
    }

    /** The knob is on the 10 s grid, at most 5 s from the real position. */
    async function expectKnobNear(seconds: number) {
      expect(Math.abs(Number(await slider.inputValue()) - seconds)).toBeLessThanOrEqual(5)
    }

    await playFrom(page, 101)

    // Focused, it says where playback was, to the second rather than snapped
    // to the grid, and stays there while it plays on.
    await page.locator('.player__heading').focus()
    await page.keyboard.press('Tab')
    await expect(slider).toBeFocused()
    const frozenSeconds = await said()
    expect(frozenSeconds).toBeGreaterThanOrEqual(101)
    expect(frozenSeconds).toBeLessThan(106)
    const frozen = positionInWords(frozenSeconds, total)
    const frozenValue = await slider.inputValue()
    await expectKnobNear(frozenSeconds)

    const timeBefore = (await audio(page)).currentTime
    await page.waitForTimeout(2_500)
    expect((await audio(page)).currentTime).toBeGreaterThan(timeBefore + 1.5)
    await expect(slider).toHaveAttribute('aria-valuetext', frozen)
    await expect(slider).toHaveValue(frozenValue)

    // Arrows exactly 10 seconds from the real position, not to the next mark
    // on the grid, and the page keys 60; the seek follows.
    const steps: [string, number][] = [
      ['ArrowRight', frozenSeconds + 10],
      ['ArrowUp', frozenSeconds + 20],
      ['PageUp', frozenSeconds + 80],
      ['PageDown', frozenSeconds + 20],
      ['ArrowDown', frozenSeconds + 10],
      ['ArrowLeft', frozenSeconds],
    ]

    for (const [key, seconds] of steps) {
      await page.keyboard.press(key)
      await expect(slider, `${key} moves to ${seconds}`).toHaveAttribute(
        'aria-valuetext',
        positionInWords(seconds, total),
      )
      await expectKnobNear(seconds)
      await expect.poll(async () => (await audio(page)).currentTime).toBeGreaterThanOrEqual(seconds)
      expect((await audio(page)).currentTime).toBeLessThan(seconds + 4)
    }

    // Still focused, playback moves neither the value nor its words.
    await page.waitForTimeout(2_500)
    await expect(slider).toHaveValue(frozenValue)
    await expect(slider).toHaveAttribute('aria-valuetext', frozen)
    await expect(slider).toBeFocused()

    // It catches up once focus leaves.
    await page.keyboard.press('Shift+Tab')
    await expect(slider).not.toHaveAttribute('aria-valuetext', frozen)
    await expect.poll(said).toBeGreaterThan(frozenSeconds)
  })

  test("End reaches the chapter's exact end, though it is not on the 10 s grid", async ({
    page,
  }) => {
    await startChapter(page, 'Частина 2, розділ 4')
    const expanded = await expand(page)
    const slider = expanded.getByRole('slider', { name: 'Позиція в розділі' })

    // Paused, so reaching the end does not finish the book under the test.
    await button(expanded, 'Пауза').click()
    await expect.poll(async () => (await audio(page)).paused).toBe(true)

    const end = Math.floor((await audio(page)).duration)
    expect(end % 10, 'a chapter whose end is not a multiple of 10').not.toBe(0)
    const top = Math.ceil(end / 10) * 10
    await expect(slider).toHaveAttribute('max', String(top))

    await slider.focus()
    await page.keyboard.press('End')

    // The knob goes to the top of the grid; the seek and the words stop at
    // the real end.
    await expect(slider).toHaveValue(String(top))

    // A variable bit rate recording's duration is an estimate that the browser
    // refines as it loads (6757 became 6759 under load). The slider holds
    // what End chose as «the end», not as the length of that moment, so the
    // words follow the refinement: elapsed and total are both the length as it
    // is when they are read, and never «1:52:37 з 1:52:39».
    await expect
      .poll(async () => {
        const now = Math.floor((await audio(page)).duration)

        return (await slider.getAttribute('aria-valuetext')) === positionInWords(now, now)
      })
      .toBe(true)

    // The element itself went to the end it knew when End was pressed, which
    // is the real end and not the top of the grid, and no further than the
    // length it has settled on.
    const final = (await audio(page)).duration
    await expect.poll(async () => (await audio(page)).currentTime).toBeGreaterThanOrEqual(end)
    expect((await audio(page)).currentTime).toBeLessThanOrEqual(final)
  })

  test('a seek near the end of the longest chapter plays within 3 seconds', async ({ page }) => {
    await startChapter(page, 'Частина 1, розділ 1')
    const expanded = await expand(page)
    const slider = expanded.getByRole('slider', { name: 'Позиція в розділі' })

    await expect
      .poll(async () => (await audio(page)).duration, { timeout: 10_000 })
      .toBeGreaterThan(11_040)

    // From the moment the slider says where to, to the element playing there.
    await page.evaluate(() => {
      const element = document.querySelector('audio')!
      const marks = window as unknown as { __askedAt?: number; __playingAt?: number }

      document
        .querySelector<HTMLInputElement>('.player__view .player__slider')!
        .addEventListener('change', () => (marks.__askedAt ??= performance.now()), {
          capture: true,
        })
      element.addEventListener('timeupdate', () => {
        if (marks.__askedAt !== undefined && !element.paused && element.currentTime > 11_040.2) {
          marks.__playingAt ??= performance.now()
        }
      })
    })

    await slider.fill('11040')

    // SC-002.
    const elapsed = await page.waitForFunction(
      () => {
        const marks = window as unknown as { __askedAt?: number; __playingAt?: number }
        return marks.__playingAt !== undefined && marks.__askedAt !== undefined
          ? marks.__playingAt - marks.__askedAt
          : false
      },
      undefined,
      { timeout: 10_000 },
    )
    expect(await elapsed.jsonValue()).toBeLessThan(3_000)

    const now = await audio(page)
    expect(now.currentTime).toBeGreaterThan(11_040)
    expect(now.currentTime).toBeLessThan(11_046)
    expect(now.paused).toBe(false)
  })

  test('speed holds across a chapter change and a reload, with pitch preserved', async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')

    await chooseSpeed(page, '1,75×')
    await expect
      .poll(async () => {
        const { playbackRate, preservesPitch } = await audio(page)
        return { playbackRate, preservesPitch }
      })
      .toEqual({ playbackRate: 1.75, preservesPitch: true })
    expect(await page.evaluate(() => localStorage.getItem('voxlib.playbackRate'))).toBe('1.75')

    // A chapter change puts a new address on the element; the speed goes back on.
    const expanded = await expand(page)
    const starts = await chapterStarts(page)
    await button(expanded, 'Наступний розділ: Частина 1, розділ 1').click()
    await expectNewChapterPlaying(page, starts)
    const changed = await audio(page)
    expect({ rate: changed.playbackRate, pitch: changed.preservesPitch }).toEqual({
      rate: 1.75,
      pitch: true,
    })
    await expect(
      expanded.getByRole('group', { name: 'Дії програвача' }).getByRole('button', {
        name: 'Швидкість: 1,75×',
      }),
    ).toBeVisible()

    // A reload, before the next start: remembered on this device.
    await page.reload()
    await waitForHydration(page)
    await expect(page.locator('.session-menu__slot[data-session="signedIn"]')).toBeVisible()
    await expect(player(page)).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('voxlib.playbackRate'))).toBe('1.75')

    await page.getByRole('main').locator('.listen__button').click()
    await expectPlaying(page)
    // The listen button opened the full player (014 FR-006); the bar's own speed button is read folded.
    await collapsePlayer(page)
    const reloaded = await audio(page)
    expect({ rate: reloaded.playbackRate, pitch: reloaded.preservesPitch }).toEqual({
      rate: 1.75,
      pitch: true,
    })
    await expect(player(page).locator('.player__bar .player__rate')).toHaveAccessibleName(
      'Швидкість: 1,75×',
    )
  })

  test("the view's chapter list starts a chapter from its beginning and stays open", async ({
    page,
  }) => {
    await startChapter(page, 'Вступ')
    const said = await recordAnnouncements(page)
    const expanded = await expand(page)
    await playFrom(page, 60)

    const starts = await chapterStarts(page)
    const target = button(expanded, 'Частина 1, розділ 2')
    await target.focus()
    await page.keyboard.press('Enter')

    await expectNewChapterPlaying(page, starts)
    expect((await audio(page)).currentTime).toBeLessThan(5)
    await expect(target).toHaveAttribute('aria-current', 'true')
    await expect(expanded.locator('button[aria-current="true"]')).toHaveCount(1)
    await expect(target).toBeFocused()
    await expect(collapseButton(page)).toBeVisible()
    await expect(expanded.getByRole('heading', { level: 2 }).first()).toHaveText(
      'Частина 1, розділ 2',
    )
    // A chapter picked from the list is a jump (012 FR-001): the way back is
    // said with the chapter, once.
    expect(await said()).toEqual([
      expect.stringMatching(
        /^Розділ: Частина 1, розділ 2\. Можна повернутися до \d+:\d\d, Вступ\.$/,
      ),
    ])

    // The book page's list follows the player (FR-040), behind the view.
    await page.keyboard.press('Escape')
    await expect(page.getByRole('main').locator('li[aria-current="true"]')).toContainText(
      'Частина 1, розділ 2',
    )
  })

  test('says nothing while time passes, only the chapter changing', async ({ page }) => {
    await startChapter(page, 'Вступ')

    // Nothing inside the region can speak on its own.
    await expect(
      page.locator(
        `${REGION} :is([aria-live], [role="status"], [role="alert"], [role="log"], [role="timer"], [role="marquee"])`,
      ),
    ).toHaveCount(0)

    const said = await recordAnnouncements(page)

    await page.waitForTimeout(3_000)
    const expanded = await expand(page)

    // With a sleep timer counting, as well (009 FR-024): choosing it and the
    // dock item's countdown say nothing.
    await expanded.getByRole('button', { name: /^Таймер сну: / }).click()
    await page
      .getByRole('dialog', { name: 'Таймер сну' })
      .getByRole('radio', { name: '15 хв', exact: true })
      .click({ force: true })
    await expect(expanded.getByRole('button', { name: /^Таймер сну: ще/ })).toBeVisible()

    await expanded.getByRole('slider', { name: 'Позиція в розділі' }).focus()
    await page.waitForTimeout(3_000)
    await page.locator('.player__heading').focus()
    await page.waitForTimeout(2_000)
    expect(await said(), 'nothing while it plays').toEqual([])

    const starts = await chapterStarts(page)
    await button(expanded, 'Наступний розділ: Частина 1, розділ 1').click()
    await expectNewChapterPlaying(page, starts)
    await page.waitForTimeout(2_000)
    // The next chapter is a jump, so its announcement carries the way back (012).
    expect(await said()).toEqual([
      expect.stringMatching(
        /^Розділ: Частина 1, розділ 1\. Можна повернутися до \d+:\d\d, Вступ\.$/,
      ),
    ])
  })

  // 018 round 2, T056: «2 з 8» is centred under the slider whatever the lengths of the times.
  for (const [title, long] of [
    ['Вступ', false],
    ['Частина 1, розділ 1', true],
  ] as const) {
    test(`the chapter counter is centred under the slider with ${long ? 'a long' : 'a short'} elapsed time`, async ({
      page,
    }) => {
      await startChapter(page, title)
      const expanded = await expand(page)

      if (long) {
        // The end of a three hour chapter: «3:05:…» on the left and «-0:00» on the right.
        await expanded.getByRole('slider', { name: 'Позиція в розділі' }).focus()
        await page.keyboard.press('End')
      }

      const times = expanded.locator('.player__times > span')

      await expect(times.nth(1)).toHaveText(long ? '2 з 8' : '1 з 8')

      if (long) {
        expect((await times.nth(0).textContent())!.length).toBeGreaterThan(5)
      }

      const counter = (await times.nth(1).boundingBox())!
      const slider = (await expanded.locator('.player__slider').boundingBox())!

      expect(
        Math.abs(counter.x + counter.width / 2 - (slider.x + slider.width / 2)),
        'the counter is under the middle of the slider',
      ).toBeLessThanOrEqual(1)
    })
  }

  test('has no critical or serious violations with the view expanded', async ({ page }) => {
    await startChapter(page, 'Вступ')
    await expand(page)

    const { violations } = await new AxeBuilder({ page }).analyze()

    expect(
      violations
        .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
        .map((violation) => `${violation.id}: ${violation.help}`),
    ).toEqual([])
  })
})
