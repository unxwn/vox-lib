# Contract: Player and book page

**Feature**: `specs/005-audio-playback/` | **Date**: 2026-11-23

What a person, a keyboard and a screen reader meet. Wording is Ukrainian (FR-034) and is the
contract: the browser specs assert these names. Text in «» is literal; `{…}` is filled in.
Rationale for each choice is in [research.md](../research.md), R13 to R17.

## 1. The book page's listening area

Rendered where `004-site-shell` had the sentence «Щоб слухати цю книжку, потрібен обліковий
запис», which this replaces. It is part of the prerendered document whenever it does not depend on
who is looking.

| State                                         | What is in the area, in reading order                                                                                                 |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `hasRecording` false                          | Text: «Аудіо для цієї книжки ще немає.» No control, for anyone (FR-007).                                                              |
| anonymous, or session not yet known           | Button «Слухати» with `aria-expanded="false"` and `aria-controls` naming the explanation.                                             |
| anonymous, after activation                   | The same button, `aria-expanded="true"`; directly after it: «Щоб слухати, увійдіть або створіть обліковий запис.» with links «Увійти» (`/sign-in?returnTo=/books/{slug}`) and «Створити обліковий запис» (`/register`). Focus stays on the button. Activating again closes it (FR-008). |
| signed in, no saved position                  | Button «Слухати».                                                                                                                     |
| signed in, saved position, not finished       | Button «Продовжити: {chapter title}, {elapsed in words}», then button «Слухати з початку» (FR-025).                                   |
| signed in, finished                           | Button «Слухати знову з початку» (FR-026).                                                                                            |
| this book is loaded in the player             | Button «Відтворити» or «Пауза», acting on the player (FR-040). No offer to continue.                                                  |
| this book is loaded in the player, finished   | Button «Слухати знову з початку», acting on the player, which starts the book from the beginning (FR-026, section 2; amended 2026-12-06). |

Rules:

- **Every button here names the book** (amended 2026-12-06). Its accessible name, in
  `aria-label`, is its visible text word for word, then the book's title in «»: «Слухати
  «{book title}»», «Продовжити: {chapter title}, {elapsed in words} «{book title}»», «Слухати з
  початку «{book title}»», «Пауза «{book title}»» and so on. The name begins with what is seen,
  so a voice control user can say it (WCAG 2.5.3), and is built from the same string as the
  visible text, so the two cannot drift apart. The table above gives the visible text. The
  player's own controls (section 2) are not renamed.
- The session being unknown is treated as anonymous until it resolves. An activation while it is
  unknown waits for it, then acts on the answer; it never fetches audio for someone who turns out
  to be anonymous (scenario 7).
- Nothing in this area takes focus on its own, including when the offer appears (scenario 9).
  The one exception is arriving from sign-in, below.
- **Focus survives every change of state.** The area's first button («Слухати», «Продовжити: …»,
  «Слухати знову з початку», «Відтворити»/«Пауза») is one element in every state, the loaded and
  finished one included: only its name,
  `aria-expanded` and `aria-controls` change, so a focused button that changes state keeps
  focus, including when the session resolves while it is focused. «Слухати з початку» is the only
  element this area removes; when it is removed while focused, focus moves to the first button.
  That is restoring focus the person already had in this area, not moving it, and is the only
  time this area sets focus apart from arriving from sign-in.
- **Where the area sits.** Directly after the book's title, author and facts, beside the cover,
  and before the description and the chapter list, as on the «Сторінка книжки» canvas artboard.
  The primary button is the large action-coloured one; «Слухати з початку» is secondary.
- The chapter list's start controls exist only for a signed-in person on a book with
  `hasRecording`. The list reads as an even table: each row is an icon button first, named
  «Слухати розділ {title}» in `aria-label` with no visible text, then the number, the title and
  the duration, right-aligned in one column whatever the title's length. The row of the chapter
  loaded in the player carries `aria-current="true"` and the visible text «Зараз грає» under its
  title, so no column shifts. Activating a start control loads that chapter from its beginning
  (scenario 2, FR-040).
- **From sign-in**: the sign-in page navigates to `returnTo` when it is a same-site path (one
  leading `/`, not `//`, no `\`), with navigation state `{ focus: 'listen' }`. The book page then
  focuses the area's first button instead of its heading. Nothing starts playing (FR-006, FR-009).

## 2. The player region

`<section aria-label="Програвач">`, rendered by `root.tsx` after `<main>` and before the footer,
from the first time something is loaded in this visit until sign-out or reload (FR-004). Fixed
to the bottom of the viewport, fully opaque, and out of flow; its place in the source, and so in
the landmarks and the tab order, stays between `main` and the footer. While it is fixed, the
body's bottom padding and the document's `scroll-padding-bottom` both equal its measured height,
so the end of every page, the whole footer included, scrolls clear of it and focused content is
never under it. With no player, or when the viewport is shorter than `30em` and the bar is static
in flow above the footer, there is no padding of either kind (FR-033).

The compact bar has one fixed height, the `--player-bar` token: a 2:3 cover box of `--player-cover`
width (40 by 60 px at the default size) plus vertical padding. The cover fills its box with
`object-fit: cover`, so a cover of any proportions leaves the height unchanged; titles end in an
ellipsis rather than wrapping; and an error replaces the chapter line rather than adding a line.

Two parts, like a music app: a **compact bar**, always visible while the player exists, and an
**expanded view** after it in source order, closed until the person opens it. The look of both is
the one chosen on the design canvas on 2026-12-05 (bar variant B; the «Розгорнутий програвач» and
«Програвач (телефон)» artboards). Player buttons are icons (inline SVG, `aria-hidden`, drawn in
`currentColor` so forced colours keep them visible) with the accessible name in `aria-label`; the
names below are the contract.

Compact bar (variant B), in source order:

| # | Element                                      | Accessible name (and state)                                                                   |
| - | -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 0 | Progress line along the bar's top edge        | `aria-hidden="true"`: elapsed as a share of the chapter, purely visual                         |
| 1 | Cover, 40 by 60 px box, `alt=""`             | decorative: the text beside it names the book                                                 |
| 2 | Text                                         | book title (`lang` = book language), then chapter title, or the status line (13) in its place |
| 3 | `<button>` skip back                         | «Назад на 10 секунд»; with another interval chosen, «Назад на {N} секунд» (006 FR-028)          |
| 4 | `<button>` play/pause, round, icon ▶ or ⏸    | «Відтворити» when paused, «Пауза» when playing. No `aria-pressed` (research R14)              |
| 5 | `<button>` skip forward                      | «Вперед на 10 секунд»; with another interval chosen, «Вперед на {N} секунд» (006 FR-028)        |
| 6 | Visible elapsed and total, clock format      | `aria-hidden="true"`: the slider (8) says it in words                                          |
| 7 | Speed, a native `<select>` styled as a pill with a gauge icon | label «Швидкість відтворення» (visually hidden); options «0,5×» to «3×» in steps of 0,25 |
| 7a| `<button>` expand, chevron icon               | «Розгорнути програвач», `aria-expanded`, `aria-controls` naming the expanded view. The name stays the same; the state is `aria-expanded`; the chevron points down while expanded |

Below a width of `40em` the bar keeps 0, 1, 2, 3, 4 and 7a only; 5, 6 and 7 are in the expanded
view. While the view is expanded, 3 to 7 are not rendered in the bar (the view has them), so no
control exists twice.

Expanded view, shown when 7a is expanded:

| # | Element                                      | Accessible name (and state)                                                                   |
| - | -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 8 | `<input type="range">` position              | label «Позиція в розділі»; `aria-valuetext` «{elapsed} з {total}», for example «12 хвилин 30 секунд з 45 хвилин»; beside it, `aria-hidden`, the elapsed time, «Розділ {n} з {count}» and the remaining time |
| 9 | `<button>` previous chapter                  | «Попередній розділ: {title}»; on the first chapter «Попередній розділ: {title}, з початку»; on a one-chapter book «Попереднього розділу немає» with `aria-disabled="true"` |
| 10| skip back, play/pause (large), skip forward  | as 3, 4 and 5                                                                                  |
| 11| `<button>` next chapter                      | «Наступний розділ: {title}»; on the last chapter «Наступного розділу немає» with `aria-disabled="true"` |
| 12| Speed                                        | as 7, in a row of actions under the transport, followed by player settings and the sleep timer (009 contracts/ui.md; amended by 009, 2026-12-06). Saving to a library, drawn on the canvas, is still a later feature and is not rendered |
| 12a| Heading «Розділи книжки» and a list of `<button>` | «{title}» with its duration; the loaded one `aria-current="true"`. Beside the cover on a wide screen, below the controls on a narrow one |
| 13| Status line (not live), in the bar's text in place of the chapter title, shown only on error | the error text from section 3; when the session ended, a link «Увійти» beside the text in the bar |
| 13a| «Книжку завершено.» (not live), in the bar's text in place of the chapter title, once the last chapter has ended | in the body text colour, not the error colour; shown until the book is unfinished again: anything starts playing, or the position moves (amended 2026-12-06) |

The expanded view also shows the large cover, the chapter title as a heading and the book title
and authors, over a blurred, darkened copy of the cover that never carries text without an
opaque layer between (CLAUDE.md, axe and `background-image`).

**How expanding works.** While the bar is fixed, the expanded view covers the viewport above the
bar (the bar stays visible below it, holding the toggle) and scrolls inside itself; the header,
`main` and the footer get the `inert` attribute, so nothing hidden behind the view can be reached
by Tab, by a screen reader's virtual cursor or by a pointer. Expanding and collapsing never move
focus: it stays on the toggle, and the next Tab enters the view, which follows the bar in source
order. `Escape` collapses the view while focus is inside the player region, and does nothing
anywhere else; if focus was inside the view, it returns to the toggle, because the control it was
on is no longer shown (amended 2026-12-05: this is the one move, and it follows the person's own
key press). Following a link to another page, the bar's «Увійти» included, collapses the view
and so lifts `inert` from the page it leads to (amended 2026-12-05). When the bar is static (a
viewport shorter than `30em`), the view instead opens in flow after the bar and nothing is made
inert. One disclosure holds every secondary control and the chapter list (FR-039).

Behaviour:

- **Skip back** moves 10 s earlier (or the interval chosen in the 006 settings sheet), or to the
  chapter's start if less has been played. **Skip forward** moves 10 s later (or the chosen interval), or to the next chapter's start if less remains; on the last chapter,
  to the end (P2 scenarios 1, 2).
- **Previous and next** start the target chapter from its beginning; previous on the first chapter
  restarts it (P2 scenario 3). A control with `aria-disabled="true"` does nothing and stays
  focusable; none of them is ever removed while focused (FR-031).
- **Position**: `step="10"`, so a screen reader's increment moves 10 s; arrows move exactly 10 s
  from the real position and `PageUp`/`PageDown` 60 s (both handled); `Home`/`End` are native.
  `max` is the chapter's length rounded up to the next multiple of 10, and every seek from the
  slider is clamped to the real length, so `End` and a drag to the far right reach the chapter's
  exact end. `aria-valuetext` and the visible times come from the real position; the knob sits on
  the 10 s grid and may be up to 5 s from it (amended 2026-12-05). The seek happens on `change`.
  **While the slider has focus, playback does not update its value or `aria-valuetext`.** It
  catches up on blur (FR-030).
- **Speed** applies at once, persists to `localStorage["voxlib.playbackRate"]`, and is applied on
  every later `src` change with `preservesPitch = true` (FR-018).
- **Chapter list** (in the expanded view): closed until the view is opened; starting any chapter
  from it plays that chapter from its beginning; the view stays open (P2 scenario 12).
- **Auto-advance**: when a chapter ends and another follows, the next starts on its own (FR-005).
- **The end of the book** (amended 2026-12-06): when the last chapter ends, playback stops, the
  bar shows «Книжку завершено.» (13a) and it is announced once (section 3). Any play action on a
  finished book then starts the first chapter from 0, never the end of the last one: the bar's and
  the expanded view's play/pause, the book page's first button (then «Слухати знову з початку»)
  and the Media Session `play`. It is a chapter start like any other, so it is saved at once as
  the first chapter at 0 with `finished: false` (section 6), and the bar shows the chapter title
  again (FR-026).
- **No keyboard shortcuts** beyond what native controls do while focused (FR-032).
- **The player never moves focus** (FR-031): not on appearing, not on chapter change, not on
  finishing, not on error. The only exception is `Escape` inside the expanded view, above.

## 3. Announcements

One live region, `role="status"` (`aria-live="polite"`, `aria-atomic="true"`), visually hidden,
rendered empty from hydration onward, outside the player section. It says exactly these things and
nothing else (FR-030, P2 scenario 11):

| Event                                              | Text                                                                    |
| -------------------------------------------------- | ----------------------------------------------------------------------- |
| chapter change, by any means after the first start | «Розділ: {title}»                                                       |
| last chapter ended                                 | «Книжку завершено.»                                                     |
| a chapter cannot be played (second failure, or its grant answers `404`) | «Не вдається відтворити розділ «{title}». Інші розділи доступні.» |
| audio storage is not available (grant answers `503`) | «Аудіо зараз недоступне. Спробуйте пізніше.»                          |
| network lost while playing                         | «Зв’язок втрачено. Відтворення зупинено.»                               |
| session ended                                      | «Сеанс завершився. Увійдіть, щоб слухати далі.»                         |
| a sleep timer stops playback (amended by 009, 2026-12-06) | «Таймер сну зупинив відтворення.»                                |
| a person's action ends the sleep timer during its fade (amended by 009, 2026-12-06) | «Таймер сну вимкнено.»                         |

Starting playback, pausing, seeking and changing speed are not announced: the control the person
operated already says its new state. Elapsed time is never announced.

The end of the book is also shown, as 13a in the bar (amended 2026-12-06). That text is not a
second live region and says nothing on its own, so the end is announced exactly once, here.

## 4. Media Session

| Item                  | Value                                                                              |
| --------------------- | ---------------------------------------------------------------------------------- |
| `metadata.title`      | chapter title                                                                      |
| `metadata.artist`     | author names, comma-separated                                                      |
| `metadata.album`      | book title                                                                         |
| `metadata.artwork`    | the cover's prepared widths with `type: 'image/webp'` and no `sizes` (the API gives widths only, and the covers are not exactly 2:3, so any height would be a guess; amended 2026-12-05); none if no cover |
| `play`, `pause`       | as the play/pause button                                                           |
| `seekbackward`, `seekforward` | as the skip buttons, by the intervals the listener chose (10 s by default); `details.seekOffset` ignored (amended by 006 research R7: some platforms always pass a fixed step, which would contradict the choice) |
| `previoustrack`, `nexttrack`  | as the chapter buttons; not registered on a one-chapter book              |
| `seekto`              | as the position control; `details.fastSeek` honoured                               |
| `setPositionState`    | on `loadedmetadata`, `ratechange`, `seeked`, `play`, `pause`                       |
| `playbackState`       | `playing` / `paused` / `none` after sign-out                                       |

On sign-out the metadata is cleared and every handler set to `null`.

## 5. Address lifecycle (client)

| Moment                                        | Action                                                                          |
| --------------------------------------------- | ------------------------------------------------------------------------------- |
| first listen activation                       | `audio.play()` synchronously in the handler, before any await, rejection ignored (unlock, R5); then grant, `src`, `currentTime`, `play()` |
| any chapter start                             | the element is paused and emptied first, and its events ignored until the new address is on it; then always a fresh grant |
| play after pause, seek, `seekto`, lock-screen play | if `performance.now()` is past the deadline: fresh grant, `src`, restore time, then act |
| last 60 s of a chapter                        | fetch the next chapter's grant once                                             |
| `ended`                                       | switch `src` to the prefetched grant (or fetch one if absent), `play()`          |
| `error` (not `ABORTED`), or `waiting`/`stalled` past the deadline | one recovery: fresh grant, `src`, seek to last known time, resume only if it was playing |
| second failure in one episode                 | chapter marked unplayable; announced; the player stays on it, paused            |
| grant answers `401`                           | stop; announce session ended; status line with «Увійти» (`returnTo` = current path); the session is read again, so the header stops saying the person is signed in |

## 6. Saving the position

| Trigger                                             | Transport                         |
| --------------------------------------------------- | --------------------------------- |
| every 15 s while playing, if changed since last save | `fetch` PUT                       |
| `pause` event                                       | `fetch` PUT                       |
| chapter change (new chapter, offset 0)               | `fetch` PUT                       |
| last chapter ended (`finished: true`)               | `fetch` PUT                       |
| `pagehide`; `visibilitychange` to `hidden`          | `fetch` PUT with `keepalive: true` |

- A save that fails for a network reason or with `401` is written to
  `localStorage["voxlib.pendingPositions"]`, replacing any older entry for the same account and
  book. The queue is flushed on `online`, and when the session is first known to be signed in;
  only the current account's entries are sent.
- **Before signing out** `SessionMenu` asks the player to pause and save, waits at most 2 seconds,
  then signs out; the player then clears itself, and that account's queue entries are dropped.
- The antiforgery token is the `XSRF-TOKEN` cookie, and it must already belong to the signed-in
  person before any save: a `keepalive` save inside `pagehide` reads it synchronously and cannot
  wait for a fetch. So `GET /api/account/antiforgery-token` is awaited right after sign-in and
  right after sign-out, and called once when a page load first finds the session signed in. A
  `400` whose problem is the antiforgery failure is retried once after fetching a fresh token.
- Anonymous visitors never trigger a save or a read (P3 scenario 8).

## 7. Reading a saved position on the book page

- Only for a signed-in person, only when the book has `hasRecording`, and only when this book is
  not already loaded in the player.
- `404` means no offer.
- `chapterPosition` not among the book's chapters: no offer (spec edge case).
- On accepting «Продовжити»: the chapter is granted and loaded; once `loadedmetadata` gives the
  recording's real duration, an offset at or beyond it starts the chapter from 0 instead (spec
  edge case); otherwise playback starts at the offset.
