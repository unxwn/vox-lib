# Research: Site Version and «Що нового» (025)

Every decision below was taken against the code on `main` at 39ae87f. No item was left open.

## R1. The version scheme

**Decision**: `MAJOR.MINOR`, two whole numbers, shown as «Версія 1.2». The first release is `1.0`,
dated 2026-12-10, the day the site went online. Each release that a listener notices takes the next
minor number. The major number moves only when the owner decides a change is large enough to mark
(the administration panel or the brand change in the backlog are the kind of thing meant), and the
minor number then restarts at 0. A change a listener does not notice takes no number at all.

**How it relates to the deploy**: every merge into `main` is built and released by `deploy.yml`, and
most merges change nothing a listener sees (tests, tooling, documentation, dependency bumps). The
version is therefore not a build number: it is the number of the newest listener-visible release
that the running build contains. A merge without a release ships the same version again, which is
correct, because the listener's site is the same. The version is compiled into the image with the
rest of the frontend, so a rollback (`deploy.yml` with a `revision`) shows the older version and the
older page together, with no state to correct. The operators' identity of a build stays the commit
sha that `/health` already answers with (`revision`); it is not shown to listeners.

**Uniqueness under parallel branches**: the `protect main` ruleset requires a branch to be up to date
with `main` before it merges. Two branches that both add `1.3` conflict at the top of the same list
when the second rebases, and the second renumbers to `1.4`. The unit test of R6 refuses a gap or a
repeat, so a careless resolution cannot pass CI either.

**Alternatives considered**:

- Three-part semantic versioning (`1.2.0`): the patch number has no meaning for a listener. A fix a
  listener could have met is news to them and gets a release; a fix they could not have met gets
  nothing. Two parts carry everything the listener needs.
- Calendar versions (`2026.12.15`): long to read aloud, and two releases on one day need a suffix.
  The date is already shown beside each version.
- A build counter or the commit sha: changes on every merge, including the ones a listener cannot
  see, so it cannot be tied to anything on the page; a sha cannot be said aloud.
- `package.json`'s `version`: a second place to keep in step with the list, which FR-012 forbids,
  and it already means "the workspace package", not "the site".

## R2. Where the entries live

**Decision**: one TypeScript module, `frontend/src/changelog/releases.ts`, holding a typed
`RELEASES` array, newest first, and `CURRENT_VERSION = RELEASES[0].version`. Both the page and the
footer import it, so FR-012 holds by construction: there is one source and the footer reads its
first element. It is a pure module (no React, type-only imports, sibling imports with `.ts`), so the
`node --test` unit run can import it as `frontend/CLAUDE.md` requires for `src/history/`.

**Rationale**: the type checker refuses a release without a version, a date or changes; the module
needs no build plumbing, no parser and no network read; and the prerender bakes it into every
document like any other copy. Editing it is a one-place change (SC-006).

**Alternatives considered**:

- A Markdown `CHANGELOG.md` parsed at build time: friendlier to read on GitHub, but needs a parser and
  a format convention the build must enforce, and a second step for the footer. Rejected for the
  plumbing it adds to save nothing a listener sees.
- JSON: no types, and no place for the comment that tells a contributor how to add a release.
- An API resource backed by a table: an administration panel for releases is not asked for, and
  Constitution VII rejects the abstraction. The page would also stop being complete without the API.

## R3. The address and the trail

**Decision**: `/whats-new`, a top-level route beside `/about`, inside the `layout()` in
`frontend/src/routes.ts`. The trail is «Головна › Що нового», added to `TOP_LEVEL` in
`frontend/src/catalogue/breadcrumbs.ts`. The address is English like every other (`/about`,
`/books`, `/authors`), and the page's visible name is Ukrainian.

**Alternatives considered**: `/changelog` (a developer's word, and the page is for listeners);
`/about/whats-new` (makes it a child of about, which it is not, and changes the about page's trail
logic for one page).

## R4. Generated ahead of time

**Decision**: add `'/whats-new'` to the fixed list in `frontend/scripts/catalogue-paths.mjs`, after
`'/about'`. That one list feeds both the prerender (`react-router.config.ts`) and the sitemap
(`write-sitemap.mjs`), so the page is emitted as `build/client/whats-new/index.html` and listed in the
sitemap like `/about`. The route has no loader: its content is the imported module, so the
prerendered document holds every release and the footer's link with scripts off (FR-006, FR-013).
The indexing policy is the site's existing one (every response carries `X-Robots-Tag: noindex`
since #111), so nothing is added for FR-007 beyond the page's own title and description.

**Consequences**: `tests/prerender/sharing.spec.ts` lists the sitemap's expected addresses and must
gain `/whats-new`; `tests/prerender/prerender.spec.ts` gains the document's existence and content.

## R5. The footer link

**Decision**: the footer's first end becomes a `<div className="site-footer__identity">` holding the
existing sentence (`<p className="site-footer__about">`) and a new
`<p className="site-footer__version">` with one `Link` to `/whats-new` whose child is
`<Separated pieces={[`Версія ${CURRENT_VERSION}`, 'Що нового']} />`. `Separated`
(`frontend/src/components/Separated.tsx`) already draws « · » hidden from assistive technology and
supplies a visually hidden comma, so the drawn text is «Версія 1.2 · Що нового» and the accessible
name is «Версія 1.2, Що нового», with no `aria-label` (clarification 2; `frontend/CLAUDE.md`,
"Accessible names"). The link stays outside `#site-map`, so the drawer's mirror of the site map
(`nav-drawer.spec.ts`) is untouched (clarification 3).

The link takes the footer links' existing treatment (`.site-footer__links a`: `min-width` and
`min-height` from `--target-min`, the muted colour that turns to `--text` on hover and focus), by
widening that rule's selector to `.site-footer__version a` rather than writing a second copy.

**Consequences for existing specs**: `shell.spec.ts` "the footer" reads `footer.locator('p')` and
expects one sentence; with a second paragraph it must read `.site-footer__about`. Specs that take
the footer's last link (`player-close.spec.ts`, `site-message.spec.ts`) still get the font licence,
since the version link comes first in the footer. `header-search.spec.ts` takes `locator('p').first()`,
still the sentence.

**Alternatives considered**: a list item in the site map (makes the version look like a section and
adds a destination the drawer would have to mirror); the version as plain text with a separate «Що
нового» link (two targets for one idea); an `aria-label` such as «Що нового, версія 1.2» (differs
from the drawn text, which the project forbids).

## R6. Keeping the list true: the check

**Decision**: `frontend/tests/unit/releases.test.ts`, run by `pnpm --filter frontend test:unit`,
which CI's `frontend (lint + build)` job already runs before the build. It asserts, naming the
release at fault in every message:

1. the list is not empty, and the last (oldest) release is `1.0`;
2. every version matches `^(0|[1-9]\d*)\.(0|[1-9]\d*)$`;
3. versions go down by exactly one step: either the same major and a minor one lower, or a major one
   lower with the newer release's minor at 0 (no gaps, no repeats);
4. every date is `YYYY-MM-DD`, a real calendar date (round-trips through `Date.UTC`), and no date is
   later than the one above it;
5. every release has at least one change, each non-empty after trimming, at most two sentences (at
   most two of `.`, `!`, `?` followed by a space or the end) and at most 240 characters;
6. no change contains a Latin letter, or the words «реліз», «деплой», «коміт», «тест», «баг» or
   «сервер» (SC-007's mechanical half; the rest is review);
7. `CURRENT_VERSION` equals `RELEASES[0].version`.

**Rationale**: FR-015 and SC-005 need a failure before merge, and the cheapest place that runs on
every pull request is the unit step. The footer-equals-newest obligation (FR-012, SC-002) is proved
twice: by construction plus item 7, and in the browser by `whats-new.spec.ts`, which reads
`RELEASES[0]` from the module and expects it in the footer of several pages.

## R7. Dates in words

**Decision**: `releaseDateInWords('2026-12-15')` → «15 грудня 2026», in `releases.ts`, splitting the
string rather than building a `Date`, so the time zone of the build machine cannot move a date by a
day. It reuses `MONTHS_GENITIVE` from `frontend/src/history/messages.ts` (a pure module the unit run
already imports) rather than writing the month names a second time. The page renders
`<time dateTime="2026-12-15">15 грудня 2026</time>` (FR-004).

## R8. The page's shape and look

**Decision**: the about page's frame: `<div className="catalogue whats-new">` with
`<h1 className="catalogue__heading">Що нового</h1>`, one lead paragraph, then per release a
`<section className="whats-new__release">` (no accessible name, so no extra landmark) holding
`<h2>Версія 1.2</h2>`, `<p className="whats-new__date"><time …></p>` and
`<ul className="whats-new__changes">`. The CSS goes in `frontend/src/styles/catalogue.css` beside
the about rules, tokens only (`check-design-tokens.mjs`): the release section takes the about
section's rhythm and structural rule, the `h2` the about `h2`'s display face and size, the date
`--text-muted` (the pair the about page already uses on the same surface), the list its normal
markers and `line-height: 1.6`. No decoration is added (FR-008). The page is added to
`PAGES_IN_SCOPE` in `tests/a11y/pages.ts`, which by itself puts it under `contrast.spec.ts`,
`target-size.spec.ts`, `typography.spec.ts` and `high-contrast.spec.ts` (FR-018).

## R9. The process for later features

**Decision**: the rule is written where a contributor meets it:

- `CLAUDE.md`, "Git workflow": one bullet saying a change a listener notices adds a release at the top
  of `frontend/src/changelog/releases.ts` in the same pull request, with the next version, the merge
  day's date (corrected on the last rebase if it slips) and one or two plain Ukrainian sentences per
  change, and that a change a listener does not notice adds nothing.
- `.github/pull_request_template.md`, "Test plan": one checkbox, «A listener notices this: a release
  is added to `frontend/src/changelog/releases.ts` (or nothing a listener notices changed)».
- `.specify/templates/tasks-template.md`, "Polish": one task line, so every future `tasks.md` carries
  the step.
- `docs/DEPLOYMENT.md`, "Recurring tasks": a short section «The version listeners see», after
  "Roll back", saying what the footer's version is, that a merge without a release keeps it, that a
  rollback shows the older one, and that the build's sha stays on `/health`.
- `frontend/src/changelog/releases.ts`'s own header comment repeats the rules for the person editing
  it.

**Branches already open**: 022 (player sheet), 023 (library remove) and 024 (home showcase) were
started before this process. Whichever of them merges after 025 adds its own release on its last
rebase; any that merged before 025 is added to the seed by 025's implementer on 025's last rebase
(a task checks `git log origin/main`).

## R10. The seed

**Decision**: three releases, written in `contracts/releases.md`, drawn from the merged pull requests:

- `1.0`, 2026-12-10: the opening (#99), summarising what a listener could do that day, from #32, #33,
  #38, #72, #79, #80, #81, #82, #87, #89, #91, #95 and #98.
- `1.1`, 2026-12-11: the front page and the about page copy (#111's about page change, #112). #111's
  indexing header is not listener-visible and is left out.
- `1.2`, 2026-12-15: the expanded player (#109), motion (#110), loading states (#116), the account
  pages, the avatar panel, the feedback kinds and the library's history and notes views (#117).

Left out as maintenance: every `chore`, `docs`, `ci`, `test` and `build(deps)` merge, #118 (the
browser suite on the built site), #123, #125 and #126.
