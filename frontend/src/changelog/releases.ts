import { MONTHS_GENITIVE } from '../history/messages.ts'

/**
 * The releases listeners can read about, the one source of the «Що нового» page and of
 * the version in every page's footer (025).
 *
 * How to add a release:
 *
 * - A change a listener notices adds one at the top of `RELEASES`, in the same pull
 *   request that makes the change.
 * - The version is the next minor number. The major changes only when the owner says
 *   so, and then the minor is 0.
 * - The date is the day it merges. On the last rebase, correct it if the merge slipped, and
 *   take the next number again if another release reached `main` first.
 * - Each change is one or two short sentences in plain Ukrainian about what a listener
 *   can now do, what works differently or what was fixed that they could have met. No
 *   technology, code, tests or tooling.
 * - A change a listener does not notice adds nothing and keeps the version.
 *
 * `tests/unit/releases.test.ts` refuses a list that is out of order, has a gap, a bad
 * date or an empty release. The module is pure (no React, `.ts` import extensions, no
 * enums) so `node --test` can import it.
 */

/** One release a listener noticed. */
export type Release = {
  /** «1.2»: major and minor, whole numbers, no leading zeros. */
  readonly version: string
  /** The day it reached the live site, `YYYY-MM-DD`. */
  readonly date: string
  /** One or two plain Ukrainian sentences each, for listeners. At least one. */
  readonly changes: readonly string[]
}

/** Newest first. A new release goes at the top. */
export const RELEASES: readonly Release[] = [
  {
    version: '1.5',
    date: '2026-12-22',
    changes: [
      'На головній сторінці з’явилися дві полиці: «Радимо послухати» з книжками, які ми радимо, і «Нові надходження» з тими, що додані останніми.',
    ],
  },
  {
    version: '1.4',
    date: '2026-12-22',
    changes: [
      'Унизу кожної сторінки видно версію сайту, а сторінка «Що нового» розповідає, що змінилося для слухачів.',
    ],
  },
  {
    version: '1.3',
    date: '2026-12-22',
    changes: [
      'На телефоні розгорнутий програвач тепер плавно згортається рухом униз з будь-якого місця вгорі, а рух угору відкриває розділи, нотатки й історію на весь екран.',
    ],
  },
  {
    version: '1.2',
    date: '2026-12-15',
    changes: [
      'Розгорнутий програвач тепер вміщується на одному екрані й на комп’ютері, й на телефоні, а позаду нього видно кольори обкладинки.',
      'Швидкість і таймер сну можна скинути одним натисканням, а після закриття книжки можна одразу продовжити слухати з повідомлення.',
      'Програвач, меню й невеликі вікна з’являються та зникають плавно. Якщо на пристрої вимкнено анімацію, усе лишається нерухомим.',
      'Поки сторінка чекає на дані, на місці майбутнього вмісту видно його обриси, тож нічого не стрибає.',
      'Сторінки входу, реєстрації й відновлення пароля стали зрозумілішими, а меню за вашим значком угорі веде до бібліотеки, історії та нотаток.',
      'У «Моїй бібліотеці» з’явилися «Історія» та «Нотатки»: усе прослухане й усі нотатки з усіх книжок в одному місці.',
      'У формі «Написати нам» вид повідомлення тепер обирають одним натисканням: ідея, побажання чи скарга, з поясненням до кожного.',
    ],
  },
  {
    version: '1.1',
    date: '2026-12-11',
    changes: [
      'Головна сторінка коротко розповідає, для кого ця бібліотека, і має помітні кнопки до каталогу та сторінки «Про проєкт».',
      'Сторінка «Про проєкт» тепер розповідає, що вже працює і що буде далі.',
    ],
  },
  {
    version: '1.0',
    date: '2026-12-10',
    changes: [
      'Бібліотека відкрилася: каталог українських аудіокниг і їхніх авторів, з пошуком на кожній сторінці.',
      'Після реєстрації й підтвердження пошти можна слухати книжки, для яких уже є запис: розділи, швидкість, перемотування вперед і назад.',
      'Місце, де ви зупинилися, зберігається, і слухати можна далі з будь-якого вашого пристрою.',
      'Програвачем можна керувати з екрана блокування й кнопками навушників, а на комп’ютері ще й змінювати гучність.',
      'Таймер сну плавно зупиняє відтворення через обраний час або в кінці розділу.',
      'У «Моїй бібліотеці» зберігаються книжки, які ви відклали або почали слухати.',
      'До будь-якої миті книжки можна додати власну нотатку й повернутися до неї пізніше.',
      'Історія прослуховування показує, що й коли ви слухали, а після переходу програвач пропонує повернутися туди, де ви були.',
      'Унизу кожної сторінки можна написати нам або повідомити про помилку.',
      'Сайт зроблено так, щоб ним можна було користуватися з клавіатури та з програмою екранного доступу.',
    ],
  },
]

/** What the footer shows: always `RELEASES[0].version`. */
export const CURRENT_VERSION: string = RELEASES[0].version

/** «15 грудня 2026» from «2026-12-15», without a Date, so no time zone can move it. */
export function releaseDateInWords(date: string): string {
  const [year, month, day] = date.split('-')
  return `${Number(day)} ${MONTHS_GENITIVE[Number(month) - 1]} ${year}`
}
