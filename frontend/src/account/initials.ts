/**
 * The letters an avatar shows for an address (021 data-model §3). Pure, so Node's
 * own test runner imports it.
 *
 * The part before the last «@», its first letter or digit, then the first letter
 * or digit after the first «.», «_» or «-» in it, upper-cased for Ukrainian
 * («ґ» is «Ґ», and an «i» is never dotted by a Turkish rule). At most two.
 */
const WORD_CHARACTER = /[\p{L}\p{N}]/u

export function initialsOf(email: string): string {
  const at = email.lastIndexOf('@')
  const local = at < 0 ? email : email.slice(0, at)

  if (local === '') {
    return ''
  }

  const characters = [...local]
  const first = characters.find((character) => WORD_CHARACTER.test(character)) ?? characters[0]
  const separator = characters.findIndex((character) => '._-'.includes(character))
  const second =
    separator < 0
      ? undefined
      : characters.slice(separator + 1).find((character) => WORD_CHARACTER.test(character))

  return `${first}${second ?? ''}`.toLocaleUpperCase('uk')
}
