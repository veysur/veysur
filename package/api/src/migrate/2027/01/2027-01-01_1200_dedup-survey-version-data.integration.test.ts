// cspell:ignore jdoc
import { DataSourceMysql } from '@datacapy/server'
import {
  SchemaSurveyVersion,
  SchemaSurveyVersionData,
} from 'veysur-common/model/schema'
import { generateSurveyStateHash } from 'veysur-common/util/generateSurveyHash'

import { RepoSurveyVersion, RepoSurveyVersionData } from 'model'
import DedupSurveyVersionData from './2027-01-01_1200_dedup-survey-version-data'

describe('DedupSurveyVersionData (MySQL integration)', () => {
  let dataSource: DataSourceMysql
  let repoVersion: RepoSurveyVersion
  let repoVersionData: RepoSurveyVersionData
  const database = 'veysurDedupSurveyVersionTest'

  const exec = (sql: string, values?: unknown[]) =>
    dataSource.execute(sql, values)

  const state = (name: string) => ({
    survey: {
      _id: 's1',
      name,
      language: { default: 'en', options: ['en'] },
      sections: [],
      elements: [],
      sectionIds: [],
      elementIds: [],
    },
    languages: [],
    participantAttribute: null,
    participantAttributeLanguages: [],
  })

  const insertRow = async (
    table: string,
    jdoc: Record<string, unknown>,
  ): Promise<void> => {
    await exec(`INSERT INTO \`${table}\` (\`jdoc\`) VALUES (?)`, [
      JSON.stringify(jdoc),
    ])
  }

  const readTable = async (
    table: string,
  ): Promise<Array<Record<string, unknown>>> => {
    const [rows] = (await exec(`SELECT jdoc FROM \`${table}\``)) as [
      Array<{ jdoc: Record<string, unknown> }>,
    ]
    return rows.map((row) =>
      typeof row.jdoc === 'string'
        ? (JSON.parse(row.jdoc) as Record<string, unknown>)
        : row.jdoc,
    )
  }

  const modelManager = () => ({
    getRepo: (name: string) => {
      if (name === 'surveyVersion') return repoVersion
      if (name === 'surveyVersionData') return repoVersionData
      return undefined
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
    repoVersion = new RepoSurveyVersion()
    repoVersion.dataSource = dataSource
    repoVersion.schema = new SchemaSurveyVersion()
    repoVersionData = new RepoSurveyVersionData()
    repoVersionData.dataSource = dataSource
    repoVersionData.schema = new SchemaSurveyVersionData()
  })

  afterAll(async () => {
    await dataSource?.dropDatabase(database)
    await dataSource?.close()
  })

  beforeEach(async () => {
    for (const table of ['surveyVersion', 'surveyVersionData']) {
      await exec(`DROP TABLE IF EXISTS \`${table}\``)
      await dataSource.createTable(table)
    }
    await exec(
      `ALTER TABLE \`surveyVersionData\`
        ADD COLUMN gen_versionId CHAR(17) GENERATED ALWAYS AS (JSON_VALUE(jdoc, '$.versionId')) STORED,
        ADD COLUMN gen_surveyId CHAR(17) GENERATED ALWAYS AS (JSON_VALUE(jdoc, '$.surveyId')) STORED,
        ADD UNIQUE INDEX versionId (gen_versionId),
        ADD INDEX surveyId (gen_surveyId)`,
    )
    await exec(
      `ALTER TABLE \`surveyVersion\`
        ADD COLUMN gen_surveyId CHAR(17) GENERATED ALWAYS AS (JSON_VALUE(jdoc, '$.surveyId')) STORED,
        ADD INDEX surveyId (gen_surveyId)`,
    )
  })

  test('backfills hashes, merges duplicate payloads, skips malformed rows and rebuilds indexes', async () => {
    const hashA = generateSurveyStateHash(state('Survey A'))
    const hashB = generateSurveyStateHash(state('Survey B'))

    for (const id of ['v1', 'v2', 'v3', 'v4', 'v5']) {
      await insertRow('surveyVersion', {
        _id: id,
        surveyId: 's1',
        contentHash: 'a'.repeat(64),
      })
    }
    await insertRow('surveyVersionData', {
      _id: 'd1',
      surveyId: 's1',
      versionId: 'v1',
      ...state('Survey A'),
    })
    await insertRow('surveyVersionData', {
      _id: 'd2',
      surveyId: 's1',
      versionId: 'v2',
      ...state('Survey A'),
    })
    await insertRow('surveyVersionData', {
      _id: 'd3',
      surveyId: 's1',
      versionId: 'v3',
      ...state('Survey B'),
    })
    await insertRow('surveyVersionData', {
      _id: 'd4',
      surveyId: 's1',
      versionId: 'v4',
      survey: null,
      languages: [],
      participantAttribute: null,
      participantAttributeLanguages: [],
    })

    const releaseSpy = jest.spyOn(repoVersion, 'releaseDataSource')
    const patch = new DedupSurveyVersionData()
    expect(patch.dataSourceName).toBe('project')
    await patch.update(modelManager() as never, undefined as never)

    expect(releaseSpy).toHaveBeenCalled()

    const versions = await readTable('surveyVersion')
    const byId = Object.fromEntries(versions.map((v) => [v._id, v]))
    expect(byId.v1.stateHash).toBe(hashA)
    expect(byId.v2.stateHash).toBe(hashA)
    expect(byId.v3.stateHash).toBe(hashB)
    expect(byId.v4).not.toHaveProperty('stateHash')
    expect(byId.v5).not.toHaveProperty('stateHash')

    const payloads = await readTable('surveyVersionData')
    const forA = payloads.filter((p) => p.stateHash === hashA)
    expect(forA).toHaveLength(1)
    expect(forA[0]).not.toHaveProperty('versionId')
    expect(forA[0].survey).toMatchObject({ name: 'Survey A' })
    const forB = payloads.filter((p) => p.stateHash === hashB)
    expect(forB).toHaveLength(1)

    const malformed = payloads.find((p) => p._id === 'd4')
    expect(malformed).not.toHaveProperty('stateHash')

    const [columns] = (await exec(
      `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'surveyVersionData'
         AND COLUMN_NAME IN ('gen_versionId', 'gen_stateHash', 'gen_surveyId')`,
    )) as [Array<{ name: string }>]
    expect(columns.map((c) => c.name).sort()).toEqual([
      'gen_stateHash',
      'gen_surveyId',
    ])

    const [indexes] = (await exec(
      `SELECT DISTINCT INDEX_NAME AS name FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'surveyVersionData'`,
    )) as [Array<{ name: string }>]
    const indexNames = indexes.map((index) => index.name)
    expect(indexNames).not.toContain('versionId')
    expect(indexNames).toContain('surveyStateHash')
    const [unique] = (await exec(
      `SELECT NON_UNIQUE AS nonUnique FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'surveyVersionData'
         AND INDEX_NAME = 'surveyStateHash'
       LIMIT 1`,
    )) as [Array<{ nonUnique: number }>]
    expect(unique[0].nonUnique).toBe(0)

    // Re-running is safe.
    await patch.update(modelManager() as never, undefined as never)
    expect(await readTable('surveyVersionData')).toHaveLength(payloads.length)
  })
})
