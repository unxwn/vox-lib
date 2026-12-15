import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  IDLE,
  begin,
  end,
  nextChangeAt,
  tick,
  viewAt,
  WAIT_MINIMUM_MS,
  WAIT_THRESHOLD_MS,
} from '../../src/loading/waiting.ts'

describe('the waiting timeline', () => {
  it('an idle place has nothing to wait for', () => {
    assert.equal(viewAt(IDLE, 0), 'done')
    assert.equal(nextChangeAt(IDLE, 0), null)
  })

  it('draws nothing until the threshold, then the waiting face', () => {
    const clock = begin(IDLE, 0)
    assert.equal(viewAt(clock, 0), 'blank')
    assert.equal(viewAt(tick(clock, 299), 299), 'blank')
    assert.equal(viewAt(tick(clock, 300), 300), 'waiting')
    assert.equal(WAIT_THRESHOLD_MS, 300)
  })

  it('a wait that ends under the threshold is never drawn', () => {
    const clock = end(begin(IDLE, 0), 250)
    assert.equal(viewAt(clock, 250), 'done')
    assert.equal(clock.shownAt, null)
  })

  it('a drawn wait that ends early is held to the minimum', () => {
    const shown = tick(begin(IDLE, 0), 300)
    const clock = end(shown, 350)
    assert.equal(viewAt(clock, 350), 'waiting')
    assert.equal(viewAt(clock, 799), 'waiting')
    assert.equal(viewAt(clock, 800), 'done')
    assert.equal(WAIT_MINIMUM_MS, 500)
  })

  it('a drawn wait that ends late goes at once', () => {
    const clock = end(tick(begin(IDLE, 0), 300), 2000)
    assert.equal(viewAt(clock, 1999), 'waiting')
    assert.equal(viewAt(clock, 2000), 'done')
  })

  it('a wait that ends past the threshold before its face was drawn is never drawn', () => {
    const clock = end(begin(IDLE, 0), 301)
    assert.equal(clock, IDLE)
    assert.equal(viewAt(clock, 301), 'done')
  })

  it('says when the view changes next', () => {
    const waiting = begin(IDLE, 0)
    assert.equal(nextChangeAt(waiting, 0), 300)
    const shown = tick(waiting, 300)
    assert.equal(nextChangeAt(shown, 400), null)
    assert.equal(nextChangeAt(end(shown, 350), 350), 800)
    assert.equal(nextChangeAt(end(shown, 2000), 2000), 2000)
  })

  it('goes idle once a held face is released', () => {
    const clock = end(tick(begin(IDLE, 0), 300), 350)
    assert.equal(tick(clock, 799), clock)
    assert.equal(tick(clock, 800), IDLE)
  })

  it('a second wait after the first starts again from blank', () => {
    const first = end(tick(begin(IDLE, 0), 300), 350)
    const second = begin(first, 400)
    assert.equal(viewAt(second, 400), 'blank')
    assert.equal(viewAt(tick(second, 700), 700), 'waiting')
  })

  it('a wait already under way is not restarted', () => {
    const clock = begin(IDLE, 0)
    assert.equal(begin(clock, 100), clock)
  })
})
