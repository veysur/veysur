import { asPrivate } from 'test-utils/asPrivate'
import { passthroughParticipantCache } from 'test-utils/passthroughParticipantCache'

import { ServiceSurveyParticipantSnapshot } from './ServiceSurveyParticipantSnapshot'

describe('ServiceSurveyParticipantSnapshot.get()', () => {
  let service: ServiceSurveyParticipantSnapshot
  let mockRepoPublication: { findOne: jest.Mock }
  let mockRepoPublishSnapshot: { findOne: jest.Mock }
  let mockRepoPublishSnapshotData: { findOne: jest.Mock }
  let mockRepoPublishSnapshotLanguage: { find: jest.Mock }
  let mockRepoSettingSurvey: { findOne: jest.Mock }
  let mockRepoSettingProject: { findOne: jest.Mock }
  let isNoBrandAvailableSpy: jest.SpyInstance

  const setMapsConfig = (maps: {
    providerDefault: string
    googleApiKey: string
  }) => {
    const config = { model: { app: { maps } } }
    asPrivate<typeof service, { config: typeof config }>(service).config =
      config
  }

  const surveyId = 'survey_1'
  const projectId = 'proj_1'

  beforeEach(() => {
    jest.clearAllMocks()

    service = new ServiceSurveyParticipantSnapshot()
    setMapsConfig({ providerDefault: 'osm', googleApiKey: '' })

    mockRepoPublication = {
      findOne: jest.fn().mockResolvedValue({
        surveyId,
        projectId,
        publishSnapshotId: 'snapshot_1',
        stoppedAt: null,
      }),
    }
    mockRepoPublishSnapshot = {
      findOne: jest.fn().mockResolvedValue({
        _id: 'snapshot_1',
        surveyPartial: { language: { default: null } },
      }),
    }
    mockRepoPublishSnapshotData = { findOne: jest.fn() }
    mockRepoPublishSnapshotLanguage = { find: jest.fn() }
    mockRepoSettingProject = { findOne: jest.fn().mockResolvedValue(null) }
    mockRepoSettingSurvey = {
      findOne: jest.fn().mockResolvedValue({
        projectId,
        presentation: { noBrand: false },
      }),
    }

    jest.spyOn(service, 'getRepo').mockImplementation(((name: string) => {
      const map: Record<string, unknown> = {
        surveyPublication: mockRepoPublication,
        publishSnapshot: mockRepoPublishSnapshot,
        publishSnapshotData: mockRepoPublishSnapshotData,
        publishSnapshotLanguage: mockRepoPublishSnapshotLanguage,
        settingProject: mockRepoSettingProject,
        settingSurvey: mockRepoSettingSurvey,
      }
      return map[name] ?? {}
    }) as typeof service.getRepo)

    jest
      .spyOn(service, 'getService')
      .mockImplementation(((name: string) =>
        name === 'surveyParticipantCache'
          ? passthroughParticipantCache()
          : {}) as typeof service.getService)

    // Drive the (platform-only) NOBRAND gate through the core seam; the
    // guarded subclass and its own tests cover consulting the real plan.
    isNoBrandAvailableSpy = jest.spyOn(
      service as unknown as { isNoBrandAvailable: () => Promise<boolean> },
      'isNoBrandAvailable',
    )
  })

  test('publication lookup query does not filter on the removed projectId field', async () => {
    mockRepoPublishSnapshotData.findOne.mockResolvedValue({
      publishSnapshotId: 'snapshot_1',
      survey: { presentation: { noBrand: true } },
    })
    isNoBrandAvailableSpy.mockResolvedValue(true)

    await service.get({ surveyId, projectId, lang: undefined })

    expect(mockRepoPublication.findOne).toHaveBeenCalledWith(
      { surveyId, stoppedAt: null },
      expect.anything(),
    )
  })

  test('keeps survey presentation.noBrand true when the plan allows it', async () => {
    mockRepoPublishSnapshotData.findOne.mockResolvedValue({
      publishSnapshotId: 'snapshot_1',
      survey: { presentation: { noBrand: true } },
    })
    isNoBrandAvailableSpy.mockResolvedValue(true)

    const result = await service.get({ surveyId, projectId, lang: undefined })

    expect(result.snapshotData.survey.presentation.noBrand).toBe(true)
  })

  test('forces survey presentation.noBrand false when the current plan does not allow it, even though it was baked in as true at publish', async () => {
    mockRepoPublishSnapshotData.findOne.mockResolvedValue({
      publishSnapshotId: 'snapshot_1',
      survey: { presentation: { noBrand: true } },
    })
    isNoBrandAvailableSpy.mockResolvedValue(false)

    const result = await service.get({ surveyId, projectId, lang: undefined })

    expect(result.snapshotData.survey.presentation.noBrand).toBe(false)
    expect(isNoBrandAvailableSpy).toHaveBeenCalledWith(projectId)
  })

  test('leaves survey presentation.noBrand false untouched without checking the plan', async () => {
    mockRepoPublishSnapshotData.findOne.mockResolvedValue({
      publishSnapshotId: 'snapshot_1',
      survey: { presentation: { noBrand: false } },
    })

    const result = await service.get({ surveyId, projectId, lang: undefined })

    expect(result.snapshotData.survey.presentation.noBrand).toBe(false)
    expect(isNoBrandAvailableSpy).not.toHaveBeenCalled()
  })

  test('also gates the project-level settingSurveyData.presentation.noBrand', async () => {
    mockRepoPublishSnapshotData.findOne.mockResolvedValue({
      publishSnapshotId: 'snapshot_1',
      survey: { presentation: { noBrand: false } },
    })
    mockRepoSettingSurvey.findOne.mockResolvedValue({
      projectId,
      presentation: { noBrand: true },
    })
    isNoBrandAvailableSpy.mockResolvedValue(false)

    const result = await service.get({ surveyId, projectId, lang: undefined })

    expect(result.settingSurveyData.presentation.noBrand).toBe(false)
  })

  test('resumes against aclContext.publishSnapshotId instead of the live publication when the participant has an in-progress response on an older snapshot', async () => {
    mockRepoPublishSnapshot.findOne.mockResolvedValue({
      _id: 'snapshot_resumed',
      surveyPartial: { language: { default: null } },
    })
    mockRepoPublishSnapshotData.findOne.mockResolvedValue({
      publishSnapshotId: 'snapshot_resumed',
      survey: { presentation: { noBrand: false } },
    })

    const result = await service.get({
      surveyId,
      projectId,
      lang: undefined,
      aclContext: { publishSnapshotId: 'snapshot_resumed' },
    })

    expect(mockRepoPublication.findOne).not.toHaveBeenCalled()
    expect(mockRepoPublishSnapshot.findOne).toHaveBeenCalledWith(
      { _id: 'snapshot_resumed' },
      expect.anything(),
    )
    expect(result.snapshot._id).toBe('snapshot_resumed')
  })

  test('falls back to the live publication when aclContext has no publishSnapshotId (e.g. anonymous open survey, first visit)', async () => {
    mockRepoPublishSnapshotData.findOne.mockResolvedValue({
      publishSnapshotId: 'snapshot_1',
      survey: { presentation: { noBrand: false } },
    })

    const result = await service.get({
      surveyId,
      projectId,
      lang: undefined,
      aclContext: {},
    })

    expect(mockRepoPublication.findOne).toHaveBeenCalledWith(
      { surveyId, stoppedAt: null },
      expect.anything(),
    )
    expect(result.snapshot._id).toBe('snapshot_1')
  })

  test('unchanged-snapshot republish: aclContext.publishSnapshotId equal to the live snapshot behaves identically to the live-publication lookup', async () => {
    mockRepoPublishSnapshotData.findOne.mockResolvedValue({
      publishSnapshotId: 'snapshot_1',
      survey: { presentation: { noBrand: false } },
    })

    const result = await service.get({
      surveyId,
      projectId,
      lang: undefined,
      aclContext: { publishSnapshotId: 'snapshot_1' },
    })

    expect(mockRepoPublication.findOne).not.toHaveBeenCalled()
    expect(mockRepoPublishSnapshot.findOne).toHaveBeenCalledWith(
      { _id: 'snapshot_1' },
      expect.anything(),
    )
    expect(result.snapshot._id).toBe('snapshot_1')
  })
  describe('bot protection settings', () => {
    beforeEach(() => {
      mockRepoPublishSnapshotData.findOne.mockResolvedValue({
        publishSnapshotId: 'snapshot_1',
        survey: { presentation: { noBrand: false } },
      })
    })

    test('gives participants the provider and site key, never the secret', async () => {
      mockRepoSettingProject.findOne.mockResolvedValue({
        projectId,
        botProtection: {
          provider: 'cloudflare',
          cloudflare: { siteKey: 'site', secretKey: 'top-secret' },
          google: { siteKey: '', secretKey: 'other-secret' },
        },
      })

      const result = await service.get({ surveyId, projectId, lang: undefined })

      expect(result.settingProjectData.botProtection).toEqual({
        provider: 'cloudflare',
        siteKey: 'site',
      })
      expect(JSON.stringify(result)).not.toContain('secret')
    })

    test('keeps the keys out of the survey settings payload', async () => {
      const result = await service.get({ surveyId, projectId, lang: undefined })

      expect(result.settingSurveyData).not.toHaveProperty('maps')
      expect(result.settingSurveyData).not.toHaveProperty('botProtection')
    })

    test('a half-configured provider resolves to none', async () => {
      mockRepoSettingProject.findOne.mockResolvedValue({
        projectId,
        botProtection: {
          provider: 'google',
          google: { siteKey: 'site', secretKey: '' },
        },
      })

      const result = await service.get({ surveyId, projectId, lang: undefined })

      expect(result.settingProjectData.botProtection.provider).toBe('none')
    })
  })

  describe('maps settings', () => {
    beforeEach(() => {
      mockRepoPublishSnapshotData.findOne.mockResolvedValue({
        publishSnapshotId: 'snapshot_1',
        survey: { presentation: { noBrand: false } },
      })
    })

    test('gives participants the deployment provider and key when the project has none', async () => {
      setMapsConfig({ providerDefault: 'google', googleApiKey: 'deploy-key' })
      mockRepoSettingProject.findOne.mockResolvedValue({
        projectId,
        maps: { googleApiKey: '' },
      })

      const result = await service.get({ surveyId, projectId, lang: undefined })

      expect(result.settingProjectData.maps).toEqual({
        provider: 'google',
        googleApiKey: 'deploy-key',
      })
    })

    test('the project key overrides the deployment key', async () => {
      setMapsConfig({ providerDefault: 'google', googleApiKey: 'deploy-key' })
      mockRepoSettingProject.findOne.mockResolvedValue({
        projectId,
        maps: { googleApiKey: 'project-key' },
      })

      const result = await service.get({ surveyId, projectId, lang: undefined })

      expect(result.settingProjectData.maps.googleApiKey).toBe('project-key')
    })

    test('defaults to OpenStreetMap with no key anywhere', async () => {
      const result = await service.get({ surveyId, projectId, lang: undefined })

      expect(result.settingProjectData.maps).toEqual({
        provider: 'osm',
        googleApiKey: '',
      })
    })
  })
})
