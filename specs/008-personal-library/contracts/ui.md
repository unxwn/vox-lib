# Contract: Interface

What each new or changed piece of the interface renders, says and does. Colours are named by
token (006 data-model section 4 and `frontend/src/styles/tokens.css`); no new token is needed.
Every section ends with the requirement ids it satisfies, so tasks and tests can cite them.

All copy is Ukrainian and uses the typographic apostrophe (’), as the rest of the site does.

## 1. The bookmark icon

Copied verbatim from the canvas «vox-lib redesign», where 006 contracts/icons.md listed it under
"Not drawn in this feature". Added to `frontend/src/components/icons.tsx` as `BookmarkIcon`.

| Icon     | Kind   | Markup inside `<svg viewBox="0 0 24 24">` | Sizes                                 |
| -------- | ------ | ----------------------------------------- | ------------------------------------- |
| Bookmark | stroke | `<path d="M6 4h12v17l-6-4-6 4z"/>`        | hero 20, expanded player 22           |

- `fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
  stroke-linejoin="round"`, `aria-hidden="true"`, `focusable="false"`, as every 006 icon.
- A `filled` prop sets `fill="currentColor"` on the path, keeping the stroke. That is the saved
  state, drawn by shape, so it survives forced colours, where `currentColor` is a system colour.

FR-003.

## 2. The «Зберегти» toggle

One component, `SaveToggle`, in two places. The element is the same `<button>` in every state;
only its attributes and icon change, so focus on it is never lost (research R6).

```html
<div class="save">
  <!-- signed in, state known -->
  <button type="button" class="save__button" aria-label="Зберегти в мою бібліотеку"
          aria-pressed="false">
    <svg class="save__icon">…bookmark…</svg>Зберегти
  </button>

  <!-- not signed in, or session unknown: a disclosure instead -->
  <button type="button" class="save__button" aria-label="Зберегти в мою бібліотеку"
          aria-expanded="false" aria-controls="{id}">…</button>
  <div id="{id}" class="save__explanation" hidden>
    <p>Щоб зберігати книжки, увійдіть або створіть обліковий запис.</p>
    <p class="save__links">
      <a href="/sign-in?returnTo={current path}">Увійти</a>
      <a href="/register">Створити обліковий запис</a>
    </p>
  </div>

  <div class="status status--status" role="status" aria-live="polite" aria-atomic="true">…</div>
</div>
```

| State                                   | `aria-pressed` | `aria-expanded` | Icon     | A press                                   |
| --------------------------------------- | -------------- | --------------- | -------- | ----------------------------------------- |
| session unknown                         | absent         | `false`         | outline  | waits for the session, then saves or opens |
| not signed in                           | absent         | `false`/`true`  | outline  | opens or closes the explanation           |
| signed in, saved state not yet read     | absent         | absent          | outline  | waits for the read, then saves            |
| signed in, not saved                    | `false`        | absent          | outline  | saves                                     |
| signed in, saved                        | `true`         | absent          | filled   | removes                                   |

- The name is always «Зберегти в мою бібліотеку» and the visible text always «Зберегти»: the name
  begins with the visible text (WCAG 2.5.3) and does not change with the state, which
  `aria-pressed` carries.
- `returnTo` is the current path and query, validated by sign-in as today (005 research R17).
  After sign-in the book page focuses its listen control, or its title for a book with no
  recording, as 005 does; the toggle is the next control. Nothing is saved automatically.
- The explanation is directly after the button, so the next Tab reaches «Увійти» (005 FR-008).
- Never `disabled` or `aria-disabled`, in any state.

**In the hero** (006 ui section 6): directly after `ListenControl`, in the same wrapping row as the
listen buttons, before `BookProgress`. Styled as the hero's secondary pill (`.listen__secondary`:
56 px tall, radius 28 px, `--border-control` outline on `--surface-chrome`, `--heading` text, icon
20 px). Pressed: `--badge-listen` fill and `--badge-listen-text` text and icon (8.78:1 in the
token matrix), border unchanged. Present on every book, with or without a recording; on a book
without one it follows the «Аудіо для цієї книжки незабаром.» sentence. Prerendered in the
session-unknown state.

**In the expanded player** (006 ui section 8): the last control in `.player__actions`, after
`SpeedControl`, `PlayerSettings` and 009's `SleepTimerControl`. A 44 px tall pill, a `.player__pill`
like its neighbours (006 and 009 share that class): icon 22 px, label 15 px, `--border-control` outline, padding 0 by 14 px; pressed as in the hero. The row
already wraps (`flex-wrap: wrap`); at 320 px the toggle may take a second line, centred. Not on the
player bar. It acts on `state.book`, the book loaded in the player.

**Forced colours**: the pressed toggle keeps a 3 px `Highlight` border, as the checked choice in
006's settings sheet does, because fills are dropped.

**Reduced motion**: no transition on the state change at all.

FR-001 to FR-003, FR-006, FR-008 to FR-010, FR-031.

## 3. What the toggle says

One polite `StatusRegion` per toggle instance, always in the document, empty until the pressed
instance has something to say. Only the instance that was pressed speaks; the other instance of the
same book changes state silently.

| When                                                    | Message                                                                 |
| ------------------------------------------------------- | ----------------------------------------------------------------------- |
| the final intended state is stored as saved             | «Додано до моєї бібліотеки»                                             |
| the final intended state is stored as not saved         | «Прибрано з моєї бібліотеки»                                            |
| a save fails for want of a connection or a server error | «Не вдалося зберегти книжку. Перевірте з’єднання та спробуйте ще раз.» |
| a removal fails for the same reasons                    | «Не вдалося прибрати книжку. Перевірте з’єднання та спробуйте ще раз.» |
| a save answers `404`                                    | «Цієї книжки більше немає в каталозі, тож її не вдалося зберегти.»     |
| a request answers `401`                                 | «Сеанс завершився. Увійдіть, щоб зберігати книжки.» and the session is refreshed, which turns the toggle into the disclosure |

- Polite, failures included. They follow the person's own press at once, so they are heard next
  anyway, and an assertive message would cut off the screen reader's own announcement of the
  pressed state reverting. (The account forms use `alert` for failures because a form submission
  has no such announcement of its own.)
- A message is cleared when the next press starts, so the same sentence twice is spoken twice.
- Intermediate states of rapid presses are not announced (FR-007); see data-model "Saved states".

FR-004, FR-005, FR-007, FR-033.

## 4. The card of a book in progress

`ContinueCard` is 006's `BookCard` (006 ui section 4) with a block added after the meta line,
through a new optional `children` prop that `BookCard` renders last inside its `<li>`.

```html
<li class="book-card book-card--continue">
  …cover frame, h3 title link (stretched ::after), authors, meta line, as 006…
  <div class="continue">
    <div class="book-progress">…«Прослухано 34%»…</div>          <!-- 006 BookProgress -->
    <p class="continue__stopped">Ви зупинилися: <span lang="{book.language}">Частина 1, розділ 2</span></p>
    <button type="button" class="continue__button"
            aria-label="Продовжити «Стратегія і тактика лідерства»: Частина 1, розділ 2, 12 хвилин 30 секунд">
      <svg>…play…</svg>Продовжити
    </button>
  </div>
</li>
```

| Book state                      | Visible text              | Name                                                           | A press                                     |
| ------------------------------- | ------------------------- | -------------------------------------------------------------- | ------------------------------------------- |
| not loaded in the player        | «Продовжити»              | «Продовжити «{book}»: {chapter}, {elapsed in words}»           | `unlock()`, then `resume(book, chapter, offset)` |
| loaded, playing                 | «Пауза»                   | «Пауза «{book}»»                                               | `toggle()`                                  |
| loaded, paused                  | «Відтворити»              | «Відтворити «{book}»»                                          | `toggle()`                                  |
| loaded, finished                | «Слухати знову з початку» | «Слухати знову з початку «{book}»»                             | `toggle()`, which starts again (005)        |

- `{elapsed in words}` is `elapsedInWords(offsetSeconds)` from `player/timeInWords.ts`, the words
  005's offer to continue uses. The loaded-book names are `nameWithBook` from `ListenControl`,
  exported for this.
- Progress: `bookProgress(book, position)`, or the player's point while the book is loaded, so the
  figure follows the player and reads 100% when it finishes (spec edge case). «Ви зупинилися:»
  follows the player's chapter while loaded.
- The button is `position: relative; z-index: 1`, above the title link's stretched `::after`, so a
  click on it is its own. Two tab stops per card: the title link, then the button.
- Focus indicator: 006 outlines the whole card through `:focus-within`, which would also fire while
  the button has focus and make the card look focused. On a continue card the whole-card outline is
  drawn only while the title link has focus (`.book-card--continue:has(.book-card__title
  a:focus-visible)`), and the button draws its own 3 px `--focus` ring.
- Button: 44 px tall pill, `--action` fill, `--on-action` text 15 px 600, play icon 18 px
  (006 "Play, chapter row"), full card width on phones.
- The resume starts playback in the press's own turn: no request before `resume`, because the item
  already holds the `BookDetail` (research R3, 005 research R5). Pressing never navigates.

FR-013, FR-014, FR-016, FR-031, FR-032.

## 5. The library page, `/library`

```text
Головна › Моя бібліотека                       breadcrumbs (TOP_LEVEL gains library)
h1  Моя бібліотека                             tabIndex -1, focused on in-app arrival
section (no accessible name)
  h2  Продовжити слухати
  ul.book-grid   ContinueCard × n, title h3     or the empty text
section (no accessible name)
  h2  Збережені
  ul.book-grid   BookCard × n, title h3         or the empty text
```

| State                              | Renders                                                                                                                                       |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| session unknown                    | h1, then the site's `LoadingState`                                                                                                             |
| not signed in                      | h1, «Тут будуть книжки, які ви почали слухати або зберегли. Щоб побачити свою бібліотеку, увійдіть або створіть обліковий запис.», links «Увійти» (`/sign-in?returnTo=/library`) and «Створити обліковий запис» |
| signed in, reading                 | h1, `LoadingState`                                                                                                                             |
| signed in, either read failed      | h1, `ErrorState` whose retry reads both again                                                                                                 |
| signed in, read                    | h1 and both sections                                                                                                                          |
| «Продовжити слухати» empty         | «Ви ще не почали слухати жодної книжки.» and «Перейти до каталогу» (`/books`)                                                                 |
| «Збережені» empty                  | «Ви ще не зберегли жодної книжки. Натисніть «Зберегти» на сторінці книжки, і вона з’явиться тут.» and «Перейти до каталогу» (`/books`)         |

- `meta`: `title` «Моя бібліотека · {SITE_NAME}», `robots` `noindex, nofollow`, as the account
  screens.
- Not in `scripts/catalogue-paths.mjs`: no document is emitted; the single-page fallback serves it.
- Focus: on an in-app navigation to the page (`PUSH`), the h1, as the catalogue does; never on
  first load or back and forward. The lists arriving never move focus and announce nothing.
- Signing out on this page: the provider clears, the page renders the not-signed-in state, and the
  avatar's status says «Ви вийшли з облікового запису.» as today. Focus follows 006's sign-out.
- The two sections are plain `<section>` elements with no name, as on the book page, so they add
  no landmarks; their h2s are how a screen reader moves between them.
- Read once per mount: `GET /api/account/listening-positions?finished=false` and
  `GET /api/account/saved-books`, in parallel, after the session is signed in.

FR-011, FR-012, FR-015, FR-017 to FR-022, FR-030, FR-032.

## 6. The home page section

Appended by `ContinueListening` after the landing page's last element (the «Про проєкт» link), in
the same column.

```html
<section class="landing__continue">                 <!-- no accessible name -->
  <h2>Продовжити слухати</h2>
  <ul class="book-grid">ContinueCard × up to 4, title h3</ul>
  <p><a href="/library">Уся моя бібліотека</a></p>
</section>
```

- Rendered only when the session is signed in and `GET
  /api/account/listening-positions?finished=false&limit=4` returned at least one item. Before that,
  for a visitor, with nothing in progress, or when the read fails: nothing at all, no heading, no
  empty text, no error. (A failure here costs the person nothing they cannot reach from the
  library.)
- Reserves no space, so the prerendered and the signed-out page are unchanged (FR-024, SC-006).
- Never moves focus, never announces.
- One row of four at desktop width (006's grid, 220 px minimum tracks in the 1240 px column); two
  columns on phones.

FR-023 to FR-025, FR-033.

## 7. The avatar panel

006 ui section 3, with one link added between the address and «Вийти»:

```html
<div id="{panel}" class="session-menu__panel">
  <p class="session-menu__who">listener1@example.org</p>
  <p><a href="/library" class="session-menu__link">Моя бібліотека</a></p>
  <form>…<button type="submit">Вийти</button></form>
</div>
```

- 44 px tall target, `--link` on `--surface` (4.5:1 floor, already in the token matrix). axe
  cannot finish contrast inside the open panel (006 ui section 3, `elmPartiallyObscuring`), so
  `signed-in.spec.ts` adds the link to the pairs it measures from computed style.
- With `aria-current="page"` while on `/library`.
- The panel closes when the address changes, which following the link does; focus then goes where
  the library page puts it (section 5). Escape, an outside click and tabbing out close it as today.
- Disclosure pattern unchanged: no `menu` role, no roving focus (006 research R13).
- The header's main navigation is unchanged.

FR-011.

## 8. Trail

`breadcrumbsFor('/library')` returns «Головна › Моя бібліотека», the last step without a link. The
library is a place a person returns to, not a task like signing in, so it has a trail.

FR-011.
