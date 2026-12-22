# Data Model: Site Version and «Що нового» (025)

No database, no API and no stored state. The model is a constant compiled into the frontend
(research R2), whose exact shape is in `contracts/releases.md`.

## Release

| Field     | Type                | Rule                                                                                       |
| --------- | ------------------- | ------------------------------------------------------------------------------------------ |
| `version` | string              | `MAJOR.MINOR`, whole numbers without leading zeros (FR-009)                                 |
| `date`    | string `YYYY-MM-DD` | a real calendar date; the day the release reached the live site                             |
| `changes` | readonly string[]   | at least one; each non-empty, at most two sentences and 240 characters, no Latin letters    |

## The list, `RELEASES`

- Newest first. The first element is the current release; the last is `1.0` (2026-12-10).
- Going down the list, each version is exactly one step older than the one above it: the same major
  and a minor one lower, or a major one lower when the release above has minor 0.
- Going down the list, no date is later than the one above it. Two releases may share a date.
- Validated by `frontend/tests/unit/releases.test.ts` (research R6), which fails CI's
  `frontend (lint + build)` job.

## Current version

`CURRENT_VERSION = RELEASES[0].version`. The footer reads only this (FR-012).

## Lifecycle

A release is added at the top of the list in the pull request that makes the change; it is never
edited afterwards except to correct its date before merge or a factual mistake. A rollback deploys an
older build, whose list and footer are the older ones; nothing is deleted from the source.
