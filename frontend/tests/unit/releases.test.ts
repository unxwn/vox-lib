import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  CURRENT_VERSION,
  RELEASES,
  releaseDateInWords,
  type Release,
} from '../../src/changelog/releases.ts'

/**
 * 025: the list of releases behind «Що нового» and the footer's version must stay ordered
 * and well formed, so a careless merge fails here and not on the live site. Each rule is a
 * function of a list, so a test below can feed it a bad one and prove it bites. Every
 * message names the release at fault.
 */

const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)$/
// Matched as a substring, so a listener-facing word that happens to contain one (as «багато»
// contains «баг») has to be rephrased.
const FORBIDDEN = ['реліз', 'деплой', 'коміт', 'тест', 'баг', 'сервер']

function parts(version: string): [number, number] {
  const [major, minor] = version.split('.').map(Number)

  return [major, minor]
}

function realDate(date: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)

  if (match === null) return false

  const [, year, month, day] = match.map(Number)
  const at = new Date(Date.UTC(year, month - 1, day))

  return at.getUTCFullYear() === year && at.getUTCMonth() === month - 1 && at.getUTCDate() === day
}

/** Every rule that can fail, as the messages naming the release at fault. */
function problems(list: readonly Release[]): string[] {
  const found: string[] = []

  if (list.length === 0) return ['the list is empty']

  const oldest = list[list.length - 1]

  if (oldest.version !== '1.0') found.push(`the oldest release is ${oldest.version}, not 1.0`)

  list.forEach((release, at) => {
    const name = `release ${release.version}`

    if (!VERSION.test(release.version)) {
      found.push(`${name}: the version is not MAJOR.MINOR`)
    }

    if (!realDate(release.date)) {
      found.push(`${name}: ${release.date} is not a real YYYY-MM-DD date`)
    }

    if (at > 0 && VERSION.test(release.version) && VERSION.test(list[at - 1].version)) {
      const [major, minor] = parts(release.version)
      const [aboveMajor, aboveMinor] = parts(list[at - 1].version)
      const oneStep =
        (major === aboveMajor && minor === aboveMinor - 1) ||
        (major === aboveMajor - 1 && aboveMinor === 0)

      if (!oneStep) {
        found.push(`${name} is not one step below ${list[at - 1].version}`)
      }
    }

    if (at > 0 && realDate(release.date) && release.date > list[at - 1].date) {
      found.push(`${name}: ${release.date} is later than ${list[at - 1].version}'s date`)
    }

    if (release.changes.length === 0) found.push(`${name}: has no changes`)

    for (const change of release.changes) {
      const text = change.trim()

      if (text === '') found.push(`${name}: a change is empty`)
      if (text.length > 240) found.push(`${name}: a change is over 240 characters: ${text}`)
      if ((text.match(/[.!?](\s|$)/g) ?? []).length > 2) {
        found.push(`${name}: a change is over two sentences: ${text}`)
      }
      if (/[A-Za-z]/.test(text)) found.push(`${name}: a change holds a Latin letter: ${text}`)

      const lower = text.toLowerCase()
      const word = FORBIDDEN.find((forbidden) => lower.includes(forbidden))

      if (word !== undefined) found.push(`${name}: a change says «${word}»: ${text}`)
    }
  })

  return found
}

const release = (version: string, date: string, changes: string[] = ['Щось нове.']): Release => ({
  version,
  date,
  changes,
})

describe('the releases', () => {
  test('are ordered, well formed and written for listeners', () => {
    assert.deepEqual(problems(RELEASES), [])
  })

  test('make the newest release the current version', () => {
    assert.equal(CURRENT_VERSION, RELEASES[0].version)
  })
})

describe('the rules refuse', () => {
  const bad: [string, Release[], RegExp][] = [
    ['an empty list', [], /empty/],
    ['a list whose oldest is not 1.0', [release('1.1', '2026-12-11')], /not 1\.0/],
    [
      'a version that is not MAJOR.MINOR',
      [release('1.01', '2026-12-11'), release('1.0', '2026-12-10')],
      /1\.01.*MAJOR\.MINOR/,
    ],
    [
      'a list with 1.1 above 1.2',
      [release('1.1', '2026-12-11'), release('1.2', '2026-12-11'), release('1.0', '2026-12-10')],
      /1\.2 is not one step below 1\.1/,
    ],
    [
      'a gap in the versions',
      [release('1.2', '2026-12-12'), release('1.0', '2026-12-10')],
      /1\.0 is not one step below 1\.2/,
    ],
    [
      'a repeat',
      [release('1.1', '2026-12-11'), release('1.1', '2026-12-11'), release('1.0', '2026-12-10')],
      /1\.1 is not one step below 1\.1/,
    ],
    [
      'a date that is not real',
      [release('1.1', '2026-02-30'), release('1.0', '2026-12-10')],
      /1\.1.*2026-02-30/,
    ],
    [
      'a date in words',
      [release('1.1', '11 грудня 2026'), release('1.0', '2026-12-10')],
      /1\.1.*not a real/,
    ],
    [
      'a date later than the release above',
      [release('1.1', '2026-12-09'), release('1.0', '2026-12-10')],
      /1\.0.*later than/,
    ],
    [
      'a release with no changes',
      [release('1.1', '2026-12-11', []), release('1.0', '2026-12-10')],
      /1\.1: has no changes/,
    ],
    [
      'a blank change',
      [release('1.1', '2026-12-11', ['  ']), release('1.0', '2026-12-10')],
      /1\.1: a change is empty/,
    ],
    [
      'a change over 240 characters',
      [release('1.1', '2026-12-11', ['а'.repeat(241)]), release('1.0', '2026-12-10')],
      /1\.1.*240/,
    ],
    [
      'a change of three sentences',
      [release('1.1', '2026-12-11', ['Раз. Два. Три.']), release('1.0', '2026-12-10')],
      /1\.1.*two sentences/,
    ],
    [
      'a Latin letter',
      [release('1.1', '2026-12-11', ['Додано API.']), release('1.0', '2026-12-10')],
      /1\.1.*Latin/,
    ],
    [
      'a word listeners do not use',
      [release('1.1', '2026-12-11', ['Новий реліз.']), release('1.0', '2026-12-10')],
      /1\.1.*реліз/,
    ],
  ]

  for (const [name, list, message] of bad) {
    test(name, () => {
      const found = problems(list)

      assert.ok(
        found.some((line) => message.test(line)),
        `expected ${message}, got ${JSON.stringify(found)}`,
      )
    })
  }

  test('nothing for a release whose major steps down from a minor 0', () => {
    assert.deepEqual(
      problems([
        release('2.0', '2027-01-01'),
        release('1.2', '2026-12-15'),
        release('1.1', '2026-12-11'),
        release('1.0', '2026-12-10'),
      ]),
      [],
    )
  })
})

describe('releaseDateInWords', () => {
  test('writes the day, the month in the genitive and the year', () => {
    assert.equal(releaseDateInWords('2026-12-15'), '15 грудня 2026')
    assert.equal(releaseDateInWords('2027-01-01'), '1 січня 2027')
  })
})
