# Contract: Icons

Every icon this feature draws, copied verbatim from the canvas «vox-lib redesign». FR-020 says they
match the canvas exactly; this file is that canvas, so the implementation is checked against it and
nothing else.

Rules for every icon:

- Inline `<svg viewBox="0 0 24 24">`, `aria-hidden="true"`, `focusable="false"`. The control that
  holds it carries the name.
- Drawn in `currentColor`, so forced colours repaint it.
- Stroke icons: `fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"`,
  `stroke-width` 2 unless a size below says otherwise. Filled icons: `fill="currentColor"`.
- Rendered size is set by the control, never by changing the path data.

## Player

| Icon                 | Kind   | Markup inside the `<svg>`                                                                                       | Sizes on the canvas                          |
| -------------------- | ------ | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Play                 | filled | `<path d="M7 4.5v15l12.5-7.5z"/>`                                                                              | bar 22, expanded 32, phone 28                |
| Pause                | filled | `<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>`          | bar 22, expanded 32, phone 28                |
| Previous chapter     | filled | `<path d="M6 5h2v14H6zM20 5v14L9 12z"/>`                                                                       | expanded 26, phone 24                        |
| Next chapter         | filled | `<path d="M16 5h2v14h-2zM4 5v14l11-7z"/>`                                                                      | expanded 26, phone 24                        |
| Skip back (style A)  | stroke | `<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>` + number text, below                                   | bar 24 at stroke 2, expanded 30 at stroke 1.8 |
| Skip forward (style A) | stroke | `<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>` + number text, below                              | bar 24 at stroke 2, expanded 30 at stroke 1.8 |
| Expand player        | stroke | `<path d="M6 15l6-6 6 6"/>`                                                                                    | 22                                           |
| Collapse player      | stroke | `<path d="M6 9l6 6 6-6"/>`                                                                                     | 22, phone 24                                 |
| Speed (gauge)        | stroke | `<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/>`                                                       | 22, phone 24                                 |
| Player settings      | stroke | see below                                                                                                       | 20                                           |
| Close                | stroke | `<path d="M18 6 6 18"/><path d="m6 6 12 12"/>`                                                                 | 20                                           |
| Chapter list         | stroke | `<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>` | 24 |

**Skip number (style A).** Inside the skip icon's `<svg>`, after the paths:

```html
<text x="12" y="15.5" text-anchor="middle" font-size="7" fill="currentColor" stroke="none"
      class="skip-icon__number">15</text>
```

`.skip-icon__number` sets `font-family: var(--font-text); font-weight: 600`. It is real text, not
outlines, so it reaches the page's Fixel webfont (inline SVG only; see the CLAUDE.md gotcha on SVG
as an image). The value is the chosen interval: 5, 10, 15 or 30.

**Player settings** (Lucide "settings"):

```html
<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
<circle cx="12" cy="12" r="3"/>
```

## Site

| Icon                   | Kind   | Markup inside the `<svg>`                                  | Where                                  |
| ---------------------- | ------ | ---------------------------------------------------------- | -------------------------------------- |
| Search (magnifier)     | stroke | `<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>` | in the header field 18, phone button 22 |
| Pagination previous    | stroke | `<path d="M15 6l-6 6 6 6"/>`                               | 18                                     |
| Pagination next        | stroke | `<path d="M9 6l6 6-6 6"/>`                                 | 18                                     |
| Play, small            | filled | `<path d="M8 5v14l11-7z"/>`                                | «Можна слухати» mark 12                |
| Play, chapter row      | filled | `<path d="M7 4.5v15l12.5-7.5z"/>`                          | chapter row button 18, hero button 20  |

## Not drawn in this feature

The canvas also draws a moon (sleep timer), a bookmark (save to library), three dots («Ще дії»)
and a hamburger («Меню»). FR-032 and FR-041 exclude all four. The moon is drawn by 009 (amended by
009, 2026-12-06).
