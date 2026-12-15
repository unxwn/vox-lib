import { ADDRESS } from '../feedback/draft.ts'

/**
 * What the account forms check on the page before a request is made (021 R3).
 * Pure, so Node's own test runner imports it. The API's answer wins whenever it
 * differs: these only keep the page from refusing what the API accepts, and
 * from asking for a round trip to learn what it already knows.
 */

/** The reason an address is refused on leaving the field, or nothing. An empty one is the submit's to say. */
export function checkAddress(value: string): string | undefined {
  const trimmed = value.trim()

  if (trimmed === '' || ADDRESS.test(trimmed)) {
    return undefined
  }

  return 'Перевірте адресу: вона має виглядати як name@example.com.'
}

/** How many characters the password still needs, counted in UTF-16 units as Identity counts them. */
export function passwordShortBy(value: string, minimumLength: number): number {
  return Math.max(0, minimumLength - value.length)
}

/** «символ», «символи», «символів» by the Ukrainian plural: 1, 2 to 4, and the rest, with 11 to 14 as the rest. */
export function symbolsWord(count: number): string {
  const lastTwo = count % 100
  const last = count % 10

  if (lastTwo >= 11 && lastTwo <= 14) {
    return `${count} символів`
  }

  if (last === 1) {
    return `${count} символ`
  }

  return last >= 2 && last <= 4 ? `${count} символи` : `${count} символів`
}
