# MySQL vs MongoDB benchmark

`pnpm bench:db [sizes]` compares `DataSourceMysql` and `DataSourceMongodb` from `@datacapy/om` on the
same documents. It measures the ORM plus the database, not HTTP or the repos, so it answers "how does each
backend behave under the datasource layer" and nothing about repo-level behaviour.

```bash
pnpm bench:db                          # 10,000 and 100,000 documents
pnpm bench:db 10000,100000,1000000     # choose sizes
BENCH_ITER_SCALE=0.1 pnpm bench:db 2000   # quick check, fewer iterations per workload
pnpm bench:db:down                     # remove both containers
```

Needs only Docker. `script/bench-db.sh` starts the throwaway MySQL from `docker-compose.test.yml`
(`127.0.0.1:33306`) and a single-node MongoDB replica set from `docker-compose.bench-mongo.yml`
(`127.0.0.1:37017`, replica set because transactions need one). Both keep data in tmpfs.

## Workloads

Per size, one table or collection `benchResponse<size>` with an index on `(surveyId, createdAt desc)` and
one on `status`: bulk `insertMany`, index build, point read by `_id`, `$in` of 50 ids, filtered sorted
`find` with `limit`, deep `skip`, `count`, `groupCount`, `$regex` substring, `updateOne` (one client and 20
concurrent), `findOne` (20 concurrent) and a transaction of `insertOne` plus `updateOne`. Output is one
Markdown table per backend and size (total ms, p50, p95, p99, ops per second). A workload that throws is
reported as an error row instead of stopping the run.

## Reading the results

- Single run, untuned, local containers: use the numbers for relative comparison on one machine, not as
  absolute capacity figures.
- The indexes are the ones the script creates, not the real repos' indexes. A slow query in the output
  may be a missing index; check with `EXPLAIN` before concluding that a backend is slow.
- Each size uses its own table or collection because `DataSourceMysql.drop()` does not clear its
  table-existence cache, so inserting into a dropped table on the same instance fails.
- MongoDB transactions need a replica set; a standalone `mongod` fails at `startTransaction`.

## Results (December 2026)

MySQL 8.4 and MongoDB 9.0.9 (single-node replica set), driver `mongodb` 7.10.0, local WSL2, both in tmpfs.
Throughput in ops/s, higher is better; p50 ms in brackets. List rows were run on 2026-12-21 with millisecond
date columns, as were the transaction rows; the rest on 2026-12-20.

| workload | MySQL 10k | Mongo 10k | MySQL 100k | Mongo 100k | MySQL 1M | Mongo 1M |
|---|---|---|---|---|---|---|
| insertMany (docs/s) | 60,031 | 94,646 | 67,405 | 111,259 | 68,222 | 122,760 |
| createIndex x2 (total ms) | 206 | 228 | 1,414 | 436 | 15,635 | 2,940 |
| findOne by _id | 1,710 (0.57) | 1,473 (0.66) | 1,764 (0.54) | 1,497 (0.65) | 1,683 (0.58) | 1,490 (0.66) |
| find survey+status, sort, limit 50 | 843 (1.13) | 909 (1.07) | 1,001 (0.95) | 874 (1.10) | 927 (1.02) | 828 (1.16) |
| find deep page (skip 1000) | 1,102 (0.88) | 1,327 (0.74) | 304 (3.25) | 782 (1.25) | 306 (3.25) | 780 (1.26) |
| count by surveyId | 1,691 (0.58) | 1,238 (0.79) | 1,228 (0.80) | 989 (0.98) | 271 (3.66) | 290 (3.40) |
| groupCount by status | 136 (7.3) | 296 (3.3) | 15 (67) | 45 (22) | 1 (891) | 4 (245) |
| $regex substring | 230 (4.7) | 207 (5.3) | 121 (7.8) | 106 (8.4) | 36 (8.5) | 41 (9.0) |
| updateOne by _id | 1,421 (0.69) | 780 (1.05) | 1,588 (0.62) | 991 (0.97) | 1,495 (0.66) | 991 (0.99) |
| updateOne, 20 concurrent | 8,084 (2.2) | 5,182 (3.3) | 8,392 (2.0) | 5,671 (3.2) | 8,309 (2.0) | 5,569 (3.2) |
| findOne, 20 concurrent | 9,081 (1.8) | 5,774 (3.0) | 9,626 (1.7) | 5,563 (3.1) | 7,901 (2.1) | 4,850 (3.6) |
| transaction (insert + update) | 454 (2.1) | 355 (3.0) | 464 (2.1) | 358 (3.0) | 447 (2.2) | 364 (3.0) |

- MongoDB is faster at bulk inserts, index builds, `groupCount` and deep pages on large tables.
- MySQL is faster at single updates, concurrent reads and writes, and transactions.
- Sorted lists are level. Before the millisecond date columns, MySQL sorted on the JSON value and took
  212 ms at 1M rows.

**Recommendation:** these results give no performance reason to move to MongoDB. Revisit if grouped counts
over very large surveys become a problem.

## What MongoDB support would still need

Only the datasource has been exercised. Not done:

- A config switch: `config/default.ts` builds a `mysql` datasource only, including the per-project ones an
  extension may add.
- Running the repo `*.integration.test.ts` suites against MongoDB: `repib` indexes, relations, composite
  keys and dynamic per-project datasources.
- Result parity: the benchmark shows queries run, not that both return the same rows (collation and case,
  null and missing fields, default ordering, update operators).
- The migrations that use `getDataSource` or raw SQL.
- Retrying `TransientTransactionError`: `transaction()` retries only MySQL deadlocks and lock timeouts.
- Memory and disk use, and concurrent mixed load.
