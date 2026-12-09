import assert from 'node:assert/strict'
import { beforeEach, describe, test } from 'node:test'
import type { WireEvent } from '../../src/history/event.ts'
import { HistoryRecorder } from '../../src/history/recorder.ts'
import type { Place } from '../../src/history/places.ts'

/** 012 research R5 and data-model.md "Segment states", with an injected clock. */

const SECOND = 1000
const MINUTE = 60 * SECOND
const T0 = Date.UTC(2026, 11, 8, 12, 0, 0)

let clock = T0
let counter = 0
let emitted: { slug: string; event: WireEvent }[] = []
let recorder: HistoryRecorder

const at = (chapterPosition: number, offsetSeconds: number): Place => ({
  chapterPosition,
  offsetSeconds,
})

const advance = (ms: number) => {
  clock += ms
}

const kinds = () => emitted.map(({ event }) => event.kind)
const segments = () => emitted.map(({ event }) => event).filter((event) => event.kind === 'segment')
const pauses = () => emitted.map(({ event }) => event).filter((event) => event.kind === 'pause')

beforeEach(() => {
  clock = T0
  counter = 0
  emitted = []
  recorder = new HistoryRecorder({
    now: () => clock,
    newId: () => `id-${++counter}`,
    emit: (slug, event) => emitted.push({ slug, event }),
  })
})

describe('segments', () => {
  test('three hours across two auto-advances is one segment id and two markers', () => {
    recorder.playing('book', at(1, 0))

    for (let step = 1; step <= 720; step += 1) {
      advance(15 * SECOND)

      const seconds = step * 15

      if (seconds === 3600) {
        recorder.chapterAdvanced(at(2, 0))
      } else if (seconds === 7200) {
        recorder.chapterAdvanced(at(3, 0))
      }

      recorder.progress(at(1 + Math.floor((seconds - 1) / 3600), ((seconds - 1) % 3600) + 1))
      recorder.tick()
    }

    const all = segments()

    assert.equal(new Set(all.map((event) => event.id)).size, 1)
    assert.deepEqual(
      all.slice(0, 4).map((event) => event.revision),
      [0, 1, 2, 3],
    )
    assert.deepEqual(
      all.map((event) => event.revision),
      all.map((_, index) => index),
    )
    assert.equal(all.at(-1)?.to.chapterPosition, 3)
    assert.equal(all.at(-1)?.durationSeconds, 10_800)
    assert.deepEqual(all[0].from, at(1, 0))
    assert.equal(kinds().filter((kind) => kind === 'chapterAdvanced').length, 2)
  })

  test('playing while a segment is already open changes nothing', () => {
    recorder.playing('book', at(1, 0))
    advance(20 * SECOND)
    recorder.progress(at(1, 20))
    const before = emitted.length

    recorder.playing('book', at(1, 20))
    advance(15 * SECOND)
    recorder.progress(at(1, 35))

    assert.equal(new Set(segments().map((event) => event.id)).size, 1)
    assert.equal(segments().at(-1)?.durationSeconds, 35)
    assert.equal(emitted.length, before + 1)
  })

  test('a segment of under five seconds of playing is never emitted', () => {
    recorder.playing('book', at(1, 0))
    advance(4 * SECOND)
    recorder.progress(at(1, 4))
    recorder.jumped('book', at(1, 4), at(2, 0), 'chapter')

    assert.deepEqual(kinds(), ['jump'])
  })

  test('occurredAt values are strictly increasing even when the clock stands still', () => {
    recorder.playing('book', at(1, 0))
    advance(10 * SECOND)
    recorder.progress(at(1, 10))
    recorder.chapterAdvanced(at(2, 0))
    recorder.chapterAdvanced(at(3, 0))
    recorder.chapterAdvanced(at(4, 0))

    const marks = emitted
      .map(({ event }) => event)
      .filter((event) => event.kind === 'chapterAdvanced')
      .map((event) => Date.parse(event.occurredAt))

    assert.ok(marks[0] < marks[1] && marks[1] < marks[2])
  })
})

describe('pauses', () => {
  test('pause then play at the same place within two minutes continues the segment, no pause', () => {
    recorder.playing('book', at(1, 0))
    advance(30 * SECOND)
    recorder.paused(at(1, 30))
    advance(90 * SECOND)
    recorder.playing('book', at(1, 31))
    advance(30 * SECOND)
    recorder.progress(at(1, 61))

    assert.deepEqual(pauses(), [])
    assert.equal(new Set(segments().map((event) => event.id)).size, 1)
    assert.equal(segments().at(-1)?.durationSeconds, 60)
  })

  test('pause then play after 121 seconds emits the pause at the pause time and opens a new segment', () => {
    recorder.playing('book', at(1, 0))
    advance(30 * SECOND)
    const pausedAt = clock

    recorder.paused(at(1, 30))
    advance(121 * SECOND)
    recorder.playing('book', at(1, 30))

    const [pause] = pauses()

    assert.ok(Math.abs(Date.parse(pause.occurredAt) - pausedAt) <= 2)
    assert.deepEqual(pause.to, at(1, 30))

    advance(10 * SECOND)
    recorder.progress(at(1, 40))

    assert.equal(new Set(segments().map((event) => event.id)).size, 2)
  })

  test('pause then play 40 seconds away emits the pause at once', () => {
    recorder.playing('book', at(1, 0))
    advance(30 * SECOND)
    recorder.paused(at(1, 30))
    advance(10 * SECOND)
    recorder.playing('book', at(1, 70))

    assert.equal(pauses().length, 1)
  })

  test('tick after two minutes of pause commits it', () => {
    recorder.playing('book', at(1, 0))
    advance(30 * SECOND)
    recorder.paused(at(1, 30))
    advance(119 * SECOND)
    recorder.tick()
    assert.equal(pauses().length, 0)

    advance(2 * SECOND)
    recorder.tick()
    assert.equal(pauses().length, 1)

    recorder.tick()
    assert.equal(pauses().length, 1)
  })

  test('hidden during a pause commits it', () => {
    recorder.playing('book', at(1, 0))
    advance(30 * SECOND)
    recorder.paused(at(1, 30))
    recorder.hidden()

    assert.equal(pauses().length, 1)
  })
})

describe('jumps and stops', () => {
  test('a jump closes the segment at from, emits the jump with its cause and drops a pending pause', () => {
    recorder.playing('book', at(1, 0))
    advance(30 * SECOND)
    recorder.paused(at(1, 30))
    advance(5 * SECOND)
    recorder.jumped('book', at(1, 30), at(2, 100), 'note')

    const jump = emitted.map(({ event }) => event).find((event) => event.kind === 'jump')

    assert.deepEqual(jump?.from, at(1, 30))
    assert.deepEqual(jump?.to, at(2, 100))
    assert.equal(jump?.cause, 'note')
    assert.deepEqual(pauses(), [])
    assert.deepEqual(segments().at(-1)?.to, at(1, 30))

    // The segment is closed: nothing more is said about it.
    const count = emitted.length

    recorder.tick()
    advance(5 * MINUTE)
    recorder.tick()
    assert.equal(emitted.length, count)
  })

  test('the jump sorts after the segment it closed', () => {
    recorder.playing('book', at(1, 0))
    advance(30 * SECOND)
    recorder.jumped('book', at(1, 30), at(2, 0), 'slider')

    const all = emitted.map(({ event }) => event)
    const segment = all.find((event) => event.kind === 'segment')
    const jump = all.find((event) => event.kind === 'jump')

    assert.ok(Date.parse(jump!.endedAt) > Date.parse(segment!.endedAt))
  })

  test('a timer stop emits timerStop and no pause', () => {
    recorder.playing('book', at(1, 0))
    advance(60 * SECOND)
    recorder.timerStopped(at(1, 60))
    recorder.paused(at(1, 60))
    advance(5 * MINUTE)
    recorder.tick()

    assert.equal(kinds().filter((kind) => kind === 'timerStop').length, 1)
    assert.deepEqual(pauses(), [])
    assert.deepEqual(segments().at(-1)?.to, at(1, 60))
  })

  test('a continuation is an event of its own', () => {
    recorder.continued('book', at(1, 30), at(2, 120))
    recorder.continued('book', null, at(2, 120))

    assert.deepEqual(
      emitted.map(({ event }) => [event.kind, event.from]),
      [
        ['continued', at(1, 30)],
        ['continued', null],
      ],
    )
  })
})

describe('book changes and resets', () => {
  test('bookChanged commits a pending pause and closes the segment', () => {
    recorder.playing('one', at(1, 0))
    advance(30 * SECOND)
    recorder.paused(at(1, 30))
    recorder.bookChanged()

    assert.equal(pauses().length, 1)
    assert.ok(emitted.every(({ slug }) => slug === 'one'))

    recorder.playing('two', at(1, 0))
    advance(10 * SECOND)
    recorder.progress(at(1, 10))

    assert.equal(emitted.at(-1)?.slug, 'two')
  })

  test('reset forgets everything without emitting', () => {
    recorder.playing('book', at(1, 0))
    advance(30 * SECOND)
    recorder.paused(at(1, 30))
    const count = emitted.length

    recorder.reset()
    advance(5 * MINUTE)
    recorder.tick()
    recorder.bookChanged()

    assert.equal(emitted.length, count)
  })

  test('a cleared book forgets its open segment, and the next one has a new id', () => {
    recorder.playing('book', at(1, 0))
    advance(30 * SECOND)
    recorder.progress(at(1, 30))

    const before = segments().at(-1)?.id
    const count = emitted.length

    recorder.bookCleared('book')
    advance(10 * SECOND)
    recorder.progress(at(1, 40))
    recorder.bookChanged()

    assert.equal(emitted.length, count)

    recorder.playing('book', at(1, 40))
    advance(30 * SECOND)
    recorder.progress(at(1, 70))

    assert.notEqual(segments().at(-1)?.id, before)
  })

  test('clearing another book leaves the open segment alone', () => {
    recorder.playing('book', at(1, 0))
    advance(30 * SECOND)
    recorder.progress(at(1, 30))

    const before = segments().at(-1)?.id

    recorder.bookCleared('other')
    advance(30 * SECOND)
    recorder.progress(at(1, 60))

    assert.equal(segments().at(-1)?.id, before)
  })
})

describe('a jump with no segment open', () => {
  test('is still recorded, after a committed pause', () => {
    recorder.playing('book', at(1, 0))
    advance(30 * SECOND)
    recorder.paused(at(1, 30))
    advance(3 * MINUTE)
    recorder.tick()
    recorder.jumped('book', at(1, 30), at(2, 0), 'note')

    assert.deepEqual(kinds().slice(-2), ['pause', 'jump'])
  })
})
