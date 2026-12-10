import { formatRunningTime } from '../catalogue/runningTime.ts'
import {
  chapterTitle,
  joinHeard,
  joinShown,
  placePieces,
  type NamedChapters,
} from '../player/chapterNames.ts'
import { clockTime } from '../player/timeInWords.ts'
import type { HistoryEvent } from './event.ts'
import { CAUSE_TEXT, HISTORY_TEXT, MONTHS_GENITIVE } from './messages.ts'
import type { Place } from './places.ts'

/**
 * The history as sentences (012 contracts/ui.md section 2): what each entry
 * says, which place «Слухати звідси» plays, the day headings and the line of
 * details. Pure, so the wording is tested without a page. Chapters are named by
 * their titles through `chapterNames` (016 R3), never by a number.
 */

/**
 * An entry's sentence in parts (016 R3): `lead` is the words before the colon,
 * `first` the pieces after it and `after` those after the arrow, or null for an
 * entry with one place. The list puts the arrow, which is `aria-hidden`, between
 * the two, and draws the pieces of a place apart with `Separated`.
 */
export type EntryParts = { lead: string; first: string[]; after: string[] | null }

export function entryParts(event: HistoryEvent, book: NamedChapters): EntryParts {
  switch (event.kind) {
    case 'segment': {
      const from = event.from ?? event.to

      return {
        lead: 'Слухали',
        first: placePieces(book, from),
        after:
          from.chapterPosition === event.to.chapterPosition
            ? [clockTime(event.to.offsetSeconds)]
            : placePieces(book, event.to),
      }
    }
    case 'pause':
      return { lead: 'Пауза', first: placePieces(book, event.to), after: null }
    case 'jump':
      return {
        lead: CAUSE_TEXT[event.cause ?? 'slider'],
        first: placePieces(book, event.from ?? event.to),
        after: placePieces(book, event.to),
      }
    case 'chapterAdvanced':
      // Always named, even in a book of one chapter: «Почався» alone says nothing.
      return {
        lead: 'Почався',
        first: [chapterTitle(book, event.to.chapterPosition)],
        after: null,
      }
    case 'timerStop':
      return { lead: 'Таймер сну зупинив', first: placePieces(book, event.to), after: null }
    case 'continued':
      return {
        lead: 'Продовжили з іншого пристрою',
        first: placePieces(book, event.from ?? event.to),
        after: event.from === null ? null : placePieces(book, event.to),
      }
  }
}

/** «Слухали: Частина 1, розділ 2 · 0:32 → 5:54», as it is drawn, with a plain arrow. */
export function entrySentence(event: HistoryEvent, book: NamedChapters): string {
  const { lead, first, after } = entryParts(event, book)
  const start = `${lead}: ${joinShown(first)}`

  return after === null ? start : `${start} → ${joinShown(after)}`
}

/**
 * «Слухали: Частина 1, розділ 2, 0:32 до 5:54», as it is heard, which is also
 * the entry link's accessible name.
 */
export function entryHeard(event: HistoryEvent, book: NamedChapters): string {
  const { lead, first, after } = entryParts(event, book)
  const start = `${lead}: ${joinHeard(first)}`

  return after === null ? start : `${start} ${HISTORY_TEXT.to.trim()} ${joinHeard(after)}`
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
