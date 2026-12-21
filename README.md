# vox-lib

ASP.NET Core Web API (.NET 10) + React 19 / Vite frontend, developed inside a Dev Container.

## Layout

```
backend/
  VoxLib.slnx            # .NET 10 uses the XML .slnx solution format
  src/VoxLib.Api/        # minimal-API web project
frontend/                # Vite + React + TypeScript (pnpm workspace package)
.devcontainer/           # container definition + lifecycle scripts
```

## Running

From the repo root:

```bash
pnpm dev        # API (hot reload) + Vite dev server together
pnpm api        # API only  -> http://localhost:5080
pnpm web        # frontend only -> http://localhost:5173
pnpm build      # dotnet build + vite production build
pnpm lint       # oxlint over the frontend
```

The Vite dev server proxies `/api`, `/health` and `/openapi` to the API on port
5080, so the browser only ever talks to one origin and there are no CORS
preflights in development.

PostgreSQL has to be up first: the dev container starts it as the `db` service, and
the API applies pending migrations and seeds the catalogue on every development
start. `pnpm build` prerenders the catalogue, book and author pages by reading the
running API, so start the API (`pnpm api`) in another terminal before building.
Outside the container, `VOXLIB_DB_CONNECTION` names the database.

Accounts need somewhere for mail to go, because an address has to be confirmed
before anyone can sign in. Mailpit runs in the dev container for that; nothing in
development reaches a real address. Object storage (SeaweedFS, for covers and audio) runs
there too. Rebuild the container (Dev Containers: Rebuild Container) after
pulling a change to `.devcontainer/`, or registering will fail at the moment it sends
a message and covers will not load.

The account screens are **not** prerendered, unlike the catalogue: they are
personal to one person and there is no fixed document to emit. The build writes
`frontend/build/client/__spa-fallback.html` for them, and whatever serves the
built frontend has to answer unknown paths with that file rather than a 404.

| URL                                   | What                                 |
| ------------------------------------- | ------------------------------------ |
| http://localhost:5173                 | React app                            |
| http://localhost:5080/health          | API liveness probe                   |
| http://localhost:5080/openapi/v1.json | OpenAPI 3.1 document                 |
| http://localhost:8025                 | Mailpit, where development mail goes |

`backend/src/VoxLib.Api/VoxLib.Api.http` has ready-made requests (REST Client extension).

## Toolchain

| Tool     | Version            | Installed by                |
| -------- | ------------------ | --------------------------- |
| .NET SDK | 10.0.400           | base image                  |
| Node.js  | 24 LTS ("Krypton") | `node` devcontainer feature |
| pnpm     | latest             | `node` devcontainer feature |

## Persistence across rebuilds

`/home/vscode` is on **overlayfs** and is wiped whenever the container is rebuilt.
So is `/workspaces` itself: only `/workspaces/vox-lib`, the bind mount of the repo
from the host, persists. Anything that must survive is on a named volume or inside
the repo directory:

| What                                      | Where                                             | Survives rebuild |
| ----------------------------------------- | ------------------------------------------------- | ---------------- |
| Claude Code sessions, memory, `CLAUDE.md` | volume `vox-lib-claude` → `~/.claude`             | yes              |
| GitHub CLI auth                           | volume `vox-lib-gh` → `~/.config/gh`              | yes              |
| Shell history                             | volume `vox-lib-bash-history` → `/commandhistory` | yes              |
| NuGet cache                               | volume `vox-lib-nuget` → `~/.nuget/packages`      | yes              |
| pnpm store                                | `/workspaces/vox-lib/.pnpm-store`                 | yes              |
| Source code                               | `/workspaces/vox-lib`                             | yes              |

Two of these need more than a mount. Claude Code keeps per-project state in
`~/.claude.json`, a sibling of `~/.claude` rather than a file inside it, so
`CLAUDE_CONFIG_DIR` points the config directory at the volume to pull it in. The
GitHub CLI writes its token to `~/.config/gh`, which is why that path is a volume
of its own rather than part of the home directory.

A rebuild keeps the named volumes; removing them does not. `docker volume rm`,
a `docker volume prune` once the container is gone, or a Docker Desktop reset
takes Claude Code's history and credentials with it. Only the repo directory is
on the host disk.

The pnpm store is deliberately **not** a Docker volume: pnpm hardlinks packages
from the store into `node_modules`, hardlinks cannot cross filesystems, and a
separate volume would silently downgrade every install to full file copies.

## Contributing workflow

`main` is always deployable. Work on short-lived branches and open a PR:

```bash
git switch -c feature/audio-streaming
# ... commit using Conventional Commits: feat(api): stream audio by chapter
git push -u origin feature/audio-streaming
gh pr create            # PR title must follow Conventional Commits. It becomes
                        # the squashed commit message on main
```

CI (`.github/workflows/ci.yml`) must be green: backend build + tests + C#
formatting, frontend format + lint + typecheck + build. See `CLAUDE.md` for the
full convention.

## Scripts

| Command                             | What                                        |
| ----------------------------------- | ------------------------------------------- |
| `pnpm dev`                          | API (hot reload) + Vite dev server together |
| `pnpm api` / `pnpm web`             | one half only                               |
| `pnpm build`                        | `dotnet build` + `vite build` (API running) |
| `pnpm lint`                         | oxlint over the frontend                    |
| `pnpm format` / `pnpm format:check` | Prettier                                    |
| `pnpm lint:cs`                      | `dotnet format --verify-no-changes`         |
| `dotnet test backend/VoxLib.slnx`   | run the API integration tests               |

## Production

One container on Fly.io serves the API and the built frontend, with Neon for the database,
Cloudflare R2 for audio and covers, and Brevo for email. Every merge into `main` releases itself
after CI is green. The one-time setup, the recurring tasks, rollback and the costs are in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Repository

The remote is `github.com/unxwn/vox-lib` (public). Branch protection is enforced
by the `protect main` ruleset: a pull request is required, both CI checks must
pass, the branch must be up to date with `main` before it can merge, and
force-push and deletion are blocked. CI is a merge gate, not a report.

## Licence

Unlicensed and proprietary, all rights reserved. No `LICENSE` file is present by
intent, not omission.

Any licence added later would cover this source only. Audiobook files and cover
art carry their own separate rights.
