# Backlog

Work that is agreed but deliberately not done yet. Feature specs keep their own open tasks in
`specs/*/tasks.md`; this file is the one place that lists them together, with what has no spec yet.
Strike an item out (or delete it) in the same pull request that finishes it.

## Deferred to the end: manual screen reader passes

Agreed 2026-12-06: done once, on real devices, after the planned features are in, rather than per
feature. VoiceOver on iOS and TalkBack on Android, each journey recorded in that feature's
`manual-verification.md`.

| Feature              | Open tasks                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------- |
| 001 browse catalogue | T037, T051, T062                                                                               |
| 002 user accounts    | T052, T063, T079, T092, T099                                                                   |
| 003 visual identity  | T025                                                                                           |
| 005 audio playback   | T082 (the passes T078 wrote down)                                                              |
| 006 site redesign    | no task yet: cards, book hero and progress, player settings sheet, avatar menu, phone search   |
| 007 feedback form    | `specs/007-feedback-form/manual-verification.md`: screen readers, a real reply, AutoFill       |
| 008 personal library | `specs/008-personal-library/quickstart.md` "Manual pass": the save toggle, the library, home   |
| 009 sleep timer      | `specs/009-sleep-timer/manual-verification.md`: locked screen, then screen readers             |
| 015 volume and close | `specs/015-player-volume-close/manual-verification.md`: VoiceOver, TalkBack, a real iPad       |
| 016 chapter titles   | `specs/016-chapter-titles/manual-verification.md`: VoiceOver, TalkBack                         |
| 018 player redesign  | `specs/018-player-redesign/manual-verification.md`: VoiceOver, TalkBack, iOS Safari focus ring |
| 019 motion           | `specs/019-motion/manual-verification.md`: Safari, Firefox, VoiceOver, TalkBack                |

## Technical debt and checks

- **Open spec tasks (41 at the last count, 2026-12-21)**: none is work to finish alone in code. They
  are the manual screen reader passes and quickstart walks (listed above, with 001 T067 and T069,
  002 T104 and T106, 008 T049, 009 T030, 013 T045), the 010 production drills and owner tasks (T037,
  T052, T053, T056 to T058, T061, T062), and 014's ground texture and light (T002, T023 to T036),
  which wait for the owner's approval of the texture (T023).
- ~~**004 T113, T114**: the missing browser specs `covers.spec.ts` and `session-chrome.spec.ts`.~~
  Done 2026-12-21. The slow-connection measure of SC-018 is written once, with 001 T066.
- ~~**004 T115**: `HttpAccountSession.cs` references `VoxLib.Dal` outside the composition root
  (Constitution II).~~ Done 2026-12-21: `IAccountPrincipals` in `.Model`, and Constitution II (1.2.1)
  now names `Hosting/` and `Commands/` as part of the composition root.
- ~~**004 T116**: restore `loader` on `catalogue-page.tsx` once the catalogue passes 20 books.~~
  Done 2026-12-21: `tests/unit/catalogue-paging.test.ts` fails when the seed passes the page size
  while the route is still a `clientLoader`.
- ~~**001 T064**: CI check that `frontend/src/api/schema.d.ts` matches the API (CI never runs
  `gen:api-types`).~~ Done 2026-12-21.
- ~~**001 T065, T066**: prerender output assertion; catalogue load time on a slow connection.~~
  Done 2026-12-21 (`tests/perf/catalogue-load.spec.ts`, built site only).
- ~~**001 T063**: README prerequisites.~~ Done 2026-12-21.
- **Quickstart walks and container rebuild checks**: 001 T067, T069, 002 T104, T106.
- **020 R15.1, the loading shell for the routes that are not prerendered**: `__spa-fallback.html`
  holds no shell before scripts run, for the library, the account pages, the feedback form and the
  search. Left because the root fallback (research R5, corrected) draws only after hydration, and the
  static document would need a shell per route.
- **Flaky test**: `header-search.spec.ts` "confirming an address can run a search by keyboard
  alone" races the confirm page moving focus to its heading. Wait for the confirm result before
  focusing the field.
- **Flaky under the full parallel run only** (seen 2026-12-08 and 2026-12-09, passes alone and with
  its file): `notes.spec.ts` "a sheet that goes with the expanded view gives playback back, once"
  times out clicking the dock's «Нотатка», which is detached from the DOM again and again for 30
  seconds, so something remounts the dock in a loop. Run the suite with
  `--trace=retain-on-failure` until it fails and read the trace. `catalogue.spec.ts` "focus moves
  to the results heading when the page changes" is the HMR duplicate case after all (2026-12-09):
  once the dev server has served an edited stylesheet or a `vite build` has run beside it, it fails
  alone every time, five runs of five, and a restart of `pnpm dev` makes it pass again.
- **Flaky under load, seen once (2026-12-21, built-site suite with the machine at load 8 to 12)**:
  `password-field.spec.ts` "the password is hidden again after a submit" and `player-swipe.spec.ts`
  "a long drag" failed in the full run and passed when their files ran alone. Watch whether they
  recur before looking for a cause.
- ~~**The slider's total can lag a refined duration by seconds** (seen 2026-12-09)~~ Fixed in 014.
  The cause was not `switching` (it is never true when those `durationchange` events arrive) but
  `PositionSlider`: pressing End held the value clamped to the length of that moment, so when the
  browser refined the length, the total moved on and the elapsed stayed behind, «1:52:37 з 1:52:39».
  The held value now keeps the top of the range and is clamped only when shown. The test now also
  waits for nothing more than that: the element's own position stays where End put it, and the
  browser's estimate of the length may overshoot the real one (6757 became 6768 while it read on).
- **A «Продовжити слухати» card of a book left by starting another is stale** (found while planning
  015, research R9): a book that was not closed but replaced keeps showing the place its list was
  read with until the page reloads. Closing does not have it, because the closed place wins.
- **019 US6 not shipped, the page cross-fade** (dropped in review 2026-12-11, `specs/019-motion/`
  T045): Chromium drops pointer input for the whole of a view transition (clicks go to the root
  element and are lost, measured 350 to 800 ms per navigation, with motion on or off), which breaks
  FR-002. Revisit when hit testing during a transition reaches the live page. The design to retry is
  in `specs/019-motion/research.md` R12.
- **Dead CSS**: `.search__controls`, `.search__input`, `.search__form` in `catalogue.css`.
- **Search without scripts**: `/search` is not prerendered, so with JavaScript off a search lands
  on an empty page.
- **Separate the browser test database from the development one**: fixture books that specs seed
  (`paging-fixture.ts`, `sparse-books-fixture.ts`) leak into parallel specs and into the
  development catalogue; once 010 is implemented, a development API restart while they exist also
  withdraws them.
- **From 010 production deployment**, deliberately left: a hash-based content security policy in
  place of `'unsafe-inline'` scripts; `404` rather than the not-found page with `200` for catalogue
  addresses the build did not emit; rate limiting IPv6 visitors by prefix rather than by whole
  address; protecting the data protection key ring with a certificate; shipping logs beyond the
  platform's 7 days.

## Operations

- **Owner checks still open after the first release** (2026-12-10). Each is a task in
  `specs/010-production-deployment/tasks.md` with its steps in that folder's `quickstart.md`; write
  each result in `manual-verification.md` there.
  - Cold start four more times over a week, with the machine `stopped` first (T037).
  - The restore drill from a daily copy, and one point-in-time restore into a new Neon branch that is
    then deleted (T056).
  - The failed release drill and the rollback drill, timing the rollback (T057).
  - The merge-to-`verify` time of the first five automatic releases (T058).
  - A week of watching the machine stop when idle and the hourly Wake hold it (T061).
  - After the first full month, compare the Fly.io, Neon and Cloudflare bills with the cost table
    in `docs/DEPLOYMENT.md` (T062).
- **Terraform or another infrastructure-as-code tool** for the Fly.io app, the Neon project, the R2
  buckets and tokens, and the Cloudflare DNS, which 010 sets up by hand from `docs/DEPLOYMENT.md`.
- **Staging environment** on a subdomain, once there is a custom domain. It needs its own image,
  because the build bakes the site origin and cover addresses into the pages (010 research R3).
- **Edge caching of audio**, if latency ever matters: R2 behind a custom domain with a token check
  at the edge, since presigned addresses work only on the S3 endpoint and are not cacheable.
- **Database capacity before the address is shared publicly** (owner, 2026-12-09): move Neon to
  its paid Launch plan with autoscaling from 0.25 to 2 CU, and set a spending alert, before the link
  goes out. On the free plan a burst of visitors only makes pages slower, because the compute
  cannot grow past its maximum; it is steady use that hurts, because it keeps the compute awake
  and spends the 100 free compute hours, after which Neon suspends it until the month ends and
  the site is down. A fixed 2 CU on the free plan would make that worse, spending the hours in
  about 50 awake hours. See the Neon line of «What it costs» in `docs/DEPLOYMENT.md`.
- **Move the services off the owner's personal accounts** (owner, 2026-12-10): while the site is in
  development, Fly.io, Neon, Cloudflare R2, Brevo and GitHub run on the owner's own accounts and
  personal mailbox, under the working name `vox-lib`, and the Brevo sender is that personal
  address. The site itself shows «AUDIO library» for now. Later, together with the final brand name
  and a domain: create a mailbox for the project, register or move each service to it under the
  right names, authenticate the domain in Brevo and send from `no-reply@<domain>`, and point
  `Feedback:Recipient` and the billing and failure notifications at it.

- **The site is closed to search engines** (owner, 2026-12-11): every response of the site host
  carries `X-Robots-Tag: noindex`, catalogue included, until the rights to the books are settled.
  Reopen by deleting that line in `SiteHosting.cs` and the matching test in `IndexingTests.cs`;
  `robots.txt` and the sitemap were left as they were, so crawlers keep fetching and see the header.

## Product: next features

- ~~**Personal library**: save a book, a "continue listening" list (005 kept the offer to continue on
  the book page only).~~ Done in 008.
- **Library paging**: when a person's lists can exceed one page, page them as the catalogue is (008
  spec clarification).
- **Remove a book from the library page itself** (008 out of scope): today it is done on the book's
  own page.
- ~~**`X-Robots-Tag: noindex` for app routes**: the static host sends it for `/library` and the account
  screens, configured from `frontend/site-rules.ts` with the redirects (Constitution IV; 008 plan).
  Until then only the meta tag keeps them out of an index.~~ Done in 010: the production host sends
  it for every document it does not prerender, and for all of `/api/`. The development server still
  relies on the meta tag.
- ~~**Sleep timer**: drawn on the design canvas, left out of 006.~~ Done in 009.
- **Narrator data**: the details panel already shows «Озвучує» once a book records one.
- **Catalogue sorting, filters, layout and page size choice**: per the canvas comment, together.
- ~~**Volume control in the player, on computers only** (owner, 2026-12-08): design and build a
  control that changes the book's volume. Phones have none: their hardware buttons do it, and iOS
  and iPadOS Safari ignore writes to `HTMLMediaElement.volume` anyway (the sleep timer's fade
  already meets this). Open questions: where it sits in the bar and the expanded player, slider or
  steps, whether it is remembered per device, and what decides "a computer" (a fine pointer and
  hover, not the width).~~ Done in 015.
- ~~**Closing the current book** (owner, 2026-12-08): design the control and the process that ends
  listening to the current book and takes the player off the screen. Open questions: whether the
  position is saved first, whether the book stays in «Продовжити слухати», and how a closed player
  is brought back.~~ Done in 015.
- **API versioning** (owner asked, 2026-12-08): no version in the address while the only client is
  the site, which is built and deployed with the API. Introduce it with the first client that is
  not (a mobile app, a partner): unversioned `/api/...` stays as v1, breaking changes go to
  `/api/v2/...`.
- **Worn ground and the light under the pointer (014 US3, US4), on hold** (owner, 2026-12-08): the
  owner chose variant 2, medium wear, on the canvas page «Потерте тло (014)», with changes before it
  is built: the grain a little coarser but sparser; the scratches a little more visible; and the
  light seen only through the scratches, cuts and defects, not over the whole worn surface, in a
  yellow, post-apocalyptic tone. The yellow leaves the ground band, which constitution 1.2.0
  (Decoration) allows where nothing is read: when it is built, narrow the band test in
  `contrast.spec.ts` to the regions under text, and revise 014's clarification 5 and R7. Preview code is commit `daa2157` on
  the branch `feature/worn-ground-preview`; nothing is built until the reworked variant is approved.
- **Final brand name**: switch `SITE_NAME` in `frontend/src/brand.ts` and `Brand.cs`.
- ~~**Player: desktop volume control.** A volume slider on desktop only: iOS ignores the volume a page
  sets, so on phones the hardware buttons stay the control.~~ Done in 015 (#95).
- **Player: skip back and forward buttons.** Larger (010), and possibly an icon with no number in
  it: a press skips the standard 10 seconds and a «−10» floats up to say so. A long press (or a right
  click on a computer) opens a choice of −5, −10, −30 and so on, plus a control that rolls back slowly
  while held. The same for skipping forward. Weigh which parts are worth building before
  specifying.
- ~~**Home page as a showcase**: the page a visitor lands on could greet them and suggest books worth
  listening to. Check first what it already offers.~~ Done in 024: «Радимо послухати» (marked in
  `books.json`) and «Нові надходження».
- ~~**Site version and changelog**: whether to show the current version somewhere and keep a public
  changelog.~~ Done in 025: «Версія X.Y · Що нового» in the footer of every page, the page at
  `/whats-new`, entries in `frontend/src/changelog/releases.ts`.
- ~~**Feedback button**: «suggest a feature or a book», «found a bug» and the like.~~ Done in 007:
  «Написати нам» and «Повідомити про помилку» in the footer of every page.
- **Later**: speed and skip intervals synced across devices, offline downloads (V2), HLS (V2),
  recommendations (V4); see `docs/ARCHITECTURE.md` section 6.

## Product: large changes, possibly for a later major version

- **Administration panel**: add and edit books and chapters, and upload their audio, instead of
  editing `books.json` and running the upload tool (010). With it, a site settings page for useful
  configuration, such as a switch that makes new accounts wait for an administrator's approval
  (useful early on), and a users page that makes approving them convenient while it is on.
  Also per book: how bright and how colourful the blurred cover behind the book hero and the
  expanded player is, set by hand where a cover comes out too pale, too dark or too flat (owner,
  2026-12-11). Today one setting serves every cover.
- **Offline listening**: the site opens on a phone with no connection at all, and downloaded books
  play. A «download this book» button so a person knows what to fetch in advance, and warnings
  wherever data may be stale, such as a position last saved on another device. Open question: how
  far a PWA can go here compared with an installed app. Extends the offline downloads (V2) above and
  `docs/ARCHITECTURE.md` "Offline playback position".
- **Statistics** (з розмови про дипломну).

## Presenting the project

Talking points the owner wants ready whenever the project is shown (added 2026-12-10). In
Ukrainian, as they will be said.

- **Доступність як головна риса.** Керування продумане для людей з порушенням зору: сайт
  повністю сумісний з VoiceOver і TalkBack, працює з клавіатури, у режимі високої контрастності
  та примусових кольорів, а автоматичні перевірки (axe) стоять на кожній сторінці.
- **Непомітність для ботів на старті.** Багато уваги приділено тому, щоб сайт не могли
  знайти й автоматично вичислити, що на ньому транслюються аудіокнижки без ліцензії.
- **Марракеська угода.** Досліджувалося, чи можна спертися на Марракеський договір (доступ до
  творів для людей з порушенням зору), але нюансів виявилося забагато, тож питання поки відкладене.
- **Баланс.** Старався тримати рівновагу між кількістю корисних функцій, зручністю інтерфейсу й
  дизайном.
- **Безпека й надійність стеку.** Використовуються найбільші гравці та найпоширеніші бібліотеки:
  .NET і ASP.NET Core, PostgreSQL (Neon), React, React Router, Vite, Node.js, Fly.io, Cloudflare R2,
  Brevo. Оновлення приходять регулярно (Dependabot, CI на кожну зміну), тож систему можна безпечно
  оновлювати.
- **Швидкість.** Думав про те, щоб сайт не лагав: сторінки каталогу готуються заздалегідь,
  обкладинки стиснуті, аудіо віддається напряму зі сховища.
- **Перший такий проєкт.** Для мене це перший проєкт такого масштабу: як студент вчився й
  пробував нове.
- **Масштабування.** Зараз усе на безплатних планах. Перед публікацією на широку аудиторію
  треба перейти на платні плани й підготуватися, або спершу показати сайт невеликому колу людей і
  масштабувати поступово.

Before the demonstration to Залізняк:

- Переглянути й знати, як швидко закинути на сервер аудіофайли до книжок, якщо він їх дасть, щоб
  усе швидко запрацювало і він міг затестувати. Інструкція: `docs/DEPLOYMENT.md`, крок 5 і
  «Add or change a book» (інструмент `upload-recordings`). Пройти це один раз заздалегідь, на
  пробних файлах.
- Знати, як пояснити, чи сайтом узагалі користуються, поки окремої статистики немає (пункт
  «Statistics» вище). Пройти це один раз самому перед показом.
  - **Прослуховування вже є в базі.** Аудіо віддається тільки після входу, тож кожне слухання
    прив'язане до акаунта: `accounts.created_at` (реєстрації), `listening_events` (хто, яку
    книжку, коли й скільки секунд, тобто історія з 012), `listening_positions` (де зупинились,
    `updated_at`), `saved_books`, `book_notes`, `feedback_messages`. Запит пишеться в SQL Editor
    Neon. Обмеження: подія живе 90 днів (`HistoryLimits.RetentionDays`), а очищена людиною
    історія книжки зникає. Приклад, хвилини слухання за книжками за 30 днів:

    ```sql
    select b.title, count(distinct e.account_id) as listeners,
           round(sum(e.duration_seconds) / 60.0) as minutes
    from listening_events e join books b on b.id = e.book_id
    where e.occurred_at > now() - interval '30 days'
    group by b.title order by minutes desc;
    ```

  - **Відвідування без входу в базі не видно**, бо сторінки каталогу готуються заздалегідь і
    віддаються без неї. Їх видно на Fly.io: Metrics (Grafana: кількість запитів, коди відповідей)
    і `fly logs` (лише 7 днів). У Cloudflare R2 видно кількість читань і трафік окремо для
    обкладинок і аудіо.
  - **Навантаження на базу (compute hours у Neon) поганий показник**: базу будить і щогодинний
    Wake, а перегляд каталогу її майже не торкається. Хіба що як грубий сигнал «щось відбувається».
  - **Brevo** показує, скільки надіслано листів (підтвердження реєстрації, відновлення пароля).
  - **Чого не видно взагалі**: унікальних відвідувачів, звідки вони прийшли, скільки часу
    провели на сторінці. Для цього потрібна своя система подій або аналітика без cookies
    (Plausible, Umami), яку свідомо не ставили, щоб сайт не світився і не стежив за людьми.

## Questions to answer

Things to find out or decide, with no work agreed yet.

- **CAPTCHA**: on entering the site, only when a client starts flooding requests, or nowhere?
- **Accessibility work** (screen readers, forced colours, high contrast, axe checks): how much it
  matters, whether every serious site has it, and how much extra time and tokens it cost.
- **Cover images**: what size and format a cover should be to look good on the site.
