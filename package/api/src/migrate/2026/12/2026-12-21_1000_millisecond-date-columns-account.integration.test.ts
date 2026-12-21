// cspell:ignore jdoc
import { DataSourceMysql } from '@datacapy/server'

import MillisecondDateColumnsAccount from './2026-12-21_1000_millisecond-date-columns-account'
import MillisecondDateColumnsProject from './2026-12-21_1100_millisecond-date-columns-project'

/**
 * MySQL integration test for the date column upgrade. Runs only under
 * `pnpm test:integration` (needs Docker MySQL).
 */
describe.each([
  ['account', MillisecondDateColumnsAccount, 'user'],
  ['project', MillisecondDateColumnsProject, 'surveyResponse'],
])('millisecond date columns (%s, MySQL integration)', (name, Patch, table) => {
  let dataSource: DataSourceMysql
  const release = jest.fn()
  const getRepo = jest.fn(() => ({
    getDataSource: async () => dataSource,
    releaseDataSource: release,
  }))

  beforeAll(async () => {
    jest.useRealTimers()
    dataSource = new DataSourceMysql({
      host: process.env.MYSQL_HOST || 'localhost',
      port: process.env.MYSQL_PORT ? Number(process.env.MYSQL_PORT) : 3306,
      user: process.env.MYSQL_USER || 'root',
      password: process.env.MYSQL_PASSWORD,
      database: `veysurDateColumns_${name}Test`,
      ensureDatabase: true,
    })
    await dataSource.connect()
    await dataSource.drop(table)
    await dataSource.createTable(table)
    await dataSource.execute(
      `ALTER TABLE \`${table}\` ADD COLUMN gen_createdAt TIMESTAMP(3)
        GENERATED ALWAYS AS (STR_TO_DATE(LEFT(JSON_VALUE(jdoc, '$.createdAt'), 19),
        '%Y-%m-%dT%H:%i:%s')) STORED, ADD INDEX createdAt (gen_createdAt DESC)`,
    )
    await dataSource.insertOne(table, {
      _id: 'a',
      createdAt: '2026-05-01T10:20:30.456Z',
    })
  })

  afterAll(async () => {
    await dataSource?.dropDatabase(`veysurDateColumns_${name}Test`)
    await dataSource?.close()
  })

  it('rebuilds the column to hold milliseconds', async () => {
    const patch = new Patch()
    expect(patch.dataSourceName).toBe(name)

    await patch.update({ getRepo } as never, undefined as never)

    const [rows] = await dataSource.execute(
      `SELECT CAST(gen_createdAt AS CHAR) AS at FROM \`${table}\``,
    )
    expect(rows).toEqual([{ at: '2026-05-01 10:20:30.456' }])
    expect(getRepo).toHaveBeenCalledWith(table)
    expect(release).toHaveBeenCalled()
  })
})
