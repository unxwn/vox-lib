import { clockTime, elapsedInWords } from '../player/timeInWords'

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
  // A removal or a read that finds the session ended; a write has SESSION_ENDED.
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

/**
 * The moment editor (013 contracts/ui.md sections 1 to 6). Names come from the
 * words drawn, never from an `aria-label` that differs from them.
 */
export const MOMENT_EDITOR = {
  title: 'Момент нотатки',
  chapter: 'Розділ',
  slider: 'Момент у розділі',
  nudges: 'Зсунути момент',
  timeField: 'Час у розділі',
  timeHint: 'Наприклад, 32:50 або 1:02:30.',
  current: 'Поточна позиція',
  preview: 'Прослухати',
  done: 'Готово',
  cancel: 'Скасувати',
  /** The visually hidden start of the moment button's name. */
  change: 'Змінити момент:',
  /** Beside the chapter choice, which a book without a recording cannot change (C2). */
  noRecordingChapter: 'У книжки зараз немає запису, тож розділ змінити не можна.',
} as const

/** What the editor's own status region says after a nudge, a typed time and «Поточна позиція». */
export function momentAnnouncement(seconds: number): string {
  return `Момент: ${elapsedInWords(seconds)}`
}

export function chapterAnnouncement(title: string): string {
  return `Розділ ${title}, з початку`
}

export function currentAnnouncement(title: string, seconds: number): string {
  return `Момент: ${title}, ${elapsedInWords(seconds)}`
}

/** The refusals beside the time field. */
export const MOMENT_PROBLEMS = {
  notATime: 'Напишіть час як 32:50 або 1:02:30.',
  pastEnd: (lengthSeconds: number) =>
    `У цьому розділі немає такого часу: він триває ${clockTime(lengthSeconds)}.`,
} as const

/** Why «Прослухати» is unavailable or did not play, in the words beside it. */
export const PREVIEW_UNAVAILABLE = {
  loading: 'Програвач ще завантажується. Спробуйте за мить.',
  failed: 'Програвач зараз не може відтворювати.',
  signedOut: 'Сеанс завершився. Увійдіть, щоб слухати.',
  noRecording: 'У книжки зараз немає запису.',
  network: 'Немає зв’язку. Спробуйте ще раз.',
  unavailable: 'Аудіо зараз недоступне. Спробуйте пізніше.',
} as const

/** The nudge buttons' faces: a true minus sign, so «−5 с» is one visual unit. */
export function nudgeLabel(delta: number): string {
  return `${delta < 0 ? '\u2212' : '+'}${Math.abs(delta)} с`
}

/** A save refused because the book no longer has the chapter (013 research R9). */
export const NOTE_NO_CHAPTER = 'Цього розділу вже немає в книжці. Оберіть інший розділ.'

/** The session ended under a note being written (013 contracts/ui.md section 8). */
export const SESSION_ENDED = {
  lost: 'Сеанс завершився, тож нотатку не збережено.',
  kept: 'Текст лишився на цьому пристрої.',
  signInAndSave: 'Увійти і зберегти',
  copyText: 'Скопіювати текст',
  copied: 'Текст скопійовано',
  copyRefused: 'Браузер не дозволив скопіювати. Текст виділено, скопіюйте його самі.',
} as const

/** The line shown with a note restored after signing in (013 contracts/ui.md section 9). */
export const RESTORED = {
  restored: 'Нотатку відновлено. Її ще не збережено.',
  restoredAsNew: 'Цієї нотатки вже немає, тож текст відкрито як нову нотатку.',
} as const
