# Contract: UI of the Way Back and the History

Every visible string is Ukrainian and given here verbatim. «27:10» stands for `clockTime(seconds)`
(`m:ss`, or `h:mm:ss` from an hour); «розділ 4» is the chapter's number in the book (index + 1), the
numbering «Розділ 2 з 8» under the slider uses. Tokens only, no colour literals
(`check-design-tokens.mjs`). Every region that holds text is opaque (CLAUDE.md, axe). Targets are at
least `--target-min` (44px) tall. Nothing here takes focus on its own, except where stated.

## 1. The way back control

One `<button type="button" class="way-back">` with an undo glyph and its text. The glyph is a new
icon `WayBackIcon` in `frontend/src/components/icons.tsx` (a curved arrow pointing left and back,
same stroke as the skip icons), `aria-hidden`. The forward direction mirrors the glyph
(`WayForwardIcon` or the same icon with `data-direction="forward"` flipped by CSS).

### Name and text

The name is the visible text and nothing else (no `aria-label`):

| State                       | Text                                   |
| --------------------------- | -------------------------------------- |
| back, another chapter       | «Повернутися до 27:10, розділ 4»       |
| back, same chapter          | «Повернутися до 27:10»                 |
| forward, another chapter    | «Повернутися до 3:05, розділ 2»        |
| forward, same chapter       | «Повернутися до 3:05»                  |

Back and forward share the wording on purpose: both return to a place the listener was at, and the
glyph's direction tells them apart to the eye.

### When it exists

Present from the moment a jump is made (research R1), also before the new recording has loaded and
while offline. Gone after 60 seconds of audio actually playing from the place it leads from, on
another book, on sign-out, and when the player is cleared. A further jump replaces its target. Not
rendered at all when there is nothing to offer: no empty slot, no disabled button.

### Placement

The player section gets `data-way-back="true"` while it is offered.

**Bar, view closed** (the bar renders it; the view does not exist):

- DOM: inside `.player__transport`, immediately after the play button, before skip forward.
- Phone (< 40em): the bar becomes two lines. Line 1 is unchanged: cover, titles, skip back, play,
  expand. Line 2 is the way back, the full inner width of the bar, left-aligned text after the
  glyph, height 44px, fill `--surface-sunk`, border `--border-control`, radius 22px. The text never
  truncates: at 320px «Повернутися до 1:02:03, розділ 12» fits at the bar's 14px text size; if a
  longer chapter number ever did not, it wraps to a second text line inside the pill.
- Desktop (≥ 40em): the same second line, centred under the bar's row, `max-width: 32rem`.
- Technique (research R3): `.player__bar` gets `flex-wrap: wrap`, `height: auto`, `min-height:
  var(--player-bar)`; `.player__transport` is `display: contents`; `.way-back` has
  `flex-basis: 100%` and `order: 1`. The page's bottom padding follows the bar's new height through
  the existing `ResizeObserver`, so no content and no focused element is hidden under it.

**Expanded view** (the view renders it; the bar's transport is not rendered):

- DOM: inside `.player__transport--large`, immediately after the play button, before skip forward.
- Phone and desktop: a line of its own under the transport row (`flex-basis: 100%`, `order: 1`),
  centred, `max-width: 24rem`, above the dock. Same pill style as in the bar.

**Short viewports** (`max-height: 30em`, bar and view in flow): unchanged rules; the bar is static
there, so its second line pushes the page instead of covering it.

### Keyboard order

| Region      | Order (Tab)                                                                 |
| ----------- | --------------------------------------------------------------------------- |
| Bar, phone  | skip back → play → **way back** → expand                                     |
| Bar, desktop| skip back → play → **way back** → skip forward → speed → expand             |
| View        | slider → previous chapter → skip back → play → **way back** → skip forward → next chapter → dock |

SC-002: from play, one Tab reaches it, in the bar and in the view.

### Focus

- Appearing, changing direction, changing target: focus stays where it is.
- Pressing it: focus stays on it (it is the same element, now the other direction).
- Going away while focused (the minute passed): focus moves to the play button of the same region.
- Expanding or collapsing the player while it has focus: the existing rule (focus stays on the
  toggle, or returns to it from inside the view) applies.

### Announcements (the player's one status region, polite)

| Moment                                   | Said                                                              |
| ---------------------------------------- | ----------------------------------------------------------------- |
| jump within the chapter                  | «Можна повернутися до 27:10.»                                      |
| jump to another chapter                  | «Розділ: {title}. Можна повернутися до 27:10, розділ 4.»          |
| pressing the way back (to another chapter)| «Розділ: {title}. Можна повернутися до 3:05, розділ 2.»          |
| pressing the way back (same chapter)     | «Можна повернутися до 3:05.»                                       |
| the offer going after a minute           | nothing                                                            |
| continuing from another device with an own place | «Продовжено з іншого пристрою. Можна повернутися до 12:40, розділ 3.» |

Each is said once. The sleep-timer prefix «Таймер сну вимкнено.» combines with these as it does with
«Розділ: …» today.

### Forced colours and contrast

The pill keeps a visible border in `forced-colors: active` (`ButtonText`); text on `--surface-sunk`
meets 4.5:1 (it is the dock's pair). Its focus ring is the player's `:focus-visible` ring.

## 2. The «Історія» tab

### The tab

- A third `role="tab"` after «Нотатки» in the tab list over the chapter panel, text «Історія».
  The tab list's name becomes «Розділи, нотатки та історія». Arrows, Home and End move between all
  three; the selected one is the only one in the Tab order (existing APG behaviour).
- Present only where the tab list is: for a signed-in listener (and, as today, while a note being
  written keeps the tabs after the session ends).
- Selecting it reads the history (research R11). While the first read is in flight: «Завантажуємо
  історію…». Read failed with nothing held: «Не вдалося завантажити історію. Спробуйте пізніше.»
  with `role="alert"`.

### The empty state

Icon (decorative) and «Тут з'явиться, як ви слухали цю книжку: де зупинялися, куди переходили і що
слухали на інших пристроях.» No clear control.

### The list

```text
<section aria-labelledby=day1>  <h3 id=day1>Сьогодні</h3>
  <ol class="history">
    <li class="history-entry">
      <p class="history-entry__what">Перехід з нотатки: розділ 4, 27:10 → розділ 2, 3:05</p>
      <p class="history-entry__when">18:41 · на іншому пристрої</p>
      <button>Слухати звідси</button>
    </li>
```

- Day headings: «Сьогодні», «Вчора», otherwise «5 грудня», and «5 грудня 2025» outside the current
  year. Local time zone of the browser. An entry belongs to the day of its `endedAt`.
- The arrow «→» is `aria-hidden`, followed by a visually hidden « до », so a screen reader hears
  «розділ 4, 27:10 до розділ 2, 3:05».
- `__when`: the clock time of day the entry happened (a segment: when it began), then for a segment
  its length as `formatRunningTime` gives it («41 хв»), then «на іншому пристрої» when its device is
  not this one. Parts joined by « · » with the dot `aria-hidden`.

Sentences per kind:

| Kind              | Sentence                                                                  |
| ----------------- | ------------------------------------------------------------------------- |
| `segment`         | «Слухали: розділ 1, 0:00 → 41:20» (same chapter) or «Слухали: розділ 1, 0:00 → розділ 3, 12:00» |
| `pause`           | «Пауза: розділ 2, 12:00»                                                    |
| `jump`            | «{cause}: розділ 4, 27:10 → розділ 2, 3:05»                                 |
| `chapterAdvanced` | «Почався розділ 3»                                                         |
| `timerStop`       | «Таймер сну зупинив: розділ 3, 18:45»                                       |
| `continued`       | «Продовжили з іншого пристрою: розділ 4, 27:10 → розділ 5, 2:00», or without `from` «Продовжили з іншого пристрою: розділ 5, 2:00» |

Jump causes: `note` «Перехід з нотатки», `chapter` «Вибір розділу», `slider` «Перехід повзунком»,
`history` «Перехід з історії», `back` «Повернення назад», `forward` «Повернення вперед».

### «Слухати звідси»

- One per entry whose place (research R12: segment `to`, jump `from`, continued `to`, otherwise
  `to`) names a chapter the book still has; otherwise no button and the entry's text stays.
- `<button type="button" class="history-entry__play">` with a small play glyph (`aria-hidden`) and
  the text «Слухати звідси». Name: «Слухати звідси: розділ 2, 3:05» (visible text first, research
  R12).
- Pressing it: `unlock()` inside the gesture, then a jump with cause `history`. The view stays open;
  focus stays on the button; the way back is offered and announced as after any jump (§1).
  `chapterAdvanced` plays from the chapter's start.

### Clearing

At the end of the list: `<button class="sheet__button">Очистити історію цієї книжки</button>`.

- Pressing it replaces the button, in place, with `<div role="group" aria-label="Очистити історію
  цієї книжки?">` holding «Очистити історію цієї книжки? Позиція прослуховування і нотатки
  залишаться.», «Очистити» (danger style, as a note's «Видалити») and «Скасувати». Focus moves to
  «Скасувати».
- «Скасувати» or Escape: the group goes, focus returns to «Очистити історію цієї книжки».
- «Очистити» succeeds: the list becomes the empty state, focus moves to the tab panel
  (`tabIndex=-1`), and «Історію цієї книжки очищено.» is announced.
- Fails: the group stays, focus on «Скасувати», and «Не вдалося очистити історію. Спробуйте ще
  раз.» appears in it with `role="alert"`. Session ended: «Сеанс завершився. Увійдіть, щоб керувати
  історією.»

### Updates while open

Events recorded on this device appear in the open list as they are committed (a pause committed,
a jump, a marker), without moving focus and without being announced. The open segment's end moves
when the list re-renders for another reason; it is not re-rendered every second.

## 3. The book page section «Історія прослуховування»

- `<section aria-labelledby>` with `<h2>Історія прослуховування</h2>`, placed after «Мої нотатки»
  in the book page's side column (`frontend/src/routes/book.tsx`), styled as «Мої нотатки».
- Rendered only for a signed-in listener with at least one entry, after the session and the read
  have said so; nothing in the prerendered document, nothing for a visitor, no placeholder that
  shifts layout (FR-012).
- Content: the latest five entries, in the same day groups and entry layout as the tab, with
  `<h3>` day headings.
- More than five: after the list, `<button aria-expanded="false" aria-controls=list>` «Показати всю
  історію (23)». Pressed: the rest appear in place in the same list, the button stays focused, its
  text becomes «Згорнути історію» and `aria-expanded="true"`. Pressed again: back to five, focus
  stays.
- «Слухати звідси»: when the book is loaded in the player it is a jump (cause `history`) as in the
  tab; when it is not, it resumes the book at that place (changing book is not a jump, so no way
  back is offered).
- Clearing: the same control and confirmation as the tab, after the disclosure button. On success
  the section goes, focus goes to `#main` (as `BookNotes` does when its last note goes), and the
  announcement is the same.
- The section reads once per mount and person; after «Слухати звідси» or a clear it updates from the
  shared store, without a second read.

## 4. Unchanged, for the avoidance of doubt

- The skip buttons, the slider's keys, the lock screen's skips and the sleep timer behave as before
  and offer no way back.
- Signed-out visitors see no tab, no section, no way back (they cannot listen).
- No toast, no dialog and no new live region is introduced.
