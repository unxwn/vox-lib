import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  INITIAL,
  learned,
  press,
  readAnswered,
  reading,
  settled,
  type Entry,
} from '../../src/library/savedIntent.ts'

/** Every transition in 008 data-model.md, "Saved states". */

const known = (saved: boolean): Entry => ({
  ...INITIAL,
  status: 'known',
  confirmed: saved,
  intended: saved,
})

describe('a press', () => {
  test('flips the state on screen and sends it', () => {
    const step = press(known(false))

    assert.equal(step.entry.intended, true)
    assert.equal(step.send, true)
    assert.equal(step.entry.sending, true)
  })

  test('while a request is in flight changes the screen and sends nothing more', () => {
    const first = press(known(false))
    const second = press(first.entry)

    assert.equal(second.entry.intended, false)
    assert.equal(second.send, false)
  })

  test('while the state is unknown means save, and never remove', () => {
    const step = press({ ...INITIAL, status: 'reading' })

    assert.equal(step.entry.intended, true)
    assert.equal(step.send, true)
  })

  test('counts itself, so a read that began earlier can be told apart', () => {
    assert.equal(press(INITIAL).entry.presses, 1)
  })
})

describe('an answer to a write', () => {
  test('confirms what was sent and says so when nothing was pressed since', () => {
    const sent = press(known(false))
    const done = settled(sent.entry, true, 'done')

    assert.equal(done.entry.confirmed, true)
    assert.equal(done.entry.sending, false)
    assert.equal(done.entry.status, 'known')
    assert.equal(done.send, false)
    assert.equal(done.message, 'added')
  })

  test('says «прибрано» for a removal', () => {
    const done = settled(press(known(true)).entry, false, 'done')

    assert.equal(done.message, 'removed')
  })

  test('three presses before the first answer end with one follow-up carrying the third', () => {
    let entry = press(known(false)).entry
    entry = press(entry).entry
    entry = press(entry).entry

    assert.equal(entry.intended, true)

    const first = settled(entry, true, 'done')

    // The third press wants what the first sent, so nothing more is sent.
    assert.equal(first.send, false)
    assert.equal(first.message, 'added')
  })

  test('two presses before the first answer send the second one afterwards, silently', () => {
    let entry = press(known(false)).entry
    entry = press(entry).entry

    const first = settled(entry, true, 'done')

    assert.equal(first.send, true)
    assert.equal(first.entry.intended, false)
    assert.equal(first.entry.sending, true)
    assert.equal(first.message, undefined)

    const second = settled(first.entry, false, 'done')

    assert.equal(second.send, false)
    assert.equal(second.entry.confirmed, false)
    assert.equal(second.message, 'removed')
  })

  test('a failure puts the screen back to what was confirmed and says which call failed', () => {
    const save = settled(press(known(false)).entry, true, 'failed')

    assert.equal(save.entry.intended, false)
    assert.equal(save.entry.sending, false)
    assert.equal(save.send, false)
    assert.equal(save.message, 'saveFailed')

    const removal = settled(press(known(true)).entry, false, 'failed')

    assert.equal(removal.entry.intended, true)
    assert.equal(removal.message, 'removeFailed')
  })

  test('a failure after several presses drops them all, however many were made', () => {
    let entry = press(known(false)).entry
    entry = press(entry).entry
    entry = press(entry).entry

    const step = settled(entry, true, 'failed')

    assert.equal(step.entry.intended, false)
    assert.equal(step.send, false)
  })

  test('a 404 on a save names the book as gone, and a 401 names the session', () => {
    assert.equal(settled(press(known(false)).entry, true, 'gone').message, 'saveGone')
    assert.equal(settled(press(known(false)).entry, true, 'signedOut').message, 'signedOut')
  })

  test('a failure while the state is unknown leaves it unknown', () => {
    const step = settled(press(INITIAL).entry, true, 'failed')

    assert.equal(step.entry.status, 'unknown')
    assert.equal(step.entry.intended, false)
  })

  test('a success while the state is unknown makes it known', () => {
    const step = settled(press(INITIAL).entry, true, 'done')

    assert.equal(step.entry.status, 'known')
    assert.equal(step.entry.confirmed, true)
  })
})

describe('a read', () => {
  test('asked for on an unknown entry marks it reading, and on a known one changes nothing', () => {
    assert.equal(reading(INITIAL).status, 'reading')
    assert.deepEqual(reading(known(true)), known(true))
  })

  test('answers the entry when nothing has been pressed', () => {
    const answered = readAnswered(reading(INITIAL), { presses: 0, sending: false }, true)

    assert.equal(answered.status, 'known')
    assert.equal(answered.confirmed, true)
    assert.equal(answered.intended, true)
  })

  test('is dropped while a write is in flight', () => {
    const sent = press(reading(INITIAL)).entry
    const answered = readAnswered(sent, { presses: 0, sending: false }, false)

    assert.equal(answered.intended, true)
    assert.equal(answered.confirmed, false)
    assert.equal(answered.status, 'unknown')
  })

  test('is dropped after a press that was confirmed in the meantime, which the read predates', () => {
    const asked = reading(INITIAL)
    const pressed = settled(press(asked).entry, true, 'done').entry
    const answered = readAnswered(pressed, { presses: 0, sending: false }, false)

    assert.equal(answered.confirmed, true)
    assert.equal(answered.intended, true)
    assert.equal(answered.status, 'known')
  })

  test('is dropped when a write was in flight as it began, though it has been confirmed since', () => {
    const pressed = press(known(false))
    const started = { presses: pressed.entry.presses, sending: pressed.entry.sending }
    const confirmed = settled(pressed.entry, true, 'done').entry
    const answered = readAnswered(confirmed, started, false)

    assert.equal(answered.confirmed, true)
    assert.equal(answered.intended, true)
  })

  test('that failed leaves the state unknown, so a press saves', () => {
    const answered = readAnswered(reading(INITIAL), { presses: 0, sending: false }, null)

    assert.equal(answered.status, 'unknown')
    assert.equal(press(answered).entry.intended, true)
  })

  test('on a known entry refreshes it when nothing was pressed since it began', () => {
    const answered = readAnswered(known(true), { presses: 0, sending: false }, false)

    assert.equal(answered.confirmed, false)
    assert.equal(answered.intended, false)
  })
})

describe('what a removal or its undo learned', () => {
  test('is stored as known, and is not overwritten by a read that began before it', () => {
    const asked = reading(INITIAL)
    const started = { presses: asked.presses, sending: asked.sending }
    const taught = learned(asked, true)

    assert.equal(taught.status, 'known')
    assert.equal(taught.confirmed, true)
    assert.equal(taught.intended, true)

    const answered = readAnswered(taught, started, false)

    assert.equal(answered.confirmed, true)
    assert.equal(answered.intended, true)
  })

  test('leaves a toggle in flight to settle by the last press, which sends the follow-up', () => {
    const pressed = press(known(false))
    const taught = learned(pressed.entry, false)
    const answered = settled(taught, true, 'done')

    assert.equal(answered.send, true)
    assert.equal(answered.entry.intended, false)
  })
})
