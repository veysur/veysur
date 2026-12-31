import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { useSurveyParticipantSnapshotPublished } from './useSurveyParticipantSnapshotPublished'
import { getSurveyParticipantSnapshotApi } from 'appSurvey/registry'

jest.mock('appSurvey/registry', () => ({
  getSurveyParticipantSnapshotApi: jest.fn(),
}))

const createWrapper = (queryClient: QueryClient) => {
  // eslint-disable-next-line react/display-name -- test wrapper, not a rendered component that needs devtools naming
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

function makeJwt(payload: Record<string, unknown>): string {
  const base64Url = (value: string) =>
    btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

  return [
    base64Url(JSON.stringify({ alg: 'none' })),
    base64Url(JSON.stringify(payload)),
    'signature',
  ].join('.')
}

describe('useSurveyParticipantSnapshotPublished', () => {
  const surveyId = 'survey-1'
  const mockGetPublishSnapshot = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    ;(getSurveyParticipantSnapshotApi as jest.Mock).mockReturnValue({
      getPublishSnapshot: mockGetPublishSnapshot,
    })
    mockGetPublishSnapshot.mockResolvedValue({
      snapshotData: { survey: { _id: surveyId } },
      settingSurveyData: {},
    })
  })

  test('refetches when the JWT resolves to a different publishSnapshotId, even though surveyId and lang are unchanged', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const jwtV1 = makeJwt({ publishSnapshotId: 'snapshot_v1' })
    const jwtV2 = makeJwt({ publishSnapshotId: 'snapshot_v2' })

    const { result, rerender } = renderHook(
      ({ jwt }) => useSurveyParticipantSnapshotPublished(surveyId, jwt, 'en'),
      {
        wrapper: createWrapper(queryClient),
        initialProps: { jwt: jwtV1 },
      },
    )

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })
    expect(mockGetPublishSnapshot).toHaveBeenCalledTimes(1)

    rerender({ jwt: jwtV2 })

    await waitFor(() => {
      expect(mockGetPublishSnapshot).toHaveBeenCalledTimes(2)
    })
    expect(mockGetPublishSnapshot).toHaveBeenLastCalledWith(
      surveyId,
      jwtV2,
      'en',
    )
  })

  test('does not refetch when the JWT changes but decodes to the same publishSnapshotId', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const jwtA = makeJwt({ publishSnapshotId: 'snapshot_v1', iat: 1 })
    const jwtB = makeJwt({ publishSnapshotId: 'snapshot_v1', iat: 2 })

    const { result, rerender } = renderHook(
      ({ jwt }) => useSurveyParticipantSnapshotPublished(surveyId, jwt, 'en'),
      {
        wrapper: createWrapper(queryClient),
        initialProps: { jwt: jwtA },
      },
    )

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })
    expect(mockGetPublishSnapshot).toHaveBeenCalledTimes(1)

    rerender({ jwt: jwtB })

    await waitFor(() => {
      expect(result.current.isFetching).toBe(false)
    })
    expect(mockGetPublishSnapshot).toHaveBeenCalledTimes(1)
  })
})
