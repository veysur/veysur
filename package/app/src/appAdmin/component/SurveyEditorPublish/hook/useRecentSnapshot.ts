import { useQueryClient } from '@tanstack/react-query'
import { useAuthdQuery } from 'hook/useAuthdQuery'
import { PublishSnapshot } from 'veysur-common'

import { getPublishSnapshotApi } from 'appAdmin/component/Survey'

export const useRecentSnapshot = ({
  surveyId,
  enabled,
}: {
  surveyId?: string
  enabled: boolean
}) => {
  const queryClient = useQueryClient()

  return useAuthdQuery<PublishSnapshot | null>(
    {
      queryKey: ['publishSnapshotData', 'recent', surveyId],
      queryFn: async () => {
        if (!surveyId) return null
        const result = await getPublishSnapshotApi().getAll(surveyId, 1, 1)
        return result.snapshots[0] || null
      },
      enabled: enabled && !!surveyId,
    },
    queryClient,
  )
}
