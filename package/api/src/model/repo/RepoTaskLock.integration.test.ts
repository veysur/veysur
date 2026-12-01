import { DataSourceMysql } from '@datacapy/server'

import { RepoTaskLock } from './RepoTaskLock'
import { TaskLock } from '../constructor'
import { SchemaTaskLock } from '../schema/SchemaTaskLock'

/**
 * A lock must have one winner when executions race for it, whether the row has
 * to be created or an expired one taken over. Only a real database shows what
 * two concurrent writes do.
 */
describe('RepoTaskLock (MySQL integration)', () => {
  let repo: RepoTaskLock
  let dataSource: DataSourceMysql

  const race = (lockKey: string) =>
    Promise.all(
      ['a', 'b', 'c', 'd', 'e'].map((executionId) =>
        repo.acquireLock(lockKey, executionId),
      ),
    )

  beforeAll(async () => {
    jest.useRealTimers()

    dataSource = new DataSourceMysql({
      host: process.env.MYSQL_HOST || 'localhost',
      port: process.env.MYSQL_PORT ? Number(process.env.MYSQL_PORT) : 3306,
      user: process.env.MYSQL_USER || 'root',
      password: process.env.MYSQL_PASSWORD,
      database: process.env.MYSQL_DATABASE_TEST || 'veysurRepoTaskLockTest',
      ensureDatabase: true,
    })
    await dataSource.connect()

    repo = new RepoTaskLock()
    repo.dataSource = dataSource
    repo.schema = new SchemaTaskLock()
    repo.schema.addConstructors({ TaskLock })

    try {
      await repo.drop()
    } catch (error) {
      if (!error.message?.includes("doesn't exist")) {
        throw error
      }
    }

    await repo.createIndexes()
  })

  afterEach(async () => {
    await repo.deleteMany({ lockKey: { $in: ['new', 'expired'] } })
  })

  afterAll(async () => {
    await dataSource.close()
    jest.useFakeTimers()
  })

  it('gives a new lock to exactly one of the racing executions', async () => {
    const results = await race('new')

    expect(results.filter(Boolean)).toHaveLength(1)
  })

  it('gives an expired lock to exactly one of the racing executions', async () => {
    await repo.acquireLock('expired', 'old', -60)

    const results = await race('expired')

    expect(results.filter(Boolean)).toHaveLength(1)
    const lock = await repo.findOne({ lockKey: 'expired' })
    expect(lock.executionId).toBe(
      ['a', 'b', 'c', 'd', 'e'][results.indexOf(true)],
    )
  })
})
