import { useProjectDomain } from 'appAdmin/hook'
import { KEY_STATE_SURVEY_SNAPSHOT_LIST } from 'appAdmin/common'
import { getPublishSnapshotApi } from 'appAdmin/component/Survey'
import { useInvalidatingMutation } from 'hook'

export function usePublishSnapshotUpdate(
  surveyId: string,
  publishSnapshotId: string,
) {
  const project = useProjectDomain()

  const mutation = useInvalidatingMutation({
    mutationFn: async (data: {
      label?: string | null
      notes?: string | null
    }) => {
      if (!project?._id || !surveyId || !publishSnapshotId) {
        throw new Error('Project, survey, or snapshot not found')
      }

      const result = await getPublishSnapshotApi().update(
        surveyId,
        publishSnapshotId,
        data,
      )
      return result
    },
    invalidateKeys: [[KEY_STATE_SURVEY_SNAPSHOT_LIST, surveyId]],
  })

  return {
    publishSnapshotUpdate: mutation.mutateAsync,
    isLoading: mutation.isPending,
    error: mutation.error?.message ?? null,
  }
}
