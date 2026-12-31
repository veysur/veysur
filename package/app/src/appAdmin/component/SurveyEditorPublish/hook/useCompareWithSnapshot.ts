import { useQueryClient } from '@tanstack/react-query'
import { useAuthdQuery } from 'hook/useAuthdQuery'
import { SurveyComparisonResult } from 'veysur-common'

import { getPublishSnapshotApi } from 'appAdmin/component/Survey'

export const useCompareWithSnapshot = ({
  surveyId,
  publishSnapshotId,
  enabled,
}: {
  surveyId?: string
  publishSnapshotId?: string
  enabled: boolean
}) => {
  const queryClient = useQueryClient()

  const { data, isLoading, isError, error } =
    useAuthdQuery<SurveyComparisonResult | null>(
      {
        queryKey: [
          'publishSnapshotData',
          'compare',
          surveyId,
          publishSnapshotId,
        ],
        queryFn: async () => {
          if (!surveyId || !publishSnapshotId) return null
          const result = await getPublishSnapshotApi().compareWithCurrent(
            surveyId,
            publishSnapshotId,
          )
          return result.comparison
        },
        enabled: enabled && !!surveyId && !!publishSnapshotId,
        refetchOnMount: 'always',
        staleTime: 0, // Always consider data stale, so invalidation triggers immediate refetch
      },
      queryClient,
    )

  return {
    comparison: data || null,
    isLoading,
    isError,
    error,
  }
}
