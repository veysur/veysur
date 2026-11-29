#!/usr/bin/env bash
#
# Update pnpm-lock.yaml to match the workspace manifests, including those in
# submodules. Installs no packages and leaves node_modules alone, so it is safe
# to run when this repository is a submodule of a larger workspace.
# See docs/lockfiles.md.

set -euo pipefail

cd "$(dirname "$0")/.."

pnpm install --lockfile-only --ignore-scripts --no-frozen-lockfile

if git diff --quiet HEAD -- pnpm-lock.yaml; then
  echo "pnpm-lock.yaml was already up to date."
else
  echo "pnpm-lock.yaml updated. Commit it together with the change that caused it."
fi
