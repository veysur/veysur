import { asPrivate } from 'test-utils/asPrivate'
import { ServiceSurveyWrite } from './ServiceSurveyWrite'

type ServicePrivateOverrides = {
  normalizeOperations(input: unknown): unknown[]
}

describe('ServiceSurveyWrite.propose safeguards', () => {
  const latestVersion = {
    _id: 'ver-latest',
    surveyId: 's1',
    kind: 'editSession',
    closedAt: null,
    updatedAt: new Date(),
    createdAt: new Date(),
  }
  const aclContext = { jwt: { _id: 'user-1' } }
  const patchOperation = {
    type: 'survey.patch' as const,
    patches: [
      {
        type: 'survey',
        action: 'update',
        id: 's1',
        data: { name: 'Changed' },
      },
    ],
  }

  function buildService(
    options: { existing?: unknown; latest?: unknown } = {},
  ) {
    const service = new ServiceSurveyWrite()
    const writeRepo = {
      findOne: jest.fn().mockResolvedValue(options.existing ?? null),
      count: jest.fn().mockResolvedValue(0),
      insertOne: jest.fn().mockResolvedValue(undefined),
    }
    const versionRepo = {
      findOne: jest
        .fn()
        .mockResolvedValue(
          options.latest === undefined ? latestVersion : options.latest,
        ),
    }
    jest.spyOn(service, 'getRepo').mockImplementation(((name: string) => {
      if (name === 'surveyWriteRequest') return writeRepo
      if (name === 'surveyVersion') return versionRepo
      return {}
    }) as typeof service.getRepo)
    Object.defineProperty(service, 'modelManager', {
      value: {
        services: {
          eventLog: { log: jest.fn().mockResolvedValue(undefined) },
        },
      },
      writable: true,
    })
    return { service, writeRepo }
  }

  test('returns the existing request for a repeated idempotency key', async () => {
    const existing = {
      _id: 'req-1',
      surveyId: 's1',
      idempotencyKey: 'key-1',
      status: 'applied',
      preview: null,
      resultVersionId: 'ver-result',
    }
    const { service, writeRepo } = buildService({ existing })

    const result = await service.propose({
      surveyId: 's1',
      projectId: 'p1',
      baseVersionId: 'ver-latest',
      idempotencyKey: 'key-1',
      operations: [patchOperation],
      aclContext,
    })

    expect(result).toMatchObject({
      request: existing,
      status: 'applied',
      idempotent: true,
      resultVersionId: 'ver-result',
    })
    expect(writeRepo.insertOne).not.toHaveBeenCalled()
  })

  test('rejects a stale base version', async () => {
    const { service } = buildService()

    await expect(
      service.propose({
        surveyId: 's1',
        projectId: 'p1',
        baseVersionId: 'ver-old',
        idempotencyKey: 'key-2',
        operations: [patchOperation],
        aclContext,
      }),
    ).rejects.toMatchObject({ message: 'Base version is stale' })
  })

  test('rejects a publish operation without the publish capability', async () => {
    const { service } = buildService()

    await expect(
      service.propose({
        surveyId: 's1',
        projectId: 'p1',
        baseVersionId: 'ver-latest',
        idempotencyKey: 'key-3',
        operations: [{ type: 'survey.publish' }],
        capabilities: [],
        aclContext,
      }),
    ).rejects.toMatchObject({
      message: expect.stringContaining("Capability 'publish'"),
    })
  })

  test('accepts alias operation names and raw patch lists', async () => {
    const { service } = buildService({ latest: null })
    const privateService = asPrivate<
      ServiceSurveyWrite,
      ServicePrivateOverrides
    >(service)
    const normalized = privateService.normalizeOperations([
      patchOperation.patches[0],
    ])

    expect(normalized).toEqual([
      { type: 'survey.patch', patches: [patchOperation.patches[0]] },
    ])
    expect(
      privateService.normalizeOperations([{ type: 'patch', patches: [] }]),
    ).toEqual([{ type: 'survey.patch', patches: [] }])
  })
})
