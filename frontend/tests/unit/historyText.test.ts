import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import type { HistoryEvent } from '../../src/history/event.ts'
import { CAUSE_TEXT, HISTORY_TEXT } from '../../src/history/messages.ts'
import { dayHeading, entryParts, groupByDay, playPlace, whenLine } from '../../src/history/text.ts'
import { joinHeard, joinShown, type NamedChapters } from '../../src/player/chapterNames.ts'

/** 012 contracts/ui.md section 2: what each entry says, in the words the list uses. */

const TITLES = [
  'Вступ',
  'Частина 1, розділ 1',
  'Частина 1, розділ 2',
  'Частина 1, розділ 3',
  'Частина 2, розділ 1',
  'Частина 2, розділ 2',
  'Частина 2, розділ 3',
  'Частина 2, розділ 4',
]

const EIGHT: NamedChapters = {
  chapters: TITLES.map((title, index) => ({ position: index + 1, title })),
}

const ONE: NamedChapters = { chapters: [{ position: 1, title: 'Повний запис' }] }

function local(month: number, day: number, hour = 12, minute = 0, year = 2026): string {
  return new Date(year, month - 1, day, hour, minute).toISOString()
}

function make(partial: Partial<HistoryEvent> & Pick<HistoryEvent, 'kind'>): HistoryEvent {
  const at = local(12, 8, 18, 41)

  return {
    id: 'e',
    cause: null,
    from: null,
    to: { chapterPosition: 1, offsetSeconds: 0 },
    occurredAt: at,
    endedAt: at,
    durationSeconds: null,
    revision: 0,
    deviceId: 'device',
    ...partial,
  }
}

/**
 * An entry's parts read as a sentence: «Слухали: Частина 1, розділ 2 · 0:32 → 5:54».
 * A reading aid for these tests; the list renders from `entryParts` itself, and
 * the entry link's real accessible name is asserted in the browser.
 */
function entrySentence(event: HistoryEvent, book: NamedChapters): string {
  const { lead, first, after } = entryParts(event, book)
  const start = `${lead}: ${joinShown(first)}`

  return after === null ? start : `${start} → ${joinShown(after)}`
}

/** The same as it is heard, with «до» for the arrow. */
function entryHeard(event: HistoryEvent, book: NamedChapters): string {
  const { lead, first, after } = entryParts(event, book)
  const start = `${lead}: ${joinHeard(first)}`

  return after === null ? start : `${start} ${HISTORY_TEXT.to.trim()} ${joinHeard(after)}`
}

/** Both texts of an entry: what is drawn, and what is heard and is the link's name. */
function said(event: HistoryEvent, book: NamedChapters) {
  return { shown: entrySentence(event, book), heard: entryHeard(event, book) }
}

const pos = (chapterPosition: number, offsetSeconds: number) => ({ chapterPosition, offsetSeconds })

describe('entry sentences', () => {
  test('a segment within one chapter names the chapter once', () => {
    const event = make({ kind: 'segment', from: pos(3, 32), to: pos(3, 354) })

    assert.deepEqual(entryParts(event, EIGHT), {
      lead: 'Слухали',
      first: ['Частина 1, розділ 2', '0:32'],
      after: ['5:54'],
    })
    assert.deepEqual(said(event, EIGHT), {
      shown: 'Слухали: Частина 1, розділ 2 · 0:32 → 5:54',
      heard: 'Слухали: Частина 1, розділ 2, 0:32 до 5:54',
    })
  })

  test('a segment across chapters names both', () => {
    const event = make({ kind: 'segment', from: pos(3, 2410), to: pos(4, 125) })

    assert.deepEqual(said(event, EIGHT), {
      shown: 'Слухали: Частина 1, розділ 2 · 40:10 → Частина 1, розділ 3 · 2:05',
      heard: 'Слухали: Частина 1, розділ 2, 40:10 до Частина 1, розділ 3, 2:05',
    })
  })

  test('a segment with no start falls back to where it ended', () => {
    const event = make({ kind: 'segment', from: null, to: pos(3, 354) })

    assert.equal(entrySentence(event, EIGHT), 'Слухали: Частина 1, розділ 2 · 5:54 → 5:54')
  })

  test('the other kinds', () => {
    assert.deepEqual(said(make({ kind: 'pause', to: pos(3, 354) }), EIGHT), {
      shown: 'Пауза: Частина 1, розділ 2 · 5:54',
      heard: 'Пауза: Частина 1, розділ 2, 5:54',
    })
    assert.equal(entryParts(make({ kind: 'pause', to: pos(3, 354) }), EIGHT).after, null)

    const advanced = make({ kind: 'chapterAdvanced', to: pos(4, 0) })

    assert.deepEqual(entryParts(advanced, EIGHT), {
      lead: 'Почався',
      first: ['Частина 1, розділ 3'],
      after: null,
    })
    assert.equal(entrySentence(advanced, EIGHT), 'Почався: Частина 1, розділ 3')
    assert.equal(
      entrySentence(make({ kind: 'timerStop', to: pos(4, 1125) }), EIGHT),
      'Таймер сну зупинив: Частина 1, розділ 3 · 18:45',
    )
  })

  test('every cause of a jump', () => {
    for (const [cause, words] of Object.entries(CAUSE_TEXT)) {
      const event = make({
        kind: 'jump',
        cause: cause as keyof typeof CAUSE_TEXT,
        from: pos(1, 130),
        to: pos(3, 20),
      })

      assert.equal(
        entrySentence(event, EIGHT),
        `${words}: Вступ · 2:10 → Частина 1, розділ 2 · 0:20`,
      )
    }

    assert.equal(CAUSE_TEXT.note, 'Перехід з нотатки')
    assert.equal(CAUSE_TEXT.chapter, 'Вибір розділу')
    assert.equal(CAUSE_TEXT.slider, 'Перехід повзунком')
    assert.equal(CAUSE_TEXT.history, 'Перехід з історії')
    assert.equal(CAUSE_TEXT.back, 'Повернення назад')
    assert.equal(CAUSE_TEXT.forward, 'Повернення вперед')
    assert.match(
      entrySentence(make({ kind: 'jump', cause: null, from: pos(1, 130), to: pos(3, 20) }), EIGHT),
      /^Перехід повзунком: /,
    )
  })

  test('a continuation with and without the place it came from', () => {
    assert.equal(
      entrySentence(make({ kind: 'continued', from: pos(1, 30), to: pos(2, 120) }), EIGHT),
      'Продовжили з іншого пристрою: Вступ · 0:30 → Частина 1, розділ 1 · 2:00',
    )
    assert.equal(
      entryHeard(make({ kind: 'continued', from: pos(1, 30), to: pos(2, 120) }), EIGHT),
      'Продовжили з іншого пристрою: Вступ, 0:30 до Частина 1, розділ 1, 2:00',
    )
    assert.equal(
      entrySentence(make({ kind: 'continued', to: pos(2, 120) }), EIGHT),
      'Продовжили з іншого пристрою: Частина 1, розділ 1 · 2:00',
    )
  })

  test('a book of one chapter names no chapter', () => {
    assert.deepEqual(said(make({ kind: 'segment', from: pos(1, 32), to: pos(1, 354) }), ONE), {
      shown: 'Слухали: 0:32 → 5:54',
      heard: 'Слухали: 0:32 до 5:54',
    })
    assert.equal(entrySentence(make({ kind: 'pause', to: pos(1, 354) }), ONE), 'Пауза: 5:54')
    assert.equal(
      entrySentence(make({ kind: 'jump', cause: null, from: pos(1, 32), to: pos(1, 354) }), ONE),
      'Перехід повзунком: 0:32 → 5:54',
    )
  })

  test('a chapter the book no longer has is named as gone', () => {
    assert.equal(
      entrySentence(make({ kind: 'pause', to: pos(99, 354) }), EIGHT),
      'Пауза: розділ, якого вже немає · 5:54',
    )
    assert.equal(
      entrySentence(make({ kind: 'pause', to: pos(2, 354) }), ONE),
      'Пауза: розділ, якого вже немає · 5:54',
    )
    assert.equal(
      entrySentence(make({ kind: 'chapterAdvanced', to: pos(99, 0) }), EIGHT),
      'Почався: розділ, якого вже немає',
    )
  })

  test('no sentence holds a chapter number, only titles', () => {
    const events = [
      make({ kind: 'segment', from: pos(3, 32), to: pos(4, 354) }),
      make({ kind: 'pause', to: pos(8, 354) }),
      make({ kind: 'jump', cause: 'note', from: pos(5, 130), to: pos(7, 20) }),
      make({ kind: 'chapterAdvanced', to: pos(6, 0) }),
      make({ kind: 'timerStop', to: pos(2, 1125) }),
      make({ kind: 'continued', from: pos(1, 30), to: pos(3, 120) }),
    ]

    for (const event of events) {
      assert.doesNotMatch(entrySentence(event, EIGHT), /(^|[^,] )розділ \d/)
      assert.doesNotMatch(entryHeard(event, EIGHT), /(^|[^,] )розділ \d/)
    }
  })
})

describe('the place to play from', () => {
  const from = { chapterPosition: 4, offsetSeconds: 1630 }
  const to = { chapterPosition: 2, offsetSeconds: 185 }

  test('per kind', () => {
    assert.deepEqual(playPlace(make({ kind: 'segment', from, to })), to)
    assert.deepEqual(playPlace(make({ kind: 'jump', cause: 'note', from, to })), from)
    assert.deepEqual(playPlace(make({ kind: 'continued', from, to })), to)
    assert.deepEqual(playPlace(make({ kind: 'pause', to })), to)
    assert.deepEqual(playPlace(make({ kind: 'timerStop', to })), to)
    assert.deepEqual(
      playPlace(make({ kind: 'chapterAdvanced', to: { chapterPosition: 3, offsetSeconds: 9 } })),
      { chapterPosition: 3, offsetSeconds: 0 },
    )
  })
})

describe('days', () => {
  const now = new Date(2026, 11, 8, 20, 0)

  test('today, yesterday, a date, and a date with a year', () => {
    assert.equal(dayHeading(new Date(2026, 11, 8, 1), now), 'Сьогодні')
    assert.equal(dayHeading(new Date(2026, 11, 7, 23), now), 'Вчора')
    assert.equal(dayHeading(new Date(2026, 11, 5), now), '5 грудня')
    assert.equal(dayHeading(new Date(2025, 11, 5), now), '5 грудня 2025')
  })

  test('every month in the genitive', () => {
    const names = Array.from({ length: 12 }, (_, month) =>
      dayHeading(new Date(2026, month, 2), now),
    )

    assert.deepEqual(names, [
      '2 січня',
      '2 лютого',
      '2 березня',
      '2 квітня',
      '2 травня',
      '2 червня',
      '2 липня',
      '2 серпня',
      '2 вересня',
      '2 жовтня',
      '2 листопада',
      '2 грудня',
    ])
  })

  test('grouping keeps newest first and groups by the local date of endedAt', () => {
    const events = [
      make({ id: '1', kind: 'pause', endedAt: local(12, 8, 19, 0) }),
      make({ id: '2', kind: 'pause', endedAt: local(12, 8, 0, 5) }),
      make({ id: '3', kind: 'pause', endedAt: local(12, 7, 23, 59) }),
      make({ id: '4', kind: 'pause', endedAt: local(12, 5, 10, 0) }),
    ]

    const groups = groupByDay(events, now)

    assert.deepEqual(
      groups.map((group) => [group.heading, group.events.map((event) => event.id)]),
      [
        ['Сьогодні', ['1', '2']],
        ['Вчора', ['3']],
        ['5 грудня', ['4']],
      ],
    )
  })
})

describe('the details line', () => {
  test('the time of day, a segment length, and the other device', () => {
    assert.equal(whenLine(make({ kind: 'pause' }), false), '18:41')
    assert.equal(
      whenLine(
        make({ kind: 'segment', occurredAt: local(12, 8, 18, 0), durationSeconds: 2480 }),
        false,
      ),
      '18:00 · 41 хв',
    )
    assert.equal(whenLine(make({ kind: 'pause' }), true), '18:41 · на іншому пристрої')
  })

  test('a segment shorter than a minute says seconds, not zero minutes', () => {
    assert.equal(whenLine(make({ kind: 'segment', durationSeconds: 20 }), false), '18:41 · 20 с')
  })
})
