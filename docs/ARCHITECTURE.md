# Architectural Proposal: Audio Library for the Visually Impaired

This document outlines the foundational architecture for an audiobook application designed for visually impaired users. It is structured as a Request for Comments (RFC) to serve as a baseline for technical discussions, refinements, and team decisions.

## 1. Platform Strategy: Why PWA over Native?

A PWA ships without app store review or moderation, installs to the home screen like a native app, and serves every platform from one codebase.

- **Decision:** Develop a Progressive Web App (PWA).
- **Advantages:** Complete independence from app store moderation. Users can add the site to their home screens, where it behaves like a native application. If domain blocking occurs, the backend and frontend can be migrated to bulletproof hosting without requiring users to download app updates.
- **History:** this decision was first argued from the Marrakesh VIP Treaty: the app would handle copyrighted audiobooks ahead of a formal NGO that could rely on the treaty, so store publication risked takedowns and account bans. On 2026-12-05 the owner dropped the treaty as a basis for the project (constitution v1.1.0), because it is hard to use and follow in practice; the PWA decision stands on the product reasons above. Kept here in case the treaty is revisited.

## 2. Technology Stack (For Discussion)

A monolithic architecture is unviable because audio playback must remain uninterrupted during UI navigation (requiring a Single Page Application approach).

| Component           | Proposed Technology  | Status                                                                                                                                                 |
| :------------------ | :------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Backend**         | ASP.NET Core Web API | **Decided.** PostgreSQL is the system of record, created with Ukrainian collation. Migration tooling (Liquibase vs. EF Core Code-First) is still open. |
| **Frontend**        | React (Vite)         | **Decided.** Vite SPA with `vite-plugin-pwa`. Next.js was rejected; see the rendering note below.                                                      |
| **Audio Player**    | Native `<audio>`     | **Decided.** One native element with custom accessible controls and `navigator.mediaSession`; no `howler.js`. See the decision below.                  |
| **Package Manager** | pnpm                 | **Decided.** Chosen for disk efficiency and strict dependency resolution.                                                                              |

**Decision: Vite, with catalogue pages generated at publish time.** The public catalogue has
to be indexable by search engines, so a catalogue or book page must arrive as a complete
document rather than the empty root element a client-rendered app ships. That is satisfied
by generating those pages whenever content is published and hydrating them into the
client-side application, whose in-page navigation is what keeps playback uninterrupted.
Next.js was rejected because its server rendering would put a Node process in production
alongside the .NET API, which a catalogue of this size does not justify. The cost of the
choice is that publishing a book has to trigger a regeneration of the pages it appears on,
so a new book becomes visible after that regeneration rather than instantly. Search result
pages depend on what the visitor typed and are deliberately not indexable.

**Decision: the native `<audio>` element, not howler.js** (`005-audio-playback`, research R1).
howler.js has two modes and neither earns its place. Its Web Audio mode decodes the whole file
into memory before anything plays: the longest chapter in the development catalogue runs
3:04:56, which at the usual 48 kHz is about 2.1 GB of PCM, and a seek near its end would wait
for the entire download. Its HTML5 mode wraps the same `HTMLAudioElement` this project would use
anyway; what it adds (sprites, fades, a pool of elements) does nothing for one long spoken
track, the pool works against keeping the one element a gesture unlocked on iOS, and it does
not manage `navigator.mediaSession`, so that code is ours regardless. The native element gives
Range streaming, `playbackRate` with `preservesPitch`, background playback and lock screen
control directly. One element is created per page load, above the routes, and is never replaced.

## 3. Accessibility (a11y): Core Priority

Since the target audience relies heavily on screen readers (VoiceOver on iOS, TalkBack on Android), the UI/UX must be built strictly adhering to WAI-ARIA standards.

- **Semantic HTML:** Strict use of native tags (`<button>`, `<nav>`, `<main>`). No interactive `div` elements.
- **Descriptive Attributes:** Every interactive element must utilize `aria-label` (e.g., "Play audiobook: The Diary of Sotnyk Ustim").
- **Dynamic Announcements:** Implement `aria-live="polite"` for non-intrusive screen reader state updates (e.g., announcing chapter transitions).
- **OS Integration:** Mandatory implementation of `navigator.mediaSession` to allow playback control from lock screens and hardware headphone buttons.

## 4. Audio Hosting and Storage Strategy

Audio is served from S3-compatible object storage. The .NET API never proxies audio
bytes: it checks access and returns a short-lived signed URL, and storage serves the
bytes with native HTTP Range support. This keeps streaming bandwidth off the API and
draws a clean line between "who may listen", which is application logic, and "serving
bytes", which is infrastructure.

Access is behind an interface in `VoxLib.Model` with the implementation in
`VoxLib.Platform`, so the provider can change without touching anything above it.

**Cover art already works this way, and is the proof the arrangement holds.**
`004-site-shell` added `ICoverStorage` in `VoxLib.Model/Storage/` and
`S3CoverStorage` in `VoxLib.Platform/Storage/`, on `AWSSDK.S3`. The development
stand-in changed from MinIO to SeaweedFS mid-feature — MinIO's community edition
was archived in February 2026 — and the change cost five configuration values and
no code at all. That is the same swap R2 was: it is live now (`010-production-deployment`), with
the covers, the audio and the daily database copy in three buckets, and again only
configuration changed.

`ICoverStorage` has three members, and the absences are the contract: no signing,
no delete, no list, no bucket administration and no `GetAsync`. It is therefore
incapable of expressing a private object, which is the point — **`IAudioStorage`
arrives as a separate interface rather than by widening this one.** They are not
generalisations of each other: a cover is public, cacheable and indexable, audio
is signed and must never be cached, and one interface serving both would have to
be told on every call which it was holding.

**Decision: Cloudflare R2 from the start.** Zero egress fees, and egress is the
dominant cost for audio streaming. Telegram as a CDN was considered and rejected:
the Bot API 20MB limit forces an MTProto userbot, which puts a ban-prone user account
on the request path, makes the API proxy every byte, and requires mapping HTTP Range
onto Telegram's chunked download API by hand.

**Redis was considered and rejected for audio.** It is an in-memory store with a
practical value ceiling around 512MB, so holding 50MB+ blobs in RAM is the wrong
shape. Redis may still earn a place later for small hot values: session state, access
lookups, catalogue query caching, rate limiting, and coalescing playback position
writes.

**HLS is deferred.** Range requests against a sanely encoded file cover the MVP. HLS
earns its place when adaptive bitrate is needed for users on poor mobile connections,
and it will be generated by an `ffmpeg` background worker at that point, not by hand.
Note that HLS supports `#EXT-X-BYTERANGE`, so segments can be byte ranges into a
single file rather than thousands of physical chunks.

**Encoding matters more than chunking.** HLS does not reduce total bytes. Spoken word
needs far less than music: 64 kbps mono MP3 is roughly 29 MB per hour, 32 kbps mono
roughly 14 MB, and Opus at 24 to 32 kbps is transparent for speech at roughly 11 to
14 MB. A ten hour book should land near 150 to 300 MB in total. Keep received masters,
serve a derived speech-bitrate rendition.

**On jurisdiction, stated plainly so it is not assumed.** Cloudflare R2 and Backblaze
B2 are US providers that process DMCA takedowns for content they host. They are chosen
here for cost, not for takedown resistance. Hosts such as FlokiNET or AlexHost are a
different category, answering to local court orders rather than DMCA notices. If
takedown resistance becomes the priority, that is a separate migration, and the storage
adapter exists so it stays a configuration change rather than a rewrite.

## 5. Repository Structure and Environment

The codebase will utilize a **Monorepo** architecture. This is critical for maintaining complete context when working with AI coding assistants (like Claude Code) inside VS Code DevContainers.

- **Root Directory:** `vox-lib` (kebab-case).
- **Frontend:** `/frontend` directory utilizing JS ecosystem conventions (camelCase/kebab-case).
- **Backend:** `/backend` directory utilizing strict C# PascalCase conventions (e.g., `VoxLib.Api`, `VoxLib.Dal`, `VoxLib.Model`, `VoxLib.Orchestrator`, `VoxLib.Platform`).
- **Environment:** VS Code with Docker-based DevContainers to ensure AI agents run in isolated sandboxes.
- **AI Management:** Tiered `CLAUDE.md` files located at the root, frontend, and backend levels to provide granular, domain-specific instructions to AI agents.

## 6. Product Roadmap

- **MVP:** React PWA, ASP.NET Core, PostgreSQL. Cloudflare R2 storage behind signed URLs. Public landing and catalogue, registration-gated audio. Core accessibility and MediaSession setup.
- **V2:** Background audio processing pipelines (Message Queues/Background Workers) and automated `ffmpeg` HLS generation.
- **V3:** Model Context Protocol (MCP) integration, autonomous AI Agent deployment for maintenance, and robust observability.
- **V4:** Voice-interactive AI assistants for users, intelligent search, and semantic content recommendations based on listening habits.

### Two rules the application cannot enforce

The built frontend is static files, so by the time React Router sees an address
the server has already answered `200` with a document. Two obligations therefore
cannot live in the application at all:

- **permanent redirects** from the addresses the catalogue used to live at, and
- **`404` for a file-shaped path no file satisfies**, rather than the single-page
  document — which is why two seeded books showed a broken image icon for months
  while every status check reported success.

Both rules are written once in `frontend/site-rules.ts` and installed as
dev-server middleware by `frontend/vite/site-rules-plugin.ts`, ahead of React
Router's own. **Whatever serves the build has to apply that same table.** The
production host is the API itself: it serves the built frontend from `Site:Root`
and reads the redirects from `site-rules.json`, which the build generates from
the table. Both hosts are proved by one list of cases,
`frontend/tests/site-rules-cases.json`, run by `site-rules.test.ts` against the
table and by `SiteRulesParityTests` against the production host.

## 7. Known Sharp Edges

Decisions to make deliberately before the relevant code exists, recorded here so
they are not discovered late.

### Service workers and HTTP Range requests

A naive service worker `fetch` handler that caches audio will break seeking. Range
requests must be honoured with `206 Partial Content`; a handler that replays a full
cached `200` leaves the player unable to seek, and on some browsers unable to play
at all. This is the most common cause of "audio works in dev, breaks once installed
as a PWA".

Two viable options:

- **Bypass.** Exclude audio URLs from the service worker entirely. Simplest, and
  correct while audio is served from short-lived signed object storage URLs, which
  are not usefully cacheable anyway. Offline listening then becomes an explicit
  download feature rather than incidental caching.
- **Range-aware handler.** Intercept audio, serve from Cache Storage or IndexedDB,
  and slice the stored blob to satisfy `Range`, returning 206 with correct
  `Content-Range` and `Accept-Ranges` headers.

**MVP decision: bypass.** Explicit offline downloads move to V2, where they are
designed as a feature rather than inherited from cache behaviour.

### Offline playback position

Position updates written while offline must not be lost. Queue them in
`localStorage`, at most one per account and book, and flush on the `online` event
and on the next app start. Server side, resolve with last write wins on a client
`updatedAt` timestamp: one user on two devices is the normal case, not a genuine
conflict needing merge.

This replaces the IndexedDB and Background Sync approach first proposed here
(`005-audio-playback`, research R8). The queue has to be written inside `pagehide`,
where only a synchronous store is sure to finish; Background Sync needs a service
worker, which the site does not have, and Safari does not implement it, which
matters given the VoiceOver audience. The payload is a few hundred bytes.

## 8. Access Model

Three separable decisions, decided independently.

**Public:** landing page and catalogue metadata (title, author, cover, description,
chapter list). Indexable by search engines, because the users this exists for have to
be able to find it.

**Private:** audio. Reachable only by a logged-in account, and only through a
short-lived signed URL. The URL expiry is what makes the gate real; a long-lived URL
is shareable and turns the gate into decoration.

**Registration is open.** Anyone may sign up, and any signed-in account may listen. If
an eligibility rule is ever needed, it becomes an access rule in `VoxLib.Model` rather
than a new subsystem.

History: until 2026-12-05 this section deferred beneficiary verification under the
Marrakesh VIP Treaty until there was an NGO to verify against. The treaty was dropped
as a basis for the project then (constitution v1.1.0); if it is revisited, verification
is the eligibility rule described above.

App routes carry `X-Robots-Tag: noindex`. Note that `robots.txt` is advisory and is
never the protection: authentication and URL expiry are.

## 9. Backend Structure

Five projects. The dependency rule below is what makes this an onion rather than a
stack of layers.

| Project               | Holds                                                                   |
| --------------------- | ----------------------------------------------------------------------- |
| `VoxLib.Api`          | Endpoints, auth, DI composition root, wire contracts under `Contracts/` |
| `VoxLib.Model`        | Domain entities, value objects, every interface, shared primitives      |
| `VoxLib.Orchestrator` | Application services implementing the interfaces in `.Model`            |
| `VoxLib.Dal`          | DAOs, repositories, mapping, `Persistence/` for DbContexts              |
| `VoxLib.Platform`     | Edge services: object storage, configuration, external providers        |

**The dependency rule: `VoxLib.Model` references no other VoxLib project.** Everything
else points inward at it. `.Dal`, `.Platform` and `.Orchestrator` each depend on
`.Model` and implement interfaces declared there. `.Api` depends on `.Model` and
`.Orchestrator`, and references `.Dal` and `.Platform` only at the composition root to
register implementations. Follow that one rule and the storage provider, the database
and the web framework all stay replaceable details at the edge.

### Three model types, three homes

The mistake to avoid is one class doing all three jobs.

| Type              | Lives in               | Shaped for                   |
| ----------------- | ---------------------- | ---------------------------- |
| Wire contract     | `.Api/Book/Contracts/` | HTTP, versioned with the API |
| Domain model      | `.Model/Book/Book.cs`  | invariants and behaviour     |
| Persistence model | `.Dal/Book/BookDao.cs` | the database schema          |

Each boundary maps exactly once: DAO to domain in `.Dal`, domain to contract in `.Api`.
There are deliberately no DTOs in `.Model`; the wire contracts in `.Api` already fill
that role, and having both means mapping DTO to DTO for no gain.

### Folder layout

```
VoxLib.Api/Book/BookEndpoints.cs
VoxLib.Api/Book/Contracts/Requests/CreateBookRequest.cs
VoxLib.Api/Book/Contracts/Responses/BookListResponse.cs
VoxLib.Model/Book/Book.cs
VoxLib.Model/Book/IBookRepository.cs
VoxLib.Model/Book/IBookOrchestrator.cs
VoxLib.Model/Common/PagedResult.cs
VoxLib.Model/Common/PaginationParams.cs
VoxLib.Orchestrator/Book/BookOrchestrator.cs
VoxLib.Dal/Book/BookDao.cs
VoxLib.Dal/Book/BookRepository.cs
VoxLib.Dal/Book/BookMappingProfile.cs
VoxLib.Dal/Persistence/VoxLibDbContext.cs
VoxLib.Model/Storage/ICoverStorage.cs
VoxLib.Platform/Storage/CoverStorageOptions.cs
VoxLib.Platform/Storage/S3CoverStorage.cs
VoxLib.Model/Storage/IAudioStorage.cs
VoxLib.Platform/Storage/S3AudioStorage.cs
VoxLib.Api/Library/LibraryEndpoints.cs
VoxLib.Api/Library/Contracts/Responses/SavedBook.cs
VoxLib.Model/Library/SavedBook.cs
VoxLib.Model/Library/ISavedBookStore.cs
VoxLib.Orchestrator/Library/PersonalLibrary.cs
VoxLib.Dal/Library/SavedBookDao.cs
VoxLib.Dal/Library/SavedBookStore.cs
VoxLib.Api/Notes/NotesEndpoints.cs
VoxLib.Model/Notes/BookNote.cs
VoxLib.Model/Notes/INoteStore.cs
VoxLib.Orchestrator/Notes/BookNotes.cs
VoxLib.Dal/Notes/BookNoteDao.cs
VoxLib.Dal/Notes/BookNoteStore.cs
VoxLib.Api/History/ListeningHistoryEndpoints.cs
VoxLib.Api/History/ListeningHistoryPruningWorker.cs
VoxLib.Model/History/ListeningEvent.cs
VoxLib.Model/History/IListeningHistoryStore.cs
VoxLib.Orchestrator/History/ListeningHistory.cs
VoxLib.Dal/History/ListeningEventDao.cs
VoxLib.Dal/History/ListeningHistoryStore.cs
VoxLib.Api/Feedback/FeedbackEndpoints.cs
VoxLib.Api/Feedback/FeedbackDeliveryWorker.cs
VoxLib.Model/Feedback/FeedbackMessage.cs
VoxLib.Model/Feedback/IFeedbackStore.cs
VoxLib.Orchestrator/Feedback/FeedbackIntake.cs
VoxLib.Orchestrator/Feedback/FeedbackDelivery.cs
VoxLib.Dal/Feedback/FeedbackMessageDao.cs
VoxLib.Dal/Feedback/FeedbackStore.cs
```

Authors are a resource in their own right rather than a filter over books, so
they take the shape books already have — `IAuthorRepository` beside
`IBookRepository`, `IAuthorCatalogue` beside `IBookCatalogue`, and
`Author/Contracts/Responses/` beside `Book/Contracts/Responses/`. How somebody is
credited lives on the link between a person and a book (`CreditRole` on
`BookAuthorDao`), not on either end: on the person it would be wrong the first
time they write one book and compile another, and on the book the first time one
has two kinds of credit.

A person's library (`Library/`) is a join between an account and a book, so it has a
table of its own, `saved_books`, keyed by `(account_id, book_id)`, rather than a column
on either. What may be saved is a rule on `Book` (`CanBeSavedBy`: listed, and the
listener signed in; no recording is required), and `SavedBook.For` refuses to build a
row that rule forbids. Both foreign keys cascade, and that is the whole of what account
deletion needs to do about a library: the rows go with the account, or with the book.
The collection of started books is not a table at all. It is `listening_positions`
joined to the book, and the endpoint returns each position beside its full `BookDetail`,
so a client can offer to resume from the list without a second request per book.

A person's notes on a book (`Notes/`, 011) are the other half of that library: many rows per
account and book, in `book_notes`, each naming the chapter and the second it was written at. The
rules live in the orchestrator (`BookNotes`): only a listed book and one of its chapters take a
note, the text is trimmed to 1 to 2000 characters, and an account holds at most 500 notes on a
book (a 409, counted before the insert, so two tabs racing at the limit may end one over). A note
is reached only through the session's account: another account's note answers 404 on a change and
is never removed by a delete, which still answers 204. Like the library, the endpoints sit outside
the account rate limit, every answer is `no-store`, and all three foreign keys cascade, so
removing an account, a book or a chapter removes its notes.

A person's listening history (`History/`, 012) is a third table beside them, and unlike the
position it keeps more than the latest value: `listening_events` holds a few meaningful events
per account and book (a stretch of listening, a pause worth keeping, a jump, an automatic
chapter change, a sleep timer stop, a continuation from another device), at most 500 per book,
for 90 days. The rules of one event live on `ListeningEvent.Record`; the orchestrator
(`ListeningHistory`) resolves the listed book and the store holds the cap. Delivery is a batch
that can be repeated: the client makes the event id, the store upserts on it with a `WHERE` that
lets only a higher revision replace a row of the same account and kind, and one bad event is
rejected alone and named in the answer, so a queued batch replayed in any order, from a closing
page or a second tab, converges without duplicates. Clearing a book deletes its rows and writes
the time into `listening_history_clears` in one transaction, so an event made before the clear
and delivered later by a device that was offline is accepted and not stored. `ListeningHistoryPruningWorker`
forgets expired events hourly. The device that made an
event is a random id per account and browser, kept in `localStorage`; the position carries the id
of the device that saved it, which is how a client knows a continuation comes from another
device and offers the way back to the place this one left.

Feedback (`Feedback/`) is the API's first background service. `FeedbackIntake` stores a message
first and makes one bounded attempt to email it, so the visitor's confirmation never depends on
mail; `FeedbackDeliveryWorker` then makes a pass at start and once a minute after, retries what is due on a schedule held in
`DeliverySchedule`, and deletes messages after 90 days. It is a timer over the table rather than a
queue because the table already is the queue and survives a restart: a claim is one
`UPDATE ... FOR UPDATE SKIP LOCKED` that moves the next attempt a lease ahead, so two instances never
send the same message twice (007 research R1 and R2).

Folder names are singular and scoped by feature; contract folders are plural
(`Requests/`, `Responses/`) with singular type names.

### How much DDD

Selectively, where rules exist, and not as a house style.

Most of the catalogue is genuinely CRUD. Books, authors and chapters have no invariants
worth protecting, so plain entities with a repository are correct and anything more is
ceremony.

Where rules do exist, they belong on the entity rather than in a service. The access
rule is the current example:

```csharp
// VoxLib.Model/Book/Book.cs
public bool IsAudioAudibleBy(Listener listener) => listener.IsRegistered;
```

Written that way, the rule travels with the object and every caller goes through it.
Written as an `if` inside `BookOrchestrator`, the second caller added later (a download
endpoint, a background job, an admin tool) can simply forget it. That is the whole
practical argument for a rich model, and it is the reason `.Model` holds behaviour and
not only interfaces.

Today that rule is one line, because registration is open. It grows teeth if an
eligibility rule ever arrives, and the point of putting it here now is that its
growth is then a change to one method rather than an audit of every call site.

**Deliberately not doing yet:** aggregate roots, domain events, specifications, CQRS,
MediatR. None of them have a problem to solve at this size. Add them when something
concrete demands it.

## 10. Deployment

Specified in `specs/010-production-deployment/`; the owner's guide and the costs are in
[DEPLOYMENT.md](./DEPLOYMENT.md).

**One container, one machine.** The image holds the API and the built frontend, and ASP.NET Core
serves both (`Site/`): the generated pages and assets, the redirect and file-shaped `404` rules
above, the security and indexing headers. It runs as one Fly.io machine in Frankfurt, next to the
database, stopped when idle and started by the next request. One machine, because a second
would split the in-memory rate limiter; no CDN, because one can only sit in front of a domain we
control and the `fly.dev` address is not one. The domain move is configuration plus a rerun of
the deploy (the build bakes the site origin and the cover addresses into the pages).

**The services around it.** PostgreSQL on Neon, in the same region. Cloudflare R2 for audio
(private, signed addresses), covers (public, on the provider's development address until the
domain) and backups. Brevo for email. Each sits behind the interface it had in development, so
none of them changed code.

**The release step.** The platform runs `VoxLib.Api.dll release` on a temporary machine with the new
image and the real settings before any traffic moves, and a non-zero exit leaves the old machine
serving. It checks the required settings, applies migrations, synchronises the catalogue, stores
the covers whose content changed, and checks that every recording the repository declares is in
storage. A serving machine never migrates or seeds; it only refuses to run against a schema older
than it expects. Because the old release keeps serving while the schema changes, every migration
has to be written to run against the previous release's code.

**The repository is the catalogue.** `books.json` and `authors.json` are synchronised into the
database on every release, matching people and books by slug and chapters by position, and
changing nothing that already agrees. Nothing is deleted: a book that leaves the files is
withdrawn to a draft and comes back as the same book with the same listening positions. The
recordings are not in the repository; the owner uploads them with `upload-recordings`, which writes
their keys into `books.json`.

**Releasing.** The Deploy workflow follows a green CI run on `main`, builds the image once, deploys
it, and then checks the live site's `/health` revision and pages. Run by hand with a revision, it
deploys an earlier image: that is rollback. The Backup workflow copies the database daily to a
private bucket for 30 days, and the Wake workflow starts the site hourly so scheduled work runs.
