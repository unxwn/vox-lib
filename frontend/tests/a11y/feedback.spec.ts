import { expect, test, type Page, type Route } from '@playwright/test'
import { expectNoBlockingViolations } from './account-support'
import { signIn } from './session-fixture'
import { waitForHydration } from './support'

/**
 * The feedback page (007 US1): three kinds of message, one form, and a
 * confirmation. The wording asserted here is the wording of
 * specs/007-feedback-form/contracts/ui.md.
 *
 * Every send that is not the subject of a test is fulfilled by `page.route`,
 * so this file writes nothing to the owner's mailbox. The one spec that sends
 * for real is feedback-mail.spec.ts.
 */

const HEADING = 'Напишіть нам'
const SEND = 'Надіслати повідомлення'

async function openFromFooter(page: Page) {
  await page.goto('/about')
  await waitForHydration(page)
  await page.getByRole('contentinfo').getByRole('link', { name: 'Написати нам' }).click()
  await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeFocused()
}

async function openDirect(page: Page) {
  await page.goto('/feedback')
  await waitForHydration(page)
  await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeVisible()
}

/** Answers every send with 202, and counts them. */
async function acceptSends(page: Page) {
  const bodies: unknown[] = []

  await page.route('**/api/feedback', async (route) => {
    bodies.push(route.request().postDataJSON())
    await route.fulfill({ status: 202 })
  })

  return bodies
}

/** Holds a send until released, so the page can be looked at while it waits. */
async function holdSends(page: Page) {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })

  await page.route('**/api/feedback', async (route: Route) => {
    await gate
    await route.fulfill({ status: 202 })
  })

  return release
}

async function press(page: Page, name: string) {
  const button = page.getByRole('button', { name, exact: true })

  // From the keyboard, as a person using a screen reader would.
  await button.focus()
  await page.keyboard.press('Enter')
}

test.describe('arriving', () => {
  test('from the footer, focus lands on the heading and the first Tab reaches the kind group', async ({
    page,
  }) => {
    await openFromFooter(page)

    await page.keyboard.press('Tab')

    await expect(page.getByRole('radio', { name: 'Ідея' })).toBeFocused()
    await expect(page.getByRole('group', { name: 'Про що ви пишете?' })).toBeVisible()
  })

  test('an idea is the kind chosen until the person chooses another', async ({ page }) => {
    await openDirect(page)

    await expect(page.getByRole('radio', { name: 'Ідея' })).toBeChecked()
    await expect(page.getByRole('radio', { name: 'Побажання' })).not.toBeChecked()
    await expect(page.getByRole('radio', { name: 'Скарга' })).not.toBeChecked()
  })

  test('the document is not offered to search engines and has no trail', async ({ page }) => {
    await openDirect(page)

    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      'content',
      'noindex, nofollow',
    )
    await expect(page).toHaveTitle('Напишіть нам · AUDIO library')
    await expect(page.getByRole('navigation', { name: 'Навігаційний ланцюжок' })).toHaveCount(0)
  })

  test('the privacy note comes before the send button (FR-023)', async ({ page }) => {
    await openDirect(page)

    const note = page.getByText(
      'Ми зберігаємо повідомлення 90 днів, а потім видаляємо. Адресу для відповіді використаємо лише для того, щоб відповісти вам.',
    )

    await expect(note).toBeVisible()

    // Directly before the send button, inside the form, so it is read first.
    const before = await note.evaluate(
      (element, send) =>
        Boolean(
          element.compareDocumentPosition(
            document.evaluate(
              `//button[normalize-space()="${send}"]`,
              document,
              null,
              XPathResult.FIRST_ORDERED_NODE_TYPE,
              null,
            ).singleNodeValue as Node,
          ) & Node.DOCUMENT_POSITION_FOLLOWING,
        ) && element.closest('form') !== null,
      SEND,
    )

    expect(before).toBe(true)
  })

  test('nothing from another origin is on the page', async ({ page }) => {
    await openDirect(page)

    await expect(page.locator('iframe')).toHaveCount(0)

    const foreign = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLScriptElement>('script[src]')]
        .map((script) => new URL(script.src, location.href))
        .filter((address) => address.origin !== location.origin)
        .map((address) => address.href),
    )

    expect(foreign, 'FR-028 allows no script from another origin').toEqual([])
  })
})

test.describe('the kinds', () => {
  test('each kind shows its own fields, focus stays on the radio, and typed values come back', async ({
    page,
  }) => {
    await openDirect(page)

    const idea = page.getByRole('radio', { name: 'Ідея' })
    const book = page.getByRole('radio', { name: 'Побажання' })
    const bug = page.getByRole('radio', { name: 'Скарга' })

    await expect(page.getByLabel('Ваша ідея чи пропозиція')).toBeVisible()
    await expect(page.getByLabel('Яку книжку ви хочете почути?')).toHaveCount(0)

    await page.getByLabel('Ваша ідея чи пропозиція').fill('Додайте таймер сну')
    await page.getByLabel('Адреса для відповіді (необов’язково)').fill('reader@example.com')

    await book.focus()
    await page.keyboard.press('Space')
    await expect(book).toBeFocused()
    await expect(page.getByLabel('Яку книжку ви хочете почути?')).toBeVisible()
    await expect(page.getByLabel('Автор (необов’язково)')).toBeVisible()
    await expect(page.getByLabel('Коментар (необов’язково)')).toBeVisible()
    await expect(page.getByLabel('Ваша ідея чи пропозиція')).toHaveCount(0)
    await page.getByLabel('Яку книжку ви хочете почути?').fill('Чорна рада')

    await bug.focus()
    await page.keyboard.press('Space')
    await expect(bug).toBeFocused()
    await expect(page.getByLabel('Що сталося?')).toBeVisible()
    await expect(page.getByLabel('Сторінка, де це сталося (необов’язково)')).toBeVisible()
    await expect(page.getByLabel('Яку книжку ви хочете почути?')).toHaveCount(0)

    // Back again: nothing typed was lost, and the reply address is common to all.
    await idea.focus()
    await page.keyboard.press('Space')
    await expect(page.getByLabel('Ваша ідея чи пропозиція')).toHaveValue('Додайте таймер сну')
    await expect(page.getByLabel('Адреса для відповіді (необов’язково)')).toHaveValue(
      'reader@example.com',
    )

    await book.focus()
    await page.keyboard.press('Space')
    await expect(page.getByLabel('Яку книжку ви хочете почути?')).toHaveValue('Чорна рада')
  })
})

test.describe('sending', () => {
  test('an idea, sent from the keyboard, ends on the confirmation with focus on its heading', async ({
    page,
  }) => {
    const bodies = await acceptSends(page)
    await openDirect(page)

    await page.getByLabel('Ваша ідея чи пропозиція').fill('Додайте таймер сну')
    await press(page, SEND)

    const heading = page.getByRole('heading', { level: 1, name: 'Дякуємо! Повідомлення надіслано' })
    await expect(heading).toBeFocused()
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.locator('main')).toContainText(
      'Ви не залишили адреси, тож ми не зможемо відповісти, але повідомлення прочитаємо.',
    )
    await expect(page.getByRole('link', { name: 'Повернутися до каталогу' })).toHaveAttribute(
      'href',
      '/books',
    )
    await expect(page.getByRole('button', { name: SEND })).toHaveCount(0)

    expect(bodies).toEqual([{ kind: 'idea', message: 'Додайте таймер сну', extra: '' }])
  })

  test('a book request names the book, and a reply address is named back', async ({ page }) => {
    const bodies = await acceptSends(page)
    await openDirect(page)

    await page.getByRole('radio', { name: 'Побажання' }).check()
    await page.getByLabel('Яку книжку ви хочете почути?').fill('Чорна рада')
    await page.getByLabel('Автор (необов’язково)').fill('Пантелеймон Куліш')
    await page.getByLabel('Адреса для відповіді (необов’язково)').fill('reader@example.com')
    await press(page, SEND)

    await expect(
      page.getByRole('heading', { level: 1, name: 'Дякуємо! Повідомлення надіслано' }),
    ).toBeFocused()
    await expect(page.locator('main')).toContainText('Ми записали ваше побажання: „Чорна рада“.')
    await expect(page.locator('main')).toContainText(
      'Якщо знадобиться відповідь, ми напишемо на адресу reader@example.com.',
    )

    expect(bodies).toEqual([
      {
        kind: 'bookRequest',
        bookTitle: 'Чорна рада',
        bookAuthor: 'Пантелеймон Куліш',
        message: '',
        replyEmail: 'reader@example.com',
        extra: '',
      },
    ])
  })

  test('a bug report is sent with its page and nothing of the other kinds', async ({ page }) => {
    const bodies = await acceptSends(page)
    await openDirect(page)

    // Typed under another kind first, to prove it is not sent.
    await page.getByRole('radio', { name: 'Побажання' }).check()
    await page.getByLabel('Яку книжку ви хочете почути?').fill('Лишнє')

    await page.getByRole('radio', { name: 'Скарга' }).check()
    await page.getByLabel('Що сталося?').fill('Звук пропав')
    await page.getByLabel('Сторінка, де це сталося (необов’язково)').fill('/books/x')
    await press(page, SEND)

    await expect(
      page.getByRole('heading', { level: 1, name: 'Дякуємо! Повідомлення надіслано' }),
    ).toBeFocused()

    expect(bodies).toEqual([{ kind: 'bug', message: 'Звук пропав', page: '/books/x', extra: '' }])
  })

  test('«Написати ще одне повідомлення» returns to an empty form with focus on the heading', async ({
    page,
  }) => {
    await acceptSends(page)
    await openDirect(page)

    await page.getByRole('radio', { name: 'Побажання' }).check()
    await page.getByLabel('Яку книжку ви хочете почути?').fill('Чорна рада')
    await press(page, SEND)
    await expect(page.getByRole('button', { name: 'Написати ще одне повідомлення' })).toBeVisible()

    await page.getByRole('button', { name: 'Написати ще одне повідомлення' }).click()

    await expect(page.getByRole('heading', { level: 1, name: HEADING })).toBeFocused()
    await expect(page.getByRole('radio', { name: 'Ідея' })).toBeChecked()
    await expect(page.getByLabel('Ваша ідея чи пропозиція')).toHaveValue('')
  })

  test('a double activation makes exactly one request', async ({ page }) => {
    let count = 0
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })

    await page.route('**/api/feedback', async (route) => {
      count += 1
      await gate
      await route.fulfill({ status: 202 })
    })
    await openDirect(page)

    await page.getByLabel('Ваша ідея чи пропозиція').fill('Додайте таймер сну')

    // Two submissions in one task, before the first re-render can disable the
    // button: what a double press or a bouncing key does.
    await page.evaluate(() => {
      const form = document.querySelector<HTMLFormElement>('.feedback__form')!
      form.requestSubmit()
      form.requestSubmit()
    })

    await expect(page.getByRole('button', { name: SEND })).toHaveAttribute('aria-disabled', 'true')
    await page.waitForTimeout(300)
    release()

    await expect(
      page.getByRole('heading', { level: 1, name: 'Дякуємо! Повідомлення надіслано' }),
    ).toBeVisible()
    expect(count).toBe(1)
  })

  test('while sending, the button refuses a second press and the progress is announced politely', async ({
    page,
  }) => {
    const release = await holdSends(page)
    await openDirect(page)

    await page.getByLabel('Ваша ідея чи пропозиція').fill('Додайте таймер сну')
    await press(page, SEND)

    const send = page.getByRole('button', { name: SEND })

    await expect(send).toHaveAttribute('aria-disabled', 'true')
    // Not `disabled`: focus stays on the button that was pressed.
    await expect(send).toBeFocused()
    await expect(page.locator('main').getByRole('status')).toHaveText('Надсилаємо повідомлення…')

    release()
    await expect(page.getByRole('heading', { level: 1, name: /Дякуємо/ })).toBeVisible()
  })
})

test.describe('refusals', () => {
  test('an empty send focuses the first failing field and says why', async ({ page }) => {
    const bodies = await acceptSends(page)
    await openDirect(page)

    await press(page, SEND)

    const message = page.getByLabel('Ваша ідея чи пропозиція')
    await expect(message).toBeFocused()
    await expect(message).toHaveAttribute('aria-invalid', 'true')
    await expect(message).toHaveAccessibleDescription(/Напишіть вашу ідею чи пропозицію\./)
    expect(bodies, 'nothing was sent').toEqual([])
  })

  test('the first failing field is the first in source order', async ({ page }) => {
    await openDirect(page)

    await page.getByRole('radio', { name: 'Побажання' }).check()
    await page.getByLabel('Адреса для відповіді (необов’язково)').fill('не адреса')
    await press(page, SEND)

    await expect(page.getByLabel('Яку книжку ви хочете почути?')).toBeFocused()
    await expect(page.getByLabel('Яку книжку ви хочете почути?')).toHaveAccessibleDescription(
      /Вкажіть назву книжки\./,
    )
    await expect(page.getByLabel('Адреса для відповіді (необов’язково)')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })

  test('a message that is too long is refused with its length and nothing is cut', async ({
    page,
  }) => {
    await openDirect(page)

    const message = page.getByLabel('Ваша ідея чи пропозиція')
    await message.fill('а'.repeat(4001))
    await press(page, SEND)

    await expect(message).toHaveAccessibleDescription(
      /Повідомлення задовге: не більше 4000 символів, зараз 4001\./,
    )
    expect(await message.inputValue()).toHaveLength(4001)
  })

  test('the API’s own sentence is shown on its field when the page let a message through', async ({
    page,
  }) => {
    await page.route('**/api/feedback', (route) =>
      route.fulfill({
        status: 400,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          title: 'Перевірте введені дані',
          status: 400,
          errors: { replyEmail: ['Це не схоже на адресу електронної пошти.'] },
        }),
      }),
    )
    await openDirect(page)

    await page.getByLabel('Ваша ідея чи пропозиція').fill('Ідея')
    await page.getByLabel('Адреса для відповіді (необов’язково)').fill('a@b')
    await press(page, SEND)

    const reply = page.getByLabel('Адреса для відповіді (необов’язково)')
    await expect(reply).toBeFocused()
    await expect(reply).toHaveAccessibleDescription(/Це не схоже на адресу електронної пошти\./)
  })
})

test.describe('failures', () => {
  const FAILED =
    'Не вдалося надіслати повідомлення. Перевірте з’єднання та спробуйте ще раз. Ваш текст залишився у формі.'

  for (const [name, handle] of [
    ['the network is down', (route: Route) => route.abort()],
    ['the server answers 500', (route: Route) => route.fulfill({ status: 500 })],
    [
      'the antiforgery check refuses twice',
      (route: Route) =>
        route.fulfill({
          status: 400,
          contentType: 'application/problem+json',
          body: JSON.stringify({ title: 'Запит відхилено', status: 400 }),
        }),
    ],
  ] as const) {
    test(`when ${name}, the alert says so, focus is on the button and the text is kept`, async ({
      page,
    }) => {
      await page.route('**/api/feedback', handle)
      await openDirect(page)

      await page.getByLabel('Ваша ідея чи пропозиція').fill('Додайте таймер сну')
      await press(page, SEND)

      await expect(page.locator('main').getByRole('alert')).toHaveText(FAILED)
      await expect(page.getByRole('button', { name: SEND })).toBeFocused()
      await expect(page.getByRole('button', { name: SEND })).toBeEnabled()
      await expect(page.getByLabel('Ваша ідея чи пропозиція')).toHaveValue('Додайте таймер сну')
    })
  }
})

test.describe('width', () => {
  test('nothing scrolls sideways at 320 px, in any state', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await acceptSends(page)
    await openDirect(page)

    const overflow = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

    expect(await overflow(), 'editing').toBeLessThanOrEqual(0)

    for (const kind of ['Побажання', 'Скарга', 'Ідея']) {
      await page.getByRole('radio', { name: kind }).check()
      expect(await overflow(), kind).toBeLessThanOrEqual(0)
    }

    // Every error shown at once, with a long reply address that cannot wrap.
    await page.getByRole('radio', { name: 'Побажання' }).check()
    await page.getByLabel('Адреса для відповіді (необов’язково)').fill('x'.repeat(300))
    await press(page, SEND)
    await expect(page.getByLabel('Яку книжку ви хочете почути?')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(await overflow(), 'with every error shown').toBeLessThanOrEqual(0)

    await page.getByLabel('Яку книжку ви хочете почути?').fill('Чорна рада')
    await page.getByLabel('Адреса для відповіді (необов’язково)').fill('reader@example.com')
    await press(page, SEND)
    await expect(page.getByRole('heading', { level: 1, name: /Дякуємо/ })).toBeVisible()
    expect(await overflow(), 'sent').toBeLessThanOrEqual(0)
  })
})

test.describe('accessibility', () => {
  test('axe finds nothing critical or serious in editing, with errors, sending and sent', async ({
    page,
  }) => {
    const release = await holdSends(page)
    await openDirect(page)

    await expectNoBlockingViolations(page, 'the feedback form')

    await press(page, SEND)
    await expect(page.getByLabel('Ваша ідея чи пропозиція')).toHaveAttribute('aria-invalid', 'true')
    await expectNoBlockingViolations(page, 'the feedback form with errors shown')

    await page.getByLabel('Ваша ідея чи пропозиція').fill('Додайте таймер сну')
    await press(page, SEND)
    await expect(page.getByRole('button', { name: SEND })).toHaveAttribute('aria-disabled', 'true')
    await expectNoBlockingViolations(page, 'the feedback form while sending')

    release()
    await expect(page.getByRole('heading', { level: 1, name: /Дякуємо/ })).toBeVisible()
    await expectNoBlockingViolations(page, 'the confirmation')
  })

  test('the same holds while signed in', async ({ page }) => {
    test.setTimeout(120_000)
    await acceptSends(page)

    await signIn(page)
    await openDirect(page)

    await expectNoBlockingViolations(page, 'the feedback form, signed in')

    await page.getByLabel('Ваша ідея чи пропозиція').fill('Додайте таймер сну')
    await press(page, SEND)
    await expect(page.getByRole('heading', { level: 1, name: /Дякуємо/ })).toBeVisible()
    await expectNoBlockingViolations(page, 'the confirmation, signed in')
  })
})

test.describe('the kind chips (021 FR-029)', () => {
  test('the arrow keys move the choice and the line under the chips follows it', async ({
    page,
  }) => {
    await openDirect(page)

    const description = page.locator('.feedback__description')

    await expect(description).toHaveText('Як зробити бібліотеку кращою.')
    await expect(
      page.getByRole('group', { name: 'Про що ви пишете?' }),
    ).toHaveAccessibleDescription('Як зробити бібліотеку кращою.')

    await page.getByRole('radio', { name: 'Ідея' }).focus()
    await page.keyboard.press('ArrowRight')

    await expect(page.getByRole('radio', { name: 'Побажання' })).toBeChecked()
    await expect(description).toHaveText('Книжка, яку ви хочете тут почути.')

    await page.keyboard.press('ArrowRight')

    await expect(page.getByRole('radio', { name: 'Скарга' })).toBeChecked()
    await expect(description).toHaveText('Щось не працює або працює не так.')
  })

  test('at 360 the three chips share one row, and at 320 none is cut short', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await openDirect(page)

    const tops = await page
      .locator('.feedback__option')
      .evaluateAll((labels) => labels.map((label) => Math.round(label.getBoundingClientRect().top)))

    expect(new Set(tops).size, 'one row at 360').toBe(1)

    await page.setViewportSize({ width: 320, height: 800 })

    const cut = await page
      .locator('.feedback__option')
      .evaluateAll(
        (labels) => labels.filter((label) => label.scrollWidth > label.clientWidth).length,
      )

    expect(cut, 'chips cut short at 320').toBe(0)
  })
})
