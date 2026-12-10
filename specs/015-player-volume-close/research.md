# Research: Volume on Computers, and Closing the Current Book

Decisions taken while planning, each with what was rejected and why. Numbers are referenced from
plan.md, contracts/ui.md and tasks.md as R1, R2 and so on. The clarifications of 2026-12-10 in
spec.md are taken as given here.

## R1. "A computer" is a media query and a probe, and the probe can be lost mid-visit

**Decision**: the control is offered when both hold:

1. `useFinePointer()` (`frontend/src/useFinePointer.ts`, query `(hover: hover) and (pointer:
   fine)`) is true. It already subscribes to the query's `change`, so a convertible laptop folded
   into a tablet loses the control at once (spec edge case). False while prerendering; the player
   exists only after hydration, so no markup can disagree.
2. Volume writes are honoured: `probeVolume(element)` in `frontend/src/player/volume.ts` sets
   `volume = 0.5` on an element and reads it back; the result is `Math.abs(element.volume - 0.5) <=
   0.01`, and the element's volume is set back to what it was, all inside `try`/`catch` (a throw is
   "not honoured"). The provider runs it once after hydration on a fresh
   `document.createElement('audio')` that is never attached. iOS and iPadOS Safari accept the write
   and read back 1, so an iPad with a trackpad, which matches the media query, fails the probe.

After the probe, a write anywhere (R3's `applyVolume`, the fade's `stepFade`) that reads back wrong
marks volume writes as not honoured for the rest of the visit, and the control goes (FR-002). The
two booleans live in the provider's `VolumeStore` (data-model.md section 2); `offered` is their
conjunction, recomputed when either changes.

**Why**: the media query is the input capability the owner asked for (never the width), and the
same one the book cards already use. The probe is the sleep timer fade's own read-back (009 R5),
moved to the start of the visit so a control that cannot work is never drawn.

**Rejected**: user agent sniffing for iPad (Safari on iPadOS reports a desktop Mac user agent, and
it is the kind of rule that breaks silently); probing on the book's own element (it carries a fade
and a load state; a fresh element carries nothing); `navigator.maxTouchPoints` (a touch laptop with
a mouse is a computer, and the query already follows it).

## R2. The choice is a level and a mute flag; the slider at 0 is muted

**Decision**: `type VolumeChoice = { level: number; muted: boolean }`, `level` a multiple of 5 from
5 to 100, never 0. The slider shows `muted ? 0 : level`. Moving the slider to a value `v`:
`v === 0` gives `{ level, muted: true }` (the level kept), any other `v` gives `{ level: v, muted:
false }`. The speaker button flips `muted`. Because `level` is never 0, unmuting always restores an
audible level: the last level above 0, or 100 on a device that never chose one (FR-005, edge case
"slider at 0"). The gain is `muted ? 0 : level / 100`.

The button's name is the action (`muteActionName`): «Вимкнути звук» while the slider shows more
than 0, «Увімкнути звук» while it shows 0 (muted). No `aria-pressed`: the same convention as
play and pause (005 research R14, Player.tsx). Its icon follows the name: speaker with waves, or
speaker with a cross.

Pure helpers in `frontend/src/player/volume.ts` (data-model.md section 1): `sliderValue`,
`fromSlider`, `toggleMute`, `gainOf`, `muteActionName`, `percentInWords`, `percentLabel`, and the
storage pair. Unit-tested under `node --test`.

**Why**: one invariant (`level > 0`) replaces a separate "restore to" field and makes every rule of
FR-005 fall out of two functions.

**Rejected**: `HTMLMediaElement.muted` for mute (a second property to keep in step with the fade,
which reads and writes `volume`; and the fade's read-back would not see a muted element); a
`restoreTo` field (two numbers that must agree); the slider staying at the remembered level while
muted (the eye would see a level that is not heard).

## R3. Remembered per device, applied to both elements, full volume where not offered

**Decision**: `localStorage["voxlib.volume"]` holds `{"level":60,"muted":false}`. `readVolume()`
returns the default `{ level: 100, muted: false }` for anything missing, unparsable, a level that is
not a multiple of 5 from 5 to 100, or a `muted` that is not a boolean, and for storage that throws
(as `playbackRate.ts`). `writeVolume()` is called on every change and swallows a throw. Read once
after hydration with the other remembered settings.

The provider computes `chosenGain()`: `offered ? gainOf(choice) : 1`. `applyVolume()` writes it to
`audioRef.current` and `previewRef.current`, then reads the book element back; a difference over
0.01 marks writes not honoured (R1). It runs after hydration, on every change of the choice, and
whenever `offered` changes (going from offered to not writes 1, so nothing silenced is left without
a way back; FR-010, clarification 3). A volume survives `load()` (the HTML media load algorithm
resets the playback rate, not the volume), so the chapter switch's `detach()` and the preview's
`halt()` need nothing.

**Why**: per device was the owner's decision; one JSON value keeps the two halves of the choice
from disagreeing. Both elements, because a preview louder than the book is a jolt (FR-007).

**Rejected**: two keys (a level without its flag could be read alone); applying the volume inside
`PreviewPlayer.play` (it would need the value passed in, and a change while a preview plays would
not reach it; writing both elements on change covers it).

## R4. The sleep timer fades from the chosen volume and gives it back

**Decision**: three changes in `frontend/src/player/PlayerProvider.tsx`, nothing else in the timer:

- `stepFade`: `const before = fade.current?.before ?? chosenGain()` (was `audio.volume`), so the
  fade's base is the choice and not whatever the element held. On refusal it writes `before` back,
  and additionally marks writes not honoured (R1).
- `restoreVolume`: writes `chosenGain()` (was `fade.current.before`), so every end of the fade
  (stop, pause, action, extension, sign-out, close) lands exactly on the choice (SC-004).
- `setVolume(value)` and `toggleMute()` on the context: `interrupt()` first, then the new choice,
  `writeVolume`, `applyVolume`. `interrupt` already ends the timer during the fade, restores the
  volume and says «Таймер сну вимкнено.» (009 FR-022); outside the fade it does nothing (FR-013 of
  009). Because the choice is updated after `interrupt`, the new choice is what stands (FR-011).
  Each `input` event of a drag calls it; only the first can find a fade.

The comment on `stepFade` that says "the site sets the volume nowhere else" becomes "nowhere else
but `applyVolume`".

**Why**: 009 built the fade on the element's volume at the moment it began; with a chosen volume
the choice is the truth, and the element is only where it is applied.

**Rejected**: leaving `before` as read from the element (a fade that began while a drag was writing
would restore a value from mid-drag).

## R5. The control: a group, a button and a native range, in two variants

**Decision**: `frontend/src/player/VolumeControl.tsx`, `VolumeControl({ variant: 'bar' | 'view' })`,
renders nothing unless `offered`. Markup in contracts/ui.md section 1:

- `<div role="group" aria-label="Гучність">`.
- The button: `player__button volume__mute`, `aria-label` from `muteActionName`, the icon
  `VolumeIcon` or `VolumeMutedIcon` (contracts/ui.md section 4) at 22 in the bar and 24 in the view.
- `<input type="range" min="0" max="100" step="5">`, named «Рівень гучності» (not «Гучність»,
  which the group already says: a screen reader would read "Гучність, група, Гучність, повзунок"),
  `aria-valuetext` from `percentInWords` («60 відсотків»). The native range gives the arrows (5),
  Home and End (0 and 100) and Page Up and Page Down with no code (FR-004, FR-012). `onChange`
  (React's `input`) calls `setVolume`.
- Bar: a `<span className="volume__bubble" aria-hidden="true">60%</span>` after the input, shown
  only while the input has focus (`.volume__slider:focus + .volume__bubble`, `visibility`), which
  covers dragging because pressing a range focuses it. Positioned over the thumb by an inline
  `--volume-fraction`.
- View: a `<span className="volume__value" aria-hidden="true">60%</span>` after the input, always
  shown.

The percent's text is aria-hidden because the slider's value text says it; a screen reader would
otherwise read it twice.

**Why**: a native range is the most robust slider there is, and the project's position slider is
one too. The bar bubble keeps the bar quiet at rest, as the design draws it.

**Rejected**: a custom ARIA slider (more code, the same keys); a button per step (the backlog's
"slider or steps": a slider is one control for every level); showing the bar's percent always (the
bar has no room once the clock and speed are there).

## R6. Where the bar has room: from 60em

**Decision**: in `Player.tsx` the bar renders `<VolumeControl variant="bar" />` in `.player__aside`
between `<BarClock />` and `<SpeedControl variant="bar" />`, only while not expanded (as the clock
and speed). Its wrapper also carries `player__roomy-only`, hidden by
`@media (max-width: 59.99em) { .player__bar .player__roomy-only { display: none; } }`, so below 60em
it is out of the accessibility tree too (FR-008, clarification 2).

Arithmetic at the default 16 px root: the bar's fixed items are the cover (40), the transport
(44 + 48 + 44 + 2 gaps of 8 = 152) and three gaps of 12; the aside with the volume is the clock (up
to about 130 for «1:23:45 / 2:34:56», plus its 8 margin), the volume (44 + 8 + 96 = 148), the
speed pill (about 100), the toggle (44) and four gaps of 8, about 462 in all. At 960 px the titles
keep 928 − 228 − 462 = about 238 px; at 640 (40em) they would have none.

**Why**: 60em is the breakpoint the view already uses for two columns, so no new width enters the
design. The view always has the control (R7), so a window between 40em and 60em loses nothing.

**Rejected**: 40em (overflows); a narrower slider (under 6rem a 5 percent step is under 5 px, hard
to drag); dropping the clock to make room (the clock is the bar's only time).

## R7. The view's row and the dock of six

**Decision**: in the view, `<VolumeControl variant="view" />` goes after the
`.player__transport--large` div and before the `.player-dock` group, as a row of its own
(`.volume--view`: centred, `max-width: 24rem`, button, slider `flex: 1`, percent at `3.5em`
right-aligned). Tab order follows: transport (and the way back inside it), the volume button, the
slider, the dock (FR-009).

The dock gains a sixth item, last: a `DockItem` with `CloseIcon` (22), word «Закрити», name
«Закрити книжку», no `opens`, no `pressed` (contracts/ui.md section 2). Layout (clarification 1),
measured in Fixel Text at weight 600:

| Word        | 11 px | 12 px |
| ----------- | ----- | ----- |
| «Збережено» | 65.5  | 73.5  |
| «Зберегти»  | 54.3  | 60.3  |
| «До кінця»  | 50.3  | 53.3  |
| «Закрити»   | 49.1  | 52.1  |
| «Нотатка»   | 49.1  | 53.1  |

An item needs the word plus its 4 px padding. From 40em the dock is one row; at its current
`max-width: 30rem` six items are (480 − 12 − 2 − 20) / 6 = 74 px, under the 77.5 «Збережено» needs,
so `max-width` becomes `32rem` (79.7 px each). Below 40em the dock becomes rows of three:
`.dock-item { flex: 0 0 calc((100% - 2 * 2px) / 3); }` with `justify-content: center` and
`row-gap: var(--space-1)`, so six items are 3 + 3 and five (no note item, session ended) are 3 + 2,
centred, all equal. At 320 px each item is about 94 px. The save toggle's message keeps `order: 1;
flex: 1 0 100%` and stays the last line.

This also ends a defect from 011: at 320 px today's five items are 57 px and «Збережено» (65.5 at
11 px) is cut to an ellipsis once a book is saved; the 011 layout test checks only the timer's
longest word, not the saved state. The new layout test checks both.

**Why**: the arithmetic in clarification 1; three columns are the most a phone holds for the longest
word, and equal rows keep the 011 rule of equal items.

**Rejected**: one row of six with smaller words (below 11 px is not readable, and still cuts
«Збережено»); a horizontally scrolling dock (hides actions); moving «Закрити» out of the dock (the
owner chose the dock).

## R8. Closing is one provider action; clearing shares its unloading with it

**Decision**: `PlayerProvider` gains `close(): { text: string } | null` (null when nothing is
loaded). It runs, in this order, synchronously in the press:

1. Read the freshest place: when the element has the chapter's address and nothing is pending
   (`!switching.current && startOnMetadata.current === null && audio.readyState > 0`),
   `lastKnownTime.current = audio.currentTime`.
2. `const place = placeOf()`, `const wasPlaying = wantsToPlay.current`, and the chapter title.
3. `wantsToPlay.current = false`; `applySleep(TIMER_OFF)` (the timer ends, FR-015).
4. `void sync.save({ keepalive: true })`: the save leaving the page makes (queued on the device
   first, then sent; R8 of 005). It reads the snapshot now, while the book is still loaded.
5. History: `recordNow(owner => { if (wasPlaying && place) history.record.paused(owner, place);
   history.record.bookChanged() })`, then `void history.flush()`. The element's own `pause` event
   will find nothing loaded and record nothing, so the close records the pause itself, and
   `bookChanged` commits it and closes the segment.
6. The closed place (R9), when an account is known.
7. `unload()` (below).
8. The text: with an account, `ANNOUNCEMENTS.closed(title, clockTime(place.offsetSeconds))` =
   «Книжку закрито. Місце збережено: Вступ, 12:05.»; without one, `ANNOUNCEMENTS.closedUnsaved` =
   «Книжку закрито.» (clarification 4). `announce(text)` and return `{ text }`.

"With an account" is `accountRef.current !== null`. In the session-ended state the session has been
read again and the account is null, so nothing is saved, and the place queued when the session
ended (005) is what the next sign-in sends; saying "saved" would be false.

`unload()` is factored out of `clear()`: everything `clear()` does except forgetting the account's
queue and history (`sync.forget()`, `history.forget`) and silencing the live region. It bumps
`loadToken` and `noteEpoch`, stops the preview, empties every ref, `addresses.reset()`, clears the
way back and its pending sentence, `applySleep(TIMER_OFF)`, `restoreVolume()`, pauses and empties
the element (`removeAttribute('src')`, `load()`), `mediaSession.reset()`, `progress.set(0, 0)`, and
sets `{ ...IDLE, rate: rate.current }`. `clear()` becomes `unload()` plus those three, plus emptying
the closed places. Nothing is persisted about closing (FR-020): the player already starts empty on
every load.

**Why**: the provider owns every ref the close must touch; a second copy of `clear()` would drift.
Recording in the history explicitly is the one place where the element's events cannot do it,
because the book is gone before they fire.

**Rejected**: closing as `pauseAndSave()` then `clear()` (forgets the account's queue and the
history, which is signing out, not closing); awaiting the save before removing the player (a
network round trip between the press and the player going, and a press on a slow connection that
seems to do nothing).

## R9. The closed place wins over reads for the rest of the visit

**Decision**: the provider keeps `closedPlaces: Map<string, ListeningPosition>` in a ref, set at
close as `{ chapterPosition, offsetSeconds, finished, updatedAt: new Date().toISOString(), deviceId:
null }`, deleted for a book in `switchTo` when that book is loaded again, emptied by `clear()`. The
context exposes `closedPlace(slug): ListeningPosition | null`. Three readers prefer it:

- `useSavedPosition` (`frontend/src/catalogue/useSavedPosition.ts`): with a closed place it does not
  read, and returns `{ status: 'ready', position: closed, read: async () => ({ ok: true, value:
  closed }) }`. So the book page's «Продовжити: …», hero progress and chapter list show the closed
  place the moment the player goes.
- `ContinueCard` (`frontend/src/library/ContinueCard.tsx`): `position` is `closedPlace(slug) ??
  entry.position`, for its text, its progress and its press.
- `BookCard`'s badge (`frontend/src/components/BookCard.tsx`, `useBadgeAction`): `warm()` and
  `pressListen()` use the closed place instead of reading.

`deviceId: null` makes a resume from it an ordinary resume, never a continuation from another device
(012 research R10). Close renders the provider (its state goes to idle), so every reader re-renders
and sees the map.

**Why**: clarification 5. Without it the book page reads the position in the same tick the player
goes, before the save lands, and «Продовжити» resumes from the previous save; the home page's list
was read when the page opened and is older still.

**Rejected**: delaying reads until the save is delivered (still stale offline, where the save is only
queued, and the home page's list would need a refetch as well); refetching the lists on close (a
second mechanism for the same rule, and still racing the save).

## R10. Focus to the main heading, and a message that keeps clear of it

**Decision**: in `Player.tsx`, the dock item's handler `closeBook()`:

1. `returnFocus.current = null` and `focusHeading.current = false`, so the view's existing
   "give focus back to the opener" effect does nothing (FR-018 overrides 014 FR-007 for this one
   close).
2. `const outcome = player.close()`; null does nothing.
3. `focusPage.current = true` and `setNotice({ text: outcome.text, key: Date.now() })`.

`book` becomes null, the view collapses through the existing "sign-out removes the player" rule,
and an effect declared after `useInertPage` and the return-focus effect runs on `book`: when it is
null and `focusPage` is set, it clears the flag and calls `focusMainHeading()`. That helper takes
`#main h1` (the first), gives it `tabindex="-1"` if it has no `tabindex`, and focuses it; without an
`h1` it focuses `#main` (which has `tabIndex={-1}` in `root.tsx`). React runs the commit's passive
cleanups before its setups, so the page's `inert` is already lifted (the same reasoning as 014 R6).

The message: while `book` is null and a notice is set, `Player` returns `<ClosedNotice />`, a `<p
className="player-closed">` fixed at the bottom centre, opaque, with no controls, not live (the
provider's region already said it, as the bar's status lines are not live), removed after 6000 ms by
a timeout keyed on the notice, and dropped at once when a book loads again. While it is shown,
`useKeepContentAboveTheBar` runs for it (generalised from the bar's ref to any element), so the
document's scroll padding and the body's bottom padding keep any focused element and the end of the
page clear of it (WCAG 2.4.11). It fades in over 200 ms only under `prefers-reduced-motion:
no-preference`; it goes without a fade everywhere.

**Why**: the spec's focus rule, and the existing machinery (the inert ordering, the padding hook)
does the rest.

**Rejected**: focusing `«Продовжити»` on the book page (a different target on every page); a toast
with an undo («Повернути»): the spec says no controls, and returning is one press already; leaving
focus to the browser (it falls to `body` when the view goes).

## R11. Tests, and what existing specs must learn

**Decision**:

- New `frontend/tests/a11y/player-volume.spec.ts`: US1's scenarios, in a desktop context (the
  default Desktop Chrome project matches the media query), plus one context with `hasTouch: true,
  isMobile: true` (Chromium then reports `hover: none` and `pointer: coarse`) and one with an init
  script that pins `HTMLMediaElement.prototype.volume` (getter 1, setter ignored), each proving the
  control is absent in the bar and the view.
- New `frontend/tests/a11y/player-close.spec.ts`: US2's scenarios.
- `frontend/tests/a11y/player-sleep-timer.spec.ts`: two fade tests with a chosen volume, beside the
  existing fade tests, because its `page.clock` helpers live there.
- Existing specs that count or list what is in the bar and the dock (player-controls, player-layout)
  are updated where 015 changes the count: a sixth dock item, a volume slider in the bar at desktop
  widths, the phone dock in rows of three. Nothing else they assert changes.
- `frontend/tests/unit/volume.test.ts`: the pure helpers and storage.

**Why**: the suite's patterns (CLAUDE.md: `page.clock` installed before navigation, the provider's
status region selected exactly, collapse before reaching the page).

## R12. Icons

**Decision**: two stroke icons in `frontend/src/components/icons.tsx`, path data in
contracts/ui.md section 4, which is their canvas: `VolumeIcon` (Lucide "volume-2", the speaker and
two waves) and `VolumeMutedIcon` (Lucide "volume-x", the speaker and a cross). The close item reuses
`CloseIcon`. The site's settings, info and check icons are already Lucide's, so the family matches.

**Rejected**: drawing new paths by eye (icons.tsx forbids it: a path is copied from a contract).
