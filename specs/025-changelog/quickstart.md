# Quickstart: Site Version and «Що нового» (025)

Run from the worktree root. Ports are the worktree slot's (see `.env.worktree`); the defaults below
are slot 0's.

## 1. The list is valid

```bash
pnpm --filter frontend test:unit
```

Expected: `releases.test.ts` passes. To see the check work, move `1.1` above `1.2` in
`frontend/src/changelog/releases.ts`, rerun, and expect a failure naming `1.1`; then undo.

## 2. The page and the footer in the browser

```bash
pnpm test:a11y:built
```

This builds the frontend, starts its own API and runs the whole browser suite against the
production build (about six minutes). Expected: all green, including `whats-new.spec.ts`, the
`PAGES_IN_SCOPE` walks (now holding `/whats-new`), `shell.spec.ts` and the prerender specs.

## 3. By hand

1. Open `/` and Tab to the footer: the first footer link reads «Версія 1.2 · Що нового». Press Enter;
   «Що нового» opens with three releases, newest first.
2. With a screen reader, list the headings: «Що нового», «Версія 1.2», «Версія 1.1», «Версія 1.0».
   The footer link is heard «Версія 1.2, Що нового».
3. Turn scripts off and reload `/whats-new` and `/books`: the releases and the footer link are there.
4. Turn on forced colours (DevTools, Rendering) on `/whats-new`: the text, the list markers and the
   footer link are all visible.

## 4. Adding a release (the process)

Add a release at the top of `RELEASES` with the next minor number and today's date; run step 1;
open any page and see the footer show the new version. Undo afterwards.
