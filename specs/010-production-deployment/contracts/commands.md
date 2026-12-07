# Contract: Command-Line Verbs

**Feature**: `specs/010-production-deployment/` | Requirements FR-013, FR-017 to FR-019, FR-027 to FR-036 | Research R10, R11, R13

`VoxLib.Api` keeps one entry point. With no verb it serves, as today. With a verb it builds the same
service collection, runs the verb and exits; it never starts the web server. Verbs are dispatched at
the top of `Program.cs`, which stays the composition root.

## `release`

Run by the platform as `release_command = "release"` (the image's `ENTRYPOINT` is
`dotnet VoxLib.Api.dll`, so the machine runs `dotnet VoxLib.Api.dll release`).

| Step | Does                                                                                                                | Exit on failure |
| ---- | ------------------------------------------------------------------------------------------------------------------- | --------------- |
| 1    | `ProductionSettings` check; every empty required setting is named                                                   | `2`             |
| 2    | `Database.MigrateAsync()`; names the migration that failed                                                          | `3`             |
| 3    | `CatalogueSync.Validate(CatalogueSource.Embedded())`; every problem is listed, nothing is written                   | `4`             |
| 4    | Covers: store each embedded cover whose digest differs                                                              | `5`             |
| 5    | Recordings: `StoredAtAsync` for every key in the source; lists every missing key                                    | `6`             |
| 6    | `CatalogueSync.SyncAsync(CatalogueSource.Embedded())`, the only step that changes what readers see; a write failure | `4`             |
|      | Success                                                                                                             | `0`             |

Each step logs one line on success. Steps run in order and stop at the first failure. Step 2 runs
before the sync because a release may add a column the sync writes. The sync is last on purpose: every
check that can refuse the release (3 to 5) runs before the live catalogue is touched, so a refused
release changes nothing readers see. Covers uploaded in step 4 are idempotent by digest, and step 2's
migrations are compatible with the release before (FR-020). The whole command must finish within
`release_command_timeout` (10 minutes).

Output on success, as an example:

```text
release: settings ok
release: migrations applied: 20270110120000_Example (1)
release: covers stored: 2, unchanged: 6
release: recordings present: 8 of 8
release: Catalogue synchronised: books 0 added, 1 updated, 0 withdrawn, 3 unchanged; people 0 added, 0 updated, 4 unchanged.
```

## `upload-recordings <book-slug> <directory> [--replace]`

Run by the owner from the dev container with audio write credentials in the environment
(`Audio__ServiceUrl`, `Audio__AccessKey`, `Audio__SecretKey`, loaded from the gitignored
`.env.production-audio`):

```bash
set -a; . ./.env.production-audio; set +a
dotnet run --project backend/src/VoxLib.Api -- upload-recordings stratehiia-i-taktyka-liderstva ~/audio/willink
```

| Step | Does                                                                                                                                                                 |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Reads `backend/src/VoxLib.Dal/Seed/books.json` from the working tree (not the embedded copy) and finds the book; exit `1` if absent                                  |
| 2    | Lists `*.mp3` in the directory in ordinal name order; exit `1` if their count differs from the book's chapter count                                                  |
| 3    | Prints, per chapter: position, title, file, its duration by `ffprobe`, the declared running time, and `WARNING` beyond 1% difference                                 |
| 4    | Gives every chapter without a recording key `recordings/<uuid v4>.mp3`                                                                                               |
| 5    | For each chapter: if storage holds the key and `--replace` is absent, skips it and says so; otherwise uploads with `IAudioStorage.PutAsync(key, file, "audio/mpeg")` |
| 6    | Writes the keys back into `books.json`, preserving its formatting (two-space indent, one chapter per object)                                                         |
| 7    | Prints: what was uploaded, skipped and replaced, and "Mirror the chapters in content.md, then commit books.json."                                                    |

Exit `0` when every chapter has an object under its key at the end, `1` otherwise. The tool never
deletes an object and never changes a chapter's title, position or running time.

## Startup (no verb)

| Environment           | Migrates on start                | Synchronises on start | Stores covers on start | Uploads dev recordings            |
| --------------------- | -------------------------------- | --------------------- | ---------------------- | --------------------------------- |
| Development and tests | yes                              | yes                   | yes                    | when `Audio:SeedDirectory` is set |
| Production            | no; exits `3` if any are pending | no                    | no                     | never                             |
