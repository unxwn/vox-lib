# Contract: the «Що нового» page and the footer link

## 1. The page, `/whats-new`

Route module `frontend/src/routes/whats-new.tsx`, registered in `frontend/src/routes.ts` inside the
`layout()`, after `about`. No `loader` and no `clientLoader`: its content is `RELEASES`.

Document title «Що нового · AUDIO library» and description «Що змінилося на сайті для слухачів, від
найновішого.», from `whatsNewMeta()` in `frontend/src/catalogue/meta.ts` (written with `SITE_NAME`,
as `aboutMeta()` is).

Trail: «Головна › Що нового» (`TOP_LEVEL['whats-new'] = 'Що нового'` in
`frontend/src/catalogue/breadcrumbs.ts`).

Structure, in this order, for the seed of `contracts/releases.md`:

```text
div.catalogue.whats-new
  h1.catalogue__heading            «Що нового»
  p.whats-new__lead                «Що змінилося на сайті для слухачів, від найновішого. Версію, яку
                                    ви бачите, показано внизу кожної сторінки.»
  section.whats-new__release       (one per release, RELEASES order; no aria-label, no landmark)
    h2                             «Версія 1.2»
    p.whats-new__date
      time[datetime="2026-12-15"]  «15 грудня 2026»
    ul.whats-new__changes
      li                           one per change, in order
```

What a screen reader's heading list holds: «Що нового», «Версія 1.2», «Версія 1.1», «Версія 1.0».

Styles, in `frontend/src/styles/catalogue.css` beside the about rules, tokens only:

- `.whats-new__lead`: the landing lead's size and `line-height: 1.5`.
- `.whats-new__release`: the about section's `margin-top`, `padding-bottom` and
  `border-bottom: 1px solid var(--border-structural)`.
- `.whats-new__release h2`: the about `h2` (display face, `--text-lg`, `margin: 0`).
- `.whats-new__date`: `color: var(--text-muted)`, `margin: var(--space-1) 0 0`.
- `.whats-new__changes`: `margin: var(--space-3) 0 0`, `padding-inline-start: var(--space-5)`,
  `line-height: 1.6`; `li + li` gets `margin-top: var(--space-2)`.

Nothing is focusable on the page itself except the shell's own controls; nothing is announced.

## 2. The footer link, every page

In `frontend/src/components/SiteFooter.tsx`, the footer's first child becomes:

```text
div.site-footer__identity
  p.site-footer__about     «AUDIO library, бібліотека українських аудіокниг»   (unchanged)
  p.site-footer__version
    a[href="/whats-new"]   drawn «Версія 1.2 · Що нового», heard «Версія 1.2, Що нового»
```

The link's child is `<Separated pieces={[`Версія ${CURRENT_VERSION}`, 'Що нового']} />`. It has no
`aria-label`. It is outside `nav#site-map`.

Styles in `frontend/src/styles/shell.css`:

- `.site-footer__identity`: a column, `gap: var(--space-1)`; it is the flex item that
  `.site-footer`'s `justify-content` pushes to the first end, as `.site-footer__about` was.
- `.site-footer__version`: `margin: 0`.
- `.site-footer__version a` joins the selectors of `.site-footer__links a` and of its
  `:hover`/`:focus-visible` rule, so it has the same target size, colour and states.

## 3. What the browser must observe

- Every prerendered page, with scripts on or off, has exactly one link named «Версія X.Y, Що нового»
  in its `contentinfo`, where X.Y is `RELEASES[0].version`, and its `href` is `/whats-new`.
- Activating it by Enter from the keyboard opens `/whats-new`, whose `h1` is «Що нового».
- `/whats-new` with scripts off holds every release's heading, date and change.
- `/whats-new` passes every spec that walks `PAGES_IN_SCOPE`.
