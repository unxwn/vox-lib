# Feature Specification: Production Deployment

**Feature Branch**: `feature/production-deployment`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Put vox-lib on the internet. One Docker container on Fly.io in a European
region close to Ukraine, Postgres on Neon's free plan, audio and covers on Cloudflare R2 (already
decided, reached through `IAudioStorage` and `ICoverStorage`), DNS and CDN on Cloudflare,
transactional email through an SMTP provider with a free tier, no Redis. The same ASP.NET container
serves the built frontend (static output: prerendered catalogue pages and the single-page fallback),
so the site keeps one origin and the cookie and antiforgery model is unchanged. No custom domain yet:
the site runs on its `fly.dev` address until the brand is final, and moving to a custom domain must
be configuration only. Production only; staging later. On every deploy the catalogue is synchronised
from the repository into the production database, adding and updating books and never deleting
people's accounts or positions; real recordings are uploaded to storage by a script outside the
deploy. The machine stops when idle and starts on demand; a scheduled job wakes it hourly and
scheduled background work must get a real chance to run. Also in scope: a multi-stage image,
prerendering in CI against an ephemeral database, a continuous deployment workflow with safe
migrations and catalogue sync, the site rules on the production host, forwarded headers with
trusted proxies only, production configuration, security and indexing headers, health check, logs,
backups, rollback, a step-by-step owner guide and a cost table. Out of scope: infrastructure as
code, Kubernetes, multiple instances, HLS."

## Clarifications

### Session 2026-12-06

Owner decisions, recorded as answered by the owner:

- Q: Where does the site run, and on what? → A: One container on Fly.io in a European region close
  to Ukraine; PostgreSQL on Neon's free plan; audio and covers on Cloudflare R2, reached through the
  existing storage adapters so the move is configuration; DNS and CDN on Cloudflare; transactional
  email through an SMTP provider with a free tier; no Redis, the single instance keeps its in-memory
  rate limiter. Of the two regions named, Frankfurt is chosen: the platform's current region list
  has Frankfurt and no longer has Warsaw (checked 2026-12-06), and Frankfurt is also where the
  database provider has its nearest region.
- Q: Who serves the frontend? → A: The same container serves the built frontend, which is static
  output: the prerendered catalogue pages plus the single-page fallback. One origin, so the cookie
  session and the antiforgery model stay exactly as they are. Cloudflare caches the static assets
  in front, once there is a domain for it to sit in front of (see the CDN answer below).
- Q: Which address does the site use? → A: The platform's own `<app>.fly.dev` address until the
  brand is final. Then a domain is bought and the machine switched to always running. Moving to the
  domain must be configuration only.
- Q: Which environments? → A: Production only for now; a staging environment later, on a
  subdomain.
- Q: How does content reach production? → A: Every deploy synchronises the catalogue from the
  repository (book data, people, covers) into the production database: new books are added, changed
  ones updated, and people's accounts and listening positions are never deleted. Real recordings
  are uploaded to storage by a script, outside the deploy. An administration panel is a later
  feature.
- Q: Does the site run all the time? → A: No. It stops when idle and starts on the next request; a
  cold start of a few seconds is acceptable. A scheduled job wakes it every hour, and the wake must
  give scheduled background work a real chance to run: that work runs a pass when the site starts,
  and the site stays up long enough after a wake. Stated generally, so it holds for the feedback
  form's delivery worker (feature 007) whether 007 merges before or after this feature.

Settled here without asking the owner:

- Q: Which email provider? → A: Brevo, on its free plan (300 messages a day, SMTP relay). It is the
  only one of the two candidates that can deliver to any recipient before the site owns a domain:
  Resend sends only to the account holder's own address until a domain is verified, and the site
  cannot work without confirmation and recovery mail, because 002 requires a confirmed address
  before the first sign-in. When the domain arrives, it is authenticated in Brevo and the sender
  address moves to it. (default chosen, not asked)
- Q: What happens to a book that is removed from the repository? → A: It is withdrawn, never
  deleted: it stops being public exactly as an unpublished book does, and everything people have
  attached to it (listening positions, and the library entries of feature 008 when that exists)
  stays. If it returns to the repository it is the same book again, with those intact. Renaming a
  book's address is therefore a withdrawal plus a new book; a permanent redirect from the old
  address is added to the site rules by hand. (default chosen, not asked)
- Q: What happens when the repository declares a recording that storage does not hold? → A: The
  release is refused before it goes live, naming every missing recording, and the previous version
  keeps serving. The catalogue never advertises audio that cannot play, and the pages generated at
  build time, which already say «Можна слухати», can never disagree with the database.
  (default chosen, not asked)
- Q: Where are covers read from before there is a custom domain? → A: From the cover bucket's
  public address on the storage provider's development domain, which needs no domain of ours. It is
  rate limited by the provider and meant for light use, which this site is; it moves to a cover
  subdomain of the custom domain, behind the CDN, as part of the domain move. (default chosen, not
  asked)
- Q: Is the CDN in front of the site before the domain exists? → A: No, and it cannot be: a CDN
  fronts only a domain whose DNS it serves, and `fly.dev` is not ours. Until the domain move,
  visitors' browsers cache the static assets (named by content hash, cached for a year) and nothing
  sits between them and the platform. The CDN arrives with the domain, as configuration in the
  guide. (default chosen, not asked)
- Q: How far back can data be recovered? → A: Two layers. The database provider's own point-in-time
  restore covers the last 6 hours on the free plan. On top of it, a daily copy of the whole database
  is kept for 30 days in private storage separate from the database provider. In the worst case a
  day of account changes can be lost; in the common case, minutes. (default chosen, not asked)
- Q: How long does the hourly wake keep the site up? → A: At least five minutes from the moment it
  answers. Scheduled work that runs every minute then gets its start pass and at least four further
  passes per wake. (default chosen, not asked)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Anyone can use vox-lib on the internet (Priority: P1)

A listener in Ukraine types the site's address on a phone. The catalogue arrives as a complete page,
covers and all, and a screen reader starts reading it before any script has run. They open a book,
register, receive the confirmation email, confirm, sign in, and listen; the audio streams from
storage, seeks instantly, and keeps playing across pages exactly as it does in development. If
nobody has visited for a while, the first page takes a few seconds longer and nothing else is
different. The owner gets there by following a written guide once, creating each account and
secret by hand, and then running one release.

**Why this priority**: It is the product's first contact with the people it exists for. Everything
else in this feature makes releasing safer and cheaper; this story is the release.

**Independent Test**: With the one-time setup done from the owner guide and one release run by hand,
open the public address on a phone with a screen reader and on a desktop browser, from a network in
Ukraine or nearby. Walk the catalogue, a book page, registration with a real mailbox, confirmation,
sign-in, playback of the recorded book with a seek to its last chapter, sign-out. Check response
headers on a catalogue page, an account page and an API response.

**Acceptance Scenarios**:

1. **Given** the site has been idle long enough to stop, **When** a visitor opens any page, **Then**
   the page arrives complete within 10 seconds, with no error page and no action from the visitor.
2. **Given** the site is running, **When** a visitor opens the catalogue, a book page or an author
   page, **Then** the response is a complete document carrying the page's content, the same content
   a development build generates from the same revision.
3. **Given** a visitor opens an account screen, the search page or any other screen that is not
   generated at build time, directly or by reload, **Then** the screen works exactly as it does when
   reached by navigation inside the site.
4. **Given** a visitor registers with a real address, **When** they look in their mailbox, **Then**
   the confirmation message has arrived within 5 minutes, its link opens the public address, and
   following it confirms the account.
5. **Given** a signed-in listener, **When** they play the recorded book and seek to its last
   chapter, **Then** audio starts within 3 seconds and comes from storage directly, as 005 requires,
   and an unsigned or expired address for the same recording is refused.
6. **Given** a signed-in listener, **When** the site stops for idleness, restarts, or is redeployed,
   **Then** they are still signed in on their next visit and their confirmation and recovery links
   still work.
7. **Given** any address the site used to have, or a file-shaped address no file satisfies, **When**
   it is requested from the public site, **Then** the answer is the same permanent redirect or the
   same `404` the development server gives, from the same rule table.
8. **Given** any response from the public site, **When** its headers are inspected, **Then** it is
   served over HTTPS only, with the security headers listed in the contract; every account screen,
   the search page and every API response say `noindex` in a header, and no catalogue page does.
9. **Given** two visitors on different networks, **When** one of them exhausts the sign-in attempt
   limit, **Then** the other is unaffected, and a visitor who sends a forged forwarding header is
   still counted under their real address.
10. **Given** the owner following the guide for the first time, **When** they finish it, **Then**
    every account, bucket, secret and token the site needs exists, each step said how to check it
    had worked, and the first release went live.

---

### User Story 2 - A catalogue change in the repository appears on the live site (Priority: P2)

The owner adds a book to the repository's catalogue files, with its cover, and corrects a typo in
another book's description. They upload the new book's recordings with the upload tool, which
records where each chapter's audio is. After the release, the new book is on the live site with its
cover and is listenable, the typo is gone, and every account, listening position and session is
exactly as it was. Later they take a book out of the repository; it disappears from the public site
and the people who had started it keep their place, should it ever come back.

**Why this priority**: Until the administration panel exists, the repository is the only way content
reaches people. A synchronisation that cannot update, or that deletes what people have, makes every
content change either impossible or dangerous.

**Independent Test**: Against a copy of a populated database holding accounts and listening
positions, run the synchronisation with a catalogue that adds a book, edits one, changes a chapter
title, shortens a chapter list, withdraws a book and re-adds an earlier withdrawn one; compare
accounts and positions before and after, and run it a second time to confirm nothing changes.

**Acceptance Scenarios**:

1. **Given** a book in the repository that production does not have, **When** a release runs,
   **Then** the book, its people, its chapters and its cover are on the live site.
2. **Given** a book whose title, description, cover, narrator, language, credits or chapter titles
   and durations changed in the repository, **When** a release runs, **Then** production shows the
   new values and the book keeps its address.
3. **Given** listening positions in a book, **When** a release changes that book's chapter titles,
   durations or recordings but keeps its chapters' order, **Then** every position is still there and
   still names the same chapter.
4. **Given** a book whose chapter list got shorter, **When** a release runs, **Then** the removed
   chapters are gone and positions that were in them fall back as 005 describes (the offer starts the
   book from the beginning), while positions in the remaining chapters are untouched.
5. **Given** a book removed from the repository, **When** a release runs, **Then** it is no longer
   public anywhere on the site, and its listening positions still exist.
6. **Given** a withdrawn book that returns to the repository, **When** a release runs, **Then** it is
   public again as the same book and its earlier listening positions are offered again.
7. **Given** a catalogue that names a person not in the people file, gives two books one address,
   or gives one recording to two chapters, **When** a release runs, **Then** the release is refused,
   the error names what is wrong, nothing in production changes, and the previous version keeps
   serving.
8. **Given** a chapter whose recording is declared in the repository but not in storage, **When** a
   release runs, **Then** the release is refused, naming each missing recording.
9. **Given** the synchronisation has just run, **When** it runs again with the same catalogue,
   **Then** it reports that nothing changed and changes nothing.
10. **Given** a book's recordings on the owner's computer, **When** the owner runs the upload tool
    for that book, **Then** each file is stored as its chapter's recording, the repository's
    catalogue file records each recording reference, and a recording already stored under a
    reference is not replaced without the owner confirming it.
11. **Given** a catalogue change committed to the repository, **When** a developer next starts the
    development environment, **Then** the development catalogue has the change too, with no reseed
    and with their development accounts intact.

---

### User Story 3 - Every merge releases itself, and a bad release can be undone (Priority: P3)

The owner merges a pull request. Without doing anything else, the change is live a few minutes later,
and a check confirms the live site answers with the new version. A merge whose checks failed never
reaches production. If a release breaks something, the owner returns the site to the previous
release in one action from the guide, and if data was damaged, restores it.

**Why this priority**: Story 1 can be released by hand from the guide, so this is not needed to go
live. It is needed to keep releasing safely, often and without the owner remembering a procedure.

**Independent Test**: Merge a harmless change and watch it go live with its version visible on the
public site. Merge a change whose release step fails on purpose (a catalogue naming an unknown
person) on a throwaway branch of the workflow, and confirm production keeps serving the previous
version. Roll back one release with the guide and time it. Restore the latest daily copy into a
scratch database and count its accounts.

**Acceptance Scenarios**:

1. **Given** a pull request merged into `main` whose required checks pass on the merged revision,
   **When** the checks finish, **Then** that revision is built, released and live within 20 minutes
   without any action from the owner.
2. **Given** a revision on `main` whose checks failed, **When** they finish, **Then** nothing is
   released.
3. **Given** a release whose schema change, catalogue synchronisation or configuration check fails,
   **When** it runs, **Then** the release is abandoned before the new version takes traffic, the
   previous version keeps serving, and the owner is notified.
4. **Given** a release has gone live, **When** the post-release check runs, **Then** it confirms the
   public address answers, reports the new revision, and serves a catalogue page, a book page and the
   catalogue data; any failure is reported to the owner.
5. **Given** two merges in quick succession, **When** both are released, **Then** they are released
   one after the other in merge order, and the second never interrupts the first halfway.
6. **Given** a live release the owner wants undone, **When** they follow the rollback steps, **Then**
   the previous release is serving again within 10 minutes, its catalogue content is back, and no
   account or position is lost.
7. **Given** the database needs restoring, **When** the owner follows the restore steps, **Then**
   they can recover to any point in the last 6 hours, or to any of the last 30 daily copies.
8. **Given** a person listening while a release goes live, **When** the site restarts under them,
   **Then** audio keeps playing, and their position saves are kept and delivered once the site
   answers again, as 005's offline queue already provides.

---

### User Story 4 - The site costs almost nothing while nobody is using it, and still does its chores (Priority: P4)

Most hours nobody listens. The site stops, costs close to nothing, and starts again on the next
visit. Every hour a scheduled wake starts it and keeps it up for a few minutes, so work that runs on
a schedule (today none; tomorrow the feedback form's mail retries and its clean-up) runs even in a
week when nobody visits. The owner knows what the site costs at idle and under light use, and
where the free allowances end.

**Why this priority**: The site works without it (stories 1 to 3); this keeps it affordable and
keeps background work honest. It is last because its effects are measured over weeks.

**Independent Test**: Leave the site unvisited for an hour and confirm it stopped; confirm the next
scheduled wake starts it, that it answered for at least five minutes, and that a scheduled task's
start pass appears in the logs within a minute of each start. Compare a month's bills with the cost
table.

**Acceptance Scenarios**:

1. **Given** no requests for several minutes, **When** the platform evaluates the machine, **Then**
   it stops, and the next request starts it.
2. **Given** the site is stopped, **When** the hourly wake runs, **Then** the site starts, answers,
   and is kept running for at least five minutes from its first answer.
3. **Given** scheduled background work exists in the application, **When** the site starts for any
   reason, **Then** that work runs one pass within one minute of the start, before its regular
   period has elapsed.
4. **Given** a scheduled task that became due while the site was stopped, **When** time passes with
   no visitors, **Then** it runs within 75 minutes of becoming due.
5. **Given** the owner reads the cost table, **When** they compare it with the providers' bills for
   an idle month and a lightly used month, **Then** the bills are within the table's figures.

---

### Edge Cases

- **First visit after a long idle.** Both the site and the database have stopped. The visitor waits
  a few seconds longer for the first page and sees nothing else unusual; the platform holds the
  request while the site starts rather than failing it.
- **The database is unavailable, or its free compute allowance is used up.** Generated catalogue
  pages still load, because they are files in the image; anything that needs data (sign-in,
  listening, search, positions) fails with the messages earlier features already show for an
  unavailable service. The guide says how to see the allowance and what upgrading costs.
- **A release while someone is listening.** Audio is served by storage and does not stop. Position
  saves made during the restart fail and are queued on the device, then delivered (005 FR-023).
- **A release while the site is stopped.** The release step runs in its own temporary machine and
  the stopped machine is updated to the new version; the next request, which the post-release check
  makes, starts it.
- **The hourly wake arrives during a release.** It waits for an answer like any visitor and keeps
  the new version up instead.
- **A wake that finds the site already running** extends its uptime and changes nothing else.
- **The scheduled wake stops running.** Scheduled jobs in a public repository are disabled after
  60 days without repository activity, and scheduled jobs can start late. The guide says how to
  see the last wake and re-enable it; background work still runs on every start in the meantime.
- **An external uptime monitor.** One that requests the site every minute or two would keep it
  running permanently, using up the database's compute allowance. The guide warns against it.
- **Two merges close together.** Releases queue in merge order; a later merge never cancels an
  earlier release halfway.
- **A schema change that fails halfway.** Each change is applied atomically; the release is
  abandoned and the previous version, which does not need the change, keeps serving.
- **Rolling back across a schema change.** The previous version runs on the newer schema, because
  every change is compatible with the version before it. A change that removes or renames anything
  is split over two releases.
- **A book's address renamed in the repository.** The old book is withdrawn and a new one added;
  listening positions stay with the old one. A permanent redirect from the old address is added to
  the site rules by hand.
- **A chapter list reordered.** Chapters are matched by position, so a reorder is read as every
  moved chapter changing its title, duration and recording. Positions keep their position number
  and so point at whatever chapter now holds it. The guide says to avoid reordering a book people
  are listening to.
- **A cover image replaced under the same name.** The new image is stored on the next release;
  browsers that cached the old one may show it for up to a day.
- **A recording replaced by a shorter one.** 005's edge case applies: a saved position beyond the
  end starts that chapter from its beginning.
- **A visitor who forges forwarding headers.** Their requests are counted, limited and logged under
  the address the platform actually saw.
- **Requests that bypass the CDN** once it exists (straight to the platform address). They are
  served, and counted under the address that connected, never under an address they claim.
- **Free email limit reached** (300 a day). Further confirmation and recovery messages fail as a
  mail outage does today (002), and are offered again; the guide says where to see the count.
- **A secret is rotated.** Changing it restarts the site with the new value; nothing else changes.
- **A development database with old seed data.** It is brought up to date on the next start, with
  development accounts and positions kept; 005's one-time reseed is no longer needed.
- **Fixture books in the development database.** Browser specs insert and delete their own rows. A
  restart of the development API while such rows exist withdraws them; their specs delete them
  anyway.

## Requirements *(mandatory)*

### Functional Requirements

**Hosting and the public address**

- **FR-001**: The whole site (generated documents, static assets, the single-page document and the
  API) MUST be served from one public origin, by one running instance, in a European platform region
  with a short network path to Ukraine and in the same city as the database.
- **FR-002**: Every catalogue page generated at build time (landing, about, catalogue pages, books,
  authors) MUST be served as the complete document the build produced, so the requirements earlier
  features proved against the development server (001 FR-032) hold on the public site.
- **FR-003**: Any address that is not a generated document, is not under `/api/` or `/health`, and
  is not file-shaped MUST receive the single-page document, so every client-rendered screen works
  on direct visit and reload.
- **FR-004**: The permanent redirects and the file-shaped `404` rule MUST be applied on the public
  site from the same single table the development server uses, and a shared list of cases MUST
  produce identical answers on both. This proves 004 SC-011 and SC-016 in production, which until
  now were proved against the development server only.
- **FR-005**: Every absolute address the site emits (links in email, sharing tags, the sitemap and
  the sitemap line of `robots.txt`, cover image addresses) MUST come from configuration, and moving
  the site to another domain MUST need only configuration changes from one documented list plus a
  release, with no change to any file in the repository.
- **FR-006**: The site MUST be reachable over HTTPS only: plain HTTP requests are redirected, every
  HTTPS response tells browsers to use HTTPS for the site in future, and every cookie the site sets
  is marked secure.
- **FR-007**: Every response MUST carry the security headers listed in the hosting contract: no
  framing by other sites, no content type guessing, a limited referrer, unused browser features
  disabled, and a content policy that allows scripts, styles, fonts and connections from the site
  itself only (including the inline scripts the build writes into its own pages), images from the
  site and the configured cover origin, and media from the configured audio origin only.
- **FR-008**: Every API response, and every document served for a screen that is not generated at
  build time (account screens, search, the not-found page), MUST carry `X-Robots-Tag: noindex`.
  Generated catalogue documents, the sitemap, `robots.txt` and static assets MUST NOT.
- **FR-009**: Static assets whose names carry a content hash MUST be cacheable by browsers for a
  year without revalidation; generated documents, route data, the single-page document, the sitemap
  and `robots.txt` MUST be revalidated on every visit, so a release is visible on the next page
  load.
- **FR-010**: Text responses (documents, scripts, styles, data) MUST be compressed for browsers that
  accept it.
- **FR-011**: The address the platform saw for each visitor MUST be what the rate limiter partitions
  by and what the logs record. Forwarding information MUST be accepted only from the platform's own
  proxy, and, when a CDN is configured in front, from that CDN's published address ranges only; any
  forwarding header a visitor sends themselves MUST change nothing.

**Configuration and secrets**

- **FR-012**: All production configuration that differs from development (database, both storage
  buckets, mail, the site's address, allowed host names) MUST be supplied by the hosting platform's
  secret store or the deployment workflow's settings. No secret value is committed to the repository
  or built into the image.
- **FR-013**: In production the application MUST refuse to start when a required setting is missing,
  naming every missing setting; the same check MUST run in the release step, so a misconfigured
  release never takes traffic.
- **FR-014**: Credentials MUST be least privilege: the running site can read recordings and cannot
  write or delete them; the release step can write covers and nothing else in storage; write access
  to recordings exists only in the owner's upload tool; the deployment token can deploy this one app
  and nothing else; the backup credentials can read the database and write the backup bucket only.
- **FR-015**: A signed-in person MUST stay signed in, and every confirmation and recovery link MUST
  keep working, across any number of stops, starts, releases and rollbacks.
- **FR-016**: Transactional email (confirmation and recovery, and later the owner's feedback mail)
  MUST be delivered from production through the chosen provider, before the site has its own domain.

**Releasing**

- **FR-017**: Schema changes MUST be applied by a release step that runs once per release, before the
  new version receives any traffic. The serving application MUST NOT apply schema changes on start in
  production.
- **FR-018**: If the release step fails for any reason (schema change, configuration check,
  catalogue validation, missing recording, storage unreachable), the release MUST be abandoned and
  the previous version MUST keep serving unchanged.
- **FR-019**: A production instance MUST refuse to start against a database that lacks a schema
  change it expects, saying so in the log.
- **FR-020**: Every schema change MUST be compatible with the previous release's code, so a
  rollback never needs a database restore; a change that removes or renames anything is split over
  two releases.
- **FR-021**: The revision a running site was built from MUST be visible from outside without
  signing in.
- **FR-022**: Every revision pushed to `main` MUST be built and released automatically once its
  required checks pass on that exact revision, and MUST NOT be released if they fail.
- **FR-023**: Releases MUST run one at a time, in the order of their merges; a newer merge MUST NOT
  cancel a release in progress.
- **FR-024**: After each release an automated check MUST confirm that the public address answers
  with the new revision and serves the landing page, a catalogue page, a book page and the catalogue
  data, and MUST notify the owner when it does not.
- **FR-025**: The owner MUST be able to return production to any of the last ten releases without
  rebuilding anything, with one documented action. A rollback MUST also return the catalogue to that
  release's content.
- **FR-026**: The documents generated at build time MUST come from a temporary database seeded from
  the repository at the revision being built. The build MUST NOT read production data, and the same
  revision MUST always produce the same catalogue pages.

**The catalogue in production**

- **FR-027**: Each release MUST bring the production catalogue to the repository's catalogue at that
  revision: books identified by their address, with title, description, cover, narrator, language,
  publication state, credits and chapters (title, running time, order and recording reference), and
  people identified by their address, with name and sort name.
- **FR-028**: The synchronisation MUST NOT delete any account, session, listening position or other
  personal data, and MUST NOT delete any book or person.
- **FR-029**: A book in production that is absent from the repository MUST be withdrawn: not public
  anywhere, exactly as an unpublished book. If it returns to the repository it MUST be the same book
  again, with everything attached to it intact.
- **FR-030**: Chapters MUST be matched by their position in the book. A chapter that keeps its
  position MUST keep its identity, so listening positions in it survive changes to its title,
  running time and recording. Chapters beyond the repository's count MUST be removed, and positions
  in them handled as 005 already handles a saved position in a chapter that no longer exists.
- **FR-031**: Cover images MUST be stored when they are new or their content changed; stored covers
  MUST never be removed by the synchronisation.
- **FR-032**: Every recording the repository declares MUST be present in audio storage before a
  release goes live; otherwise the release MUST be refused, naming each missing recording.
- **FR-033**: The catalogue MUST be validated in full before anything is written: a credit naming a
  person the people file lacks, two books or two people with one address, one recording given to two
  chapters, two chapters at one position, or a person's address that does not match their name MUST
  each refuse the release with an error naming the problem. The synchronisation MUST apply all of
  its changes or none.
- **FR-034**: Running the synchronisation twice with the same catalogue MUST change nothing the
  second time, and each run MUST report how many books and people it added, updated, withdrawn and
  left unchanged.
- **FR-035**: Development and test environments MUST run the same synchronisation when they start,
  so a catalogue change reaches an existing development database with no reseed and with
  development accounts and positions kept.
- **FR-036**: The owner MUST have a tool that, given a book and its chapters' audio files in order,
  stores each file as that chapter's recording with the content type and caching rules 005 uses,
  creates an unguessable reference for each chapter that has none, writes the references into the
  repository's catalogue file, reports each file's duration against the chapter's declared running
  time, and refuses to replace a recording already stored under a reference unless the owner
  confirms.

**Idling and scheduled work**

- **FR-037**: The site MUST stop when it has served no requests for several minutes, and MUST start
  on the next request, answering it within 10 seconds of arrival.
- **FR-038**: Any background work that runs on a schedule MUST run one pass within one minute of the
  application starting, and then on its schedule.
- **FR-039**: A scheduled wake MUST start the site every hour and keep it running for at least five
  minutes from its first answer.
- **FR-040**: The site MUST NOT depend on any shared cache or queue service. Rate limits stay in the
  single instance's memory and reset when it restarts, which is accepted.

**Operating it**

- **FR-041**: `/health` MUST stay the liveness probe the platform uses to decide whether an instance
  is up, and MUST answer without touching the database, so a sleeping database never marks the site
  as down.
- **FR-042**: The owner MUST be able to see the site's log live and for at least the last 7 days,
  with each request's outcome and the visitor's real address. The log MUST NOT contain passwords, session keys,
  signed audio addresses or connection strings.
- **FR-043**: Data MUST be recoverable to any point in the last 6 hours, and to any of the last 30
  daily copies, which are kept in private storage separate from the database provider.
- **FR-044**: An owner guide MUST walk a newcomer through every one-time setup step (platform,
  database, storage and its tokens, email provider, repository secrets, first release), with the
  expected time of each and a way to check that each worked, and through the recurring tasks:
  uploading recordings, rolling back, restoring data, rotating a secret, moving to a custom domain,
  and switching the machine to always running.
- **FR-045**: The owner MUST have a cost table for an idle month and a lightly used month, naming
  each provider's free allowance and the point where it runs out, and spending limits or alerts
  MUST be set wherever a provider offers them.

### Key Entities

- **Release**: one revision of the repository, built into one image that holds the API and the
  generated frontend, released together with its schema changes and its catalogue. Identified by its
  revision. The last ten stay available for rollback.
- **Release step**: what runs once per release before traffic moves: configuration check, schema
  changes, catalogue synchronisation, cover upload, recording check. All of it succeeds or the
  release is abandoned.
- **Catalogue source**: the repository's book file, people file and cover images at one revision.
  The only route by which content reaches production until the administration panel exists.
- **Synchronisation report**: what one run did: books and people added, updated, withdrawn and
  unchanged, covers stored. Logged by every run.
- **Withdrawn book**: a book production has that the repository no longer lists. Not public, never
  deleted; returns as itself.
- **Production configuration**: the named settings the platform supplies, with which of them are
  secret and which change when the domain moves.
- **Daily copy**: a full copy of the production database, kept 30 days in private storage.
- **Scheduled wake**: the hourly job that starts the site and holds it up for five minutes.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: From a stopped state, the first page a visitor requests from Kyiv arrives within 10
  seconds in 95% of attempts; while running, a catalogue page arrives within 1 second in 95% of
  attempts.
- **SC-002**: A revision merged into `main` with green checks is live within 20 minutes in 100% of
  releases whose release step succeeds, with no action from the owner.
- **SC-003**: In 100% of failed release steps, the previous version kept serving and no request was
  served by a version against a schema it did not expect.
- **SC-004**: Across every release, synchronisation and rollback, the counts of accounts, sessions
  and listening positions before and after are equal, except positions removed with a removed
  chapter.
- **SC-005**: A second synchronisation run with the same catalogue reports zero changes.
- **SC-006**: Following the guide, the owner returns production to the previous release in under 10
  minutes.
- **SC-007**: Moving to a custom domain changes zero files in the repository.
- **SC-008**: Every case in the shared site rules list gives the same status and location on the
  development server and the production host.
- **SC-009**: The existing browser suite, apart from the specs the quickstart lists as development
  only, passes against the production image run locally, and no page of the walk reports a content
  policy violation.
- **SC-010**: Two clients at different addresses each get their own rate limit budget on the public
  site, and a forged forwarding header moves no request into another budget.
- **SC-011**: An idle month costs at most 2 US dollars, and a lightly used month (about 20 visits a
  day and 30 hours of listening in all) at most 5 US dollars, before a domain is bought.
- **SC-012**: A scheduled task that becomes due while the site is stopped runs within 75 minutes in
  100% of hourly windows in which the scheduled wake ran.
- **SC-013**: A restore drill recovers the latest daily copy into a scratch database with the same
  account count as production had at copy time.
- **SC-014**: A newcomer completes the one-time setup from the guide in one sitting of at most 3
  hours, without needing a step the guide does not describe.

## Assumptions

- **Changes a decision from 001 and 005.** `CatalogueSeeder` seeds an empty catalogue only, and 005
  needed a one-time reseed for that reason. This feature replaces it with a synchronisation that
  runs on every start in development and in every release in production; the reseed instruction and
  the warning about stale development data are retired.
- **Changes how the API starts.** Today it applies schema changes on start, everywhere. In
  production that moves to the release step; development and tests keep applying them on start.
- **Narrows the architecture note on rules the application cannot enforce.**
  `docs/ARCHITECTURE.md` says the redirect and static-file rules are proved against the development
  server only until there is a host. The host is now the API itself, so the rules are enforced in
  production and that note is updated.
- The repository is public, so scheduled and deployment workflows run without consuming a paid
  allowance.
- The owner has a payment card for the hosting platform and for enabling object storage, both of
  which require one even within free allowances; the database and email providers do not.
- One instance is enough for the expected audience for a long time. Anything that would need two
  (sticky sessions, shared rate limits, distributed locks) is out of scope, and nothing in this
  feature assumes one instance in a way that would be hard to undo beyond the in-memory rate
  limiter.
- Real recordings are MP3 at a speech bitrate, as `docs/ARCHITECTURE.md` recommends; the upload tool
  stores what it is given and does not transcode.
- The interface does not change. No new screen, control or copy; accessibility obligations are met
  if the production host serves exactly what the build produced and the existing browser suite
  passes against it.
- Feature 007 (feedback form) may merge before or after this feature. FR-038 is written so that it
  holds for 007's delivery worker either way; whichever merges second makes the worker's first pass
  run at start.
- **Out of scope**: infrastructure as code, Kubernetes, more than one instance, HLS, a staging
  environment, buying and moving to a custom domain (designed for, done later), the administration
  panel, shipping logs to a separate service, uptime alerting beyond the deployment workflow's own
  notifications, and edge caching of audio.
