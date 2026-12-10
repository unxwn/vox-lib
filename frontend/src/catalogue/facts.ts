import { formFor } from '../player/timeInWords'

/**
 * The words a book's facts are shown in, on the book page's facts line and in
 * its details panel (006 ui sections 6 and 7).
 */

/** «1 розділ», «3 розділи», «8 розділів», «11 розділів». */
export function chaptersInWords(count: number): string {
  return `${count} ${formFor(count, ['розділ', 'розділи', 'розділів'])}`
}

/**
 * The language a book's page names, or null for Ukrainian (017): the whole
 * catalogue is Ukrainian, so saying so on every book tells nobody anything. A
 * book in another language still says which.
 */
export function shownLanguage(code: string): string | null {
  return code === 'uk' ? null : languageName(code)
}

/**
 * A language's Ukrainian name, capitalised to stand alone: «Українська»,
 * «Англійська». From the platform's own list rather than a table here, so a
 * book in a language nobody thought to add still gets a name. The code itself
 * is the fallback for one the platform cannot name.
 */
export function languageName(code: string): string {
  let name: string | undefined

  try {
    name = new Intl.DisplayNames(['uk'], { type: 'language' }).of(code)
  } catch {
    name = undefined
  }

  if (name === undefined || name === '' || name === code) {
    return code
  }

  return name.charAt(0).toLocaleUpperCase('uk') + name.slice(1)
}
