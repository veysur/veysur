import type {
  RepoSurvey,
  RepoSurveyVersion,
  RepoSurveyVersionData,
} from 'model'
import { VsstExportCollector } from './VsstExportCollector'
import { VsstImportPersister } from './VsstImportPersister'
import type { VsstResolvedContext } from './types'
import { mockRepoTransaction } from '../../../../../../test-utils/mockRepoTransaction'

function makeVersionData(name: string) {
  return {
    survey: {
      _id: 'S1',
      name,
      title: {},
      language: { default: 'en', options: ['en'] },
      sections: [],
      elements: [],
      sectionIds: [],
      elementIds: [],
      createdById: 'U1',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    languages: [
      {
        languageCode: 'en',
        contentHash: 'x'.repeat(64),
        data: { title: name },
      },
    ],
    participantAttribute: null,
    participantAttributeLanguages: [],
  }
}

describe('survey version payload deduplication on import and export', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  test('persister writes each distinct payload once and keeps every version row', async () => {
    const mockDataSource = {
      transactionStart: jest.fn(),
      transactionCommit: jest.fn(),
      transactionRollback: jest.fn(),
    }
    mockDataSource.transactionStart.mockResolvedValue(mockDataSource)
    const mockRepoSurvey = {
      findOne: jest.fn(),
      getRepo: jest.fn(() => ({
        insertOne: jest.fn().mockResolvedValue(undefined),
      })),
      getDataSource: jest.fn().mockResolvedValue(mockDataSource),
      releaseDataSource: jest.fn(),
      create: jest.fn().mockResolvedValue(undefined),
      transaction: jest.fn(),
    }
    mockRepoSurvey.transaction = mockRepoTransaction(mockRepoSurvey)
    const mockRepoVersion = {
      insertOne: jest.fn().mockResolvedValue(undefined),
    }
    const mockRepoVersionData = {
      insertOne: jest.fn().mockResolvedValue(undefined),
    }
    const persister = new VsstImportPersister(
      mockRepoSurvey as unknown as RepoSurvey,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      mockRepoVersion as unknown as RepoSurveyVersion,
      mockRepoVersionData as unknown as RepoSurveyVersionData,
    )
    const createdAt = '2026-01-01T00:00:00.000Z'
    const resolved = {
      survey: {
        _id: 'S1',
        name: 'Test',
        title: {},
        language: { default: 'en', options: ['en'] },
      },
      sections: [],
      elements: [],
      surveyLanguages: [],
      participantAttributes: [],
      emailTemplates: [],
      embeddedFileEntries: [],
      parsedData: {
        getBinaryS3Key: jest.fn().mockReturnValue(null),
        listEntries: jest.fn().mockReturnValue([]),
      },
      fileResolutions: [],
      imageSetIdMap: {},
      versions: [
        {
          _id: 'v1',
          kind: 'publish',
          label: null,
          notes: null,
          createdAt,
          updatedAt: createdAt,
          data: makeVersionData('Survey A'),
        },
        {
          _id: 'v2',
          kind: 'restore',
          label: null,
          notes: null,
          createdAt,
          updatedAt: createdAt,
          data: makeVersionData('Survey A'),
        },
        {
          _id: 'v3',
          kind: 'manual',
          label: null,
          notes: null,
          createdAt,
          updatedAt: createdAt,
          data: makeVersionData('Survey B'),
        },
      ],
    } as unknown as VsstResolvedContext

    await persister.persist(resolved, {
      projectId: 'P1',
      aclContext: { jwt: { _id: 'U1' } } as never,
    })

    expect(mockRepoVersion.insertOne).toHaveBeenCalledTimes(3)
    expect(mockRepoVersionData.insertOne).toHaveBeenCalledTimes(2)
    const insertedVersions = mockRepoVersion.insertOne.mock.calls.map(
      ([version]) => version,
    )
    const insertedPayloads = mockRepoVersionData.insertOne.mock.calls.map(
      ([payload]) => payload,
    )
    expect(insertedVersions[0].stateHash).toBe(insertedVersions[1].stateHash)
    expect(insertedVersions[0].stateHash).not.toBe(
      insertedVersions[2].stateHash,
    )
    expect(new Set(insertedPayloads.map((p) => p.stateHash)).size).toBe(2)
    expect(insertedPayloads.map((p) => p.versionId)).toEqual([
      undefined,
      undefined,
    ])
    expect(insertedVersions[0].contentHash).toHaveLength(64)
  })

  test('export collector resolves shared payloads by surveyId and stateHash', async () => {
    const survey = { _id: 'S1', name: 'Test', sections: [], elements: [] }
    const payload = makeVersionData('Survey A')
    const mockRepoSurvey = {
      findOne: jest.fn().mockResolvedValue(survey),
    }
    const mockRepoVersion = {
      find: jest.fn().mockResolvedValue([
        {
          _id: 'v1',
          surveyId: 'S1',
          stateHash: 'a'.repeat(64),
          kind: 'publish',
          createdAt: new Date('2026-01-01'),
        },
        {
          _id: 'v2',
          surveyId: 'S1',
          stateHash: 'a'.repeat(64),
          kind: 'restore',
          createdAt: new Date('2026-01-02'),
        },
      ]),
    }
    const mockRepoVersionData = {
      findOne: jest.fn().mockResolvedValue(payload),
    }
    const collector = new VsstExportCollector(
      mockRepoSurvey as unknown as RepoSurvey,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      mockRepoVersion as unknown as RepoSurveyVersion,
      mockRepoVersionData as unknown as RepoSurveyVersionData,
    )

    const result = await collector.collect('S1', {
      projectId: 'P1',
      aclConditions: { projectAdmin: ['P1'] },
      aclContext: {},
    })

    expect(result.versions).toHaveLength(2)
    expect(mockRepoVersionData.findOne).toHaveBeenCalledWith(
      { surveyId: 'S1', stateHash: 'a'.repeat(64) },
      expect.anything(),
    )
    expect(result.versions[0].stateHash).toBe('a'.repeat(64))
    expect(result.versions[1].data.survey).toEqual(
      result.versions[0].data.survey,
    )
  })
})
