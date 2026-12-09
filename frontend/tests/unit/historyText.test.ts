import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import type { HistoryEvent } from '../../src/history/event.ts'
import { CAUSE_TEXT } from '../../src/history/messages.ts'
import {
  dayHeading,
  entryParts,
  entrySentence,
  groupByDay,
  playPlace,
  whenLine,
} from '../../src/history/text.ts'

/** 012 contracts/ui.md section 2: what each entry says, in the words the list uses. */

const same = (position: number) => position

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

describe('entry sentences', () => {
  test('a segment within one chapter names the chapter once', () => {
    const event = make({
      kind: 'segment',
      from: { chapterPosition: 1, offsetSeconds: 0 },
      to: { chapterPosition: 1, offsetSeconds: 2480 },
      durationSeconds: 2480,
    })

    assert.deepEqual(entryParts(event, same), { lead: 'Слухали: розділ 1, 0:00', after: '41:20' })
    assert.equal(entrySentence(event, same), 'Слухали: розділ 1, 0:00 → 41:20')
  })

  test('a segment across chapters names both', () => {
    const event = make({
      kind: 'segment',
      from: { chapterPosition: 1, offsetSeconds: 0 },
      to: { chapterPosition: 3, offsetSeconds: 720 },
    })

    assert.equal(entrySentence(event, same), 'Слухали: розділ 1, 0:00 → розділ 3, 12:00')
  })

  test('chapter numbers come from the book, not the position', () => {
    const event = make({ kind: 'pause', to: { chapterPosition: 7, offsetSeconds: 720 } })

    assert.equal(
      entrySentence(event, () => 2),
      'Пауза: розділ 2, 12:00',
    )
  })

  test('the other kinds', () => {
    assert.equal(
      entrySentence(make({ kind: 'pause', to: { chapterPosition: 2, offsetSeconds: 720 } }), same),
      'Пауза: розділ 2, 12:00',
    )
    assert.equal(
      entrySentence(
        make({ kind: 'chapterAdvanced', to: { chapterPosition: 3, offsetSeconds: 0 } }),
        same,
      ),
      'Почався розділ 3',
    )
    assert.equal(
      entrySentence(
        make({ kind: 'timerStop', to: { chapterPosition: 3, offsetSeconds: 1125 } }),
        same,
      ),
      'Таймер сну зупинив: розділ 3, 18:45',
    )
  })

  test('every cause of a jump', () => {
    for (const [cause, words] of Object.entries(CAUSE_TEXT)) {
      const event = make({
        kind: 'jump',
        cause: cause as keyof typeof CAUSE_TEXT,
        from: { chapterPosition: 4, offsetSeconds: 1630 },
        to: { chapterPosition: 2, offsetSeconds: 185 },
      })

      assert.deepEqual(entryParts(event, same), {
        lead: `${words}: розділ 4, 27:10`,
        after: 'розділ 2, 3:05',
      })
    }

    assert.equal(CAUSE_TEXT.note, 'Перехід з нотатки')
    assert.equal(CAUSE_TEXT.chapter, 'Вибір розділу')
    assert.equal(CAUSE_TEXT.slider, 'Перехід повзунком')
    assert.equal(CAUSE_TEXT.history, 'Перехід з історії')
    assert.equal(CAUSE_TEXT.back, 'Повернення назад')
    assert.equal(CAUSE_TEXT.forward, 'Повернення вперед')
  })

  test('a continuation with and without the place it came from', () => {
    const to = { chapterPosition: 5, offsetSeconds: 120 }

    assert.equal(
      entrySentence(
        make({ kind: 'continued', from: { chapterPosition: 4, offsetSeconds: 1630 }, to }),
        same,
      ),
      'Продовжили з іншого пристрою: розділ 4, 27:10 → розділ 5, 2:00',
    )
    assert.equal(
      entrySentence(make({ kind: 'continued', to }), same),
      'Продовжили з іншого пристрою: розділ 5, 2:00',
    )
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
