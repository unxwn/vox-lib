# Implementation Plan: Site Version and «Що нового»

**Branch**: `feature/changelog` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/025-changelog/spec.md`

## Summary

A hand-written list of releases, in one pure TypeScript module, feeds a new prerendered page at
`/whats-new` and a link in the footer of every page that reads «Версія 1.2 · Що нового». The version
is `MAJOR.MINOR` and counts only releases a listener notices, so it is independent of the deploy that
runs on every merge. A unit test in CI keeps the list ordered and well formed, browser specs prove
the page and the footer (scripts on and off, axe, keyboard, forced colours), and the rule for adding
a release is written into `CLAUDE.md`, the pull request template, the spec-kit tasks template and the
deployment guide. The page is seeded with three honest releases (1.0 the opening on 2026-12-10, 1.1,
1.2). Frontend only: no API, no database, no backend change.

## Technical Context

**Language/Version**: TypeScript 7 (`tsc -b`), React 19, React Router 8 framework mode, Vite 8

**Primary Dependencies**: none new

**Storage**: none; a constant compiled into the frontend build (research R2)

**Testing**: `node --test` unit tests (`pnpm --filter frontend test:unit`, run in CI); Playwright
with `@axe-core/playwright` browser specs, run as a whole with `pnpm test:a11y:built`

**Target Platform**: the prerendered static site served by the API's host on Fly.io; every browser
the site supports, with and without scripts

**Project Type**: web application (frontend change only)

**Performance Goals**: none beyond the site's; the page is a static document of a few kilobytes

**Constraints**: readable with scripts off (prerendered); WCAG 2.2 AA; design tokens only in CSS
(`check-design-tokens.mjs`); pure modules importable by `node --test`

**Scale/Scope**: one route, one module, one footer change, tens of releases over years

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

1. **Accessibility**: yes. One `h1`, one `h2` per release, dates in `<time>` with words, changes in
   a list, no interactive content of its own; the footer link's name is its drawn text with the
   separator hidden and a heard comma (`Separated`), target size from `--target-min`. The page joins
   `PAGES_IN_SCOPE`, so contrast, target size, typography and high contrast specs cover it; a new
   spec covers keyboard, headings and scripts off. No decoration is added. No playback is involved.
2. **Dependency rule**: not touched; no backend change.
3. **Audio and access**: not touched; the page is public catalogue-like content, no audio.
4. **HTTP**: no new API route. `/whats-new` is a page address, like `/about`, called by the router.
5. **Tests**: no endpoint behaviour changes. The behaviour is proved by `releases.test.ts`,
   `whats-new.spec.ts`, the `PAGES_IN_SCOPE` walks and the prerender specs (research R6, R8).
6. **Abstractions**: none of Principle VII's deferred items is adopted.

Re-check after Phase 1 design: unchanged, all pass. No Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/025-changelog/
├── plan.md              # this file
├── research.md          # R1 version scheme to R10 the seed
├── data-model.md        # Release, the list, the current version
├── quickstart.md        # how to see it work
├── contracts/
│   ├── releases.md      # the module's exports and the seed text, to copy exactly
│   └── ui.md            # the page's structure and the footer link
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
frontend/
├── src/
│   ├── changelog/
│   │   └── releases.ts            # NEW: RELEASES, CURRENT_VERSION, releaseDateInWords
│   ├── routes/
│   │   └── whats-new.tsx          # NEW: the page
│   ├── routes.ts                  # + route('whats-new', ...)
│   ├── catalogue/
│   │   ├── meta.ts                # + whatsNewMeta()
│   │   └── breadcrumbs.ts         # + TOP_LEVEL['whats-new']
│   ├── components/
│   │   └── SiteFooter.tsx         # + the identity block and the version link
│   └── styles/
│       ├── catalogue.css          # + .whats-new__*
│       └── shell.css              # + .site-footer__identity, __version
├── scripts/
│   └── catalogue-paths.mjs        # + '/whats-new' (prerender and sitemap)
└── tests/
    ├── unit/
    │   └── releases.test.ts       # NEW: the list's rules (research R6)
    ├── a11y/
    │   ├── whats-new.spec.ts      # NEW: page, headings, footer link, keyboard, scripts off
    │   ├── pages.ts               # + /whats-new in PAGES_IN_SCOPE
    │   └── shell.spec.ts          # + trail; footer sentence read by class
    └── prerender/
        ├── prerender.spec.ts      # + the emitted document and its content
        └── sharing.spec.ts        # + /whats-new in the sitemap's expected list

CLAUDE.md                          # + the rule, in "Git workflow"
.github/pull_request_template.md   # + one Test plan checkbox
.specify/templates/tasks-template.md  # + one Polish task line
docs/DEPLOYMENT.md                 # + what the footer's version is
docs/BACKLOG.md                    # strike «Site version and changelog»
```

**Structure Decision**: the existing frontend layout. The module gets its own folder,
`src/changelog/`, because it is neither catalogue nor history, and the page is an ordinary route
beside `about.tsx`.

## Key decisions (details in research.md)

- **Version**: `MAJOR.MINOR`, `1.0` on 2026-12-10, minor + 1 per listener-visible release, major
  only by the owner's decision; merges a listener cannot see keep the version (R1).
- **Where entries live**: `frontend/src/changelog/releases.ts`, typed, newest first (R2).
- **Address**: `/whats-new`, trail «Головна › Що нового», prerendered and in the sitemap through
  `catalogue-paths.mjs` (R3, R4).
- **Footer**: `CURRENT_VERSION` imported from the same module, drawn by `Separated` as «Версія 1.2 ·
  Що нового», outside the site map (R5).
- **Check**: `tests/unit/releases.test.ts` in CI's unit step, plus a browser spec that reads the
  module (R6).
- **Process**: `CLAUDE.md`, the PR template, the tasks template, `docs/DEPLOYMENT.md` and the
  module's own header (R9).

## Complexity Tracking

None.
