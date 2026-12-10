FROM mcr.microsoft.com/devcontainers/dotnet:2-10.0-noble

# Pre-create every directory that will have a named volume mounted over it, owned
# by the container user.
#
# Why this matters: when Docker mounts a *fresh* named volume over a path that
# EXISTS in the image, it seeds the volume from that path and carries its
# ownership across. When the path does NOT exist, Docker creates it owned by
# root, and the non-root user cannot write to it. That is the classic dev
# container failure where Claude Code cannot write ~/.claude/.credentials.json
# and silently loses authentication on every rebuild.
#
# Creating them here means the volumes are born owned by vscode:vscode, so there
# is no window between container start and postCreateCommand in which the
# directory is unwritable. post-create.sh still repairs ownership defensively.
USER root
RUN mkdir -p /home/vscode/.claude \
             /home/vscode/.config/gh \
             /home/vscode/.nuget/packages \
             /home/vscode/.local/share/pnpm \
             /commandhistory \
 && chown -R vscode:vscode /home/vscode/.claude \
                           /home/vscode/.config \
                           /home/vscode/.nuget \
                           /home/vscode/.local \
                           /commandhistory \
 && chmod 700 /home/vscode/.claude /home/vscode/.config/gh

# ffmpeg and espeak-ng generate the development stand-in recordings offline
# (backend/src/VoxLib.Dal/Seed/generate-recordings.sh). Installed here rather
# than in post-create.sh so a container create needs no network to make them.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg espeak-ng \
 && rm -rf /var/lib/apt/lists/*

# The PostgreSQL client tools (psql, pg_dump, pg_restore) for checking the
# production database and for the restore drill in
# specs/010-production-deployment/quickstart.md. The major version must match
# the production server's (18 on Neon): pg_restore refuses a dump made by a
# newer pg_dump, and Ubuntu's own package is older, so this comes from the
# PostgreSQL project's repository. Raise the number when Neon's server moves.
RUN install -d /usr/share/postgresql-common/pgdg \
 && curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc \
      https://www.postgresql.org/media/keys/ACCC4CF8.asc \
 && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(. /etc/os-release && echo "$VERSION_CODENAME")-pgdg main" \
      > /etc/apt/sources.list.d/pgdg.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends postgresql-client-18 \
 && rm -rf /var/lib/apt/lists/*

# The .NET base image forces polling file watchers, a safe default for bind
# mounts from Windows/macOS where inotify events do not propagate. This
# workspace lives on an ext4 Docker volume where inotify works natively, so
# polling only adds latency and CPU churn. Verified: hot reload picks up a change
# in ~2s with inotify.
RUN sed -i '/DOTNET_USE_POLLING_FILE_WATCHER/d' /etc/environment

# NOTE: deliberately NOT ending on `USER vscode`. Dev container *features* are
# installed in layers built on top of this image and need root to run apt. The
# runtime user is governed by "remoteUser": "vscode" in devcontainer.json, so
# leaving the image default here is both safer and sufficient.
