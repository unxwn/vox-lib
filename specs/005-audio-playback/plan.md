# Implementation Plan: Audio Playback

**Branch**: `feature/audio-playback` | **Date**: 2026-11-23 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/005-audio-playback/spec.md`

## Summary

Make vox-lib play audiobooks. A signed-in person starts a chapter from a book's page and hears
it through one native `<audio>` element that lives above the routes, so in-site navigation never
interrupts it. Custom controls, built from native buttons, a range input and a select, give skip,
chapter, position and speed; `navigator.mediaSession` puts the same actions on the lock screen and
headphones. The API authorises and returns a presigned GET valid for 15 minutes through a new
`IAudioStorage`; storage serves the bytes with Range; the client replaces an address before it
lapses or after a request with it fails, and resumes where it was. The listening position is kept
per account and book on the server, last write wins on the client's timestamp, saved every 15
seconds and at every point a page can be lost, with a `localStorage` queue for offline. For
development, one book's eight chapters are generated offline as MP3 stand-ins of their exact real
durations, with a spoken marker every minute.

Five things found in Phase 0 shape the plan more than the requirement list does.

**The development bucket would have made audio public.** `.devcontainer/seaweedfs-s3.json` gives
the `anonymous` identity `Read` on every bucket. Adding `vox-lib-audio` beside covers without
changing it would serve every recording unsigned, and every test of FR-010 would still pass,
because they all test signed URLs. The identity is narrowed to `Read:vox-lib-covers`, recording
keys are random rather than built from slugs, and the quickstart checks that an unsigned GET of a
recording is refused (research R3).

**The SDK signs `https://` for an `http://` endpoint.** Reproduced with AWSSDK.S3 4.1.2 against
the running SeaweedFS: with default settings the presigned URL has the wrong scheme; with
`Protocol` taken from the configured `ServiceUrl` it is accepted, `200` whole and `206` ranged.
SeaweedFS refuses an expired or altered signature with `403` even on a bucket anonymous callers
may read (research R2).

**Signed-in writes from the browser are probably already broken.** ASP.NET Core binds an
antiforgery token to the user; `frontend/src/api/account.ts` reuses the token issued before
signing in. Backend tests fetch a fresh token per request and cannot see it. Every position save
would be refused, and signing out after signing in without a reload very likely is today. The
first implementation task reproduces it, then fixes it once for both (research R8).

**An address can still lapse mid-chapter on some browsers.** Refreshing at pause, seek, chapter
start and lock-screen play covers the moments where a reload is inaudible, and the next chapter's
grant is fetched in the last minute so auto-advance never waits on the network with the screen
locked. A browser that opens a new range request mid-play after expiry gets one recovery, at the
cost of a brief rebuffer. That is a stated reading of the spec's "no audible interruption", with
a named fallback if the manual pass on iOS finds it audible (research R4).

**The stand-ins are cheap.** Measured here: the 3:04:56 chapter generates in about 32 seconds,
44 MB, within 59 ms of its declared length, with a CBR header that makes seeking to its last
minute exact. The whole book takes well under a minute in parallel at container create (R10).

Decisions the user may want to look at before tasks:

- A book is listenable only when **every** chapter has a recording (R6).
- Play/pause names its action («Відтворити»/«Пауза») instead of using `aria-pressed` (R14).
- `visibilitychange` is added to the requested `pagehide` as a save trigger (R8).
- `localStorage` replaces the IndexedDB plus Background Sync that `docs/ARCHITECTURE.md`
  proposed for offline positions; the document is updated (R8).
- An existing development database has to be reseeded once (R12).

## Technical Context

**Language/Version**: C# on .NET 10 for `backend/`; TypeScript 7.0 on Node 24 for `frontend/`.

**Primary Dependencies**: No new package on either side. `AWSSDK.S3` 4.1.2, already in
`VoxLib.Platform` for covers, presigns. React 19.3, React Router 8.5, Vite 8.3 unchanged; the
player is the platform's `HTMLAudioElement` and Media Session API, with howler.js rejected (R1).
The dev container image gains two Ubuntu 24.04 packages, `ffmpeg` 6.1.1 and `espeak-ng` 1.51.

**Storage**: PostgreSQL, one migration: `chapters.recording_key` (nullable, unique where present)
and a new `listening_positions` table keyed by account and book. One new private S3 bucket,
`vox-lib-audio`, reached through `IAudioStorage`. Two `localStorage` keys on the device: playback
speed and the pending position queue. Generated stand-ins in `.dev-recordings/`, gitignored.

**Testing**: xunit with `WebApplicationFactory<Program>` and real PostgreSQL for the grant, the
positions, the new book field, the seed and an extended no-exposure sweep; all run in CI because
presigning needs no storage. Playwright 1.65 with `@axe-core/playwright` 4.14 for the browser,
five new specs using route interception, the page clock, offline mode, two contexts and a wrapped
Media Session (R18). Node's built-in test runner for the Ukrainian time-in-words rules, added to
the CI `frontend` job without renaming it. Manual passes for screen readers, lock screens, iOS
speed and iOS recovery.

**Target Platform**: The same origin serving prerendered documents and a single-page fallback,
plus the storage origin the browser now reaches for audio as well as covers. iOS Safari with
VoiceOver and Android Chrome with TalkBack decide whether this is done; a desktop browser with a
screen reader completes the set.

**Project Type**: Web application, `backend/` and `frontend/`.

**Performance Goals**: Audio within 3 seconds of activation (SC-001) and of a seek anywhere in a
3:04:56 chapter (SC-002), on ordinary broadband. Both rest on CBR MP3 with an `Info` header and
storage-native Range; the API's share is one grant, computed without a network call. Load on the
API: one position write per 15 seconds per active listener and one grant per chapter or per 14
minutes.

**Constraints**: No audio byte through the API, no address valid longer than 15 minutes, no
service worker caching audio (Principle III). No audio for anonymous visitors, and no address or
derivable key in any public response (Principle IV, FR-011). Zero critical and zero serious axe
violations with the player present, signed in and out. The player never moves focus and announces
only chapter changes, the end of a book and errors. Fits 320 px and 400% zoom without covering
content. All copy Ukrainian. No visual value outside `tokens.css` (`check-design-tokens.mjs`).

**Scale/Scope**: Three API operations (one changed public response, one grant, one position
resource with GET and PUT). One migration. Two new orchestrator services. About ten new frontend
modules under `src/player/`, one new component on the book page, changes to sign-in and the
session menu. Five browser specs, four backend test classes and one extended. One generator
script. Five dev container and CI files touched. One book with eight chapters, 12:17:34, gets
stand-in audio.

No unresolved unknowns remain. Phase 0 is recorded in [research.md](./research.md).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

Evaluated against the six gates in `.specify/memory/constitution.md`.

**1. Accessibility.** PASS. This is the first feature where Principle I's media clause applies,
and every part of it is in [contracts/player.md](./contracts/player.md): every control native,
named in Ukrainian with what it acts on («Наступний розділ: {title}»); one polite live region
saying exactly five kinds of thing; focus never moved by the player; `navigator.mediaSession`
with all seven actions. Three risks have a defence rather than an assurance: a focused slider
re-announcing every second (frozen while focused, R14), a sticky bar covering content at zoom
(static below `30em`, `scroll-padding-bottom`, R13), and next/previous vanishing under focus
(`aria-disabled`, never removed, R14). The anonymous control is an enabled disclosure, which
changes `004`'s "no play control for visitors" for the reason the spec's assumptions give.

**2. Dependency rule.** PASS. `VoxLib.Model` gains `Storage/IAudioStorage.cs`,
`Listening/ListeningPosition.cs`, `Listening/IListeningPositionStore.cs`,
`Listening/RecordingGrant.cs`, a `RecordingKey` on `Chapter`, and `HasRecording` and
`IsAudioAudibleBy` on `Book`, and references nothing. The access rule is on the entity, as the
constitution's own example asks. `VoxLib.Orchestrator` holds `RecordingAccess` and
`ListeningProgress`, which own every rule the endpoints need: published only, chapter exists,
timestamp capped, chapter position mapped to id. `VoxLib.Dal` holds the store and the seeder,
`VoxLib.Platform` the S3 adapter, and `VoxLib.Api` names `.Dal` and `.Platform` only in
`Program.cs`. Handlers parse, call one service and shape the answer.

**3. Audio and access.** PASS by construction.

- No path moves bytes through the API: `IAudioStorage` has no read method (contract).
- No long-lived URL: the lifetime is a domain constant of 15 minutes, asserted on the issued URL.
- No audio without an account: the grant endpoint requires `SignedInPolicy`, and
  `Book.IsAudioAudibleBy` repeats the rule where a second caller would meet it.
- No service worker exists, and none is added. The browser's HTTP cache is kept out by
  `Cache-Control: no-store` on every object.
- The one gap found, a development bucket readable by anyone, is closed (R3).

**4. HTTP.** PASS. `GET /api/books/{slug}/chapters/{position}/recording` is a subresource of the
public chapter. `GET` and `PUT /api/account/listening-positions/{bookSlug}` are the account's own
resource, which inherits `noindex` and is where a future collection lands. All relative; the
frontend reaches them through the Vite proxy.

**5. Tests.** PASS. Each requirement names what proves it in the quickstart's table and in the
test list under Project Structure. The endpoint tests include the ones that are about absence:
nothing in any public response contains a key or a signature, and anonymous callers get no
grant.

**6. Abstractions.** PASS. Nothing from Principle VII's deferred list is adopted: no aggregate,
no events, no CQRS, no MediatR, no HLS. The raw SQL upsert is one statement in one store because
EF Core cannot express "write only if newer" atomically; it is not a pattern.

### Post-design re-check

All six gates still pass. Five places where the design reads a requirement rather than
satisfying its words literally, recorded so `/speckit-analyze` and the reviewer meet them as
decisions rather than discoveries:

**FR-029 against the play/pause control.** "Toggle controls (play/pause) MUST expose their current
state." The design exposes it through the name, «Відтворити» while paused and «Пауза» while
playing, and does not set `aria-pressed`, because "Відтворити, натиснуто" is ambiguous when spoken
and combining the two is wrong (R14). If the manual pass finds the name change unclear, the
alternative is a constant «Відтворення» with `aria-pressed`, and only one of the two.

**The edge case "no audible interruption" against address lifetime.** Proactive refresh covers
pause, seek, chapter change and lock-screen play; Chromium's single long response rarely needs a
second request. A browser that requests mid-stream after expiry gets one recovery with a short
rebuffer. Measured in manual pass 4 on iOS; the fallback (an API address that redirects to a fresh
signature) is designed and rejected for now in R4.

**FR-019 against the iOS lock screen.** iOS presents one pair of side buttons: with seek handlers
registered it shows the 10-second skips, not previous and next. All seven actions are registered;
headphones and other platforms reach the rest. The manual pass records what each platform shows
(R15).

**FR-035's "no network access".** Read as: generating, storing and playing the stand-ins needs no
network and no credentials. Building the container image needs the package mirror, as it already
does for everything else in it (R10).

**FR-018's 3× ceiling on iOS.** Not documented by Apple; checked in manual pass 3. If iOS mutes or
clamps above 2×, the select offers what the platform plays and the spec's range becomes a
platform statement (R16).

## Project Structure

### Documentation (this feature)

```text
specs/005-audio-playback/
├── spec.md
├── plan.md                    # this file
├── research.md                # R1 to R18
├── data-model.md              # chapter key, position table, grant, client state, localStorage
├── quickstart.md              # setup, reseed, storage checks, SC table, manual passes
├── contracts/
│   ├── listening.yaml         # hasRecording, grant, listening position (OpenAPI 3.1)
│   ├── audio-storage.md       # IAudioStorage, configuration, bucket privacy, seeding
│   ├── player.md              # book page states, player region, announcements, media session
│   └── dev-recordings.md      # the generator's input, output and guarantees
├── checklists/requirements.md
└── tasks.md                   # /speckit-tasks, not created here
```

### Source Code (repository root)

```text
backend/src/
├── VoxLib.Model/
│   ├── Book/Book.cs                              # + HasRecording, IsAudioAudibleBy
│   ├── Book/Chapter.cs                           # + RecordingKey
│   ├── Storage/IAudioStorage.cs                  # new
│   └── Listening/                                # new
│       ├── ListeningPosition.cs                  # Record(...) caps the timestamp
│       ├── IListeningPositionStore.cs
│       └── RecordingGrant.cs                     # Lifetime = 15 min
├── VoxLib.Orchestrator/Listening/                # new
│   ├── RecordingAccess.cs                        # grant outcomes
│   └── ListeningProgress.cs                      # read and record
├── VoxLib.Dal/
│   ├── Book/ChapterDao.cs, Book/BookMapping.cs   # + RecordingKey
│   ├── Listening/ListeningPositionDao.cs         # new
│   ├── Listening/ListeningPositionStore.cs       # new, conditional upsert
│   ├── Persistence/VoxLibDbContext.cs            # + mapping
│   ├── Persistence/Migrations/*_RecordingsAndListeningPositions.cs
│   └── Seed/
│       ├── books.json, CatalogueSeeder.cs        # + recordingKey
│       ├── RecordingSeeder.cs                    # new
│       └── generate-recordings.sh                # new
├── VoxLib.Platform/Storage/
│   ├── AudioStorageOptions.cs                    # new
│   └── S3AudioStorage.cs                         # new
└── VoxLib.Api/
    ├── Book/Contracts/Responses/BookDetail.cs    # + HasRecording
    ├── Book/BookEndpoints.cs                     # maps it
    ├── Listening/                                # new
    │   ├── ListeningEndpoints.cs                 # grant, position GET and PUT
    │   ├── NoStoreFilter.cs                      # Cache-Control and X-Robots-Tag
    │   └── Contracts/{Requests,Responses}/…
    ├── Program.cs                                # registrations, RecordingSeeder at startup
    └── appsettings.json, appsettings.Development.json   # + Audio

backend/tests/VoxLib.Api.Tests/
├── Listening/RecordingAccessTests.cs             # 401, 404 x3, URL shape, headers, one key
├── Listening/ListeningPositionTests.cs           # round trip, isolation, validation, antiforgery
├── Listening/ListeningPositionOrderTests.cs      # older ignored, future capped, cascade
├── Catalogue/RecordingAvailabilityTests.cs       # hasRecording true for one book only
├── Catalogue/NoAudioExposureTests.cs             # + key and signature tokens
├── Catalogue/CatalogueSeedTests.cs               # eight chapters, 44 254 s, keys unique
└── Infrastructure/ApiFixture.cs                  # clears Audio:SeedDirectory

frontend/
├── src/player/                                   # new
│   ├── PlayerProvider.tsx                        # the one <audio>, state machine, context
│   ├── usePlayer.ts
│   ├── Player.tsx                                # the region
│   ├── PositionSlider.tsx
│   ├── PlayerChapterList.tsx
│   ├── recordingAccess.ts                        # grants, deadline, recovery, prefetch
│   ├── positionSync.ts                           # triggers, keepalive, queue, flush
│   ├── mediaSession.ts
│   ├── playbackRate.ts
│   └── timeInWords.ts                            # Ukrainian plurals, nominative and genitive
├── src/api/listening.ts                          # new
├── src/api/account.ts                            # token per identity, retry once
├── src/api/schema.d.ts                           # regenerated
├── src/components/ListenControl.tsx              # new: disclosure, offer, live toggle
├── src/components/ChapterList.tsx                # start buttons, current marker
├── src/components/SessionMenu.tsx                # save before sign-out
├── src/routes/book.tsx                           # listening area, focus from sign-in
├── src/routes/sign-in.tsx                        # returnTo
├── src/root.tsx                                  # PlayerProvider, region, live region
├── src/styles/player.css, src/styles/tokens.css
├── tests/a11y/player.spec.ts                     # P1
├── tests/a11y/player-controls.spec.ts            # P2 on the page
├── tests/a11y/player-media-session.spec.ts       # P2 lock screen actions
├── tests/a11y/player-recovery.spec.ts            # expiry and failed requests
├── tests/a11y/listening-position.spec.ts         # P3
├── tests/unit/timeInWords.test.ts                # Node's built-in test runner
└── package.json                                  # + test:unit

.devcontainer/Dockerfile                          # + ffmpeg, espeak-ng
.devcontainer/post-create.sh                      # + generate-recordings.sh
.devcontainer/docker-compose.yml                  # + vox-lib-audio bucket
.devcontainer/seaweedfs-s3.json                   # anonymous: Read:vox-lib-covers
.github/workflows/ci.yml                          # + unit step in the frontend job
.gitignore                                        # + .dev-recordings/
docs/ARCHITECTURE.md                              # player decision, offline queue, adapter name
CLAUDE.md                                         # gotchas: reseed, SDK scheme, token identity
```

**Structure Decision**: The existing five-project backend and the existing frontend, unchanged in
shape. Listening is a new feature folder in each backend project (`Listening/`), beside `Book/`
and `Account/`, because it is about a person and a book together and belongs to neither.
`IAudioStorage` sits beside `ICoverStorage` in `Storage/`. On the frontend everything stateful
about playback is in `src/player/`, mounted once in `root.tsx` above the routes; the book page and
the session menu reach it through `usePlayer()`.

## Complexity Tracking

No constitution violations. Nothing to justify.
