/**
 * What the feedback page checks before it sends, as pure functions (research
 * R8, contracts/ui.md sections 3 and 5). No React and no imports, so Node's
 * own test runner imports it directly.
 *
 * These are the API's rules, written a second time because the page has to
 * answer before a request is made. They agree on the count because both sides
 * measure UTF-16 code units after the same normalisation, which is exactly what
 * `string.Length` and `.length` are. Both sides are tested against the same
 * table of sentences, and the API's answer wins whenever they differ.
 */

/** The short tokens a link carries; the API's names are in `WIRE_KIND`. */
export type Kind = 'idea' | 'book' | 'bug'

export const KINDS: readonly { kind: Kind; label: string; description: string }[] = [
  { kind: 'idea', label: 'Ідея', description: 'Як зробити бібліотеку кращою.' },
  { kind: 'book', label: 'Побажання', description: 'Книжка, яку ви хочете тут почути.' },
  { kind: 'bug', label: 'Скарга', description: 'Щось не працює або працює не так.' },
]

export const WIRE_KIND: Record<Kind, 'idea' | 'bookRequest' | 'bug'> = {
  idea: 'idea',
  book: 'bookRequest',
  bug: 'bug',
}

export const LIMITS = {
  message: 4000,
  bookTitle: 300,
  bookAuthor: 300,
  page: 500,
  replyEmail: 254,
} as const

/** Every field is kept while the kind changes, so switching back restores it (FR-008). */
export type Draft = {
  kind: Kind
  message: string
  bookTitle: string
  bookAuthor: string
  page: string
  replyEmail: string
}

export type DraftField = Exclude<keyof Draft, 'kind'>

export type Errors = Partial<Record<DraftField, string>>

export const EMPTY_DRAFT: Draft = {
  kind: 'idea',
  message: '',
  bookTitle: '',
  bookAuthor: '',
  page: '',
  replyEmail: '',
}

/** The fields each kind shows, apart from the reply address every kind has. */
export const FIELDS_OF: Record<Kind, readonly DraftField[]> = {
  idea: ['message'],
  book: ['bookTitle', 'bookAuthor', 'message'],
  bug: ['message', 'page'],
}

const ONE_LINE = 'Це поле має бути одним рядком.'

/** Trimmed, with line breaks in the message reduced to one character. */
function clean(value: string, isMessage: boolean): string {
  return (isMessage ? value.replace(/\r\n?/g, '\n') : value).trim()
}

const CONTROL = /\p{Cc}/u
const CONTROL_OTHER_THAN_BREAK_AND_TAB = /[^\P{Cc}\n\t]/u

/** A deliberately plain test; the API's parser has the last word. */
export const ADDRESS = /^[^\s@<>]+@[^\s@<>]+$/

function note(errors: Errors, field: DraftField, sentence: string | undefined) {
  if (sentence !== undefined) {
    errors[field] = sentence
  }
}

function checkLine(value: string, limit: number, tooLong: (length: number) => string) {
  if (value.length > limit) {
    return tooLong(value.length)
  }

  return CONTROL.test(value) ? ONE_LINE : undefined
}

/** One sentence per failing field, from contracts/ui.md section 5. */
export function check(draft: Draft): Errors {
  const errors: Errors = {}
  const fields = FIELDS_OF[draft.kind]
  const message = clean(draft.message, true)

  if (fields.includes('message')) {
    if (message === '' && draft.kind !== 'book') {
      errors.message =
        draft.kind === 'bug' ? 'Опишіть, що сталося.' : 'Напишіть вашу ідею чи пропозицію.'
    } else if (message.length > LIMITS.message) {
      errors.message = `Повідомлення задовге: не більше ${LIMITS.message} символів, зараз ${message.length}.`
    } else if (CONTROL_OTHER_THAN_BREAK_AND_TAB.test(message)) {
      errors.message = 'Повідомлення містить недопустимі символи.'
    }
  }

  if (fields.includes('bookTitle')) {
    const title = clean(draft.bookTitle, false)

    note(
      errors,
      'bookTitle',
      title === ''
        ? 'Вкажіть назву книжки.'
        : checkLine(
            title,
            LIMITS.bookTitle,
            (length) => `Назва задовга: не більше ${LIMITS.bookTitle} символів, зараз ${length}.`,
          ),
    )
  }

  if (fields.includes('bookAuthor')) {
    note(
      errors,
      'bookAuthor',
      checkLine(
        clean(draft.bookAuthor, false),
        LIMITS.bookAuthor,
        (length) =>
          `Ім’я автора задовге: не більше ${LIMITS.bookAuthor} символів, зараз ${length}.`,
      ),
    )
  }

  if (fields.includes('page')) {
    note(
      errors,
      'page',
      checkLine(
        clean(draft.page, false),
        LIMITS.page,
        (length) => `Адреса сторінки задовга: не більше ${LIMITS.page} символів, зараз ${length}.`,
      ),
    )
  }

  const reply = clean(draft.replyEmail, false)

  if (reply !== '') {
    note(
      errors,
      'replyEmail',
      reply.length > LIMITS.replyEmail
        ? `Адреса задовга: не більше ${LIMITS.replyEmail} символів.`
        : CONTROL.test(reply)
          ? ONE_LINE
          : ADDRESS.test(reply)
            ? undefined
            : 'Це не схоже на адресу електронної пошти.',
    )
  }

  return errors
}

/**
 * What a link to the page may fill in (contracts/ui.md section 4). Anything
 * unknown is ignored. `from` is taken only as a path on this site, by the same
 * rule as `returnPath` in sign-in.tsx, so a link cannot put another address in
 * front of the owner as if it were a page of the site. Nothing is trimmed or
 * cut: an over-long value is refused on sending like typed text.
 */
export function readPrefill(parameters: URLSearchParams): Partial<Draft> {
  const found: Partial<Draft> = {}

  const kind = KINDS.find(({ kind: known }) => known === parameters.get('kind'))
  if (kind !== undefined) {
    found.kind = kind.kind
  }

  const title = parameters.get('title')
  if (title !== null) {
    found.bookTitle = title
  }

  const author = parameters.get('author')
  if (author !== null) {
    found.bookAuthor = author
  }

  const from = parameters.get('from')
  if (from !== null && from.startsWith('/') && !from.startsWith('//') && !from.includes('\\')) {
    found.page = from
  }

  return found
}

/** The body of `POST /api/feedback`: only the chosen kind's fields, trimmed. */
export type FeedbackBody = {
  kind: 'idea' | 'bookRequest' | 'bug'
  message?: string
  bookTitle?: string
  bookAuthor?: string
  page?: string
  replyEmail?: string
  extra: string
}

export function toRequest(draft: Draft, extra: string): FeedbackBody {
  const body: FeedbackBody = { kind: WIRE_KIND[draft.kind], extra }

  for (const field of FIELDS_OF[draft.kind]) {
    body[field] = clean(draft[field], field === 'message')
  }

  const reply = clean(draft.replyEmail, false)

  if (reply !== '') {
    body.replyEmail = reply
  }

  return body
}
