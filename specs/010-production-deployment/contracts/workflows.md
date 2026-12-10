# Contract: Workflows

**Feature**: `specs/010-production-deployment/` | Requirements FR-022 to FR-026, FR-039, FR-043 | Research R3, R16 to R18

Four workflows. `ci.yml` keeps its two job names, so the `protect main` ruleset is unchanged.

## `ci.yml` (changed)

The `frontend (lint + build)` job gains three steps after "Typecheck and build", with the API still
running:

| Step                       | Does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Site rules cases           | already covered by `test:unit`, which now includes `site-rules.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Build the production image | `docker build --network host` with `VOXLIB_API_ORIGIN=http://localhost:5080`, `SOURCE_REVISION=${{ github.sha }}`                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Smoke the image            | runs it with `ASPNETCORE_ENVIRONMENT=Production`, the job's database, placeholder storage and mail settings and `ReverseProxy__Mode=None`, publishes it on `8080` without running `release` (the job's database is already migrated), and checks with `curl`: `/health` has the revision; `/page/2` is `301` to `/books/page/2`; `/missing.png` is `404`; `/account` has `X-Robots-Tag: noindex` and the fallback document; `/books` has no `X-Robots-Tag` and has `Content-Security-Policy`; `/assets/<first js file>` has `immutable` |

The `backend (build + test)` job is unchanged; it now runs the new backend tests.

## `deploy.yml` (new)

```yaml
name: Deploy
on:
  workflow_run: { workflows: [CI], types: [completed], branches: [main] }
  workflow_dispatch:
    inputs:
      revision: { description: 'Deploy this existing image (a full sha) instead of building', required: false }
concurrency: { group: deploy-production, cancel-in-progress: false }
permissions: { contents: read, packages: write }
```

| Job      | Runs when                                                                                           | Steps                                                                                                                                                                                                                                                                                                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `build`  | `workflow_run` with `conclusion == 'success'` and `event == 'push'`; or dispatch without `revision` | checkout `head_sha` (or the dispatched ref); PostgreSQL service; API from source with `Covers__PublicBaseUrl=${{ vars.COVERS_PUBLIC_URL }}`; `docker build --network host` with `VOXLIB_SITE_ORIGIN=${{ vars.SITE_ORIGIN }}`, `VOXLIB_API_ORIGIN`, `SOURCE_REVISION`; log in to `ghcr.io` with `GITHUB_TOKEN`; push `ghcr.io/${{ github.repository }}:<sha>` (lower-cased) |
| `deploy` | after `build`, or directly on dispatch with `revision`; environment `production`                    | `superfly/flyctl-actions/setup-flyctl@master` (the action's documented reference); `flyctl deploy --image ghcr.io/…:<sha> --app ${{ vars.FLY_APP }}` with `FLY_API_TOKEN`; the platform runs `release`, a non-zero exit fails this job                                                                                                                                     |
| `verify` | after `deploy`                                                                                      | poll `${{ vars.SITE_ORIGIN }}/health` every 5 s up to 5 minutes until `revision` equals the sha; then `GET /`, `/books`, the first `/books/<slug>` in `/sitemap.xml`, `/api/books?page=1`, each `200`; documents contain `<h1`; fail otherwise                                                                                                                             |

A failure in any job fails the run, and GitHub notifies the owner by email (the account's default
for workflow failures, which the guide asks the owner to keep on).

## `wake.yml` (new)

```yaml
name: Wake
on:
  schedule: [{ cron: '17 * * * *' }]
  workflow_dispatch:
concurrency: { group: wake, cancel-in-progress: true }
permissions: {}
```

One job, no checkout, no secrets:

1. Request `${{ vars.SITE_ORIGIN }}/health` every 5 seconds until `200`, for at most 60 seconds;
   fail if it never answers.
2. Then request it once a minute, five times.
3. Print the `revision` and the seconds the first answer took (the cold start), for the record.

## `backup.yml` (new)

```yaml
name: Backup
on:
  schedule: [{ cron: '30 2 * * *' }]
  workflow_dispatch:
concurrency: { group: backup, cancel-in-progress: false }
permissions: { contents: read }
```

One job in environment `production`. The tools run in a `postgres:<major>` container, where the major
is the server's own (`SHOW server_version_num` from a `postgres:18` psql, divided by 10000), because
`pg_dump` refuses a server newer than itself and R14 puts the database on the provider's newest major:

1. `pg_dump --format=custom --no-owner --no-privileges "$BACKUP_DATABASE_URL" -f voxlib.dump`.
2. `pg_restore --list voxlib.dump > /dev/null` (the file is readable).
3. Upload to `s3://vox-lib-backups/daily/voxlib-<UTC timestamp>.dump` at
   `https://${{ vars.R2_ACCOUNT_ID }}.r2.cloudflarestorage.com` with the backup token.
4. Print the size and the key.

Retention is the bucket's lifecycle rule (30 days), not the workflow's.

## Secrets used, per workflow

| Workflow | Secrets                                                               | Variables                                     |
| -------- | --------------------------------------------------------------------- | --------------------------------------------- |
| `ci`     | none                                                                  | none                                          |
| `deploy` | `FLY_API_TOKEN`                                                       | `FLY_APP`, `SITE_ORIGIN`, `COVERS_PUBLIC_URL` |
| `wake`   | none                                                                  | `SITE_ORIGIN`                                 |
| `backup` | `BACKUP_DATABASE_URL`, `BACKUP_R2_ACCESS_KEY`, `BACKUP_R2_SECRET_KEY` | `R2_ACCOUNT_ID`                               |

Actions are referenced by major version tag, as the existing workflows reference theirs, so
Dependabot's `github-actions` updates keep them current.
