#!/bin/bash
#
# Run the MySQL integration suites (*.integration.test.ts) against a throwaway
# MySQL container. Zero manual setup — needs only Docker.
#
# The container (see docker-compose.test.yml) is left running between invocations
# so repeat runs start instantly. Remove it with `pnpm test:integration:down`.
#
# Extra args are forwarded to jest, e.g.  pnpm test:integration -- RepoTask
#
set -euo pipefail

DIR_PATH=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
COMPOSE_FILE="$DIR_PATH/../docker-compose.test.yml"

# MYSQL_PASSWORD from config-dev.env becomes the container's root password, so a
# throwaway container and a real dev MySQL are interchangeable.
set -a
source "$DIR_PATH/../config-dev.env"
set +a

echo "==> Starting test MySQL (docker compose up --wait)..."
docker compose -f "$COMPOSE_FILE" up -d --wait

# mysql2 3.26 will not fetch MySQL's RSA key over plain TCP, so the first login after a
# server start fails until the server has cached the account's password hash. One login
# fills the cache. It goes over TCP because the image first runs a socket-only server to
# initialise, then restarts (and so empties the cache) as the real one; only that one
# listens on TCP.
for attempt in $(seq 1 30); do
  if docker compose -f "$COMPOSE_FILE" exec -T -e MYSQL_PWD="$MYSQL_PASSWORD" mysql \
    mysql -h127.0.0.1 -u root -e 'select 1' >/dev/null 2>&1; then
    break
  fi
  [ "$attempt" = 30 ] && { echo "MySQL did not accept a login" >&2; exit 1; }
  sleep 1
done

# --testPathIgnorePatterns replaces the jest-config value, dropping the
# `*.integration.test.ts` exclusion so these files run. With no extra args, also
# restrict to the integration files; with args, they are the jest path filter
# (e.g. `pnpm test:integration -- RepoTask`).
JEST_ARGS=(--testPathIgnorePatterns='/node_modules/')
if [ "$#" -eq 0 ]; then
  JEST_ARGS+=(--testPathPatterns='integration\.test\.ts$')
else
  JEST_ARGS+=("$@")
fi

MYSQL_HOST=127.0.0.1 \
MYSQL_PORT=33306 \
MYSQL_USER=root \
MYSQL_PASSWORD="$MYSQL_PASSWORD" \
NODE_ENV=test \
  jest "${JEST_ARGS[@]}"
