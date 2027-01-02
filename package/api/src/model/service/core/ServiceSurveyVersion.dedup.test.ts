import { SettingSurvey } from 'veysur-common'
import {
  generateSurveyContentHash,
  generateSurveyStateHash,
} from 'veysur-common/util/generateSurveyHash'

import { loadSurveyState, SurveyState } from 'model/common'
import { asPrivate } from 'test-utils/asPrivate'
import { ServiceSurveyVersion } from './ServiceSurveyVersion'

jest.mock('model/common', () => ({
  ...jest.requireActual('model/common'),
  loadSurveyState: jest.fn(),
}))

const mockedLoadSurveyState = jest.mocked(loadSurveyState)
const aclContext = { jwt: { _id: 'U1' } } as never
const context = undefined as never

const settingSurvey = new SettingSurvey({
  language: { default: 'en', options: ['en'] },
})

function makeState(
  name: string,
  options: { fileId?: string } = {},
): SurveyState {
  const survey = {
    _id: 'S1',
    name,
    language: { default: 'en', options: ['en'] },
    sections: [],
    elements: [],
    sectionIds: [],
    elementIds: [],
  }
  const languages = options.fileId
    ? [
        {
          languageCode: 'en',
          contentHash: 'c'.repeat(64),
          data: {
            answerOptions: {
              ao1: { image: { fileId: options.fileId, path: 'x' } },
            },
          },
        },
      ]
    : []
  const state = {
    survey,
    languages,
    participantAttribute: null,
    participantAttributeLanguages: [],
  }
  return {
    ...state,
    contentHash: generateSurveyContentHash(state, settingSurvey),
    stateHash: generateSurveyStateHash(state),
  } as SurveyState
}

type Row = Record<string, unknown> & { _id: string }

function matches(doc: Row, query: Record<string, unknown>): boolean {
  return Object.entries(query).every(([key, expected]) => {
    const value = doc[key]
    if (
      expected &&
      typeof expected === 'object' &&
      !(expected instanceof Date) &&
      !Array.isArray(expected)
    ) {
      if ('$ne' in expected) return value !== expected.$ne
      if ('$lte' in expected) {
        return (
          value instanceof Date &&
          expected.$lte instanceof Date &&
          value.getTime() <= expected.$lte.getTime()
        )
      }
    }
    return value === expected
  })
}

function makeRepo(initial: Row[] = []) {
  const rows = new Map(initial.map((row) => [row._id, { ...row }]))
  const clone = (row: Row): Row => ({ ...row })
  const list = (query: Record<string, unknown>, options?: unknown) => {
    const sort = (options as { sort?: Record<string, number> } | undefined)
      ?.sort
    let result = [...rows.values()]
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => matches(row, query))
      .sort((a, b) => {
        if (!sort) return a.index - b.index
        const [field, direction] = Object.entries(sort)[0]!
        const av = a.row[field] as Date | string | number | null
        const bv = b.row[field] as Date | string | number | null
        const left = av instanceof Date ? av.getTime() : Number(av ?? 0)
        const right = bv instanceof Date ? bv.getTime() : Number(bv ?? 0)
        const diff = (left - right) * direction
        if (diff !== 0) return diff
        return (a.index - b.index) * direction
      })
      .map(({ row }) => row)
    const limit = (options as { limit?: number } | undefined)?.limit
    if (limit !== undefined) result = result.slice(0, limit)
    return result
  }
  const repo = {
    rows,
    findOne: jest.fn(
      async (query: Record<string, unknown>, options?: unknown) => {
        const first = list(query, options)[0]
        return first ? clone(first) : null
      },
    ),
    find: jest.fn(async (query: Record<string, unknown>, options?: unknown) =>
      list(query, options).map(clone),
    ),
    count: jest.fn(
      async (query: Record<string, unknown>) => list(query).length,
    ),
    insertOne: jest.fn(async (doc: Row) => {
      if (rows.has(doc._id)) {
        throw Object.assign(new Error('Duplicate key'), {
          code: 'ER_DUP_ENTRY',
        })
      }
      rows.set(doc._id, { ...doc })
    }),
    updateOne: jest.fn(
      async (
        query: Record<string, unknown>,
        update: { $set?: Record<string, unknown> },
      ) => {
        const target = list(query)[0]
        if (!target) return
        const row = rows.get(target._id)!
        Object.assign(row, update.$set ?? {})
      },
    ),
    deleteOne: jest.fn(async (query: Record<string, unknown>) => {
      const target = list(query)[0]
      if (target) rows.delete(target._id)
    }),
  }
  return repo
}

function makeFileRepo() {
  const repo = makeRepo()
  repo.findOne.mockImplementation(
    async (query: Record<string, unknown>, options?: unknown) => {
      const target =
        [...repo.rows.values()]
          .filter((row) => matches(row, query))
          .sort((a, b) => {
            const sort = (
              options as { sort?: Record<string, number> } | undefined
            )?.sort
            if (!sort) return 0
            const [field, direction] = Object.entries(sort)[0]!
            const av = a[field] as Date | number
            const bv = b[field] as Date | number
            return (
              ((av instanceof Date ? av.getTime() : Number(av ?? 0)) -
                (bv instanceof Date ? bv.getTime() : Number(bv ?? 0))) *
              direction
            )
          })[0] ?? null
      if (!target) return null
      const refs = Array.isArray(target.refs)
        ? (target.refs as Array<Record<string, unknown>>).map((ref) => ({
            ...ref,
          }))
        : (target.refs ?? null)
      return { ...target, refs }
    },
  )
  return repo
}

function dataRowFor(
  repo: ReturnType<typeof makeRepo>,
  stateHash: string,
): Row | undefined {
  return [...repo.rows.values()].find((row) => row.stateHash === stateHash)
}

function setup() {
  const versionRepo = makeRepo()
  const dataRepo = makeRepo()
  const fileRepo = makeFileRepo()
  fileRepo.rows.set('F1', { _id: 'F1', refs: [] })
  const service = new ServiceSurveyVersion()
  jest.spyOn(service, 'getRepo').mockImplementation(((name: string) => {
    if (name === 'surveyVersion') return versionRepo
    if (name === 'surveyVersionData') return dataRepo
    if (name === 'file') return fileRepo
    return undefined
  }) as typeof service.getRepo)
  mockedLoadSurveyState.mockResolvedValue(makeState('Survey A'))
  return { service, versionRepo, dataRepo, fileRepo }
}

const capture = (
  service: ServiceSurveyVersion,
  kind: Parameters<
    ServiceSurveyVersion['captureVersionInTransaction']
  >[0]['kind'],
  extra: Partial<
    Parameters<ServiceSurveyVersion['captureVersionInTransaction']>[0]
  > = {},
) =>
  service.captureVersionInTransaction({
    surveyId: 'S1',
    projectId: 'P1',
    context,
    aclContext,
    kind,
    ...extra,
  })

describe('ServiceSurveyVersion history deduplication', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  test('shares payloads, keeps publish/restore rows and cleans refs when the last version is deleted', async () => {
    const { service, versionRepo, dataRepo, fileRepo } = setup()
    const stateA = makeState('Survey A', { fileId: 'F1' })
    const stateB = makeState('Survey B', { fileId: 'F1' })
    mockedLoadSurveyState.mockResolvedValue(stateA)

    const v1 = await capture(service, 'publish', {
      publishSnapshotId: 'snap-1',
    })
    const v2 = await capture(service, 'publish', {
      publishSnapshotId: 'snap-2',
    })
    const v3 = await capture(service, 'restore')
    expect(new Set([v1._id, v2._id, v3._id]).size).toBe(3)
    expect(dataRepo.rows.size).toBe(1)
    expect(fileRepo.rows.get('F1')?.refs).toEqual([
      { type: 'surveyVersion', id: v1._id },
      { type: 'surveyVersion', id: v2._id },
      { type: 'surveyVersion', id: v3._id },
    ])

    const skipped = await capture(service, 'agentTurn')
    expect(skipped._id).toBe(v3._id)
    expect(versionRepo.rows.size).toBe(3)

    mockedLoadSurveyState.mockResolvedValue(stateB)
    const agent = await capture(service, 'agentTurn')
    expect(versionRepo.rows.size).toBe(4)
    expect(dataRepo.rows.size).toBe(2)

    await service.delete({
      surveyId: 'S1',
      versionId: v1._id,
      projectId: 'P1',
    })
    expect(dataRepo.rows.size).toBe(2)
    expect(fileRepo.rows.get('F1')?.refs).toEqual([
      { type: 'surveyVersion', id: v2._id },
      { type: 'surveyVersion', id: v3._id },
      { type: 'surveyVersion', id: agent._id },
    ])

    await service.delete({
      surveyId: 'S1',
      versionId: v2._id,
      projectId: 'P1',
    })
    await service.delete({
      surveyId: 'S1',
      versionId: v3._id,
      projectId: 'P1',
    })
    expect(dataRepo.rows.size).toBe(1)
    expect(dataRowFor(dataRepo, stateA.stateHash)).toBeUndefined()
    expect(fileRepo.rows.get('F1')?.refs).toEqual([
      { type: 'surveyVersion', id: agent._id },
    ])
  })

  test('publish skip depends on state and publishSnapshotId', async () => {
    const { service, versionRepo, dataRepo } = setup()
    mockedLoadSurveyState.mockResolvedValue(makeState('Survey A'))

    const first = await capture(service, 'publish', {
      publishSnapshotId: 'snap-1',
    })
    const repeated = await capture(service, 'publish', {
      publishSnapshotId: 'snap-1',
    })
    expect(repeated._id).toBe(first._id)
    expect(versionRepo.rows.size).toBe(1)

    const otherSnapshot = await capture(service, 'publish', {
      publishSnapshotId: 'snap-2',
    })
    expect(otherSnapshot._id).not.toBe(first._id)
    expect(versionRepo.rows.size).toBe(2)
    expect(dataRepo.rows.size).toBe(1)

    const restored = await capture(service, 'restore')
    expect(restored._id).not.toBe(otherSnapshot._id)
    expect(versionRepo.rows.size).toBe(3)
    expect(dataRepo.rows.size).toBe(1)
  })

  test('edit sessions move payloads, skip no-op patches and remove net-zero sessions', async () => {
    const { service, dataRepo, versionRepo } = setup()
    const stateA = makeState('Survey A')
    const stateB = makeState('Survey B')
    mockedLoadSurveyState.mockResolvedValue(stateA)
    const base = await capture(service, 'manual')

    mockedLoadSurveyState.mockResolvedValue(stateB)
    const session = await service.captureEditSessionInTransaction({
      surveyId: 'S1',
      projectId: 'P1',
      context,
      aclContext,
      sessionKey: 'client-1',
    })
    expect(session.kind).toBe('editSession')
    expect(session.closedAt).toBeNull()
    expect(dataRepo.rows.size).toBe(2)
    expect(dataRowFor(dataRepo, stateA.stateHash)?.survey).toMatchObject({
      name: 'Survey A',
    })

    const versionsBefore = versionRepo.rows.size
    const dataBefore = dataRepo.rows.size
    await service.captureEditSessionInTransaction({
      surveyId: 'S1',
      projectId: 'P1',
      context,
      aclContext,
      sessionKey: 'client-1',
    })
    expect(versionRepo.rows.size).toBe(versionsBefore)
    expect(dataRepo.rows.size).toBe(dataBefore)

    mockedLoadSurveyState.mockResolvedValue(stateA)
    await service.captureEditSessionInTransaction({
      surveyId: 'S1',
      projectId: 'P1',
      context,
      aclContext,
      sessionKey: 'client-1',
    })
    expect(versionRepo.rows.size).toBe(versionsBefore)
    expect(dataRepo.rows.size).toBe(1)

    await service.closeOpenEditSessionsInTransaction({
      surveyId: 'S1',
      context,
    } as never)
    expect(versionRepo.rows.size).toBe(1)
    expect(versionRepo.rows.has(base._id)).toBe(true)
    expect(dataRepo.rows.size).toBe(1)
  })

  test('revert A -> B -> A across sessions keeps three versions and two payloads', async () => {
    const { service, dataRepo, versionRepo } = setup()
    const stateA = makeState('Survey A')
    const stateB = makeState('Survey B')
    mockedLoadSurveyState.mockResolvedValue(stateA)
    await capture(service, 'manual')

    mockedLoadSurveyState.mockResolvedValue(stateB)
    await service.captureEditSessionInTransaction({
      surveyId: 'S1',
      projectId: 'P1',
      context,
      aclContext,
      sessionKey: 'client-1',
    })
    await service.closeOpenEditSessionsInTransaction({
      surveyId: 'S1',
      context,
    })

    mockedLoadSurveyState.mockResolvedValue(stateA)
    await service.captureEditSessionInTransaction({
      surveyId: 'S1',
      projectId: 'P1',
      context,
      aclContext,
      sessionKey: 'client-2',
    })
    await service.closeOpenEditSessionsInTransaction({
      surveyId: 'S1',
      context,
    })

    expect(versionRepo.rows.size).toBe(3)
    expect(dataRepo.rows.size).toBe(2)
  })

  test('publish after an edit session keeps the publish row and shares the payload', async () => {
    const { service, dataRepo, versionRepo } = setup()
    const stateA = makeState('Survey A')
    const stateB = makeState('Survey B')
    mockedLoadSurveyState.mockResolvedValue(stateA)
    await capture(service, 'publish', { publishSnapshotId: 'snap-1' })

    mockedLoadSurveyState.mockResolvedValue(stateB)
    await service.captureEditSessionInTransaction({
      surveyId: 'S1',
      projectId: 'P1',
      context,
      aclContext,
      sessionKey: 'client-1',
    })
    const published = await capture(service, 'publish', {
      publishSnapshotId: 'snap-2',
      closeOpenEditSessions: true,
    })
    expect(published.kind).toBe('publish')
    expect(versionRepo.rows.size).toBe(3)
    expect(dataRepo.rows.size).toBe(2)
  })

  test('prune closes stale net-zero sessions and keeps shared payloads until the last version goes', async () => {
    const { service, versionRepo, dataRepo, fileRepo } = setup()
    const stateA = makeState('Survey A', { fileId: 'F1' })
    const stateB = makeState('Survey B', { fileId: 'F1' })
    mockedLoadSurveyState.mockResolvedValue(stateA)
    const base = await capture(service, 'manual')

    mockedLoadSurveyState.mockResolvedValue(stateB)
    const session = await service.captureEditSessionInTransaction({
      surveyId: 'S1',
      projectId: 'P1',
      context,
      aclContext,
      sessionKey: 'client-1',
    })
    // The session returns to the pre-session state before going idle.
    mockedLoadSurveyState.mockResolvedValue(stateA)
    await service.captureEditSessionInTransaction({
      surveyId: 'S1',
      projectId: 'P1',
      context,
      aclContext,
      sessionKey: 'client-1',
    })
    const sessionRow = versionRepo.rows.get(session._id)!
    sessionRow.updatedAt = new Date(Date.now() - 60 * 60 * 1000)

    const privateService = asPrivate<
      ServiceSurveyVersion,
      {
        pruneProject: (options: {
          context: unknown
          idleMs: number
          thinAfterDays: number
          retentionDays: number
        }) => Promise<{ closed: number; deleted: number }>
      }
    >(service)
    const result = await privateService.pruneProject({
      context,
      idleMs: 10 * 60 * 1000,
      thinAfterDays: 7,
      retentionDays: 30,
    })
    expect(result.closed).toBe(1)
    expect(result.deleted).toBe(1)
    expect(versionRepo.rows.has(session._id)).toBe(false)
    expect(versionRepo.rows.has(base._id)).toBe(true)
    expect(dataRepo.rows.size).toBe(1)

    await service.delete({
      surveyId: 'S1',
      versionId: base._id,
      projectId: 'P1',
    })
    expect(dataRepo.rows.size).toBe(0)
    expect(fileRepo.rows.get('F1')?.refs).toBeNull()
  })
})
