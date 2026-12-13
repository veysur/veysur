#!/usr/bin/env bash
# cspell:ignore ltrimstr
# Runs the release tests on this machine: a fresh install with the browser checks, then an upgrade
# from the release before. Fetches the release packages and images itself. Each test uses its own
# temporary directory, Compose project and free ports, so it is safe next to a real install.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC_DEPLOY="$(cd "$HERE/.." && pwd)"
REPO_DIR="$(cd "$SRC_DEPLOY/.." && pwd)"
GITHUB_REPO=veysur/veysur
IMAGE_REPO=ghcr.io/veysur
CHECKOUT_VERSION=0.0.0-local

CHECKOUT=false BROWSER=true UPGRADE=true VERSION=""

usage() {
  cat <<USAGE
Usage: $0 [options]

  --version <X.Y.Z>  Published release to test (default: the latest)
  --checkout         Test a package and images built from this checkout, upgrading from the
                     latest published release
  --skip-browser     Leave out the Playwright checks (first run: npx playwright install chromium,
                     in deploy/tests/browser)
  --skip-upgrade     Leave out the upgrade test
  --help, -h         Show this help

Needs docker with the compose plugin, curl and jq, and node and npm for the browser checks.
USAGE
}

while [ $# -gt 0 ]; do
  case $1 in
    --version) VERSION=${2#v}; shift 2 ;;
    --checkout) CHECKOUT=true; shift ;;
    --skip-browser) BROWSER=false; shift ;;
    --skip-upgrade) UPGRADE=false; shift ;;
    --help | -h) usage; exit 0 ;;
    *) usage >&2; echo "unknown option: $1" >&2; exit 2 ;;
  esac
done
! { $CHECKOUT && [ -n "$VERSION" ]; } || { echo "--checkout and --version cannot be combined" >&2; exit 2; }

die() { echo "$*" >&2; exit 1; }
for tool in docker curl jq; do
  command -v "$tool" >/dev/null 2>&1 || die "$tool is required"
done

WORK=$(mktemp -d "${TMPDIR:-/tmp}/veysur-release.XXXXXX")
trap 'rm -rf "$WORK"' EXIT
trap 'exit 130' INT TERM

# Published versions, newest first
releases=$(curl -fsSL "https://api.github.com/repos/$GITHUB_REPO/releases?per_page=30" |
  jq -r '.[] | select(.draft or .prerelease | not) | .tag_name | ltrimstr("v")') || die "could not list the releases"
latest=$(head -n 1 <<<"$releases")
[ -n "$latest" ] || die "no published release found"

download() {
  curl -fsSL -o "$WORK/veysur-$1.tar.gz" "https://github.com/$GITHUB_REPO/releases/download/v$1/veysur-$1.tar.gz" ||
    die "could not download the $1 package"
}

if $CHECKOUT; then
  TAG=$CHECKOUT_VERSION
  previous=$latest
  "$SRC_DEPLOY/scripts/release-package.sh" "$TAG" || die "could not build the package"
  package="$SRC_DEPLOY/dist/veysur-$TAG.tar.gz"
  docker build -f "$SRC_DEPLOY/docker/Dockerfile.api" -t "$IMAGE_REPO/api:$TAG" "$REPO_DIR" || die "api image build failed"
  docker build -f "$SRC_DEPLOY/docker/Dockerfile.nginx" -t "$IMAGE_REPO/nginx:$TAG" --build-arg BUILD_VERSION="$TAG" "$REPO_DIR" ||
    die "nginx image build failed"
else
  TAG=${VERSION:-$latest}
  grep -qxF "$TAG" <<<"$releases" || die "no published release $TAG"
  previous=$(grep -xF -A 1 "$TAG" <<<"$releases" | sed -n 2p)
  download "$TAG"
  package="$WORK/veysur-$TAG.tar.gz"
  for image in api nginx; do
    docker pull -q "$IMAGE_REPO/$image:$TAG" || die "could not pull $image:$TAG"
  done
fi

failed=()
# run NAME CMD...: a failed test does not stop the next one
run() {
  local name=$1
  shift
  printf '\n######## %s\n' "$name"
  "$@" || failed+=("$name")
}

smoke_args=(--tarball "$package" --registry "$IMAGE_REPO" --tag "$TAG")
! $BROWSER || smoke_args+=(--browser)
run "fresh install of $TAG" "$HERE/release-smoke.sh" "${smoke_args[@]}"

if ! $UPGRADE; then
  :
elif [ -z "$previous" ]; then
  echo "No release before $TAG, so there is nothing to upgrade from."
else
  download "$previous"
  run "upgrade from $previous to $TAG" "$HERE/release-upgrade.sh" \
    --from-tarball "$WORK/veysur-$previous.tar.gz" --registry "$IMAGE_REPO" --tag "$TAG"
fi

echo
[ ${#failed[@]} -eq 0 ] || die "FAILED: $(printf '%s; ' "${failed[@]}")"
echo "Release tests passed for $TAG"
