# Contract: `frontend/src/changelog/releases.ts`

The one place releases are written (FR-014). Pure: no React, no runtime imports except
`../history/messages.ts` (for `MONTHS_GENITIVE`), sibling imports with the `.ts` extension, no
enums and no parameter properties, so `node --test` can import it (`frontend/CLAUDE.md`, "Pure
modules").

## Exports

```ts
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
export const RELEASES: readonly Release[]

/** What the footer shows: always `RELEASES[0].version`. */
export const CURRENT_VERSION: string

/** «15 грудня 2026» from «2026-12-15», without a Date, so no time zone can move it. */
export function releaseDateInWords(date: string): string
```

The module's header comment states the rules for adding a release, in this order: a change a
listener notices adds one at the top in the same pull request; the version is the next minor number
(the major only when the owner says so, then minor 0); the date is the day it merges, corrected on
the last rebase if it slips; each change is one or two short sentences in plain Ukrainian about what
a listener can now do, what works differently or what was fixed that they could have met, with no
technology, code, tests or tooling; a change a listener does not notice adds nothing.

## Seed (copy exactly)

Apostrophes are `’` (U+2019), as in the rest of the site's copy. Quotation marks are «».

### 1.2, 2026-12-15

1. Розгорнутий програвач тепер вміщується на одному екрані й на комп’ютері, й на телефоні, а позаду
   нього видно кольори обкладинки.
2. Швидкість і таймер сну можна скинути одним натисканням, а після закриття книжки можна одразу
   продовжити слухати з повідомлення.
3. Програвач, меню й невеликі вікна з’являються та зникають плавно. Якщо на пристрої вимкнено
   анімацію, усе лишається нерухомим.
4. Поки сторінка чекає на дані, на місці майбутнього вмісту видно його обриси, тож нічого не
   стрибає.
5. Сторінки входу, реєстрації й відновлення пароля стали зрозумілішими, а меню за вашим значком
   угорі веде до бібліотеки, історії та нотаток.
6. У «Моїй бібліотеці» з’явилися «Історія» та «Нотатки»: усе прослухане й усі нотатки з усіх книжок
   в одному місці.
7. У формі «Написати нам» вид повідомлення тепер обирають одним натисканням: ідея, побажання чи скарга, з поясненням до кожного.

### 1.1, 2026-12-11

1. Головна сторінка коротко розповідає, для кого ця бібліотека, і має помітні кнопки до каталогу та
   сторінки «Про проєкт».
2. Сторінка «Про проєкт» тепер розповідає, що вже працює і що буде далі.

### 1.0, 2026-12-10

1. Бібліотека відкрилася: каталог українських аудіокниг і їхніх авторів, з пошуком на кожній
   сторінці.
2. Після реєстрації й підтвердження пошти можна слухати книжки, для яких уже є запис: розділи, швидкість,
   перемотування вперед і назад.
3. Місце, де ви зупинилися, зберігається, і слухати можна далі з будь-якого вашого пристрою.
4. Програвачем можна керувати з екрана блокування й кнопками навушників, а на комп’ютері ще й
   змінювати гучність.
5. Таймер сну плавно зупиняє відтворення через обраний час або в кінці розділу.
6. У «Моїй бібліотеці» зберігаються книжки, які ви відклали або почали слухати.
7. До будь-якої миті книжки можна додати власну нотатку й повернутися до неї пізніше.
8. Історія прослуховування показує, що й коли ви слухали, а після переходу програвач пропонує
   повернутися туди, де ви були.
9. Унизу кожної сторінки можна написати нам або повідомити про помилку.
10. Сайт зроблено так, щоб ним можна було користуватися з клавіатури та з програмою екранного доступу.

## Releases merged after this contract was written

Before 025 merges, its implementer runs `git log --oneline origin/main` and, for every
listener-visible merge after 39ae87f (for example 022, 023 or 024 if they merged first), adds a
release at the top with the next minor number, in the style above.
