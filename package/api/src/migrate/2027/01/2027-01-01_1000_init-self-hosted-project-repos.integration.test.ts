// cspell:ignore jdoc
import { DataSourceMysql } from '@datacapy/server'

import InitSelfHostedProjectRepos from './2027-01-01_1000_init-self-hosted-project-repos'
import InitProjectSchema from './2027-01-01_1100_init-project-schema'
import DedupSurveyVersionData from './2027-01-01_1200_dedup-survey-version-data'
import { CORE_PROJECT_REPOS } from '../../coreProjectRepos'
import InitProjectParticipantSnapshotTables from '../../2026/08/2026-08-18_1050_init-project-participant-snapshot-tables'
import InitProjectSurveyResponseIndexes from '../../2026/08/2026-08-18_1100_init-project-survey-response-indexes'
import ReshapeSurveySectionElement from '../../2026/09/2026-09-09_1000_reshape-survey-section-element'
import RemoveRepeatCookieSetting from '../../2026/10/2026-10-16_1000_remove-repeat-cookie-setting'
import RenameCaptchaSetting from '../../2026/10/2026-10-17_1000_rename-captcha-setting'
import RemoveCaptchaRegResumeSettings from '../../2026/10/2026-10-17_1100_remove-captcha-reg-resume-settings'
import MoveProjectKeysToSettingProject from '../../2026/10/2026-10-18_1100_move-project-keys-to-setting-project'
import RemoveSectionQuestionIds from '../../2026/11/2026-11-03_1000_remove-section-question-ids'
import MillisecondDateColumnsProject from '../../2026/12/2026-12-21_1100_millisecond-date-columns-project'
import RenamePublishSnapshotTables from '../../2026/12/2026-12-31_1000_rename-publish-snapshot-tables'
import BackfillSurveyVersionPinned from '../../2026/12/2026-12-31_1200_backfill-survey-version-pinned'
import { isSelfHosted } from 'config/edition'

jest.mock('config/edition', () => ({
  ...jest.requireActual('config/edition'),
  isSelfHosted: jest.fn(),
}))

const PROJECT_PATCHES = [
  InitProjectParticipantSnapshotTables,
  InitProjectSurveyResponseIndexes,
  ReshapeSurveySectionElement,
  RemoveRepeatCookieSetting,
  RenameCaptchaSetting,
  RemoveCaptchaRegResumeSettings,
  MoveProjectKeysToSettingProject,
  RemoveSectionQuestionIds,
  MillisecondDateColumnsProject,
  RenamePublishSnapshotTables,
  BackfillSurveyVersionPinned,
  InitProjectSchema,
  DedupSurveyVersionData,
]

const LEGACY_TABLES = [
  'surveyQuestionGroup',
  'surveyQuestion',
  'surveySnapshot',
  'surveySnapshotPartial',
  'surveyLanguageSnapshot',
  'surveyParticipantAttributeSnapshot',
  'surveyParticipantAttributeLanguageSnapshot',
  'surveyPublication',
  'surveyResponse',
]

describe('self-hosted project migration replay (MySQL integration)', () => {
  let dataSource: DataSourceMysql
  const database = 'veysurSelfHostedProjectReposTest'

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
    config: {},
    getRepo: (name: string) => ({
      getName: () => name,
      hasIndexes: () => true,
      getDataSource: async () => dataSource,
      releaseDataSource: jest.fn(),
      createIndexes: async () => {
        if (!(await tableExists(name))) await dataSource.createTable(name)
      },
    }),
  })

  const runMigration = async () => {
    const manager = modelManager()
    const context = undefined
    await new InitSelfHostedProjectRepos().update(
      manager as never,
      context as never,
    )
    for (const Patch of PROJECT_PATCHES) {
      await new Patch().update(manager as never, context as never)
    }
  }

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
    jest.mocked(isSelfHosted).mockReturnValue(true)
    for (const table of [...LEGACY_TABLES, ...CORE_PROJECT_REPOS]) {
      await exec(`DROP TABLE IF EXISTS \`${table}\``)
    }
  })

  it('replays every project patch on a fresh self-hosted database', async () => {
    await runMigration()

    for (const repo of CORE_PROJECT_REPOS) {
      expect(await tableExists(repo)).toBe(true)
    }
  })

  it('renames legacy snapshot tables during an upgrade', async () => {
    for (const table of [
      'surveySnapshot',
      'surveySnapshotPartial',
      'surveyLanguageSnapshot',
      'surveyPublication',
      'surveyResponse',
    ]) {
      await dataSource.createTable(table)
    }
    await exec('INSERT INTO `surveySnapshot` (`jdoc`) VALUES (?)', [
      JSON.stringify({
        _id: 'data-1',
        snapshotId: 'snap-1',
        survey: { _id: 's1' },
      }),
    ])
    await exec('INSERT INTO `surveyPublication` (`jdoc`) VALUES (?)', [
      JSON.stringify({ _id: 'pub-1', surveyId: 's1', snapshotId: 'snap-1' }),
    ])

    await runMigration()

    expect(await tableExists('surveySnapshot')).toBe(false)
    const [rows] = (await exec('SELECT jdoc FROM `publishSnapshotData`')) as [
      Array<{ jdoc: Record<string, unknown> }>,
    ]
    expect(rows[0].jdoc).toMatchObject({ publishSnapshotId: 'snap-1' })
    expect(rows[0].jdoc).not.toHaveProperty('snapshotId')

    const [pubRows] = (await exec('SELECT jdoc FROM `surveyPublication`')) as [
      Array<{ jdoc: Record<string, unknown> }>,
    ]
    expect(pubRows[0].jdoc).toMatchObject({ publishSnapshotId: 'snap-1' })
  })
})
