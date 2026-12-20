import {
  DataSourceInterface,
  DataSourceMongodb,
  DataSourceMysql,
} from '@datacapy/server'

type Ds = DataSourceInterface

/**
 * MySQL vs MongoDB benchmark at the datasource level. Run it with `pnpm bench:db`
 * (see docs/db-benchmark.md); it needs the two throwaway containers that script starts.
 */
const SIZES = (process.argv[2] || '10000,100000').split(',').map(Number)
const ITER_SCALE = Number(process.env.BENCH_ITER_SCALE || 1)
const SURVEYS = 50
const STATUSES = ['started', 'complete', 'abandoned']

const mysqlConfig = {
  host: '127.0.0.1',
  port: 33306,
  user: 'root',
  password: process.env.MYSQL_PASSWORD,
  database: 'veysurBench',
  ensureDatabase: true,
  connectionLimit: 20,
}
const mongoUrl = 'mongodb://127.0.0.1:37017/veysurBench?directConnection=true'

const BASE_TIME = Date.UTC(2026, 0, 1)

function buildDoc(i: number) {
  return {
    _id: `r${String(i).padStart(9, '0')}`,
    surveyId: `s${i % SURVEYS}`,
    participantId: `p${i}`,
    email: `user${i}@example.com`,
    status: STATUSES[i % STATUSES.length],
    score: i % 100,
    createdAt: new Date(BASE_TIME + i * 1000),
    answers: { q1: `answer ${i % 7}`, q2: i % 5, q3: [i % 3, i % 4] },
  }
}

function percentile(sorted: number[], p: number) {
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]
}

interface Result {
  workload: string
  ops: number
  totalMs: number
  p50: number
  p95: number
  p99: number
  error?: string
}

async function timeEach(
  workload: string,
  ops: number,
  fn: (i: number) => Promise<unknown>,
  concurrency = 1,
): Promise<Result> {
  const lat: number[] = []
  let next = 0
  const start = performance.now()
  try {
    await Promise.all(
      Array.from({ length: concurrency }, async () => {
        while (next < ops) {
          const i = next++
          const t = performance.now()
          await fn(i)
          lat.push(performance.now() - t)
        }
      }),
    )
  } catch (error) {
    return {
      workload,
      ops,
      totalMs: 0,
      p50: 0,
      p95: 0,
      p99: 0,
      error: String(error instanceof Error ? error.message : error).slice(
        0,
        120,
      ),
    }
  }
  const totalMs = performance.now() - start
  lat.sort((a, b) => a - b)
  return {
    workload,
    ops,
    totalMs,
    p50: percentile(lat, 0.5),
    p95: percentile(lat, 0.95),
    p99: percentile(lat, 0.99),
  }
}

async function runBackend(ds: Ds, size: number) {
  const COLLECTION = `benchResponse${size}`
  const results: Result[] = []
  const iters = (n: number) => Math.max(1, Math.round(n * ITER_SCALE))

  try {
    await ds.drop(COLLECTION)
  } catch {
    // collection does not exist yet
  }

  const batch = 1000
  const insertStart = performance.now()
  let insertError: string | undefined
  try {
    for (let from = 0; from < size; from += batch) {
      const docs = []
      for (let i = from; i < Math.min(size, from + batch); i++)
        docs.push(buildDoc(i))
      await ds.insertMany(COLLECTION, docs)
    }
  } catch (error) {
    insertError = String(error instanceof Error ? error.message : error).slice(
      0,
      120,
    )
  }
  const insertMs = performance.now() - insertStart
  results.push({
    workload: `insertMany (${size} docs, batches of ${batch})`,
    ops: size,
    totalMs: insertMs,
    p50: 0,
    p95: 0,
    p99: 0,
    error: insertError,
  })
  if (insertError) return results

  const indexStart = performance.now()
  try {
    await ds.createIndex(
      COLLECTION,
      { surveyId: 1, createdAt: -1 },
      {
        name: 'idxSurveyCreated',
        typeHint: { surveyId: 'string', createdAt: 'datetime' },
      },
    )
    await ds.createIndex(
      COLLECTION,
      { status: 1 },
      { name: 'idxStatus', typeHint: 'string' },
    )
    results.push({
      workload: 'createIndex x2',
      ops: 2,
      totalMs: performance.now() - indexStart,
      p50: 0,
      p95: 0,
      p99: 0,
    })
  } catch (error) {
    results.push({
      workload: 'createIndex x2',
      ops: 2,
      totalMs: 0,
      p50: 0,
      p95: 0,
      p99: 0,
      error: String(error).slice(0, 120),
    })
  }

  const randId = (i: number) => `r${String((i * 7919) % size).padStart(9, '0')}`

  results.push(
    await timeEach('findOne by _id', iters(1000), (i) =>
      ds.findOne(COLLECTION, { _id: randId(i) }),
    ),
  )
  results.push(
    await timeEach('find in: 50 ids', iters(200), (i) =>
      ds.find(COLLECTION, {
        _id: { $in: Array.from({ length: 50 }, (_, k) => randId(i * 50 + k)) },
      }),
    ),
  )
  results.push(
    await timeEach(
      'find survey+status, sort createdAt desc, limit 50',
      iters(300),
      (i) =>
        ds.find(
          COLLECTION,
          { surveyId: `s${i % SURVEYS}`, status: 'complete' },
          { sort: { createdAt: -1 }, limit: 50 },
        ),
    ),
  )
  results.push(
    await timeEach(
      'find paginated deep (skip 1000, limit 50)',
      iters(100),
      (i) =>
        ds.find(
          COLLECTION,
          { surveyId: `s${i % SURVEYS}` },
          { sort: { createdAt: -1 }, skip: 1000, limit: 50 },
        ),
    ),
  )
  results.push(
    await timeEach('count by surveyId', iters(200), (i) =>
      ds.count(COLLECTION, { surveyId: `s${i % SURVEYS}` }),
    ),
  )
  results.push(
    await timeEach('groupCount by status', iters(20), () =>
      ds.groupCount(COLLECTION, ['status'], {}),
    ),
  )
  results.push(
    await timeEach('$regex email substring (limit 50)', iters(30), (i) =>
      ds.find(COLLECTION, { email: { $regex: `user${i}1` } }, { limit: 50 }),
    ),
  )
  results.push(
    await timeEach('updateOne by _id ($set)', iters(500), (i) =>
      ds.updateOne(COLLECTION, { _id: randId(i) }, { $set: { score: i } }),
    ),
  )
  results.push(
    await timeEach(
      'updateOne by _id ($set), 20 concurrent',
      iters(2000),
      (i) =>
        ds.updateOne(COLLECTION, { _id: randId(i) }, { $set: { score: i } }),
      20,
    ),
  )
  results.push(
    await timeEach(
      'findOne by _id, 20 concurrent',
      iters(4000),
      (i) => ds.findOne(COLLECTION, { _id: randId(i) }),
      20,
    ),
  )
  results.push(
    await timeEach(
      'transaction: insertOne + updateOne',
      iters(200),
      async (i) => {
        const tx = await ds.transactionStart()
        try {
          await tx.insertOne(COLLECTION, buildDoc(size + 1 + i))
          await tx.updateOne(
            COLLECTION,
            { _id: randId(i) },
            { $set: { score: -1 } },
          )
          await tx.transactionCommit()
        } catch (error) {
          await tx.transactionRollback()
          throw error
        }
      },
    ),
  )
  return results
}

function row(r: Result) {
  if (r.error) return `| ${r.workload} | ${r.ops} | ERROR: ${r.error} | | | | |`
  const ops = r.totalMs > 0 ? Math.round((r.ops / r.totalMs) * 1000) : 0
  return `| ${r.workload} | ${r.ops} | ${r.totalMs.toFixed(0)} | ${r.p50.toFixed(2)} | ${r.p95.toFixed(2)} | ${r.p99.toFixed(2)} | ${ops} |`
}

async function main() {
  const mysql = new DataSourceMysql(mysqlConfig)
  const mongo = new DataSourceMongodb({ url: mongoUrl })
  await mysql.connect()
  await mongo.connect()

  for (const size of SIZES) {
    for (const [name, ds] of [
      ['MySQL 8.4', mysql],
      ['MongoDB 9.0', mongo],
    ] as const) {
      const results = await runBackend(ds, size)
      console.log(`\n### ${name}, ${size} docs\n`)
      console.log(
        '| workload | ops | total ms | p50 ms | p95 ms | p99 ms | ops/s |',
      )
      console.log('|---|---|---|---|---|---|---|')
      for (const r of results) console.log(row(r))
    }
  }

  await mysql.close()
  await mongo.close()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
