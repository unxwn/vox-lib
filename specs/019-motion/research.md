# Research: Motion

Decisions taken while planning, each with what was rejected and why. Numbers are referenced from
plan.md, data-model.md, contracts/motion.md and tasks.md as R1, R2 and so on. The clarifications of
2026-12-10 in spec.md are taken as given here. Versions were read from the installed packages:
React and React DOM 19.3.1, React Router 8.5.3, Playwright 1.65.2.

## R1. No animation library: CSS, with the platform's own exit tools

**Decision**: every motion is a CSS transition or a CSS keyframe animation. Entrances use
`@starting-style`; exits of elements that leave the top layer or `display: none` use
`transition-behavior: allow-discrete` on `display` and `overlay`. Script touches motion in exactly
three ways: it reads whether motion is allowed (R3), it waits for an element's running animations
to finish before unmounting it (R4), and it restarts one CSS animation (the arrival's light, R11).
The page cross-fade is the View Transitions API, started by React (R12).

**Why**: the owner rejected a library (bundle size, and it does not do route transitions). CSS
runs off the main thread where it can, needs no per-frame script, and turns off in one place (R2).

**Rejected**: Motion / framer-motion (owner's decision); the Web Animations API for every motion
(keyframes in script cannot be switched off by a media query and would have to read tokens from
computed style).

## R2. One motion set in `tokens.css`, and one switch that turns it all off

**Decision**: `frontend/src/styles/tokens.css` gains a "Motion" block of durations, easings and
distances (data-model.md section 1). Directly after it, one rule sets every duration to `0s` under

```css
@media (prefers-reduced-motion: reduce), (forced-colors: active), (prefers-contrast: more)
```

so every transition and animation that takes its duration from the set becomes instant, and a
`@starting-style` or allow-discrete exit with a zero duration is simply the end state. Stylesheets
outside `tokens.css` never repeat that test for timing; they repeat it only where motion-off needs
a different look (the arrival's still mark, R11; the short viewport is a separate query, R6).

`frontend/scripts/check-design-tokens.mjs` gains a seventh check: outside `tokens.css`, a
`transition`, `transition-duration`, `transition-delay`, `transition-timing-function`,
`animation`, `animation-duration`, `animation-delay` or `animation-timing-function` declaration
may not contain a time literal (`\d+(\.\d+)?m?s\b`) or a timing function (`ease`, `ease-in`,
`ease-out`, `ease-in-out`, `linear`, `cubic-bezier(`, `steps(`). The existing raw values
(`book-card` 150ms, `book-card-bars` 900ms with delays of -300ms and -600ms, `continue__button`,
`pill-link`, `nav-drawer-in` 180ms, `player-closed-in` 200ms, `skip-confirm` 600ms) move to tokens
in the same change; the bars' delays become `calc(var(--duration-pulse) / -3)` and
`calc(var(--duration-pulse) / -1.5)`.

**Why**: FR-007 asks for one named set and FR-001 for one rule that turns motion off; a check that
fails the build is the only way "nothing uses a value of its own" stays true (SC-007). Forced
colours and more contrast are included because Principle I's condition 3 names all three for
decoration (clarification 1). Zero durations rather than removing the declarations, because a
zero-duration `allow-discrete` exit still ends in the right state and needs no second set of rules.

**Rejected**: wrapping each rule in `@media (prefers-reduced-motion: no-preference)` as the five
existing rules do (three conditions, dozens of places, and the first one forgotten is a bug); a
`*` rule with `transition: none !important` under the query (it would also kill transitions the
query must not touch, and `!important` in a token file is a trap).

## R3. Script asks one question: is motion allowed

**Decision**: new `frontend/src/motion/motion.ts` exports `MOTION_OFF_QUERY` (the query of R2),
`motionAllowed()` (false on the server and where `matchMedia` is missing) and `useMotionAllowed()`
(a `useSyncExternalStore` hook following the query live, server snapshot `false`, which is
`SkipButton`'s `useReducedMotion` widened to the three conditions and moved here). It also exports
`topLayerExitSupported()`, true when `CSS.supports('overlay', 'auto')` (R5). `SkipButton.tsx` uses
the hook; `HeaderSearch.tsx` keeps its own reduced-motion test (it is not this feature's motion).

**Why**: the skip confirmation (R9), the leaving hook (R4) and the arrival (R11) all need the same
answer, and it must agree with the CSS switch exactly, or script would wait for an animation the
CSS no longer runs.

## R4. A leaving element stays mounted until its own animations finish

**Decision**: new `frontend/src/motion/presence.ts(x)` with:

- `usePresence(open: boolean, element: RefObject<HTMLElement | null>)` returning
  `{ present: boolean, leaving: boolean }`. `present` is true while open and while leaving. When
  `open` turns false: if motion is not allowed (R3), `present` turns false in the same render, with
  no timer (so it works under Playwright's fake clock); otherwise `leaving` turns true, and after
  that commit the hook waits for every animation whose effect targets the element itself or one of
  its pseudo-elements (`element.getAnimations({ subtree: true })` filtered by
  `effect.target === element`, which includes `::backdrop`) to settle, then sets `present` false.
  With no such animation it unmounts at once. A fallback timer of 600 ms (longer than any exit
  token) unmounts it if a `finished` promise never settles (a background tab may not run them).
  `open` turning true while leaving cancels the wait (a generation counter, so a late settlement
  is ignored) and the CSS transition reverses from where it is (FR-008).
- `<Leaving open={open}>{children}</Leaving>`: renders its children while `present`, and gives
  them `{ leaving, exitRef }` through a context read by `useLeaving()`. The component that draws the
  element (a `PlayerSheet`, the `NavDrawer`) attaches `exitRef` and reacts to `leaving`. Outside a
  `<Leaving>`, `useLeaving()` returns `{ leaving: false, exitRef: noop }`, so a sheet rendered the
  old way still works (a safety net while callers move over).

While leaving, the drawing component sets `inert` on the element and `data-leaving` on it.
`inert` takes it out of hit testing (a press reaches what is beneath, FR-003), the tab order and
the accessibility tree; `data-leaving` is what the CSS keys the exit state on.

**Why**: the sheets, the drawer and the full player's view are rendered only while open (011,
014), so nothing in them is reached or counted while shut; an exit needs them for a moment longer,
and only that. Waiting on the element's own `Animation.finished` covers transitions and keyframes,
any number of properties, and an exit whose duration is zero, with one mechanism.

**Rejected**: `transitionend` and `animationend` events (one per property, none when cancelled or
when nothing transitions, so a missed one leaves an element mounted forever); keeping the dialogs
mounted and toggling `open` (component state would survive between openings, against 011's "a new
sheet each time", and every sheet would be in the document at load); cloning the closed element
into a ghost (a second copy of the content in the accessibility tree and in axe's view, with no
React behind it); a fixed timeout matched to the tokens (two sources of truth).

## R5. A sheet closes at once and only its picture leaves

**Decision**: when `leaving` turns true, `PlayerSheet` (and `NavDrawer`) in one effect: call
`dialog.close()`, set `inert`, and give focus back to the opener (the code that today runs in the
unmount cleanup moves into a `giveBack()` called here, guarded so the unmount cleanup does not run
it twice; the opener is still read at that moment, as the 016 gotcha requires). `close()` ends the
dialog's modality at once, so the page is reachable at the moment of closing (FR-017). The CSS
keeps the closed dialog painted in the top layer for the exit:

```css
.sheet {
  transition-property: translate, opacity, display, overlay;
  transition-duration: var(--duration-sheet-exit);
  transition-timing-function: var(--ease-exit);
  transition-behavior: allow-discrete;
}
```

with the open state and `@starting-style` as contracts/motion.md gives them, and the same for
`::backdrop`'s `background-color`. Where `topLayerExitSupported()` is false (Safari and Firefox at
the time of writing do not transition `overlay`), the closed dialog would drop out of the top layer
and be painted under the page for its exit, so there the hook is told not to wait: `PlayerSheet`
passes no `exitRef`, the element has no animations to wait for, and it unmounts at once. The
entrance still runs there (`@starting-style` is supported).

Reopened during its exit (the opener pressed again before the exit ends, FR-008), the sheet is the
same mounted instance with `leaving` false again: it calls `showModal()` again, clears `inert` and
`data-leaving` and focuses as on open; because the dialog is still displayed, `@starting-style`
does not apply and the transition turns back from where it is.

**Why**: closing first and animating a picture of what was there is the only order that keeps
FR-002, FR-003 and FR-017: focus, modality and the accessibility tree change at the press; the
motion is decoration over an element that is already gone in every sense but paint.

**Rejected**: closing after the exit (the page would stay inert and focus trapped for a quarter of
a second, exactly what the owner ruled out).

## R6. The full player's view leaves under the bar

**Decision**: in `Player.tsx` (as 018 leaves it), `usePresence(expanded, view)` decides whether
the view's content is rendered; everything that today keys on `expanded` keeps keying on it: the
page's `inert` (`useInertPage(expanded && !short)`), the heading focus on open, the return focus
on close, `aria-expanded`, Escape. So the collapse lifts `inert` and moves focus at the press, and
only the picture of the view is still there. While leaving the view carries `inert` and
`data-leaving`. CSS: the view moves on `translate` from `0 100%` (off the bottom edge) to `0 0`
on `--duration-view` with `--ease-enter`, entering by `@starting-style`, and leaves back to `0 100%`
on `--duration-view-exit` with `--ease-exit`. The bar (shown again by 018's state as soon as
`expanded` is false) is stacked above the leaving view and enters by `@starting-style` from
`opacity: 0; translate: 0 var(--rise-small)` on `--duration-panel` (clarification 2, FR-013). In
the short viewport (`max-height: 30em`), where the view is in flow, the view has no transition, so
`usePresence` finds no animation and unmounts at once (FR-014).

Closing the book and signing out make `state.book` null and the player returns early, so the view
goes at once (clarification 5); nothing here changes that path.

**Why**: the focus and `inert` effects already run at the right moment, keyed on `expanded`;
keying only the rendering on `present` adds the exit without moving any of them. Stacking the bar
above the leaving view is what keeps a focused bar control visible (FR-005).

**Rejected**: animating the whole `.player` region (it holds the bar, which must not move with the
view); a `height` or `clip-path` reveal (layout work every frame, and a moving clip over text).

## R7. The avatar panel needs no presence

**Decision**: `SessionMenu.tsx` keeps the panel mounted with `hidden={!open}` and adds
`inert={!open}`. CSS keeps `[hidden]` as `display: none` and transitions `opacity`, `translate`
and `display` (allow-discrete) on `--duration-panel` in and `--duration-panel-exit` out, with
`@starting-style` for the entrance. `inert` with `hidden` means the panel leaves the accessibility
tree and hit testing at the press even while it is still painted.

**Why**: the panel never unmounts, so the platform's discrete `display` transition is the whole
exit; no hook is needed. `display` transitions are supported in Chromium, Safari and Firefox; the
`overlay` property is not involved because the panel is not in the top layer.

## R8. The closing message leaves when nothing holds it

**Decision**: `Player.tsx` keeps the notice it last showed while `usePresence(notice !== null,
noticeRef)` reports it leaving, renders it `inert` with `data-leaving`, and CSS sinks it by
`--rise-small` and fades it on `--duration-panel-exit`; the entrance is today's
`player-closed-in`, moved to tokens (`--duration-panel`, `--ease-enter`). 018 holds the message
while the pointer or focus is on it; the exit starts only when 018 clears the notice, so nothing
holding it can be in it when it leaves. When listening resumes (018's «Продовжити слухати», or any
start), the bar branch renders instead and the notice goes at once (FR-025).

## R9. The skip confirmation: one second, a sum, one at a time

**Decision**: `SkipButton.tsx` keeps one confirmation per button, keyed on a press counter (a new
key restarts the animation, never stacks a second). It also keeps the run's `total`: a press while
the confirmation is showing adds the interval, a press after it has gone starts from the interval
(clarification 3). The text is `+${total}` or `−${total}` (U+2212). The keyframes, on
`--duration-confirm` (1000 ms) with `--ease-enter`:

```css
@keyframes skip-confirm {
  0%   { opacity: 1; transform: translateY(-50%); }
  40%  { opacity: 1; }
  100% { opacity: 0; transform: translateY(calc(-50% - var(--rise-confirm))); }
}
```

`--rise-confirm` is `1.5em` (FR-021: about 1.5 lines; today 0.75rem). Not rendered where motion is
not allowed, through `useMotionAllowed()` (R3).

**Why**: 600 ms with an immediate fade gave about 0.2 s of readable text; holding full opacity for
0.4 s and fading over the last 0.6 s gives a number that can be read, and the sum makes repeated
presses meaningful.

## R10. Controls: one low-specificity rule, and a press only on compact buttons

**Decision**: `base.css` gains one rule:

```css
:where(button, a, summary, label.chip, [role='tab']) {
  transition-property: color, background-color, border-color, box-shadow, filter, scale;
  transition-duration: var(--duration-state);
  transition-timing-function: var(--ease-state);
}
```

`:where()` gives it zero specificity, so every component rule that already sets `transition`
(the book card, the continue button, the pill link) wins for its own element. `outline` is
deliberately absent: the focus ring appears at once (FR-024). The chip's face and the chapter
rows (`li`, not buttons) and the history entry get the same properties in their own rules. A press
gives `scale: var(--press-scale)` (0.97) on `:active` to the compact buttons only:
`.player__button`, `.sheet__button`, `.dock-item`, `.chip__face`, `.history-entry__play`,
`.way-back`, `.continue__button`, `.session-menu__panel button`; not on rows, links, cards or the
slider, where scaling a wide box moves its edges further than a press. `scale` is the independent
property, so it never overwrites a `transform` a component already uses.

**Why**: the owner asked for every state change to be smooth; a rule keyed on the elements rather
than on today's class list covers the next button too. The press stays small and on targets the
size of a fingertip, so the target never leaves the pointer (Edge Cases).

**Rejected**: transitioning `all` (it would animate `outline`, `width` and anything else a state
changes); a press on every button (the full-width chapter buttons would visibly shrink).

## R11. The history entry and the arrival's light

**Decision, hover**: `.history-entry:hover:not(:has(.history-entry__play:hover))` takes
`--surface-raised` (the selected tab's and the playing chapter's fill) and `--border-control` as
its edge, with the background and edge transitioning on `--duration-state`; the underline rule is
removed; `.history-entry` gets `cursor: pointer` so the gaps between the link's stretched box and
the edge also show the hand. `--heading`, `--text` and `--text-muted` on `--surface-raised` are
already constrained pairs; «Слухати звідси»'s `--border-control` on `--surface-raised` too.

**Decision, light**: a new token `--arrival-light`, a fill lighter than `--surface-raised` chosen
so that `--text`, `--text-muted`, `--heading` and `--badge-listen-text` on it are at least 4.5:1
and `--link` on it at least 3:1 (all five added to the contrast matrix and to
`specs/003-visual-identity/data-model.md` in prose). The keyframes animate the row's own
`background-color` and an inset bar drawn as `box-shadow: inset 4px 0 0 var(--link)`; they give
no `from` or `to` values, so the row starts from and returns to its own look, whatever it is
(playing, stopped, plain):

```css
@keyframes chapter-arrival {
  9%, 55% { background-color: var(--arrival-light); box-shadow: inset 4px 0 0 var(--link); }
}
```

on `--duration-arrival` (3300 ms: 0.3 s in, 1.5 s hold, 1.5 s out) with `--ease-state`. The
animation is declared on `.chapters__item--arrived` with `animation-play-state: paused`, so it does
not start when the class is drawn (on hydration, for an address opened directly) but only when
`useChapterArrival` plays it. 016's still bar (`border-inline-start: 4px solid var(--link)` and its
padding correction) moves inside the motion-off query, so it is drawn exactly where nothing fades
(clarification 4, FR-020); its forced-colours colour stays.

**Decision, glide**: React Router's `ScrollRestoration` scrolls a hash target into view itself,
instantly, in a layout effect, before `useChapterArrival` runs; `preventScrollReset` does not stop
it (read in `react-router/dist/development/lib/dom/lib.js`, `useScrollRestoration`). So the entry's
click handler in `HistoryList.tsx`, when motion is allowed, sets
`document.documentElement.style.scrollBehavior = 'smooth'` just before the navigation, which makes
the router's own `scrollIntoView()` glide. `useChapterArrival` then focuses the row with
`preventScroll`, calls `scrollIntoView({ block: 'center', behavior })` with `behavior` `'smooth'`
when motion is allowed and `'auto'` otherwise (the later call takes over the glide), clears the
inline `scrollBehavior`, and waits for the end of the scroll (`scrollend` on `window`, or 1000 ms,
or at once when the row was already centred) before restarting the light: every `CSSAnimation`
on the row named `chapter-arrival` gets `currentTime = 0` and `play()`. A repeat arrival at the
same address plays it again (FR-020).

**Why**: the light should be seen, so it starts when the row has stopped moving; it needs no
colour of its own in forced colours because motion is off there and the still mark is drawn. Only
the inline style is touched for the glide, and only for one navigation, so ordinary page changes
still start at the top at once (the spec's assumption) and 016's assertion that the document's
`scroll-behavior` is not `smooth` after an arrival still holds.

**Rejected**: a global `scroll-behavior: smooth` (every new page would glide back to the top);
starting the light on the class (it would play on a direct load and finish during the glide);
animating `border-inline-start-width` (it moves the row's content).

## R12. The page cross-fade is React's `<ViewTransition>`

**Decision**: in `root.tsx`, the page column inside `<main>` is wrapped in React's
`<ViewTransition name="page" update={...}>`. React Router 8.5 marks its own `viewTransition`
props and options deprecated in favour of exactly this ("Wrap the outlet in a persistent
`<ViewTransition>` boundary", `react-router/docs/how-to/view-transitions.md`), and it already runs
every navigation in `startTransition`, which is what activates the boundary. So no link changes.
React sets the document's own `view-transition-name` to `none` for the transition
(react-dom 19.3.1), so only the page column is captured; the banner, the footer and the player stay
live and are never faded (FR-026), and the full player's slide on an address change is drawn live.

- `update` is `'page'` when the pathname differs from the one on screen and `'none'` otherwise, so
  a hash-only or search-only navigation and a revalidation do not cross-fade (FR-027). The
  pathname on screen is a ref set in a layout effect and read during render; reading a ref in
  render is otherwise avoided in this codebase, and the comment says why it is safe here (the ref
  changes only at commit, so every render before a commit computes the same class).
- CSS in `base.css`: `::view-transition-group(page)` has `animation: none` (no size or position
  morph between pages of different height); `::view-transition-old(page)` and
  `::view-transition-new(page)` take `animation-duration: var(--duration-page)` and
  `animation-timing-function: var(--ease-state)`. The pseudo-elements inherit the tokens from
  `:root`, so R2's switch makes the fade instant.
- Prerendered and directly opened pages: hydration is not a transition, so nothing fades on load.
- Back and Forward: React skips view transitions for synchronous `popstate` updates; they change at
  once (accepted in the spec).

**Risk and gate**: React holds the new page back while fonts load or visible images in it decode,
up to 500 ms (`SUSPENSEY_FONT_AND_IMAGE_TIMEOUT` in react-dom 19.3.1). Covers on the catalogue and
the book page are such images. FR-028 allows 50 ms. The task that builds this story measures the
time from the click to the new page's focused heading, with and without the boundary, on a cold
cache, at the catalogue and a book page; if the median difference is over 50 ms the boundary is
removed and US6 is recorded as not shipped (clarifications: "dropped rather than shipped"). While
the fade runs (200 ms), a press lands on the live page under the transition's pseudo-elements;
the motion spec proves a press right after a navigation reaches its target.

**Rejected**: React Router's deprecated `viewTransition` on every link (59 links in 28 files, each
a place to forget, and its own docs say enabling both "can interrupt animations"); cross-document
view transitions (`@view-transition { navigation: auto }`, which do nothing for in-app routing);
keying the boundary by pathname (remounts every route on a parameter change).

## R13. The browser suite runs without motion; one spec runs with it

**Decision**: `frontend/playwright.config.ts` sets `reducedMotion: 'reduce'` in `use`, so every
existing spec sees the site with R2's switch on: every change is instant, axe never measures a
half-faded element, no spec waits for an exit, and the fake clock (`page.clock`) cannot stall a
leaving element (R4's motion-off path uses no timer). Specs that exist to prove motion is on today
opt back in with `test.use({ reducedMotion: 'no-preference' })` or `page.emulateMedia` on the test
that needs it: `player-settings.spec.ts` (the skip confirmations), `player-close.spec.ts` ("appears
without motion when motion is reduced", which first proves the entrance runs), `history-link.spec.ts`
("calm: nothing animates", which is rewritten, R11). A grep for `skip__confirm`, `getAnimations`,
`animationName` and `emulateMedia({ reducedMotion` finds every such place.

A new `frontend/tests/a11y/motion.spec.ts` runs with `reducedMotion: 'no-preference'`, each
story's describe in serial mode (`test.describe.configure({ mode: 'serial' })`), so a heavy
parallel run does not run many of its animations at once. It never uses `page.clock`. For each
surface it proves: an animation is running on the element straight after the press (its
`getAnimations()` is not empty), the state right after the press is already final for focus,
`inert`, `aria-expanded` and the accessibility tree, and after `Promise.all(...finished)` the
element is gone (or in place) with nothing left inert. A second describe runs the same presses with
`reducedMotion: 'reduce'`, `forcedColors: 'active'` and `contrast: 'more'` and asserts zero running
animations (SC-002).

**Why**: the owner made suite stability a condition; the suite is large and already flaky under
parallel load (CLAUDE.md), and contrast measured mid-fade would be meaningless. The dedicated spec
proves the motion itself and is small enough to run on its own.

## R14. Building on 018

018 (player redesign) is merged before this feature starts. By then these files will have changed
under it: `frontend/src/player/Player.tsx` (the bar and the full player as separate elements
toggled by state, the bar hidden while expanded, «Згорнути» at the top left of the view),
`frontend/src/styles/player.css` (the one-screen view, the dock's reset badges),
`frontend/src/player/PlayerSheet.tsx` (a sheet opened by pointer focuses its heading),
`frontend/src/player/DockItem.tsx`, `SpeedSheet.tsx`, `SleepTimerControl.tsx` (the badges), and the
closing message (held by pointer or focus, with «Продовжити слухати»). Class names in this plan
(`.player__view`, `.player__bar`, `.player-closed`, `.sheet`) are today's; the implementer re-reads
those files after 018 lands and applies each decision to the element that plays the same role.
The decisions do not depend on 018's names: R4 and R6 need only "the view is rendered from a
boolean", which 018 keeps.

## R15. Decided against, for the record

- A global smooth scroll (R11).
- Animating reported values: the position slider, the progress bars, the times, the volume bubble.
- A shared-element transition of the cover from a card to the book page (out of scope).
- A site setting to turn motion off (the device's preference does it).
- `will-change` hints: none, because every animated property is `opacity`, `translate`, `scale` or
  a colour, which the browser already promotes when it needs to.
