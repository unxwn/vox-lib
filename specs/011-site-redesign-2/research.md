# Research: Site Redesign 2 and Book Notes

Decisions taken while planning, each with what was rejected and why. Numbers are referenced from
plan.md and tasks.md as R1, R2 and so on.

## R1. The scratched texture is a generated SVG tile, not a bitmap

**Decision**: `frontend/scripts/generate-ground-texture.mjs` (run by hand, output committed)
writes `frontend/src/assets/ground-plate.svg`: a 768 by 768 tile of stroked quadratic paths
(scratches) and circles (pits and dust) and thin rects (interference lines), drawn only in two
colours, both read from the band: the cut colour and the lip colour. A seeded generator
(linear congruential, seed 20261208) makes it deterministic, so regenerating gives the same bytes.
Each element is drawn at every offset of {-768, 0, 768} on both axes where it intersects the tile,
so the tile repeats without a seam. Every scratch is two strokes: the cut, and the lip offset
(+0.5, +0.7) CSS px below-right of it, so it reads as an engraved line.

Element budget, as calibrated on the canvas (Details artboard, «Тло: залізна пластина»), in CSS
px: 34 long scratches of 100 to 450 px, width 0.5 to 0.85, opacity 0.35 to 0.8, angle -0.42 rad
± 0.15 (the dominant direction); 26 strays of 40 to 230 px at any angle; 380 short scratches of
3 to 25 px; 950 pits and specks of radius 0.3 to 1.1, 45% of them lip-coloured; 6 horizontal
lines 0.5 to 1.5 px tall at opacity 0.10 to 0.22, full width. Coordinates are rounded to one
decimal to keep the file small.

**Why**: the canvas prototype was a 565 KB PNG at 2x. An SVG of ~1400 elements is about 60 to
90 KB raw and a third of that compressed, is sharp at every device pixel ratio, and is
rasterised once per tile like any background image (FR-029). It is referenced from CSS as a URL
(an asset Vite fingerprints), not inlined, so it is cached across pages.

**Rejected**: a bitmap (WebP or AVIF at 2x is still over 120 KB for crisp hairlines); an
`feTurbulence` filter (it is noise, not scratches, and is what the owner disliked); drawing on a
`<canvas>` at runtime (scripts, a repaint on resize, nothing without scripts).

**Colours**: the cut is `--ground-grain-lo` lightened one step to `#04081c` and named
`--ground-cut`, because the rendered minimum fell 0.0003 below the band's floor on the canvas
render (compositing and rounding at the edges of antialiased strokes). The lip is
`--ground-grain-hi`. Nothing else is drawn, so no pixel can leave the band.

## R2. The stamped watermark is three text layers in the existing pattern

**Decision**: each `<text>` in `Ground.tsx`'s pattern becomes three, drawn in this order: the cut
(`--ground-cut`, at x - 1, y - 1), the lip (`--ground-grain-hi`, at x + 1, y + 1.2), the face
(new token `--watermark-face: #0a1230`, at x, y). Weight 700, size `--text-lg` stays, letter
spacing 0.28em stays. The tile grows from 420 by 200 to 460 by 220 so the heavier weight keeps its
air; the stagger and the twin at -width/2 (the reason is in the existing comment) move with it
(230 instead of 210). Still inline SVG, for the webfont reason recorded in CLAUDE.md.

**Rejected**: an SVG lighting filter (`feSpecularLighting`): heavier, and its output is not bounded
by the band; CSS `text-shadow` (SVG text ignores it in Chromium inside a pattern).

## R3. The visibility test changes from 5th/95th to 1st/99th percentile

**Decision**: `contrast.spec.ts` «the decorated ground at desktop width» measures the spread
between the 1st and the 99th luminance percentile of the gutters, and the floor becomes whatever
the new ground measures minus a margin, recorded in the test with the measurement. The band test
(min and max inside lo and hi) is unchanged.

**Why**: scratches are sparse; under 5% of gutter pixels carry a mark, so the 5th and 95th
percentiles are both the flat ground (measured on the canvas tile: 1.00:1), while the 1st and 99th
see the marks (1.07:1 without the watermark). A sparse texture is the brief; the old statistic
assumed an even one.

## R4. One sheet component for speed, timer, skip step and notes

**Decision**: `PlayerSheet` (new, `frontend/src/player/PlayerSheet.tsx`) wraps a native `<dialog>`
opened with `showModal()`, as `PlayerSettings` does today, so the focus trap, the inert background
and Escape come from the platform. Props: `title`, `opener` (the element to return focus to),
`onClose`, `children`, `initialFocus` (a ref). Placement: at widths of 40em and up the dialog is
positioned with `position: fixed` above the opener's rectangle (centred on it, clamped to the
viewport with `--space-4` margins), measured on open and on resize; below 40em it is a bottom sheet
(full width, rounded top corners, a decorative grabber). A press on the `::backdrop` closes it.
The `<dialog>` focus gotcha in CLAUDE.md applies: focus the initial element right after
`showModal()`, not with `autoFocus`.

`PlayerSettings.tsx` becomes the skip-step sheet's content, `SleepTimerControl.tsx` loses its menu
and becomes the timer sheet's content, and the speed select becomes `SpeedSheet`. The existing
behaviours of each (storage, defaults, timer logic in `sleepTimer.ts`, announcements) are kept.

**Rejected**: a popover (`popover` attribute): no inert background on phones, which a bottom sheet
needs; three separate components: the owner's complaint is exactly that they differ.

## R5. Choices are native radio inputs styled as chips

**Decision**: every choice group is a `<fieldset>` with a `<legend>` (visible, or visually hidden
when the sheet title already says it) and native `<input type="radio">` inside `<label>`s drawn
as chips. Native arrow keys move and check. Changing a radio applies the value at once (speed and
skip step are live; the timer is rescheduled). The speed and timer sheets close on a pointer
activation of a chip or on Enter; arrows and Space only change the value. The skip-step sheet
closes only by its close control, Escape or the backdrop.

**Why**: native radios give the platform's announcements («1,25×, перемикач, 4 з 7, вибрано»)
with no ARIA to get wrong, and arrowing through speeds is a useful live preview.

**Rejected**: the 009 `menuitemradio` menu (it is the thing being replaced); buttons with
`role="radio"` (re-implements what the input does).

## R6. The dock

**Decision**: `.player__actions` becomes `.player-dock`: a CSS grid of equal columns
(`grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr)`), an opaque `--surface-sunk` fill, a
`--border-structural` border, radius 22px. Each item is a native `<button>` 62px tall with the icon
(22px) above a 12px semibold label, `padding-inline: 2px`, `min-width: 0`, no wrapping, at most
480px wide in total on wide screens and the full width less `--space-2` on each side on phones.
The «on» state (speed ≠ 1×, timer running, saved, a sheet open) uses `--badge-listen` fill and
`--badge-listen-text` text, and its icon or word changes too (FR-003). The save item is
`SaveToggle` with a new `variant="dock"`. The note item exists only with US2.

Labels: Speed shows the rate («1,25×»), the timer shows «Таймер» or the remaining minutes and
seconds («23:41», updated each second only while visible; the accessible name keeps its
minute-level wording from 009), Save shows «Зберегти»/«Збережено», Skip step shows «Перемотка».

## R7. Phone navigation is a modal drawer; without scripts the menu is a link

**Decision**: below 40em `SiteHeader` renders the wordmark, the search toggle and a «Меню» control.
Before hydration and without scripts the control is `<a href="#site-map">Меню</a>`, pointing at the
footer, whose links gain «Каталог», «Автори» and «Моя бібліотека» so every destination stays
reachable (FR-025). After hydration it is a `<button aria-haspopup="dialog" aria-expanded>` that
opens `NavDrawer`: a `<dialog>` with `showModal()`, slid in from the inline end (320px, at most
85vw), a close button, the lists of links from FR-023 and the account block. Links close the
drawer and navigate. `matchMedia('(min-width: 40em)')` closing the drawer covers the widening
edge case. The nav links and the session menu are hidden from the phone header by CSS (not
removed), so the desktop and phone headers are one component.

The phone search field opens on its own line below the header row, as `HeaderSearch` already does
when `data-revealed` is set.

**Rejected**: a `<details>` disclosure (no focus trap or inert page); a full-screen route (loses
the page underneath and the back button's meaning).

## R8. «Моя бібліотека» in the desktop navigation, last

**Decision**: `SiteHeader` reads the session (the same context `SessionMenu` uses) and renders a
fourth `NavLink to="/library"` after «Про проєкт» when signed in. Being last, its arrival after
hydration moves nothing (spec clarification). The avatar panel keeps its own link.

## R9. Cover label sits over the cover, after the meta line in reading order

**Decision**: in `BookCard`, the availability text moves out of `.book-card__meta` into a
`<p className="book-card__availability">` placed after the meta in the DOM and positioned
absolutely over the cover's top-left corner (`top` and `left` of `--space-2` from the cover's
corner). So a screen reader reads title, authors, running time, availability, once each, and every
card's label lands on the same spot. Fills are opaque tokens: listen uses `--action` with
`--on-action` text (5.34:1) and a play glyph; soon uses `--badge-soon` with `--text-muted` and a
clock glyph, plus a `--border-structural` border. Font `--text-xs`, weight 600, height 24px,
radius 12px, a small shadow (`--shadow-raised`). The cover's no-image placeholder keeps the same
geometry, so the label stays put.

## R10. Scrollbars

**Decision**: in `base.css`, `html` and every scrolling panel class (player scroller, chapter list,
drawer, sheets) get `scrollbar-width: thin; scrollbar-color: var(--scroll-thumb) transparent`,
plus `::-webkit-scrollbar` rules (12px, thumb radius 6px with a 3px transparent border, hover to
`--border-control`) for Safari. New token `--scroll-thumb: #5b6aa8`, which measures above 3:1
against `--ground` and `--surface`; `check-design-tokens.mjs` gets the pair.

## R11. Notes on the server

**Decision**: a new vertical slice following 008's shape.

- `VoxLib.Model/Notes/`: `BookNote` (Id, AccountId, BookId, ChapterId, Offset, Text, CreatedAt,
  UpdatedAt) with a factory that trims and validates the text (1 to 2000 characters after trim);
  `INoteStore` (ListAsync(account, book), FindAsync(account, id), CountAsync(account, book),
  AddAsync, UpdateTextAsync, RemoveAsync); `NoteLimits` (MaxLength 2000, MaxPerBook 500).
- `VoxLib.Orchestrator/Notes/BookNotes`: resolves the book by slug (listed books only) and the
  chapter by its position, enforces the limits, and returns outcomes (`Created`, `NotSignedIn`,
  `NoSuchBook`, `NoSuchChapter`, `Invalid`, `LimitReached`; `Updated`, `NotFound`; `Removed`).
  Domain logic lives here, not in the handlers (Constitution II).
- `VoxLib.Dal/Notes/`: `BookNoteDao`, `BookNoteStore`, configuration in `VoxLibDbContext`:
  table `book_notes`, key `id` (uuid generated by the application), `account_id` FK to accounts
  ON DELETE CASCADE, `book_id` FK to books ON DELETE CASCADE, `chapter_id` FK to chapters ON DELETE
  CASCADE, `offset_seconds` integer ≥ 0, `text` varchar(2000), `created_at`, `updated_at`; index
  `(account_id, book_id)`. Migration `BookNotes` via `dotnet ef migrations add BookNotes --project
  backend/src/VoxLib.Dal`.
- `VoxLib.Api/Notes/`: `NotesEndpoints` under `/api/account/notes/{bookSlug}`, with
  `RequireAuthorization(AccountDefaults.SignedInPolicy)` and `NoStoreFilter` on the group,
  `AntiforgeryGuard` on writes, outside the account rate limit like the library (the browser suite
  shares one address). Contracts in `Notes/Contracts/Requests` and `Responses`. The account
  always comes from the session, never from the request (008's rule); a note id belonging to
  another account answers 404, the same as an id that does not exist.

Ordering is done by the store: chapter position, then offset, then created_at.

## R12. Notes on the client

**Decision**:

- `frontend/src/api/notes.ts`: `listNotes(slug)`, `createNote(slug, body)`, `updateNote(slug, id,
  text)`, `deleteNote(slug, id)`, all writes through `send` in `api/account.ts` (antiforgery retry,
  CLAUDE.md). Types from the regenerated `schema.d.ts` (`pnpm gen:api-types` with the API running).
- `frontend/src/notes/NotesProvider.tsx`: a per-slug cache shared by the player tab and the book
  page, so a note saved in the player appears on the page behind it. It takes the account as an
  argument to its reads, for the effect-order gotcha in CLAUDE.md (as `SavedBooksProvider` does).
  Mounted next to `SavedBooksProvider`.
- `frontend/src/notes/NoteSheet.tsx` (the composer, a `PlayerSheet`), `NoteList.tsx` (list, edit
  in place, delete with confirm, play from), `NotesTab.tsx` (the player panel's tab content and
  empty state), `BookNotes.tsx` (the book page section).
- The player's chapter panel gains a tablist («Розділи», «Нотатки N») with the APG tabs pattern
  (arrow keys between tabs, the panel labelled by its tab). Signed out there is no tab bar.
- Pausing for the composer: `PlayerProvider` gains `pauseForNote()` returning a token and
  `resumeAfterNote(token)`, which resumes only if the token's "was playing" is true and no other
  pause (user, timer, end, problem) happened since. The moment is the provider's current chapter
  position and elapsed seconds, floored.
- Playing from a note: `player.start(book, { chapterPosition, offsetSeconds })`, the existing
  start path.
- Announcements go through the existing polite status region.

## R13. Speeds

**Decision**: `PLAYBACK_RATES` becomes 0.5 to 2 in steps of 0.25 (7 values).
`readPlaybackRate()` returns 2 for a stored value above 2 that was once on offer, and 1 for
anything else unknown, as today. A unit test in `tests/unit` covers both.
