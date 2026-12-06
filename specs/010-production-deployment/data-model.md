# Data Model: Production Deployment

**Feature**: `specs/010-production-deployment/` | **Date**: 2026-12-06

**No migration.** This feature changes no table. Withdrawal reuses `PublicationState.Draft`, the
cover digest lives in object metadata, and the release is described by the image rather than by a
row. What it does define is how the repository's catalogue maps onto existing rows, and the shapes
of the files and objects that sit around the database.

## 1. Catalogue source to database

The source is `books.json`, `authors.json` and the cover images embedded in `VoxLib.Dal`, read
through `CatalogueSource` (`CatalogueSource.Embedded()` in the application; tests construct their
own). Identity and field ownership:

| Row                                                         | Identity in source → database | Fields the sync owns                                                             | Never touched                 |
| ----------------------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------- | ----------------------------- |
| `authors`                                                   | `slug` → `authors.slug`       | `name`, `sort_name`                                                              | `id`                          |
| `books`                                                     | `slug` → `books.slug`         | `title`, `description`, `cover_key`, `narrator`, `language`, `publication_state` | `id`, `added_to_catalogue_at` |
| `book_authors`                                              | `(book, author slug)`         | the whole set per book, and each `role`                                          |                               |
| `chapters`                                                  | `(book, position)`            | `title`, `running_time`, `recording_key`                                         | `id`, `book_id`, `position`   |
| `listening_positions`                                       | not in the source             | nothing; rows go only by the existing cascade when their chapter is removed      | everything else               |
| `accounts`, `sessions`, `data_protection_keys`, `account_*` | not in the source             | nothing                                                                          | everything                    |

### Operations, per run, in one transaction

| Situation                                                | Result                                                                | Counted as |
| -------------------------------------------------------- | --------------------------------------------------------------------- | ---------- |
| Person in source, not in database                        | inserted                                                              | added      |
| Person in both, a field differs                          | updated in place                                                      | updated    |
| Person in database, not in source                        | left as is; has no public page once no published book credits them    | unchanged  |
| Book in source, not in database                          | inserted with its credits and chapters, `added_to_catalogue_at = now` | added      |
| Book in both, any owned field, credit or chapter differs | updated in place; chapters by position as below                       | updated    |
| Book in both, nothing differs                            | no write                                                              | unchanged  |
| Book in database, not in source, not `Draft`             | `publication_state = Draft`                                           | withdrawn  |
| Book in database, not in source, already `Draft`         | no write                                                              | unchanged  |
| Chapter position in both                                 | title, running time, recording key updated where they differ; id kept | (book)     |
| Chapter position only in source                          | inserted                                                              | (book)     |
| Chapter position only in database                        | deleted; its listening positions cascade (005 edge case)              | (book)     |

A book that the source marks `Draft` is updated to `Draft` like any other field change and counted
as updated. A withdrawn book that reappears in the source is matched by slug and updated, keeping
its id, so its listening positions and (with 008) library entries are back with it.

### Validation, before any write

Every rule is checked over the whole source and every failure is collected, so one run names all
problems (`CatalogueInvalid`, exit code `4` in the release):

| Rule                                             | Existing or new |
| ------------------------------------------------ | --------------- |
| A credit names a person `authors.json` holds     | existing        |
| A person's `slug` equals `AuthorSlug.From(name)` | existing        |
| No two people share a slug                       | existing        |
| No recording key belongs to two chapters         | existing (005)  |
| No two books share a slug                        | new             |
| No two chapters of one book share a position     | new             |
| Every chapter position is at least 1             | new             |

### Recording keys within one run

`ix_chapters_recording_key` is unique and not deferrable. Before writing, every chapter whose key
changes in this run has its key set to null and the change flushed; then the new keys are written.
At no point does the index see one key on two rows.

### Report

```text
Catalogue synchronised: books 1 added, 2 updated, 1 withdrawn, 1 unchanged; people 1 added, 0 updated, 4 unchanged.
```

One information line per run; `0 added, 0 updated, 0 withdrawn` on a second identical run (SC-005).

## 2. Covers in storage

| Object key                       | Body              | Metadata and headers                                                                           |
| -------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------- |
| `covers/<coverKey>-<width>.webp` | the embedded file | `Content-Type: image/webp`, `Cache-Control: public, max-age=86400`, `x-amz-meta-sha256: <hex>` |

The release stores a cover when `StoredDigestAsync(key)` is null or differs from the embedded file's
SHA-256. Objects are never deleted. Covers stored by an older seeder have no digest and are stored
once more on the first release, which is harmless.

## 3. Recordings in storage

Unchanged from 005: `recordings/<uuid>.mp3`, `Content-Type: audio/mpeg`, `Cache-Control: no-store`,
private bucket. In production they are put there by the upload tool only, and their keys are
committed in `books.json`. The release reads `StoredAtAsync` for each declared key.

## 4. Site rules file

Written by `frontend/scripts/write-site-rules.mjs` to `build/client/site-rules.json`, read by
`SiteRules` from `Site:Root`:

```json
{
  "redirects": [
    { "from": "^\\/page\\/1\\/?$", "to": "/books" },
    { "from": "^\\/page\\/(\\d+)\\/?$", "to": "/books/page/$1" }
  ]
}
```

`from` is `RegExp.prototype.source` of each rule, compiled in .NET with
`RegexOptions.ECMAScript | RegexOptions.CultureInvariant`. A file that is missing or malformed when
`Site:Root` is set stops the application at start.

Shared case list, `frontend/tests/site-rules-cases.json`, read by both test suites:

```json
[
  { "path": "/page/1", "status": 301, "location": "/books" },
  { "path": "/page/3/", "status": 301, "location": "/books/page/3" },
  { "path": "/page/3?x=1", "status": 301, "location": "/books/page/3?x=1" },
  { "path": "/covers/missing.svg", "status": 404 },
  { "path": "/books/stratehiia-i-taktyka-liderstva", "status": 200 },
  { "path": "/account", "status": 200 }
]
```

`status` is what the host answers; the Node test reads `301` as "`redirectFor` returns `location`
without its query", `404` as "`looksLikeAFile` is true" and `200` as "neither rule applies". The
backend test requests each path from a test site root and compares status and `Location`.

## 5. Release identity

| Where                          | Value                                                 |
| ------------------------------ | ----------------------------------------------------- |
| Image tag                      | `ghcr.io/<owner>/vox-lib:<full sha>`                  |
| `SOURCE_REVISION` in the image | the same sha                                          |
| `/health`                      | `{ "status": "ok", "utc": "…", "revision": "<sha>" }` |
| Platform release list          | `fly releases` shows the image per release            |

## 6. Daily copy

| Object key                               | Body                      | Lifetime                               |
| ---------------------------------------- | ------------------------- | -------------------------------------- |
| `daily/voxlib-<YYYY-MM-DD>T<HHMM>Z.dump` | `pg_dump --format=custom` | deleted by bucket lifecycle at 30 days |

Bucket `vox-lib-backups`, private, no public access, its own token (write only to this bucket).

## 7. Settings

The complete list, with where each lives and which change on the domain move, is
[contracts/configuration.md](./contracts/configuration.md).
