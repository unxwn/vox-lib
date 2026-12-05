# Phase 0 Research: Audio Playback

**Feature**: `specs/005-audio-playback/` | **Date**: 2026-11-23

Every unknown in the plan's Technical Context is resolved below. Five findings were taken from
the running system rather than from documentation, because they decide the design and the
documentation does not say what this repository actually does:

- SeaweedFS 4.46 refuses an expired or tampered presigned URL with `403`, even on a bucket that
  anonymous callers may read, and answers `206` to a ranged presigned GET (R2).
- AWSSDK.S3 4.1.2 signs a URL that SeaweedFS accepts, but writes `https://` into it whatever
  scheme `ServiceURL` has (R2).
- The development storage gives the `anonymous` identity `Read` on **every** bucket, so a new
  audio bucket would be public the moment it was created (R3).
- The longest stand-in chapter (3:04:56) is generated in about 32 seconds and lands within 59 ms
  of its declared duration (R10).
- The frontend reuses an antiforgery token issued before signing in, and ASP.NET Core binds the
  token to the user, so any state-changing request a signed-in page makes with it is refused
  (R8).

## R1. Player engine: the native `<audio>` element, not howler.js

**Decision**: One native `HTMLAudioElement`, created once per page load and never replaced,
driven by custom controls and by `navigator.mediaSession`. No playback library.

**Rationale**: howler.js has two modes and neither earns its place.

- **Web Audio mode decodes the whole file into memory before it can play.** `decodeAudioData`
  produces 32-bit float PCM at the context's sample rate, typically 48 kHz. The longest chapter
  of «Стратегія і тактика лідерства» is 11 096 seconds, so one chapter is
  11 096 × 48 000 × 4 bytes ≈ **2.1 GB** of mono PCM, and nothing plays until all 44 MB of MP3
  have downloaded. Seeking near the end (SC-002) would wait for the full download. That mode
  is unusable for audiobooks, not merely heavy.
- **HTML5 mode is a wrapper around the same `HTMLAudioElement`.** What it adds (sprites, fades,
  a pool of elements, a codec table) is irrelevant to one long spoken track, and the pool works
  against R5: an element that was unlocked by a gesture has to be the one that keeps playing.
  It does not manage `navigator.mediaSession`, which the constitution makes mandatory, so that
  code is ours either way.

The native element gives everything the spec asks for directly: HTTP Range streaming, so seeking
fetches only the bytes it needs; `playbackRate` with `preservesPitch` (FR-018); background
playback and lock screen integration through the Media Session API (FR-019, FR-020); and no
dependency to keep patched.

Verified in the Playwright Chromium (HeadlessChrome 158): `canPlayType('audio/mpeg')` is
`probably`, `navigator.mediaSession.setPositionState` exists, `preservesPitch` is supported.

**Alternatives considered**: howler.js (above). Media Source Extensions with `fetch`, which
would let the client re-sign a URL invisibly mid-stream (R4), rejected for this feature: MP3 in
MSE is unevenly supported, iOS needs `ManagedMediaSource` with its own rules, and the whole
buffering pipeline becomes ours. It returns alongside HLS when adaptive bitrate is needed, as
`docs/ARCHITECTURE.md` already records for HLS.

**Recorded in `docs/ARCHITECTURE.md`** (section 2, the Audio Player row and a decision
paragraph), as the plan's input asked.

## R2. Issuing the address: presigned GET, 15 minutes, computed without a network call

**Decision**: `IAudioStorage.SignedUrl(recordingKey, lifetime)` in `VoxLib.Model/Storage/`,
implemented by `S3AudioStorage` in `VoxLib.Platform/Storage/` with
`AmazonS3Client.GetPreSignedURLAsync`. The lifetime is a domain constant,
`RecordingGrant.Lifetime = 15 minutes`, passed in by the orchestrator so the adapter never owns
the rule. The request's `Protocol` is taken from the scheme of `Audio:ServiceUrl`.

**Rationale**: Presigning is pure computation over the credentials and the clock. It touches no
network, so issuing a grant cannot fail because storage is slow, and endpoint tests can verify
the URL's shape in CI, where no storage runs.

Measured against the dev container's SeaweedFS 4.46 with a hand-rolled SigV4 signer
(`node`, since the container's Python is the minimal build without `hmac` or `http`), using a
5-second lifetime:

| Request                                | Result                    |
| -------------------------------------- | ------------------------- |
| fresh, no Range                        | `200`, 7008 bytes         |
| fresh, `Range: bytes=0-99`             | `206 bytes 0-99/7008`     |
| signature altered                      | `403`                     |
| unsigned (covers bucket is public)     | `200`                     |
| after 7 s, past `X-Amz-Expires=5`      | `403`                     |
| signed 16 min ago with a 900 s expiry  | `403`                     |

An expired or altered signature is refused even on a bucket that anonymous callers may read:
SeaweedFS does not fall back to anonymous access when a signature is present and wrong. Range
works on a presigned GET.

Then with AWSSDK.S3 4.1.2, the version `VoxLib.Platform` already references, configured exactly
as `S3CoverStorage` configures it (`ForcePathStyle`, `AuthenticationRegion = "auto"`):

```
protocol=default: https://localhost:9000/vox-lib-covers/covers/...?X-Amz-Expires=900&...
protocol=HTTP:    http://localhost:9000/vox-lib-covers/covers/...?X-Amz-Expires=900&...
```

**The SDK writes `https://` by default even when `ServiceURL` is `http://`.** The `http` URL it
signs is accepted by SeaweedFS (`200`, and `206` for a range). So the adapter sets
`Protocol` from `new Uri(ServiceUrl).Scheme`, never from the environment name, which would be a
development-only branch in a production adapter. The endpoint test asserts the issued URL's
scheme, host and path against configuration, so a regression here fails in CI.

**Cloudflare R2 in production**: presigned URLs work only on the S3 API endpoint
(`https://<account>.r2.cloudflarestorage.com`), not on a custom domain or `r2.dev`. So for audio
there is one address, `Audio:ServiceUrl`, used both to sign and by the browser to fetch, unlike
covers, which have a separate `PublicBaseUrl`. The audio bucket has no public access at all. The
API's audio credentials in production should be an R2 token scoped to **Object Read only** on
that bucket: a presigned URL can never do more than its signer, and the seeder that needs write
access never runs in production (R11).

**Alternatives considered**: Signing on every request through a stable API address that answers
`302` to a fresh presigned URL (R4 explains why it is rejected). CloudFront-style signed cookies,
which R2 does not offer. A token checked by a Worker in front of R2, which adds a component for
no gain over presigning.

## R3. The development bucket must be made private before audio exists

**Decision**: `.devcontainer/seaweedfs-s3.json` gives `anonymous` the action
`Read:vox-lib-covers` instead of `Read`. `storage-setup` in `docker-compose.yml` also creates
`vox-lib-audio`. Recording keys are random (`recordings/<uuid>.mp3`), not derived from the slug.

**Rationale**: Today the anonymous identity reads every bucket. Creating `vox-lib-audio` beside
it without changing that would make every stand-in recording public at
`http://localhost:9000/vox-lib-audio/<key>`, and every test of FR-010 would still pass, because
they would all be testing signed URLs. SeaweedFS accepts bucket-scoped actions in the form
`Action:bucket`.

Random keys are defence in depth for exactly this class of mistake: if a bucket is ever
misconfigured as public, a key built from a slug and a chapter number is guessable from the
catalogue, which FR-011 forbids in spirit; a UUID is not. Keys are committed in `books.json`
for the one development book, and production keys will come from ingestion, which is out of
scope.

**Verification** (quickstart): an unsigned GET of an audio object answers `403` while an
unsigned GET of a cover still answers `200`.

**Alternatives considered**: A second SeaweedFS instance for private data (heavier, and the
problem is one line of configuration). Leaving the dev bucket public "because it is only
development", which would let a missing signature go unnoticed until R2.

## R4. Keeping playback alive past a 15-minute address

**Decision**: The client treats an address as disposable and replaces it at moments where
replacing it is inaudible, and as a recovery when a request fails.

1. **Relative expiry.** The grant response carries `expiresInSeconds`, not a timestamp. The
   client records its own deadline as `performance.now() + expiresInSeconds × 1000 - 60 000`,
   so a device whose wall clock is wrong still refreshes on time.
2. **Proactive refresh where a reload cannot be heard.** Before starting a chapter (always a
   fresh grant), before resuming after a pause, before a seek, and before the lock screen's
   play: if the deadline has passed, a fresh grant is fetched, `src` replaced, `currentTime`
   restored, and only then does the action proceed.
3. **Reactive recovery.** On the element's `error` event (any `MediaError` except
   `MEDIA_ERR_ABORTED`), and on `waiting` or `stalled` once the deadline has passed, the player
   fetches a fresh grant, sets `src`, seeks to the last known position and resumes **only if it
   was playing**. One attempt per failure; a second failure marks the chapter as unplayable and
   announces it (the spec's "recording is missing or unreadable" edge case). A successful
   `playing` event resets the budget.
4. **The next chapter is granted ahead of time.** In the last 60 seconds of a chapter the next
   chapter's grant is fetched, so `ended` can switch `src` and call `play()` with no network
   wait. On a locked phone the page may be suspended once audio stops, and an `ended` handler
   that first waits for a fetch is how auto-advance silently fails on the lock screen.
5. **`401` from the grant endpoint** means the session ended elsewhere: the player stops, says
   so, and offers sign-in with a return to the current page (spec edge case "Session ends while
   listening").

**Rationale**: A media element checks the signature only when it opens a request. Chromium
typically reads a whole chapter through one open-ended `Range: bytes=N-` response and never
needs a second request in uninterrupted play; Safari issues further ranged requests as it
buffers. So an expired address bites only on a new request: after a pause, a seek, or a buffer
refill on Safari. Items 2 and 4 cover the first two invisibly. Item 3 covers the third at the
cost of one rebuffer of roughly the time to open a new request.

That residual cost is stated rather than hidden. The spec's edge case asks for "no audible
interruption"; the plan's reading, recorded in the post-design check, is that a recovery happens
at most once per address lifetime, only on browsers that request mid-stream, and is measured in
the manual pass on iOS Safari. If it is audible there, the fallback below is the change to make.

**Alternatives considered**:

- **A stable API address that answers `302` to a freshly signed URL.** Every new range request
  would be re-authorised and re-signed, so expiry could never bite. Rejected: Chromium's media
  cache records the redirect target and sends later range requests straight to it, so the
  expired-signature case reappears exactly where it was meant to vanish; it puts the API on the
  path of every media request; and it changes the shape Principle III describes ("returns a
  short-lived signed URL"). Kept as the fallback if iOS recovery proves audible.
- **Refreshing mid-play on a timer.** Replacing `src` on a playing element always produces a
  gap, so this would make the interruption certain rather than rare.
- **Lifetimes longer than 15 minutes.** FR-010 sets the ceiling.
- **MSE** (R1).

## R5. One element, unlocked inside the gesture

**Decision**: `PlayerProvider` renders a single `<audio>` element once the page has hydrated,
outside every route, and never unmounts it. The first activation of a listen control calls
`audio.play()` synchronously inside the click handler (its rejection, with no source yet, is
caught and ignored), and only then fetches the grant, sets `src` and plays.

**Rationale**: The grant is fetched after the click, so the real `play()` runs after an `await`.
WebKit honours a gesture for media only briefly; calling `play()` on the element inside the
gesture removes its user-gesture restriction for that element, and later programmatic `play()`
calls on the same element succeed: after a URL refresh, on auto-advance, and from lock screen
handlers. A second element, or a replaced one, starts locked again. The element sits outside
`<Outlet />` so route changes never unmount it (FR-003); it is not rendered in prerendered
documents, and an `<audio>` without `controls` is neither visible nor in the accessibility tree.

The element carries no `crossorigin` attribute. Without it the browser fetches media in
`no-cors` mode, so the storage origin needs no CORS configuration, and nothing reads the bytes
from script.

**Alternatives considered**: Fetching the grant on page load so `play()` can run inside the
gesture: wasteful for every visit that does not listen, and still wrong after a pause longer
than 15 minutes. Creating `new Audio()` per chapter: each one starts locked on iOS.

## R6. Whether a book can be listened to: one flag, derived from every chapter

**Decision**: The recording reference lives on the chapter (`chapters.recording_key`, nullable,
unique where present). The domain derives `Book.HasRecording` as "has at least one chapter and
every chapter has a recording". The wire carries that single flag, `hasRecording`, on
`BookDetail`. A book with some chapters recorded and others not is shown as not yet available.

`Book.IsAudioAudibleBy(Listener listener)` is added as `IsListed && HasRecording &&
listener.IsSignedIn`: the method the constitution and `docs/ARCHITECTURE.md` both cite as the
example of a rule on an entity, and which the code does not have yet.

**Rationale**: A partially recorded book is an ingestion state, and ingestion is out of scope.
Treating it as unavailable keeps every player rule simple: next and previous follow the whole
chapter list, auto-advance never meets a hole, and the chapter list never needs a per-row
"no recording" state. The spec's edge case about one chapter that "is missing or unreadable" is
the runtime failure in R4 item 3 (the row says a recording exists, the object does not play),
and that case is handled per chapter.

The flag reveals that a recording exists and nothing about where. FR-011 forbids an address or
anything an address can be derived from, which a boolean is not. The field is named so that it
contains none of the tokens `NoAudioExposureTests` already forbids (`audio`, `stream`, `mp3`
and so on), and those tests gain the tokens that would mean a real leak: `x-amz`, `signature`,
`recordings/`, `recordingkey`, `recording_key`.

**Alternatives considered**: A per-chapter `hasRecording` on the wire, which pushes skip logic
into the player for a state nothing produces yet. Storing the key on the book with a byte offset
per chapter, which contradicts "one chapter is one recording" in the spec's entities.

## R7. Storing the listening position: last write wins, in one statement

**Decision**: Table `listening_positions`, primary key `(account_id, book_id)`, with
`chapter_id`, `offset` (`interval`), `is_finished`, `updated_at` (the client's time, capped) and
`received_at` (the server's). The write is one conditional upsert:

```sql
INSERT INTO listening_positions (...) VALUES (...)
ON CONFLICT (account_id, book_id) DO UPDATE SET ...
WHERE listening_positions.updated_at < EXCLUDED.updated_at
```

issued as raw SQL from `ListeningPositionStore` in `VoxLib.Dal`, because EF Core has no upsert.
Before the write, `ListeningPosition.Record(...)` in `VoxLib.Model` caps `updatedAt` at the
server's current time.

Resources:

- `GET /api/account/listening-positions/{bookSlug}` returns the caller's position or `404`.
- `PUT /api/account/listening-positions/{bookSlug}` returns `204` whether the write was applied
  or superseded.

Both identify the chapter by its `position`, the number the wire already uses; the store maps it
to `chapter_id`.

**Rationale**:

- **One statement settles races.** Two devices saving within milliseconds of each other cannot
  interleave a read and a write. The same reason the accounts table relies on a unique index.
- **Capping future timestamps neutralises a fast clock.** A device an hour ahead would otherwise
  win every comparison for an hour and pin the position. Capping at server time keeps queued
  offline positions (which are in the past) ordered correctly. A device whose clock is slow can
  still lose a write it should win; fixing that needs server-assigned order, which defeats
  offline queueing. Accepted and recorded; the spec's normal case is one person on two devices
  minutes or hours apart.
- **`chapter_id` with `ON DELETE CASCADE`** gives the spec's edge case "saved position in a
  chapter that no longer exists" for free: the row goes, and the page offers to start rather
  than continue. `account_id` and `book_id` cascade likewise.
- **`204` for both outcomes**: the caller cannot act on the difference, and a `pagehide` request
  never reads its response.
- **Under `/api/account/`** because a position is the account's, not the book's. It inherits
  `X-Robots-Tag: noindex` from the existing middleware, and it is where a future "continue
  listening" collection (`GET /api/account/listening-positions`) lands without a new prefix.
- **Offset in whole seconds on the wire**, like `runningTimeSeconds`. FR-022 allows 30 seconds
  of loss, so sub-second precision buys nothing.

**Alternatives considered**: Server-assigned timestamps (breaks offline queueing). Event log of
positions (Principle VII; nothing reads history). Redis write coalescing (ARCHITECTURE notes it
as a later option; one indexed upsert per 15 seconds per listener does not need it).

## R8. When the position is saved, and what happens offline

**Decision**:

- **Triggers**: every 15 seconds while playing (skipped when nothing changed), on pause, on
  chapter change (the new chapter at offset 0), on `pagehide`, and additionally on
  `visibilitychange` to `hidden`. The last two use `fetch(..., { keepalive: true })`.
- **Offline queue**: a `localStorage` entry, `voxlib.pendingPositions`, holding at most one
  position per account and book (the newest), each with its original client `updatedAt`. A save
  that fails for a network reason or a `401` goes into it. It is flushed on the `online` event and
  at startup once the session is known, and only entries for the account now signed in are sent.
  Signing out on this device flushes, then drops that account's entries.
- **Antiforgery**: the token is fetched afresh when the session becomes signed in, and a `400`
  carrying the antiforgery problem is retried once with a new token.

**Rationale**:

- 15 seconds gives a worst case of 15 seconds lost on an abrupt stop, half of FR-022's budget.
- `visibilitychange` is added to the requested `pagehide` because on mobile it is the last event
  reliably delivered before a backgrounded page is discarded; `pagehide` alone misses the case
  SC-009 measures. It costs one listener.
- **`localStorage`, not IndexedDB with Background Sync** as `docs/ARCHITECTURE.md` proposed.
  The queue must be written inside `pagehide`, and `localStorage` is synchronous while IndexedDB
  is not, so an IndexedDB write started there may never complete. Background Sync needs a service
  worker, which this site does not have, and Safari does not implement it, which matters for a
  VoiceOver audience. The payload is a few hundred bytes. `docs/ARCHITECTURE.md` is updated to
  match.
- **Antiforgery tokens are bound to the user.** ASP.NET Core embeds the identity in the request
  token and refuses it when the current user differs. `antiforgeryToken()` in
  `frontend/src/api/account.ts` reuses any `XSRF-TOKEN` cookie it finds, and a visitor who signs
  in on this page still holds the token issued while anonymous. The backend tests never notice,
  because `AccountApiFixture` fetches a fresh token for every request. Every `PUT` this feature
  makes would be refused, and the same defect very probably breaks signing out after signing in
  without a reload today. The first implementation task reproduces it before fixing it.

**Alternatives considered**: `navigator.sendBeacon` (cannot set the antiforgery header and can
only `POST`). Saving on `timeupdate` (four times a second). IndexedDB (above).

## R9. Headers and limits on the new endpoints

**Decision**: The grant endpoint and both position endpoints send `Cache-Control: no-store` and
`X-Robots-Tag: noindex`. None of them is attached to the `account-by-client` rate limit policy.
All three require `AccountDefaults.SignedInPolicy`, which `002-user-accounts` registered and
attached to nothing precisely so that this feature could.

**Rationale**: A grant is personal and expires, so no cache may keep it. The position endpoints
get `noindex` from the existing `/api/account` middleware; the grant endpoint lives under
`/api/books/` and sets it itself. The account limiter allows 100 requests per 15 minutes per
client address: one listener saving every 15 seconds already makes 60, and two listeners behind
one home router would be refused. The limiter exists to slow down guessing credentials, which
none of these endpoints accepts.

## R10. Generating the development stand-ins

**Decision**: `backend/src/VoxLib.Dal/Seed/generate-recordings.sh` reads `books.json` with
`jq`, and for every chapter carrying a `recordingKey` produces `.dev-recordings/<key>` at the
repository root: an MP3, CBR 32 kbps, mono, 22.05 kHz, exactly the chapter's
`runningTimeSeconds` long. Content: a sine tone at 220 Hz and volume 0.03 under a spoken marker
at the start of every minute, "Part 1, chapter 1. Minute 12.", minute 0 saying only
"Part 1, chapter 1.". Voice: `espeak-ng -v en-us`. The markers were first
Ukrainian (`-v uk`) and sounded poor; English was chosen on listening, since the markers are a
development aid and not product content. One `ffmpeg` process per chapter pads each marker to 60 seconds,
concatenates them, mixes the tone, trims to the exact duration and encodes. Chapters are
generated in parallel. A chapter is regenerated only when its file is missing or a sidecar
records a different spoken label or duration.

`ffmpeg` and `espeak-ng` are added to `.devcontainer/Dockerfile`; `post-create.sh` runs the
script and only warns if it fails.

**Measured** in this container (20 cores, Ubuntu 24.04 packages: ffmpeg 6.1.1, espeak-ng 1.51)
for the longest chapter, «Частина 1, розділ 1», 11 096 s:

| Step                                    | Time     |
| --------------------------------------- | -------- |
| 185 markers with `espeak-ng`            | 2.1 s    |
| pad, concat, mix, trim, encode          | 29.6 s   |
| decode the last 30 s after `-ss 11066`  | 0.3 s    |

Output: 44 384 462 bytes, `duration=11096.058776`, `bit_rate=32000`, an `Info` (CBR) header.
The whole book is 44 254 s, about 4 times the longest chapter, so roughly two minutes run
sequentially and well under one minute in parallel; about 177 MB on disk.

**Rationale**:

- **Exact durations** (FR-038, SC-010) because they are what exercises a three-hour chapter,
  seeking near its end and a 15-minute address in development as in production. Trimming the
  mixed signal to the declared length and encoding once gives 59 ms of drift from MP3 framing,
  and the player uses the element's own `duration` anyway (spec assumption).
- **One encode per chapter, not one per minute.** Concatenating separately encoded MP3 segments
  adds encoder delay and padding at every join: about 50 ms of drift per minute and a click at
  each marker.
- **CBR with an `Info` header** because browsers estimate a seek's byte offset from the bitrate.
  That is exact for CBR and approximate for VBR, which is what makes a seek near the end of a
  long chapter land where it was asked (SC-002).
- **32 kbps mono** sits in the speech range `docs/ARCHITECTURE.md` gives, and the spoken marker
  stays intelligible at 22.05 kHz, the rate `espeak-ng` produces natively.
- **Offline.** No step contacts a network or a speech service, which is how FR-035's "no network
  access and no credentials" is read: the tools come with the image, and generating, storing and
  playing need nothing else.
- **Output inside the repository's bind mount**, gitignored, because `/workspaces/vox-lib` is
  the only persistent path that is not a volume (CLAUDE.md). A rebuild finds the files and skips
  generation.

**Alternatives considered**: Committing generated audio (FR-036 forbids it). A cloud voice
(network and credentials). Silence with no markers (FR-037 needs position by ear). Opus, which
`docs/ARCHITECTURE.md` notes is better for speech: the user chose MP3 for the stand-ins, and MP3
is the format every target browser and lock screen handles without exception.

## R11. Getting the stand-ins into storage: like covers, from the API

**Decision**: `RecordingSeeder` in `VoxLib.Dal/Seed/`, run at API startup after `CoverSeeder`,
walks the directory named by `Audio:SeedDirectory` and uploads every file the bucket does not
already hold, or holds an older copy of, through `IAudioStorage.StoredAtAsync` and `PutAsync`, with `Content-Type:
audio/mpeg` and `Cache-Control: no-store`. The setting exists only in
`appsettings.Development.json`; empty means the seeder does nothing. Test fixtures clear it.

**Rationale**: It is the cover pattern, and the reason that pattern guards per object applies
with more force here: the database, the bucket and the generated files have three separate
lifetimes. A bucket emptied while the files survive is refilled on the next API start, with no
manual step and no dependence on storage being up during `post-create.sh` (the `app` service does
not wait for `storage`). Storage being unreachable is logged and swallowed, as for covers.

`Content-Type` matters because Safari refuses media served with a generic type. `no-store` keeps
the browser's HTTP cache from holding chapters (FR-013).

**Alternatives considered**: Uploading from the generation script, using
curl's SigV4 signing: simpler wiring, but an emptied bucket would stay empty until the next
container create. Embedding the files like covers: 177 MB in an assembly.

## R12. An existing development database keeps its old catalogue

**Decision**: Documented as a one-time step in the quickstart: truncate `books` and `authors`
with `CASCADE` and restart the API, which then seeds the new chapters and recording keys.

**Rationale**: `CatalogueSeeder` seeds only an empty catalogue, deliberately, so a database
someone edited is left alone. The development volume already holds «Стратегія і тактика
лідерства» as one 10:40:00 chapter with no recording. Accounts survive the truncation; their
listening positions cascade away, which is correct since they referenced the old chapters.
Tests and CI create a fresh database per run and are unaffected.

**Alternatives considered**: A data migration (seed content is not schema, and tests seed
separately). Teaching the seeder to reconcile (an administrative feature in disguise).

## R13. Where the player lives on the page

**Decision**: A `<section aria-label="Програвач">` rendered by `root.tsx` between `</main>` and
`<SiteFooter />`, present only once something has been played in this visit (FR-004). Visually
`position: sticky; bottom: 0`, so it stays at the bottom of the viewport. Below a viewport height
of `30em` (which 400% zoom on a 1024-pixel-high window reaches) it becomes `position: static`.
While it is sticky, the document gets `scroll-padding-bottom` equal to the player's height.

**Rationale**:

- A named `section` is a region landmark, which is what FR-004's "reachable by landmark
  navigation" means.
- After `main` in source order, so a keyboard user reaches the page's content before the
  player's controls, and the skip link keeps working as it does.
- Sticky rather than fixed: when scrolled to the end, the player sits in flow and covers nothing.
  `scroll-padding-bottom` keeps a focused element from being scrolled underneath it (WCAG 2.4.11).
  At short viewports a pinned bar would take most of the screen, so it stops pinning. That is how
  FR-033's "does not cover any page content" at 400% zoom is met.
- The player's live region is rendered empty from hydration onward, outside the player section,
  because a live region added at the moment it first speaks is often missed (the same reason
  `StatusRegion` exists).

**Alternatives considered**: Between the header and `main` (every page gains a block of controls
before its content). A fixed bar (covers content at zoom). A second skip link to the player: not
added; landmark navigation reaches it, and while on a book's page its main control already drives
the player (FR-040). Revisit after the manual pass.

**Amendment (2026-11-24): fixed, with the body padded, replaces sticky.** A sticky bar between
`main` and the footer parks above the footer at the end of the page, so the footer is pushed below
the bar's resting place and the bar's height depends on where the reader has scrolled. A fixed bar
was rejected above because it covers content at the end of the page; a bottom padding on the body
equal to the bar's measured height removes that reason, because the last of the page, the whole
footer included, now scrolls clear of the bar. So the bar is `position: fixed`, the body gets that
padding (inside its `100dvh` minimum, so a short page docks its footer just above the bar), and
`scroll-padding-bottom` still keeps focused content out from under it. Nothing changes below
`30em`: the bar is static in flow, with no padding. With no player there is no padding at all.
The DOM order, and so the landmarks and the tab order, is unchanged. The bar's height is also
fixed now, by a token, rather than following the cover's proportions.

## R14. Control semantics

**Decision**:

- **Play/pause** is one native `<button>` whose name is the action it will perform:
  «Відтворити» while paused, «Пауза» while playing. It does not use `aria-pressed`.
- **Position** is `<input type="range">` with `step="10"`, so arrows (and a screen reader's
  increment and decrement) move 10 seconds. `PageUp`/`PageDown` move 60 seconds, handled
  explicitly; `Home` and `End` are native. `aria-valuetext` is the elapsed and total time in words
  («12 хвилин 30 секунд з 45 хвилин»). **While the slider has focus, playback does not update its
  value.**
- **Speed** is a native `<select>` labelled «Швидкість відтворення», options 0,5 to 3 in steps of
  0,25.
- **Previous and next** stay in the document and use `aria-disabled="true"` when there is no
  chapter to go to, with a name that says so; they are never removed.
- **Layout like a music app**: a compact bar (cover, titles, play/pause, position) and one
  disclosure, «Розгорнути програвач» (`aria-expanded`), opening a panel with skip, chapter, speed
  and the chapter list (one button per chapter, `aria-current="true"` on the one loaded). Buttons
  are icons with the name in `aria-label`, which is fine for assistive technology because the
  name is the label; there is no visible text for the name to disagree with.
- No single-key shortcuts anywhere (FR-032).

**Rationale**:

- A label that names the action exposes the state by construction, and is the pattern accessible
  media players converge on. `aria-pressed` on a play button is ambiguous when spoken ("Відтворити,
  натиснуто": is it playing, or is the button stuck?), and combining it with a changing label is
  wrong outright. This is how FR-029 is met; the plan's post-design check records it as a reading.
- A focused slider whose value changes every second is announced every second by some screen
  readers, which breaks FR-030. Freezing it while focused removes the source.
- `step="10"` makes assistive technology's increment useful; with `step="1"` a VoiceOver swipe
  would move one second.
- `PageUp`/`PageDown` are handled explicitly because the browser default is a tenth of the range,
  which is 18 minutes on the longest chapter.
- A native `<select>` is the most robust control for a short set of values on every platform, and
  announces its new value on change, which covers "the chosen speed is announced" (FR-018) without
  a live region.
- Removing next when the last chapter starts would drop focus to `<body>` if it was focused,
  which FR-031 forbids. `aria-disabled` keeps it focusable and explains why it does nothing,
  which covers the single-chapter edge case too.

**Amendment (2026-12-05), after the design canvas.** The owner chose bar variant B and a
full-screen expanded view in place of the `60vh` panel. Three readings keep this section's
decisions intact. Speed stays a native `<select>`, styled as a pill with a gauge icon rather than
replaced by a custom menu, because the objection was to its look, not its behaviour. The expanded
view covers the page, so the page behind it is made `inert` rather than left reachable; that is
what a covering view owes a keyboard and screen reader user, and it lets focus stay on the toggle
(FR-031) instead of moving into a modal dialog. The position slider moves from the bar into the
view, where it has the width a three-hour chapter needs; the bar shows progress as a purely
visual line.

## R15. Media Session

**Decision**: `MediaMetadata` with `title` = chapter title, `artist` = author names, `album` =
book title, `artwork` = the cover's prepared widths (160 and 320, WebP). Action handlers: `play`,
`pause`, `seekbackward` and `seekforward` (10 s), `previoustrack`, `nexttrack`, `seekto`.
`setPositionState` on `loadedmetadata`, `ratechange`, `seeked`, `play` and `pause`.
`playbackState` mirrors the element.

**Rationale and stated limits** (all verified only in the manual pass, SC-007):

- iOS shows one pair of side buttons on the lock screen. When both seek and track handlers are
  registered it shows the 10-second skips, not previous and next. Both are registered; the
  platform decides. FR-019's list is read as "every action the platform's controls can present",
  and the manual pass records what each platform shows.
- Some lock screens do not show `album`. If the manual pass finds the book title missing on one,
  it moves into `artist` («Джоко Віллінк · Стратегія і тактика лідерства»).
- Artwork is WebP; current iOS and Android decode it. If a lock screen shows no art, the fix is a
  JPEG width, which is a seeding change.
- Headphone buttons reach the page only as these actions, which is why FR-020 is worded "on every
  platform whose browser passes those buttons to web pages".

## R16. Playback speed

**Decision**: `localStorage["voxlib.playbackRate"]`, applied to the element on every `src` change
(some browsers reset `playbackRate` on load) with `preservesPitch = true` set explicitly.

**Risk to verify on a device**: iOS Safari's ceiling for `playbackRate` with pitch preserved is
not documented. If it clamps or mutes above 2×, the select offers what the platform plays, and the
spec's 0.5 to 3 range becomes a platform-dependent statement. Chromium plays 0.0625 to 16;
Firefox mutes outside 0.25 to 4.

## R17. Returning to the book after signing in

**Decision**: The anonymous disclosure links to `/sign-in?returnTo=/books/<slug>`. After a
successful sign-in the page navigates to `returnTo` if it is a same-site path (starts with one
`/`, not `//`, no `\`), otherwise to `/`, with navigation state `{ focus: 'listen' }`. The book page
focuses its main listen control on a `PUSH` carrying that state, instead of its heading. Signing
in never starts playback (FR-006).

**Rationale**: FR-009 needs both the place and the focus. Validating the path is the whole defence
against an open redirect; a full URL is never accepted. Today `sign-in.tsx` always navigates to
`/`.

## R18. How each behaviour is proved

**Decision**:

- **Endpoint tests** (xunit, `WebApplicationFactory<Program>`, real PostgreSQL) for the grant and
  position endpoints, the `hasRecording` flag, the seed, and the extended no-exposure sweep.
  Presigning needs no storage, so all of them run in CI.
- **Browser tests** (Playwright with axe, local, against the dev stack with real SeaweedFS and the
  generated stand-ins), using:
  - `page.route` to answer a storage request with `403`, and to rewrite a grant's
    `expiresInSeconds` to 0, which proves recovery and proactive refresh without waiting 15
    minutes;
  - `page.clock` to advance the 15-second save timer;
  - `context.setOffline` for the offline queue;
  - two browser contexts signed into one account for "continue on another device";
  - an init script that wraps `navigator.mediaSession.setActionHandler`, so each lock screen
    action can be invoked and its effect asserted;
  - the existing Mailpit-backed signed-in fixture.
- **Unit tests** for the Ukrainian time-in-words function, with Node's built-in runner
  and no new dependency. The function has real rules: nominative forms for elapsed
  time (1 хвилина, 2 хвилини, 5 хвилин, 11 хвилин, 21 хвилина) and genitive forms after «з» for
  the total (з 1 години, з 2 годин, з 21 хвилини). `tsconfig.app.json` already has
  `erasableSyntaxOnly` and `allowImportingTsExtensions`, which is exactly what Node's type
  stripping requires. The CI `frontend` job gains one step; its name is unchanged, so branch
  protection is unaffected.
- **Manual**: VoiceOver on iOS, TalkBack on Android and a desktop screen reader through every
  acceptance scenario of User Stories 1 and 2 (SC-006); lock screen and headphones on iOS Safari,
  Android Chrome and a desktop browser (SC-007); playback rate ceiling on iOS (R16); the
  mid-stream recovery on iOS Safari (R4).
