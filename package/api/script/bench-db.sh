#!/bin/bash
#
# Compare MySQL and MongoDB at the datasource level (src/script/bench-db.ts).
# Starts the throwaway MySQL (docker-compose.test.yml) and a single-node MongoDB replica set
# (docker-compose.bench-mongo.yml), then runs the benchmark. Needs only Docker.
#
# Usage: pnpm bench:db [sizes]      e.g. pnpm bench:db 10000,100000,1000000
# BENCH_ITER_SCALE=0.1 shortens the per-workload iteration counts for a quick check.
# Remove the containers with `pnpm bench:db:down`.
#
set -euo pipefail

DIR_PATH=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
API_PATH="$DIR_PATH/.."

set -a
source "$API_PATH/config-dev.env"
set +a

docker compose -f "$API_PATH/docker-compose.test.yml" up -d --wait
docker compose -f "$API_PATH/docker-compose.bench-mongo.yml" up -d --wait

# Same MySQL first-login warm-up as script/test-integration.sh: mysql2 will not fetch the RSA
# key over plain TCP until the server has cached the account's password hash.
for attempt in $(seq 1 30); do
  if docker compose -f "$API_PATH/docker-compose.test.yml" exec -T -e MYSQL_PWD="$MYSQL_PASSWORD" mysql \
    mysql -h127.0.0.1 -u root -e 'select 1' >/dev/null 2>&1; then
    break
  fi
  [ "$attempt" = 30 ] && { echo "MySQL did not accept a login" >&2; exit 1; }
  sleep 1
done

cd "$API_PATH"
NODE_ENV=test MYSQL_PASSWORD="$MYSQL_PASSWORD" tsx src/script/bench-db.ts "$@"
