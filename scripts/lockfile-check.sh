#!/usr/bin/env bash
#
# Fail if pnpm-lock.yaml cannot be reproduced from what is being committed or pushed.
# It never stages or commits anything: fix a failure with scripts/lockfile-refresh.sh.
# See docs/lockfiles.md.
#
# Usage: scripts/lockfile-check.sh [--root DIR] [--head | --pre-push]
#   (default)    check what is staged (pre-commit hook)
#   --head       check the HEAD commit (CI and release)
#   --pre-push   as --head; reads the pushed refs on stdin and skips if HEAD is not among them
#   --root DIR   check the repository at DIR instead of this one (for a parent repository)

set -euo pipefail

SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
ROOT="$(dirname "$SELF")/.."
MODE=staged
PRE_PUSH=false

while [[ $# -gt 0 ]]; do
  case $1 in
    --root) ROOT=$2; shift 2 ;;
    --head) MODE=head; shift ;;
    --pre-push) MODE=head; PRE_PUSH=true; shift ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

cd "$ROOT"
ROOT=$(pwd)

# The files in a workspace that decide what the lockfile must contain
MANIFESTS=(':(glob)**/package.json' pnpm-workspace.yaml)

# Git hooks export these, which makes `git -C <submodule>` operate on the outer repo
outside_hook() {
  env -u GIT_DIR -u GIT_WORK_TREE -u GIT_INDEX_FILE "$@"
}

if $PRE_PUSH; then
  head=$(git rev-parse HEAD)
  pushes_head=false
  pushes_other=false
  while read -r _ local_sha _; do
    # An all-zero sha deletes a ref
    [[ -z ${local_sha//0/} ]] && continue
    if [[ $(git rev-parse -q --verify "$local_sha^{commit}") == "$head" ]]; then
      pushes_head=true
    else
      pushes_other=true
    fi
  done
  if ! $pushes_head; then
    if $pushes_other; then
      echo "Lockfile check skipped: only the checked-out commit can be checked, and it is not being pushed."
    fi
    exit 0
  fi
fi

# Submodules whose packages are part of this workspace
workspace_submodules() {
  [[ -f .gitmodules ]] || return 0
  git config --file .gitmodules --get-regexp '\.path$' | awk '{print $2}' |
    while read -r path; do
      if grep -qE "^[[:space:]]*-[[:space:]]+[\"']?${path}([\"'/]|[[:space:]]*$)" pnpm-workspace.yaml; then
        echo "$path"
      fi
    done
}

FAILED=false
fail() {
  echo >&2
  echo "❌ $1" >&2
  FAILED=true
}

# pnpm reads the checked-out files, so each submodule must match what is pinned
for sub in $(workspace_submodules); do
  if [[ ! -e $sub/.git ]]; then
    fail "$ROOT/$sub is not checked out. Run: git submodule update --init --recursive"
    continue
  fi

  if [[ $MODE == head ]]; then
    pinned=$(git rev-parse -q --verify "HEAD:$sub" || true)
    record="commit"
  else
    pinned=$(git ls-files -s -- "$sub" | awk '{print $2}')
    record="stage"
  fi
  actual=$(outside_hook git -C "$sub" rev-parse HEAD)

  if [[ $pinned != "$actual" ]]; then
    fail "$sub is checked out at ${actual:0:9} but pinned at ${pinned:0:9} in $ROOT.
   Either $record the new pointer, or return to the pinned commit: git submodule update $sub"
  fi

  dirty=$(outside_hook git -C "$sub" status --porcelain --untracked-files=all -- "${MANIFESTS[@]}")
  if [[ -n $dirty ]]; then
    fail "$sub has uncommitted manifest changes, so the lockfile could not be reproduced:
$dirty
   Commit them in $sub first, then $record the new pointer in $ROOT."
  fi

  if [[ -f $sub/scripts/lockfile-check.sh ]]; then
    outside_hook bash "$SELF" --root "$sub" --head || FAILED=true
  fi
done

$FAILED && exit 1

echo "Checking pnpm-lock.yaml in $ROOT..."
if ! pnpm install --frozen-lockfile --lockfile-only --ignore-scripts; then
  fail "pnpm-lock.yaml in $ROOT is stale. Run scripts/lockfile-refresh.sh there and commit the result."
  exit 1
fi

# pnpm checked the working tree, which must match what is being committed or pushed
paths=(pnpm-lock.yaml "${MANIFESTS[@]}")
if [[ $MODE == head ]]; then
  changed=$(git diff --name-only HEAD -- "${paths[@]}")
  action="Commit"
else
  changed=$(git diff --name-only -- "${paths[@]}")
  action="Stage"
fi
untracked=$(git ls-files --others --exclude-standard -- "${paths[@]}")

if [[ -n $changed$untracked ]]; then
  fail "$action or stash these files in $ROOT, they differ from what was checked:"
  printf '%s\n' "$changed" "$untracked" | sed '/^$/d; s/^/   /' >&2
  exit 1
fi
