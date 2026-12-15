# Research: Account Pages and Small Windows

Decisions for `specs/021-account-pages/spec.md`. Paths are relative to the repository root. Line
numbers are those of `feature/motion` at `76a3ddd` (018 with the owner's round 2, and 019,
implemented) on 2026-12-11; they were first read at `ba0b6e3`, before round 2 went under 019, and
are the same there except in the 29 frontend files round 2 changed, where they were checked again.
020 lands before this feature and may move some of them, so a task names the element as well as
the line.

## R1. One card, one outcome, one state: three shared shapes

**Decision**: three components carry every screen this feature touches.

- `AccountScreen` (`frontend/src/account/AccountScreen.tsx`): the card for sign-in, registration,
  check mail, confirmation, forgot and new password (FR-001). Props: `heading`, `headingRef`,
  `intro`, `children` (the form), `after` (the ways onward, drawn below a rule), `aside` (the
  registration benefits, FR-014). Width `--account-card` (28rem) centred in the column; the aside
  sits beside it at 64em and wider, under it below.
- `Outcome` (`frontend/src/account/Outcome.tsx`): a screen's result (FR-002). Props: `mark`
  (`success | mail | info | problem | working`, the last a still progress arc for the confirmation's
  `working` phase), `heading`, `headingRef`, `children`, `primary` (one link or
  button), `secondary` (links). Used by the account screens and by the feedback sent state.
- `StatePanel` (`frontend/src/components/StatePanel.tsx`): an empty, error or signed-out region
  (FR-038). Props: `mark` (`empty | problem | account | search | history | note`), `title`, `children`, `actions`, `role`.
  `EmptyState` and `ErrorState` keep their names and props and become thin wrappers over it, so
  their call sites change only where research R12 says.

**Rationale**: the owner's complaint is that each screen is a different box. Three shapes with
fixed slots make the next screen consistent by construction, and keep the change to each route
small: the route keeps its state machine and hands its words to a shape.

**Alternatives**: restyling `.account` in place (rejected: the outcome states would still be
paragraphs under a heading, and nothing would stop the next screen drifting); one component for
all three (rejected: a form card, a result and a region inside a page differ in heading level,
focus and live-region role).

## R2. The marks are decoration, drawn as inline SVG

**Decision**: each mark is a 3.5rem circle (`--mark-size`) of `--badge-listen` holding a 1.75rem
stroke icon in `--badge-listen-text` (success: a check; mail: an envelope; info: an «i»; empty: an
open book; account: a person; search: the search glass; history: the clock arrow; note: the
note; working: a still arc of a ring, never animated, since 021 adds no motion), except `problem`, which is a circle of `--surface-raised` with a
`--danger` edge and a `WarningIcon` in `--danger`. The shape of the icon says the kind; the
heading says it in words. Every mark is `aria-hidden` and holds no text node.

The 404's large numeral (FR-037) is inline SVG `<text>` in `--font-display`, `aria-hidden`, filled
`--action` (the site's violet, decoration only, so no contrast pair applies), at `--text-numeral`
(7.5rem). Inline SVG
reaches the page's webfonts (CLAUDE.md: an SVG referenced as an image does not), and axe does not
measure text inside an `<svg>`, so the decoration cannot turn a contrast result incomplete.

**Rationale**: Constitution I's decoration conditions; the CLAUDE.md gotchas about `<svg>` text and
`shortTextContent` (a one-character text node such as «!» in a circle would come back incomplete).

**Alternatives**: emoji or Unicode symbols (rejected: text nodes, inconsistent across platforms);
a new success green (rejected: a colour role needs its pairs in the contrast matrix, and nothing
here carries state by colour; violet is already the site's affirmative tone).

## R3. Fields: show password, the rule, checks on leaving

**Decision**:

- `FormField` (`frontend/src/components/FormField.tsx`) gains `reveal?: boolean`. With it, the
  input sits in `.field__control` (position relative) with end padding, and a 44 by 44 button
  `.field__reveal` sits at its inline end: `type="button"`, `aria-label="Показати пароль"`,
  `aria-pressed`, an `EyeIcon` that becomes `EyeOffIcon` when pressed. Pressing it switches the
  input's `type` between `password` and `text` and does not move focus. The tab order is field,
  then control (FR-005). The route hides the password (`revealed = false`) at the start of every
  submit.
- `FormField` gains `rule?: ReactNode` rendered between the hint and the input with its own id in
  `aria-describedby` after the error and the hint (002's order: the error first).
- `PasswordRule` (`frontend/src/account/PasswordRule.tsx`): a list built from the policy the API
  states (`usePasswordPolicy`), one item per requirement (`щонайменше 12 символів`, plus any
  character class the policy turns on), each with a mark (`CheckIcon` in a filled circle when met,
  an empty circle when not) and a visually hidden word («виконано» / «ще не виконано»), and, while
  the length is short, «ще N символів» with the Ukrainian plural (`символ`, `символи`, `символів`).
  The list is not a live region (FR-006): a screen reader hears it when the field is focused.
- `frontend/src/account/fieldChecks.ts`, pure: `checkAddress(value)` (the same plain test as
  `feedback/draft.ts`'s `ADDRESS`, so the page never refuses what the API accepts),
  `passwordShortBy(value, policy)` (UTF-16 length, as Identity counts), `symbolsWord(n)`.
  Imported by a unit test under `node --test`, so sibling imports carry `.ts` and nothing emits code
  (CLAUDE.md).
- A field is checked on `blur` when not empty; once it shows a reason, it is checked on every
  change and the reason goes as soon as it passes (FR-007). Submitting runs every check, sets the
  errors and focuses the first rejected field (FR-008), using the counter pattern
  `routes/feedback.tsx` already uses (`focusFirstError`).

**Rationale**: a show control removes the case for a second password field; checking on leave
avoids shouting at someone who has typed two letters; the plural matters in Ukrainian («ще 1
символ», «ще 3 символи», «ще 8 символів»).

**Alternatives**: a strength meter (rejected: the API's only rule is length, and a meter that says
"weak" for a 12-character Cyrillic phrase the API accepts would be a lie); announcing each change
politely (rejected: one announcement per keystroke).

## R4. Form-level failure: one box, still the same live regions

**Decision**: `FormMessage` (`frontend/src/account/FormMessage.tsx`) is the `role="alert"` region,
always in the document directly above the form's fields, drawn as a box (problem mark, text,
actions) only when it has content (`:empty` draws nothing). Progress («Входимо…», «Створюємо
обліковий запис…») moves to a visually hidden `StatusRegion tone="status"`, because 020's pending
button now shows it. Resend inside the box (FR-003) replaces its own text with the sentence that a
letter was sent, so the announcement is one alert.

**Rationale**: the failure is read where the eye starts, and the regions stay present from the
first render (StatusRegion's own rule).

**Alternatives**: moving focus to the box (rejected: 002 keeps focus on the button and announces;
moving it would change 002's tested behaviour for no gain).

## R5. Sign-in context and signed-in visitors

**Decision**: `sign-in.tsx` reads `reason` beside `returnTo`; `reason=expired` gives the
session-ended sentence, any `returnTo` alone gives «Увійдіть, щоб продовжити.» (FR-012). When the
session is `signedIn` on arrival, both sign-in and registration render `Outcome` mark `info`,
«Ви вже увійшли», the address, `Моя бібліотека` (primary link) and «Увійти з іншою адресою» (a
button that shows the form; `signIn` in `frontend/src/api/account.ts` already ends the old session
on 409 `already-signed-in`, so nothing changes in the API) (FR-013). While the session is
`loading`, the card renders the form (no flash of the outcome for a visitor who is not signed in),
and switches to the outcome only if the read says `signedIn` before the visitor has typed.

**Rationale**: answers a real gap (002 left the form in place and the 409 retry silent) with no
server change. The "before typing" guard keeps a late session answer from replacing a half-filled
form.

## R6. Confirmation without a link's parts, and retry

**Decision**: `confirm.tsx` and `reset-password.tsx` treat a missing `account` or `token`, or an
`account` that is not a GUID, as `incomplete` and make no request (FR-016, FR-019). `confirm.tsx`'s
`unavailable` state gains «Спробувати ще раз», which bumps an attempt counter the effect depends
on. `expired` and `incomplete` share the `ResendForm`, which now uses `FormField` and the shared
pending button.

## R7. The avatar panel and the account card

**Decision**:

- `frontend/src/account/initials.ts`, pure: `initialsOf(email)` by the rule in the spec's
  Clarifications, `toLocaleUpperCase('uk')`; unit-tested. Used by `SessionMenu`, the panel and
  `NavDrawer`.
- `AccountLinks` (`frontend/src/account/AccountLinks.tsx`): the shared list of FR-021 and FR-024's
  signed-in items: `Моя бібліотека` (`NavLink` styled `.account-links__primary`, `LibraryIcon`,
  full width), `Історія прослуховування` (`HistoryIcon`, `/library/history`), `Мої нотатки`
  (`NoteIcon`, `/library/notes`). Prop `onFollow(target)`, which each host uses for its own close
  and focus rules (the panel: close, and focus the avatar when the target is the open page; the
  drawer: `follow`). `NavLink`'s `end` is set on `/library` so `/library/history` does not mark
  `Моя бібліотека` current.
- `SessionMenu`: the panel becomes `.session-menu__panel` at `--avatar-panel` (20rem) wide, holding
  `.session-menu__who` (avatar copy `aria-hidden` at `--avatar-large`, «Ви увійшли як» muted, the
  address wrapping at any character), `AccountLinks`, a rule, «Написати нам» (`MailIcon`, link), a
  rule, and the sign-out form whose button is a row with `SignOutIcon` in `--text`. Nothing about
  its mechanics changes: the disclosure button with `aria-expanded` and `aria-controls`, `hidden`
  plus 019's `inert`, the document listeners, `onBlur`, the path check. Its `max-height` is the
  viewport less the banner and margins with `overflow-y: auto` (FR-023). 019's entrance and exit
  apply unchanged because the element and its `[hidden]` toggle are the same.
- The panel's StatusRegion for «Ви вийшли» (`SessionMenu.tsx:224-226`) and `MenuButton`'s
  (`MenuButton.tsx:65-69`) are removed: the session toast (R9) says it once for both.
- `NavDrawer`: `.nav-drawer__account` moves directly under `.nav-drawer__top`; signed in it holds
  the who row and `AccountLinks`; signed out, one line («Увійдіть, щоб слухати книжки й зберігати,
  де ви зупинилися.»), `Увійти` primary and `Створити обліковий запис`. `DrawerLink` for `/library`
  goes from the sections. The sign-out form moves to a new `.nav-drawer__end` at the bottom
  (`margin-top: auto`, a rule above). The drawer's own behaviours (`follow`, focus return, the
  width watcher, 019's exit) are untouched.

**Rationale**: one list for both hosts means the desktop and phone presentations cannot drift, and
each host keeps the close and focus rules its tests already prove.

**Alternatives**: an ARIA `menu` (rejected: it promises arrow-key navigation and a menu role for
what is a set of links and one form, and 011 chose a disclosure deliberately).

## R8. History and notes across books: the API gap

**Decision**: two new reads, both under the signed-in policy, `NoStoreFilter`, outside the account
rate limit (as the per-book reads are), and resource-shaped under `/api/account/`.

- `GET /api/account/listening-history?cursor=<opaque>`: the caller's events on listed books in the
  last 90 days, newest first by `EndedAt` then `Id` (012's order), 50 per page, with the books they
  belong to once each, and `next` (an opaque cursor, or null). The cursor is base64url of
  `<EndedAt ticks>:<Id>`; a malformed cursor is a 400 problem.
- `GET /api/account/notes?page=<n>`: the caller's notes grouped by book, books ordered by their
  newest `UpdatedAt` descending then book id, 20 books per page, notes in book order (013's order),
  with `hasMore`.

Layers (Constitution II):

- `VoxLib.Model`: `IListeningHistoryStore.ListAcrossBooksAsync(accountId, since, before, take)`
  where `before` is a nullable `HistoryCursor(EndedAt, Id)` record in `VoxLib.Model/History`;
  `INoteStore.ListBooksWithNotesAsync(accountId, skip, take)` returning
  `(Guid BookId, DateTimeOffset LatestChange)` pairs, and `INoteStore.ListForBooksAsync(accountId,
  bookIds)`.
- `VoxLib.Dal`: the queries, joined to books so only published books count (withdrawn books' rows
  stay stored and simply do not appear, as `FindBySlugAsync` already behaves).
- `VoxLib.Orchestrator`: `ListeningHistory.ListAcrossBooksAsync(listener, cursor, ct)` and
  `BookNotes.ListAcrossBooksAsync(listener, page, ct)`, which read one more than a page to decide
  `next` / `hasMore` and resolve books through `IBookRepository.FindByIdsAsync`.
- `VoxLib.Api`: endpoints in the existing `ListeningHistoryEndpoints.cs` and `NotesEndpoints.cs`
  (new groups without the `{bookSlug}` segment), contracts in their `Contracts/Responses`, books
  mapped to `BookDetail` as `ListeningPositionEntry` does (the entry text needs chapter titles,
  research R10).

No migration: both reads use existing tables and their account indexes. The plan's quickstart
checks the query plans once against the seeded database.

**Rationale**: the frontend cannot build either view from per-book reads without one request per
book it does not know it has (notes) or one request per started book (history). The gap is real.

**Alternatives**: link the quick links to the book pages (rejected: no single place exists);
list started books only, linking to each book's history section (rejected: answers "which books",
not "what did I listen to", and cannot do notes at all); a combined `/api/account/activity`
(rejected: two resources with different orders and pages are two resources).

## R9. The site message: signed out and session ended

**Decision**:

- `SessionProvider` gains `notice: 'signedOut' | 'expired' | null` and `dismissNotice()`.
  `refresh({ cause })`: when the previous state was `signedIn` and the new one is `anonymous`, the
  notice is `signedOut` if `cause === 'signOut'` and `expired` otherwise; any `signedIn` result
  clears it. `useSignOut` passes `cause: 'signOut'`. No timer (spec Clarifications): the existing
  401 paths (`library.tsx:109`, `SavedBooksProvider.tsx:159`, `HistoryProvider.tsx:196,235`,
  `NotesProvider.tsx:165`, `PlayerProvider.tsx:776`) already call `refresh()`, which is exactly
  "a request the page makes anyway".
- `SiteMessage` (`frontend/src/components/SiteMessage.tsx`), rendered in `root.tsx` directly after
  `<Notifications />`, draws nothing of its own (alignment of 2026-12-11, spec Clarifications): it
  shows the notice as a toast through the site's one Sonner `Toaster` (`components/Notifications.tsx`,
  018 round 2), with the closing toast's options (`showClosingToast`, `player/Player.tsx:704-725`):
  `duration: Infinity`, so it stays until it goes; `closeButton: true`, which the Toaster names
  «Сховати повідомлення»; an icon, 20px with `player__icon`, `aria-hidden` as every icon is
  (`SignOutIcon` for signed out, `ClockIcon` for an ended session, as the closing toast leads with
  `CheckIcon`); `classNames: { toast: 'toast--session' }`; and as its `action` a React Router `Link`
  with the toast's link look, `toast__link` (the saved-book toast's «Відкрити»): «Увійти знову» to
  `/sign-in`, or «Увійти» to `/sign-in?returnTo=<path+search>&reason=expired`. The action is a link
  because it goes to a page; `.toast__button`, the closing toast's filled «Продовжити слухати», is
  for an action done in place. One toast id per message (`session-<time>`), for the reason
  `closingToastId`'s comment gives (`Player.tsx:692-695`). The link is narrower than the closing
  toast's button, so on a phone the × alone would wrap under the sentence; two rules in `toast.css`
  keep the link and the × together (`.toast--session .toast__content { flex-basis: 14rem }`, and
  `.toast--session .toast__link { margin-inline-start: auto }`), and nothing else is written for
  it.
- It is announced once, by the toast region (Sonner's polite `section aria-label="Сповіщення"`),
  which stands outside everything the expanded player makes `inert`; it has no `StatusRegion` of
  its own, as the closing toast has none. Its place is the Toaster's: bottom centre, above the bar
  when there is one (`toast.css`), at the top while the expanded view is open at 60em and wider.
  While it stands the page's end scrolls clear of it, as for the closing toast:
  `useKeepClearOfToast` (`Player.tsx:732-786`) moves to
  `frontend/src/components/useKeepClearOfToast.ts` and takes the card's selector, `.toast--closing`
  from `Player`, `.toast--session` from `SiteMessage`; the two never stand at once (FR-036).
- It goes on its ×, on Escape inside it (a document listener, as `Player` has for `.toast--closing`,
  `Player.tsx:270-290`), on a change of address made after it appeared (compare the `location.key`
  held when it appeared, so a read that fails during a navigation keeps its message) and on
  sign-in (`notice` becomes `null`). Sonner calls `onDismiss` for a dismissal by script as well as
  for the ×, so `SiteMessage` marks its own dismissals, as `Player` does (`endClosingToast`,
  `Player.tsx:136-145`). On the × or Escape it calls `dismissNotice()` and moves focus to the main
  heading through `focusMainHeading`, which moves with `leaveToast` from `player/Player.tsx:853-887`
  to `frontend/src/components/focusMainHeading.ts`, imported by both: Sonner gives focus back to
  whatever had it before the toast was entered as soon as focus leaves the toast, so `leaveToast`
  blurs first (`Player.tsx:853-866`). Following its link is a change of address, and focus goes
  where the router's navigation puts it.
- Never two at once (FR-036): when a session notice appears `Player` drops its own notice (one line
  beside its existing "a book that starts again" rule, `Player.tsx:151-154`), which dismisses the
  closing toast; when a book is closed while a session notice stands, `closeBook` calls
  `dismissNotice()` before `showClosingToast`; and the session-ended toast dismisses the saved-book
  toast (`toast.dismiss('saved-book')`, `library/savedToasts.tsx`), because a press of «Зберегти»
  that found the session gone has just said 008's «Сеанс завершився. Увійдіть, щоб зберігати
  книжки.», a toast since 018's round 2, and this message says the same with a way back in.
- Its motion is Sonner's, the closing toast's, which `toast.css` stills under the off query (019
  FR-001); nothing here adds motion (R16).
- `player-close.spec.ts` allows `elmPartiallyObscured` on the toast's nodes and measures the pair
  from computed style once the card's `opacity` is 1; the new spec does the same, for
  `.toast--session` only.

**Rationale**: one message shape on the site, the toast, and nothing that pushes the page down after
it has been read. The detection reuses the refresh every personal read already makes.

**Alternatives**: a `SiteMessage` box of its own joining the `.player-closed` rules (planned before
018's round 2; those rules are gone, and a second shape beside the toasts is what FR-036 rules out);
Sonner's `action` object for «Увійти» (it renders a `button`, and a way to another page is a link).

## R10. Library views

**Decision**: routes `library/history` and `library/notes` beside `library` in `frontend/src/routes.ts`
(not prerendered, so `SiteHosting` already sends `noindex` and the single-page fallback serves
them). A `LibraryNav` (`frontend/src/library/LibraryNav.tsx`) under the shared heading: a `<nav
aria-label="Розділи бібліотеки">` with three `NavLink`s drawn as 018's tab look (`.z-tabs` on the
canvas) but semantically links (each is an address). `breadcrumbs.ts` gains
`Головна › Моя бібліотека › Історія` and `… › Нотатки`.

- History (`frontend/src/routes/library-history.tsx`, list in `frontend/src/history/AllHistory.tsx`):
  `readAllHistory(cursor)` in `frontend/src/api/history.ts`; `groupByDay` and `entryParts` /
  `whenLine` from `history/text.ts` with the event's own book (they already take a `NamedChapters`);
  each entry is a stretched link to `/books/<slug>#chapter-<n>` with a 40px cover, the book's title,
  the entry text through `Separated`, and the time. «Показати ще» appends and focuses the first new
  entry. `isOtherDevice` compares with this device's id as `HistoryTab` does.
- Notes (`frontend/src/routes/library-notes.tsx`, list in `frontend/src/notes/AllNotes.tsx`):
  `readAllNotes(page)` in `frontend/src/api/notes.ts`; a `<section>` per book headed by an `h2` link
  to `/books/<slug>#notes` with the count badge (`.count`), the notes as an ordered list, each with
  its moment as a link to `/books/<slug>#chapter-<n>` worded by `placePieces` and `Separated`.
  «Показати ще» appends 20 books. `BookNotes` gets `id="notes"` on its section and `tabIndex={-1}`
  so the address lands.
- Both use `StatePanel` for empty, signed-out (with `returnTo` the view's own path) and failed.
  They are read once per mount; they do not subscribe to `HistoryProvider` or `NotesProvider`
  (read-only snapshot, research R8; a new note shows on the next visit).

## R11. Feedback chips

**Decision**: `feedback/draft.ts`'s `KINDS` labels become «Ідея», «Побажання», «Скарга» and gain a
`description` each (FR-029); `WIRE_KIND`, the URL tokens and the fields are unchanged (FR-030).
The fieldset keeps native radios (one tab stop, arrow keys, «1 з 3») laid over each chip, as now
over each row; `.feedback__option` becomes a pill (`--target-min` tall, `--border-control` edge,
`--surface-sunk` fill; checked: `--action` fill, `--on-action` text and a `CheckIcon` before the
word, so the state is a shape too). The description is a `<p id>` after the chips, referenced by
the fieldset's `aria-describedby`. The book request's title label becomes «Яку книжку ви хочете
почути?». The sent state moves to `Outcome` with the kind's sentence (FR-032). The chips row is a
flex row with `flex-wrap: wrap`, sized (contracts/ui.md §12) so the three share one row in a
viewport 360px wide and wrap below that without shrinking text (FR-029).

## R12. The audit: every small surface

| Surface | Where (019 tree) | Decision |
| --- | --- | --- |
| Avatar panel | `components/SessionMenu.tsx:178-215` | FR-020 to FR-023, R7 |
| «Ви вийшли» in the banner | `components/SessionMenu.tsx:224-226` | removed; FR-034, R9 |
| «Ви вийшли» after the drawer | `components/MenuButton.tsx:65-69` | removed; FR-034, R9 |
| Drawer's account block | `components/NavDrawer.tsx:270-324` | FR-024, R7 |
| Drawer's «Моя бібліотека» row | `components/NavDrawer.tsx:234-238` | removed (in the account card) |
| Sign-in | `routes/sign-in.tsx:110-176` | FR-010 to FR-013 |
| Session not kept message | `routes/sign-in.tsx:153-159` | kept, in the message box (FR-003) |
| Registration and its sent state | `routes/register.tsx:70-166` | FR-014, FR-015 |
| Confirmation and resend | `routes/confirm.tsx:70-156` | FR-016, FR-017, R6 |
| Forgot password and sent | `routes/forgot-password.tsx:62-119` | FR-018 |
| New password and outcomes | `routes/reset-password.tsx:75-140` | FR-019, R6 |
| Feedback kinds and sent | `routes/feedback.tsx:266-326` | FR-029 to FR-032, R11 |
| Not found | `routes/not-found.tsx:18-35`; used by `routes/book.tsx:93`, `routes/author.tsx:71` | FR-037 |
| Unexpected failure | none today (no `ErrorBoundary` in `root.tsx`) | FR-039, R13 |
| Catalogue error | `routes/catalogue.tsx:74` via `components/ErrorState.tsx:20` | FR-038 |
| Catalogue page that does not exist | `routes/catalogue.tsx:77` via `components/EmptyState.tsx:16` | FR-038 |
| Catalogue empty | `routes/catalogue.tsx:105` | FR-038 |
| Book error | `routes/book.tsx:100` | FR-038 |
| Authors, author error | `routes/authors.tsx:38`, `routes/author.tsx:78` | FR-038 |
| Search error | `routes/search.tsx:68` | FR-038 |
| Search page that does not exist | `routes/search.tsx:74` | FR-038, title «Такої сторінки немає» |
| Search with no results | `routes/search.tsx:105-120` | FR-038, title «Нічого не знайдено» |
| Library signed out | `routes/library.tsx:72-85` | FR-038, mark `account` |
| Library section empty | `routes/library.tsx:184-193` | FR-038 |
| Library error | `routes/library.tsx:145-151` | FR-038 |
| Loading states | `components/LoadingState.tsx:11`, `routes/library.tsx:58,142`, `routes/catalogue.tsx:102` | out of scope: 020 |
| Saved-book messages | `library/savedToasts.tsx` (toasts since 018's round 2; the toggle has no status line) | out of scope, except that the session-ended toast replaces the one that says the session ended (R9, FR-036) |
| Player tab empty states, note and history problems | `history/HistoryTab.tsx:20-35`, `notes/NoteList.tsx:404,463,470`, `notes/NoteSheet.tsx:370`, `notes/MomentEditor.tsx:320`, `history/ClearHistory.tsx:103` | out of scope: 018's player |
| Note saved after the session ended | `notes/SessionEnded.tsx:56-85` | out of scope: 013, inside the sheet; its own alert stays (FR-035) |
| Closing message | `player/Player.tsx:343-372`, `:704-725` (a toast since 018's round 2) | out of scope; the session messages are toasts with its options (R9) |
| About, landing | `routes/about.tsx`, `routes/landing.tsx` | out of scope |

## R13. The error page

**Decision**: a pathless layout route `frontend/src/routes/page.tsx` wraps every route in
`routes.ts` (`layout('routes/page.tsx', [...])`), renders `<Outlet />` and exports `ErrorBoundary`,
which renders `RouteError` (`frontend/src/components/RouteError.tsx`) inside the shell the root
still draws (banner, footer, player, providers). `RouteError` is a `StatePanel` mark `problem`,
heading «Щось пішло не так» as the page's `h1`, «Оновити сторінку» (a button calling
`location.reload()`), «На головну» and «Повідомити про помилку» (`reportBugHref(pathname)`). A
404 thrown as a response renders `NotFound` instead. `root.tsx` also exports a bare `ErrorBoundary`
for a failure in the shell itself: plain HTML, the same words, links as plain anchors, no
providers.

**Rationale**: in React Router 8 the root's `ErrorBoundary` replaces the root component, which is
the shell, so only a boundary below the shell keeps the banner and the footer (FR-039). The layout
route changes no address and no prerendered path; `useMatches` gains one match without a handle.

**Alternatives**: an `ErrorBoundary` export in each of 16 route modules (rejected: one line in 16
files that the next route will forget).

## R14. Tokens

New, in `frontend/src/styles/tokens.css` (sizes; no new colour roles):

| Token | Value | For |
| --- | --- | --- |
| `--account-card` | `28rem` | the account card's width |
| `--feedback-card` | `40rem` | the feedback card's width |
| `--avatar-panel` | `20rem` | the avatar panel's width |
| `--avatar-large` | `3.5rem` | the avatar copy in the panel and the drawer |
| `--mark-size` | `3.5rem` | an outcome or state mark |
| `--cover-thumb` | `2.5rem` | a cover in the history and notes views (same as `--player-cover`) |
| `--text-numeral` | `7.5rem` | the 404 numeral |

New icons in `frontend/src/components/icons.tsx`: `EyeIcon`, `EyeOffIcon`, `SignOutIcon`,
`EnvelopeOpenIcon` (the mail mark), `BookOpenIcon` (the empty mark), `PersonIcon` (the account
mark), drawn like the others (24 viewBox, stroke 2, round caps).

## R15. Tests

- API (`backend/tests/VoxLib.Api.Tests`): `History/ListeningHistoryAcrossBooksTests.cs` and
  `Notes/NotesAcrossBooksTests.cs` (order, paging, the cursor, 90 days, withdrawn books left out,
  another account's rows never returned, 401 without a session, `no-store`).
- Unit (`frontend/tests/unit`): `initials.test.ts`, `fieldChecks.test.ts`; `feedbackDraft.test.ts`
  updated for the new labels.
- Browser (`frontend/tests/a11y`): updated `account-sign-in`, `account-register`,
  `account-confirm`, `account-recover`, `account-sign-out`, `signed-in`, `nav-drawer`,
  `feedback`, `feedback-entry`, `library`, `addresses` (404), `shell` (trails); new
  `account-panel.spec.ts` (panel order, current item, links, height at 1024x768, address wrap),
  `password-field.spec.ts` (show control, rule, checks on leave), `library-views.spec.ts`,
  `site-message.spec.ts`, `error-page.spec.ts`; `pages.ts` gains every new screen state.
- The suite shares the API's rate limit (CLAUDE.md): the new account specs sign in through
  `session-fixture.ts`'s stored states rather than through the form wherever the form is not what
  is under test.

## R16. What 019 and 020 give, and what this feature must not redo

- 019 (implemented, `feature/motion` at `76a3ddd`, with 018's round 2 under it): the panel's fade
  (`hidden` plus `inert`, `SessionMenu.tsx:178`), the drawer's slide through `<Leaving>`
  (`MenuButton.tsx:57-63`) and `useLeaving()` in `NavDrawer`, the toasts' entrance and exit
  (Sonner's, stilled by `toast.css` under the off query; round 2 replaced the closing message's
  rise and sink with them), the state transition rule
  `:where(button, a, summary, label.chip, [role='tab'])` and the press scale list in `base.css`
  (`.session-menu__panel button` among them), the tokens in `tokens.css` and the off switch
  (`MOTION_OFF_QUERY` in `motion/motion.ts`, which zeroes every duration). The page cross-fade
  was dropped from 019 (`docs/BACKLOG.md`), so no route change here fades either. This feature
  adds no `transition`, `animation`, keyframe or duration token of its own. Two places touch
  019's rules, and only by extending a selector: `label.feedback__option` joins the `:where(...)`
  list in `base.css` (the feedback chips are not `.chip`, which is the player's speed chip with
  its own face and must not be borrowed); and the panel's rows, being links and a button, take the state rule as they are. The press
  scale stays on `.session-menu__panel button` only, so «Вийти» shrinks on press as today and the
  links do not.
- 019's tests that this feature's changes reach: `motion.spec.ts` «fades in, and is out of reach
  at once while it fades out» tabs three times to leave the panel, which today holds two
  controls; the new panel holds five, so the test tabs out by pressing Tab until focus is outside
  `.session-menu__panel` (at most six presses) rather than a fixed three. «the closing message
  rises, sinks …» is gone from `motion.spec.ts` since 018's round 2 made the message a toast;
  `player-close.spec.ts` proves the toast's motion on and off («appears without motion when motion
  is reduced», by its `transitionDuration` and `getAnimations()`), and the new spec proves the same for
  `.toast--session`. The
  drawer tests address `dialog.nav-drawer` and `.nav-drawer__close`, which this feature keeps.
- 020 (specified and planned in `specs/020-loading-states`, tasks at `5857d57`): `PendingButton`
  and `usePendingAction` (`frontend/src/loading/PendingButton.tsx`, 020 R10) already replace the
  submit buttons of sign-in, registration, forgot and new password, confirmation's resend and
  feedback, with `aria-disabled` while pending and the pending words announced through the form's
  existing `StatusRegion`. This feature restyles those buttons (`--action` pill) and keeps them
  `PendingButton`s with 020's words; it moves nothing 020 put in place. The new library views use
  020's pieces for their first read rather than a sentence: `useWaiting(status === 'loading',
  { announce: 'Завантажуємо історію…' | 'Завантажуємо нотатки…' })` and, while the view is
  `waiting`, `ListRowsSkeleton({ count: 6, variant: 'history' })` or `SectionSkeleton`-like note
  groups built from `ListRowsSkeleton({ variant: 'note' })` (`frontend/src/loading/Skeleton.tsx`,
  020 R4); «Показати ще» is a `PendingButton` with «Завантажуємо…». 020's `holdPersonalReads` test
  helper already matches `**/api/account/listening-history**` and `**/api/account/notes**`, so it
  holds the two new reads too. If 020 is not merged when this is implemented, implement 020 first:
  021 depends on it.
