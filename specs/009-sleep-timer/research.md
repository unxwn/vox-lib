# Research: Sleep Timer

Phase 0 of [plan.md](plan.md). Each entry is a decision the plan rests on, with the reason and
what was rejected. The spec's five clarifications (2026-12-06) are taken as given; this file
decides how they are built.

## R1. Where the timer lives

**Decision**: In `PlayerProvider`, beside the audio element, as one object per provider. Its pure
rules (arming, counting, holding, the remaining time, the names, the fade curve) are a separate
module, `frontend/src/player/sleepTimer.ts`, with no React and no imports apart from
`timeInWords.ts`, so Node runs its unit tests directly, as it does for `timeInWords.ts` and
`skipIntervals.ts`. Nothing is written to `localStorage`, the account or the server.

**Rationale**: The provider is mounted once above the routes and survives in-site navigation
(005 FR-003), which is exactly the lifetime FR-011 and FR-014 ask for: kept across pages, gone on
reload, per tab. The provider already owns every path that pauses, advances chapters and saves,
and the timer has to act through those paths (R4), not beside them. A timer that is never stored
cannot be wrongly restored (FR-014, spec Assumptions).

**Alternatives considered**: a separate `SleepTimerProvider` above or below `PlayerProvider` (it
would need the element, the pause path and the `ended` decision, all private to the player, so it
would end up reaching into it); remembering the last choice in `localStorage` like the speed (the
spec rejects it: a remembered timer stops a book the person meant to hear through).

## R2. Counting: a deadline on a monotonic clock, run and held by the element's events

**Decision**: A timer of minutes is `{ remainingMs, since }`. `since` is the `performance.now()`
at which it last started running, or `null` while held. The remaining time is
`remainingMs - (now - since)` while running and `remainingMs` while held. Holding folds the
elapsed part into `remainingMs` and sets `since` to `null`; running sets `since` to now.

It runs on the element's `playing` event and holds on `pause`, `waiting`, `ended` and `emptied`
(the last one fires when a chapter switch detaches the element, 005's `detach`), and whenever
the player is cleared. That is "only while audio is actually playing" (FR-009): buffering, a
recovery, a grant in flight and every problem state hold it, and the playback speed plays no part.

The stop is checked, and the visible time refreshed, on two schedules, whichever comes first: a
250 ms `setInterval` that exists only while the timer is running, and every `timeupdate` of the
element.

**Rationale**:

- Arithmetic on a deadline is correct whenever it is evaluated. Counting ticks is not: a throttled
  or suspended page would lose every tick it missed and stop late by exactly the time it was
  asleep. With a deadline, a page that wakes late stops at once (spec edge case, SC-003).
- `performance.now()` is monotonic, so a change of the device's clock or time zone at night cannot
  stop playback early or late. `recordingAccess.ts` already uses it for the address deadline.
- Two schedules because the platforms throttle differently. Chrome aligns timers in a hidden page
  to once a second, but does not apply its intensive throttling to a page that has been audible in
  the last 30 seconds, which a playing page always is; so on Chrome a background stop is at most
  about a second late. On iOS Safari with the screen locked, how often page timers run is not
  documented and differs between versions; media events are the most likely thing to keep
  arriving while audio plays. Checking on `timeupdate` as well costs nothing. Whether this meets
  SC-003 on real phones is a manual pass (quickstart, manual passes); nothing can stop audio while
  the platform runs no script at all, which is why the spec bounds lateness rather than promising
  punctuality.
- 250 ms is fine enough for a smooth-sounding fade (R5) and for the visible seconds to change on
  time, and a no-op while held.

**Alternatives considered**: `Date.now()` (moves with the wall clock); counting `timeupdate` media
time (wrong at any speed other than 1×, and FR-009 counts clock time); a single `setTimeout` for
the deadline (cannot drive the fade or the visible countdown, and must be rescheduled on every
hold); `requestAnimationFrame` (never runs in a hidden page).

## R3. The clock seam

**Decision**: Every function in `sleepTimer.ts` takes `now` as an argument; nothing in it reads a
clock. The provider passes `performance.now()`. Unit tests pass numbers. Browser tests use
Playwright's `page.clock`: `install()` before the first navigation, then `runFor()` to move time.
`listening-position.spec.ts` already does exactly this for the 15-second save
("saves every 15 seconds while playing"), so the player is known to work under an installed clock.

`page.clock` fakes `performance.now`, `Date`, `setTimeout`, `setInterval` and
`requestAnimationFrame`, but not media playback: the audio still advances in real seconds. That is
what the tests want for a timer of minutes (the clock drives the stop) and why the chapter choice
is tested in real time near a chapter's end instead (R11).

**Caveat for the implementer**: moving the installed clock by 15 minutes also makes the recording
address look expired (`RecordingAddresses` compares `performance.now()` to its deadline), so a
`waiting` or `stalled` during the jump starts 005's one recovery, a fresh grant. That is correct
player behaviour, not a failure; a test must not count grant requests during the jump, and should
move the clock in steps (for example a minute at a time) rather than in one call, so a recovery
has real time to finish between steps.

**Alternatives considered**: a test-only global such as `window.__sleepTimerNow` (a production hook
for tests, and it would not move the player's other timers consistently with it); shortening the
durations in development (the five durations are the contract, FR-005, and would be untested as
shipped).

## R4. Stopping, through the player's own paths

**Decision**:

- **A timer of minutes** that reaches zero calls the provider's internal `pause()`, the same one
  the page's pause control ends in. That sets the intent to paused and pauses the element; the
  element's `pause` event then does what it does for every pause: mirrors `paused` to the Media
  Session, updates the lock screen's position, and saves the position (005 contract section 6).
  The timer switches off and announces «Таймер сну зупинив відтворення.» Nothing else is new.
- **The chapter choice** is decided in the existing `ended` handler. Where 005 auto-advances with
  `switchTo(next, true)`, the handler checks the timer first: with the chapter choice set and a
  further chapter present, it calls `switchTo(next, true, { play: false, announce: false })`
  instead, switches the timer off and announces the timer stop. `switchTo` gains that options
  argument: with `play: false` it leaves the intent paused rather than playing, and with
  `announce: false` it skips «Розділ: …». Everything else in `switchTo` stays: the new chapter is
  described to the Media Session, the prefetched address (fetched in the last 60 seconds) is used,
  and the chapter start is saved at once as the next chapter at 0 (005 section 6, "chapter
  change"). `load()` already handles an intent of paused: it applies the address, restores the
  rate and sets the status to `paused` without calling `play()`.
- **The last chapter** needs nothing new: `ended` with no further chapter finishes the book as 005
  does, and the timer is switched off there without an announcement (FR-012, FR-018).
- **A timer of minutes when the book finishes** is switched off in the same branch.

**Rationale**: FR-010 says "exactly as the pause control", and the only way to guarantee that is to
be the same code. Cueing the next chapter through `switchTo` reuses the detach, the address
lifecycle and the save rules that 005 already proved, rather than inventing a second way of
loading a chapter. Leaving the element at the end of the finished chapter was rejected (spec
clarification): `play()` on an ended element restarts that chapter from 0, and a position saved
at the end would make the book page offer the last second of the old chapter.

**Alternatives considered**: pausing the element directly from the timer (skips the intent, so the
play/pause button would still say «Пауза»); stopping at the end of the chapter by computing a
deadline from `duration - currentTime` (seeks and speed changes would make it drift; `ended` is
exact).

## R5. The fade

**Decision**: `HTMLMediaElement.volume`, set on every check (R2) during the last 10 seconds of
playing before a stop, to `gain = (remaining / 10 s)²`, clamped to 0..1. For a timer of minutes
`remaining` is the timer's remaining time; for the chapter choice it is
`(duration - currentTime) / playbackRate`, the real time left in the chapter at the current speed
(FR-019). The volume the element had when the fade began is kept; it is put back right after the
pause (FR-021) and at once when the fade is interrupted (R6). The site never sets the volume
anywhere else, so in practice it is 1.

The curve: loudness is perceived roughly logarithmically, so a linear ramp of amplitude sounds as
if nothing happens for most of the fade and then drops off at the end. The square spends more of
the ten seconds audibly quieter and reaches silence smoothly. Half way through the fade the gain is
0.25 (about 12 dB down).

**Platforms that will not fade.** On iOS and iPadOS, Safari keeps media volume under the person's
physical control: `volume` always reads 1 and setting it does nothing, without an error. The fade
detects this on its first step by reading the value back after setting it; if it did not take,
the fade is skipped for that stop and the pause happens at the same moment it would have (FR-023).
Detection happens per fade rather than once at start, because it costs nothing and a test can
simulate the restriction by overriding the property before the page loads.

**Reduced motion**: not consulted (FR-020). `prefers-reduced-motion` is about movement on screen
(WCAG 2.3.3); the fade moves nothing.

**Alternatives considered**:

- **Web Audio** (`createMediaElementSource` with a `GainNode`): rejected. The element carries no
  `crossorigin` attribute on purpose (005 research R5), so storage needs no CORS; and a media
  element source over a resource that is not CORS-same-origin outputs silence by specification. It
  would also put the audio through an `AudioContext`, which iOS suspends in the background, the one
  place this feature must keep working. It would make the fade work on iOS, which is the only gain,
  at the cost of the whole player.
- **Adding `crossorigin` and CORS on the audio bucket** to make Web Audio possible: changes 005's
  storage contract and every provider's configuration for a ten-second nicety.
- **A linear ramp**: sounds abrupt at the end, as above.
- **Lowering `playbackRate`** or other tricks: audible and wrong.

## R6. Interrupting the fade

**Decision**: The actions the provider exposes to the page are wrapped once: `toggle`, `skipBack`,
`skipForward`, `previous`, `next`, `seek`, `setRate`, `start` and `resume`. Each wrapper first asks
the timer whether a fade is in progress; if it is, the volume is restored, the timer switches off
and «Таймер сну вимкнено.» is announced; then the action runs as before. The Media Session handlers
already call these same functions (`mediaSession.handle` in `PlayerProvider`), so a lock-screen,
system media control or headphone action is covered by the same wrapper (FR-022). `unlock`,
`pauseAndSave` and `clear` are not wrapped: none of them is a person's choice about playback.
The timer's own stop and the `ended` handler call the internal functions, never the wrappers, so
the timer never interrupts itself.

Outside the fade the wrappers do nothing (FR-013): a pause holds a timer of minutes through R2's
events, not through the wrapper.

**Rationale**: One place to get right, and impossible for a new control to bypass as long as it
goes through the context, which every control does.

**Alternatives considered**: listening for `seeking`, `ratechange` and `play` on the element (it
cannot tell the person's seek from the player's own, such as restoring a position after a
recovery); interrupting on any key press or pointer event in the page (a screen reader's own
navigation keys would cancel the timer).

## R7. The control: a menu button

**Decision**: The WAI-ARIA menu button pattern, built from native buttons.

- The pill is `<button type="button" aria-haspopup="menu" aria-expanded>`, with `aria-controls`
  naming the menu while it is open. Its name is in `aria-label` (R8).
- The menu is `<ul role="menu" aria-label="Таймер сну">`, rendered directly after the pill only
  while open. Each item is `<li role="none"><button type="button" role="menuitemradio"
aria-checked tabindex="-1">`. Native buttons with a role, because the constitution forbids
  interactive `div`s and a native button already activates on Enter and Space.
- Keyboard per FR-007: Enter, Space or ArrowDown on the pill opens and focuses the checked item;
  ArrowUp opens and focuses it too (a single-select menu has one sensible starting point);
  ArrowDown and ArrowUp move with wrapping, Home and End go to the ends; Enter and Space choose;
  Escape closes and refocuses the pill; Tab closes and lets focus move on. No type-ahead: six items
  do not need it, and letter keys belong to the screen reader.
- Choosing applies, closes and refocuses the pill in one step. Re-choosing the checked time
  restarts it (FR-006), which a `menuitemradio` allows and a native `<select>` does not.
- Escape inside the menu stops propagating, exactly as `PlayerSettings` does for its dialog, so
  the player region's own Escape (which collapses the expanded view) does not see it (FR-008).
- A `pointerdown` outside the pill and the menu closes the menu without moving focus, as the
  account panel does (006 ui §3).

SC-001's keystroke count, from the pill with the timer off (focus lands on «Вимкнено»): «До кінця
розділу» is Enter, End, Enter (3); «1 година» is Enter, End, ArrowUp, Enter (4); «45 хвилин» is
Enter and three ArrowDowns and Enter (5). Every choice is five or fewer.

**Rationale**: The canvas marks the control `aria-haspopup="menu"`, and the clarification chose a
menu over the sheet: one choice, made once, often half asleep, should be one gesture to open and
one to choose, with focus back where it started. `menuitemradio` with `aria-checked` is the role a
screen reader announces as one choice among several, with its checked state, inside a menu.

006 research R13 rejected an ARIA menu for the account avatar because two items do not justify
roving focus and a menu role makes screen readers expect arrow keys. Six mutually exclusive
choices are the case the pattern exists for, and arrow keys are what this menu answers to.

**Alternatives considered**:

- **The bottom sheet with a radio group**, like «Налаштування програвача»: proven in this codebase
  and fully native, but a radio group applies on every arrow press, so arrowing from «Вимкнено» to
  «45 хвилин» arms and re-arms three timers on the way, and closing it is a separate step. The
  sheet suits two settings changed together; not one choice.
- **A native `<select>`** like the speed pill: free platform pickers, but choosing the option that
  is already selected fires no `change`, so restarting the same time (FR-006) is impossible, and
  the pill could not show «Таймер 23:41» as its face without a second, hidden name.
- **A disclosure with a plain list of buttons** (no menu role): works, but loses the checked state
  as a native concept and contradicts the canvas's `aria-haspopup="menu"`.
- **A `popover` element in the top layer**: avoids every clipping concern (R9), but positioning it
  against the pill needs CSS anchor positioning, which is not yet in every browser the audience
  uses, or script that does the same; revisit if R9's flip proves fragile.

## R8. Names, the visible countdown, and what is never announced

**Decision**:

- The visible face (FR-002) is «Таймер», «Таймер {clock}» or «Таймер: до кінця розділу». The clock
  is `clockTime(ceil(remainingMs / 1000))`, so it reads «30:00» the moment a timer is set, «0:01»
  in its last second and never «0:00» while counting, and «1:00:00» for the hour.
- The name (FR-003) is in `aria-label`, so the visible clock is not read: «Таймер сну: вимкнено»,
  «Таймер сну: ще {N} {хвилина|хвилини|хвилин}» with `N = ceil(remainingMs / 60 000)` and the noun
  form from `formFor` in `timeInWords.ts`, «Таймер сну: менше хвилини» below 60 seconds, and
  «Таймер сну: до кінця розділу». Because N changes once a minute, so does the name. «ще» keeps the
  noun in the nominative and needs no verb agreement («залишилася 1 хвилина» against «залишилося 5
  хвилин» would).
- No `role="timer"`, no `aria-live`, no `aria-atomic` on the pill or anything inside the player
  region. `player-controls.spec.ts` already asserts that the region contains none of those roles,
  and keeps doing so.
- The two new announcements go through the provider's one live region and its `announce()`, and
  are added to `ANNOUNCEMENTS`, which is the contract's list of everything the player says (005
  contract section 3, amended by this feature).

**Label in name (WCAG 2.5.3)**: the name begins with «Таймер», the visible label, in every state.
The visible clock is a value, not part of the label; a voice control user says «Таймер» in every
state and reaches the control. Making that true to axe took one change found in implementation:
its `label-content-name-mismatch` rule reads all visible text, `aria-hidden` included, so «Таймер
15:00» against «Таймер сну: ще 15 хвилин» fails it, as does «Таймер: до кінця розділу» against
«Таймер сну: до кінця розділу». The value after «Таймер» is therefore generated content
(`data-value`, `::after`), which axe does not read as text; see contracts/ui.md section 2.

**Rationale**: A name that changes every second on a focused control makes some screen readers
re-read it, which is the continuous time readout 005 FR-030 forbids. Once a minute is quiet enough
and still current when the person checks. A visible countdown in seconds is what a sighted person
glancing at the screen at night expects.

**Alternatives considered**: a visually hidden live countdown (FR-024 forbids); seconds in the name
(above); «залишилося …» (grammatical agreement varies with N).

## R9. Where the menu opens

**Decision**: The pill and the menu share a `position: relative` wrapper in the row of actions.
The menu is `position: absolute`, right-aligned to the pill, and opens **upward** (`bottom: 100%`)
by default. On opening, the component compares the space between the pill's top and the top of
the expanded view's scroller with the menu's height, and opens **downward** instead when it does
not fit above. The menu is opaque (`--surface`), so axe measures its text (CLAUDE.md, background
images and translucent regions).

**Rationale**: The row sits low in the expanded view on phones, with the bar under it, so upward is
the side with room. The scroller (`.player__scroller`) is `overflow-y: auto`; content overflowing
it below simply scrolls, but content overflowing above its top is clipped and unreachable, which is
why the flip exists. In the short-viewport layout (`max-height: 30em`), the view is in flow and the
page scrolls, so the same rule applies to the viewport instead.

**Alternatives considered**: the top layer through `popover` (R7); always opening downward (on a
phone the menu would land under the fixed bar).

## R10. Rendering cost

**Decision**: The timer is exposed like the position: a small store with `read()` and
`subscribe()` (as `ProgressStore` in `PlayerProvider`), read through a `useSleepTimer()` hook in
`usePlayer.ts` with `useSyncExternalStore`. It notifies only when what the control shows changes:
the whole second of the visible clock, the kind, or the fading flag. The context gains the store
and one action, `setSleepTimer(choice)`; `PlayerState` does not change.

**Rationale**: In `PlayerState` the countdown would re-render everything that reads the player,
the book page included, every second, which is exactly what 005 moved the position out of state to
avoid.

## R11. How each behaviour is proved

| Behaviour                                                                            | Where                                            | How                                                                                                                                                     |
| ------------------------------------------------------------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arming, running, holding, re-arming, remaining time, names, clock, fade curve        | `frontend/tests/unit/sleepTimer.test.ts`         | pure functions with numbers for `now`                                                                                                                   |
| Control, menu, keyboard, names, no announcement on choosing, axe                     | `frontend/tests/a11y/player-sleep-timer.spec.ts` | real browser, keyboard only                                                                                                                             |
| A 15-minute stop, the save, one announcement, focus unchanged (SC-002)               | same                                             | `page.clock.install()`, then `runFor` in steps; asserts `paused`, the PUT's offset against `currentTime`, the live region                               |
| Pause holds, play counts on                                                          | same                                             | `runFor` while paused leaves the name and clock unchanged                                                                                               |
| Navigation keeps it (SC-007)                                                         | same                                             | real time: ten in-site navigations, then the remaining time against the time measured by the test                                                       |
| Chapter choice (SC-004)                                                              | same                                             | real time: `playNearTheEnd` a few seconds, then: no `Розділ:` announcement, chapter 2 shown paused at 0, saved as 2 at 0                                |
| Last chapter, book finished                                                          | same                                             | the last chapter near its end; only «Книжку завершено.»                                                                                                 |
| Fade and restore (SC-005)                                                            | same                                             | under the clock, `audio.volume` falls across the last 10 s and is back to 1 after the pause                                                             |
| Interrupting the fade, from the page and from the Media Session                      | same                                             | an action during the fade, and a call of the registered `seekforward` handler as `player-media-session.spec.ts` does                                    |
| No fade where volume is fixed (FR-023)                                               | same                                             | `addInitScript` makes `HTMLMediaElement.prototype.volume` read 1 and ignore writes; the stop comes at the same moment                                   |
| Reduced motion still fades (FR-020)                                                  | same                                             | `reducedMotion: 'reduce'` and the fade assertion                                                                                                        |
| Sign-out clears it; a reload starts it off                                           | same                                             | `pressSignOut` from `session-fixture.ts`; `page.reload()`                                                                                               |
| Another book, a session ended elsewhere, nothing remembered (FR-011, FR-014, FR-015) | same                                             | `single-chapter-fixture.ts` as the other book; a grant routed to `401` as `player-recovery.spec.ts` does; `localStorage` keys before and after choosing |
| Target size, axe contrast, forced colours, increased contrast, 320 px                | `player-layout.spec.ts`                          | its per-control checks, run again with the menu open (`target-size.spec.ts` and `high-contrast.spec.ts` do not cover the player)                        |
| FR-029, 006 FR-032 amended                                                           | `player-controls.spec.ts`                        | the "later features" loop no longer lists `/таймер/` and `/сну/`                                                                                        |
| Lock screen timing (SC-003), real screen readers (SC-006)                            | `manual-verification.md`                         | manual, on real devices, deferred to the end-of-roadmap passes in `docs/BACKLOG.md`                                                                     |

No backend test: nothing on the server changes (FR-028).

## R12. Living beside feature 008

**Decision**: Feature 008 (personal library) adds «Зберегти» to the same row on a parallel branch.
Both branches start from `feature/site-redesign`. This feature places the timer after the player
settings button, so the row reads speed, settings, timer, and leaves the place after the timer to
«Зберегти». Whichever branch merges second rebases onto `main` and reconciles the files both
touch; the plan's merge section lists them and what each resolution is.

**Rationale**: The conflicts are small and predictable (one array in a spec, one block in
`Player.tsx`, one comment, adjacent icon exports, two sentences in earlier contracts), so neither
branch should wait for the other; naming them in advance keeps the second rebase mechanical.
