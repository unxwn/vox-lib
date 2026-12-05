---
description: 'Task list for 005-audio-playback'
---

# Tasks: Audio Playback

**Input**: Design documents from `/specs/005-audio-playback/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Included, and not optional here. The constitution's fifth gate requires every
requirement to name what proves it, and [quickstart.md](./quickstart.md) maps every success
criterion to a named spec or test class. Every test task below is the one the quickstart or the
plan's test list names.

**Organization**: Grouped by user story in the spec's priority order (P1 play a chapter, P2
controls and lock screen, P3 resume across devices), so each story can be built, tested and
stopped at on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: Which user story the task serves (US1 to US3)
- Every task names the exact file it touches

## Path Conventions

Web app, as `plan.md` fixes it: `backend/src/VoxLib.{Model,Orchestrator,Dal,Platform,Api}/`,
`backend/tests/VoxLib.Api.Tests/`, `frontend/src/`, `frontend/tests/`. Run every command from the
repository root; the package manager is pnpm.

## Reading the sequence

**Some work was done before this list existed, and is marked `[X]`.** The stand-in generator,
the dev container changes, the chapter recording key with its migration and seed, the audio
storage adapter, the recording seeder and its tests, and the `docs/ARCHITECTURE.md` decisions are
in the working tree. Two places where that work departs from the plan, and the open tasks follow
the work rather than the plan:

- **Two migrations, not one.** The plan names one migration, `RecordingsAndListeningPositions`.
  What exists is `20261123205033_ChapterRecordings`, which adds `chapters.recording_key` and its
  unique index only. The `listening_positions` table gets its own migration in US3 (T062), which
  is the better shape anyway: P1 and P2 ship without a table they do not use.
- **`IAudioStorage` has seeding methods only.** `SignedUrl` and `IsConfigured` from
  [contracts/audio-storage.md](./contracts/audio-storage.md) are not on it yet; T017 adds them in
  US1, where the first caller arrives. `S3Bucket` is the shared S3 plumbing that `S3CoverStorage`
  was refactored onto, so the presign belongs there.

Two splits are deliberate:

- **`ListenControl.tsx` is built in US1 and extended in US3.** US1 gives it every state except
  the offer to continue; US3 adds «Продовжити», «Слухати з початку» and «Слухати знову з
  початку». Before US3 a signed-in person always sees «Слухати», which is the spec's state for
  someone who never started the book.
- **`Player.tsx` is a compact bar in US1 and gains its panel in US2.** US1 needs play/pause and
  which book and chapter is playing; the position slider, the expand disclosure and everything in
  the panel are P2 controls.
- **`mediaSession.ts` is created in US1 and completed in US2.** Principle I makes the Media
  Session mandatory wherever there is playback, so US1 ships metadata, `play`, `pause` and
  `playbackState`, which is also what a headphone button needs. US2 adds the seek, track and
  position parts that act on controls US2 builds.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: The container can make and hold private audio. Done ahead of this list.

- [X] T001 Install `ffmpeg` and `espeak-ng` in `.devcontainer/Dockerfile` (research R10)
- [X] T002 [P] Narrow the `anonymous` identity to `Read:vox-lib-covers` in `.devcontainer/seaweedfs-s3.json`, so the audio bucket is private from the moment it exists (research R3)
- [X] T003 [P] Create the `vox-lib-audio` bucket beside `vox-lib-covers` in the `storage-setup` sidecar of `.devcontainer/docker-compose.yml`
- [X] T004 [P] Add `.dev-recordings/` to `.gitignore` (FR-036)
- [X] T005 Create `backend/src/VoxLib.Dal/Seed/generate-recordings.sh` per [contracts/dev-recordings.md](./contracts/dev-recordings.md): reads `books.json` with `jq`, one `ffmpeg` encode per chapter carrying a `recordingKey`, CBR 32 kbps mono 22 050 Hz, spoken English marker every minute, exact declared duration, `.meta` sidecar for idempotence, chapters in parallel
- [X] T006 Run the generator from `.devcontainer/post-create.sh`, warning rather than failing
- [X] T007 After a container rebuild, verify the storage checks in [quickstart.md](./quickstart.md): `ls .dev-recordings/recordings/*.mp3 | wc -l` is 8, the verification loop in [contracts/dev-recordings.md](./contracts/dev-recordings.md) shows every duration within 0.1 s, `git ls-files` tracks no audio, an unsigned GET of a recording answers `403` and an unsigned GET of a cover answers `200`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Chapters know their recording, recordings are in storage, and a signed-in page can
make a state-changing request. The first two are done; the third is the defect research R8 found
and blocks both the position saves of US3 and the sign-out US1 needs to clear the player.

**CRITICAL**: No user story work can begin until this phase is complete.

- [X] T008 [P] Add nullable `RecordingKey` to `backend/src/VoxLib.Model/Book/Chapter.cs`, rewriting its summary to say the key exists and never leaves the server
- [X] T009 [P] Add `RecordingKey` to `backend/src/VoxLib.Dal/Book/ChapterDao.cs` and map it in `backend/src/VoxLib.Dal/Book/BookMapping.cs`
- [X] T010 Configure `recording_key` (`varchar(200)`) and the unique `ix_chapters_recording_key` in `backend/src/VoxLib.Dal/Persistence/VoxLibDbContext.cs`, and generate `backend/src/VoxLib.Dal/Persistence/Migrations/20261123205033_ChapterRecordings.cs` with its snapshot
- [X] T011 Give «Стратегія і тактика лідерства» its eight real chapters with a fixed `recordingKey` each in `backend/src/VoxLib.Dal/Seed/books.json`, mirror them in `backend/src/VoxLib.Dal/Seed/content.md`, and carry `RecordingKey` through `SeedChapter` in `backend/src/VoxLib.Dal/Seed/CatalogueSeeder.cs` (FR-035, FR-038)
- [X] T012 [P] Create `backend/src/VoxLib.Model/Storage/IAudioStorage.cs` with `StoredAtAsync` and `PutAsync`, and update the cross-reference in `backend/src/VoxLib.Model/Storage/ICoverStorage.cs`
- [X] T013 [P] Create `backend/src/VoxLib.Platform/Storage/S3StorageOptions.cs`, `AudioStorageOptions.cs` and `S3Bucket.cs`, implement `backend/src/VoxLib.Platform/Storage/S3AudioStorage.cs` on `S3Bucket` with `Content-Type` from the caller and `Cache-Control: no-store`, and move `S3CoverStorage.cs` and `CoverStorageOptions.cs` onto the same base
- [X] T014 Create `backend/src/VoxLib.Dal/Seed/RecordingSeeder.cs`, register `IAudioStorage` and the seeder in `backend/src/VoxLib.Api/Program.cs` and run it after `CoverSeeder`, add the `Audio` section to `backend/src/VoxLib.Api/appsettings.json` and `appsettings.Development.json`, and clear `Audio:SeedDirectory` in `backend/tests/VoxLib.Api.Tests/Infrastructure/ApiFixture.cs`
- [X] T015 Create `backend/tests/VoxLib.Api.Tests/Catalogue/RecordingSeedTests.cs` (one recorded book, eight chapters, 44 254 s, no key in the book response) with the `Recorded*` constants in `backend/tests/VoxLib.Api.Tests/Infrastructure/SeededCatalogue.cs`
- [X] T016 [P] Record the native `<audio>` decision, the `localStorage` offline queue and the `S3AudioStorage` name in `docs/ARCHITECTURE.md`
- [X] T016a [P] Make `backend/src/VoxLib.Dal/Seed/CatalogueSeeder.cs` throw a named error when two chapters in `books.json` carry the same `recordingKey`, before anything is written, as it already does for a credit naming an unknown person (data-model.md, Seed). The unique index would refuse it too, but as a database exception that names neither the key nor the chapters
- [X] T016b Reproduce research R8 before fixing it: add a case to `frontend/tests/a11y/account-sign-out.spec.ts` that signs in through the form and then signs out **without reloading**, asserting the sign-out succeeds. Expected to fail today with a `400` from the antiforgery check, because the token was issued to the anonymous visitor
- [X] T016c Fix `frontend/src/api/account.ts` so the antiforgery token belongs to the current identity **before** any write needs it. The token is not held in memory: it is the `XSRF-TOKEN` cookie, and `GET /api/account/antiforgery-token` overwrites it with a token for whoever the request's session cookie names. So: (1) immediately after a successful sign-in and after sign-out, `await` a call to that endpoint before resolving, so the cookie is replaced while the page is still alive; (2) when the session first resolves as signed in on page load, call it once, because a cookie left from an earlier anonymous visit looks valid and is not; (3) when a write fails with `400` and the problem's `title` is `AccountProblems.AntiforgeryFailed().Title`, call it and retry that write once. A `keepalive` save inside `pagehide` (US3) can then read the cookie synchronously and never waits on a fetch (contracts/player.md section 6). Widen `send()`'s `method` to `'POST' | 'PUT' | 'DELETE'` and export it so `frontend/src/api/listening.ts` can reuse it in US3. T016b must now pass
- [X] T016d Reseed the development database once, as [quickstart.md](./quickstart.md) describes (`TRUNCATE books, authors CASCADE`, restart the API), and confirm `curl -s localhost:5080/api/books/stratehiia-i-taktyka-liderstva | jq .chapterCount` answers `8` and the API log says `Stored 8 recordings.` (research R12)

**Checkpoint**: Chapters carry keys, storage holds eight private recordings, and a signed-in page
can write. User stories can begin.

---

## Phase 3: User Story 1 - Play a chapter (Priority: P1) 🎯 MVP

**Goal**: A signed-in person starts a chapter from a book page and hears it; play and pause; it
keeps playing across in-site navigation; it advances on its own and says when the book is
finished. An anonymous visitor finds the same control and is told, there, that listening needs an
account, and comes back to the book after signing in. Addresses expire after 15 minutes and
playback survives that.

**Independent Test**: Sign in, open «Стратегія і тактика лідерства», start its first chapter with
the keyboard, hear audio, pause and resume, then navigate through ten pages and confirm audio
never stops. Signed out, activate «Слухати», hear the expanded state, Tab to «Увійти», sign in and
land back on the book with focus on «Слухати». Open any other book and find «Аудіо для цієї
книжки ще немає.» and no control.

### Backend for User Story 1

- [X] T017 [P] [US1] Add `Uri SignedUrl(string recordingKey, TimeSpan lifetime)` and `bool IsConfigured` to `backend/src/VoxLib.Model/Storage/IAudioStorage.cs`, removing the summary's "arrives with the playback feature" sentence; add a presign method to `backend/src/VoxLib.Platform/Storage/S3Bucket.cs` that sets `GetPreSignedUrlRequest.Protocol` from `new Uri(ServiceUrl).Scheme` (research R2: AWSSDK.S3 4.1.2 writes `https://` otherwise), and expose both through `backend/src/VoxLib.Platform/Storage/S3AudioStorage.cs`. The key is passed through untouched
- [X] T018 [P] [US1] Add `HasRecording` (at least one chapter, every chapter keyed) and `IsAudioAudibleBy(Listener listener)` (`IsListed && HasRecording && listener.IsSignedIn`) to `backend/src/VoxLib.Model/Book/Book.cs`, per [data-model.md](./data-model.md) (research R6)
- [X] T019 [P] [US1] Create `backend/src/VoxLib.Model/Listening/RecordingGrant.cs`: `sealed record RecordingGrant(Uri Url, TimeSpan ValidFor)` with `static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(15)` (FR-010)
- [X] T020 [US1] Create `backend/src/VoxLib.Orchestrator/Listening/RecordingAccess.cs` with `GrantAsync(slug, chapterPosition, listener, cancellationToken)` returning `Granted(RecordingGrant)`, `NotSignedIn`, `NoSuchChapter`, `NoRecording` or `Unavailable`, as the outcome table in [data-model.md](./data-model.md) fixes. Resolves the book through `IBookRepository.FindBySlugAsync`, so an unlisted book is `NoSuchChapter`; grants only when `book.IsAudioAudibleBy(listener)` is true and never restates any part of that rule as its own condition (Principle VII), using `HasRecording` only to choose between `NoRecording` and `NotSignedIn` once the rule has said no; signs only the requested chapter's key with `RecordingGrant.Lifetime` (FR-014); never logs the URL
- [X] T021 [P] [US1] Add `bool HasRecording` to `backend/src/VoxLib.Api/Book/Contracts/Responses/BookDetail.cs` and map it from `Book.HasRecording` in `backend/src/VoxLib.Api/Book/BookEndpoints.cs`. Nothing else about a recording reaches the wire (FR-011)
- [X] T022 [P] [US1] Create `backend/src/VoxLib.Api/Listening/NoStoreFilter.cs`, an endpoint filter that sets `Cache-Control: no-store` and `X-Robots-Tag: noindex` on the response (research R9)
- [X] T023 [P] [US1] Create `backend/src/VoxLib.Api/Listening/Contracts/Responses/RecordingAccess.cs` with `Url` and `ExpiresInSeconds`, per [contracts/listening.yaml](./contracts/listening.yaml)
- [X] T024 [US1] Create `backend/src/VoxLib.Api/Listening/ListeningEndpoints.cs` mapping `GET /api/books/{slug}/chapters/{position:int}/recording` behind `AccountDefaults.SignedInPolicy`, with `NoStoreFilter`, **not** attached to the `account-by-client` rate limit policy, answering `200` / `401` / `404` (one problem for all three not-found cases) / `503` from the outcomes of T020. The handler parses, calls `RecordingAccess` and shapes the answer
- [X] T025 [US1] Register `RecordingAccess` and call the new endpoint mapping in `backend/src/VoxLib.Api/Program.cs`
- [X] T026 [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Listening/RecordingAccessTests.cs`: anonymous `401`; `404` for an unknown slug, a chapter position the book lacks, and a book with no recording; for a signed-in caller `200` with `expiresInSeconds` 900, a URL whose scheme, host and path match `Audio:ServiceUrl` and `Audio:Bucket`, `X-Amz-Expires=900`, the requested chapter's key and no other chapter's; `Cache-Control: no-store` and `X-Robots-Tag: noindex`; `503` with `Audio:ServiceUrl` empty (SC-005)
- [X] T027 [P] [US1] Create `backend/tests/VoxLib.Api.Tests/Catalogue/RecordingAvailabilityTests.cs`: `hasRecording` is `true` for `SeededCatalogue.RecordedSlug` and `false` for every other seeded book, and `false` for a book with no chapters (seeded in the fixture, as `sparse-books-fixture.ts` does on the browser side)
- [X] T028 [P] [US1] Extend the forbidden tokens in `backend/tests/VoxLib.Api.Tests/Catalogue/NoAudioExposureTests.cs` with `x-amz`, `signature`, `recordings/`, `recordingkey` and `recording_key`, and confirm the sweep still covers every public catalogue, author and search response (FR-011, research R6)

### Frontend for User Story 1

- [X] T029 [US1] With the API running, regenerate `frontend/src/api/schema.d.ts` with `pnpm --filter frontend gen:api-types`
- [X] T030 [P] [US1] Create `frontend/src/api/listening.ts` with `recordingAccess(slug, position)` returning `{ url, expiresInSeconds }`, or a distinct result for `401`, `404` and network failure. Relative path only
- [X] T031 [P] [US1] Create `frontend/src/player/recordingAccess.ts` implementing section 5 of [contracts/player.md](./contracts/player.md): deadline as `performance.now() + expiresInSeconds × 1000 - 60 000`; `isExpired()`; a fresh grant for every chapter start; prefetch of the next chapter's grant once in its last 60 s; one recovery per episode on `error` (not `MEDIA_ERR_ABORTED`) or on `waiting`/`stalled` past the deadline (fresh grant, `src`, seek to last known time, resume only if it was playing), the budget reset by `playing`; a second failure reported as unplayable (research R4)
- [X] T032 [US1] Create `frontend/src/player/PlayerProvider.tsx` and `frontend/src/player/usePlayer.ts`: one `<audio>` element rendered after hydration, never replaced and never unmounted, no `crossorigin`, no `controls`; the state machine in [data-model.md](./data-model.md) (`idle`, `loading`, `playing`, `paused`, `recovering`, `failed`, `finished`, `signedOut`); `start(book, chapterPosition)` that calls `audio.play()` synchronously inside the gesture with its rejection ignored, then grants, sets `src` and plays (research R5); `toggle()`; auto-advance on `ended` using the prefetched grant (FR-005); «Книжку завершено.» on the last chapter; a `401` grant moving to `signedOut`; `clear()` for sign-out. Nothing ever starts without a call from a person's action (FR-006)
- [X] T033 [US1] Add the announcement region to `frontend/src/player/PlayerProvider.tsx`: one `role="status"` element, visually hidden, rendered empty from hydration, outside the player section, saying exactly the five texts in section 3 of [contracts/player.md](./contracts/player.md) and nothing else (FR-030). Chapter change is announced only after the first start
- [X] T034 [US1] Create `frontend/src/player/Player.tsx`, the compact bar of section 2 of [contracts/player.md](./contracts/player.md) without the position slider and the expand control (US2): `<section aria-label="Програвач">`, rendered only once something has been loaded in this visit (FR-004); cover at 56 px with `alt=""`; book title with `lang` set to the book's language, then chapter title; the play/pause `<button>` named «Відтворити» or «Пауза», icon as inline SVG in `currentColor` with `aria-hidden`, no `aria-pressed` (research R14); the status line shown only on error, with «Увійти» linking `/sign-in?returnTo={current path}` when the session ended. Never moves focus (FR-031)
- [X] T035 [US1] Mount `PlayerProvider` around the routes in `frontend/src/root.tsx`, and render `Player` after `</main>` and before `SiteFooter`, per research R13
- [X] T036 [P] [US1] Create `frontend/src/styles/player.css` and import it from `frontend/src/root.tsx`: the bar sticky to the bottom of the viewport, `position: static` when the viewport is shorter than `30em`, the document's `scroll-padding-bottom` equal to the bar's height while sticky, a fully opaque fill (or every contrast result behind it turns incomplete, see CLAUDE.md), targets of at least the site's minimum, no horizontal scroll at 320 px, icons visible under `forced-colors: active`. Add any new value to `frontend/src/styles/tokens.css` first; `check-design-tokens.mjs` refuses one written anywhere else (FR-033)
- [X] T037 [P] [US1] Create `frontend/src/components/ListenControl.tsx` with the states of section 1 of [contracts/player.md](./contracts/player.md) except the offer to continue (US3): `hasRecording` false shows «Аудіо для цієї книжки ще немає.» and no control (FR-007); anonymous or unknown session shows «Слухати» as a disclosure (`aria-expanded`, `aria-controls`) that opens «Щоб слухати, увійдіть або створіть обліковий запис.» directly after it with «Увійти» (`/sign-in?returnTo=/books/{slug}`) and «Створити обліковий запис» (`/register`), keeps focus on the button and fetches no audio (FR-008); an activation while the session is unknown waits for it; signed in shows «Слухати», starting chapter 1; while this book is loaded in the player the button is «Відтворити» or «Пауза» acting on the player (FR-040). **The area's first button is one DOM element in every state**: render it once with a stable `key` and change only its name, `aria-expanded` and `aria-controls` (the last two dropped once signed in), so a focused button that turns from «Слухати» into «Пауза», or from the disclosure into «Слухати» when the session resolves, keeps focus (the focus rule in section 1 of [contracts/player.md](./contracts/player.md))
- [X] T038 [P] [US1] Extend `frontend/src/components/ChapterList.tsx`: for a signed-in person on a book with `hasRecording`, each item gains «Слухати розділ {title}» after its title and duration, starting that chapter from its beginning; the item loaded in the player carries `aria-current="true"` and the visible text «Зараз грає»
- [X] T039 [US1] In `frontend/src/routes/book.tsx`, replace the sentence «Щоб слухати цю книжку, потрібен обліковий запис.» with `ListenControl`, pass `hasRecording` to it and to `ChapterList`, and focus the listening area's first button instead of the heading on a `PUSH` that carries navigation state `{ focus: 'listen' }` (FR-009, research R17). The prerendered document keeps everything that does not depend on who is looking
- [X] T040 [P] [US1] In `frontend/src/routes/sign-in.tsx`, after a successful sign-in navigate to `returnTo` when it is a same-site path (one leading `/`, not `//`, no `\`), otherwise to `/`, with state `{ focus: 'listen' }`. Never start playback (FR-006)
- [X] T041 [P] [US1] In `frontend/src/components/SessionMenu.tsx`, call the player's `clear()` after signing out, so playback stops and the region disappears (spec edge case "Session ends while listening"). Saving first arrives in US3 (T075)
- [X] T041a [P] [US1] Create `frontend/src/player/mediaSession.ts` with the US1 part of section 4 of [contracts/player.md](./contracts/player.md): `MediaMetadata` (chapter title, comma-separated authors, book title, the cover's prepared widths as `image/webp`, none without a cover); `play` and `pause` handlers; `playbackState` mirroring the element; and `reset()` that clears metadata, sets `playbackState` to `none` and sets every handler it registered to `null`. Guard every call with `'mediaSession' in navigator` (Principle I, FR-019, FR-020)
- [X] T041b [US1] Wire `mediaSession.ts` into `frontend/src/player/PlayerProvider.tsx`: metadata on every chapter start, `play` and `pause` routed through the same `toggle()` path as the page's button (so a lock-screen play after a long pause takes the expired-grant refresh of T031), and `reset()` on `clear()`
- [X] T042 [US1] Update `frontend/tests/a11y/book.spec.ts` at line 141, which asserts the removed sentence: assert instead the anonymous «Слухати» disclosure on the recorded book and «Аудіо для цієї книжки ще немає.» on a book without recordings

### Tests for User Story 1

- [X] T043 [P] [US1] Create `frontend/tests/a11y/player.spec.ts` covering every acceptance scenario of US1: from the focused «Слухати», one activation and `playing` within 3 s (SC-001); the bar names the book and chapter; pause and play continue from the same point; ten in-site navigations (search, an author, another book, the account screens, the catalogue) with the same `<audio>` element, never paused, `currentTime` strictly increasing (SC-003); starting another book's chapter replaces it; on the loaded book's page the main control is «Пауза»/«Відтворити» and the chapter list marks «Зараз грає»; auto-advance by setting `currentTime` near a chapter's end, with «Розділ: {title}» in the status region; «Книжку завершено.» after the last chapter; signed out, the disclosure's `aria-expanded`, focus staying on the button, the next Tab reaching «Увійти», no request to the grant endpoint, and the return to the book with focus on «Слухати» after signing in; «Аудіо для цієї книжки ще немає.» and no control on another book; focus never moved by the player; activating the focused «Слухати» leaves focus on the same element, now named «Пауза» (focus rule, section 1 of [contracts/player.md](./contracts/player.md)); activating the disclosure a second time collapses it (FR-008); after returning from sign-in no audio is playing and the element is paused with no `src` until activated (FR-006); with an init script wrapping `navigator.mediaSession`, the metadata names the chapter, the authors and the book, and invoking the `play` and `pause` handlers has the same effect as the button; axe zero critical and zero serious with the player present, signed in and signed out (SC-006). Use the signed-in fixture from `session-fixture.ts`
- [X] T044 [P] [US1] Create `frontend/tests/a11y/player-recovery.spec.ts` (SC-004): with `page.route`, answer one storage request with `403` mid-play and assert playback resumes at the same time ±1 s with no action; rewrite a grant's `expiresInSeconds` to 0, pause, play, and assert a fresh grant was fetched before `play`; a second failure in one episode announces «Не вдається відтворити розділ «{title}». Інші розділи доступні.» and another chapter still starts; a grant answering `401` announces «Сеанс завершився. Увійдіть, щоб слухати далі.» and shows «Увійти»; going offline mid-play announces «Зв’язок втрачено. Відтворення зупинено.»
- [X] T044a [P] [US1] Create `frontend/tests/a11y/player-layout.spec.ts`, proving FR-033 with the player on screen, which no existing spec does because the player appears only after playback starts. Start a chapter first, then on the book page and on one other page: every control in the player region meets the target-size check `target-size.spec.ts` applies; zero `color-contrast` violations **and zero `color-contrast` incompletes** inside the region (CLAUDE.md, axe and `background-image`); under `forced-colors: active` every icon button has a non-zero painted icon and `color-contrast` is disabled as in `high-contrast.spec.ts`, with contrast proved under `prefers-contrast: more` instead; at a 320 px wide viewport `document.documentElement.scrollWidth` does not exceed the viewport; at a viewport shorter than `30em` the region is `position: static`; and with the bar sticky, focusing the last focusable element of `main` leaves its bounding box entirely above the region's top edge (scroll padding, WCAG 2.4.11). Reuse the helpers in `colour.ts` and `support.ts` rather than copying them

**Checkpoint**: vox-lib plays audiobooks, with metadata and play/pause on the lock screen and
headphones. This is the MVP and is worth stopping at.

---

## Phase 4: User Story 2 - Full controls, from the page, the lock screen and the headphones (Priority: P2)

**Goal**: Skip 10 s either way, previous and next chapter, an exact position anywhere in a
three-hour chapter, speed from 0.5× to 3× remembered on the device, a chapter list in the
player, and the same actions on the lock screen and from headphone buttons.

**Independent Test**: With «Стратегія і тактика лідерства» playing, use every control in the
expanded player with the keyboard alone and with a screen reader; move to the last minute of
«Частина 1, розділ 1» and hear the marker within 3 s; change speed, start another chapter and
confirm the speed held; then lock a phone and skip, seek and change chapter from the lock screen
and from headphone buttons (play and pause there already work from US1).

### Implementation for User Story 2

- [X] T045 [P] [US2] Create `frontend/src/player/timeInWords.ts`: Ukrainian elapsed time in the nominative («1 хвилина», «2 хвилини», «5 хвилин», «11 хвилин», «21 хвилина», with hours and seconds alike) and total time in the genitive after «з» («з 1 години», «з 2 годин», «з 21 хвилини»), joined as «{elapsed} з {total}», omitting zero parts (research R18). Pure, no React, importable by Node's type stripping
- [X] T046 [P] [US2] Create `frontend/tests/unit/timeInWords.test.ts` with Node's built-in `node:test` and `node:assert`, covering 1, 2, 5, 11, 12, 14, 21, 22, 25 and 111 of each unit in both cases, zero parts omitted, and the contract's example «12 хвилин 30 секунд з 45 хвилин»
- [X] T047 [US2] Add `"test:unit": "node --test 'tests/unit/**/*.test.ts'"` to `frontend/package.json` and a `pnpm --filter frontend test:unit` step to the `frontend` job in `.github/workflows/ci.yml`, **without renaming the job**: its `name:` is a required status check
- [X] T048 [P] [US2] Create `frontend/src/player/playbackRate.ts`: read and write `localStorage["voxlib.playbackRate"]`, values 0.5 to 3 in steps of 0.25, every access in `try`/`catch` so blocked storage means 1× rather than an error (data-model.md)
- [X] T049 [US2] Add to `frontend/src/player/PlayerProvider.tsx`: `skipBack()` (10 s or to the chapter's start), `skipForward()` (10 s, or the next chapter's start if less remains, or the end on the last chapter), `previous()` (restarts the first chapter), `next()`, `seek(seconds)` that refreshes the grant first when `recordingAccess` says it has expired, and `setRate(rate)` that persists, and apply the stored rate with `preservesPitch = true` on every `src` change (FR-015, FR-017, FR-018, research R16)
- [X] T050 [P] [US2] Create `frontend/src/player/PositionSlider.tsx`: `<input type="range">` labelled «Позиція в розділі», `step="10"`, `aria-valuetext` from `timeInWords`, the seek on `change`, `PageUp`/`PageDown` handled as ±60 s, `Home`/`End` native; **while focused, playback updates neither its value nor `aria-valuetext`**, catching up on blur (FR-016, FR-030, research R14); the clock-format elapsed and total beside it `aria-hidden="true"`
- [X] T051 [P] [US2] Create `frontend/src/player/PlayerChapterList.tsx`: heading «Розділи книжки» and one `<button>` per chapter named by its title, `aria-current="true"` on the loaded one, starting that chapter from its beginning and staying open (FR-039)
- [X] T052 [US2] Extend `frontend/src/player/Player.tsx` to section 2 of [contracts/player.md](./contracts/player.md) as amended on 2026-12-05 (bar variant B and the expanded view; look as the canvas artboards «Нижня панель програвача» B, «Розгорнутий програвач (десктоп)» and «Програвач (телефон)»). Bar: the `aria-hidden` progress line on its top edge, «Назад на 10 секунд», the round play/pause, «Вперед на 10 секунд», the `aria-hidden` clock times, the speed `<select>` styled as a pill with a gauge icon (label «Швидкість відтворення» visually hidden, options «0,5×» to «3×»), and «Розгорнути програвач» with `aria-expanded`/`aria-controls`, whose name never changes; below `40em` only cover, titles, skip back, play/pause and the toggle; while expanded, the bar renders none of the transport or speed controls. Expanded view after the bar in source order: large cover over a blurred backdrop, chapter title heading, book and authors, `PositionSlider` with «Розділ {n} з {count}», «Попередній розділ: {title}» (with «, з початку» on the first chapter), skip back, large play/pause, skip forward, «Наступний розділ: {title}», falling back to «Попереднього розділу немає» / «Наступного розділу немає» with `aria-disabled="true"` and never removed (FR-028, FR-031), the speed control, then `PlayerChapterList` (beside the cover when wide, below when narrow). While the fixed bar is expanded, set `inert` on the header, `main` and the footer and remove it on collapse, sign-out and unmount; `Escape` collapses only while focus is inside the player region; focus never moves. No timer or save button (later features). No single-key shortcuts (FR-032)
- [X] T052a [US2] Move the listening area on the book page (`frontend/src/routes/book.tsx`, `frontend/src/components/ListenControl.tsx`, `frontend/src/styles/catalogue.css`) to where section 1 of the contract now puts it: directly after the title, author and facts, beside the cover, before the description and chapter list; primary button large and action-coloured, «Слухати з початку» secondary. Keep every rule of section 1 (one element for the first button, focus from sign-in, the anonymous disclosure)
- [X] T052b [US2] Rework `frontend/src/components/ChapterList.tsx` and its styles into the even table section 1 describes: icon start button first (name «Слухати розділ {title}» in `aria-label`, no visible text), then number, title and a right-aligned duration column; the loaded row has `aria-current="true"` and «Зараз грає» under its title so no column shifts. Update the assertions in `frontend/tests/a11y/player.spec.ts` and `book.spec.ts` that relied on the old visible button text
- [X] T053 [P] [US2] Complete `frontend/src/player/mediaSession.ts` (created in T041a) with the rest of section 4 of [contracts/player.md](./contracts/player.md): `seekbackward`/`seekforward` honouring `details.seekOffset`, `seekto` honouring `details.fastSeek`, `previoustrack`/`nexttrack` registered only on a book with more than one chapter, and `setPositionState` on `loadedmetadata`, `ratechange`, `seeked`, `play` and `pause`. `reset()` must null the new handlers too (FR-019, FR-020, research R15)
- [X] T054 [US2] Route the new handlers in `frontend/src/player/PlayerProvider.tsx` through the same actions as the page's controls (T049), `seekto` through the expired-grant refresh like `seek()`
- [X] T055 [US2] Extend `frontend/src/styles/player.css` for bar B and the expanded view: the view covering the viewport above the fixed bar and scrolling inside itself, in flow when the bar is static, two columns when wide and one when narrow, fully opaque wherever text sits, wrapping at 320 px, every value from `tokens.css`

### Tests for User Story 2

- [X] T055a [US2] (Built during US1 for one of its tests; confirm it serves US2's needs below, then check it off.) Create `frontend/tests/a11y/single-chapter-fixture.ts`, a recorded one-chapter book for the spec's "exactly one chapter" edge case, which the catalogue cannot supply: only one book has recordings, and `ix_chapters_recording_key` is unique, so a fixture cannot reuse one of its eight keys. Like `paging-fixture.ts`, it inserts the rows with `pg` and deletes them again, with a title beginning with Я so it cannot push a real book off the first page of a spec running in parallel. Its one chapter gets a fresh `recordings/<uuid>.mp3` key, and the object is put there by copying the bytes of the shortest generated stand-in (the «Вступ» file named by `books.json`) with `PUT http://localhost:8888/buckets/vox-lib-audio/<key>` and `Content-Type: audio/mpeg`, the SeaweedFS filer's own HTTP interface, which needs no S3 signing; teardown sends `DELETE` to the same address. Development storage only, like every other fixture in `tests/a11y/`
- [X] T056 [P] [US2] Create `frontend/tests/a11y/player-controls.spec.ts` covering every acceptance scenario of US2 on the page: skip back and forward with their boundaries; previous restarting the first chapter; next announced as «Розділ: {title}»; the slider's arrows (10 s), `PageUp`/`PageDown` (60 s) and an `aria-valuetext` in words that does not change while focused during playback; seek to 11 040 s in «Частина 1, розділ 1» with `playing` within 3 s (SC-002); speed set to 2,5× surviving a chapter change and a reload of the page before the next start, with `preservesPitch` true; every control's accessible name as the contract gives it; the disabled next on the last chapter staying focused and doing nothing; on the one-chapter book from T055a, «Попереднього розділу немає» and «Наступного розділу немає» both `aria-disabled="true"`, focusable and inert; the expanded view's chapter list starting a chapter from its beginning; expanding and collapsing leave focus on the toggle, the next Tab enters the view, `Escape` inside the player collapses it, and while expanded the header, `main` and footer are `inert` (Tab never reaches them); no control appears twice in the accessibility tree in either state; no announcement while time passes other than chapter changes; axe zero critical and zero serious with the view expanded, signed in (SC-006)
- [X] T056a [P] [US2] Extend `frontend/tests/a11y/player-layout.spec.ts` (T044a) to run its checks with the view expanded as well: target sizes, zero `color-contrast` violations and incompletes inside the view (its blurred backdrop must not leave text without an opaque layer), forced colours, 320 px without horizontal scroll, the view scrolling inside itself at 375×667, and at a viewport shorter than `30em` the view opening in flow with nothing inert (FR-033). Also check bar B at 375 px shows only cover, titles, skip back, play/pause and the toggle
- [X] T057 [P] [US2] Create `frontend/tests/a11y/player-media-session.spec.ts`: an init script wraps `navigator.mediaSession.setActionHandler` and `setPositionState`; invoke each of the seven actions and assert its effect matches the page control; assert the metadata's title, artist, album and artwork; assert `previoustrack` and `nexttrack` are not registered on a one-chapter book (from T055a); assert every handler is `null` after sign-out (SC-007, automated half)

**Checkpoint**: Every control the spec lists works from the page and is registered with the
platform. The lock screen itself is the manual pass in T082.

---

## Phase 5: User Story 3 - Continue where you stopped, on any device (Priority: P3)

**Goal**: The server keeps one position per person per book, most recent wins; the player saves
it often enough to lose at most 30 s, keeps it through an offline stretch, and the book page
offers to continue from it.

**Independent Test**: Listen to part of a chapter in one browser and stop. Sign in on a second,
open the book, and find «Продовжити: {chapter}, {time}» within 30 s of the stopping point; accept
and hear it start there. Close a browser mid-play and confirm the position survives.

### Backend for User Story 3

- [X] T058 [P] [US3] Create `backend/src/VoxLib.Model/Listening/ListeningPosition.cs` with the fields in [data-model.md](./data-model.md) and `static Record(accountId, bookId, chapterId, offset, isFinished, reportedAt, now)` that caps `UpdatedAt` at `now` and rejects a negative offset (research R7)
- [X] T059 [P] [US3] Create `backend/src/VoxLib.Model/Listening/IListeningPositionStore.cs` with `FindAsync(accountId, bookId, cancellationToken)` and `SaveIfNewerAsync(position, cancellationToken)`
- [X] T060 [P] [US3] Create `backend/src/VoxLib.Dal/Listening/ListeningPositionDao.cs` with the columns of the `listening_positions` table in [data-model.md](./data-model.md), `received_at` included
- [X] T061 [US3] Configure `listening_positions` in `backend/src/VoxLib.Dal/Persistence/VoxLibDbContext.cs`: primary key `(account_id, book_id)`, foreign keys to `accounts`, `books` and `chapters` each `ON DELETE CASCADE`, `is_finished` defaulting to false
- [X] T062 [US3] Generate the `ListeningPositions` migration into `backend/src/VoxLib.Dal/Persistence/Migrations/` with `dotnet tool restore && dotnet ef migrations add ListeningPositions --project backend/src/VoxLib.Dal` (no `--startup-project`, see CLAUDE.md), and check its `Up` creates only the table, its keys and its foreign keys
- [X] T063 [US3] Create `backend/src/VoxLib.Dal/Listening/ListeningPositionStore.cs` implementing `IListeningPositionStore`, with `SaveIfNewerAsync` as the single parameterised statement `INSERT ... ON CONFLICT (account_id, book_id) DO UPDATE SET ... WHERE listening_positions.updated_at < EXCLUDED.updated_at`, setting `received_at` to the server's time
- [X] T064 [US3] Create `backend/src/VoxLib.Orchestrator/Listening/ListeningProgress.cs`: `ReadAsync(listener, slug)` resolving the book through `IBookRepository.FindBySlugAsync` (so an unlisted book has no position) and mapping `ChapterId` back to the chapter's position; `RecordAsync(listener, slug, chapterPosition, offset, finished, reportedAt)` mapping the position to a `ChapterId`, returning a distinct outcome for no such book (`404`) and no such chapter (`400`), and calling `ListeningPosition.Record` with `TimeProvider`'s now
- [X] T065 [P] [US3] Create `backend/src/VoxLib.Api/Listening/Contracts/Requests/ListeningPositionRequest.cs` and `backend/src/VoxLib.Api/Listening/Contracts/Responses/ListeningPosition.cs` with `chapterPosition`, `offsetSeconds`, `finished` and `updatedAt`, per [contracts/listening.yaml](./contracts/listening.yaml)
- [X] T066 [US3] Add `GET` and `PUT /api/account/listening-positions/{bookSlug}` to `backend/src/VoxLib.Api/Listening/ListeningEndpoints.cs`: both behind `SignedInPolicy` with `NoStoreFilter` and outside the account rate limit; `PUT` through the existing antiforgery guard, validating the body (`chapterPosition >= 1`, `offsetSeconds >= 0`, `updatedAt` present) and answering `204` whether applied or superseded; account id from the session only (FR-027)
- [X] T067 [US3] Register `ListeningProgress` and `IListeningPositionStore` in `backend/src/VoxLib.Api/Program.cs`
- [X] T068 [P] [US3] Create `backend/tests/VoxLib.Api.Tests/Listening/ListeningPositionTests.cs`: anonymous `401` on both verbs; round trip; one account never sees another's position (FR-027); `404` before any save and for an unpublished book; `400` for an unknown chapter, a negative offset and a missing antiforgery header; `400` for a token issued to a different identity (research R8); `Cache-Control: no-store` and `X-Robots-Tag: noindex`
- [X] T069 [P] [US3] Create `backend/tests/VoxLib.Api.Tests/Listening/ListeningPositionOrderTests.cs`: an older `updatedAt` is accepted with `204` and ignored; a future one is stored as the server's now; replaying reports in any order converges on the newest (FR-023, FR-024); deleting the chapter, the book or the account removes the row (cascade)

### Frontend for User Story 3

- [X] T070 [US3] Regenerate `frontend/src/api/schema.d.ts` with the API running
- [X] T071 [P] [US3] Add `listeningPosition(slug)` and `saveListeningPosition(slug, position, { keepalive })` to `frontend/src/api/listening.ts`, the second through the antiforgery helper exported in T016c, treating `404` as no position
- [X] T072 [P] [US3] Create `frontend/src/player/positionSync.ts` per section 6 of [contracts/player.md](./contracts/player.md): save every 15 s while playing when changed, on `pause`, on chapter change (offset 0), on the last chapter ending (`finished: true`), and on `pagehide` and `visibilitychange` to `hidden` with `keepalive: true`; on a network failure or `401`, write the report to `localStorage["voxlib.pendingPositions"]` (`version: 1`, at most one entry per account and book, newest kept, every access in `try`/`catch`); flush the current account's entries on `online` and when the session first resolves as signed in; a `flushAndForget(account)` for sign-out. Never called for an anonymous visitor
- [X] T073 [US3] Wire `positionSync.ts` into `frontend/src/player/PlayerProvider.tsx`, and add `resume(book, chapterPosition, offsetSeconds)` that grants and loads the chapter and, on `loadedmetadata`, starts from 0 when the offset is at or beyond the recording's real duration, otherwise from the offset (spec edge case)
- [X] T074 [US3] Extend `frontend/src/components/ListenControl.tsx` with the offer states of section 1 and the rules of section 7 of [contracts/player.md](./contracts/player.md): read the position only for a signed-in person on a book with `hasRecording` that is not loaded in the player; a saved unfinished position shows «Продовжити: {chapter title}, {elapsed in words}» then «Слухати з початку» (FR-025); a finished one shows «Слухати знову з початку» (FR-026), whose start reports `finished: false`; a position whose chapter is not among the book's chapters shows only «Слухати»; nothing takes focus when the offer appears (P3 scenario 9). «Продовжити» and «Слухати знову з початку» are the **same element** T037 renders as the area's first button, renamed; «Слухати з початку» is the only element this area ever removes, and when it is removed while focused (the book is now loaded, FR-040), focus moves to the first button, now «Пауза» (focus rule, section 1 of [contracts/player.md](./contracts/player.md)). Elapsed in words comes from `timeInWords.ts` (T045)
- [X] T075 [US3] In `frontend/src/components/SessionMenu.tsx`, before signing out ask the player to pause and save, wait at most 2 s, sign out, then `clear()` and drop that account's queued positions

### Tests for User Story 3

- [X] T076 [P] [US3] Create `frontend/tests/a11y/listening-position.spec.ts`: two browser contexts on one account, listen in A, open the book in B, the offer names the same chapter and a point within 30 s (SC-008), and accepting starts there; most recent wins when A is reopened after B; `page.clock` advancing the 15 s timer produces a save; closing a page mid-play leaves a saved point within 30 s of the last `currentTime` (SC-009); `context.setOffline(true)` queues a save that is flushed on reconnect (FR-023); a finished book offers «Слухати знову з початку»; a book never started shows only «Слухати»; an anonymous visitor triggers no read and no write (P3 scenario 8); the offer does not take focus; activating the focused «Продовжити» leaves focus on the same element, now «Пауза», and activating the focused «Слухати з початку» moves focus to «Пауза», never to `<body>`; axe zero critical and zero serious with the offer shown

**Checkpoint**: All three stories work independently and together.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T077 [P] Add to `CLAUDE.md` the gotchas this feature creates: an existing development database must be reseeded once to get recorded chapters (research R12); AWSSDK.S3 signs `https://` for an `http://` endpoint unless `Protocol` is set (R2); antiforgery tokens are bound to the identity they were issued to, so a cached token goes stale on sign-in and sign-out (R8); the audio bucket is private only because `seaweedfs-s3.json` scopes anonymous reads to covers (R3). Then run `pnpm exec prettier --write CLAUDE.md`
- [X] T078 [P] Write `specs/005-audio-playback/manual-verification.md` in the form `004-site-shell` used, with a result per platform for the five manual passes in [quickstart.md](./quickstart.md): screen readers (SC-006), lock screen and headphones (SC-007, recording what each platform shows, research R15), speed at 2,5× and 3× on iOS (R16), recovery audibility on iOS Safari (R4), and the longest chapter end to end with a one-hour pause (SC-004). Record the outcome of the two readings the plan flags: «Пауза»/«Відтворити» as state (FR-029) and the residual rebuffer on recovery
- [X] T079 Run the CI parity set from the repository root: `dotnet format backend/VoxLib.slnx --verify-no-changes`, `dotnet test backend/VoxLib.slnx`, `pnpm --filter frontend test:unit`, `pnpm format:check && pnpm lint && pnpm build`
- [X] T080 Run `pnpm --filter frontend test:a11y` in full on a freshly restarted API (the account rate limiter is in memory, CLAUDE.md) and confirm zero critical and zero serious violations and zero `color-contrast` incompletes, signed in and signed out, with the player present
- [X] T081 Walk [quickstart.md](./quickstart.md) end to end on a freshly rebuilt container, including the `curl` checks against a signed URL (`200`, `206` with `Range`, `403` after 15 minutes, SC-005) and the SC-010 loop, and correct anything it gets wrong
  Walked on 2026-12-05 in the existing container, not a freshly rebuilt one: every step except
  the rebuild itself, which is left for the owner (with T007). The database already held the
  reseeded catalogue, so the reseed was checked and not run again. SC-005: the signed URL answered
  `200` and `206` when issued and at 843 s, and `403` for both at 905 s and 962 s.
- [ ] T082 Carry out the manual passes recorded in T078 on real devices and fill in their results

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Done except T007, which needs a container rebuild
- **Foundational (Phase 2)**: Done except T016a to T016d. T016b and T016c **block** US1's sign-out clear (T041) and all of US3's writes; T016d blocks any manual or browser check against the development database
- **US1 (Phase 3)**: Foundational. The MVP
- **US2 (Phase 4)**: US1, because every control acts on the player US1 creates and `Player.tsx` is extended rather than replaced
- **US3 (Phase 5)**: Foundational and US1 (the player to save from and resume into). Needs `timeInWords.ts` from US2 (T045); if US3 is built before US2, move T045 to T047 into US3
- **Polish (Phase 6)**: Everything above it

### Within Each User Story

- Backend: model, then orchestrator, then contracts and endpoints, then `Program.cs`, then tests
- Frontend: regenerate `schema.d.ts` after an API shape change, before the code that reads it; `PlayerProvider.tsx` before the components that use `usePlayer()`; styles after what they style

### Parallel Opportunities

- **Foundational**: T016a alongside T016b and T016c (backend and frontend)
- **US1 backend**: T017, T018, T019, T021, T022 and T023 together; then T026, T027 and T028 together once T025 is in
- **US1 frontend**: T030 and T031 together; after T032, T036, T037, T038, T040, T041 and T041a together; T043, T044 and T044a together
- **US2**: T045, T046, T048, T050, T051, T053 and T055a together; T056, T056a and T057 together
- **US3 backend**: T058, T059 and T060 together; T065 alongside T063 and T064; T068 and T069 together
- **US3 frontend**: T071 and T072 together
- **Polish**: T077 and T078 together
- With US1 done, the backend half of US3 (T058 to T069) can proceed alongside US2, which is frontend-only

---

## Parallel Example: User Story 1

```bash
# The independent backend pieces, together:
Task: "Add SignedUrl and IsConfigured to IAudioStorage, presign in S3Bucket and S3AudioStorage"
Task: "Add HasRecording and IsAudioAudibleBy to backend/src/VoxLib.Model/Book/Book.cs"
Task: "Create backend/src/VoxLib.Model/Listening/RecordingGrant.cs"
Task: "Add HasRecording to backend/src/VoxLib.Api/Book/Contracts/Responses/BookDetail.cs"
Task: "Create backend/src/VoxLib.Api/Listening/NoStoreFilter.cs"

# Then the three endpoint test classes, together:
Task: "Create backend/tests/VoxLib.Api.Tests/Listening/RecordingAccessTests.cs"
Task: "Create backend/tests/VoxLib.Api.Tests/Catalogue/RecordingAvailabilityTests.cs"
Task: "Extend backend/tests/VoxLib.Api.Tests/Catalogue/NoAudioExposureTests.cs"

# Once PlayerProvider exists, the page-side pieces, together:
Task: "Create frontend/src/components/ListenControl.tsx"
Task: "Extend frontend/src/components/ChapterList.tsx"
Task: "returnTo in frontend/src/routes/sign-in.tsx"
Task: "Create frontend/src/styles/player.css"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Finish Phase 2: the antiforgery defect (T016b, T016c), the seeder guard, the reseed
2. Phase 3: US1
3. **Stop and validate**: `dotnet test backend/VoxLib.slnx` with the three new test classes
   green, and `player.spec.ts`, `player-recovery.spec.ts` and `player-layout.spec.ts` green. A
   signed-in person can hear a book, keep hearing it across the site, and pause it from the lock
   screen or headphones, which is what the spec calls the product and the least Principle I
   allows to ship

### Incremental Delivery

1. US1, playing, is the MVP
2. US2 makes a three-hour chapter usable and puts every remaining control where this audience
   actually reaches for them: skip and chapter changes on the lock screen and the headphones
3. US3 makes a long book listenable in pieces

### Where to push back

The plan names five readings in its post-design check. Two are decided only on a device, so they
surface late, in T082: whether «Пауза»/«Відтворити» is understood as state without `aria-pressed`
(FR-029), and whether a mid-stream recovery on iOS Safari is audible. If the second is, the
fallback research R4 designs and rejects (a stable API address answering `302` to a fresh
signature) is a change to `RecordingAccess` and `ListeningEndpoints`, not to the player's shape.

---

## Notes

- `[P]` means a different file and no dependency on an unfinished task
- Commit after each task or logical group; the branch is squashed on merge
- Every new piece of interface copy is Ukrainian, and the contract's wording is what the browser
  specs assert (FR-034); the spoken markers in the stand-ins are English by decision (research R10)
- No visual value is written outside `tokens.css`
- The player region and its panel must carry fully opaque fills, or contrast checks behind them
  turn incomplete and the suite stays green while checking nothing
- `react-router dev` caches `critical.css` across stylesheet changes, and a new import can bring
  `504 (Outdated Optimize Dep)`. Both are a dev-server restart
- Do not run `dotnet test` with `Audio:SeedDirectory` set: `ApiFixture` clears it so no test
  uploads 177 MB
