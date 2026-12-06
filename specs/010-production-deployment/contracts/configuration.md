# Contract: Production Configuration

**Feature**: `specs/010-production-deployment/` | Requirements FR-005, FR-012 to FR-016 | Research R3, R6, R7, R14

Three places hold configuration, and nothing else does:

- **Committed**: `fly.toml`, `appsettings.json`, the `Dockerfile` and the workflows. No secret, and
  nothing that names the site's host.
- **Platform secrets** (`fly secrets set`): everything the running site and the release step need.
  Non-secret values that change with the domain are kept here too, so the domain move edits no file.
- **GitHub** (repository variables, and secrets in the `production` environment): what the
  workflows need to build, deploy, wake and back up.

"Domain" marks what changes when the site moves to a custom domain (SC-007).

## Platform secrets (running site and release step)

| Name                                     | Example or source                                                                                         | Secret | Required | Domain                      |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------ | -------- | --------------------------- |
| `VOXLIB_DB_CONNECTION`                   | `Host=ep-….eu-central-1.aws.neon.tech;Database=voxlib;Username=voxlib_app;Password=…;SSL Mode=VerifyFull` | yes    | yes      |                             |
| `App__BaseAddress`                       | `https://vox-lib.fly.dev`                                                                                 | no     | yes      | yes                         |
| `AllowedHosts`                           | `vox-lib.fly.dev`                                                                                         | no     | yes      | yes                         |
| `ReverseProxy__Mode`                     | `Fly` (`None` only where no proxy is in front)                                                            | no     | yes      | yes (`FlyBehindCloudflare`) |
| `Covers__ServiceUrl`                     | `https://<account-id>.r2.cloudflarestorage.com`                                                           | no     | yes      |                             |
| `Covers__PublicBaseUrl`                  | `https://pub-<id>.r2.dev`                                                                                 | no     | yes      | yes                         |
| `Covers__AccessKey`, `Covers__SecretKey` | R2 token: Object Read and Write, covers bucket only                                                       | yes    | yes      |                             |
| `Audio__ServiceUrl`                      | `https://<account-id>.r2.cloudflarestorage.com`                                                           | no     | yes      |                             |
| `Audio__AccessKey`, `Audio__SecretKey`   | R2 token: Object Read only, audio bucket only                                                             | yes    | yes      |                             |
| `Smtp__Host`                             | `smtp-relay.brevo.com`                                                                                    | no     | yes      |                             |
| `Smtp__Port`, `Smtp__UseStartTls`        | `587`, `true` (the committed defaults)                                                                    | no     | no       |                             |
| `Smtp__User`, `Smtp__Password`           | Brevo SMTP login and SMTP key                                                                             | yes    | yes      |                             |
| `Smtp__FromAddress`                      | the verified sender; later `no-reply@<domain>`                                                            | no     | yes      | yes                         |
| `Hsts__IncludeSubDomains`                | unset; `true` after the domain move                                                                       | no     | no       | yes                         |
| `Feedback__Recipient`                    | the owner's address (only once 007 is merged)                                                             | no     | 007      |                             |

`Covers__Bucket` and `Audio__Bucket` keep their committed defaults (`vox-lib-covers`,
`vox-lib-audio`), so the R2 buckets take those names.

## Committed in `fly.toml`

| Key                                   | Value                                                                       |
| ------------------------------------- | --------------------------------------------------------------------------- |
| `app`                                 | the app name chosen in the guide                                            |
| `primary_region`                      | `fra`                                                                       |
| `[deploy] release_command`            | `release`                                                                   |
| `[deploy] release_command_timeout`    | `10m`                                                                       |
| `[env] ASPNETCORE_ENVIRONMENT`        | `Production`                                                                |
| `[env] ASPNETCORE_HTTP_PORTS`         | `8080`                                                                      |
| `[http_service] internal_port`        | `8080`                                                                      |
| `[http_service] force_https`          | `true`                                                                      |
| `[http_service] auto_stop_machines`   | `"stop"`                                                                    |
| `[http_service] auto_start_machines`  | `true`                                                                      |
| `[http_service] min_machines_running` | `0`                                                                         |
| `[http_service.concurrency]`          | `type = "requests"`, `soft_limit = 200`, `hard_limit = 250`                 |
| `[[http_service.checks]]`             | `GET /health`, `interval = "30s"`, `timeout = "5s"`, `grace_period = "10s"` |
| `[[vm]]`                              | `size = "shared-cpu-1x"`, `memory = "512mb"`                                |

The app name is the one committed value that appears in the `fly.dev` host, and it does not change
with the domain move (the domain is added as a certificate on the same app).

## Committed in the image (`Dockerfile`)

| Name              | Value                          |
| ----------------- | ------------------------------ |
| `Site__Root`      | `/app/site`                    |
| `SOURCE_REVISION` | build argument, the commit sha |
| `DOTNET_gcServer` | `0`                            |

## Committed in `appsettings.json`

| Key                             | Value                                       |
| ------------------------------- | ------------------------------------------- |
| `ReverseProxy:CloudflareRanges` | Cloudflare's published IPv4 and IPv6 ranges |
| `Hsts:MaxAgeSeconds`            | `31536000`                                  |

## GitHub repository variables

| Name                | Example                   | Used by            | Domain |
| ------------------- | ------------------------- | ------------------ | ------ |
| `FLY_APP`           | `vox-lib`                 | deploy             |        |
| `SITE_ORIGIN`       | `https://vox-lib.fly.dev` | deploy, wake       | yes    |
| `COVERS_PUBLIC_URL` | `https://pub-<id>.r2.dev` | deploy (prerender) | yes    |
| `R2_ACCOUNT_ID`     | the Cloudflare account id | backup             |        |

## GitHub environment `production` secrets

| Name                                           | What                                                                                         | Used by |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------- | ------- |
| `FLY_API_TOKEN`                                | `fly tokens create deploy`: deploy this app only                                             | deploy  |
| `BACKUP_DATABASE_URL`                          | `postgresql://voxlib_backup:…@ep-….neon.tech/voxlib?sslmode=verify-full`, the read-only role | backup  |
| `BACKUP_R2_ACCESS_KEY`, `BACKUP_R2_SECRET_KEY` | R2 token: Object Read and Write, `vox-lib-backups` only                                      | backup  |

The `GITHUB_TOKEN` of the deploy workflow gets `packages: write` to push the image; nothing else is
needed for GitHub's registry.

## On the owner's machine only

| File (gitignored)       | Holds                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| `.env.production-audio` | `Audio__ServiceUrl`, and an R2 token with Object Read and Write on the audio bucket, for `upload-recordings` |

`.gitignore` already ignores `.env.*`, which covers it.

## The domain move, as configuration

1. Platform secrets: `App__BaseAddress`, `AllowedHosts` (both hosts during the move), `Covers__PublicBaseUrl`,
   `Smtp__FromAddress`, `ReverseProxy__Mode=FlyBehindCloudflare`, `Hsts__IncludeSubDomains=true`.
2. GitHub variables: `SITE_ORIGIN`, `COVERS_PUBLIC_URL`.
3. Outside both: the domain in Cloudflare, `fly certs add`, the R2 custom domain for covers, Brevo
   domain authentication, and `min_machines_running = 1` with `auto_stop_machines = "off"` for
   always running (the one `fly.toml` edit, which decision C asks for separately from the domain).
4. Re-run the deployment workflow so the pages are rebuilt with the new origins.
