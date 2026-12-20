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
