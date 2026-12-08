/**
 * Everything the notes say, in one place (011 contracts/ui.md): the polite
 * announcements, and the sentences that stand next to a field or a note when
 * something did not work. A failure is said in words where it happened and is
 * never announced as success (FR-017).
 */

/** 011 FR-012 and FR-019, as the server holds them (`NoteLimits`). */
export const NOTE_MAX_LENGTH = 2000
export const NOTE_MAX_PER_BOOK = 500

/** The remaining-characters hint appears once fewer than this many remain. */
export const REMAINING_HINT_BELOW = 200

export const NOTE_ANNOUNCEMENTS = {
  saved: 'Нотатку збережено',
  changed: 'Нотатку змінено',
  removed: 'Нотатку видалено',
} as const

export const NOTE_PROBLEMS = {
  empty: 'Напишіть кілька слів: порожню нотатку не збережено.',
  limit: `На цій книжці вже ${NOTE_MAX_PER_BOOK} нотаток. Видаліть непотрібну, щоб додати нову.`,
  signedOut: 'Сеанс завершився. Увійдіть, щоб записувати нотатки.',
  saveFailed: 'Не вдалося зберегти нотатку. Перевірте з’єднання та спробуйте ще раз.',
  changeFailed: 'Не вдалося змінити нотатку. Перевірте з’єднання та спробуйте ще раз.',
  removeFailed: 'Не вдалося видалити нотатку. Перевірте з’єднання та спробуйте ще раз.',
  gone: 'Цієї нотатки вже немає.',
  loadFailed: 'Не вдалося завантажити нотатки. Перевірте з’єднання та спробуйте ще раз.',
} as const

/** The characters a note's text may still take, as the sentence beside its field. */
export function remainingText(remaining: number): string {
  return `Залишилося символів: ${remaining}`
}
