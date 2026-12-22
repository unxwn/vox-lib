# Feature Specification: Site Version and «Що нового»

**Feature Branch**: `feature/changelog`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: the owner's choice (2026-12-22, in Ukrainian originally) of the backlog
item «Site version and changelog», with the option «Ручний «Що нового»» (a hand-written what's new).
The site shows its current version in the footer of every page, and the version links to a «Що
нового» page. The page is written by hand: short entries in plain Ukrainian for listeners, not
developers, one per release that changed something a listener notices, newest first, each with its
version and date. Not generated from commits. Entries are written together with each feature, so
the process of adding one is part of the feature. The page is seeded with honest entries for what
has already shipped, grouped sensibly, pure maintenance left out. The page is prerendered and
readable with scripts off, accessible to the project's standard (screen readers, keyboard, forced
colours), and matches the existing visual identity. The backlog item is struck as part of the work.

## Why

The site changes often: every merge into the main line is released within minutes. A listener who
comes back after a week finds the player rearranged or a new part of the library and has no way to
learn what changed, or whether a change was meant. A listener who reports a problem has no way to
say which site they were looking at. The owner has no place to tell the people this library is for
what was made for them.

A version in the footer answers "which site is this?", and a short, plain list of what changed, in
the listeners' own language, answers "what is new?". Both are cheap only if the list is written as
part of each change, rather than reconstructed later from developer history, which speaks the wrong
language and lists the wrong things (tooling, tests, dependency bumps).

## Clarifications

### Session 2026-12-22

Answered by the specifying agent on the owner's behalf, each with the recommended option (the owner
was not available).

- Q: What version does the site start at, and is the work done before the site went online numbered
  release by release? → A: The opening on 2026-12-10 is «1.0» and summarises everything a listener
  could do on that day; nothing before it is numbered. Later listener-visible releases are «1.1»,
  «1.2» and so on. Reason: nobody outside the project saw the earlier merges as releases, and
  numbering them would invent a history listeners never had.
- Q: What exactly does the footer's version link say? → A: «Версія 1.2 · Що нового», the version
  first, then the page it opens; the dot is drawn and not heard, and a screen reader hears «Версія
  1.2, Що нового». Reason: the version is what a listener reporting a problem looks for, and the
  second half says where the link goes without an accessible name that differs from the text.
- Q: Where in the footer does the version link sit? → A: At the footer's first end, on its own line
  under the sentence «…, бібліотека українських аудіокниг», not inside the list of links (which is
  the site map the phone menu mirrors). Reason: the version describes the site rather than being one
  of its sections, and keeping it out of the list leaves the site map unchanged.
- Q: Does each release carry a title of its own besides its version? → A: No. Each release's heading
  is its version («Версія 1.2»), its date stands on the line under the heading, and its changes
  follow as a list. Reason: one less thing to write with every change, and a list of headings reads
  as a list of versions, which is what a listener who knows their version looks for.
- Q: Does the page also say what is planned next? → A: No. It lists only what has reached the live
  site; plans stay off it. Reason: a promise on a page of facts goes stale silently, and the about
  page already says where the library is heading.

## User Scenarios & Testing _(mandatory)_

### User Story 1: Read what has changed (Priority: P1)

A listener opens «Що нового» and reads, newest first, what changed on the site: for each release its
version, its date and a few short sentences in plain Ukrainian about what they can now do or what
works differently. A screen reader user moves through it by headings, one per release, and hears
each date as a date.

**Why this priority**: the page is the feature. Without it the version in the footer leads nowhere
and the owner has nowhere to say what was made.

**Independent Test**: open the page's address directly, with scripts on and off; the releases are
there, newest first, each with a version, a date and its changes, and the page passes the
accessibility suite.

**Acceptance Scenarios**:

1. **Given** the page's address, **When** a listener opens it, **Then** a page headed «Що нового»
   lists every release, newest first, each under its own heading carrying the version, with its date
   and a list of its changes.
2. **Given** the browser has scripts turned off, **When** a listener opens the page, **Then** every
   release and every change is on the page as it is with scripts on.
3. **Given** a screen reader, **When** a listener lists the headings, **Then** there is one page
   heading and one heading per release, and the date of each release is announced as a date in
   words (for example «15 грудня 2026»).
4. **Given** forced colours or a request for more contrast, **When** the page is shown, **Then**
   every piece of text stays readable and nothing on the page depends on colour alone.

---

### User Story 2: See the site's version on every page (Priority: P1)

On any page, a listener finds the site's current version in the footer, and following it opens «Що
нового». A listener reporting a problem can name the version they saw.

**Why this priority**: the version is how a listener finds the page at all, and how a problem report
names the site it is about. It is P1 alongside the page because each is half of what the owner asked
for.

**Independent Test**: open several pages (front page, a book, the catalogue, an account page, the
not-found page); each footer shows the same version, and activating it by keyboard opens «Що
нового».

**Acceptance Scenarios**:

1. **Given** any page of the site, **When** a listener reaches the footer, **Then** it shows the
   current version as a link.
2. **Given** the footer's version link, **When** a listener activates it by keyboard or pointer,
   **Then** «Що нового» opens.
3. **Given** a screen reader, **When** a listener reaches the version link, **Then** it is heard as
   «Версія 1.2, Що нового» (with the current version), the same words as the text drawn.
4. **Given** the browser has scripts turned off, **When** any prerendered page is opened, **Then**
   the footer shows the version link.
5. **Given** the newest release on «Що нового», **When** the footer is read on any page, **Then** the
   version it shows is that release's version.

---

### User Story 3: Add an entry with each change a listener notices (Priority: P2)

Whoever builds a feature that a listener will notice writes its entry in the same change: a new
release at the top with the next version, today's date and a few plain sentences. The footer follows
by itself. A change a listener will not notice (tooling, tests, documentation, dependency updates)
adds no entry and leaves the version as it was.

**Why this priority**: it is what keeps the page true after this feature. It is P2 because on the
day this ships the seed entries already make the page true; the process matters from the next
feature on.

**Independent Test**: add a release to the list in a scratch change; the footer shows its version
with no other edit, and an entry out of order, with a malformed version or with an empty list of
changes fails the project's checks.

**Acceptance Scenarios**:

1. **Given** the project's instructions and its pull request template, **When** a contributor
   prepares a change, **Then** they are told when an entry is needed, where it goes, how to choose
   the version and how to write it.
2. **Given** a new release added at the top of the list, **When** the site is built, **Then** the
   footer on every page shows the new version, with no other edit.
3. **Given** a release whose version is not greater than the one below it, or whose date is earlier
   than the one below it, or which lists no changes, **When** the project's checks run, **Then** they
   fail and say which release is wrong.
4. **Given** a change that a listener does not notice, **When** it is merged, **Then** the version
   and the page are unchanged.

---

### Edge Cases

- A change merged on a later day than its entry says: the date is the day the change reaches the
  live site; the contributor corrects it before merging if it slipped.
- Several listener-visible changes on one day: from this feature on, each pull request a listener
  notices is its own release with its own version, unless they are one change seen from several
  sides. The seed, reconstructed after the fact, groups each day's merges into one release, because
  that is how a listener met them.
- A release that is rolled back: the live site runs the earlier build, so its footer shows the
  earlier version and its page lacks the withdrawn entry, which stays consistent because both come
  from the same build.
- A change that removes something listeners used: it gets an entry like any other, saying plainly
  what is gone.
- The site before it went online: its history is not invented release by release; it is summarised
  honestly in release «1.0», which says the library opened and what it could do.
- A long list after years of releases: the page stays one page; nothing is hidden behind paging.
- A book added to or withdrawn from the catalogue: this is content, not a site change, and needs no
  entry.

## Requirements _(mandatory)_

### Functional Requirements

**The page**

- **FR-001**: The site MUST have a page headed «Що нового» at an address of its own, under the same
  page furniture (banner, footer, skip link) as every other page.
- **FR-002**: The page MUST list every release, newest first. Each release MUST show its version, its
  date and one or more changes.
- **FR-003**: Each release MUST be a section whose heading is its version («Версія 1.2») and nothing
  else; its date stands on the line under the heading, and its changes follow as a list. Releases
  carry no title of their own. The page MUST have exactly one top-level heading.
- **FR-003a**: The page MUST list only releases that have reached the live site; it MUST NOT
  announce plans or work in progress.
- **FR-004**: Each date MUST be shown in Ukrainian words (day, month name, year) and MUST also be
  given in a form that assistive technology and machines recognise as a date.
- **FR-005**: The changes of a release MUST be a list, each item one or two short sentences in plain
  Ukrainian addressed to listeners: what they can now do, what works differently, or what was
  fixed that they could have met. They MUST NOT name technologies, code, tests, tooling, pull
  requests or internal work.
- **FR-006**: The page MUST be generated ahead of time with the rest of the public pages, so it is
  complete and readable with scripts turned off.
- **FR-007**: The page MUST carry a document title and a short description of its own, and follow
  the same indexing policy as the rest of the public site.
- **FR-008**: The page MUST match the site's visual identity: the same column, type, surfaces and
  ground as the about page, with no new decoration under text.

**The version**

- **FR-009**: The site's version MUST be a number a listener can read and say aloud: two parts, a
  major and a minor number, written as «1.2». The minor number grows by one with each release that
  changes something a listener notices; the major number grows only when the owner decides a change
  is large enough to mark, and the minor number then starts again at 0. The first release is «1.0»,
  the day the site went online (2026-12-10); nothing before it is numbered.
- **FR-010**: Changes a listener does not notice MUST NOT change the version, even though every
  merge is released.
- **FR-011**: The footer of every page MUST show the current version as a link to «Що нового»,
  reading «Версія 1.2 · Що нового» (the dot drawn but not heard, so a screen reader hears «Версія
  1.2, Що нового»). Its accessible name MUST be that visible text. It stands at the footer's first
  end, on its own line under the sentence about the library, outside the footer's list of links.
- **FR-012**: The version the footer shows MUST be the version of the newest release on «Що нового»,
  taken from the same single source, so the two cannot disagree.
- **FR-013**: The footer's version link MUST be present in every prerendered page, so it shows with
  scripts turned off.

**Keeping it true**

- **FR-014**: The releases MUST be written by hand in one place in the repository and MUST NOT be
  generated from commit or pull request history.
- **FR-015**: The project's checks MUST fail when the list of releases is out of order or has a
  gap (going down the list, each version is exactly one step older than the one above it, the oldest
  is «1.0», and no date is later than the one above it), when a version is not in the two-part form,
  when a date is not a real calendar date, when a release has no changes, or when a change is longer
  than two sentences or 240 characters or contains a Latin letter or an obvious developer word.
- **FR-016**: The project's instructions for contributors and the pull request template MUST say
  that a change a listener notices adds a release in the same change, how to choose its version and
  date, and how to write its entries.
- **FR-017**: The page MUST be seeded with releases for what has already reached the live site,
  written honestly from the merged history, grouped so that each release is something a listener
  experienced, with maintenance, tooling, tests and documentation left out.

**Accessibility**

- **FR-018**: The page and the footer link MUST pass the project's accessibility suite with no
  critical or serious violations and no unchecked contrast, in the default, more-contrast and
  forced-colours modes, at phone, tablet and desktop widths.
- **FR-019**: Everything on the page and the footer link MUST be operable by keyboard alone, with a
  visible focus indicator, and the link MUST meet the site's minimum target size.

**Housekeeping**

- **FR-020**: The backlog's item «Site version and changelog» MUST be struck out in the same change,
  with a note of where it was done.

### Key Entities

- **Release**: something that reached the live site and that a listener notices. Has a version (two
  parts), a date (the day it reached the live site) and an ordered list of changes.
- **Change**: one plain-language sentence or two about one thing a listener can see, do or no longer
  meets.
- **Current version**: the version of the newest release; what the footer shows.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: From any page, «Що нового» is one activation away (the footer's version link), by
  keyboard or pointer.
- **SC-002**: On 100% of the prerendered pages the footer shows the same version, and it equals the
  newest release's version.
- **SC-003**: With scripts turned off, the page shows 100% of its releases and changes.
- **SC-004**: The accessibility suite reports zero critical or serious violations and zero unchecked
  contrast on the page and the footer, at 390, 1024 and 1440 pixels wide.
- **SC-005**: A list of releases that is out of order, malformed or has an empty release cannot be
  merged: the project's checks fail on it.
- **SC-006**: Adding a release for a new feature is an edit to one place; nothing else needs
  changing for the footer and the page to show it.
- **SC-007**: No change on the page names a technology, code, a test, tooling or a pull request; each
  change is at most two sentences.

## Assumptions

- The site went online on 2026-12-10. What was built before that was never seen by a listener as
  separate releases, so the seed starts with release «1.0» for the opening, describing what the
  library could do then, and adds a release for each later day a listener-visible change went live.
- The version is about what listeners see, not about the build. The build's own identity stays where
  the operators already read it (the health check) and is not shown to listeners.
- The phone menu (the drawer) does not gain a link to the page: the footer is on every page,
  including on a phone, and the version is metadata rather than a section of the library.
- The releases are few enough (tens over years) that one unpaged page stays comfortable.
- Unmerged features that predate this one and merge after it add their own release when they rebase;
  any that merge before it are added to the seed when this feature rebases.
- No account, no network read and no personal data are involved: the page is the same for everyone.
