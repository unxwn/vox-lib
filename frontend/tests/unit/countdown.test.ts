import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { done, left, pause, resume, start, wait } from '../../src/library/countdown.ts'

describe('the undo message countdown', () => {
  it('a running countdown reaches zero at its total and not before', () => {
    const countdown = start(8000, 1000)

    assert.equal(left(countdown, 1000), 8000)
    assert.equal(left(countdown, 5000), 4000)
    assert.equal(done(countdown, 8999), false)
    assert.equal(done(countdown, 9000), true)
    assert.equal(left(countdown, 20000), 0)
  })

  it('a pause holds what was left, however long it lasts', () => {
    const held = pause(start(8000, 0), 3000)

    assert.equal(left(held, 3000), 5000)
    assert.equal(left(held, 60000), 5000)
    assert.equal(done(held, 60000), false)
  })

  it('a resume continues from the held value', () => {
    const held = pause(start(8000, 0), 3000)
    const again = resume(held, 10000)

    assert.equal(left(again, 10000), 5000)
    assert.equal(left(again, 12000), 3000)
    assert.equal(done(again, 14999), false)
    assert.equal(done(again, 15000), true)
  })

  it('two pauses in a row, or two resumes, change nothing', () => {
    const once = pause(start(8000, 0), 3000)

    assert.deepEqual(pause(once, 6000), once)

    const running = resume(once, 7000)

    assert.deepEqual(resume(running, 9000), running)
  })

  it('a pause and a resume at the same moment lose no time', () => {
    const countdown = resume(pause(start(8000, 0), 2500), 2500)

    assert.equal(left(countdown, 2500), 5500)
  })

  it('under a millisecond left counts as over, and a timer is asked for whole milliseconds', () => {
    const countdown = start(8000, 0)

    assert.equal(done(countdown, 7998.4), false)
    assert.equal(wait(countdown, 7998.4), 2)
    assert.equal(done(countdown, 7999.4), true)
    assert.equal(wait(countdown, 0), 8000)
    assert.equal(wait(countdown, 8000), 0)
  })

  it('a timer that fired early looks again and finds the end after waiting for what is left', () => {
    const countdown = resume(pause(start(8000, 0), 2500.5), 3000)
    const early = 3000 + 5497.8

    assert.equal(done(countdown, early), false)
    assert.equal(wait(countdown, early), 2)
    assert.equal(done(countdown, early + wait(countdown, early)), true)
  })
})
