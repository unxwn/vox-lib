/**
 * Everything the history says, in one place (012 contracts/ui.md section 2 and
 * 3), so the specs assert the same strings the page shows.
 */

export const HISTORY_TEXT = {
  tab: 'Історія',
  tabListName: 'Розділи, нотатки та історія',
  loading: 'Завантажуємо історію…',
  loadFailed: 'Не вдалося завантажити історію. Спробуйте пізніше.',
  empty:
    'Тут з’явиться, як ви слухали цю книжку: де зупинялися, куди переходили і що слухали на інших пристроях.',
  playFrom: 'Слухати звідси',
  otherDevice: 'на іншому пристрої',
  today: 'Сьогодні',
  yesterday: 'Вчора',
  to: ' до ',
  sectionHeading: 'Історія прослуховування',
  collapse: 'Згорнути історію',
} as const

export const HISTORY_CLEAR = {
  button: 'Очистити історію цієї книжки',
  groupName: 'Очистити історію цієї книжки?',
  question: 'Очистити історію цієї книжки? Позиція прослуховування і нотатки залишаться.',
  confirm: 'Очистити',
  cancel: 'Скасувати',
  done: 'Історію цієї книжки очищено.',
  failed: 'Не вдалося очистити історію. Спробуйте ще раз.',
  signedOut: 'Сеанс завершився. Увійдіть, щоб керувати історією.',
} as const

/** «Показати всю історію (23)». */
export function showAllText(count: number): string {
  return `Показати всю історію (${count})`
}

/** The causes of a jump as the list says them. */
export const CAUSE_TEXT = {
  note: 'Перехід з нотатки',
  chapter: 'Вибір розділу',
  slider: 'Перехід повзунком',
  history: 'Перехід з історії',
  back: 'Повернення назад',
  forward: 'Повернення вперед',
} as const

/** Genitive month names, for «5 грудня». */
export const MONTHS_GENITIVE = [
  'січня',
  'лютого',
  'березня',
  'квітня',
  'травня',
  'червня',
  'липня',
  'серпня',
  'вересня',
  'жовтня',
  'листопада',
  'грудня',
] as const
