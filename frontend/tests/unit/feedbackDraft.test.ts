import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  EMPTY_DRAFT,
  KINDS,
  LIMITS,
  check,
  readPrefill,
  toRequest,
  type Draft,
} from '../../src/feedback/draft.ts'

/** Every sentence in specs/007-feedback-form/contracts/ui.md section 5 that the page can say. */

const idea = (message: string, replyEmail = ''): Draft => ({
  ...EMPTY_DRAFT,
  kind: 'idea',
  message,
  replyEmail,
})
const book = (bookTitle: string, rest: Partial<Draft> = {}): Draft => ({
  ...EMPTY_DRAFT,
  kind: 'book',
  bookTitle,
  ...rest,
})
const bug = (message: string, page = ''): Draft => ({ ...EMPTY_DRAFT, kind: 'bug', message, page })

const of = (length: number) => 'а'.repeat(length)

describe('check', () => {
  test('a valid draft of each kind has no error', () => {
    assert.deepEqual(check(idea('Додайте таймер.')), {})
    assert.deepEqual(check(book('Чорна рада')), {})
    assert.deepEqual(check(bug('Звук пропав.')), {})
  })

  test('a missing message is worded for its kind', () => {
    assert.equal(check(idea('')).message, 'Напишіть вашу ідею чи пропозицію.')
    assert.equal(check(bug('')).message, 'Опишіть, що сталося.')
  })

  test('whitespace alone counts as empty', () => {
    assert.equal(check(idea(' \n\t ')).message, 'Напишіть вашу ідею чи пропозицію.')
    assert.equal(check(book('  ')).bookTitle, 'Вкажіть назву книжки.')
  })

  test('a book request needs no comment', () => {
    assert.deepEqual(check(book('Чорна рада', { message: '' })), {})
  })

  test('the message limit is allowed, one over is refused with the length found', () => {
    assert.equal(check(idea(of(LIMITS.message))).message, undefined)
    assert.equal(
      check(idea(of(LIMITS.message + 1))).message,
      'Повідомлення задовге: не більше 4000 символів, зараз 4001.',
    )
  })

  test('a CRLF pair is one character, as the API counts it', () => {
    assert.equal(check(idea('а\r\n'.repeat(1999) + 'а')).message, undefined)
    assert.equal(
      check(idea('а\r\n'.repeat(2000) + 'а')).message,
      'Повідомлення задовге: не більше 4000 символів, зараз 4001.',
    )
  })

  test('surrounding whitespace is not counted', () => {
    assert.equal(check(idea(`  ${of(LIMITS.message)}\n\n`)).message, undefined)
  })

  test('a message may hold line breaks and tabs and no other control character', () => {
    assert.equal(check(idea('a\n\tb')).message, undefined)
    assert.equal(check(idea('a\u0007b')).message, 'Повідомлення містить недопустимі символи.')
  })

  test('the one-line fields have their limits and their sentences', () => {
    assert.equal(
      check(book(of(LIMITS.bookTitle + 1))).bookTitle,
      'Назва задовга: не більше 300 символів, зараз 301.',
    )
    assert.equal(
      check(book('Т', { bookAuthor: of(LIMITS.bookAuthor + 1) })).bookAuthor,
      'Ім’я автора задовге: не більше 300 символів, зараз 301.',
    )
    assert.equal(
      check(bug('x', of(LIMITS.page + 1))).page,
      'Адреса сторінки задовга: не більше 500 символів, зараз 501.',
    )
    assert.equal(check(book(of(LIMITS.bookTitle))).bookTitle, undefined)
  })

  test('a line break in a one-line field is refused', () => {
    const sentence = 'Це поле має бути одним рядком.'

    assert.equal(check(book('перший\nдругий')).bookTitle, sentence)
    assert.equal(check(book('Т', { bookAuthor: 'a\rb' })).bookAuthor, sentence)
    assert.equal(check(bug('x', 'a\nb')).page, sentence)
    assert.equal(check(idea('x', 'a@example.com\nBcc: b@example.com')).replyEmail, sentence)
  })

  test('the reply address is optional, and judged when given', () => {
    assert.equal(check(idea('x', '')).replyEmail, undefined)
    assert.equal(check(idea('x', '   ')).replyEmail, undefined)
    assert.equal(check(idea('x', 'reader@example.com')).replyEmail, undefined)
    assert.equal(
      check(idea('x', 'не адреса')).replyEmail,
      'Це не схоже на адресу електронної пошти.',
    )
    assert.equal(
      check(idea('x', `${of(LIMITS.replyEmail)}@example.com`)).replyEmail,
      'Адреса задовга: не більше 254 символів.',
    )
  })

  test('fields of another kind are not judged', () => {
    const draft: Draft = {
      ...idea('Ідея'),
      bookTitle: of(5000),
      bookAuthor: 'a\nb',
      page: of(5000),
    }

    assert.deepEqual(check(draft), {})
  })
})

describe('toRequest', () => {
  test('sends only the chosen kind, trimmed, with the hidden field', () => {
    const draft: Draft = {
      kind: 'book',
      message: '  коментар\r\nдругий  ',
      bookTitle: ' Чорна рада ',
      bookAuthor: '',
      page: '/books/x',
      replyEmail: ' reader@example.com ',
    }

    assert.deepEqual(toRequest(draft, ''), {
      kind: 'bookRequest',
      extra: '',
      bookTitle: 'Чорна рада',
      bookAuthor: '',
      message: 'коментар\nдругий',
      replyEmail: 'reader@example.com',
    })
  })

  test('leaves out the other kinds fields and an empty reply address', () => {
    const body = toRequest({ ...EMPTY_DRAFT, kind: 'idea', message: 'x', bookTitle: 'Т' }, 'bot')

    assert.deepEqual(body, { kind: 'idea', extra: 'bot', message: 'x' })
  })

  test('names the kinds as the API does', () => {
    assert.equal(toRequest(bug('x'), '').kind, 'bug')
    assert.equal(toRequest(book('Т'), '').kind, 'bookRequest')
    assert.equal(toRequest(idea('x'), '').kind, 'idea')
  })
})

describe('KINDS', () => {
  test('say Ідея, Побажання and Скарга, each with the line that explains it (021 FR-029)', () => {
    assert.deepEqual(
      KINDS.map(({ kind, label, description }) => [kind, label, description]),
      [
        ['idea', 'Ідея', 'Як зробити бібліотеку кращою.'],
        ['book', 'Побажання', 'Книжка, яку ви хочете тут почути.'],
        ['bug', 'Скарга', 'Щось не працює або працює не так.'],
      ],
    )
  })
})

describe('readPrefill', () => {
  const read = (query: string) => readPrefill(new URLSearchParams(query))

  test('takes the kind, the title, the author and a path of this site', () => {
    assert.deepEqual(read('kind=book&title=Чорна%20рада&author=Куліш'), {
      kind: 'book',
      bookTitle: 'Чорна рада',
      bookAuthor: 'Куліш',
    })
    assert.deepEqual(read('kind=bug&from=%2Fbooks%2Fx'), { kind: 'bug', page: '/books/x' })
  })

  test('ignores an unknown kind and parameters it does not know', () => {
    assert.deepEqual(read('kind=nonsense&x=1'), {})
    assert.deepEqual(read('kind=Bug'), {})
  })

  test('takes from only as a path on this site', () => {
    assert.deepEqual(read('from=%2F%2Fevil.example'), {})
    assert.deepEqual(read('from=https%3A%2F%2Fevil.example'), {})
    assert.deepEqual(read('from=%2F%5Cevil.example'), {})
    assert.deepEqual(read('from=books'), {})
  })

  test('does not trim or cut what it is given', () => {
    assert.equal(read(`title=${' '.repeat(2)}${'а'.repeat(400)}`).bookTitle?.length, 402)
  })
})
