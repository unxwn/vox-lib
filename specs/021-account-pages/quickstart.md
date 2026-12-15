# Quickstart: Account Pages and Small Windows

How to see 021 working end to end. Commands run from the repository root inside the dev container.

## Prerequisites

- 018, 019 and 020 merged into the branch this is built on.
- `pnpm dev` running, started detached as CLAUDE.md describes; wait for
  `curl -s localhost:5080/health` before opening a page, then warm the web server with one visit.
- Mailpit at http://localhost:8025 for confirmation and recovery letters.
- After adding the two endpoints: `pnpm --filter frontend gen:api-types` with the API running, and
  check that `frontend/src/api/schema.d.ts` gained `ListeningHistoryAcrossBooks` and
  `NotesAcrossBooks`.

## Automated

```bash
dotnet test backend/VoxLib.slnx --filter "FullyQualifiedName~AcrossBooks"
pnpm --filter frontend test:unit
pnpm --filter frontend exec playwright test \
  tests/a11y/account-panel.spec.ts tests/a11y/password-field.spec.ts \
  tests/a11y/library-views.spec.ts tests/a11y/site-message.spec.ts tests/a11y/error-page.spec.ts
```

Then the whole suite once (`pnpm --filter frontend test:a11y`), not several times in a row: the
account limiter allows 100 requests per 15 minutes per address, and a 429 looks like a broken flow
(CLAUDE.md). Restart the API to reset it.

Full CI locally:

```bash
dotnet format backend/VoxLib.slnx --verify-no-changes
dotnet test backend/VoxLib.slnx
pnpm format:check && pnpm lint && pnpm build
```

## Manual pass

1. Register at `/register` with a new address: the rule shows «ще 12 символів» before typing and
   counts down; leave the address as `a@` and see the reason; fix it and see it go; press «Показати
   пароль» and back. Submit: «Перевірте пошту» names the address. Press «Змінити адресу» and see
   the address kept.
2. Open the letter in Mailpit, follow the link: «Адресу підтверджено». Follow it again: «Адресу
   вже підтверджено». Remove `&token=…` from the address: «Посилання неповне», no request in the
   network panel.
3. Sign in with a wrong password: the box at the top says so, the password is empty, the address
   stays. Sign in correctly.
4. Open the avatar: initials, «Ви увійшли як», the address, «Моя бібліотека», «Історія
   прослуховування», «Мої нотатки», «Написати нам», «Вийти» last. Escape gives focus back. At
   1024 by 768 the whole panel is on screen.
5. Listen to two books for a minute each and write a note in each. Open «Історія прослуховування»:
   both books, newest first, under «Сьогодні»; follow an entry and land on its chapter. Open «Мої
   нотатки»: two groups, the latest-written first.
6. At 390 open «Меню»: the account card first, «Вийти» last.
7. Sign out: «Ви вийшли з облікового запису.» as a toast at the bottom centre, as after closing a
   book, with «Увійти знову» and «Сховати повідомлення».
8. Sign in, then in a second browser sign in as the same account and in a third end every session
   by resetting the password; back in the first, press «Зберегти» on a book: «Сеанс завершився…»
   with «Увійти»; follow it and return to the same book.
9. `/feedback`: three chips, arrow keys move the choice, the description changes; send a
   «Побажання» and see «Ми записали ваше побажання: „…“.»
10. `/no-such-page`: the 404 with search suggestions. Make a route throw (temporarily, in a local
    edit that is not committed) and see «Щось пішло не так» inside the banner and footer.
11. Repeat 4, 6, 7 and 9 with VoiceOver or NVDA, with forced colours (Chromium's emulation), with
    `prefers-contrast: more` and with reduced motion.

## Query plans (once, R8)

With the seeded database, run `EXPLAIN ANALYZE` on the two new store queries for an account with a
few hundred events and notes, and check both use the account indexes 012 and 013 created
(the `listening_events` index on account, book and `ended_at`, and `ix_book_notes_account_id_book_id`),
not a sequential scan of the whole table. An account holds at most 500 events per book, so a sort
of one account's rows across books is acceptable; if the plan shows otherwise, add an index on
`(account_id, ended_at)` in its own migration, which runs safely against the previous release.

## Screens

Every route and state in `contracts/ui.md`, at 1440, 1024 and 390 pixels, compared with the canvas
page «Акаунт і вікна (021)». The last task in tasks.md takes the screenshots.
