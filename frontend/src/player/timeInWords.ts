/**
 * A position in a chapter, in Ukrainian words, for the position slider's
 * `aria-valuetext`: «12 хвилин 30 секунд з 45 хвилин» (contracts/player.md
 * section 2, research R18). A screen reader reading a raw number of seconds, or
 * a clock it takes for a time of day, is exactly what FR-016 rules out.
 *
 * Elapsed time is in the nominative and the total, after «з», in the genitive,
 * and each takes the plural form its number asks for. A part that is zero is
 * left out, so a chapter of 45 minutes is «45 хвилин», not «0 годин 45 хвилин
 * 0 секунд».
 *
 * Pure, with no React and no imports, so Node's type stripping runs its unit
 * tests directly.
 */

/** The three forms of one unit: after 1 (and 21, 31, ...), after 2 to 4, and after the rest. */
export type Forms = readonly [one: string, few: string, many: string]

const NOMINATIVE = {
  hours: ['година', 'години', 'годин'],
  minutes: ['хвилина', 'хвилини', 'хвилин'],
  seconds: ['секунда', 'секунди', 'секунд'],
} as const satisfies Record<string, Forms>

/**
 * After «з» every count takes the genitive. With 1 that is the genitive
 * singular («з 1 години», «з 21 хвилини»); with every other number it is the
 * genitive plural, 2 to 4 included («з 2 годин», «з 3 хвилин»).
 */
const GENITIVE = {
  hours: ['години', 'годин', 'годин'],
  minutes: ['хвилини', 'хвилин', 'хвилин'],
  seconds: ['секунди', 'секунд', 'секунд'],
} as const satisfies Record<string, Forms>

type Case = typeof NOMINATIVE | typeof GENITIVE

/** Which of the three forms a count takes: 11 to 14 are always the third. */
export function formFor(count: number, forms: Forms): string {
  const lastTwo = count % 100
  const last = count % 10

  if (lastTwo >= 11 && lastTwo <= 14) {
    return forms[2]
  }

  if (last === 1) {
    return forms[0]
  }

  return last >= 2 && last <= 4 ? forms[1] : forms[2]
}

function inWords(totalSeconds: number, grammaticalCase: Case): string {
  const whole = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor((whole % 3600) / 60)
  const seconds = whole % 60

  const parts = (
    [
      [hours, grammaticalCase.hours],
      [minutes, grammaticalCase.minutes],
      [seconds, grammaticalCase.seconds],
    ] as const
  )
    .filter(([count]) => count > 0)
    .map(([count, forms]) => `${count} ${formFor(count, forms)}`)

  // Nothing at all is still a time, and says so rather than saying nothing.
  return parts.length === 0 ? `0 ${grammaticalCase.seconds[2]}` : parts.join(' ')
}

/** Elapsed time, in the nominative: «1 година 21 хвилина 5 секунд». */
export function elapsedInWords(seconds: number): string {
  return inWords(seconds, NOMINATIVE)
}

/** Total time after «з», in the genitive: «з 1 години 21 хвилини 5 секунд». */
export function totalInWords(seconds: number): string {
  return `з ${inWords(seconds, GENITIVE)}`
}

/** The slider's value text: «12 хвилин 30 секунд з 45 хвилин». */
export function positionInWords(elapsed: number, total: number): string {
  return `${elapsedInWords(elapsed)} ${totalInWords(total)}`
}

/**
 * The same time as a clock, «33:12» or «3:04:56», for the eye only. Every
 * place that shows it is `aria-hidden`, because a screen reader reads it as a
 * time of day; the slider says the same thing in words.
 */
export function clockTime(totalSeconds: number): string {
  const whole = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor((whole % 3600) / 60)
  const seconds = String(whole % 60).padStart(2, '0')

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`
}
