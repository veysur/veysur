import { KEY_STATE_SURVEY_SNAPSHOT_LIST } from 'appAdmin/common'
import { getPublishSnapshotApi } from 'appAdmin/component/Survey'
import { useInvalidatingMutation } from 'hook'

export function usePublishSnapshotDelete(surveyId: string) {
  const mutation = useInvalidatingMutation({
    mutationFn: async (publishSnapshotId: string) => {
      if (!surveyId) {
        throw new Error('Survey not found')
      }

      await getPublishSnapshotApi().deleteMany(surveyId, [publishSnapshotId])
      return true
    },
    invalidateKeys: [[KEY_STATE_SURVEY_SNAPSHOT_LIST, surveyId]],
  })

  return {
    publishSnapshotDelete: mutation.mutateAsync,
    isLoading: mutation.isPending,
    error: mutation.error?.message ?? null,
  }
}
