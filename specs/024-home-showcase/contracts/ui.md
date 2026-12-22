# UI Contract: the home page with shelves

## 1. Order of `.landing`'s children

```text
h1.catalogue__heading            «Аудіокниги українською»            (unchanged)
p.landing__lead                                                       (unchanged)
p.about__example                                                      (unchanged)
p.landing__actions               «Переглянути каталог», «Про проєкт»  (unchanged)
section.landing__shelf           «Радимо послухати»                   (when it has books)
section.landing__shelf           «Нові надходження»                   (when it has books)
section.landing__continue        «Продовжити слухати»                 (signed in, books in progress; late)
```

`HomeContinue` stays the last child, so its late arrival moves nothing (008 FR-024, spec FR-014).
`.catalogue > :last-child { margin-bottom: 0 }` already holds for whichever is last.

## 2. One shelf

```html
<section class="landing__shelf" aria-labelledby=":r1:">
  <div class="landing__shelf-head">
    <h2 id=":r1:">Нові надходження</h2>
    <!-- only on the last shelf shown -->
    <a class="pill-link" href="/books">Увесь каталог<svg aria-hidden="true" class="pill-link__icon">…</svg></a>
  </div>
  <ul class="book-grid">
    <!-- BookCard × n, headingLevel 3, exactly as on /books -->
  </ul>
</section>
```

- The heading's text is the section's name; nothing else names it.
- «Увесь каталог» goes in the head of «Нові надходження», or of «Радимо послухати» when that is the
  only shelf (FR-011). Neither shelf: no link (the «Переглянути каталог» button remains).
- No `.arrives` (the shelves are in the prerendered document, 020), no `role="status"`, no
  `aria-live`, no focus moved, no `tabindex`.
- The `id` is `useId()`'s, so two shelves never share one and the prerendered and hydrated ids
  match.

## 3. Styles (in `frontend/src/styles/catalogue.css`, by joining selectors)

| Existing rule              | Becomes                                                  |
| -------------------------- | -------------------------------------------------------- |
| `.landing__continue`       | `.landing__continue, .landing__shelf`                    |
| `.landing__continue-head`  | `.landing__continue-head, .landing__shelf-head`          |
| `.landing__continue h2`    | `.landing__continue h2, .landing__shelf h2`              |

Nothing else. `.pill-link`, `.book-grid`, `.book-card` and their forced-colours, more-contrast and
reduced-motion rules apply unchanged. No new token, colour, size or duration.

## 4. Keyboard and screen reader

- Tab from «Про проєкт»: the first card's title link of the first shelf, or «Увесь каталог» when
  that shelf carries it; then, on a fine pointer after hydration, each card's badge button as on
  `/books`; then the next card.
- Headings: `h1` page, `h2` per shelf, `h3` per card title. A screen reader's heading and region
  lists name both shelves.

## 5. Widths

At 1440 and 1024 the grid fills as on `/books` (tracks of at least 220px); at 390 two cards to a
row (`.book-grid` under 40em), the heading row wraps the link under the heading. No sideways
scrolling at any width (FR-017, SC-007).
