import { formatRunningTime } from '../catalogue/runningTime.ts'
import { clockTime } from '../player/timeInWords.ts'
import type { HistoryEvent } from './event.ts'
import { CAUSE_TEXT, HISTORY_TEXT, MONTHS_GENITIVE } from './messages.ts'
import type { Place } from './places.ts'

/**
 * The history as sentences (012 contracts/ui.md section 2): what each entry
 * says, which place «Слухати звідси» plays, the day headings and the line of
 * details. Pure, so the wording is tested without a page.
 */

/** A chapter's number in the book, the one «Розділ 2 з 8» uses. */
export type NumberOf = (chapterPosition: number) => number

/**
 * An entry's sentence in two parts, so the list can put the arrow, which is
 * `aria-hidden`, between them and read « до » to a screen reader. `after` is
 * null for an entry with one place.
 */
export type EntryParts = { lead: string; after: string | null }

function place(at: Place, numberOf: NumberOf): string {
  return `розділ ${numberOf(at.chapterPosition)}, ${clockTime(at.offsetSeconds)}`
}

export function entryParts(event: HistoryEvent, numberOf: NumberOf): EntryParts {
  switch (event.kind) {
    case 'segment': {
      const from = event.from ?? event.to

      return {
        lead: `Слухали: ${place(from, numberOf)}`,
        after:
          from.chapterPosition === event.to.chapterPosition
            ? clockTime(event.to.offsetSeconds)
            : place(event.to, numberOf),
      }
    }
    case 'pause':
      return { lead: `Пауза: ${place(event.to, numberOf)}`, after: null }
    case 'jump':
      return {
        lead: `${CAUSE_TEXT[event.cause ?? 'slider']}: ${place(event.from ?? event.to, numberOf)}`,
        after: place(event.to, numberOf),
      }
    case 'chapterAdvanced':
      return { lead: `Почався розділ ${numberOf(event.to.chapterPosition)}`, after: null }
    case 'timerStop':
      return { lead: `Таймер сну зупинив: ${place(event.to, numberOf)}`, after: null }
    case 'continued':
      return event.from === null
        ? { lead: `Продовжили з іншого пристрою: ${place(event.to, numberOf)}`, after: null }
        : {
            lead: `Продовжили з іншого пристрою: ${place(event.from, numberOf)}`,
            after: place(event.to, numberOf),
          }
  }
}

/** The whole sentence as text, with a plain arrow. */
export function entrySentence(event: HistoryEvent, numberOf: NumberOf): string {
  const { lead, after } = entryParts(event, numberOf)

  return after === null ? lead : `${lead} → ${after}`
}

/**
 * The place «Слухати звідси» plays (research R12): a segment's end, the place a
 * jump left, where a continuation went, the single place of the rest. A chapter
 * marker plays from the chapter's start.
 */
export function playPlace(event: HistoryEvent): Place {
  switch (event.kind) {
    case 'jump':
      return event.from ?? event.to
    case 'chapterAdvanced':
      return { chapterPosition: event.to.chapterPosition, offsetSeconds: 0 }
    default:
      return event.to
  }
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/** «Сьогодні», «Вчора», «5 грудня», and «5 грудня 2025» outside the current year. */
export function dayHeading(date: Date, now: Date): string {
  if (sameDay(date, now)) {
    return HISTORY_TEXT.today
  }

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)

  if (sameDay(date, yesterday)) {
    return HISTORY_TEXT.yesterday
  }

  const day = `${date.getDate()} ${MONTHS_GENITIVE[date.getMonth()]}`

  return date.getFullYear() === now.getFullYear() ? day : `${day} ${date.getFullYear()}`
}

export type DayGroup = { key: string; heading: string; events: HistoryEvent[] }

/** Newest first, grouped by the local date each event ended on. */
export function groupByDay(events: readonly HistoryEvent[], now: Date): DayGroup[] {
  const groups: DayGroup[] = []

  for (const event of events) {
    const date = new Date(event.endedAt)
    const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
    const last = groups.at(-1)

    if (last?.key === key) {
      last.events.push(event)
    } else {
      groups.push({ key, heading: dayHeading(date, now), events: [event] })
    }
  }

  return groups
}

function timeOfDay(iso: string): string {
  const date = new Date(iso)

  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** A segment's length: whole minutes and hours, and seconds only below a minute. */
function length(seconds: number): string {
  return seconds < 60 ? `${seconds} с` : formatRunningTime(seconds)
}

/** The parts of the details line, joined by « · » with the dot hidden from a screen reader. */
export function whenParts(event: HistoryEvent, isOtherDevice: boolean): string[] {
  return [
    timeOfDay(event.occurredAt),
    ...(event.kind === 'segment' && event.durationSeconds !== null
      ? [length(event.durationSeconds)]
      : []),
    ...(isOtherDevice ? [HISTORY_TEXT.otherDevice] : []),
  ]
}

export function whenLine(event: HistoryEvent, isOtherDevice: boolean): string {
  return whenParts(event, isOtherDevice).join(' · ')
}
