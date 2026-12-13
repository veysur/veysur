#!/usr/bin/env bash
# cspell:ignore proc
# cspell:ignore fsSL
# First-time installer. Checks for Docker (offering to install it if absent),
# loads any bundled image archives, then runs config-generate.sh and deploy.sh.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

ASSUME_YES=false
INTERACTIVE=false
LOCAL=false
DOMAIN=""
TLS=""
EMAIL=""
while [ $# -gt 0 ]; do
  case $1 in
    --domain) DOMAIN=$2; shift 2 ;;
    --local) LOCAL=true; shift ;;
    --email) EMAIL=$2; shift 2 ;;
    --tls) TLS=$2; shift 2 ;;
    --interactive) INTERACTIVE=true; shift ;;
    --yes | -y) ASSUME_YES=true; shift ;;
    --help | -h)
      cat <<USAGE
Usage: ./install.sh [--domain <domain> | --local] [options]

Takes the default for everything not given. With neither --domain nor --local it asks for the domain.

  --domain <domain>  Serve VeySur at this domain, with automatic HTTPS
  --local            Try it on this machine at https://localhost
  --email <email>    Also create the first administrator with this address
  --tls <mode>       auto (default), custom, internal or none
  --interactive      Ask about every setting (mail, file storage, ...)
  --yes, -y          Never ask anything; install Docker if missing
USAGE
      exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 1 ;;
  esac
done

if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
  echo "Docker with the Compose plugin is required and was not found."
  if [ "$(uname -s)" = Darwin ]; then
    echo "Install Docker Desktop (https://docs.docker.com/desktop/setup/install/mac-install/), start it, then re-run ./install.sh"
    exit 1
  fi
  if grep -qi microsoft /proc/version 2>/dev/null; then
    echo "Install Docker Desktop on Windows (https://docs.docker.com/desktop/setup/install/windows-install/),"
    echo "turn on WSL integration for this distribution in its settings, then re-run ./install.sh"
    exit 1
  fi
  if ! $ASSUME_YES; then
    read -r -p "Install it now with Docker's official script? [y/N] " answer || true
    [ "${answer:-}" = y ] || [ "${answer:-}" = Y ] || { echo "Install Docker, then re-run ./install.sh"; exit 1; }
  fi
  command -v curl >/dev/null 2>&1 || { echo "curl is required to install Docker" >&2; exit 1; }
  curl -fsSL https://get.docker.com | sh
  if [ "$(id -u)" -ne 0 ] && ! docker info >/dev/null 2>&1; then
    echo "Docker is installed. Add your user to the docker group and log in again, or run this script with sudo."
    exit 1
  fi
fi

if [ -d images ]; then
  echo "Loading bundled images"
  for archive in images/*.tar; do
    [ -e "$archive" ] || continue
    docker load -i "$archive" >/dev/null
  done
fi

$LOCAL && DOMAIN=localhost

# A first install is always configured. Later runs keep .env unless the options ask for a change.
configure=false
if [ ! -f .env ] || $INTERACTIVE || [ -n "$TLS" ]; then
  configure=true
elif [ -n "$DOMAIN" ] && [ "$DOMAIN" != "$(sed -n 's/^API_WEB_DOMAIN=//p' .env | tail -n 1)" ]; then
  configure=true
fi

if $configure; then
  config_args=()
  if $LOCAL; then config_args+=(--local); elif [ -n "$DOMAIN" ]; then config_args+=(--domain "$DOMAIN"); fi
  [ -z "$TLS" ] || config_args+=(--tls "$TLS")
  [ -z "$EMAIL" ] || config_args+=(--email "$EMAIL")
  $INTERACTIVE && config_args+=(--interactive)
  $ASSUME_YES && config_args+=(--yes)
  ./scripts/config-generate.sh ${config_args[@]+"${config_args[@]}"}
fi

VEYSUR_CREATES_ADMIN=$EMAIL ./scripts/deploy.sh

if [ -n "$EMAIL" ]; then
  if [ -z "$(sed -n 's/^API_PROJECT_OWNER_ID=//p' .env | tail -n 1)" ]; then
    ./scripts/admin-account-bootstrap.sh --email "$EMAIL"
  else
    echo "An administrator already exists; not creating another."
  fi
fi
