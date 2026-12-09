# Research: Listening History and a Way Back

Every decision below resolves a question the spec leaves to the plan. Each has the decision, why,
and what else was weighed. Paths are repository-relative.

## R1. What the player counts as a jump

**Decision**: every player action that moves playback gets an optional `cause`. A move is a jump
when it has a cause, the same book is loaded, and the place it lands is in another chapter or more
than 30 seconds from the place it leaves. Causes and where they come from:

| Cause     | Caller                                                                              |
| --------- | ----------------------------------------------------------------------------------- |
| `note`    | «Слухати з …» on a note (`frontend/src/notes/NoteList.tsx`)                          |
| `chapter` | a chapter in the player's list or on the book page, previous and next chapter (buttons and lock screen) |
| `slider`  | the position slider's `change` (drag, track click, Home, End) and the lock screen's `seekto` |
| `history` | «Слухати звідси» on a history entry                                                 |
| `back`    | the way back                                                                        |
| `forward` | the way forward                                                                     |

`continued` is not a cause but its own event (R10), because it is a different thing in the
history: playback moved because another device had got further.

`PositionSlider` gains a second argument for `onSeek`: `'step'` from its own key handler (arrows,
Page Up, Page Down) and `'move'` from the native `change`. A step never carries a cause; a move
carries `slider`. A screen reader's swipe on the slider fires `change` with a 10-second move, which
the 30-second threshold keeps from being a jump. The skip buttons and the lock screen's
`seekbackward` and `seekforward` carry no cause, including the skip that crosses into the next
chapter (`skip` calls `switchTo` without one). Auto-advance, recovery and the sleep timer's
end-of-chapter hold carry none either.

Changing book is never a jump: `switchTo` with another book's slug clears the way back and closes
the old book's segment (R5) instead.

**Rationale**: one rule in one place (`PlayerProvider`) rather than every caller deciding. The
30-second threshold is the spec's scrub boundary; applying it to every cause also stops a note one
second from where playback is from offering a way back to almost the same place.

**Alternatives**: separate `jump*` functions per cause (more surface, the same rule repeated);
counting distance only for the slider (a note ten seconds away would offer a useless way back).

## R2. The way back as state

**Decision**: a pure module `frontend/src/history/wayBack.ts` holds one value:

```ts
type WayBack =
  | { kind: 'none' }
  | { kind: 'offered'; direction: 'back' | 'forward'; target: Place; from: Place; heardMs: number }
```

Transitions, all pure and unit tested:

- `jumped(from, to)` → `offered back` to `from`, `heardMs = 0`. A second jump replaces it
  (spec scenario 5).
- `used()` → the player jumps to `target` with cause `back` (or `forward`), and the result is
  `offered` in the other direction with `target` = the place just left (FR-001: the place being
  left, which is the note's moment when pressed at once, as scenario 2 describes).
- `heard(ms)` adds playing time; at 60 000 ms the offer goes (`none`).
- `cleared()` on book change, sign-out and the player's `clear()`. Clearing the book's history
  does not touch it: the way back is not history.

`heard` is fed from the audio element's `timeupdate` while it is not paused: the delta of
`performance.now()` since the previous `timeupdate`, capped at 2 000 ms so a throttled tab that
wakes late does not count its sleep. Paused, stopped, buffering or failed adds nothing (FR-005 and
the timer edge case).

The way back is kept in a small store beside `ProgressStore` and `SleepTimerStore`
(`WayBackStore`, read with `useSyncExternalStore`), so its minute counter never re-renders the
player. It notifies only when the offer appears, changes direction or goes.

A target whose chapter is no longer in the loaded book is not offered (`target` is checked against
`book.chapters` when the offer is made). A target past the end of a replaced recording is resumed
as any saved point is: `resume` already starts from the chapter's beginning when the point is past
the end (005 edge case). The spec's edge case said "the chapter's end" while pointing at 005; it is
corrected to 005's actual behaviour, so every out-of-range point behaves one way.

Not stored: memory only, per the clarification. It does not survive a reload.

**Alternatives**: a stack (rejected in clarification Q1); `sessionStorage` (survives reload but
outlives the audio element's state, so a reload would offer a way back to a place in a player that
is no longer loaded).

## R3. Where the way back sits, and its keyboard order

**Decision**: one component, `frontend/src/player/WayBackControl.tsx`, rendered twice in source
but never present twice: in the bar's transport while the view is closed, in the view's large
transport while it is open (the bar renders no transport then, which keeps "no control exists
twice" from 005).

In both places it is the **next element after the play button in the DOM**, so one Tab from play
reaches it (FR-006, SC-002). Visually it is a line of its own under the transport row:

- Bar: `.player__bar` becomes `flex-wrap: wrap` and loses its fixed `height` (it keeps
  `min-height: var(--player-bar)`) while `data-way-back` is set on the player section;
  `.player__transport` becomes `display: contents` so its children are items of the bar; the way
  back takes `flex-basis: 100%` and `order: 1`, so it wraps to a second line under the whole row.
  At phone widths it is the full width of the bar; from 40em it is `max-width: 32rem` and
  centred. The existing `ResizeObserver` in `Player.tsx` already pads the page by the bar's
  height, so nothing is hidden under the taller bar.
- View: `.player__transport--large` already wraps; the way back takes `flex-basis: 100%` and
  `order: 1` there too, so it sits centred under the transport and above the dock.

The tab order in the bar is therefore play → way back → skip forward (wide only) → clock-free
aside (speed, toggle). The visual order differs from DOM order in one step (the way back is drawn
below, skip forward is drawn beside play). WCAG 2.4.3 is met because the sequence preserves
meaning: the way back belongs to the play action it follows.

It is a native `<button>` with an undo glyph (`aria-hidden`) and its visible text as its whole
name: «Повернутися до 27:10, розділ 4», or «Повернутися до 27:10» within the chapter. No
`aria-label`, so the name is the drawn text by construction (FR-006, CLAUDE.md on
`label-content-name-mismatch`). The time is `clockTime` (`27:10`, `3:05`, `1:02:03`), the format
note moments already use in names; the chapter is its number in the book (index + 1), as «Розділ 2
з 8» under the slider.

Focus: appearing, changing direction and going never take focus. If it has focus when it goes
(the minute has passed), focus moves to the play button beside it, which is the element before it
in the same region. Using it keeps focus on it, because the same element becomes the way forward.

**Alternatives**: a floating chip above the bar (covers page text, which axe reads as `bgOverlap`
and which a sighted keyboard user cannot see past; CLAUDE.md); after skip forward in the DOM (two
Tabs from play at desktop, failing SC-002); replacing the chapter line (before play in the DOM).

## R4. What is said

**Decision**: one polite announcement per offer, through the player's existing status region
(`announce`), never a second live region:

- Offer: «Можна повернутися до 27:10, розділ 4.» (or without the chapter).
- A jump into another chapter already announces «Розділ: …» from `switchTo`. The live region keeps
  only the last text of a batch, so the two are joined into one text, as `offPending` already does
  for the sleep timer: `switchTo` reads a pending way-back sentence and says
  «Розділ: Частина 1, розділ 1. Можна повернутися до 27:10, розділ 4.»; a jump within the chapter
  says the way-back sentence alone from a microtask.
- The offer going quietly says nothing (scenario 4).
- History tab and book section changes: «Історію цієї книжки очищено.» after a clear; nothing per
  new entry (a list that speaks while one listens would be noise).

All texts live in `ANNOUNCEMENTS` (player) and `frontend/src/history/messages.ts` (history), so
specs assert them from one place.

## R5. The events and how listening becomes them

**Decision**: six kinds. Every event has `to`, the place playback was at after it; some have
`from`, the place before it.

| Kind              | `from`          | `to`                               | Other                         |
| ----------------- | --------------- | ---------------------------------- | ----------------------------- |
| `segment`         | where it began  | where it ended (so far)            | `durationSeconds`, `endedAt`  |
| `pause`           | none            | where playback paused              |                               |
| `jump`            | the place left  | the place arrived at               | `cause`                       |
| `chapterAdvanced` | none            | the new chapter at 0               |                               |
| `timerStop`       | none            | where the sleep timer stopped it   |                               |
| `continued`       | this device's own last place, if known | the other device's position | |

How playing becomes events (`frontend/src/history/recorder.ts`, pure, unit tested):

- Playback starts (`playing` after a load or a resume): open a segment at the current place with a
  new id, `occurredAt` now, `revision` 0.
- While playing, every 15 seconds (the position save cadence, R6) and at every transition, the open
  segment's `to`, `endedAt` and `durationSeconds` are brought up to date and its `revision`
  incremented. The same id is sent again; the server keeps the highest revision (R7).
- Chapter auto-advance: a `chapterAdvanced` marker; the segment stays open across it (SC-003).
- Pause: the segment stops counting and a pause is **pending**. Resuming within two minutes at a
  place within 5 seconds of the pause place cancels it and the segment continues (FR-009, scenario
  2). Otherwise, the pause becomes a `pause` event at the time it happened, the segment is closed,
  and resuming opens a new one. A pending pause is also committed when two minutes pass, when the
  page is hidden, and when another book is loaded.
- Jump: the segment closes at `from`, a `jump` is recorded, a new segment opens at `to` when
  playback plays.
- Sleep timer stop: `timerStop` instead of `pause` (no pending, no merge).
- End of book: the segment closes; `finished` is already the position's business (005).
- A segment that closes with less than 5 seconds of playing is dropped rather than sent, so a start
  followed at once by a jump does not leave a "0:00 → 0:02" line.

Order: lists are newest first by `endedAt` (equal to `occurredAt` for instant kinds), then by id.
A long segment therefore sorts at the time it ended, above the chapter markers that fell inside it.
The recorder keeps `occurredAt` strictly increasing per device (adding 1 ms on a tie), so events
recorded in the same millisecond keep their order.

**Rationale**: one row per continuous stretch (SC-003) is exactly the owner's intent without the
360-row checkpoints; revisions make an open segment safe to send repeatedly and make the page
closing mid-segment lose at most 15 seconds of its end.

**Alternatives**: server-side merging of fine-grained ticks (more rows, more server rules, and still
needs ids); sending a segment only when it closes (a closed tab never closes it).

## R6. Where the recorder lives in the player

**Decision**: `PlayerProvider` drives a `HistoryRecorder` instance it gets from
`HistoryProvider`'s context (R11), at the points it already has: `onPlaying`, `onPause`, `onEnded`
(auto-advance and end of book), `checkSleep`'s stop, the end-of-chapter timer stop in `onEnded`,
`switchTo` (book change and jumps), `seekTo` (jumps), and `clear()`. Every call passes the account
explicitly, because `HistoryProvider`'s own effect learns the account after the player's effects
have run (CLAUDE.md, provider effect ordering). The 15-second refresh of the open segment rides on
`PositionSync`'s existing timer through a callback, so there is no second interval.

Nothing is recorded for a visitor (no account) and nothing while `loaded` is null.

## R7. Offline delivery without loss or duplicates

**Decision**:

- **Client ids.** Every event gets `crypto.randomUUID()` when it is first recorded. A segment keeps
  its id for its whole life and carries a `revision` that grows with every update.
- **Queue.** `localStorage['voxlib.pendingHistory']` = `{ version: 1, entries: Entry[] }`, where an
  entry is `{ account, bookSlug, deviceId, event }`. Recording an event upserts by id (a newer
  revision replaces the older in place). At most 500 entries per account and book; beyond that the
  oldest go, matching the server cap. Storage that refuses access means nothing is queued, never
  an error (as `positionSync.ts`).
- **Endpoint.** `POST /api/account/listening-history/{bookSlug}/events` with up to 100 events
  (contracts/listening-history.md). Idempotent: an event whose id is already stored for this
  account is accepted without a second row; a segment with a higher revision updates its `to`,
  `endedAt` and `durationSeconds`; a lower or equal revision changes nothing. Replaying the queue
  in any order converges to the same rows, which is how FR-016's "in order, none lost or
  duplicated" is met: order of arrival does not matter, and the client still sends oldest first.
- **Per-event refusal.** A malformed event is listed in the answer's `rejected` and dropped by the
  client; the rest of the batch is stored. Only a malformed batch (no `deviceId`, not a list, more
  than 100) is a 400 for the whole request.
- **Outcomes**, through `send` (antiforgery header, one retry on a stale token): 200 → drop what
  was sent unless a newer revision replaced it meanwhile; 404 → drop the book's entries (the book
  is gone, as positions do); 400 → drop the batch (a bug, and retrying cannot help); 401, network,
  5xx, 429 → keep.
- **Triggers.** Two seconds after an event is committed (debounced), every 60 seconds while
  playing, on `pagehide` and on `visibilitychange` to hidden (with `keepalive`, one batch of at
  most 50 so the body stays far below the 64 KB keepalive budget), on `online`, and when an account
  becomes signed in (`setAccount`), which sends what that account left queued.
- **Sign-out.** `pauseAndSave` also flushes the history within the same two-second race, and
  `clear()` calls `forget(account)`, which drops that account's queue (FR-017).

**Rationale**: the same shape as listening positions (005 R8), which the project already trusts,
with ids added because history, unlike a position, is many rows.

**Alternatives**: `PUT /events/{id}` per event (idempotent too, but a request per event); IndexedDB
(more API for a queue of a few hundred small objects); a service worker background sync
(Constitution III keeps service workers away from playback, and Safari lacks Background Sync).

## R8. Server storage, limits and clearing

**Decision**: one table `listening_events` (data-model.md), written with one raw-SQL
`INSERT … ON CONFLICT (id) DO UPDATE … WHERE` statement per batch, for the reason
`ListeningPositionStore.SaveIfNewerAsync` gives: EF Core has no upsert, and a read-then-write lets
two devices interleave. The `WHERE` also requires the same `account_id` and `kind`, so an id
guessed from another account changes nothing.

- **Clock.** `occurredAt` and `endedAt` are capped at the server's now, as positions are (005 R7).
- **500 per book.** After each batch, rows of that account and book beyond the newest 500 by
  `ended_at` are deleted in the same transaction.
- **90 days.** Reads return only rows with `ended_at` within 90 days. Rows older than that are
  deleted by `ListeningHistoryPruningWorker`, a `BackgroundService` that runs hourly, modelled on
  `FeedbackDeliveryWorker` and switched off in tests by `ListeningHistory:PruningWorker:Enabled`
  (set to `false` in `ApiFixture`, so every fixture inherits it). An incoming event already older
  than 90 days is accepted and not stored.
- **Clearing.** `DELETE /api/account/listening-history/{bookSlug}` deletes the rows and upserts a
  row in `listening_history_clears (account_id, book_id, cleared_at)`. Events whose `occurredAt` is
  at or before `cleared_at` are accepted and not stored, so a device that was offline during the
  clear cannot bring the old history back (FR-013, "gone on every device"). The comparison is of
  the client's clock with the server's, so a device whose clock is behind by a few minutes may
  lose events made in those minutes after a clear; accepted, as positions accept the same skew
  (005 R7). Clearing never touches
  `listening_positions`, `book_notes` or `saved_books`.
- **Chapters.** Places are stored as chapter positions (integers), with no foreign key to
  `chapters`, so an entry survives a chapter being replaced and keeps its text (spec edge case).
  Whether a place can still be played is the client's question, answered from the book's chapters.

**Alternatives**: deleting on every write across the account (cheaper than a worker but leaves an
inactive account's history forever, which FR-015 forbids); a chapter foreign key with
`ON DELETE SET NULL` (loses the chapter number the entry's text needs).

## R9. Device identity

**Decision**: `frontend/src/history/device.ts` keeps `localStorage['voxlib.devices']` =
`{ version: 1, byAccount: { [email]: uuid } }`. A device id is made with `crypto.randomUUID()` the
first time an account needs one in this browser. One per account per browser, so two accounts on
one browser are not linkable through it. It is sent with every history batch and every position
save, and has no name and no fingerprint (spec Key Entities). Clearing site data makes a new device.

"На іншому пристрої" is computed by the client: an entry whose `deviceId` differs from this
browser's id for the signed-in account. The server returns the ids as stored; they are the account's
own and say nothing beyond "same or different".

## R10. Continuing from another device

**Decision**: the listening position learns which device saved it. `PUT
/api/account/listening-positions/{slug}` accepts an optional `deviceId`; the row gains a nullable
`device_id`; the position read and the "continue listening" list return it (null for positions
saved before this feature). This is an additive change to 005's and 008's contracts.

`device.ts` also keeps this device's own last place per account and book,
`localStorage['voxlib.devicePlaces']`, written by `PositionSync.save` on every save (at most 50
books per account, oldest dropped).

`resume(book, chapter, offset, { savedBy })` is what `ListenControl` and `ContinueCard` call with
the position's `deviceId`. When the book is not loaded and `savedBy` is another device's id:

1. a `continued` event is recorded, `to` = the saved position, `from` = this device's own last place
   when it has one;
2. when it has one and it differs (another chapter or more than 30 seconds), the way back is
   offered to it (spec US3 scenario 2).

A position saved by this device, or with no `deviceId`, is an ordinary resume: no event, no offer.

**Alternatives**: comparing the saved position with the device's own place only (cannot tell "I
moved on here yesterday" from "the phone moved on"); reading the history before every resume (a
second request on the critical path of pressing play).

## R11. The client store and where it is mounted

**Decision**: `frontend/src/history/HistoryProvider.tsx`, mounted in `frontend/src/root.tsx`
between `NotesProvider` and `PlayerProvider`, so the player can reach the recorder and the queue
through context. It owns:

- the `HistorySync` instance (queue and delivery, R7) and the `HistoryRecorder` (R5);
- an in-memory store per signed-in account: `entries[slug] = { status, items }`, where `items` is
  the last server read merged with this account's queued entries for the book, de-duplicated by id
  with the higher revision winning; an event recorded while a book's entry is held is upserted into
  it at once, so the open tab shows it without a read;
- `read(slug, account)` and `clear(slug, account)`, which switch to `account` first, exactly as
  `NotesProvider` does, because a consumer's effect runs before the provider's (CLAUDE.md);
- the device id for the signed-in account.

It drops everything when the account changes. The history tab reads when it is selected; the book
page section reads on mount for a signed-in listener. No polling: another device's entries appear
the next time the history is opened (SC-004).

## R12. «Слухати звідси»

**Decision**: one button per entry, for the place clarification Q5 names: a segment's `to`, a
jump's `from`, a continuation's `to`, and the single place of the other kinds. It calls
`player.unlock()` inside the gesture and then `resume(book, chapter, offset, { cause: 'history' })`,
so it is a jump and offers the way back (scenario 7). When the book is not loaded in the player
(the book page section), it is a plain resume: changing book is not a jump.

The button is absent when the place's chapter position is not among the book's chapters (spec edge
case). Its visible text is «Слухати звідси»; its name begins with that text and adds the place,
«Слухати звідси: розділ 2, 3:05», the same pattern as `nameWithBook` (visible text first, then
what it acts on), so voice control users can say what they see (WCAG 2.5.3) and a screen reader's
list of buttons can tell them apart.

## R13. The tab and the book page section

**Decision**:

- The tab list in `frontend/src/notes/NotesTab.tsx` gains a third tab «Історія», after «Нотатки»,
  in the same APG pattern (arrows, Home, End). The tab list's name becomes «Розділи, нотатки та
  історія». «Розділи» stays selected whenever the view opens.
- The list: one `<section>` per day with an `<h3>` («Сьогодні», «Вчора», then «5 грудня», with the
  year when it is not this year), and an `<ol>` of entries. Each entry is a sentence, a line of
  details (clock time of day, a segment's length, «на іншому пристрої»), and «Слухати звідси».
- The book page: «Історія прослуховування» (`<h2>`), after «Мої нотатки», for a signed-in listener
  with at least one entry, never in the prerendered document (the component renders nothing until
  the session and the read say so, as `BookNotes` does). It shows the latest five entries and, when
  there are more, a disclosure button «Показати всю історію (N)» with `aria-expanded`, whose name
  becomes «Згорнути історію» when open; focus stays on it.
- Clearing: «Очистити історію цієї книжки» at the end of the tab and of the section. Pressing it
  shows an in-place confirmation group like a note's removal (`role="group"`, named by its
  question), with focus moved to «Скасувати», the safe choice, as `NoteList` does.

## R14. Tests

**Decision**:

- **Backend** (`backend/tests/VoxLib.Api.Tests/History/`): endpoint tests over HTTP with
  `AccountApiFixture`, per contracts/listening-history.md: record and read back, idempotent replay,
  revisions (higher wins, lower ignored, order of arrival irrelevant), per-event rejection, batch
  400, 401 with `no-store`, antiforgery 400, unknown book 404, privacy across two accounts (SC-006),
  500 cap, 90-day filter, clear and the tombstone, the pruning pass called directly, position
  `deviceId` round trip and backward compatibility.
- **Unit** (`frontend/tests/unit/`, `node --test` with type stripping): `wayBack.test.ts`,
  `historyRecorder.test.ts`, `historyQueue.test.ts` (queue functions take a `Storage`-like object
  so a plain object stands in for `localStorage`), `historyText.test.ts` (sentences, day headings).
- **Browser** (`frontend/tests/a11y/`): `way-back.spec.ts` (US1), `listening-history.spec.ts`
  (US2), `history-devices.spec.ts` (US3), with axe on every new state. Time is moved with
  `page.clock`, installed before the first navigation and advanced in steps of at most a minute
  (CLAUDE.md). Offline uses `context.setOffline`, as `listening-position.spec.ts` does. Two devices
  are two browser contexts signed in to the same account with separate storage. The new endpoints
  are outside the account rate limiter, but each spec file signs in once and reuses its state, as
  `notes.spec.ts` does, because sign-ins count against it.

## R15. Limits as constants

`HistoryLimits` in `VoxLib.Model`: `RetentionDays = 90`, `MaxPerBook = 500`, `MaxPerBatch = 100`,
`MaxSegmentSeconds = 604800` (a week: anything longer is a broken client). The client mirrors the
first two in `frontend/src/history/limits.ts`. The spec calls 90 and 500 defaults the owner can
change later; changing them is a constant and a test.
