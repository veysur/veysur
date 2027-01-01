// cspell:ignore jdoc
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

import { DataSourceMysql, ModelManager } from '@datacapy/server'
import { MigrationManager } from '@datacapy/migrate'

jest.setTimeout(30000)

describe('migration streams on MySQL', () => {
  const database = 'veysurMigrationStreamsTest'
  let dataSource: DataSourceMysql
  let modelManager: ModelManager
  let patchDirectory: string

  const writePatch = (
    version: string,
    dataSourceName: string,
    collection: string,
    id: string,
  ) => {
    const [date] = version.split('_')
    const [year, month] = date.split('-')
    const dir = path.join(patchDirectory, year, month)
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(
      path.join(dir, `${version}_${collection}.js`),
      `module.exports = class {
  version = '${version}'
  description = 'Seed ${collection}'
  dataSourceName = '${dataSourceName}'
  async update(modelManager) {
    await modelManager.getDataSource('account').insertOne('${collection}', { _id: '${id}' })
  }
}
`,
    )
  }

  const runStreams = () =>
    new MigrationManager({
      modelManager,
      dataSourceName: 'account',
      streams: [
        { name: 'account' },
        { name: 'project', legacyMetaTableName: 'migrationMetaProject' },
      ],
      patchDirectory,
    }).migrate()

  const dropTables = async () => {
    for (const table of [
      'migrationMeta',
      'migrationMetaProject',
      'accountStreamLog',
      'projectStreamLog',
    ]) {
      await dataSource.execute(`DROP TABLE IF EXISTS \`${table}\``)
    }
  }

  beforeAll(async () => {
    jest.useRealTimers()
    patchDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'veysur-streams-'))
    writePatch(
      '2027-01-01_1000',
      'account',
      'accountStreamLog',
      'account-patch',
    )
    writePatch('2027-01-01_1100', 'project', 'projectStreamLog', 'project-patch')

    dataSource = new DataSourceMysql({
      host: process.env.MYSQL_HOST || 'localhost',
      port: process.env.MYSQL_PORT ? Number(process.env.MYSQL_PORT) : 3306,
      user: process.env.MYSQL_USER || 'root',
      password: process.env.MYSQL_PASSWORD,
      database,
      ensureDatabase: true,
    })
    await dataSource.connect()

    modelManager = new ModelManager({
      defaultDataSource: 'account',
      dataSourceAliases: { project: 'account' },
    })
    modelManager.addDataSource('account', dataSource)
    await modelManager.init()
  })

  afterAll(async () => {
    await dataSource?.dropDatabase(database)
    await dataSource?.close()
    if (patchDirectory) fs.rmSync(patchDirectory, { recursive: true })
  })

  beforeEach(dropTables)

  it('applies account and project streams once and reruns as a no-op', async () => {
    const first = await runStreams()
    expect(first.totalPatches).toBe(2)
    expect(first.successCount).toBe(2)

    const meta = (await dataSource.find('migrationMeta', {})) as Array<{
      stream: string
      version: string
    }>
    expect(
      meta
        .map((record) => `${record.stream}:${record.version}`)
        .sort(),
    ).toEqual([
      'account:2027-01-01_1000',
      'project:2027-01-01_1100',
    ])
    expect(await dataSource.count('accountStreamLog')).toBe(1)
    expect(await dataSource.count('projectStreamLog')).toBe(1)

    const rerun = await runStreams()
    expect(rerun.totalPatches).toBe(0)
    expect(await dataSource.count('migrationMeta')).toBe(2)
    expect(await dataSource.count('accountStreamLog')).toBe(1)
    expect(await dataSource.count('projectStreamLog')).toBe(1)
  })

  it('preserves history from separate pre-stream meta rows and migrationMetaProject', async () => {
    await dataSource.createIndex(
      'migrationMeta',
      { version: 1 },
      { name: 'idx_migration_version', unique: true },
    )
    await dataSource.insertOne('migrationMeta', {
      _id: 'old-account',
      version: '2027-01-01_1000',
      description: 'Old account patch',
      appliedAt: new Date('2027-01-01T10:00:00Z'),
    })
    await dataSource.insertOne('migrationMetaProject', {
      _id: 'legacy-project',
      version: '2027-01-01_1100',
      description: 'Legacy project patch',
      appliedAt: new Date('2027-01-01T11:00:00Z'),
    })

    const result = await runStreams()

    expect(result.totalPatches).toBe(0)
    const meta = (await dataSource.find('migrationMeta', {})) as Array<{
      stream: string
      version: string
    }>
    expect(
      meta
        .map((record) => `${record.stream}:${record.version}`)
        .sort(),
    ).toEqual([
      'account:2027-01-01_1000',
      'project:2027-01-01_1100',
    ])
    expect(await dataSource.count('migrationMetaProject')).toBe(1)
  })
})
