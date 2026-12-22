## Summary

<!-- One paragraph: what this PR does and why. -->

## Changes

<!-- Group by concern, not by commit. Bold labels where it helps a reviewer
     prioritise: **Architecture:** / **Bug N:** / **Conventions:** -->

## Out of scope

<!-- Anything considered and deliberately left out. Link follow-up issues. -->

## Test plan

- [ ] `dotnet format backend/VoxLib.slnx --verify-no-changes`
- [ ] `dotnet test backend/VoxLib.slnx`
- [ ] `pnpm format:check && pnpm lint && pnpm build`
- [ ] Tests added or updated for behaviour changes
- [ ] A listener notices this: a release is added at the top of `frontend/src/changelog/releases.ts` (or nothing a listener notices changed)

<!-- Add manual steps for anything the automated checks do not cover. -->

## Dependencies

<!-- PRs this depends on, or that depend on this. Delete if none. -->
