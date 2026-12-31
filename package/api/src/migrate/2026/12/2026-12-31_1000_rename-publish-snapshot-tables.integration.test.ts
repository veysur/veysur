// cspell:ignore jdoc
import { DataSourceMysql } from '@datacapy/server'
import RenamePublishSnapshotTables from './2026-12-31_1000_rename-publish-snapshot-tables'

describe('RenamePublishSnapshotTables (MySQL integration)', () => {
  let dataSource: DataSourceMysql
  const release = jest.fn()
  const database = 'veysurRenamePublishSnapshotTest'

  const exec = (sql: string, values?: unknown[]) =>
    dataSource.execute(sql, values)
  const tableExists = async (name: string) => {
    const [rows] = (await exec(
      `SELECT COUNT(*) AS count FROM information_schema.tables
       WHERE table_schema = DATABASE() AND table_name = ?`,
      [name],
    )) as [Array<{ count: number }>]
    return rows[0].count > 0
  }
  const modelManager = () => ({
    getRepo: (name: string) => {
      if (name === 'survey') {
        return {
          getDataSource: async () => dataSource,
          releaseDataSource: release,
        }
      }
      return {
        createIndexes: async () => {
          if (!(await tableExists(name))) await dataSource.createTable(name)
        },
      }
    },
  })

  beforeAll(async () => {
    jest.useRealTimers()
    dataSource = new DataSourceMysql({
      host: process.env.MYSQL_HOST || 'localhost',
      port: process.env.MYSQL_PORT ? Number(process.env.MYSQL_PORT) : 3306,
      user: process.env.MYSQL_USER || 'root',
      password: process.env.MYSQL_PASSWORD,
      database,
      ensureDatabase: true,
    })
    await dataSource.connect()
  })

  afterAll(async () => {
    await dataSource?.dropDatabase(database)
    await dataSource?.close()
  })

  beforeEach(async () => {
    await exec(
      'DROP TABLE IF EXISTS `surveySnapshotPartial`, `surveySnapshot`, `surveyLanguageSnapshot`, `surveyParticipantAttributeSnapshot`, `surveyParticipantAttributeLanguageSnapshot`, `surveyPublication`, `surveyResponse`, `publishSnapshot`, `publishSnapshotData`, `publishSnapshotLanguage`, `publishSnapshotParticipantAttribute`, `publishSnapshotParticipantAttributeLanguage`, `surveyVersion`, `surveyVersionData`, `surveyWriteRequest`, `surveyPublication`',
    ).catch(async () => {
      for (const table of [
        'surveySnapshotPartial',
        'surveySnapshot',
        'surveyLanguageSnapshot',
        'surveyParticipantAttributeSnapshot',
        'surveyParticipantAttributeLanguageSnapshot',
        'surveyPublication',
        'surveyResponse',
        'publishSnapshot',
        'publishSnapshotData',
        'publishSnapshotLanguage',
        'publishSnapshotParticipantAttribute',
        'publishSnapshotParticipantAttributeLanguage',
        'surveyVersion',
        'surveyVersionData',
        'surveyWriteRequest',
      ]) {
        await exec(`DROP TABLE IF EXISTS \`${table}\``)
      }
    })
    await dataSource.createTable('surveySnapshot')
    await dataSource.createTable('surveySnapshotPartial')
    await dataSource.createTable('surveyLanguageSnapshot')
    await dataSource.createTable('surveyParticipantAttributeSnapshot')
    await dataSource.createTable('surveyParticipantAttributeLanguageSnapshot')
    await dataSource.createTable('surveyPublication')
    await dataSource.createTable('surveyResponse')
    await exec(
      "ALTER TABLE `surveySnapshot` ADD COLUMN gen_snapshotId CHAR(17) GENERATED ALWAYS AS (JSON_VALUE(jdoc, '$.snapshotId')) STORED, ADD INDEX snapshotId (gen_snapshotId)",
    )
    await exec(
      "ALTER TABLE `surveyPublication` ADD COLUMN gen_snapshotId CHAR(17) GENERATED ALWAYS AS (JSON_VALUE(jdoc, '$.snapshotId')) STORED, ADD INDEX snapshotId (gen_snapshotId)",
    )
    await exec(
      "ALTER TABLE `surveyResponse` ADD COLUMN gen_snapshotId CHAR(17) GENERATED ALWAYS AS (JSON_VALUE(jdoc, '$.snapshotId')) STORED, ADD INDEX snapshotId (gen_snapshotId)",
    )
    await exec('INSERT INTO `surveySnapshot` (`jdoc`) VALUES (?)', [
      JSON.stringify({
        _id: 'data-1',
        snapshotId: 'snap-1',
        survey: { _id: 's1' },
      }),
    ])
    await exec('INSERT INTO `surveySnapshotPartial` (`jdoc`) VALUES (?)', [
      JSON.stringify({ _id: 'snap-1', surveyId: 's1' }),
    ])
    await exec('INSERT INTO `surveyPublication` (`jdoc`) VALUES (?)', [
      JSON.stringify({ _id: 'pub-1', surveyId: 's1', snapshotId: 'snap-1' }),
    ])
    await exec('INSERT INTO `surveyResponse` (`jdoc`) VALUES (?)', [
      JSON.stringify({ _id: 'resp-1', surveyId: 's1', snapshotId: 'snap-1' }),
    ])
  })

  test('renames tables, moves snapshotId to publishSnapshotId and creates new tables', async () => {
    const patch = new RenamePublishSnapshotTables()
    expect(patch.dataSourceName).toBe('project')

    await patch.update(modelManager() as never, undefined as never)

    expect(await tableExists('surveySnapshot')).toBe(false)
    expect(await tableExists('publishSnapshotData')).toBe(true)
    expect(await tableExists('publishSnapshot')).toBe(true)
    expect(await tableExists('surveyVersion')).toBe(true)
    expect(await tableExists('surveyVersionData')).toBe(true)
    expect(await tableExists('surveyWriteRequest')).toBe(true)
    const [rows] = (await exec('SELECT jdoc FROM `publishSnapshotData`')) as [
      Array<{ jdoc: Record<string, unknown> }>,
    ]
    expect(rows[0].jdoc).toMatchObject({
      _id: 'data-1',
      publishSnapshotId: 'snap-1',
    })
    expect(rows[0].jdoc).not.toHaveProperty('snapshotId')

    const [pubRows] = (await exec('SELECT jdoc FROM `surveyPublication`')) as [
      Array<{ jdoc: Record<string, unknown> }>,
    ]
    expect(pubRows[0].jdoc).toMatchObject({ publishSnapshotId: 'snap-1' })
    expect(pubRows[0].jdoc).not.toHaveProperty('snapshotId')

    // A second run is a no-op.
    await patch.update(modelManager() as never, undefined as never)
    expect(await tableExists('publishSnapshotData')).toBe(true)
  })
})
