import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  dropDraft,
  dropOtherAccounts,
  keepDraft,
  readDraft,
  type NoteDraft,
} from '../../src/notes/noteDraft.ts'

/**
 * The draft a note keeps across the end of a session (013 research R7): bound
 * to its account, one per book, and defensive about whatever storage holds.
 */

const KEY = 'voxlib.noteDrafts'

/** A `Storage` over a map, which can be told to refuse writes. */
function fakeStorage(refuseWrites = false): Storage & { held: Map<string, string> } {
  const held = new Map<string, string>()

  return {
    held,
    get length() {
      return held.size
    },
    clear: () => held.clear(),
    getItem: (key: string) => held.get(key) ?? null,
    key: (index: number) => [...held.keys()][index] ?? null,
    removeItem: (key: string) => void held.delete(key),
    setItem: (key: string, value: string) => {
      if (refuseWrites) {
        throw new Error('QuotaExceededError')
      }

      held.set(key, value)
    },
  }
}

const draft = (over: Partial<NoteDraft> = {}): NoteDraft => ({
  account: 'a@example.com',
  bookSlug: 'book',
  noteId: null,
  chapterPosition: 2,
  offsetSeconds: 1992,
  text: 'Перечитати',
  ...over,
})

describe('a kept draft', () => {
  test('is read back for its account and book, and for nobody else', () => {
    const storage = fakeStorage()

    keepDraft(draft(), storage)

    assert.deepEqual(readDraft('a@example.com', 'book', storage), draft())
    assert.equal(readDraft('b@example.com', 'book', storage), null)
    assert.equal(readDraft('a@example.com', 'other', storage), null)
  })

  test('is replaced by a second draft for the same book, whoever wrote it', () => {
    const storage = fakeStorage()

    keepDraft(draft({ text: 'перша' }), storage)
    keepDraft(draft({ account: 'b@example.com', text: 'друга' }), storage)

    assert.equal(readDraft('a@example.com', 'book', storage), null)
    assert.equal(readDraft('b@example.com', 'book', storage)?.text, 'друга')
  })

  test('keeps one draft for each book', () => {
    const storage = fakeStorage()

    keepDraft(draft({ bookSlug: 'one' }), storage)
    keepDraft(draft({ bookSlug: 'two' }), storage)

    assert.ok(readDraft('a@example.com', 'one', storage))
    assert.ok(readDraft('a@example.com', 'two', storage))
  })

  test('carries the note being edited', () => {
    const storage = fakeStorage()

    keepDraft(draft({ noteId: 'n-1' }), storage)

    assert.equal(readDraft('a@example.com', 'book', storage)?.noteId, 'n-1')
  })
})

describe('dropping drafts', () => {
  test("dropDraft removes one book's draft and no other", () => {
    const storage = fakeStorage()

    keepDraft(draft({ bookSlug: 'one' }), storage)
    keepDraft(draft({ bookSlug: 'two' }), storage)
    dropDraft('one', storage)

    assert.equal(readDraft('a@example.com', 'one', storage), null)
    assert.ok(readDraft('a@example.com', 'two', storage))
  })

  test("dropOtherAccounts keeps only that account's drafts", () => {
    const storage = fakeStorage()

    keepDraft(draft({ bookSlug: 'one' }), storage)
    keepDraft(draft({ bookSlug: 'two', account: 'b@example.com' }), storage)
    dropOtherAccounts('a@example.com', storage)

    assert.ok(readDraft('a@example.com', 'one', storage))
    assert.equal(readDraft('b@example.com', 'two', storage), null)
  })

  test('the last draft going takes the key with it', () => {
    const storage = fakeStorage()

    keepDraft(draft(), storage)
    dropDraft('book', storage)

    assert.equal(storage.held.has(KEY), false)
  })
})

describe('storage that cannot be trusted', () => {
  test('unreadable JSON, another version and an entry without text read as no drafts', () => {
    for (const stored of [
      '{not json',
      JSON.stringify({ version: 2, drafts: [draft()] }),
      JSON.stringify({ version: 1, drafts: [{ ...draft(), text: undefined }] }),
      JSON.stringify({ version: 1, drafts: 'x' }),
    ]) {
      const storage = fakeStorage()

      storage.setItem(KEY, stored)

      assert.equal(readDraft('a@example.com', 'book', storage), null, stored)
    }
  })

  test('a storage that refuses writes makes keeping a draft a no-op that does not throw', () => {
    const storage = fakeStorage(true)

    assert.doesNotThrow(() => keepDraft(draft(), storage))
    assert.equal(readDraft('a@example.com', 'book', storage), null)
  })

  test('no storage at all holds no drafts', () => {
    assert.doesNotThrow(() => keepDraft(draft(), null))
    assert.equal(readDraft('a@example.com', 'book', null), null)
  })
})
