import { SurveyVersion } from 'veysur-common'

import { ServiceSurveyVersion } from './ServiceSurveyVersion'

describe('ServiceSurveyVersion', () => {
  const makeVersion = (
    overrides: Partial<ConstructorParameters<typeof SurveyVersion>[0]> = {},
  ) =>
    new SurveyVersion({
      _id: 'V1',
      surveyId: 'S1',
      createdById: 'U1',
      kind: 'editSession',
      pinned: false,
      label: null,
      notes: null,
      contentHash: 'a'.repeat(64),
      stateHash: 'b'.repeat(64),
      sourceVersionId: null,
      publishSnapshotId: null,
      sessionKey: null,
      provenance: null,
      createdAt: new Date('2026-12-20T00:00:00Z'),
      updatedAt: new Date('2026-12-20T00:00:00Z'),
      closedAt: null,
      ...overrides,
    })

  function buildService(version = makeVersion()) {
    const repo = {
      count: jest.fn().mockResolvedValue(1),
      find: jest.fn().mockResolvedValue([version]),
      findOne: jest.fn().mockResolvedValue(version),
      updateOne: jest.fn().mockResolvedValue(undefined),
    }
    const service = new ServiceSurveyVersion()
    jest.spyOn(service, 'getRepo').mockImplementation(((name: string) => {
      if (name === 'surveyVersion') return repo
      return {}
    }) as typeof service.getRepo)
    return { service, repo }
  }

  test('filters by kind, actor, search and pinned state and returns effective pin metadata', async () => {
    const version = makeVersion({ label: 'Release candidate' })
    const { service, repo } = buildService(version)

    const result = await service.getAll({
      surveyId: 'S1',
      projectId: 'P1',
      page: 1,
      perPage: 20,
      kind: 'editSession',
      search: '  release  ',
      actorId: 'U1',
      pinnedOnly: true,
    })

    expect(repo.count).toHaveBeenCalledWith(
      expect.objectContaining({
        surveyId: 'S1',
        kind: 'editSession',
        createdById: 'U1',
        $or: [
          { label: { $regex: 'release', $options: 'i' } },
          { notes: { $regex: 'release', $options: 'i' } },
        ],
        $and: [
          {
            $or: [
              {
                kind: {
                  $in: ['agentTurn', 'publish', 'import', 'restore', 'manual'],
                },
              },
              { pinned: true },
            ],
          },
        ],
      }),
      expect.anything(),
    )
    expect(result.versionCount).toBe(1)
    expect(result.versions[0]).toMatchObject({
      _id: 'V1',
      pinned: false,
      pinnedReason: null,
    })
    expect(result.retention).toEqual({ thinAfterDays: 7, retentionDays: 30 })
  })

  test('returns the automatically pinned reason for pinned kinds', async () => {
    const { service } = buildService(makeVersion({ kind: 'publish' }))

    const result = await service.getAll({
      surveyId: 'S1',
      projectId: 'P1',
      page: 1,
      perPage: 20,
    })

    expect(result.versions[0]).toMatchObject({
      pinned: true,
      pinnedReason: 'kind',
    })
  })

  test('updates the explicit pinned flag and returns populated actor', async () => {
    const updated = makeVersion({
      pinned: true,
      createdBy: { _id: 'U1', nameFirst: 'Jane', nameLast: 'Doe' },
    })
    const { service, repo } = buildService(updated)
    repo.findOne
      .mockResolvedValueOnce(makeVersion())
      .mockResolvedValueOnce(updated)

    const result = await service.update({
      surveyId: 'S1',
      versionId: 'V1',
      projectId: 'P1',
      pinned: true,
    })

    expect(repo.updateOne).toHaveBeenCalledWith(
      { _id: 'V1' },
      { $set: expect.objectContaining({ pinned: true }) },
      expect.anything(),
    )
    expect(repo.findOne).toHaveBeenLastCalledWith(
      { _id: 'V1' },
      expect.objectContaining({ populate: { createdBy: true } }),
    )
    expect(result.version).toMatchObject({
      _id: 'V1',
      pinned: true,
      pinnedReason: 'manual',
    })
  })
})
