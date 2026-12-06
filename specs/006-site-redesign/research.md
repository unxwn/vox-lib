# Research: Site Redesign

Phase 0 of [plan.md](plan.md). Each entry is a decision the plan rests on, with the reason and
what was rejected. The design source is the canvas named in [spec.md](spec.md); the parts of it an
implementer needs are copied into [contracts/](contracts/) so no step depends on opening it.

## R1. Whether a book has a recording, in the lists

**Decision**: `BookSummary` gains `hasRecording: boolean`, filled from the existing
`Book.HasRecording` rule in `BookEndpoints.ToSummary`, which the catalogue, search and author
responses already share. No query change: every list query already includes `Chapters`.

**Rationale**: The card's availability mark (FR-006) has to be prerendered with the catalogue page
and be correct for anonymous visitors, so it cannot be a second request per card. The rule already
exists on the entity (constitution VII) and the detail response already exposes the same word
publicly; `NoRecordingExposureTests` already treats `hasRecording` as allowed vocabulary.

**Alternatives considered**: a separate `/api/books/availability` lookup (one more request and a
flash of unmarked cards); deriving it on the client from `chapterCount` (wrong: a book with chapters
but no recordings would be marked listenable).

## R2. Book progress is derived, not stored

**Decision**: A pure function `bookProgress(book, position)` in `frontend/src/catalogue/progress.ts`
computes the share heard and the per-chapter state from the 005 `ListeningPosition` (chapter
position, offset, finished) and the chapter running times already in `BookDetail`. While the book is
loaded in the player, the same function is fed the player's chapter and elapsed time instead
(FR-017). Rounding: `0 < share < 1` maps to `max(1, min(99, round(share * 100)))`; `finished` is 100;
no position is "not started". A position naming a chapter the book does not have yields "unknown",
which renders nothing (spec edge case).

**Rationale**: 005 stores exactly one position per person and book. Every figure the spec asks for
is a function of it; storing more would be listening history, which is out of scope. A pure function
gets node unit tests (`tests/unit/`) for every rounding and edge case, cheaply.

**Alternatives considered**: a server-computed percentage on the position response (the server would
need the chapter list and the client already has it; two places to keep the rounding rule).

## R3. One read of the saved position per book page

**Decision**: Lift the position read out of `ListenControl` into a hook,
`useSavedPosition(book)` in `frontend/src/catalogue/useSavedPosition.ts`, used once by the book
route and passed to `ListenControl`, the hero progress and `ChapterList`. It keeps ListenControl's
current rules: read only when signed in, the book has a recording and it is not loaded in the
player; re-read when that becomes true again; never show another book's answer.

As built, the hook returns `{ status: 'idle' | 'loading' | 'ready' | 'failed', position, read }`.
`failed` is kept apart from `ready` with no position, because ListenControl treats them differently
(an unreadable position plays from the start without reporting; nothing saved is a plain start), and
`read()` hands back the read in flight, so a press before the answer lands waits for it as 005
required. A second hook in the same file, `useBookProgress(book, saved)`, feeds `bookProgress` from
the saved position or, while the book is loaded, from the player (FR-017). It subscribes to the
player's elapsed time through a selector that returns a constant for any other book, so the page
does not re-render once a second while another book plays.

**Rationale**: Three consumers of one answer must agree (spec scenario 2.8) and must not triple the
request. The progress area reserves its height while the read is pending (spec edge case on
loading), the same discipline as the session slot.

**Alternatives considered**: each component fetching its own (three requests, three moments of
disagreement).

## R4. Hero text over a blurred cover, and the axe gotcha

**Decision (as built)**: The backdrop is not an `<img>`. `.book-hero__backdrop` is an
`aria-hidden` element exactly the hero's own size (`position: absolute; inset: 0`), carrying the
smallest cover source as an inline `background-image` at `background-size: 0 0`. Its `::before`
inherits that image and draws it `cover`, scaled 1.2, under `filter: var(--player-backdrop)`
(`blur(3rem) brightness(35%) saturate(130%)`); its `::after` is the scrim, a solid
`background-color: var(--hero-scrim)` (`rgb(7 13 34 / 60%)`), never a gradient. The hero clips both
(`overflow: hidden`) and fills itself with `--ground`. The content (`.book-hero__inner`) is
positioned and comes after the backdrop in the tree, so it paints on top by tree order; neither has
a z-index. Without a cover there is no backdrop element and the plain ground shows. Under
`prefers-contrast: more` and `forced-colors: active` the backdrop is `display: none`, like the rest
of the decoration, so the text sits on the ground and axe measures it again.

Contrast is still bounded by construction: `brightness(35%)` caps every channel at 89 of 255,
`saturate(130%)` can lift one channel to about 110, and the 60% ground layer brings the brightest
possible pixel to about rgb(48, 43, 56); `--text-muted` on that is above 6:1, `--heading` above 11:1.

Why not the planned `<img>` at `inset: -60px`: axe clips boxes by overflow when it builds its grid,
but its point test uses unclipped element boxes, so an enlarged element inside the hero would
"overlap" the description and the chapter list below it and turn every line there into a
`color-contrast` incomplete (the same `bgOverlap` trap US1 hit with the cover frame). Pseudo-elements
are not in that test, and the backdrop element's own box is the hero's. Two further traps found
while building it:

- **No negative z-index on the backdrop.** With `z-index: -1` inside an isolated hero the browser
  painted it correctly, but axe ordered it above the hero's content and reported even the opaque
  listen buttons as overlapped and unchecked. Ordering by tree position fixes both.
- **The secondary listen button has an opaque fill** (`--surface-chrome`, outlined in
  `--border-control`). Transparent, its text would sit on the backdrop and be unmeasurable, and
  `listening-position.spec.ts` asserts both listen buttons are measured.

axe reports the hero's own text (trail, label, title, credits, facts, progress, the visitor's
explanation) as incomplete because of the background image, which is the honest answer.
`contrast.spec.ts` keeps its zero-incomplete assertion for every node outside `.book-hero` and
excuses only nodes inside it. `hero-contrast.spec.ts` proves those nodes instead: it serves a pure
white, a saturated yellow and a saturated magenta image in place of the cover, at 1440 and 390 px,
reads every text line box in the hero with its computed colour, makes all hero text transparent,
screenshots, and asserts the lowest WCAG ratio against every pixel under each box is at least 4.5
(3 for large text). It also asserts that a text-free patch of the hero is lighter than the ground,
so it cannot pass by measuring a backdrop that never drew. Weakening the tokens (no brightness,
10% scrim) makes it fail on every line, which was checked once by hand.

**Rationale**: The canvas puts the title over the backdrop; an opaque panel behind the hero text
would lose the design. The CLAUDE.md rule is "find the translucent region rather than relaxing it":
this does not relax the check, it replaces axe's "cannot tell" with a measurement that is stricter
(it uses the worst covers, not the current one).

**Alternatives considered**: an `<img>` backdrop (bgOverlap on everything below, see above); an
opaque text panel (loses the canvas); a gradient overlay as on the canvas (`linear-gradient` is a
`background-image`); a backdrop drawn only by the hero's own pseudo-elements through a custom
property (axe would then see no image at all and "pass" hero text against the ground it is not on);
excluding the hero from axe entirely (drops the other rules for it too).

## R5. The cover frame on cards

**Decision**: A `CoverFrame` component: a fixed 2:3 box (`aspect-ratio: 2 / 3`, width from the
grid), holding a blurred, darkened copy of the cover (`aria-hidden`, `object-fit: cover`) and the
cover itself (`object-fit: contain`, `alt=""` since the title link names the card). No cover: the
existing placeholder fills the frame. The blur copy uses the smallest source; the sharp image keeps
`srcset`. Nothing textual sits over the frame, so axe is unaffected.

**Rationale**: FR-003 asks for the whole cover visible with no empty band. `contain` over a blurred
`cover` copy is the canvas's own technique (`.vx-frame` in its stylesheet).

## R6. The whole card as one link

**Decision**: The title is the only link; its `::after` is stretched over the card
(`position: absolute; inset: 0`) on a `position: relative` card. Focus is shown on the card with
`:focus-within` (outline in `--focus`), and the link's own outline is suppressed only by
`outline-color: transparent`, never `outline: none`, which `check-design-tokens.mjs` rejects.
Hover lift is `translate` inside `@media (prefers-reduced-motion: no-preference)` only.

**Rationale**: One tab stop and the title as the name (FR-004), plain-text authors (FR-005). Wrapping
the whole card in `<a>` would make the accessible name the whole card's text.

## R7. Skip intervals on the device

**Decision**: `frontend/src/player/skipIntervals.ts`, shaped exactly like `playbackRate.ts`:
`localStorage["voxlib.skipIntervals"]` holding `{"back":N,"forward":N}`, each validated against
`[5, 10, 15, 30]`, default 10 and 10, every access in `try`. `PlayerProvider` holds the pair in state,
exposes `skipIntervals` and `setSkipIntervals`, and `skipBack`/`skipForward` read it. `mediaSession.ts`
takes the intervals from the handlers rather than its own `SKIP_SECONDS`, and **ignores
`details.seekOffset`**, so the lock screen and headphones jump by the chosen interval (FR-029).

**Rationale**: Same storage discipline as the speed (FR-030), one source for the page and the
operating system.

**Alternatives considered**: honouring the platform's `seekOffset` (some platforms pass their own
fixed value, which would contradict the listener's choice).

## R8. The settings sheet

**Decision**: A native `<dialog>` opened with `showModal()` from the «Налаштування програвача»
button in the expanded view, styled as a bottom sheet (fixed to the bottom of the viewport, full
width on phones, capped at the expanded view's content width on wide screens). Two `<fieldset>`s of
four native radios each, legends «Крок перемотки назад» and «Крок перемотки вперед», labels «5 с»
to «30 с». `change` applies immediately. Escape is the dialog's native `cancel`; the close button
calls `close()`; on `close` focus returns to the settings button. The settings button carries
`aria-haspopup="dialog"` and `aria-expanded`.

**Rationale**: `showModal` gives the focus containment and Escape that FR-027 asks for without
hand-written trapping, and it renders in the top layer above the expanded view's own inert
handling. Native radios give arrow-key selection within a group and announce "1 of 4".

**Alternatives considered**: a custom `role="dialog"` with a focus trap (more code to get wrong);
segmented buttons with `aria-pressed` (not a single-choice group to a screen reader).

## R9. Skip buttons and their rising confirmation

**Decision**: One `SkipIcon` component draws the canvas style A arrow (paths in
[contracts/icons.md](contracts/icons.md)) and the number as SVG `<text>` with a class that sets
`font-family: var(--font-text)` and `font-weight: 600`. Inline SVG reaches the page's webfonts (the
CLAUDE.md gotcha is about SVG referenced as an image). The confirmation is a sibling `<span
aria-hidden="true">` keyed on a press counter, so each press remounts it and restarts the CSS
animation (rise about 0.75rem and fade over 600 ms, per the canvas frames at 0, 300, 600 ms). Under
`prefers-reduced-motion: reduce` it is not rendered at all: the component reads the media query and
renders nothing, rather than relying on CSS to hide a moving element.

**Rationale**: FR-021 to FR-023. Keyed remount is the simplest restart that does not stack.

## R10. Making the grain and the watermark visible

**Decision**: Visibility is a matter of three values and one structural change.

- The grain band widens: `--ground-grain-lo` and `--ground-grain-hi` move apart so the
  `check-design-tokens.mjs` floor "the grain reading as texture" (currently a ratio of 1.35 between
  them) is raised to a visible texture, about 1.6 to 1.8, tuned on screen and recorded with its
  measured value. The grain tile's `opacity` rises from 0.018 to the value that fills that band.
  `contrast.spec.ts` keeps sampling the rendered ground against the band.
- The watermark fill moves from just under `--ground-grain-hi` to a value that reads as a name on a
  close look, still well below `--text-muted`, and stays smaller than every heading (003 FR-003).
- The "on ground, worst case" contrast rows are recomputed against the new `-hi`; `--text` on even a
  much lighter ground keeps above 10:1, so they remain far from their floors.
- Structural: running text moves onto opaque regions (FR-044a). The page's content column becomes a
  region filled with `--ground` (opaque, so axe stops there), the header and footer fill with a new
  `--surface-chrome` (the canvas's `#0b1330`), and the decoration shows in the gutters beside the
  column, between regions, and under the expanded player's and hero's own backdrops not at all.

The tuning target is SC-010: visible in a 100% screenshot to someone not told it is there. The
implementing task takes a screenshot of the catalogue at 1440 px and 390 px before and after, and
keeps them in the pull request.

**As built (T047, T048)**: measured on `/books` at 1440 by 900 with the content hidden, luminance
per WCAG.

| Value                           | Before 006                | After                                     |
| ------------------------------- | ------------------------- | ----------------------------------------- |
| `--ground-grain-lo`             | `#04081a` (0.0027)        | `#03061a` (0.0022)                        |
| `--ground-grain-hi`             | `#0c1533` (0.0085)        | `#1c2958` (0.0254)                        |
| Band, -hi against -lo           | 1.11:1, ceiling 1.35      | 1.44:1, ceiling 1.5                       |
| Grain tile                      | raw noise, opacity 0.018  | centred specks, opacity 0.45              |
| Grain alone, darkest to lightest | 0.0041 to 0.0053, 1.02:1 | 0.0025 to 0.0238, 1.41:1                  |
| Grain alone, blue channel       | 34.7 ± 0.5                | 34.9 ± 5.4 (mean unchanged)               |
| Watermark                       | -hi at 90%, B 49 at most  | -hi at 65%, about R 20, G 31, B 69        |
| Gutter spread, 95th over 5th    | 1.014:1                   | 1.151:1, floor 1.08 in `contrast.spec.ts` |
| `--text` / `--text-muted` / `--focus` on -hi | 14.7 / 9.2 / 11.7 | 11.4 / 7.1 / 9.1                    |

Two departures from the plan above. The band came out at 1.44:1 rather than 1.6 to 1.8, because
that is what a plainly visible grain needs once the grain is centred; the ceiling went to 1.5, not
higher. And the grain tile changed shape, not only opacity: raw fractal noise is light on average,
so any opacity high enough to see lifted the gutters to a greyer, lighter navy than the opaque
`--ground` column beside them, which then read as a dark panel. The tile now maps the noise to
black specks below the middle and white specks above it (alpha 1 at the dark end, 0.3 at the
light end, because a light speck shows far more on a ground this dark), so the mean stays on
`--ground` and only the texture shows. Screenshots: `screenshots/us5-before-1440.png`,
`us5-after-1440.png`, `us5-after-390.png`, and the 1:1 gutter crops `us5-*-gutter-1to1.png`.

**Rationale**: Today the grain is 1.8% opaque inside a band 1.35:1 wide, which is below what a
display shows. The owner wants it seen; 003's contrast obligations are unaffected because text no
longer sits on the ground.

**Alternatives considered**: drawing the decoration over regions at low alpha (puts texture behind
text, against 003 FR-004, and makes every region translucent, which is the axe trap).

## R11. Colours the canvas uses that the site does not have

**Decision**: Add opaque tokens, each added to the lint's contrast matrix where it carries text:

| Token              | Value     | Canvas use                                      |
| ------------------ | --------- | ----------------------------------------------- |
| `--surface-chrome` | `#0b1330` | header and footer fill                          |
| `--surface-sunk`   | `#0d1534` | search field, chapter panels, sheet choices     |
| `--badge-listen`   | `#221f4a` | «Можна слухати» fill (canvas violet 18% over ground, flattened) |
| `--badge-listen-text` | `#cbb8ff` | «Можна слухати» text and «Ви зупинилися тут» |
| `--badge-soon`     | `#191f3a` | «Аудіо незабаром» fill (canvas grey 12% over ground, flattened) |
| `--track`          | `#272e48` | empty part of progress bars (white 14% flattened) |

The canvas's translucent fills are flattened over `--ground` so no surface token carries alpha (the
lint forbids it, for the axe reason). Exact values are recomputed at implementation from the canvas
rgba values and recorded with their measured ratios.

## R12. Header search without a button, and on phones

**Decision**: `HeaderSearch` keeps its form, label, rotating placeholder, suggestions and focus
behaviour; the submit button goes and a decorative magnifier sits inside the field (FR-033, FR-034).
At phone widths (the breakpoint where the header wraps, `max-width: 40em`) the field collapses behind
a «Пошук» control. That control is an `<a href="/search">`: without scripts it goes to the search
page, where the field starts revealed (FR-041); with scripts a click is intercepted, the field is
revealed in place and focused, and Escape or blur on an empty field collapses it and returns focus.
The collapsed state is CSS at that breakpoint only, so wide screens and prerendered documents never
change.

**Rationale**: 004 requires search to work with no scripts; a button that only scripts can open
would break that on phones.

**As built (US4)**: `/search` is not prerendered (results depend on the query string, and the
prerender list also feeds the sitemap), so with no scripts the search page renders an empty shell
whether it is reached by «Пошук» or by the field's own GET submission. The link still degrades to
the same destination as the form, which is all it can promise; a scriptless search page would need
`/search` prerendered, which is outside this feature.

## R13. The account avatar

**Decision**: `SessionMenu` keeps its `<nav aria-label="Обліковий запис">` landmark and its
loading-state rules. Signed in, it renders a disclosure: a `<button>` showing the first character of
the address, uppercased, with `aria-label="Обліковий запис: <address>"`, `aria-expanded`, and
`aria-controls` pointing at a panel holding the address as text and the existing «Вийти» button.
Escape and an outside click close it and return focus to the avatar. It is the disclosure pattern,
not an ARIA `menu`: two items do not justify roving focus, and a `menu` role would make screen
readers expect arrow keys.

**Rationale**: FR-035 to FR-038 and the 004 shared-device guarantee via the name.

## R14. Icons

**Decision**: One module, `frontend/src/components/icons.tsx`, holding every icon the canvas draws,
with the exact path data from [contracts/icons.md](contracts/icons.md), all `aria-hidden`,
`focusable="false"`, drawn in `currentColor` so forced colours repaint them. `Player.tsx`'s private
icon functions are replaced by imports from it. Speed stays a native `<select>` (FR-024) with the
canvas gauge icon beside it.

## R15. The book page layout and the `meta` gotcha

**Decision**: The book route keeps its loader, clientLoader and `meta({ loaderData })` signature
unchanged; only the component tree changes. New components: `BookHero`, `BookProgress`,
`BookDetailsPanel`; `ChapterList` gains per-chapter progress and «Ви зупинилися тут»; the facts
line replaces the `<dl class="book__facts">`, which moves into the details panel. «Аудіокнига» is a
decorative label in the hero per the canvas.

## R16. Development server caching

**Decision**: The quickstart restarts `pnpm dev` after stylesheet changes and checks
`/@react-router/critical.css` for a new rule before any Playwright run, per CLAUDE.md, and waits for
`/health` before warming the web server.
