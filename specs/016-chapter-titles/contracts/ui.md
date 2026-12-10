# Contract: Chapters Named by Their Titles

Names are exact. «…» is visible text; _name_ is the accessible name; _said_ is what the player's
polite region announces. Everything not named here is as 012, 014 and 015 contracts/ui.md left it.
The examples use «Стратегія і тактика лідерства» (positions 1 to 8: «Вступ», «Частина 1, розділ
1», «Частина 1, розділ 2», «Частина 1, розділ 3», «Частина 2, розділ 1» to «Частина 2, розділ 4»)
and a one-chapter book whose chapter is «Повний запис».

## 1. A place

| Book             | Visible                         | Heard / in a name              |
| ---------------- | ------------------------------- | ------------------------------ |
| eight chapters   | «Частина 1, розділ 2 · 5:54»    | «Частина 1, розділ 2, 5:54»    |
| one chapter      | «5:54»                          | «5:54»                         |
| chapter gone     | «розділ, якого вже немає · 5:54» | «розділ, якого вже немає, 5:54» |

Markup: the pieces inside one `<span>`, and between two of them `<span aria-hidden="true">&nbsp;·
</span><span class="visually-hidden-inline">, </span>` (the `Separated` component; the inline
hidden comma is drawn at `font-size: 0`, so no space enters the name before it). Given the book, a
piece that is one of its chapters' titles is `<span lang="<book language>">`; a time and «розділ,
якого вже немає» are not. Times are clock times as the player shows them («5:54»,
«1:02:33»).

## 2. The history (player tab «Історія» and the book page's «Історія прослуховування»)

### Sentences

| Kind                              | Visible                                                                    | Link _name_                                                               |
| --------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| segment, one chapter              | «Слухали: Частина 1, розділ 2 · 0:32 → 5:54»                               | «Слухали: Частина 1, розділ 2, 0:32 до 5:54»                              |
| segment, two chapters             | «Слухали: Частина 1, розділ 2 · 40:10 → Частина 1, розділ 3 · 2:05»        | «Слухали: Частина 1, розділ 2, 40:10 до Частина 1, розділ 3, 2:05»        |
| segment, one-chapter book         | «Слухали: 0:32 → 5:54»                                                     | «Слухали: 0:32 до 5:54»                                                   |
| pause                             | «Пауза: Частина 1, розділ 2 · 5:54»                                        | «Пауза: Частина 1, розділ 2, 5:54»                                        |
| jump                              | «Перехід з нотатки: Вступ · 2:10 → Частина 1, розділ 2 · 0:20»             | «Перехід з нотатки: Вступ, 2:10 до Частина 1, розділ 2, 0:20»             |
| next chapter by itself            | «Почався: Частина 1, розділ 3»                                             | «Почався: Частина 1, розділ 3»                                            |
| sleep timer stop                  | «Таймер сну зупинив: Частина 1, розділ 2 · 18:45»                          | «Таймер сну зупинив: Частина 1, розділ 2, 18:45»                          |
| continued, with a place left      | «Продовжили з іншого пристрою: Вступ · 0:30 → Частина 1, розділ 1 · 2:00»  | «Продовжили з іншого пристрою: Вступ, 0:30 до Частина 1, розділ 1, 2:00»  |
| continued, no place left          | «Продовжили з іншого пристрою: Частина 1, розділ 1 · 2:00»                 | «Продовжили з іншого пристрою: Частина 1, розділ 1, 2:00»                 |
| chapter gone                      | «Пауза: розділ, якого вже немає · 5:54»                                    | «Пауза: розділ, якого вже немає, 5:54»                                    |

The jump causes are unchanged: «Перехід з нотатки», «Вибір розділу», «Перехід повзунком»,
«Перехід з історії», «Повернення назад», «Повернення вперед». The arrow stays generated content on
an `aria-hidden` span, with a visually hidden « до ».

### An entry, in document order

```html
<li class="history-entry">                      <!-- position: relative -->
  <p class="history-entry__what">
    <a class="history-entry__link" href="/books/<slug>#chapter-3">  <!-- ::after stretched over the li -->
      <span>Слухали: <span><span lang="uk">Частина 1, розділ 2</span><span aria-hidden>&nbsp;· </span><span class="visually-hidden-inline">, </span>0:32</span>
      <span class="history-entry__arrow" aria-hidden></span><span class="visually-hidden"> до </span><span>5:54</span></span>
    </a>
  </p>
  <p class="history-entry__when">18:41 · 41 хв</p>     <!-- unchanged -->
  <button class="history-entry__play">Слухати звідси</button>  <!-- position: relative; z-index: 1 -->
</li>
```

| Element             | _name_                                         | Behaviour                                                                                               |
| ------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| link                | the heard sentence (table above)               | to `chapterHref(slug, chapter)`, the chapter of the place «Слухати звідси» plays, or `#chapters` when that chapter is gone, with router state `CHAPTER_ARRIVAL`; a plain primary click first folds the full player |
| «Слухати звідси»    | «Слухати звідси: <heard place>» («Слухати звідси: Частина 1, розділ 2, 5:54»; «Слухати звідси: 5:54») | unchanged: plays from the place; absent when that place's chapter is gone; never follows the link |

Tab order in an entry: the link, then «Слухати звідси». The details line is not focusable.

### Styles

| Selector                                                 | Rule                                                                                     |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `.history-entry`                                         | add `position: relative`                                                                  |
| `.history-entry__link`                                   | `display: flex; align-items: center; min-height: var(--target-min); color: var(--heading); text-decoration: none` |
| `.history-entry__link::after`                            | `content: ''; position: absolute; inset: 0; border-radius: inherit`                      |
| `.history-entry:hover`                                   | `background-color: var(--surface)`                                                       |
| `.history-entry:hover .history-entry__link`              | `text-decoration: underline; text-underline-offset: 0.2em`                               |
| `.history-entry:has(.history-entry__link:focus-visible)` | `outline: var(--focus-width) solid var(--focus); outline-offset: var(--focus-offset)`    |
| `.history-entry__link:focus-visible`                     | `outline-color: transparent` (the width stays, as `.book-card__title a`)                 |
| `.history-entry__play`                                   | add `position: relative; z-index: 1`                                                     |
| forced colours: `.history-entry:has(.history-entry__link:focus-visible)` | `outline-color: Highlight`                                               |

`.history-entry__what` keeps `--heading`, `--text-sm` and `overflow-wrap: anywhere`. The pairs used
(`--heading`, `--text-muted` on `--surface-sunk` and `--surface`; `--focus` on both) are already in
the contrast matrix. The hover fill `--surface` is opaque, so axe still reads every text node.

## 3. The chapter lists

### Book page (`ChapterList`)

| Before (per row)                                   | After                                         |
| -------------------------------------------------- | --------------------------------------------- |
| play, **number**, name, progress, duration         | play, name, progress, duration                |

```html
<h2 class="book__section" id="chapters" tabindex="-1">Розділи</h2>
<ol class="chapters__list chapters__list--listen" role="list">
  <li class="chapters__item [chapters__item--stopped] [chapters__item--arrived]"
      id="chapter-3" tabindex="-1" aria-current="true|absent"> … </li>
</ol>
```

| Selector                                         | Columns                                         | Areas                                             |
| ------------------------------------------------ | ----------------------------------------------- | ------------------------------------------------- |
| `.chapters__item`                                | `minmax(0, 1fr) 160px 96px`                     | `'name progress duration'`                        |
| `.chapters__list--listen .chapters__item`        | `52px minmax(0, 1fr) 160px 96px`                | `'play name progress duration'`                   |
| below 40em, `.chapters__item`                    | `minmax(0, 1fr) auto`                           | `'name name' 'progress duration'`                 |
| below 40em, `.chapters__list--listen .chapters__item` | `var(--target-min) minmax(0, 1fr) auto`    | `'play name name' 'play progress duration'`       |

`.chapters__number` and its rules go (the grid-area rule and its place in the shared
`.chapters__number, .chapters__duration` colour rule). Nothing a screen reader hears changes.

### Player (`PlayerChapterList`)

`.player__chapter-number` goes from the markup and from `player.css`; `.player__chapter-button`
becomes `grid-template-columns: minmax(0, 1fr) auto`. The button's name stays the title, its
description the duration, `aria-current` on the loaded one.

### The counter under the slider

| Book          | Middle of `.player__times`                   |
| ------------- | -------------------------------------------- |
| eight chapters, the third playing | «3 з 8»                  |
| one chapter   | empty `<span>`                               |

`.player__times` stays `aria-hidden="true"`.

## 4. Arriving at a chapter

| Address                       | Row highlighted                   | Focus (PUSH, or REPLACE with `CHAPTER_ARRIVAL`; never POP) | Scroll                                  |
| ----------------------------- | --------------------------------- | ------------------------------------ | --------------------------------------- |
| `/books/<slug>#chapter-3`     | `#chapter-3` (after hydration)    | `#chapter-3`                         | the row centred, instant                |
| `/books/<slug>#chapters`      | none                              | the «Розділи» heading                | the heading centred, instant            |
| `/books/<slug>#chapter-99`    | none                              | as without a hash (the page heading) | as without a hash                       |
| either, without scripts       | none                              | the browser's fragment focus start   | the browser's own fragment scroll       |

Highlight CSS (in `catalogue.css`, after the `aria-current` rule):

```css
.chapters__item--arrived {
  border-inline-start: 4px solid var(--link);
  padding-inline-start: calc(var(--space-3) - 3px);
}

@media (max-width: 39.99em) {
  .chapters__item--arrived {
    padding-inline-start: calc(var(--space-2) - 3px);
  }
}

@media (forced-colors: active) {
  .chapters__item--arrived {
    border-inline-start-color: CanvasText;
  }
}
```

No animation, no transition, in any preference. A focused row shows the site's `:focus-visible`
ring when focus came from the keyboard. New enforced contrast pairs in `check-design-tokens.mjs`:
`--link` on `--ground` (3), `--link` on `--badge-listen` (3); `--link` on `--surface-raised` is
already enforced at 4.5.

## 5. The way back

| State                                      | Visible                                         | _name_                                          | _said_ after the jump                                    |
| ------------------------------------------ | ----------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------- |
| another chapter                            | «Повернутися до 27:10 · Частина 1, розділ 2»    | «Повернутися до 27:10, Частина 1, розділ 2»     | «Можна повернутися до 27:10, Частина 1, розділ 2.»       |
| the chapter playing, or a one-chapter book | «Повернутися до 27:10»                          | «Повернутися до 27:10»                          | «Можна повернутися до 27:10.»                            |
| continued from another device              | as above                                        | as above                                        | «Продовжено з іншого пристрою. Можна повернутися до 0:30, Вступ.» |

A jump to another chapter is still said after «Розділ: <title>. » as today: «Розділ: Вступ. Можна
повернутися до 27:10, Частина 1, розділ 2.»

## 6. One-chapter books elsewhere

| Text                               | Eight chapters (unchanged)                                  | One chapter                                  |
| ---------------------------------- | ----------------------------------------------------------- | -------------------------------------------- |
| book page listen control           | «Продовжити: Частина 1, розділ 1, 12 хвилин 34 секунди»     | «Продовжити: 12 хвилин 34 секунди»           |
| «Продовжити слухати» card, _name_  | «Продовжити «<book>»: Вступ, 1 хвилина 5 секунд»            | «Продовжити «<book>»: 1 хвилина 5 секунд»    |
| the card's line                    | «Ви зупинилися: Вступ»                                      | not rendered                                 |
| closing the book, _said_ and shown | «Книжку закрито. Місце збережено: Вступ, 12:05.»            | «Книжку закрито. Місце збережено: 12:05.»    |

## 7. Folding the full player

`collapseFullPlayer()` on a plain primary click of an entry link (`event.button === 0` and none of
`metaKey`, `ctrlKey`, `shiftKey`, `altKey`). The view closes, the page's `inert` is lifted, and the
view gives focus to nobody: the destination takes it (section 4). A modified click opens the
address elsewhere and leaves the player as it was.
