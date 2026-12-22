#!/usr/bin/env bash
# Creates a worktree that can run beside the main checkout: its own ports, its
# own database on the same Postgres, its own node_modules.
#
#   scripts/worktree.sh <branch> <slot 1-9> [base, default origin/main]
#
# Slot n serves the API on 508n and the web on 5173+n, and uses the database
# voxlib_wt<n>, which the API creates and migrates on its first start. Everything
# else is shared: object storage, Mailpit and the pnpm store.
#
# Remove one with:
#   git worktree remove .worktrees/<name>
#   psql postgresql://voxlib:voxlib@localhost:5432/postgres -c 'DROP DATABASE voxlib_wt<n>'
set -euo pipefail

if [[ $# -lt 2 || ! $2 =~ ^[1-9]$ ]]; then
  echo "usage: $0 <branch> <slot 1-9> [base]" >&2
  exit 2
fi

branch=$1
slot=$2
base=${3:-origin/main}

# The main checkout, wherever this runs from: /workspaces itself is wiped on a
# container rebuild, so worktrees live inside the repository.
main=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
dir="$main/.worktrees/${branch//\//-}"

for other in "$main"/.worktrees/*/.env.worktree; do
  [[ -f $other ]] || continue
  if grep -qx "VOXLIB_WORKTREE_SLOT=$slot" "$other"; then
    echo "Slot $slot is taken by $(dirname "$other")." >&2
    exit 1
  fi
done

if git -C "$main" show-ref --verify --quiet "refs/heads/$branch"; then
  git -C "$main" worktree add "$dir" "$branch"
else
  [[ $base == origin/* ]] && git -C "$main" fetch --quiet origin "${base#origin/}"
  # No upstream: a new branch must never push to the base it started from.
  git -C "$main" worktree add --no-track -b "$branch" "$dir" "$base"
fi

api=$((5080 + slot))
web=$((5173 + slot))
db="voxlib_wt$slot"

cat > "$dir/.env.worktree" <<EOF
# Written by scripts/worktree.sh. Read by pnpm api, vite.config.ts,
# playwright.config.ts and pnpm test:a11y:built.
VOXLIB_WORKTREE_SLOT=$slot
VOXLIB_API_PORT=$api
VOXLIB_WEB_PORT=$web
VOXLIB_API_ORIGIN=http://localhost:$api
VOXLIB_SITE_ORIGIN=http://localhost:$web
App__BaseAddress=http://localhost:$web
VOXLIB_DB_CONNECTION="Host=localhost;Port=5432;Database=$db;Username=voxlib;Password=voxlib"
VOXLIB_DB_CONNECTION_URL=postgresql://voxlib:voxlib@localhost:5432/$db
EOF

(cd "$dir" && CI=true pnpm install --frozen-lockfile)

echo
echo "Ready: $dir"
echo "API http://localhost:$api, web http://localhost:$web, database $db."
