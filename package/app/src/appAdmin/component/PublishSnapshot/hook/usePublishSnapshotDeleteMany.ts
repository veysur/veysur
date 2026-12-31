import { KEY_STATE_SURVEY_SNAPSHOT_LIST } from 'appAdmin/common'
import { getPublishSnapshotApi } from 'appAdmin/component/Survey'
import { useInvalidatingMutation } from 'hook'

export function usePublishSnapshotDeleteMany(surveyId: string) {
  const mutation = useInvalidatingMutation({
    mutationFn: async (publishSnapshotIds: string[]) => {
      if (!surveyId) {
        throw new Error('Survey not found')
      }

      await getPublishSnapshotApi().deleteMany(surveyId, publishSnapshotIds)
      return true
    },
    invalidateKeys: [[KEY_STATE_SURVEY_SNAPSHOT_LIST, surveyId]],
  })

  return {
    publishSnapshotDeleteMany: mutation.mutateAsync,
    isLoading: mutation.isPending,
    error: mutation.error?.message ?? null,
  }
}
